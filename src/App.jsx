import Students from "./Students.jsx";
import { portal, resetPractice } from "./demo.js";
import Admin from "./Admin.jsx";
import React, { useState } from "react";
import { AlertCircle, Eye, EyeOff, LogOut, Download, Printer } from "lucide-react";

const LOGO = "/seal.jpg";
const SCHOOL = "วิทยาลัยอาชีวศึกษาเทคนิคบริหารธุรกิจกรุงเทพ";

function Login({ onLogin }) {
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    setBusy(true);
    setShowPw(false);
    setError("");
    try {
      const response = await portal(Object.fromEntries(new FormData(form)));
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่");
        return;
      }
      const username = form.elements.username.value.trim();
      form.reset();
      onLogin(data.role === "admin" ? {...data, username} : data);
    } catch {
      setError("เชื่อมต่อระบบไม่ได้ กรุณาลองใหม่");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="sp-login-wrap">
      <form className="sp-login-card" method="post" onSubmit={handleSubmit}>
        <div className="sp-login-brand">
          <img src={LOGO} alt="ตราวิทยาลัย" className="sp-seal" />
          <div>
            <div className="sp-brand-name">{SCHOOL}</div>
            <div className="sp-brand-tag">ระบบสมุดพกออนไลน์ · ตรวจสอบผลการเรียน</div>
            <div className="sp-brand-project">Web-Based Student Grade Reporting System</div>
          </div>
        </div>
        <h1>เข้าสู่ระบบ</h1>
        <div className="sp-page-sub">สำหรับนักเรียน ครู และผู้ดูแลระบบ</div>
        <label className="sp-label" htmlFor="username">ชื่อผู้ใช้ หรือ อีเมล (Username or Email)</label>
        <input className="sp-input" id="username" name="username" autoComplete="username" autoCapitalize="none" placeholder="username หรือ email" required />
        <label className="sp-label" htmlFor="password">รหัสผ่าน</label>
        <div className="sp-password-field">
          <input className="sp-input" id="password" name="password" type={showPw ? "text" : "password"} autoComplete="current-password" placeholder="password" required />
          <button type="button" className="sp-password-toggle" onClick={() => setShowPw(v => !v)} aria-label={showPw ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}>
            {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>
        {error && <div className="sp-error" role="alert"><AlertCircle size={16} /> {error}</div>}
        <button type="submit" className="sp-btn-primary sp-login-submit" disabled={busy}>{busy ? "กำลังตรวจสอบ..." : "เข้าสู่ระบบ"}</button>
        <details className="demo-login">
          <summary>บัญชีทดลอง 3 บทบาท</summary>
          <p>นักเรียน <b>demo.student</b><br/>ครู <b>demo.teacher</b><br/>แอดมิน <b>demo.admin</b></p>
          <p>รหัสผ่านทดลอง <b>BTADdemo26</b></p>
          <p>ใช้ข้อมูลสมมติเท่านั้น การทดลองจะอยู่ในแท็บนี้</p>
          <button type="button" className="sp-btn-secondary" onClick={()=>{
            if (window.confirm("ล้างเฉพาะข้อมูลทดลองและเริ่มต้นใหม่ในแท็บนี้?")) { resetPractice(); setError(""); }
          }}>เริ่มการทดลองใหม่</button>
        </details>
      </form>
    </div>
  );
}

