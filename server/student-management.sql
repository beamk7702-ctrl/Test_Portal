create table btad_internal.student_history (
  event_id bigint generated always as identity primary key,
  recorded_at timestamptz not null default now(), actor text not null, student_id text not null,
  operation text not null, revision uuid not null, old_room text, new_room text not null,
  old_number text, new_number integer not null
);
revoke all on btad_internal.student_history from public, anon, authenticated;
grant insert on btad_internal.student_history to service_role;
grant usage on sequence btad_internal.student_history_event_id_seq to service_role;
create or replace function btad_internal.portal(req jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  d jsonb; matches jsonb; acct jsonb; role_ text; sid text; profiles jsonb; scores jsonb;
  login_ text := lower(btrim(req->>'username')); changes jsonb := req->'changes';
  rev uuid; fresh jsonb;
  e jsonb; prior_ jsonb; person jsonb; sample boolean; nm text; room text; canonical text;
  num integer; code_ text; target_ text; pos_ integer; pw text;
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
  if jsonb_array_length(matches) is distinct from 1
    or role_ is null or role_ not in ('student','teacher','admin') then return jsonb_build_object('error','auth'); end if;
  if acct->>'passwordHash' is not null then
    if octet_length(req->>'password')>72 or extensions.crypt(req->>'password',acct->>'passwordHash') is distinct from acct->>'passwordHash'
      then return jsonb_build_object('error','auth'); end if;
  elsif acct->'password' is distinct from req->'password' then
    return jsonb_build_object('error','auth');
  end if;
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
    if changes->0->>'op' in ('student_add','student_edit') then
      if jsonb_array_length(changes)<>1 or jsonb_typeof(req->'demo') is distinct from 'boolean'
        then return jsonb_build_object('error','profile'); end if;
      e:=changes->0;
      sample:=(req->>'demo')::boolean;
      nm:=btrim(e->>'name');
      room:=btrim(e->>'group');
      if jsonb_typeof(e->'name') is distinct from 'string' or jsonb_typeof(e->'group') is distinct from 'string'
        or length(nm) not between 1 and 140 or length(room) not between 1 and 60
        or nm ~ '[[:cntrl:]]' or room ~ '[[:cntrl:]]' or coalesce(e->>'number','') !~ '^[1-9][0-9]{0,3}$'
        or (not sample and room='ข้อมูลตัวอย่าง')
        then return jsonb_build_object('error','profile'); end if;
      num:=(e->>'number')::integer;
      select c into canonical from jsonb_array_elements_text(coalesce(d->'classes','[]')) c
        where lower(btrim(c))=lower(room) limit 1;
      room:=coalesce(canonical,room);
      if e->>'op'='student_add' then
        code_:=btrim(e->>'code');
        if jsonb_typeof(e->'code') is distinct from 'string' or code_ !~ '^[a-zA-Z0-9_.-]{1,40}$'
          or (upper(code_) like 'DEMO%') is distinct from sample
          then return jsonb_build_object('error','code'); end if;
        if exists(select 1 from jsonb_array_elements(d->'students') s where
          lower(btrim(coalesce(nullif(s->>'studentCode',''),s->>'id')))=lower(code_))
          or exists(select 1 from jsonb_array_elements(d->'users') u where
             lower(btrim(u->>'username'))=lower(code_) or lower(btrim(u->>'email'))=lower(code_))
          then return jsonb_build_object('error','used_code'); end if;
        target_:=gen_random_uuid()::text;
      else
        target_:=e->>'studentId';
        select s,n-1 into prior_,pos_ from jsonb_array_elements(d->'students') with ordinality a(s,n)
          where s->>'id'=target_ and coalesce((s->>'demo')::boolean,false)=sample;
        if prior_ is null then return jsonb_build_object('error','profile'); end if;
      end if;
      if exists(select 1 from jsonb_array_elements(d->'students') s
        where s->>'id'<>target_ and coalesce((s->>'demo')::boolean,false)=sample
        and lower(btrim(s->>'class'))=lower(room) and ltrim(s->>'number','0')=num::text)
        then return jsonb_build_object('error','used_number'); end if;
      person:=jsonb_build_object('name',nm,'class',room,'number',num);
      if e->>'op'='student_add' then
        person:=person || jsonb_build_object('id',target_,'studentCode',code_,'demo',sample);
        if not sample then
          pw:=e->>'initialPassword';
          if jsonb_typeof(e->'initialPassword') is distinct from 'string' or length(btrim(pw))<10
            or octet_length(pw)>72 or lower(pw)=lower(code_) or pw=req->>'password'
            then return jsonb_build_object('error','weak_password'); end if;
          d:=jsonb_set(d,'{users}',(d->'users')||jsonb_build_array(jsonb_build_object(
            'role','student','username',code_,'studentId',target_,
            'passwordHash',extensions.crypt(pw,extensions.gen_salt('bf',11)))));
        end if;
        d:=jsonb_set(d,'{students}',(d->'students')||jsonb_build_array(person));
      else
        d:=jsonb_set(d,array['students',pos_::text],prior_||person);
      end if;
      if canonical is null and not sample then
        d:=jsonb_set(d,'{classes}',coalesce(d->'classes','[]')||jsonb_build_array(room));
      end if;
      rev:=gen_random_uuid();
      d:=d || jsonb_build_object('gradeRevision',rev);
      insert into btad_internal.student_history(actor,student_id,operation,revision,old_room,new_room,old_number,new_number)
        values(acct->>'username',target_,e->>'op',rev,prior_->>'class',room,prior_->>'number',num);
    else
      if exists(select 1 from jsonb_array_elements(changes) delta join jsonb_array_elements(d->'students') s on s->>'id'=delta->>'studentId'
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
  
    end if;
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
  return jsonb_build_object('role',role_,'students',profiles,'classes',case when role_='admin' then d->'classes' else '[]'::jsonb end,'grades',scores,
    'school',d->'siteContent'->'schoolName','terms',d->'terms','academicYears',d->'academicYears',
    'revision',coalesce(d->>'gradeRevision','0'));
end $$;
revoke all on function btad_internal.portal(jsonb) from public,anon,authenticated;
grant execute on function btad_internal.portal(jsonb) to service_role;