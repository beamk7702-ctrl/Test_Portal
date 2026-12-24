import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { reportFor } from "../server/report.js";

const server = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  appType: "custom"
});
try {
  const { default: App, StudentGrades } = await server.ssrLoadModule("/src/App.jsx");
  const render = (component, props) => renderToStaticMarkup(React.createElement(component, props));
  const login = render(App);
  assert.match(login, /เข้าสู่ระบบนักเรียน/);
  assert.doesNotMatch(login, /ลงทะเบียน|ส่งงาน|เช็คชื่อ|เช็กชื่อ|เข้าสู่ระบบครู/);
  const state = {
    users: [{ username: "demo", password: "mock", role: "student", studentId: "a" }],
    students: [{ id: "a", name: "ตัวอย่าง" }],
    academicYears: [{ id: "y", label: "2569" }],
    terms: [{ id: 1, academicYearId: "y", termNumber: 1, isCurrent: true },
      { id: 2, academicYearId: "y", termNumber: 2 }],
    grades: [{ studentId: "a", score: 76, subject: "ภาษาไทย", termId: 1 }]
  };
  const student = reportFor(state, "demo", "mock");
  const report = render(StudentGrades, { student });
  for (const text of ["ภาษาไทย", "76/100", "3.50", "ดาวน์โหลด PDF", "พิมพ์เอกสาร", "ออกจากระบบ"]) {
    assert.ok(report.includes(text), text);
  }
  assert.doesNotMatch(report, /<input|<textarea|ส่งงาน|บันทึกเกรด/);
  assert.match(render(StudentGrades, { student: { ...student, terms: [] } }), /ยังไม่มีข้อมูลภาคเรียน/);
  console.log("Login, read-only transcript and empty term render passed.");
} finally {
  await server.close();
}
