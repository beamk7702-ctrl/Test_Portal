// Read the existing single-row Supabase state. Never seed, update or return it.
const fields = ['users', 'students', 'academicYears', 'terms', 'grades'];
const select = fields.map(key => key + ':data->' + key).concat('school:data->siteContent->>schoolName').join(',');

async function readState() {
  const key = process.env.SUPABASE_ANON_KEY;
  if (!key || !process.env.SUPABASE_URL) throw new Error('Missing database configuration');
  const url = new URL('/rest/v1/app_state', process.env.SUPABASE_URL);
  url.searchParams.set('id', 'eq.smudphok:data');
  url.searchParams.set('select', select);
  const response = await fetch(url, {
    headers: { apikey: key, Authorization: 'Bearer ' + key },
    signal: AbortSignal.timeout(12000),
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('Cannot read grade data');
  const [state] = await response.json();
  if (!state || !fields.every(key => Array.isArray(state[key]))) throw new Error('Incomplete state');
  return state;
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

export function reportFor(state, username, password) {
  const login = username.trim().toLowerCase();
  if (!login || !password) return null;
  // Only the stored account can grant staff access. Reject ambiguous identifiers.
  const matches = state.users.filter(u => [u.username, u.email].some(
    value => typeof value === 'string' && value.trim().toLowerCase() === login
  ));
  if (matches.length !== 1 || matches[0].password !== password) return null;
  const account = matches[0];
  const students = state.students.filter(s => s.id != null && s.id !== '');
  if (account.role === 'teacher' || account.role === 'admin') {
    return {
      role: account.role,
      reports: students.map(s => transcript(state, s))
    };
  }
  if (account.role !== 'student') return null;
  const student = students.find(s => s.id === account.studentId);
  return student ? transcript(state, student) : null;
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
        return { subject: g.subject, score: '—', grade: '—', credits };
      }
      const point = scoreToPoint(score);
      units += credits;
      points += credits * point;
      return { subject: g.subject, score, grade: point.toFixed(1), credits };
    });
    totalPoints += points;
    totalCredits += units;
    return {
      label: 'ภาคเรียนที่ ' + term.termNumber + ' ปีการศึกษา ' + year(term),
      current: Boolean(term.isCurrent), rows, units, totalCredits,
      gpa: mean(points, units), gpax: mean(totalPoints, totalCredits)
    };
  });
  return {
    school: state.school,
    name: student.name,
    code: student.studentCode || String(student.id).toUpperCase(),
    group: student.class, number: student.number, terms: terms.reverse()
  };
}

export async function lookup(body) {
  const { username, password } = body || {};
  if (typeof username !== 'string' || !username.trim() || typeof password !== 'string' || !password) {
    return [400, { error: 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน' }];
  }
  try {
    const result = reportFor(await readState(), username, password);
    return result ? [200, result] : [401, { error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' }];
  } catch {
    return [503, { error: 'โหลดผลการเรียนไม่ได้ กรุณาลองอีกครั้งในภายหลัง' }];
  }
}
