// Renders the memo as Markdown and as standalone HTML.
// Every figure cites the source that produced it ([S#] -> Sources list).
// A figure with no source is printed as "missing" — never invented.

const { fmtUsd, fmtPrice, fmtPct, fmtNum } = require('./format');

function sourceIndex(result) {
  const map = new Map();
  result.sources.forEach((s, i) => { if (!map.has(s.label)) map.set(s.label, i + 1); });
  return map;
}
function tag(map, label) {
  const i = map.get(label);
  return i ? `[S${i}]` : '[source missing]';
}
function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function valOrMissing(v, fmt) { return (v === null || v === undefined) ? 'missing' : fmt(v); }

function renderMarkdown(r) {
  const map = sourceIndex(r);
  // Normalise: older saved memos lack the newer metric fields (undefined).
  const m = { ...r.metrics };
  for (const k of ['gtScore', 'isHoneypot', 'holderCount', 'developerHoldingPct', 'mintAuthorityInfo', 'freezeAuthorityInfo']) {
    if (m[k] === undefined) m[k] = null;
  }
  const L = [];
  const banner = r.sample
    ? '> ⚠️ SAMPLE MEMO — figures below come from a captured live run, NOT a fresh API call. Do not use for trading decisions.\n'
    : '> Live memo — every figure below was fetched from the endpoint cited next to it, or is marked **missing**.\n';
  L.push(`# Due-Diligence Memo: ${r.name} (${r.symbol})`);
  L.push('');
  L.push(banner);
  L.push(`- **Generated:** ${r.generatedAt} (UTC)`);
  L.push(`- **Input:** \`${r.input}\` — ${r.resolvedVia}`);
  L.push(`- **Mint (Solana):** \`${r.mint}\``);
  L.push(`- **CoinGecko coin id:** \`${r.coinId}\``);
  L.push(`- **Categories:** ${r.categories.length ? r.categories.join(', ') : 'missing'}`);
  L.push(`- **API mode:** ${r.apiMode} (public = no key; pro = COINGECKO_API_KEY set)`);
  L.push('');
  L.push(`## Verdict: ${r.analysis.verdict} (score ${r.analysis.score})`);
  L.push('');
  L.push(r.analysis.verdictReason);
  L.push('');
  L.push('Score rule: Bull at +3 or more with no critical flag; Bear at -2 or below, or if any critical flag is present; otherwise Watch. Each rule and its evidence are listed under "Score breakdown".');
  L.push('');
  L.push('## Key figures');
  L.push('');
  L.push('| Figure | Value | Source |');
  L.push('|---|---|---|');
  const row = (fig, value, label) => L.push(`| ${fig} | ${value} | ${tag(map, label)} |`);
  row('Price (USD)', fmtPrice(m.priceUsd), 'onchain token (price, FDV, mcap, volume, top pools)');
  row('Market cap', fmtUsd(m.marketCapUsd), 'onchain token (price, FDV, mcap, volume, top pools)');
  row('Fully diluted valuation', fmtUsd(m.fdvUsd), 'onchain token (price, FDV, mcap, volume, top pools)');
  row('24h volume', fmtUsd(m.volume24hUsd), 'onchain token (price, FDV, mcap, volume, top pools)');
  row('Total liquidity (reported reserve)', fmtUsd(m.liquidityUsd), 'onchain token (price, FDV, mcap, volume, top pools)');
  row('24h change', fmtPct(m.change24hPct), 'coin detail (market data, categories, platforms)');
  row('7d change', fmtPct(m.change7dPct), 'coin price history (7d)');
  row('7d low / high', m.low7d === null ? 'missing' : `${fmtPrice(m.low7d)} / ${fmtPrice(m.high7d)}`, 'coin price history (7d)');
  row('Daily volatility (stdev of daily log returns, 7d)', m.dailyVolatilityPct === null ? 'missing' : `${m.dailyVolatilityPct.toFixed(2)}% / day`, 'coin price history (7d)');
  row('All-time high', fmtPrice(m.athUsd), 'coin detail (market data, categories, platforms)');
  row('Circulating supply', fmtNum(m.circulatingSupply), 'coin detail (market data, categories, platforms)');
  row('Total supply', fmtNum(m.totalSupply), 'coin detail (market data, categories, platforms)');
  row('Top-1 holder share', m.top1Pct === null ? 'missing' : `${m.top1Pct.toFixed(2)}%`, m.holderSource === 'missing' ? 'onchain top holders' : m.holderSource);
  row('Top-10 holder share', m.top10Pct === null ? 'missing' : `${m.top10Pct.toFixed(2)}%`, m.holderSource === 'missing' ? 'onchain top holders' : m.holderSource);
  row('Top pool share of liquidity', m.topPoolSharePct === null ? 'missing' : `${m.topPoolSharePct.toFixed(1)}%`, 'onchain token pools (DEX, reserve, volume)');
  row('Mint authority', m.mintAuthority === undefined ? 'missing' : (m.mintAuthority === null ? 'null (renounced / none)' : m.mintAuthority), 'Solana RPC getAccountInfo');
  row('Freeze authority', m.freezeAuthority === undefined ? 'missing' : (m.freezeAuthority === null ? 'null (none)' : m.freezeAuthority), 'Solana RPC getAccountInfo');
  L.push('');
  L.push('## Price history (7d)');
  L.push('');
  if (m.chartPoints > 1) {
    L.push(`CoinGecko market_chart returned ${m.chartPoints} hourly points ${tag(map, 'coin price history (7d)')}. 7d change ${fmtPct(m.change7dPct)} (first point vs last point), range ${fmtPrice(m.low7d)} – ${fmtPrice(m.high7d)}.`);
  } else {
    L.push('Price history missing — the market_chart endpoint returned no usable points.');
  }
  L.push('');
  L.push('## Pools (Solana DEX)');
  L.push('');
  if (r.poolRows.length) {
    L.push('| Pool | DEX | Reserve (USD) | 24h volume | Created |');
    L.push('|---|---|---|---|---|');
    for (const p of r.poolRows) L.push(`| ${p.name} (\`${p.address.slice(0, 8)}…\`) | ${p.dex} | ${fmtUsd(p.reserveUsd)} | ${fmtUsd(p.volume24hUsd)} | ${p.createdAt} |`);
    L.push('');
    L.push(`Source: ${tag(map, 'onchain token pools (DEX, reserve, volume)')}`);
  } else if (r.topPoolIds.length) {
    L.push(`Pool detail endpoint needs an API key, so reserves per pool are missing. The token endpoint did list ${r.topPoolIds.length} top pool(s) by id ${tag(map, 'onchain token (price, FDV, mcap, volume, top pools)')}:`);
    L.push('');
    for (const id of r.topPoolIds.slice(0, 5)) L.push(`- \`${id}\``);
  } else {
    L.push('No pools found / pool data missing.');
  }
  L.push('');
  L.push('## Holders');
  L.push('');
  if (r.holderRows.length) {
    L.push(`Source: ${r.holderSource}.`);
    L.push('');
    L.push('| # | Address | Amount | Share |');
    L.push('|---|---|---|---|');
    r.holderRows.forEach((h, i) => L.push(`| ${i + 1} | \`${h.address}\` | ${fmtNum(h.amount)} | ${h.pct === null ? 'missing' : h.pct.toFixed(2) + '%'} |`));
  } else {
    L.push('Holder concentration is **missing**. CoinGecko top-holders needs an API key and the Solana RPC largest-accounts call did not return data in this run. Do not assume holders are spread out.');
  }
  L.push('');
  L.push('## Security (Solana onchain + CoinGecko token info)');
  L.push('');
  const mintTxt = m.mintAuthority !== undefined
    ? (m.mintAuthority === null ? 'null — supply cannot be inflated by the creator' : m.mintAuthority + ' — still held')
    : (m.mintAuthorityInfo ? `"${m.mintAuthorityInfo}" per CoinGecko token info` : 'missing');
  const freezeTxt = m.freezeAuthority !== undefined
    ? (m.freezeAuthority === null ? 'null — accounts cannot be frozen' : m.freezeAuthority + ' — still held')
    : (m.freezeAuthorityInfo ? `"${m.freezeAuthorityInfo}" per CoinGecko token info` : 'missing');
  L.push(`- Mint authority: ${mintTxt} ${tag(map, 'Solana RPC getAccountInfo')}`);
  L.push(`- Freeze authority: ${freezeTxt} ${tag(map, 'Solana RPC getAccountInfo')}`);
  L.push(`- Token decimals (RPC): ${m.rpcDecimals === null ? 'missing' : m.rpcDecimals}`);
  if (m.gtScore !== null || m.isHoneypot !== null || m.holderCount !== null || m.developerHoldingPct !== null) {
    L.push(`- CoinGecko trust (GT) score: ${m.gtScore === null ? 'missing' : m.gtScore.toFixed(1) + ' / 100'} ${tag(map, 'onchain token info (security / links)')}`);
    L.push(`- Honeypot flag: ${m.isHoneypot === null ? 'missing' : m.isHoneypot} ${tag(map, 'onchain token info (security / links)')}`);
    L.push(`- Holders (count): ${m.holderCount === null ? 'missing' : fmtNum(m.holderCount)} ${tag(map, 'onchain token info (security / links)')}`);
    L.push(`- Developer holding: ${m.developerHoldingPct === null ? 'missing' : m.developerHoldingPct.toFixed(2) + '%'} ${tag(map, 'onchain token info (security / links)')}`);
  } else {
    L.push('- CoinGecko trust score / honeypot / holder count: missing (token-info endpoint needs an API key).');
  }
  L.push('');
  L.push('## Comparables (same category)');
  L.push('');
  if (r.comparables.length) {
    L.push(`Category: ${r.comparableCategory || 'missing'} ${tag(map, 'comparable coins in same category')}. Same-category coins by market cap, for scale — not a recommendation.`);
    L.push('');
    L.push('| Coin | Price | Market cap | 24h | 24h volume |');
    L.push('|---|---|---|---|---|');
    for (const c of r.comparables) L.push(`| ${c.name} (${c.symbol}) | ${fmtPrice(c.priceUsd)} | ${fmtUsd(c.marketCapUsd)} | ${fmtPct(c.change24hPct)} | ${fmtUsd(c.volume24hUsd)} |`);
  } else {
    L.push('No comparables — category match or the markets endpoint returned no data.');
  }
  L.push('');
  L.push('## Risk flags');
  L.push('');
  if (r.analysis.flags.length) {
    for (const f of r.analysis.flags) L.push(`- **[${f.level.toUpperCase()}]** ${f.text} (evidence: ${f.evidence})`);
  } else {
    L.push('- None. No flag fired — this does not mean risk-free, only that the checked rules found nothing.');
  }
  L.push('');
  L.push('## Score breakdown');
  L.push('');
  L.push('| Rule | Points | Reason | Evidence |');
  L.push('|---|---|---|---|');
  for (const rule of r.analysis.rules) L.push(`| ${rule.id} | ${rule.points > 0 ? '+' : ''}${rule.points} | ${rule.reason} | ${rule.evidence} |`);
  L.push('');
  L.push(`**Total score: ${r.analysis.score}.** ${r.analysis.verdictReason}`);
  L.push('');
  if (r.warnings.length) {
    L.push('## Gaps & warnings (what the agent could NOT verify)');
    L.push('');
    for (const w of r.warnings) L.push(`- ${w}`);
    L.push('');
  }
  L.push('## Sources — every endpoint attempted');
  L.push('');
  L.push('| # | Endpoint | Fetched (UTC) | Status | Note |');
  L.push('|---|---|---|---|---|');
  r.sources.forEach((s, i) => L.push(`| S${i + 1} | ${s.label} — \`${s.endpoint}\` | ${s.fetchedAt} | ${s.ok ? 'OK' : 'FAILED'}${s.status ? ` (${s.status})` : ''} | ${s.note || '—'} |`));
  L.push('');
  L.push('## Method & limits');
  L.push('');
  L.push('- The agent fetches live data at run time, computes only from those numbers, and cites the endpoint per figure. Nothing is filled in from memory or guesswork.');
  L.push('- Some CoinGecko onchain endpoints (pools detail, top holders, token info, simple token price, pool OHLCV) return 401 on the public API without a key. With COINGECKO_API_KEY set (pro API, e.g. the free Analyst key from the Long Tail form) the agent retries them on pro-api.coingecko.com and those sections fill in.');
  L.push('- Solana RPC (api.mainnet-beta.solana.com, no key) is used for mint/freeze authority and supply. Its largest-accounts call is often rate-limited (429) — when it fails, holder data stays missing.');
  L.push('- This memo is research, not financial advice. Verify the cited endpoints yourself before any decision.');
  L.push('');
  L.push('---');
  L.push('*Data: CoinGecko API. Solana onchain data via Solana RPC. Built 6 Dec 2026 for the Long Tail hackathon (AI Agents track).*');
  return L.join('\n');
}

