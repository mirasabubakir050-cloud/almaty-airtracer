// Общая логика EcoAI: используется и Vercel (api/ai.js), и локальным server.js.
const LANGS = { ru: 'Russian', kk: 'Kazakh', en: 'English' };
const MODEL = () => process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';

function send(res, code, obj, headers) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...(headers || {}) });
  res.end(JSON.stringify(obj));
}

// CORS: разрешены тот же домен и источники из ALLOWED_ORIGINS (через запятую).
function checkOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return { ok: true, headers: {} };
  const list = (process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  let same = false;
  try { same = new URL(origin).host === req.headers.host; } catch (e) {}
  if (!same && !list.includes(origin)) return { ok: false, headers: {} };
  return { ok: true, headers: { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' } };
}

module.exports = async function handleAI(req, res) {
  const cors = checkOrigin(req);
  if (!cors.ok) return send(res, 403, { error: 'forbidden' });
  if (req.method === 'OPTIONS') { res.writeHead(204, cors.headers); return res.end(); }
  if (req.method === 'GET') return send(res, 200, { ok: true, ai: !!process.env.ANTHROPIC_API_KEY }, cors.headers);
  if (req.method !== 'POST') return send(res, 405, { error: 'bad_request' }, cors.headers);

  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return send(res, 503, { error: 'no_key' }, cors.headers);

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
  const { question, lang, data, history } = body || {};
  if (typeof question !== 'string' || !question.trim() || question.length > 1000 ||
      !LANGS[lang] || !data || typeof data !== 'object' || JSON.stringify(data).length > 60000) {
    return send(res, 400, { error: 'bad_request' }, cors.headers);
  }

  const messages = [];
  for (const m of Array.isArray(history) ? history.slice(-8) : []) {
    if (!m || typeof m.t !== 'string' || m.t.startsWith('⏳')) continue;
    const role = m.r === 'u' ? 'user' : 'assistant';
    if (!messages.length && role !== 'user') continue;
    if (messages.length && messages[messages.length - 1].role === role) continue;
    messages.push({ role, content: m.t.slice(0, 2000) });
  }
  if (messages.length && messages[messages.length - 1].role === 'user') messages.pop();
  messages.push({ role: 'user', content: question.trim() });

  const system = `You are EcoAI, the environmental assistant of the EcoTracker Almaty platform. Always answer in ${LANGS[lang]}. Be concise and practical.
RULES:
- The JSON below is the platform's current data. Base every number on it; never invent sensor readings, stations or districts.
- If data.demo is true, ALL readings are a DEMO simulation, not real measurements. Say so clearly in reports and conclusions.
- If something is not in the data, say you do not have that data.
- Detect sudden changes using each station's pm25_recent series. Compare districts using data.districts. AQI follows US EPA from PM2.5.
- For general questions (health, causes of smog in Almaty, solutions) use your knowledge, and label it as general information, not as a measurement.
DATA: ${JSON.stringify(data)}`;

  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 25000);
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', signal: ctl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: MODEL(), max_tokens: 900, system, messages })
    });
    clearTimeout(timer);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { console.error('Anthropic API', r.status, j.error && j.error.message); return send(res, 502, { error: 'upstream' }, cors.headers); }
    const answer = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
    if (!answer) return send(res, 502, { error: 'upstream' }, cors.headers);
    send(res, 200, { answer }, cors.headers);
  } catch (e) {
    clearTimeout(timer);
    const to = e.name === 'AbortError';
    console.error('AI request failed:', e.message);
    send(res, to ? 504 : 502, { error: to ? 'timeout' : 'upstream' }, cors.headers);
  }
};
