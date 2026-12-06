// Shared number formatting (no dependencies, no circular imports).
function fmtUsd(v) {
  if (v === null || v === undefined) return 'missing';
  const n = Number(v);
  if (!Number.isFinite(n)) return 'missing';
  if (Math.abs(n) >= 1_000_000_000) return `$${(n / 1e9).toFixed(2)}B`;
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1e6).toFixed(2)}M`;
  if (Math.abs(n) >= 1_000) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${n.toFixed(2)}`;
}
function fmtPrice(v) {
  if (v === null || v === undefined) return 'missing';
  const n = Number(v);
  if (!Number.isFinite(n)) return 'missing';
  if (n === 0) return '$0';
  if (Math.abs(n) < 0.01) return `$${n.toPrecision(3)}`;
  if (Math.abs(n) < 1) return `$${n.toFixed(4)}`;
  return `$${n.toLocaleString('en-US', { maximumFractionDigits: 4 })}`;
}
function fmtPct(v) {
  if (v === null || v === undefined) return 'missing';
  const n = Number(v);
  if (!Number.isFinite(n)) return 'missing';
  return `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;
}
function fmtNum(v) {
  if (v === null || v === undefined) return 'missing';
  const n = Number(v);
  if (!Number.isFinite(n)) return 'missing';
  return n.toLocaleString('en-US');
}
module.exports = { fmtUsd, fmtPrice, fmtPct, fmtNum };
