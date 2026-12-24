export const headers = ["รหัสนักเรียน", "รายวิชา", "คะแนน"];
const norm = value => String(value ?? "").trim().toLowerCase();

export function prepare(rows, reports, termId) {
  const errors = [], edits = [], seen = new Set();
  if (!rows.length || rows.length > 500) return { errors:["ต้องมี 1–500 แถว"], edits };
  for (const { number, values } of rows) {
    const [code, raw, cell] = values;
    const fail = message => errors.push("แถว " + number + " · " + message);
    const candidates = reports.filter(r => norm(r.code) === norm(code));
    const person = candidates[0];
    const term = person?.terms.find(t => t.id === termId);
    const subject = typeof raw === "string" ? raw.trim() : "";
    if (values.length > 3 || values.some(v => v != null && !["number","string"].includes(typeof v))) {
      fail("ใช้ 3 คอลัมน์ และห้ามใช้สูตร"); continue;
    }
    if (!norm(code) || candidates.length !== 1) { fail("ไม่พบรหัสนักเรียนที่ตรงกันในกลุ่มนี้"); continue; }
    if (!term || term.locked) { fail("ภาคเรียนถูกล็อก"); continue; }
    if (!subject || subject.length > 160 || /[\x00-\x1f]/.test(subject)) { fail("ตรวจชื่อวิชา"); continue; }
    const key = JSON.stringify([person.id,norm(subject)]);
    if (seen.has(key)) { fail("นักเรียนและรายวิชาซ้ำ"); continue; }
    seen.add(key);
    if (!/^\d+(\.\d+)?$/.test(norm(cell)) || Number(cell) > 100) { fail("คะแนนต้องเป็นตัวเลข 0–100"); continue; }
    const old = term.rows.find(row => norm(row.subject) === norm(subject));
    edits.push({ studentId: person.id, termId, subject, score:Number(cell),
      id:old?.id, op:old ? "edit" : "add", before:old?.score, name:person.name, code:person.code });
  }
  return { errors, edits:errors.length ? [] : edits };
}

async function book() {
  const { default: ExcelJS } = await import("exceljs");
  return new ExcelJS.Workbook();
}

export async function readFile(buffer) {
  if (buffer.byteLength > 2 * 1024 * 1024) throw new Error("ไฟล์ต้องไม่เกิน 2 MB");
  const wb = await book();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets[0];
  if (wb.worksheets.length !== 1 || !ws || headers.some((name,i) => ws.getCell(1,i+1).text.trim() !== name))
    throw new Error("กรุณาใช้ไฟล์แม่แบบ 1 ชีตที่มีหัวตาราง รหัสนักเรียน รายวิชา คะแนน");
  if (ws.rowCount > 501 || ws.columnCount > 3) throw new Error("รองรับ 3 คอลัมน์ ไม่เกิน 500 แถว");
  const rows = [];
  ws.eachRow((row, number) => {
    if (number === 1) return;
    const values = [1,2,3].map(i => row.getCell(i).value);
    if (values.some(v => v != null && String(v).trim())) rows.push({number,values});
  });
  return rows;
}

export async function template(people) {
  const wb = await book();
  const ws = wb.addWorksheet("ผลการเรียน");
  ws.columns = headers.map((header,i)=>({header,width:[22,40,16][i]}));
  ws.getColumn(1).numFmt = "@";
  ws.getRow(1).font = {bold:true,color:{argb:"FFFFFFFF"}};
  ws.getRow(1).fill = {type:"pattern",pattern:"solid",fgColor:{argb:"FF2748C4"}};
  ws.views = [{state:"frozen",ySplit:1}];
  for (const r of people) ws.addRow([String(r.code),null,null]);
  return wb.xlsx.writeBuffer();
}
