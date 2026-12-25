import { present } from "./transcript.js";

// These public practice identities are local-only. They never authenticate to the database.
const roles = new Map([["demo.student","student"],["demo.teacher","teacher"],["demo.admin","admin"]]);
const storageKey = "btad.practice.v2";
// Retire only the earlier practice roster. Leave unrelated session data alone.
try { sessionStorage.removeItem("btad.practice.v1"); } catch {}
let memory;
export function resetPractice() {
  memory = null;
  try { sessionStorage.removeItem(storageKey); } catch {}
}

function practiceState() {
  if (memory) return memory;
  try {
    const cached = sessionStorage.getItem(storageKey);
    if (cached) return JSON.parse(cached);
  } catch {}
  const examples = [
    ["กานต์ แสงอรุณ", [85, 72, 91]],
    ["ณิชา ใจมั่น", [65, 79.5, 82]],
    ["ธันวา วงศ์วารี", [54, 60, 77]],
    ["ปุณณ์ รุ่งเรือง", [90, 95, 100]],
    ["เมธา ฟ้าใส", [69, 50, 84]],
    ["พลอย ชื่นบาน", [75, 84, 88]],
    ["วายุ ดวงดี", [61, 74, 80]],
    ["ศิริน นทีทอง", [88, 92, 78]],
    ["อิงฟ้า ใจงาม", [72, 83, 95]],
    ["ภูมิ ต้นกล้า", [95, 89, 93]],
  ];
  const students = examples.map(([name],i)=>({
    id:"practice-"+(101+i), studentCode:"DEMO"+(101+i), name,
    class:i < 5 ? "ห้องทดลอง 1" : "ห้องทดลอง 2", number:(i%5)+1, demo:true
  }));
  const grades = students.flatMap((s,i)=>["ภาษาไทย","คณิตศาสตร์","คอมพิวเตอร์"].map((subject,j)=>({
    id:s.id+"-"+j, studentId:s.id, termId:"t2", subject,
    score:examples[i][1][j]
  })));
  return {revision:"0",students,grades,academicYears:[{id:"y",label:"2569"}],
    terms:[{id:"t1",academicYearId:"y",termNumber:1,status:"closed"},
      {id:"t2",academicYearId:"y",termNumber:2,isCurrent:true,status:"open"}]};
}

function apply(state, change) {
  const { op,studentId,termId,id,subject,score } = change;
  const person = state.students.find(s=>s.id===studentId);
  if (op==="student_add" || op==="student_edit") {
    const {code,name,group,number} = change;
    if (!name?.trim() || !group?.trim() || !Number.isInteger(number) || number<1 || number>9999)
      throw new Error("ตรวจสอบชื่อ ห้อง และเลขที่");
    if (state.students.some(s=>s.id!==studentId && s.class.toLowerCase()===group.toLowerCase() && s.number===number))
      throw new Error("เลขที่นี้มีผู้ใช้ในห้องแล้ว");
    if (op==="student_add") {
      if (!/^DEMO[a-zA-Z0-9_.-]*$/i.test(code) || state.students.some(s=>s.studentCode.toUpperCase()===code.toUpperCase()))
        throw new Error("ใช้รหัสที่ขึ้นต้นด้วย DEMO และไม่ซ้ำ");
      state.students.push({id:crypto.randomUUID(),studentCode:code,name,class:group,number,demo:true});
    } else {
      if (!person) throw new Error("ไม่พบนักเรียน");
      Object.assign(person,{name,class:group,number});
    }
    return;
  }
  if (!person || !state.terms.some(t=>t.id===termId && t.status==="open")) throw new Error("ตรวจสอบนักเรียนและเทอม");
  const rows = state.grades.filter(g=>g.studentId===studentId && g.termId===termId);
  const old = rows.find(g=>g.id===id);
  if (op!=="add" && !old) throw new Error("ไม่พบรายการ");
  if (op==="delete") {
    state.grades = state.grades.filter(g=>g!==old);
    return;
  }
  if (!subject?.trim() || !Number.isFinite(score) || score<0 || score>100) throw new Error("ตรวจรายการคะแนน");
  if (rows.some(g=>g!==old && g.subject.toLowerCase()===subject.toLowerCase())) throw new Error("วิชาซ้ำ");
  if (op==="add") state.grades.push({id:crypto.randomUUID(), studentId, termId, subject, score});
  else if (op==="edit") Object.assign(old,{subject,score});
  else throw new Error("ไม่พบคำสั่งนี้");
}

export async function portal(body) {
  const login = body.username.trim().toLowerCase();
  const studentCode = /^demo(?:10[1-9]|110)$/.test(login) ? login.toUpperCase() : null;
  const role = studentCode ? "student" : roles.get(login);
  if (!role) return fetch("/api/grades",{
    method:"POST", headers:{"Content-Type":"application/json"},
    body:JSON.stringify(body), signal:AbortSignal.timeout(18000)
  });
  if (body.password!=="BTADdemo26") return Response.json({error:"รหัสผ่านบัญชีทดลองไม่ถูกต้อง"},{status:401});
  const state = structuredClone(practiceState());
  if (body.changes) {
    if (role!=="admin" || !body.demo) return Response.json({error:"ไม่มีสิทธิ์"},{status:403});
    if (state.revision!==body.revision) return Response.json({error:"ข้อมูลเปลี่ยนแล้ว กรุณาเข้าสู่ระบบใหม่"},{status:409});
    try { body.changes.forEach(e=>apply(state,e)); }
    catch (err) { return Response.json({error:err.message},{status:400}); }
    state.revision = crypto.randomUUID();
    memory = state;
    try { sessionStorage.setItem(storageKey,JSON.stringify(state)); } catch {}
  }
  if (role==="student") {
    state.students = state.students.filter(s=>s.studentCode===(studentCode ?? "DEMO101"));
    if (state.students.length !== 1) return Response.json({error:"ไม่พบนักเรียนทดลอง"},{status:401});
    state.grades = state.grades.filter(g=>g.studentId===state.students[0].id);
  }
  return Response.json({...present({...state,role}),practice:true});
}