function renderHtml(r) {
  const md = renderMarkdown(r);
  // Markdown -> very small, safe HTML: escape, then handle headings, tables,
  // lists, bold, code and blockquotes. Kept dependency-free on purpose.
  let html = esc(md);
  const lines = html.split('\n');
  const out = [];
  let inTable = false; let inList = false;
  const closeBlocks = () => {
    if (inTable) { out.push('</tbody></table>'); inTable = false; }
    if (inList) { out.push('</ul>'); inList = false; }
  };
  const inline = (s) => s
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (line.startsWith('|')) {
      const cells = line.split('|').slice(1, -1).map((c) => c.trim());
      if (cells.every((c) => /^:?-+:?$/.test(c))) continue; // separator row
      const isHeader = !inTable;
      if (!inTable) { out.push('<table><thead><tr>' + cells.map((c) => `<th>${inline(c)}</th>`).join('') + '</tr></thead><tbody>'); inTable = true; }
      else out.push('<tr>' + cells.map((c) => `<td>${inline(c)}</td>`).join('') + '</tr>');
      continue;
    }
    closeBlocks();
    if (line.startsWith('# ')) out.push(`<h1>${inline(line.slice(2))}</h1>`);
    else if (line.startsWith('## ')) out.push(`<h2>${inline(line.slice(3))}</h2>`);
    else if (line.startsWith('- ')) { if (!inList) { out.push('<ul>'); inList = true; } out.push(`<li>${inline(line.slice(2))}</li>`); }
    else if (line.startsWith('&gt; ')) out.push(`<blockquote>${inline(line.slice(5))}</blockquote>`);
    else if (line === '---') out.push('<hr>');
    else if (line === '') out.push('');
    else out.push(`<p>${inline(line)}</p>`);
  }
  closeBlocks();
  const verdictClass = r.analysis.verdict.toLowerCase();
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>DD Memo — ${esc(r.name)} (${esc(r.symbol)})</title>
<style>
:root{--bg:#0d0d0f;--panel:#16161a;--line:#2a2a30;--text:#f2f0eb;--muted:#a8a49c;--red:#e63b2e;--amber:#ffb020;--green:#3fb96a}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.6 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
main{max-width:880px;margin:0 auto;padding:28px 20px 60px}
h1{font-size:26px;letter-spacing:.02em;border-left:6px solid var(--red);padding-left:14px;text-transform:uppercase}
h2{font-size:17px;text-transform:uppercase;letter-spacing:.08em;color:var(--amber);border-bottom:1px solid var(--line);padding-bottom:6px;margin-top:34px}
.verdict{display:inline-block;padding:6px 14px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:#fff;background:${verdictClass === 'bull' ? 'var(--green)' : verdictClass === 'bear' ? 'var(--red)' : 'var(--amber)'};color:${verdictClass === 'watch' ? '#111' : '#fff'}}
table{width:100%;border-collapse:collapse;margin:12px 0;font-size:13.5px}th,td{border:1px solid var(--line);padding:7px 9px;text-align:left;vertical-align:top}th{background:var(--panel);text-transform:uppercase;font-size:11px;letter-spacing:.06em;color:var(--amber)}tr:nth-child(even) td{background:#121215}
code{background:#232329;padding:1px 5px;border-radius:3px;font-size:12.5px;word-break:break-all}
blockquote{border-left:4px solid var(--amber);margin:14px 0;padding:10px 14px;background:var(--panel);color:var(--muted)}
a{color:var(--amber)}hr{border:0;border-top:1px solid var(--line);margin:30px 0}
p{margin:8px 0}ul{padding-left:20px}li{margin:4px 0}
.meta{color:var(--muted);font-size:13px}
</style></head><body><main>
<p class="meta">Solana DD Agent — grounded token due-diligence &middot; Long Tail Hackathon, AI Agents track &middot; Data: CoinGecko API + Solana RPC</p>
<p><span class="verdict">Verdict: ${esc(r.analysis.verdict)} &middot; score ${r.analysis.score}</span></p>
${out.join('\n')}
</main></body></html>`;
}

module.exports = { renderMarkdown, renderHtml };
