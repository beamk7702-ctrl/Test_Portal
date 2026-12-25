import { present } from "../src/transcript.js";
export { present };

// Account validation and grade writes are performed in the restricted database function.
async function requestPortal(payload) {
  const key = process.env.SUPABASE_ANON_KEY;
  if (!key || !process.env.SUPABASE_URL) throw new Error('Missing database configuration');
  const response = await fetch(new URL('/functions/v1/btad-grades', process.env.SUPABASE_URL), {
    method: 'POST',
    headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload), cache: 'no-store', signal: AbortSignal.timeout(14500)
  });
  if (!response.ok) throw new Error('Service unavailable');
  return response.json();
}

const errors = {
  profile: [400,'ตรวจสอบชื่อ ห้องเรียน และเลขที่ 1–9999'],
  code: [400,'รหัสนักเรียนไม่ถูกต้อง หรือใช้รหัสตัวอย่างในกลุ่มจริง'],
  used_code: [409,'รหัสนักเรียนหรือชื่อผู้ใช้นี้มีอยู่แล้ว'],
  used_number: [409,'เลขที่นี้มีผู้ใช้ในห้องที่เลือกแล้ว กรุณาเปลี่ยนเลขที่'],
  weak_password: [400,'ใช้รหัสผ่านนักเรียนอย่างน้อย 10 ตัวอักษร ไม่เกิน 72 ไบต์ และต่างจากรหัสนักเรียนกับรหัสผ่านแอดมิน'],
  auth: [401,'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง'],
  denied: [403,'เฉพาะผู้ดูแลระบบเท่านั้นที่แก้ไขข้อมูลได้'],
  locked: [403,'ปิดการแก้ไขคะแนนสำหรับภาคเรียนนี้'],
  invalid: [400,'ตรวจสอบข้อมูลนักเรียน รายวิชา และคะแนน 0–100'],
  conflict: [409,'ข้อมูลมีการเปลี่ยนแปลง กรุณาเข้าสู่ระบบใหม่เพื่อตรวจข้อมูลล่าสุด'],
  duplicate: [409,'มีรายวิชาซ้ำในภาคเรียนนี้']
};

export async function lookup(body) {
  const { username, password, changes, revision, demo } = body || {};
  if (typeof username !== 'string' || !username.trim() || typeof password !== 'string' || !password)
    return [400, { error: 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน' }];
  if (/^demo(?:\.(student|teacher|admin)|10[1-9]|110)$/i.test(username.trim())) return [401,{error:errors.auth[1]}];
  const saving = changes !== undefined;
  const failure = [503, { error: saving ? 'ยังยืนยันผลไม่ได้ กรุณาเข้าสู่ระบบใหม่เพื่อตรวจข้อมูลก่อนลองอีกครั้ง' : 'โหลดผลการเรียนไม่ได้ กรุณาลองอีกครั้ง' }];
  if (saving && (!Array.isArray(changes) || !changes.length || changes.length > 500 ||
      typeof revision !== 'string' || typeof demo !== 'boolean')) return [400,{error:errors.invalid[1]}];
  try {
    const payload = {username,password};
    if (saving) {
      payload.changes = changes.map(({op, studentId, termId, id, subject, score, name, code, group, number, initialPassword}) => {
        if (op === 'student_add' || op === 'student_edit') {
          return {op, studentId, name, code, group, number,
            initialPassword: op === 'student_add' && !demo ? initialPassword : undefined};
        }
        return {op, studentId, termId, id, subject, score};
      });
      Object.assign(payload, {revision, demo});
    }
    const result = await requestPortal(payload);
    if (result.error) {
      const mapped = Object.hasOwn(errors, result.error) && errors[result.error];
      return mapped ? [mapped[0], { error: mapped[1] }] : failure;
    }
    if (saving && result.role !== 'admin') return [403,{error:errors.denied[1]}];
    return [200, present(result)];
  } catch { return failure; }
}
