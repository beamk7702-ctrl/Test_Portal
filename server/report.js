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

// Same points and three credits per subject as the original transcript.
function scoreToPoint(score) {
  if (score >= 80) return 4;
  if (score >= 75) return 3.5;
  if (score >= 70) return 3;
  if (score >= 65) return 2.5;
  if (score >= 60) return 2;
  if (score >= 55) return 1.5;
  if (score >= 50) return 1;
  return 0;
}
const credits = 3;
const mean = (points, units) => units ? (points / units).toFixed(2) : '—';

export function present(state) {
  if (!['students','grades','terms','academicYears'].every(k => Array.isArray(state[k]))) throw new Error('Incomplete state');
  const reports = state.students.map(s => transcript(state, s));
  if (state.role === 'student' && reports.length === 1) return reports[0];
  if (state.role === 'teacher') return { role: state.role, reports };
  if (state.role === 'admin') return { role: state.role, reports, revision: state.revision };
  throw new Error('Invalid role or scope');
}

function transcript(state, student) {

  const years = new Map(state.academicYears.map(y => [y.id, String(y.label)]));
  const year = term => years.get(term.academicYearId) || '—';
  const grades = state.grades.filter(g => g.studentId === student.id);
  let totalPoints = 0;
  let totalCredits = 0;
  const terms = [...state.terms].sort((a, b) =>
    year(a).localeCompare(year(b), 'th', { numeric: true }) || a.termNumber - b.termNumber
  ).map(term => {
    let units = 0;
    let points = 0;
    const rows = grades.filter(g => g.termId === term.id).map(g => {
      const score = typeof g.score === 'string' && g.score.trim() ? Number(g.score) : g.score;
      if (!Number.isFinite(score) || score < 0 || score > 100) {
        return { ...(state.role === "admin" ? {id:g.id} : {}), subject: g.subject, score: '—', grade: '—', credits };
      }
      const point = scoreToPoint(score);
      units += credits;
      points += credits * point;
      return { ...(state.role === "admin" ? {id:g.id} : {}), subject: g.subject, score, grade: point.toFixed(1), credits };
    });
    totalPoints += points;
    totalCredits += units;
    return {
      ...(state.role === 'admin' ? { id: term.id, locked: term.status !== 'open' } : {}),
      label: 'ภาคเรียนที่ ' + term.termNumber + ' ปีการศึกษา ' + year(term),
      current: Boolean(term.isCurrent), rows, units, totalCredits,
      gpa: mean(points, units), gpax: mean(totalPoints, totalCredits)
    };
  });
  return {
    ...(state.role === 'admin' ? { id: student.id } : {}),
    demo: student.demo === true, school: state.school,
    name: student.name,
    code: student.studentCode || String(student.id).toUpperCase(),
    group: student.class, number: student.number, terms: terms.reverse()
  };
}

const errors = {
  auth: [401,'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง'],
  denied: [403,'เฉพาะผู้ดูแลระบบเท่านั้นที่แก้ไขคะแนนได้'],
  locked: [403,'ปิดการแก้ไขคะแนนสำหรับภาคเรียนนี้'],
  invalid: [400,'ตรวจสอบข้อมูลนักเรียน รายวิชา และคะแนน 0–100'],
  conflict: [409,'ข้อมูลมีการเปลี่ยนแปลง กรุณาเข้าสู่ระบบใหม่เพื่อตรวจคะแนนล่าสุด'],
  duplicate: [409,'มีรายวิชาซ้ำในภาคเรียนนี้']
};

export async function lookup(body) {
  const { username, password, changes, revision, demo } = body || {};
  if (typeof username !== 'string' || !username.trim() || typeof password !== 'string' || !password)
    return [400, { error: 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน' }];
  const saving = changes !== undefined;
  const failure = [503, { error: saving ? 'ยังยืนยันผลไม่ได้ กรุณาเข้าสู่ระบบใหม่เพื่อตรวจคะแนนก่อนลองอีกครั้ง' : 'โหลดผลการเรียนไม่ได้ กรุณาลองอีกครั้ง' }];
  if (saving && (!Array.isArray(changes) || !changes.length || changes.length > 500 ||
      typeof revision !== 'string' || typeof demo !== 'boolean')) return [400,{error:errors.invalid[1]}];
  try {
    const payload = {username,password};
    if (saving) {
      payload.changes = changes.map(({op, studentId, termId, id, subject, score}) =>
        ({op, studentId, termId, id, subject, score}));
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
