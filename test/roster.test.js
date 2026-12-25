import test from "node:test";
import assert from "node:assert/strict";
import { portal, resetPractice } from "../src/demo.js";
import { lookup } from "../server/report.js";

test("demo identities share only synthetic data and never call the network",async t=>{
  const network=t.mock.method(globalThis,"fetch",async()=>{throw new Error("network");});
  resetPractice();
  const password="BTADdemo26";
  const open=async role=>(await portal({username:"demo."+role,password})).json();
  const staff=await open("admin");
  assert.equal(staff.reports.length,10);
  assert.ok(staff.reports.every(r=>r.demo));
  assert.deepEqual(staff.reports.map(r=>r.code),Array.from({length:10},(_,i)=>"DEMO"+(101+i)));
  assert.equal(new Set(staff.reports.map(r=>r.group+"-"+r.number)).size,10);
  assert.ok(staff.reports.every(r=>r.terms[0].rows.length===3));
  for (const report of (await open("teacher")).reports) {
    const username=report.code;
    const one=await (await portal({username,password})).json();
    assert.equal(one.role,undefined);
    assert.equal(one.practice,true);
    assert.equal(one.code,username);
    assert.equal(one.reports,undefined);
    assert.deepEqual(one.terms,report.terms);
    assert.equal((await portal({username,password:"wrong"})).status,401);
    assert.equal((await portal({username,password,demo:true,changes:[]})).status,403);
    assert.equal((await lookup({username,password}))[0],401);
  }
  const person=staff.reports[0];
  const post=(role,revision,change)=>portal({username:"demo."+role,password,demo:true,revision,changes:[change]});
  const move={op:"student_edit",studentId:person.id,group:"Test room",name:"Moved",number:15};
  assert.equal((await post("teacher","0",move)).status,403);
  assert.equal((await post("student","0",move)).status,403);
  const next=await (await post("admin","0",move)).json();
  const student=await open("student");
  assert.equal(student.group,"Test room");
  assert.equal(student.terms[0].rows[0].score,85);
  assert.equal(student.reports,undefined);
  const add={op:"student_add",code:"DEMO111",name:"Six",group:"Test room",number:16};
  const updated=await (await post("admin",next.revision,add)).json();
  assert.equal((await open("teacher")).reports.length,11);
  assert.equal((await post("admin",next.revision,add)).status,409);
  const grade={op:"edit",studentId:person.id,termId:"t2",id:person.terms[0].rows[0].id,subject:"ภาษาไทย",score:71};
  assert.equal((await post("admin",updated.revision,grade)).status,200);
  assert.equal((await open("student")).terms[0].rows[0].score,71);
  assert.equal((await portal({username:"demo.admin",password:"wrong"})).status,401);
  assert.equal((await lookup({username:"demo.admin",password}))[0],401);
  resetPractice();
  assert.equal((await open("teacher")).reports.length,10);
  assert.equal(network.mock.callCount(),0);
});

test("student requests pass an allowlist and never pass role or edited login secrets",async t=>{
  process.env.SUPABASE_URL="https://example.invalid";
  process.env.SUPABASE_ANON_KEY="mock";
  const fn=t.mock.method(globalThis,"fetch",async()=>Response.json({error:"denied"}));
  const q={username:"staff",password:"mock",revision:"v",demo:false,
    changes:[{op:"student_edit",role:"admin",studentId:"s",initialPassword:"invalid",name:"X",group:"A",number:2}]};
  assert.equal((await lookup(q))[0],403);
  const payload=JSON.parse(fn.mock.calls[0].arguments[1].body);
  assert.deepEqual(payload.changes[0],{op:"student_edit",studentId:"s",name:"X",group:"A",number:2});
});
