// Local server with no dependencies. Vercel does not use this file.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2');
  }
}
const handler = require('../api/chat.js');
const port = process.env.PORT || 3000;
http.createServer(async (req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/api/chat') {
    res.status = code => { res.statusCode = code; return res; };
    res.json = obj => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(obj)); };
    let raw = '';
    for await (const chunk of req) raw += chunk;
    try { req.body = JSON.parse(raw); } catch { req.body = null; }
    return handler(req, res);
  }
  if (url === '/' || url === '/index.html') {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.end(fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html')));
  }
  res.statusCode = 404;
  res.end('Not found');
}).listen(port, '127.0.0.1', () => console.log(`PrepCoach is running at http://localhost:${port}`));
