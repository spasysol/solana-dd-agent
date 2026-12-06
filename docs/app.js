// Thin client: POSTs to /api/dd, renders the verdict + figures from the
// agent's JSON, and shows the full memo (same HTML the CLI writes).
// Pages-only build (docs/ mirror): asset paths are relative, and SAMPLE
// loads sample-memo.json client-side because there is no server backend.
const $ = (id) => document.getElementById(id);
let lastResult = null;

function fmtUsd(v) {
  if (v === null || v === undefined) return 'missing';
  if (Math.abs(v) >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (Math.abs(v) >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (Math.abs(v) >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
  return `$${v.toFixed(2)}`;
}
function fmtPct(v) { return (v === null || v === undefined) ? 'missing' : `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`; }

async function run(input, sample = false) {
  const btn = $('run-btn');
  btn.disabled = true;
  $('status').textContent = sample ? 'Loading captured sample run…' : `Agent is fetching live data for ${input}… (CoinGecko + Solana RPC)`;
  $('result').classList.add('hidden');
  try {
    // Pages-only: this static demo has no server.js backend, so the
    // captured sample memo is loaded straight from sample-memo.json.
    // Live runs still POST to /api/dd (works when served by server.js).
    let data;
    if (sample) {
      const res = await fetch('sample-memo.json');
      if (!res.ok) throw new Error(`sample memo unavailable (HTTP ${res.status})`);
      data = await res.json();
    } else {
      const res = await fetch('/api/dd', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input, sample }),
      });
      // On Pages the backend does not exist, so /api/dd returns the 404
      // HTML page — parse defensively so the user sees a clean message,
      // not a raw JSON syntax error.
      let payload;
      try { payload = await res.json(); } catch { throw new Error(`HTTP ${res.status}`); }
      if (!res.ok) throw new Error(payload.error || `HTTP ${res.status}`);
      data = payload;
    }
    lastResult = data;
    const m = data.metrics;
    const v = $('verdict');
    v.textContent = data.analysis.verdict;
    v.className = 'verdict ' + data.analysis.verdict.toLowerCase();
    $('score').textContent = `score ${data.analysis.score}`;
    $('token-line').textContent = `${data.name} (${data.symbol}) · ${data.mint}`;
    $('verdict-reason').textContent = data.analysis.verdictReason;
    const figs = [
      ['Price', m.priceUsd === null ? 'missing' : '$' + m.priceUsd],
      ['Market cap', fmtUsd(m.marketCapUsd)],
      ['24h volume', fmtUsd(m.volume24hUsd)],
      ['Liquidity', fmtUsd(m.liquidityUsd)],
      ['24h change', fmtPct(m.change24hPct)],
      ['7d change', fmtPct(m.change7dPct)],
      ['Top-10 holders', m.top10Pct === null ? 'missing' : m.top10Pct.toFixed(1) + '%'],
      ['Mint authority', m.mintAuthority === undefined ? 'missing' : (m.mintAuthority === null ? 'null' : 'HELD')],
    ];
    $('figures').innerHTML = figs.map(([k, val]) =>
      `<div class="fig"><div class="k">${k}</div><div class="v${val === 'missing' ? ' missing' : ''}">${val}</div></div>`).join('');
    $('flags').innerHTML = data.analysis.flags.length
      ? data.analysis.flags.map((f) => `<li><strong>[${f.level.toUpperCase()}]</strong> ${f.text} <em>(${f.evidence})</em></li>`).join('')
      : '<li>None — no flag fired on the checked rules.</li>';
    document.querySelector('#rules tbody').innerHTML = data.analysis.rules.map((r) =>
      `<tr><td>${r.id}</td><td>${r.points > 0 ? '+' : ''}${r.points}</td><td>${r.reason}</td><td>${r.evidence}</td></tr>`).join('');
    $('memo-frame').srcdoc = data.html;
    $('result').classList.remove('hidden');
    $('status').textContent = data.sample
      ? 'Sample memo — captured live run, not a fresh API call.'
      : `Done. Generated ${data.generatedAt}. ${data.warnings.length} gap(s) — see the memo.`;
    $('result').scrollIntoView({ behavior: 'smooth' });
  } catch (err) {
    $('status').textContent = sample
      ? `Sample failed: ${err.message}`
      : `Agent failed: ${err.message} — live checks need the local server (node server.js). Try SAMPLE (OFFLINE) for the captured SOL memo.`;
  } finally {
    btn.disabled = false;
  }
}

$('dd-form').addEventListener('submit', (e) => { e.preventDefault(); run($('input').value.trim()); });
$('sample-btn').addEventListener('click', () => run('SOL', true));
document.querySelectorAll('.chip').forEach((c) => c.addEventListener('click', () => {
  $('input').value = c.dataset.v;
  run(c.dataset.v);
}));
$('open-memo').addEventListener('click', () => {
  if (!lastResult) return;
  const w = window.open('', '_blank');
  w.document.write(lastResult.html);
  w.document.close();
});
$('copy-md').addEventListener('click', async () => {
  if (!lastResult) return;
  await navigator.clipboard.writeText(lastResult.markdown);
  $('status').textContent = 'Memo markdown copied to clipboard.';
});
