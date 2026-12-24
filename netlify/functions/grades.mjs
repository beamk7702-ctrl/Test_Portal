import { lookup } from '../../server/report.js';

export const config = { path: '/api/grades' };
export default async function grades(request) {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  if (!request.headers.get('content-type')?.startsWith('application/json')) {
    return new Response(null, { status: 415 });
  }
  const [status, data] = await lookup(await request.json().catch(() => null));
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
}
