import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import grades from '../api/grades.js';
import netlify from '../netlify/functions/grades.mjs';

process.env.SUPABASE_URL = 'https://example.invalid';
process.env.SUPABASE_ANON_KEY = 'mock';

test('local, Vercel and Netlify return the same private report', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json([{
    users: [{ role: 'student', username: 'alice', password: 'example', studentId: '1' }],
    students: [{ id: '1', name: 'Alice' }, { id: '2', name: 'Bob' }],
    grades: [], academicYears: [], terms: []
  }]));
  const body = JSON.stringify({ username: 'alice', password: 'example' });
  const headers = { 'content-type': 'application/json' };
  for (const req of [Readable.from([body]), { body: JSON.parse(body) }]) {
    const res = {
      setHeader(name, value) { this[name] = value; },
      writeHead(status) { this.status = status; return this; },
      end(data) { this.data = data; }
    };
    await grades(Object.assign(req, { method: 'POST', headers }), res);
    assert.equal(res.status, 200);
    assert.equal(res['Cache-Control'], 'private, no-store');
    assert.equal(JSON.parse(res.data).name, 'Alice');
    assert.doesNotMatch(res.data, /Bob|example/);
  }
  const result = await netlify(new Request('https://example.org/api/grades', { method: 'POST', headers, body }));
  assert.equal(result.status, 200);
  assert.equal((await result.json()).name, 'Alice');
});
