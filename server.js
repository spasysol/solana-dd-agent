// Web UI — thin wrapper over the same agent logic (lib/run.js).
// No dependencies, no build step: node server.js, open http://localhost:3000
// POST /api/dd {input} -> {markdown, html, verdict, score, ...}

const http = require('http');
const fs = require('fs');
const path = require('path');
const { runDD } = require('./lib/run');

const PORT = Number(process.env.PORT || 3000);
const PUBLIC = path.join(__dirname, 'public');

const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json' };

function send(res, status, body, type = 'text/html') {
  res.writeHead(status, { 'Content-Type': `${type}; charset=utf-8` });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html')) {
      return send(res, 200, fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8'));
    }
    if (req.method === 'GET' && (req.url === '/style.css' || req.url === '/app.js')) {
      const file = path.join(PUBLIC, req.url.slice(1));
      return send(res, 200, fs.readFileSync(file, 'utf8'), MIME[path.extname(file)]);
    }
    if (req.method === 'GET' && req.url === '/api/health') {
      return send(res, 200, JSON.stringify({ ok: true, apiMode: process.env.COINGECKO_API_KEY ? 'pro' : 'public' }), 'application/json');
    }
    if (req.method === 'POST' && req.url === '/api/dd') {
      let body = '';
      req.on('data', (c) => { body += c; if (body.length > 10000) req.destroy(); });
      req.on('end', async () => {
        try {
          const { input, sample } = JSON.parse(body || '{}');
          if (!input && !sample) return send(res, 400, JSON.stringify({ error: 'input required: mint address or ticker' }), 'application/json');
          const result = await runDD(input || 'SOL', { sample: !!sample });
          const { markdown, html, ...rest } = result;
          return send(res, 200, JSON.stringify({ ...rest, markdown, html }), 'application/json');
        } catch (err) {
          return send(res, 500, JSON.stringify({ error: err.message }), 'application/json');
        }
      });
      return;
    }
    return send(res, 404, 'Not found', 'text/plain');
  } catch (err) {
    return send(res, 500, `Server error: ${err.message}`, 'text/plain');
  }
});

server.listen(PORT, () => {
  console.log(`Solana DD Agent UI: http://localhost:${PORT}`);
  console.log(`API mode: ${process.env.COINGECKO_API_KEY ? 'pro (key set)' : 'public (no key)'}`);
  console.log('Try: SOL, BONK, or a mint address.');
});
