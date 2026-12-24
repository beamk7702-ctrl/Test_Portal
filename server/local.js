import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import grades from '../api/grades.js';

const dir = process.argv[2] === 'dist' ? 'dist' : 'public';
const types = new Map([
  ['/index.html', 'text/html; charset=utf-8'], ['/main.js', 'text/javascript; charset=utf-8'],
  ['/style.css', 'text/css; charset=utf-8'], ['/seal.jpg', 'image/jpeg']
]);

createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  if (path === '/api/grades') return grades(req, res);
  const file = path === '/' ? '/index.html' : path;
  if (!types.has(file)) return res.writeHead(404).end();
  try {
    const content = await readFile(dir + file);
    res.writeHead(200, { 'Content-Type': types.get(file) }).end(content);
  } catch {
    res.writeHead(404).end();
  }
}).listen(5173, '127.0.0.1', () => console.log('http://127.0.0.1:5173'));
