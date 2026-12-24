import test from 'node:test';
import assert from 'node:assert/strict';
import { reportFor, lookup } from '../server/report.js';

const state = {
  users: [
    { username: 'P', email: 'p@test.example', password: 'pass', studentId: 'x', role: 'student' },
    { username: 'staff', password: 'pass', role: 'teacher', studentId: 'x' }
  ],
  students: [{ id: 'x', name: 'Example', phone: 'private' }],
  academicYears: [{ id: 'old', label: '2568' }, { id: 'new', label: '2569' }],
  terms: [
    { id: 'b', academicYearId: 'new', termNumber: 1, isCurrent: true },
    { id: 'a', academicYearId: 'old', termNumber: 2 },
    { id: 'c', academicYearId: 'new', termNumber: 2 }
  ],
  grades: [
    { studentId: 'x', termId: 'a', score: '80', subject: 'A' },
    { studentId: 'x', termId: 'b', score: 0, subject: 'B' },
    { studentId: 'x', termId: 'b', score: null, subject: 'C' },
    { studentId: 'other', termId: 'a', score: 51, subject: 'private' }
  ]
};

process.env.SUPABASE_URL = 'https://example.invalid';
process.env.SUPABASE_ANON_KEY = 'mock';

test('only linked student accounts with matching credentials', () => {
  assert.equal(reportFor(state, 'p', 'wrong'), null);
  assert.equal(reportFor(state, 'staff', 'wrong'), null);
  assert.equal(reportFor({ ...state, students: [] }, 'p', 'pass'), null);
  const report = reportFor(state, ' P@Test.example ', 'pass');
  assert.doesNotMatch(JSON.stringify(report), /private|pass|@test/);
});

test('ordered terms, zero, missing score, empty term and cumulative GPA', () => {
  const [future, current, old] = reportFor(state, 'p', 'pass').terms;
  assert.equal(old.gpax, '4.00');
  assert.equal(current.current, true);
  assert.equal(current.gpa, '0.00');
  assert.equal(current.rows[1].grade, '—');
  assert.equal(current.totalCredits, 6);
  assert.equal(current.gpax, '2.00');
  assert.equal(future.gpa, '—');
  assert.equal(future.gpax, '2.00');
  assert.deepEqual(reportFor({ ...state, terms: [] }, 'p', 'pass').terms, []);
});

test('read-only request and failure without demo fallback', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json([state]));
  const input = { username: 'p', password: 'pass' };
  assert.equal((await lookup({}))[0], 400);
  assert.equal((await lookup(input))[0], 200);
  assert.equal(request.mock.callCount(), 1);
  const [url, options] = request.mock.calls[0].arguments;
  assert.equal(options.method || 'GET', 'GET');
  assert.equal(url.searchParams.get('id'), 'eq.smudphok:data');
  assert.equal((await lookup({ ...input, password: 'wrong' }))[0], 401);
  request.mock.mockImplementation(async () => Response.json([]));
  assert.equal((await lookup(input))[0], 503);
});

test('staff can read every transcript, including students without accounts, with no private fields', () => {
  for (const role of ['teacher', 'admin']) {
    const snapshot = { ...state,
      users: [{ username: 'staff', role, password: 'mock', email: 'staff@example.invalid' }],
      students: [...state.students, { id: 'other', name: 'Second', phone: 'hidden' }]
    };
    const before = JSON.stringify(snapshot);
    const session = reportFor(snapshot, ' STAFF@example.invalid ', 'mock');
    assert.equal(session.role, role);
    assert.deepEqual(session.reports.map(r => r.name), ['Example', 'Second']);
    assert.equal(session.reports[1].terms[2].rows[0].score, 51);
    assert.equal(session.reports[0].terms[2].rows.length, 1);
    assert.doesNotMatch(JSON.stringify(session), /password|email|phone|hidden|mock/);
    assert.equal(JSON.stringify(snapshot), before);
  }
});

test('client cannot choose role, alter scores or request a different student', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json([state]));
  const [status, result] = await lookup({
    username: 'p', password: 'pass', role: 'admin', studentId: 'other', score: 100
  });
  assert.equal(status, 200);
  assert.equal(result.name, 'Example');
  assert.equal(result.terms[2].rows[0].score, 80);
  assert.equal(result.reports, undefined);
  assert.equal(request.mock.calls[0].arguments[1].method || 'GET', 'GET');
  for (const role of ['guest', undefined]) {
    assert.equal(reportFor({ ...state, users: [{ ...state.users[0], role }] }, 'p', 'pass'), null);
  }
  assert.equal(reportFor({ ...state, users: [...state.users, { username: 'p', role: 'admin', password: 'pass' }] }, 'p', 'pass'), null);
});
