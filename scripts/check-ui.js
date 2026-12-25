import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { present } from "../server/report.js";

const server = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  appType: "custom"
});
try {
  const { default: App, StudentGrades, StaffGrades } = await server.ssrLoadModule("/src/App.jsx");
  const render = (component, props) => renderToStaticMarkup(React.createElement(component, props));
  const login = render(App);
  assert.doesNotMatch(login, /demo-login|บัญชีทดลอง|demo\.(student|teacher|admin)|BTADdemo26|เริ่มการทดลองใหม่|DEMO10[1-9]|DEMO110/);
  assert.match(login, /สำหรับนักเรียน ครู และผู้ดูแลระบบ/);
  assert.doesNotMatch(login, /ลงทะเบียน|ส่งงาน|เช็คชื่อ|เช็กชื่อ|เข้าสู่ระบบครู/);
  const state = {
    role:"student",
    students: [{ id: "a", name: "ตัวอย่าง" }],
    academicYears: [{ id: "y", label: "2569" }],
    terms: [{ id: 1, academicYearId: "y", termNumber: 1, isCurrent: true, status:"open" },
      { id: 2, academicYearId: "y", termNumber: 2 }],
    grades: [{ studentId: "a", score: 76, subject: "ภาษาไทย", termId: 1 }]
  };
  const student = present(state);
  const report = render(StudentGrades, { student, onLogout: () => {} });
  for (const text of ["ภาษาไทย", "76/100", "3.50", "ดาวน์โหลด PDF", "พิมพ์เอกสาร", "ออกจากระบบ"]) {
    assert.ok(report.includes(text), text);
  }
  assert.doesNotMatch(report, /<input|<textarea|ส่งงาน|บันทึกเกรด/);
  assert.match(render(StudentGrades, { student: { ...student, terms: [] } }), /ยังไม่มีข้อมูลภาคเรียน/);
  for (const role of ["teacher", "admin"]) {
    const session = present({ ...state, role });
    const directory = render(StaffGrades, { session, onLogout: () => {} });
    assert.match(directory, /ค้นหานักเรียน/);
    const onlyExamples = render(StaffGrades, {session:{...session, reports:session.reports.map(r=>({...r,name:"RosterExample",demo:true}))},onLogout:()=>{}});
    assert.match(onlyExamples,/RosterExample/);
    assert.match(directory, /ตัวอย่าง/);
    assert.match(directory, /ออกจากระบบ/);
    if(role === "admin") assert.match(directory,/เพิ่มนักเรียน/);
    else assert.doesNotMatch(directory,/เพิ่มนักเรียน/);
    assert.doesNotMatch(directory, /เพิ่มเกรด|แก้ไขเกรด|บันทึกเกรด|76\/100/);
    const selected = render(StudentGrades, { student: session.reports[0],
      management:role === "admin" ? {people:session.reports} : null });
    assert.match(selected, /76\/100/);
    if (role === "admin") {
      assert.match(selected,/เพิ่มเกรด/);
      assert.match(selected,/นำเข้า Excel/);
      assert.match(selected,/แก้ไข/);
      assert.match(selected,/ลบ/);
    } else assert.doesNotMatch(selected, /<input|<textarea|เพิ่มเกรด|แก้ไข|นำเข้า Excel/);
  }
  console.log("Login, read-only transcript and empty term render passed.");
} finally {
  await server.close();
}
