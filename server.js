// Локальный запуск: node server.js  ->  http://localhost:3000
// Читает .env (без зависимостей), отдаёт index.html, districts.geojson и /api/ai.
const http = require('http'), fs = require('fs'), path = require('path');
try {
  fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/).forEach(l => {
    const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && !l.trim().startsWith('#') && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  });
} catch (e) { /* .env необязателен */ }
const handleAI = require('./lib/ai-core');
const PORT = process.env.PORT || 3000;
const FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/districts.geojson': ['public/districts.geojson', 'application/geo+json; charset=utf-8']
};
http.createServer(async (req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/api/ai') {
    if (req.method === 'POST') {
      let raw = '';
      for await (const c of req) { raw += c; if (raw.length > 200000) { res.writeHead(413); return res.end(); } }
      try { req.body = JSON.parse(raw); } catch (e) { req.body = null; }
    }
    return handleAI(req, res);
  }
  const f = FILES[url];
  if (!f) { res.writeHead(404); return res.end('Not found'); }
  fs.readFile(path.join(__dirname, f[0]), (err, buf) => {
    if (err) { res.writeHead(404); return res.end('File not found: ' + f[0]); }
    res.writeHead(200, { 'Content-Type': f[1] }); res.end(buf);
  });
}).listen(PORT, () => console.log(`EcoTracker Almaty: http://localhost:${PORT} | REAL AI: ${process.env.ANTHROPIC_API_KEY ? 'ключ найден' : 'ключ НЕ задан (будет DEMO AI)'}`));