export function StudentGrades({ student, onLogout, management, busy = false }) {
  const { terms } = student;
  const [index, setIndex] = useState(() => Math.max(0, terms.findIndex(t => t.current)));
  const selected = terms[index];
  const { rows: termGrades = [], units: termCredits = 0, totalCredits: cumulativeCredits = 0,
    gpa = "—", gpax = "—" } = selected || {};
  const today = new Date().toLocaleDateString("th-TH", { year: "numeric", month: "long", day: "numeric" });
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState("");

  async function handleDownloadPdf() {
    setPdfError("");
    setPdfBusy(true);
    try {
      const fileName = `ใบเกรด_${student.name}_${selected.label}.pdf`;
      await downloadElementAsPdf("grade-report-content", fileName);
    } catch (err) {
      setPdfError(err.message || "สร้าง PDF ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <div>
      <div className="sp-page-head sp-no-print">
        <div>
          <h1>ผลการเรียน</h1>
          <div className="sp-page-sub">ใบรายงานผลการเรียนรายภาคเรียน (Transcript)</div>
        </div>
        <div className="sp-grade-head-actions">
          <select className="sp-select" aria-label="ภาคเรียน" style={{ width: "auto" }}
            disabled={busy || pdfBusy || !terms.length} value={index}
            onChange={e => { setIndex(Number(e.target.value)); setPdfError(""); }}>
            {!terms.length && <option value={0}>ยังไม่มีข้อมูลภาคเรียน</option>}
            {terms.map((t, i) => <option key={i} value={i}>{t.label}</option>)}
          </select>
          <button className="sp-btn-primary" type="button" disabled={pdfBusy || !selected} onClick={handleDownloadPdf}>
            <Download size={16} /> <span>{pdfBusy ? "กำลังสร้าง PDF..." : "ดาวน์โหลด PDF"}</span>
          </button>
          <button className="sp-btn-secondary" type="button" disabled={!selected} onClick={() => window.print()}>
            <Printer size={16} /> <span>พิมพ์เอกสาร</span>
          </button>
          {onLogout && <button className="sp-btn-secondary" type="button" onClick={onLogout} disabled={pdfBusy}><LogOut size={16} /> ออกจากระบบ</button>}
        </div>
        {pdfError && <div className="sp-error" style={{ width: "100%", marginTop: "8px" }}><AlertCircle size={16} /> {pdfError}</div>}
      </div>

      {management && <Admin key={selected?.id} person={student} term={selected} {...management} />}
      <div className="sp-grade-report-doc" id="grade-report-content">
        <div className="sp-report-header">
          <img src={LOGO} alt="ตราวิทยาลัย" className="sp-report-seal" />
          <div>
            {student.demo && <strong style={{color:"#b34123"}}>ข้อมูลตัวอย่าง · ไม่ใช่ผลการเรียนจริง</strong>}
            <div className="sp-report-college-name">{student.school || SCHOOL}</div>
            <div className="sp-report-subtitle">ใบรายงานผลการเรียนรายภาคเรียน (TRANSCRIPT OF ACADEMIC RECORD)</div>
            <div className="sp-report-subtitle">{selected?.label || "ยังไม่มีข้อมูลภาคเรียน"}</div>
          </div>
        </div>

        <div className="sp-report-student-info">
          <div><span className="sp-report-label">ชื่อ-นามสกุล:</span> {student.name}</div>
          <div><span className="sp-report-label">รหัสประจำตัวนักเรียน:</span> {student.code}</div>
          <div><span className="sp-report-label">ระดับชั้น/กลุ่ม:</span> {student.group || "—"}</div>
          <div><span className="sp-report-label">เลขที่:</span> {student.number ?? "—"}</div>
        </div>

        <div className="sp-table-responsive">
          <table className="sp-report-table">
            <thead><tr><th>ลำดับ</th><th>ชื่อรายวิชา (Subject)</th><th>หน่วยกิต</th><th>คะแนนเต็ม 100</th><th>ระดับผลการเรียน</th></tr></thead>
            <tbody>
              {termGrades.length === 0 ? (
                <tr><td colSpan={5} style={{ textAlign: "center", color: "var(--muted)" }}>ยังไม่มีข้อมูลคะแนนในภาคเรียนนี้</td></tr>
              ) : termGrades.map((g, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  <td>{g.subject}</td>
                  <td>{g.credits.toFixed(1)}</td>
                  <td>{g.score === "—" ? "—" : g.score + "/100"}</td>
                  <td>{g.grade}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="sp-report-summary">
          <div className="sp-report-summary-box">
            <div className="sp-report-summary-label">หน่วยกิตประจำภาค</div>
            <div className="sp-report-summary-value">{termCredits}</div>
          </div>
          <div className="sp-report-summary-box">
            <div className="sp-report-summary-label">GPA ประจำภาค</div>
            <div className="sp-report-summary-value">{gpa}</div>
          </div>
          <div className="sp-report-summary-box">
            <div className="sp-report-summary-label">หน่วยกิตสะสมทั้งหมด</div>
            <div className="sp-report-summary-value">{cumulativeCredits}</div>
          </div>
          <div className="sp-report-summary-box">
            <div className="sp-report-summary-label">GPAX สะสม</div>
            <div className="sp-report-summary-value">{gpax}</div>
          </div>
        </div>

        <div className="sp-report-signatures">
          <div className="sp-report-sign-line">
            <div className="line" />
            <div>ครูที่ปรึกษา/ประจำชั้น</div>
          </div>
          <div className="sp-report-sign-line">
            <div className="line" />
            <div>หัวหน้างานทะเบียนและวัดผล</div>
          </div>
          <div className="sp-report-sign-line">
            <div className="line" />
            <div>ผู้อำนวยการสถานศึกษา</div>
          </div>
        </div>
        <div className="sp-report-date">ออกเอกสาร ณ วันที่ {today}</div>
      </div>
    </div>
  );
}

function loadExternalScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) { resolve(); return; }
    const s = document.createElement("script");
    s.src = src;
    s.onload = () => resolve();
    s.onerror = () => { s.remove(); reject(new Error("โหลดไลบรารีสำหรับสร้าง PDF ไม่สำเร็จ ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่")); };
    document.body.appendChild(s);
  });
}

async function downloadElementAsPdf(elementId, fileName) {
  if (!window.html2canvas) {
    await loadExternalScript("https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js");
  }
  if (!window.jspdf) {
    await loadExternalScript("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js");
  }
  const el = document.getElementById(elementId);
  if (!el) throw new Error("ไม่พบเนื้อหาที่จะบันทึกเป็น PDF");

  // Create an off-screen wrapper with explicit light background
  const wrapper = document.createElement("div");
  wrapper.style.position = "fixed";
  wrapper.style.left = "-9999px";
  wrapper.style.top = "0";
  wrapper.style.zIndex = "-9999";
  wrapper.style.width = "794px";
  wrapper.style.background = "#ffffff";
  wrapper.style.padding = "0";
  wrapper.style.margin = "0";

  // Create clone with dedicated official PDF export styling
  const clone = el.cloneNode(true);
  clone.id = `${elementId}-mobile-export-clone`;
  clone.className = "sp-grade-report-doc sp-pdf-export-mode";
  wrapper.appendChild(clone);
  document.body.appendChild(wrapper);

  let canvas;
  try {
    await document.fonts?.ready;
    await Promise.all(Array.from(clone.querySelectorAll("img"), img => img.decode()));
    canvas = await window.html2canvas(clone, {
      scale: 2,
      backgroundColor: "#ffffff",
      useCORS: true,
      logging: false,
      windowWidth: 1024,
    });
  } finally {
    document.body.removeChild(wrapper);
  }

  const imgData = canvas.toDataURL("image/png");
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF("p", "mm", "a4");
  const pageWidth = 210, pageHeight = 297, margin = 8;
  const usableWidth = pageWidth - margin * 2; // 194 mm
  const usableHeight = pageHeight - margin * 2; // 281 mm
  const imgWidth = usableWidth;
  const imgHeight = (canvas.height * imgWidth) / canvas.width;

  // Single-page auto-fit: If content fits on 1 page or slightly exceeds (within 30% tolerance),
  // scale to fit cleanly on EXACTLY 1 page! Prevents splitting signatures or creating duplicate empty pages!
  if (imgHeight <= usableHeight * 1.3) {
    const scale = Math.min(usableWidth / imgWidth, usableHeight / imgHeight);
    const finalW = imgWidth * scale;
    const finalH = imgHeight * scale;
    const posX = (pageWidth - finalW) / 2;
    const posY = margin + (usableHeight - finalH) / 4;
    pdf.addImage(imgData, "PNG", posX, posY, finalW, finalH);
  } else {
    // For genuinely multi-page documents (e.g. many subjects spanning multiple pages)
    let heightLeft = imgHeight;
    let position = margin;
    pdf.addImage(imgData, "PNG", margin, position, imgWidth, imgHeight);
    heightLeft -= usableHeight;
    while (heightLeft > 0) {
      position = margin - (imgHeight - heightLeft);
      pdf.addPage();
      pdf.addImage(imgData, "PNG", margin, position, imgWidth, imgHeight);
      heightLeft -= usableHeight;
    }
  }

  // Handle Mobile Download (iOS Safari vs Android Chrome & Desktop)
  const pdfBlob = pdf.output("blob");
  const blobUrl = URL.createObjectURL(pdfBlob);
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;

  if (isIOS) {
    // Mobile Safari blocks programmatic click() on blobs; open in new tab to let user save to Files
    const newWin = window.open(blobUrl, "_blank");
    if (!newWin) {
      window.location.href = blobUrl;
    }
  } else {
    // Android & Desktop browsers
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
    }, 2000);
  }
}

