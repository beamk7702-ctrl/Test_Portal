import { lookup } from '../server/report.js';

export default async function grades(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.writeHead(405).end('{}');
    return;
  }
  if (!req.headers['content-type']?.startsWith('application/json')) {
    res.writeHead(415).end('{}');
    return;
  }
  try {
    let body = req.body;
    if (body === undefined) {
      body = '';
      req.setEncoding('utf8');
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 350000) return res.writeHead(413).end('{}');
      }
    }
    const [status, data] = await lookup(typeof body === 'string' ? JSON.parse(body) : body);
    res.writeHead(status).end(JSON.stringify(data));
  } catch {
    res.writeHead(400).end('{}');
  }
}
