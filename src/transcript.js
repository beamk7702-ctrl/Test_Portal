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
  if (state.role === 'admin') return { role: state.role, reports, classes: state.classes || [], revision: state.revision };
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