export function StaffGrades({ session, onLogout, onSession }) {
  const [group, setGroup] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(null);
  const [demo, setDemo] = useState(() => Boolean(session.practice) ||
    (session.reports.length > 0 && session.reports.every(r => r.demo)));
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const people = session.reports.filter(r => Boolean(r.demo) === demo);
  const groups = [...new Set(people.map(r => r.group).filter(Boolean))]
    .sort((a, b) => String(a).localeCompare(String(b), "th", { numeric: true }));
  const search = query.trim().toLowerCase();
  const visible = people.filter(r =>
    (!group || String(r.group) === group) &&
    [r.code, r.name].some(value => String(value ?? "").toLowerCase().includes(search))
  );

  return (
    <>
      <section className="sp-directory sp-no-print" aria-label="รายชื่อนักเรียน">
        <div className="sp-page-head">
          <div>
            <h1>ค้นหานักเรียน</h1>
            <div className="sp-page-sub">{session.role === "admin" ? "ผู้ดูแลระบบ · จัดการนักเรียนและเกรด" : "ครู · ดูผลการเรียนได้อย่างเดียว"}</div>
          </div>
          <button className="sp-btn-secondary" type="button" disabled={busy} onClick={onLogout}><LogOut size={16} /> ออกจากระบบ</button>
        </div>
        <div className="sp-grade-head-actions">
          {!session.practice && [false,true].map(mode => <button key={String(mode)} type="button" disabled={busy} aria-pressed={mode===demo}
            className={mode === demo ? "sp-btn-primary" : "sp-btn-secondary"}
            onClick={()=>{setMessage("");setDemo(mode);setGroup("");setQuery("");setSelected(null);}}>
            {mode ? "ข้อมูลตัวอย่าง" : "นักเรียนจริง"} ({session.reports.filter(r=>Boolean(r.demo)===mode).length})
          </button>)}
        </div>
        {session.role === "admin" && <>
          <Students key={JSON.stringify([demo,selected?.id,group])} session={session} demo={demo} people={people} selected={selected}
            groups={groups} group={group} busy={busy} setBusy={setBusy}
            saved={(data,person,adding)=>{
              onSession({...data,username:session.username});
              setGroup(person?.group || ""); setQuery(""); setSelected(person || null);
              setMessage((adding?"เพิ่มนักเรียนแล้ว":"บันทึกแล้ว")+" · "+person.name+" · "+person.group+" เลขที่ "+person.number);
            }} />
          {message && <p role="status" style={{color:"#166645"}}>{message}</p>}
        </>}
        <div className="sp-filters">
          <label>ระดับชั้น / กลุ่ม
            <select className="sp-select" disabled={busy} value={group} onChange={e => { setGroup(e.target.value); setSelected(null); }}>
              <option value="">ทุกห้อง</option>
              {groups.map(g => <option key={g} value={g}>{g}</option>)}
            </select>
          </label>
          <label>ชื่อหรือรหัสนักเรียน
            <input className="sp-input" type="search" placeholder="ค้นหานักเรียน" autoComplete="off" disabled={busy} value={query}
              onChange={e => { setQuery(e.target.value); setSelected(null); }} />
          </label>
        </div>
        <p className="sp-page-sub" role="status">{visible.length ? "พบนักเรียน " + visible.length + " คน" : "ไม่พบนักเรียน"}</p>
        <div className="sp-students">
          {visible.map(r => (
            <button className="sp-person" disabled={busy} type="button" key={session.reports.indexOf(r)}
              aria-pressed={selected === r} onClick={() => setSelected(r)}>
              <strong>{r.name}</strong>
              <span>{[r.code, r.group, r.number != null ? "เลขที่ " + r.number : null].filter(Boolean).join(" · ")}</span>
            </button>
          ))}
        </div>
        {!selected && visible.length > 0 && <p className="sp-page-sub">เลือกนักเรียนเพื่อดูใบรายงานผลการเรียน</p>}
      </section>
      {selected && <StudentGrades key={session.reports.indexOf(selected)} student={selected} busy={busy}
        management={session.role === "admin" ? {
          people, busy, setBusy, username: session.username, revision: session.revision,
          saved: data => {
            onSession({...data,username:session.username});
            setSelected(data.reports.find(r=>r.id===selected.id) || null);
          }
        } : null} />}
    </>
  );
}

