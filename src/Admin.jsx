import React, { useState } from "react";
import { prepare, template, readFile } from "./imports.js";

export default function Admin({ person, term, people, revision, username, saved, busy, setBusy }) {
  const [editing, setEditing] = useState(null);
  const [subject, setSubject] = useState("");
  const [score, setScore] = useState("");
  const [errors, setErrors] = useState([]);
  const [pending, setPending] = useState([]);
  const [notice, setNotice] = useState("");
  if (!term || term.locked) return <p className="sp-no-print">ภาคเรียนนี้ปิดรับคะแนนแล้ว ดูได้อย่างเดียว</p>;

  function edit(row) {
    setEditing(row || null);
    setSubject(row?.subject || "");
    setScore(row?.score === "—" ? "" : String(row?.score ?? ""));
    setErrors([]); setNotice(""); setPending([]);
  }
  function single(remove) {
    setNotice(""); setErrors([]);
    if (remove) {
      setPending([{op:"delete", id:remove.id, studentId:person.id, termId:term.id,
        subject:remove.subject, before:remove.score, name:person.name, code:person.code}]);
      return;
    }
    const check = prepare([{number:1, values:[person.code,subject,score]}], [person], term.id);
    if (check.errors.length) return setErrors(check.errors);
    const change = check.edits[0];
    if (change.id && change.id !== editing?.id) return setErrors(["วิชานี้มีอยู่แล้ว กรุณาเลือกแก้ไขจากตาราง"]);
    setPending([{...change,id:editing?.id, op:editing ? "edit" : "add",before:editing?.score,oldSubject:editing?.subject}]);
  }

  async function excel(file) {
    setBusy(true); setErrors([]); setNotice("");
    try {
      if (!file) {
        const bytes = await template(people);
        const url = URL.createObjectURL(new Blob([bytes], {type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
        const link = document.createElement("a");
        link.href = url;
        link.download = person.demo ? "BTAD-demo.xlsx" : "BTAD-grades.xlsx";
        link.click();
        setTimeout(() => URL.revokeObjectURL(url),30000);
      } else {
        if (!/\.xlsx$/i.test(file.name) || file.size > 2097152) throw new Error("ใช้ไฟล์ .xlsx ไม่เกิน 2 MB");
        const rows = await readFile(await file.arrayBuffer());
        const check = prepare(rows,people,term.id);
        setErrors(check.errors); setPending(check.edits);
      }
    } catch (e) { setErrors([/^[ก-๙]/.test(e.message) ? e.message : "อ่านไฟล์ไม่ได้ กรุณาลองใช้แม่แบบ Excel"]); }
    finally { setBusy(false); }
  }

  async function submit(e) {
    e.preventDefault();
    if (busy || !pending.length) return;
    const pass = e.currentTarget.elements.confirmPassword;
    const password = pass.value;
    pass.value = "";
    setBusy(true); setErrors([]);
    try {
      const response = await fetch("/api/grades", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body: JSON.stringify({ username,password,revision,demo:person.demo,
          changes:pending.map(({op,studentId,termId,id,subject,score})=>({op,studentId,termId,id,subject,score})) }),
        signal:AbortSignal.timeout(18000)
      });
      const data = await response.json();
      if (!response.ok || data.role !== "admin") {
        setErrors([data.error || "บันทึกไม่ได้ กรุณาตรวจสอบอีกครั้ง"]); return;
      }
      saved(data);
      edit(null);
      setNotice("บันทึกแล้ว " + pending.length + " รายการ · คำนวณผลการเรียนใหม่แล้ว");
    } catch { setErrors(["ยังยืนยันผลไม่ได้ กรุณาเข้าสู่ระบบใหม่เพื่อตรวจสอบก่อนลองอีกครั้ง"]); }
    finally { setBusy(false); }
  }

  return (
    <section className="sp-directory sp-no-print grade-editor">
      <h2>จัดการเกรด · {person.name} ({person.code})</h2>
      <p>{person.demo ? "ข้อมูลตัวอย่าง" : "ข้อมูลจริง"} · {term.label}</p>
      {pending.length ? <form onSubmit={submit}>
        <h3>ตรวจสอบก่อนบันทึก {pending.length} รายการ</h3>
        <div className="sp-table-responsive"><table className="sp-report-table">
          <thead><tr><th>รายการ</th><th>นักเรียน</th><th>วิชา</th><th>เดิม</th><th>ใหม่</th></tr></thead>
          <tbody>{pending.map((c,i)=><tr key={i}>
            <td>{{add:"เพิ่ม",edit:"แก้ไข",delete:"ลบ"}[c.op]}</td>
            <td>{c.name} ({c.code})</td><td>{c.oldSubject && c.oldSubject !== c.subject ? c.oldSubject+" → " : ""}{c.subject}</td>
            <td>{c.before ?? "—"}</td><td>{c.score ?? "ลบ"}</td>
          </tr>)}</tbody>
        </table></div>
        <label>ยืนยันด้วยรหัสผ่านแอดมิน
          <input className="sp-input" type="password" autoComplete="current-password" name="confirmPassword" required disabled={busy} />
        </label>
        <div className="sp-grade-head-actions">
          <button className="sp-btn-primary" disabled={busy}>{busy ? "กำลังบันทึก…" : pending[0].op === "delete" ? "ยืนยันลบเกรด" : "ยืนยันบันทึก"}</button>
          <button type="button" className="sp-btn-secondary" disabled={busy} onClick={()=>{setPending([]);setErrors([]);}}>ยกเลิก</button>
        </div>
      </form> : <>
        <div className="sp-table-responsive"><table className="sp-report-table">
          <thead><tr><th>วิชา</th><th>คะแนน</th><th>จัดการ</th></tr></thead>
          <tbody>{term.rows.map(r=><tr key={r.id}>
            <td>{r.subject}</td><td>{r.score}</td><td>
              <button className="sp-btn-secondary" disabled={busy} onClick={()=>edit(r)}>แก้ไข</button>{" "}
              <button className="sp-btn-secondary danger" disabled={busy} onClick={()=>single(r)}>ลบ</button>
            </td>
          </tr>)}</tbody></table></div>
        <form onSubmit={e=>{e.preventDefault();single(null);}}>
          <div className="sp-filters">
            <label>รายวิชา<input className="sp-input" value={subject} onChange={e=>setSubject(e.target.value)} required maxLength={160} /></label>
            <label>คะแนนเต็ม 100<input type="number" className="sp-input" min="0" max="100" step="any" required value={score} onChange={e=>setScore(e.target.value)} /></label>
          </div>
          <button className="sp-btn-primary" disabled={busy}>{editing ? "ตรวจสอบการแก้ไข" : "เพิ่มเกรด"}</button>{" "}
          {editing && <button className="sp-btn-secondary" type="button" onClick={()=>edit(null)}>ยกเลิก</button>}
        </form>
        <details>
          <summary>นำเข้า Excel · {person.demo ? "เฉพาะข้อมูลตัวอย่าง" : "เฉพาะนักเรียนจริง"} ({people.length} คน)</summary>
          <p>ใช้ไฟล์ .xlsx มี 3 คอลัมน์ รหัสนักเรียน รายวิชา คะแนน ลบแถวที่ไม่ใช้ เก็บเลขศูนย์นำหน้ารหัส และไม่ใช้สูตร</p>
          <p>นำเข้าได้หลายคนในภาคเรียนที่เลือก วิชาที่ตรงกันจะเปลี่ยนคะแนนหลังยืนยัน</p>
          <div className="sp-grade-head-actions">
            <button className="sp-btn-secondary" disabled={busy} onClick={()=>excel(null)}>ดาวน์โหลดแม่แบบ Excel</button>
            <input type="file" accept=".xlsx" aria-label="เลือกไฟล์ Excel" disabled={busy}
              onChange={e=>{const file=e.target.files[0];e.target.value="";if(file)excel(file);}} />
          </div>
        </details>
      </>}
      {errors.length>0 && <div role="alert" className="grade-errors">{errors.map((message,i)=><p key={i}>{message}</p>)}</div>}
      {notice && <p role="status" style={{color:"#126e45"}}>{notice}</p>}
    </section>
  );
}
