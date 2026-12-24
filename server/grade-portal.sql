create schema if not exists btad_internal;
revoke all on schema btad_internal from public, anon, authenticated;
create table btad_internal.grade_history (
  event_id bigint generated always as identity primary key,
  recorded_at timestamptz not null default now(),
  actor text not null, revision uuid not null, changes jsonb not null, prior_grades jsonb not null
);
revoke all on btad_internal.grade_history from public, anon, authenticated;

-- Pure batch validation. A failure discards the entire batch.
create function btad_internal.apply_grades(d jsonb, edits jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  rows_ jsonb := d->'grades';
  e jsonb; subj text; sid text; tid text; gid text; op text; prev jsonb;
  seen text[] := '{}'; k text; label_ text; ordinal_ integer;
begin
  if jsonb_typeof(edits) is distinct from 'array' then raise exception 'invalid'; end if;
  if jsonb_array_length(edits) not between 1 and 500 then raise exception 'invalid'; end if;
  for e in select value from jsonb_array_elements(edits) loop
    sid := e->>'studentId'; tid := e->>'termId'; gid := e->>'id';
    op := e->>'op'; subj := btrim(e->>'subject');
    if op is null or op not in ('add','edit','delete') or
       not exists (select 1 from jsonb_array_elements(d->'students') s where s->>'id'=sid)
    then raise exception 'invalid'; end if;
    select 'เทอม '||(t->>'termNumber')||'/'||(y->>'label') into label_
      from jsonb_array_elements(d->'terms') t, jsonb_array_elements(d->'academicYears') y
      where t->>'id'=tid and t->>'status'='open' and t->>'academicYearId'=y->>'id';
    if label_ is null then raise exception 'locked'; end if;
    if op <> 'add' then
      select g, n-1 into prev, ordinal_ from jsonb_array_elements(rows_) with ordinality a(g,n)
        where g->>'id'=gid and g->>'studentId'=sid and g->>'termId'=tid;
      if prev is null or ('id:'||gid)=any(seen) then raise exception 'invalid'; end if;
      seen:=array_append(seen,'id:'||gid);
    end if;
    if op='delete' then
      rows_ := rows_ - ordinal_;
      continue;
    end if;
    if jsonb_typeof(e->'subject') is distinct from 'string' or length(subj) not between 1 and 160
      or subj ~ '[[:cntrl:]]' or jsonb_typeof(e->'score') is distinct from 'number'
      or (e->>'score')::numeric not between 0 and 100 then raise exception 'invalid'; end if;
    k:=jsonb_build_array(sid,tid,lower(subj))::text;
    if k=any(seen) or exists(select 1 from jsonb_array_elements(rows_) g
      where g->>'studentId'=sid and g->>'termId'=tid and lower(btrim(g->>'subject'))=lower(subj)
        and (op='add' or g->>'id'<>gid)) then raise exception 'duplicate'; end if;
    seen:=array_append(seen,k);
    if op='add' then
      rows_:=rows_ || jsonb_build_array(jsonb_build_object('id',gen_random_uuid()::text,
        'studentId',sid,'termId',tid,'term',label_,'subject',subj,'score',e->'score'));
    else
      rows_:=jsonb_set(rows_,array[ordinal_::text],prev || jsonb_build_object('subject',subj,'score',e->'score'));
    end if;
  end loop;
  return rows_;
end $$;
revoke all on function btad_internal.apply_grades(jsonb,jsonb) from public,anon,authenticated;

create function btad_internal.portal(req jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  d jsonb; matches jsonb; acct jsonb; role_ text; sid text; profiles jsonb; scores jsonb;
  login_ text := lower(btrim(req->>'username')); changes jsonb := req->'changes';
  rev uuid; fresh jsonb;
begin
  if jsonb_typeof(req->'username') is distinct from 'string' or coalesce(login_,'')=''
    or jsonb_typeof(req->'password') is distinct from 'string' or coalesce(req->>'password','')=''
    then return jsonb_build_object('error','auth'); end if;
  if changes is null then
    select data into d from public.app_state where id='smudphok:data';
  else
    select data into d from public.app_state where id='smudphok:data' for update;
  end if;
  select jsonb_agg(u) into matches from jsonb_array_elements(d->'users') u
    where lower(btrim(u->>'username'))=login_ or lower(btrim(u->>'email'))=login_;
  acct:=matches->0;
  role_:=acct->>'role';
  if jsonb_array_length(matches) is distinct from 1 or acct->'password' is distinct from req->'password'
    or role_ is null or role_ not in ('student','teacher','admin') then return jsonb_build_object('error','auth'); end if;
  if role_='student' then
    sid:=acct->>'studentId';
    if coalesce(sid,'')='' or not exists (select 1 from jsonb_array_elements(d->'students') s where s->>'id'=sid)
      then return jsonb_build_object('error','auth'); end if;
  end if;
  if changes is not null then
    if role_<>'admin' then return jsonb_build_object('error','denied'); end if;
    if has_table_privilege('anon','public.app_state','SELECT') then return jsonb_build_object('error','locked'); end if;
    if req->>'revision' is distinct from coalesce(d->>'gradeRevision','0') then
      return jsonb_build_object('error','conflict'); end if;
    if jsonb_typeof(changes) is distinct from 'array' then return jsonb_build_object('error','invalid'); end if;
    if exists(select 1 from jsonb_array_elements(changes) e join jsonb_array_elements(d->'students') s on s->>'id'=e->>'studentId'
      where coalesce((s->>'demo')::boolean,false) is distinct from (req->>'demo')::boolean)
      then return jsonb_build_object('error','invalid'); end if;
    begin
      fresh:=btad_internal.apply_grades(d,changes);
    exception when raise_exception then return jsonb_build_object('error',sqlerrm);
    end;
    rev:=gen_random_uuid();
    insert into btad_internal.grade_history(actor,revision,changes,prior_grades)
      values(acct->>'username',rev,changes,d->'grades');
    d:=d || jsonb_build_object('grades',fresh,'gradeRevision',rev);
    update public.app_state set data=d, updated_at=clock_timestamp() where id='smudphok:data';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',s->'id','class',s->'class','name',s->'name',
    'studentCode',s->'studentCode','number',s->'number','demo',s->'demo') order by n),'[]') into profiles
    from jsonb_array_elements(d->'students') with ordinality a(s,n)
    where role_ in ('admin','teacher') or s->>'id'=sid;
  select coalesce(jsonb_agg(jsonb_build_object('id',g->'id','subject',g->'subject','score',g->'score',
    'termId',g->'termId','studentId',g->'studentId') order by n),'[]') into scores
    from jsonb_array_elements(d->'grades') with ordinality b(g,n)
    where role_ in ('admin','teacher') or g->>'studentId'=sid;
  return jsonb_build_object('role',role_,'students',profiles,'grades',scores,
    'school',d->'siteContent'->'schoolName','terms',d->'terms','academicYears',d->'academicYears',
    'revision',coalesce(d->>'gradeRevision','0'));
end $$;
revoke all on function btad_internal.portal(jsonb) from public,anon,authenticated;

grant usage on schema btad_internal to service_role;
grant execute on function btad_internal.portal(jsonb),btad_internal.apply_grades(jsonb,jsonb) to service_role;
grant insert on btad_internal.grade_history to service_role;
grant usage on all sequences in schema btad_internal to service_role;
create function public.btad_portal(req jsonb) returns jsonb
language sql security invoker set search_path = '' as $$ select btad_internal.portal(req) $$;
revoke all on function public.btad_portal(jsonb) from public,anon,authenticated;
grant execute on function public.btad_portal(jsonb) to service_role;
notify pgrst, 'reload schema';