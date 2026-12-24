import test from 'node:test';
import assert from 'node:assert/strict';
import { present, lookup } from '../server/report.js';
import { prepare, template, readFile } from '../src/imports.js';

const state = {
  role:"admin", revision:"v1",
  students: [{id:"a",studentCode:"0001",name:"One",phone:"hidden"},{id:"b",studentCode:"DEMO02",name:"Two",demo:true}],
  academicYears:[{id:"y",label:"2569"}],
  terms:[{id:"t2",academicYearId:"y",termNumber:2,status:"open",isCurrent:true},
    {id:"t1",academicYearId:"y",termNumber:1,status:"closed"}],
  grades:[{id:"one",studentId:"a",termId:"t1",subject:"ไทย",score:80},
    {id:"two",studentId:"a",termId:"t2",subject:"ไทย",score:0},
    {id:"three",studentId:"a",termId:"t2",subject:"อังกฤษ",score:null}]
};
process.env.SUPABASE_URL="https://example.invalid";
process.env.SUPABASE_ANON_KEY="mock";
test("roles, ordering, locked terms, missing scores and cumulative GPA",()=>{
  const session=present(state);
  const [now,old]=session.reports[0].terms;
  assert.equal(now.gpa,"0.00");
  assert.equal(now.gpax,"2.00");
  assert.equal(now.rows[1].grade,"—");
  assert.equal(old.locked,true);
  assert.equal(old.gpax,"4.00");
  assert.equal(session.reports[1].demo,true);
  assert.doesNotMatch(JSON.stringify(session),/hidden/);
  const teacher=present({...state,role:"teacher"});
  assert.equal(teacher.reports[0].id,undefined);
  assert.equal(teacher.revision,undefined);
  assert.throws(()=>present({...state,role:"student"}));
  assert.throws(()=>present({...state,role:"unknown"}));
});
test("authorization is server-derived, unknown fields are ignored, stale writes fail",async t=>{
  const mock=t.mock.method(globalThis,"fetch",async()=>Response.json({...state,role:"student",students:state.students.slice(0,1)}));
  const login={username:"student",password:"mock"};
  assert.equal((await lookup({}))[0],400);
  const [code,data]=await lookup({...login,role:"admin",studentId:"b",score:100});
  assert.equal(code,200);
  assert.equal(data.name,"One");
  assert.deepEqual(JSON.parse(mock.mock.calls[0].arguments[1].body),login);
  const edit={...login,demo:false,revision:"v1",changes:[{op:"delete",id:"one"}]};
  assert.equal((await lookup(edit))[0],403);
  for (const [error,status] of Object.entries({auth:401,denied:403,locked:403,conflict:409,duplicate:409,invalid:400,service:503})) {
    mock.mock.mockImplementation(async()=>Response.json({error}));
    assert.equal((await lookup(edit))[0],status);
  }
});
test("Excel template round trip preserves leading zeros and rejects partial / mixed imports", async()=>{
  const people=present(state).reports.slice(0,1);
  const bytes=await template(people);
  const rows=await readFile(bytes);
  assert.equal(rows[0].values[0],"0001");
  const batch = items=>prepare(items.map((values,i)=>({values,number:i+2})),people,"t2");
  const ok=batch([["0001","ไทย",79.5],["0001","ศิลปะ",100],["0001","วิทย์",0]]);
  assert.deepEqual(ok.edits.map(e=>e.op),["edit","add","add"]);
  const bad=batch([["0001","ไทย",80],["0001"," ไทย ",60],["0001","A",null],["0001","B",101],
    ["DEMO02","อังกฤษ",60],["0001","C",{formula:"1+1"}],["0001","D",-1]]);
  assert.equal(bad.errors.length,6);
  assert.equal(bad.edits.length,0);
  assert.equal(prepare(rows,people,"t1").edits.length,0);
});
