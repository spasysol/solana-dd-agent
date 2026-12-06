#!/usr/bin/env node
// Solana DD Agent — CLI.
//   node agent.js <mint-address | ticker> [--out <dir>] [--sample]
// Produces memo-<SYMBOL>-<timestamp>.md / .html / .json in the output dir,
// plus memo.md / memo.html copies of the latest run.
// No API key needed to run (public CoinGecko API + Solana RPC).
// Set COINGECKO_API_KEY to unlock the key-gated onchain endpoints (pro API).

const fs = require('fs');
const path = require('path');
const { runDD } = require('./lib/run');

function stamp(d = new Date()) {
  return d.toISOString().replace(/[:.]/g, '-').slice(0, 19);
}

async function main() {
  const args = process.argv.slice(2);
  const input = args.find((a) => !a.startsWith('--'));
  let outDir = path.join(__dirname, 'output');
  let sample = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--out' && args[i + 1]) outDir = path.resolve(args[i + 1]);
    if (args[i] === '--sample') sample = true;
    if (args[i] === '--help' || args[i] === '-h') {
      console.log('Usage: node agent.js <mint-address | ticker> [--out <dir>] [--sample]');
      console.log('Examples:');
      console.log('  node agent.js So11111111111111111111111111111111111111112');
      console.log('  node agent.js BONK');
      console.log('  node agent.js --sample   # offline demo from a captured live run');
      process.exit(0);
    }
  }
  if (!input && !sample) {
    console.error('Error: no token given.\nUsage: node agent.js <mint-address | ticker>');
    process.exit(1);
  }
  const target = input || 'SOL';
  console.log(`Solana DD Agent — analysing ${target}${sample ? ' (SAMPLE mode)' : ''} ...`);
  const result = await runDD(target, { sample });
  fs.mkdirSync(outDir, { recursive: true });
  const base = `memo-${result.symbol.toLowerCase()}-${stamp()}`;
  const files = {
    md: path.join(outDir, `${base}.md`),
    html: path.join(outDir, `${base}.html`),
    json: path.join(outDir, `${base}.json`),
  };
  fs.writeFileSync(files.md, result.markdown);
  fs.writeFileSync(files.html, result.html);
  const { markdown, html, ...jsonResult } = result;
  fs.writeFileSync(files.json, JSON.stringify(jsonResult, null, 2));
  // Latest-run copies (stable names for the README / demo video).
  fs.writeFileSync(path.join(outDir, 'memo.md'), result.markdown);
  fs.writeFileSync(path.join(outDir, 'memo.html'), result.html);

  const m = result.metrics;
  console.log('');
  console.log(`Token:    ${result.name} (${result.symbol})`);
  console.log(`Mint:     ${result.mint}`);
  console.log(`Price:    ${m.priceUsd === null ? 'missing' : '$' + m.priceUsd}`);
  console.log(`Mcap:     ${m.marketCapUsd === null ? 'missing' : '$' + Math.round(m.marketCapUsd).toLocaleString('en-US')}`);
  console.log(`24h:      ${m.change24hPct === null ? 'missing' : m.change24hPct.toFixed(2) + '%'}`);
  console.log(`7d:       ${m.change7dPct === null ? 'missing' : m.change7dPct.toFixed(2) + '%'}`);
  console.log(`Verdict:  ${result.analysis.verdict} (score ${result.analysis.score}) — ${result.analysis.verdictReason}`);
  console.log(`Flags:    ${result.analysis.flags.length ? result.analysis.flags.map((f) => `[${f.level}] ${f.text.slice(0, 60)}…`).join(' | ') : 'none'}`);
  console.log(`Missing:  ${result.warnings.length} gap(s) — see memo "Gaps & warnings"`);
  console.log('');
  console.log('Wrote:');
  console.log(`  ${files.md}`);
  console.log(`  ${files.html}`);
  console.log(`  ${files.json}`);
}

main().catch((err) => {
  console.error(`\nDD agent failed: ${err.message}`);
  process.exit(1);
});
