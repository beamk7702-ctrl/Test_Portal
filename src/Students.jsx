import React, { useState } from "react";
import { portal } from "./demo.js";

export default function Students({ session, selected, people, groups, group, demo, busy, setBusy, saved }) {
  const [mode, setMode] = useState("");
  const [room, setRoom] = useState("");
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [summary, setSummary] = useState(null);
  const adding = mode === "add";
  const rooms = [...new Set([...groups, ...(demo ? [] : session.classes || [])])].sort((a,b)=>a.localeCompare(b,"th",{numeric:true}));
  function open(next) {
    setError(""); setMode(next); setConfirming(false);
    setRoom(next === "edit" ? selected.group || "" : group || "");
  }
  if (!mode) return <div className="sp-grade-head-actions roster-actions">
    <button type="button" className="sp-btn-primary" disabled={busy} onClick={()=>open("add")}>+ เพิ่มนักเรียน{demo ? "ตัวอย่าง" : ""}</button>
    {selected && <button type="button" className="sp-btn-secondary" disabled={busy} onClick={()=>open("edit")}>แก้ไขข้อมูล / ย้ายห้อง</button>}
  </div>;

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const name = String(values.get("studentName")).trim();
    const code = adding ? String(values.get("code")).trim() : selected.code;
    const number = Number(values.get("number"));
    const dest = (room === "__other__" ? String(values.get("newRoom")) : room).trim();
    const initialPassword = values.get("initialPassword");
    setError("");
    if (!name || !dest || !number || !code) return setError("กรุณากรอกข้อมูลให้ครบ");
    if (adding && /^DEMO/i.test(code)!==demo) return setError(demo ? "รหัสตัวอย่างต้องขึ้นต้นด้วย DEMO" : "รหัสที่ขึ้นต้นด้วย DEMO สงวนไว้สำหรับข้อมูลตัวอย่าง");
    if (adding && people.some(r=>String(r.code).toLowerCase()===code.toLowerCase())) return setError("รหัสนักเรียนนี้มีอยู่แล้ว");
    if (people.some(r=>(adding || r.id!==selected.id) && (r.group || "").toLowerCase()===dest.toLowerCase() && Number(r.number)===number))
      return setError("เลขที่นี้มีผู้ใช้ในห้องแล้ว กรุณาเลือกเลขที่อื่น");
    if (adding && !demo && initialPassword!==values.get("repeat")) return setError("รหัสผ่านนักเรียนสองช่องไม่ตรงกัน");
    const change = {op:adding?"student_add":"student_edit", studentId:adding?undefined:selected.id,
      code,name,number,group:dest};
    if (!confirming || JSON.stringify(change)!==JSON.stringify(summary)) {
      setSummary(change); setConfirming(true); return;
    }
    const password = values.get("adminPassword");
    form.elements.adminPassword.value = "";
    setBusy(true);
    try {
      const response = await portal({username:session.username,password,revision:session.revision,demo,
        changes:[{...change,initialPassword:adding && !demo ? initialPassword : undefined}]});
      const data = await response.json();
      if (!response.ok || data.role!=="admin") {
        setError(data.error || "บันทึกไม่ได้"); setConfirming(false); return;
      }
      const updated = data.reports.find(r=>adding ? r.code===code : r.id===selected.id);
      setMode("");
      saved(data,updated,adding);
    } catch { setError("ยังยืนยันผลไม่ได้ กรุณาเข้าสู่ระบบใหม่เพื่อตรวจสอบก่อนลองอีกครั้ง"); }
    finally { setBusy(false); }
  }
  return <form className="roster-form" onSubmit={submit} method="post" autoComplete="off">
    <h2>{adding ? "เพิ่มนักเรียน" : "แก้ไขข้อมูล / ย้ายห้อง"} · {demo ? "ข้อมูลตัวอย่าง" : "ข้อมูลจริง"}</h2>
    <div hidden={confirming}>
      <div className="sp-filters">
        <label>รหัสนักเรียน
          <input className="sp-input" name="code" required defaultValue={adding?"":selected.code} readOnly={!adding}
            maxLength={40} pattern={adding?"[a-zA-Z0-9_.\\-]+":undefined} placeholder={demo?"DEMO111":"เช่น 00125"}/>
        </label>
        <label>ชื่อ-นามสกุล<input className="sp-input" name="studentName" required maxLength={140} defaultValue={adding?"":selected.name}/></label>
        <label>ห้องเรียน
          <select className="sp-select" value={room} required onChange={e=>setRoom(e.target.value)}>
            <option value="">เลือกห้องเรียน</option>
            {rooms.map(g=><option key={g} value={g}>{g}</option>)}
            <option value="__other__">+ เพิ่มห้องใหม่</option>
          </select>
        </label>
        {room==="__other__" && <label>ชื่อห้องใหม่<input className="sp-input" name="newRoom" required maxLength={60} placeholder="เช่น ปวส.2/3" /></label>}
        <label>เลขที่<input className="sp-input" type="number" min="1" max="9999" name="number" required defaultValue={adding?"":selected.number}/></label>
      </div>
      {adding && !demo && <>
        <p>ชื่อเข้าใช้คือรหัสนักเรียน ตั้งรหัสผ่านอย่างน้อย 10 ตัวอักษรแยกจากรหัสผ่านแอดมิน</p>
        <div className="sp-filters">
          <label>รหัสผ่านนักเรียน<input className="sp-input" type="password" autoComplete="new-password" name="initialPassword" minLength={10} maxLength={72} required /></label>
          <label>ยืนยันรหัสผ่านนักเรียน<input className="sp-input" type="password" autoComplete="new-password" name="repeat" required /></label>
        </div>
      </>}
      {adding && demo && <p>เพิ่มเฉพาะรายชื่อสำหรับทดลองจัดห้องและกรอกคะแนน ไม่มีบัญชีเข้าใช้ใหม่</p>}
      {!adding && <p>คงรหัสนักเรียน บัญชีเข้าใช้ และผลการเรียนทุกเทอมไว้</p>}
    </div>
    {confirming && <>
      <strong>{summary.name} · {summary.code}</strong>
      <p>{!adding && (selected.group+" เลขที่ "+selected.number+" → ")}{summary.group} เลขที่ {summary.number}</p>
      <label>รหัสผ่านแอดมิน{session.practice ? "จำลอง" : ""} เพื่อยืนยัน
        <input type="password" className="sp-input" name="adminPassword" autoComplete="off" required disabled={busy}/>
      </label>
    </>}
    {error && <p role="alert" className="grade-errors">{error}</p>}
    <div className="sp-grade-head-actions roster-actions">
      <button type="submit" className="sp-btn-primary" disabled={busy}>{busy?"กำลังบันทึก…":confirming?"ยืนยันบันทึก":"ตรวจสอบข้อมูล"}</button>
      {confirming && <button type="button" className="sp-btn-secondary" disabled={busy} onClick={()=>setConfirming(false)}>กลับไปแก้ไข</button>}
      <button type="button" className="sp-btn-secondary" disabled={busy} onClick={()=>open("")}>ยกเลิก</button>
    </div>
  </form>;
}