export default function App() {
  const [session, setSession] = useState(null);
  const logout = () => setSession(null);
  return (
    <div className="sp-app">
      <GlobalStyle />
      {session ? (
        <main className="sp-main">
          {session.practice && <div className="practice-banner sp-no-print">โหมดทดลอง · {session.role==="admin"?"แอดมิน":session.role==="teacher"?"ครู":"นักเรียน"} · ใช้ข้อมูลสมมติเท่านั้น ข้อมูลจะอยู่ในแท็บนี้</div>}
          {session.role === "teacher" || session.role === "admin"
            ? <StaffGrades session={session} onLogout={logout} onSession={setSession} />
            : <StudentGrades student={session} onLogout={logout} />}
        </main>
      ) : <Login onLogin={setSession} />}
    </div>
  );
}

function GlobalStyle() {
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=Kanit:wght@500;600;700&family=Sarabun:wght@400;500;600;700&family=IBM+Plex+Mono:wght@500;700&display=swap');

      html, body { margin:0; padding:0; }

      .sp-app {
        --bg:#F6F7FB; --surface:#FFFFFF; --ink:#111827; --muted:#667085; --line:#E7EAF2;
        --accent:#2748C4; --accent-hover:#1D3AA3; --accent2:#DC2626; --accent2-bg:#FEF1F1;
        --shadow-sm:0 1px 2px rgba(17,24,39,0.05);
        --shadow-card:0 1px 2px rgba(17,24,39,0.04), 0 2px 10px rgba(17,24,39,0.05);
        --shadow-card-hover:0 2px 4px rgba(17,24,39,0.05), 0 8px 24px rgba(17,24,39,0.09);
        --shadow-pop:0 8px 28px rgba(17,24,39,0.16);
        min-height:100vh; display:flex; background:var(--bg); color:var(--ink); font-family:'Sarabun', sans-serif;
        transition: background .2s ease, color .2s ease;
      }
      .sp-app * { box-sizing:border-box; }
      .sp-app h1 { font-family:'Kanit', serif; font-size:1.5rem; font-weight:600; margin:0 0 20px; }
      .sp-seal { width:44px; height:44px; border-radius:50%; object-fit:cover; flex-shrink:0; box-shadow:0 0 0 1px var(--line); }
      .sp-seal-sm { width:36px; height:36px; }
      .sp-login-brand { align-items:center; }
      .sp-brand-name { line-height:1.3; max-width:260px; }
      .sp-main { flex:1; padding:32px 40px; overflow-y:auto; overflow-x:hidden; }

      .sp-login-wrap { flex:1; display:flex; align-items:center; justify-content:center; min-height:100vh; width:100%; background: radial-gradient(circle at top left, #E8ECF7, var(--bg)); }
      .sp-login-card { background:var(--surface); border:1px solid var(--line); border-radius:16px; padding:36px; width:380px; max-width:90vw; box-shadow:var(--shadow-pop); }
      .sp-login-brand { display:flex; gap:12px; align-items:center; margin-bottom:24px; }
      .sp-brand-name { font-family:'Kanit', serif; font-weight:700; font-size:1.02rem; }
      .sp-brand-tag { font-size:0.78rem; color:var(--muted); margin-top:2px; }
      .sp-brand-project { font-family:'IBM Plex Mono', monospace; font-size:0.66rem; color:var(--accent); text-transform:uppercase; letter-spacing:0.06em; margin-top:6px; }
      .sp-login-submit { width:100%; margin-top:8px; }
      .sp-error { display:flex; align-items:center; gap:6px; color:var(--accent2); font-size:0.8rem; margin:4px 0 10px; }
      .sp-grade-report-doc { background:var(--surface); border:1px solid var(--line); border-radius:14px; padding:40px; box-shadow:var(--shadow-card); max-width:800px; margin:0 auto 24px; }
      .sp-report-header { display:flex; align-items:center; gap:18px; border-bottom:3px double var(--ink); padding-bottom:18px; margin-bottom:22px; }
      .sp-report-seal { width:72px; height:72px; border-radius:50%; object-fit:cover; flex-shrink:0; }
      .sp-report-college-name { font-family:'Kanit'; font-weight:700; font-size:1.15rem; }
      .sp-report-subtitle { font-size:0.85rem; color:var(--muted); margin-top:2px; }
      .sp-report-student-info { display:grid; grid-template-columns:1fr 1fr; gap:8px 24px; margin-bottom:24px; font-size:0.92rem; padding:14px 16px; background:var(--bg); border-radius:8px; }
      .sp-report-label { color:var(--muted); margin-right:4px; }
      .sp-report-table { width:100%; border-collapse:collapse; margin-bottom:28px; }
      .sp-report-table th, .sp-report-table td { border:1px solid var(--line); padding:9px 12px; font-size:0.88rem; text-align:left; }
      .sp-report-table th { background:var(--bg); font-weight:700; }
      .sp-report-table :is(td,th):not(:nth-child(2)) { text-align:center; }
      .sp-report-table td:nth-child(2) { width:40%; overflow-wrap:anywhere; }
      .sp-report-summary { display:flex; gap:20px; justify-content:flex-end; margin-bottom:56px; }
      .sp-report-summary-box { text-align:center; border:2px solid var(--accent); border-radius:10px; padding:12px 24px; min-width:120px; }
      .sp-report-summary-label { font-size:0.72rem; color:var(--muted); margin-bottom:4px; }
      .sp-report-summary-value { font-family:'IBM Plex Mono'; font-weight:700; font-size:1.4rem; color:var(--accent); }
      .sp-report-signatures { display:flex; justify-content:space-around; margin-top:20px; text-align:center; font-size:0.85rem; }
      .sp-report-sign-line .line { border-top:1px solid var(--ink); width:160px; margin:0 auto 10px; padding-top:44px; }
      .sp-report-signatures { flex-wrap:wrap; gap:20px; }
      .sp-report-date { text-align:right; font-size:0.78rem; color:var(--muted); margin-top:24px; }

      /* PDF Export Clean Official White Paper Styling (Ensures perfect single A4 page fit & no dark inversion) */
      .sp-pdf-export-mode {
        width: 794px !important;
        max-width: 794px !important;
        min-width: 794px !important;
        background: #ffffff !important;
        color: #0f172a !important;
        border: 1px solid #cbd5e1 !important;
        box-shadow: none !important;
        border-radius: 0 !important;
        margin: 0 !important;
        padding: 24px 28px !important;
        box-sizing: border-box !important;
        font-family: 'Sarabun', sans-serif !important;
      }
      .sp-pdf-export-mode * { box-sizing: border-box !important; }
      .sp-pdf-export-mode .sp-report-header {
        border-bottom: 2px solid #0f172a !important;
        padding-bottom: 12px !important;
        margin-bottom: 14px !important;
        display: flex !important;
        flex-direction: row !important;
        align-items: center !important;
        text-align: left !important;
        gap: 16px !important;
      }
      .sp-pdf-export-mode .sp-report-seal { width: 64px !important; height: 64px !important; }
      .sp-pdf-export-mode .sp-report-college-name { color: #0f172a !important; font-family: 'Kanit', sans-serif !important; font-size: 1.15rem !important; font-weight: 700 !important; }
      .sp-pdf-export-mode .sp-report-subtitle { color: #475569 !important; font-size: 0.85rem !important; margin-top: 2px !important; }
      .sp-pdf-export-mode .sp-report-student-info {
        background: #f8fafc !important;
        border: 1px solid #e2e8f0 !important;
        border-radius: 8px !important;
        padding: 10px 14px !important;
        margin-bottom: 16px !important;
        display: grid !important;
        grid-template-columns: 1fr 1fr !important;
        gap: 6px 20px !important;
        font-size: 0.88rem !important;
        color: #0f172a !important;
      }
      .sp-pdf-export-mode .sp-report-label { color: #64748b !important; font-weight: 600 !important; }
      .sp-pdf-export-mode .sp-table-responsive { overflow: visible !important; width: 100% !important; }
      .sp-pdf-export-mode .sp-report-table { width: 100% !important; border-collapse: collapse !important; margin-bottom: 16px !important; }
      .sp-pdf-export-mode .sp-report-table th {
        background: #f1f5f9 !important;
        color: #0f172a !important;
        border: 1px solid #cbd5e1 !important;
        padding: 8px 10px !important;
        font-size: 0.86rem !important;
        font-weight: 700 !important;
      }
      .sp-pdf-export-mode .sp-report-table td {
        background: #ffffff !important;
        color: #0f172a !important;
        border: 1px solid #cbd5e1 !important;
        padding: 7px 10px !important;
        font-size: 0.86rem !important;
      }
      .sp-pdf-export-mode .sp-report-summary {
        display: flex !important;
        flex-direction: row !important;
        gap: 12px !important;
        justify-content: flex-end !important;
        margin-bottom: 24px !important;
      }
      .sp-pdf-export-mode .sp-report-summary-box {
        background: #f8fafc !important;
        border: 1.5px solid #1e3a8a !important;
        border-radius: 8px !important;
        padding: 8px 16px !important;
        min-width: 110px !important;
        text-align: center !important;
      }
      .sp-pdf-export-mode .sp-report-summary-label { color: #475569 !important; font-size: 0.72rem !important; margin-bottom: 2px !important; }
      .sp-pdf-export-mode .sp-report-summary-value { color: #1e3a8a !important; font-family: 'IBM Plex Mono', monospace !important; font-size: 1.25rem !important; font-weight: 700 !important; }
      .sp-pdf-export-mode .sp-report-signatures {
        display: flex !important;
        flex-direction: row !important;
        justify-content: space-around !important;
        margin-top: 14px !important;
        gap: 16px !important;
        text-align: center !important;
        font-size: 0.84rem !important;
        color: #0f172a !important;
      }
      .sp-pdf-export-mode .sp-report-sign-line .line {
        border-top: 1px solid #0f172a !important;
        width: 150px !important;
        margin: 0 auto 8px !important;
        padding-top: 36px !important;
      }
      .sp-pdf-export-mode .sp-report-date { text-align: right !important; font-size: 0.78rem !important; color: #64748b !important; margin-top: 14px !important; }

      .sp-password-field { position:relative; }
      .sp-password-field .sp-input { padding-right:38px; }
      .sp-password-toggle { position:absolute; right:8px; top:50%; transform:translateY(-50%); background:none; border:none; color:var(--muted); cursor:pointer; padding:4px; display:flex; }
      .sp-password-toggle:hover { color:var(--accent); }
      .sp-label { display:block; font-size:0.75rem; color:var(--muted); margin:12px 0 4px; font-weight:500; }
      .sp-input, .sp-select { width:100%; padding:9px 12px; border:1px solid var(--line); border-radius:8px; background:var(--surface); font-family:'Sarabun'; font-size:0.9rem; color:var(--ink); transition:border-color .15s ease, box-shadow .15s ease; }
      .sp-input:hover, .sp-select:hover { border-color:var(--muted); }
      .sp-input:focus, .sp-select:focus { outline:none; border-color:var(--accent); box-shadow:0 0 0 3px color-mix(in srgb, var(--accent) 18%, transparent); }
      .sp-btn-primary { display:inline-flex; align-items:center; gap:6px; background:var(--accent); color:#fff; border:none; padding:10px 18px; border-radius:8px; font-family:'Sarabun'; font-weight:600; font-size:0.88rem; cursor:pointer; box-shadow:0 1px 2px rgba(17,24,39,0.06); transition:background .15s ease, transform .12s ease, box-shadow .15s ease; }
      .sp-btn-primary:hover { background:var(--accent-hover); transform:translateY(-1px); box-shadow:0 4px 10px rgba(17,24,39,0.14); }
      .sp-btn-primary:active { transform:translateY(0); box-shadow:0 1px 2px rgba(17,24,39,0.08); }
      .sp-btn-secondary { display:inline-flex; align-items:center; justify-content:center; gap:6px; background:var(--surface); color:var(--ink); border:1px solid var(--line); padding:9px 16px; border-radius:8px; font-family:'Sarabun'; font-weight:600; font-size:0.88rem; cursor:pointer; box-shadow:0 1px 2px rgba(17,24,39,0.06); transition:all .15s ease; }
      .sp-btn-secondary:hover { border-color:var(--accent); color:var(--accent); background:var(--bg); transform:translateY(-1px); }
      .sp-page-sub { font-size:0.82rem; color:var(--muted); margin-top:2px; }
      .sp-grade-head-actions { display:flex; align-items:center; gap:10px; flex-wrap:wrap; }
      .sp-table-responsive { width:100%; overflow-x:auto; -webkit-overflow-scrolling:touch; margin-bottom:12px; }
      .sp-page-head { display:flex; flex-wrap:wrap; gap:12px; align-items:center; justify-content:space-between; margin-bottom:20px; }
      .sp-page-head h1 { margin:0; }
      .sp-main { min-width:0; max-width:1120px; margin:0 auto; }
      .sp-login-card h1 { font-size:1.1rem; }
      .sp-login-submit { justify-content:center; margin-top:20px; }
      .sp-app button:disabled { opacity:.6; cursor:default; }
      .sp-report-student-info { overflow-wrap:anywhere; }
      .sp-report-summary { flex-wrap:wrap; }
      .sp-report-sign-line .line { border-top:none; border-bottom:1px solid currentColor; }
      .sp-pdf-export-mode, .sp-pdf-export-mode * { box-sizing:border-box; }
      .sp-pdf-export-mode .sp-report-sign-line .line { border-top:none !important; }
      .grade-editor h2 { margin:0; font-size:1.13rem; }
      .grade-editor .sp-report-table td:nth-child(2) { width:auto; }
      .grade-editor .sp-report-table { margin-bottom:14px; }
      .grade-editor details { margin-top:18px; border-top:1px solid var(--line); padding-top:14px; }
      .grade-editor summary { cursor:pointer; color:var(--accent); font-weight:600; }
      .grade-editor .sp-grade-head-actions { margin-top:12px; }
      .grade-editor input { max-width:100%; }
      .grade-editor .danger, .grade-errors { color:#ad2525; }
      .grade-errors { max-height:12rem; overflow:auto; }
      .demo-login { border-top:1px solid var(--line); margin-top:18px; padding-top:12px; font-size:.88rem; }
      .demo-login summary { color:var(--accent); cursor:pointer; }
      .practice-banner { padding:10px 14px; background:#fff4d5; color:#704500; border-radius:12px; margin-bottom:16px; }
      .roster-actions { margin:16px 0 4px; }
      .roster-form { padding:16px; border-radius:12px; background:var(--bg); margin:16px 0; }
      .roster-form h2 { margin:0; font-size:1.1rem; }
      .roster-form .sp-filters { grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr)); }
      .sp-directory { padding:clamp(16px,3vw,26px); margin-bottom:24px; background:var(--surface); border:1px solid var(--line); border-radius:14px; box-shadow:var(--shadow-card); }
      .sp-filters, .sp-students { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr)); gap:12px; margin:12px 0; }
      .sp-filters label { font-size:.85rem; color:var(--muted); }
      .sp-filters :is(input,select) { display:block; margin-top:5px; }
      .sp-students { max-height:290px; overflow-y:auto; padding:3px; }
      .sp-person { padding:12px; border:1px solid var(--line); border-radius:10px; background:var(--surface); text-align:left; color:var(--ink); font:inherit; cursor:pointer; overflow-wrap:anywhere; }
      .sp-person span { display:block; font-size:.8rem; margin-top:4px; color:var(--muted); }
      .sp-person:hover, .sp-person[aria-pressed=true] { border-color:var(--accent); background:#eff3ff; color:var(--accent); }
      .sp-person[aria-pressed=true] { box-shadow:inset 3px 0 var(--accent); }
      @media screen and (max-width:860px) {
        .sp-main { padding:18px 12px; }
        .sp-login-card { padding:26px 22px; }
        .sp-input, .sp-select { font-size:16px; }
        .sp-main .sp-report-table { min-width:510px; }
        .sp-page-head { flex-direction:column; align-items:flex-start; gap:12px; }
        .sp-grade-head-actions { width:100%; display:flex; flex-wrap:wrap; gap:8px; }
        .sp-grade-head-actions .sp-select { width:100% !important; flex:1 1 100%; }
        .sp-grade-head-actions .sp-btn-primary, .sp-grade-head-actions .sp-btn-secondary { flex:1 1 130px; justify-content:center; }
        .sp-grade-report-doc { padding:16px 12px; border-radius:10px; margin-bottom:20px; }
        .sp-main .sp-report-header { flex-direction:column; text-align:center; gap:10px; }
        .sp-main .sp-report-student-info { grid-template-columns:1fr; gap:6px; font-size:0.85rem; padding:12px; }
        .sp-main .sp-report-summary { display:grid; grid-template-columns:1fr 1fr; gap:10px; justify-content:stretch; margin-bottom:24px; }
        .sp-main .sp-report-summary-box { min-width:0; padding:10px 8px; }
        .sp-main .sp-report-signatures { flex-direction:column; gap:20px; margin-top:20px; }
        .sp-main .sp-report-sign-line .line { padding-top:36px; width:100%; max-width:200px; }
      }
      @media print {
        .sp-no-print { display:none !important; }
        .sp-table-responsive { overflow:visible; }
        .sp-report-summary { display:grid; grid-template-columns:repeat(4,1fr); gap:8px; }
        .sp-report-summary-box { padding:10px 4px; min-width:0; }
        .sp-app { display:block !important; background:#fff !important; min-height:0 !important; }
        .sp-main { padding:0 !important; overflow:visible !important; }
        .sp-grade-report-doc { box-shadow:none !important; border:none !important; border-radius:0 !important; max-width:100% !important; margin:0 !important; padding:0 !important; font-size:0.82rem; }
        .sp-report-header { break-inside:avoid; page-break-inside:avoid; margin-bottom:14px; padding-bottom:12px; }
        .sp-report-student-info { break-inside:avoid; page-break-inside:avoid; margin-bottom:14px; }
        .sp-report-table { break-inside:auto; }
        .sp-report-table tr { break-inside:avoid; page-break-inside:avoid; }
        .sp-report-table thead { display:table-header-group; }
        .sp-report-summary { break-inside:avoid; page-break-inside:avoid; margin-bottom:32px; }
        .sp-report-signatures { break-inside:avoid; page-break-inside:avoid; margin-top:12px; }
        .sp-report-seal { width:56px; height:56px; }
        body { background:#fff !important; }
        @page { size:A4; margin:12mm; }
      }
    `}</style>
  );
}
