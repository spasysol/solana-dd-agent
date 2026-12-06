// Transparent, rule-based verdict. No LLM, no hidden judgement:
// every point is a named rule with its evidence value, so anyone can
// re-check it against the Sources section of the memo.
//
// Thresholds are stated here and printed in the memo — they are the
// agent's stated policy, not market truth.

function num(v) {
  const n = typeof v === 'string' ? Number(v) : v;
  return Number.isFinite(n) ? n : null;
}

function analyze(m) {
  const rules = []; // {id, points, reason, evidence}
  const flags = []; // {level: 'critical'|'warning'|'info', text, evidence}
  const add = (id, points, reason, evidence) => rules.push({ id, points, reason, evidence });

  // --- Price momentum ---
  if (m.change24hPct !== null) {
    if (m.change24hPct > 0) add('MOM-24H', 1, `Up ${m.change24hPct.toFixed(2)}% in 24h`, `${m.change24hPct.toFixed(2)}% (24h)`);
    else if (m.change24hPct < -10) add('MOM-24H', -1, `Down ${m.change24hPct.toFixed(2)}% in 24h`, `${m.change24hPct.toFixed(2)}% (24h)`);
    else add('MOM-24H', 0, `Near flat ${m.change24hPct.toFixed(2)}% in 24h`, `${m.change24hPct.toFixed(2)}% (24h)`);
  } else {
    add('MOM-24H', 0, '24h change missing — no point given', 'missing');
  }
  if (m.change7dPct !== null) {
    if (m.change7dPct > 0) add('MOM-7D', 1, `Up ${m.change7dPct.toFixed(2)}% in 7d`, `${m.change7dPct.toFixed(2)}% (7d)`);
    else if (m.change7dPct < -20) add('MOM-7D', -1, `Down ${m.change7dPct.toFixed(2)}% in 7d`, `${m.change7dPct.toFixed(2)}% (7d)`);
    else add('MOM-7D', 0, `Down ${m.change7dPct.toFixed(2)}% in 7d, inside -20% band`, `${m.change7dPct.toFixed(2)}% (7d)`);
  } else {
    add('MOM-7D', 0, '7d change missing — no point given', 'missing');
  }

  // --- Liquidity (total reserve in USD across pools, as reported) ---
  if (m.liquidityUsd !== null) {
    if (m.liquidityUsd >= 1_000_000) add('LIQ', 1, `Liquidity $${Math.round(m.liquidityUsd).toLocaleString('en-US')} (>= $1M)`, `$${m.liquidityUsd.toLocaleString('en-US')}`);
    else if (m.liquidityUsd >= 100_000) add('LIQ', 0, `Liquidity $${Math.round(m.liquidityUsd).toLocaleString('en-US')} ($100k–$1M)`, `$${m.liquidityUsd.toLocaleString('en-US')}`);
    else if (m.liquidityUsd >= 10_000) add('LIQ', -1, `Thin liquidity $${Math.round(m.liquidityUsd).toLocaleString('en-US')} (< $100k)`, `$${m.liquidityUsd.toLocaleString('en-US')}`);
    else add('LIQ', -2, `Very thin liquidity $${Math.round(m.liquidityUsd).toLocaleString('en-US')} (< $10k)`, `$${m.liquidityUsd.toLocaleString('en-US')}`);
    if (m.liquidityUsd < 100_000) flags.push({ level: 'warning', text: 'Thin liquidity — a modest sell can move price a lot, and exiting a large position may be hard.', evidence: `liquidity $${Math.round(m.liquidityUsd).toLocaleString('en-US')}` });
    if (m.liquidityUsd < 10_000) flags.push({ level: 'critical', text: 'Very thin liquidity (< $10k). Treat as effectively untradeable at size.', evidence: `liquidity $${Math.round(m.liquidityUsd).toLocaleString('en-US')}` });
  } else {
    add('LIQ', 0, 'Liquidity missing — no point given', 'missing');
    flags.push({ level: 'warning', text: 'Liquidity could not be verified from the API (endpoint needs a key or returned no data). Do not assume it is deep.', evidence: 'missing' });
  }

  // --- Trading activity: 24h volume vs market cap ---
  if (m.volume24hUsd !== null && m.marketCapUsd !== null && m.marketCapUsd > 0) {
    const ratio = m.volume24hUsd / m.marketCapUsd;
    if (ratio < 0.01) {
      add('VOL', -1, `24h volume is only ${(ratio * 100).toFixed(2)}% of market cap — thin trading`, `${(ratio * 100).toFixed(2)}%`);
      flags.push({ level: 'warning', text: 'Very low turnover vs market cap — price may be stale / hard to exit.', evidence: `volume/mcap ${(ratio * 100).toFixed(2)}%` });
    } else {
      add('VOL', 0, `24h volume is ${(ratio * 100).toFixed(1)}% of market cap`, `${(ratio * 100).toFixed(1)}%`);
    }
  } else {
    add('VOL', 0, 'Volume/market-cap ratio missing — no point given', 'missing');
  }

  // --- Holder concentration ---
  if (m.top1Pct !== null || m.top10Pct !== null) {
    const t1 = m.top1Pct, t10 = m.top10Pct;
    if ((t1 !== null && t1 >= 20) || (t10 !== null && t10 >= 50)) {
      add('HOLD', -2, `Concentrated holders: top-1 ${t1 === null ? 'missing' : t1.toFixed(1) + '%'}, top-10 ${t10 === null ? 'missing' : t10.toFixed(1) + '%'}`, `top-1 ${t1}%, top-10 ${t10}%`);
      flags.push({ level: 'critical', text: 'Holder concentration is high — a few wallets can dump on the rest.', evidence: `top-1 ${t1 === null ? 'missing' : t1.toFixed(1) + '%'}, top-10 ${t10 === null ? 'missing' : t10.toFixed(1) + '%'} ` });
    } else if (t10 !== null && t10 >= 35) {
      add('HOLD', -1, `Top-10 holders own ${t10.toFixed(1)}% — moderately concentrated`, `top-10 ${t10.toFixed(1)}%`);
      flags.push({ level: 'warning', text: 'Top-10 holders own over a third of supply.', evidence: `top-10 ${t10.toFixed(1)}%` });
    } else if (t10 !== null && t10 <= 20) {
      add('HOLD', 1, `Top-10 holders own only ${t10.toFixed(1)}% — well spread`, `top-10 ${t10.toFixed(1)}%`);
    } else {
      add('HOLD', 0, `Top-10 holders own ${t10 === null ? 'missing' : t10.toFixed(1) + '%'}`, `top-10 ${t10}%`);
    }
  } else {
    add('HOLD', 0, 'Holder data missing (CoinGecko top-holders needs an API key; Solana RPC largest-accounts unavailable) — no point given, do NOT assume it is safe', 'missing');
    flags.push({ level: 'warning', text: 'Holder concentration could NOT be verified. This is a blind spot — check holders yourself before sizing any position.', evidence: 'missing' });
  }

  // --- Mint / freeze authority (Solana onchain RPC first; CoinGecko token
  // info "yes"/"no" as fallback when the RPC value is missing) ---
  if (m.mintAuthority !== undefined) {
    if (m.mintAuthority === null) add('MINT', 1, 'Mint authority is null — supply cannot be inflated by the creator', 'mintAuthority: null');
    else {
      add('MINT', -2, `Mint authority is still held (${m.mintAuthority}) — new supply can be minted`, `mintAuthority: ${m.mintAuthority}`);
      flags.push({ level: 'critical', text: 'Mint authority is still live — the creator can mint new tokens and dilute holders.', evidence: `mintAuthority ${m.mintAuthority}` });
    }
  } else if (m.mintAuthorityInfo === 'no') {
    add('MINT', 1, 'Mint authority is "no" per CoinGecko token info — supply cannot be inflated by the creator', 'CoinGecko info mint_authority: no');
  } else if (m.mintAuthorityInfo === 'yes') {
    add('MINT', -2, 'Mint authority is "yes" per CoinGecko token info — new supply can be minted', 'CoinGecko info mint_authority: yes');
    flags.push({ level: 'critical', text: 'Mint authority is still live — the creator can mint new tokens and dilute holders.', evidence: 'CoinGecko info mint_authority: yes' });
  } else {
    add('MINT', 0, 'Mint authority missing — no point given', 'missing');
  }
  if (m.freezeAuthority !== undefined) {
    if (m.freezeAuthority === null) add('FREEZE', 0, 'Freeze authority is null — accounts cannot be frozen', 'freezeAuthority: null');
    else {
      add('FREEZE', -1, `Freeze authority is still held (${m.freezeAuthority}) — accounts can be frozen`, `freezeAuthority: ${m.freezeAuthority}`);
      flags.push({ level: 'warning', text: 'Freeze authority is still live — token accounts can be frozen by the authority holder.', evidence: `freezeAuthority ${m.freezeAuthority}` });
    }
  } else if (m.freezeAuthorityInfo === 'no') {
    add('FREEZE', 0, 'Freeze authority is "no" per CoinGecko token info — accounts cannot be frozen', 'CoinGecko info freeze_authority: no');
  } else if (m.freezeAuthorityInfo === 'yes') {
    add('FREEZE', -1, 'Freeze authority is "yes" per CoinGecko token info — accounts can be frozen', 'CoinGecko info freeze_authority: yes');
    flags.push({ level: 'warning', text: 'Freeze authority is still live — token accounts can be frozen by the authority holder.', evidence: 'CoinGecko info freeze_authority: yes' });
  } else {
    add('FREEZE', 0, 'Freeze authority missing — no point given', 'missing');
  }

  // --- Honeypot / trust score (CoinGecko token info, keyed endpoint) ---
  if (m.isHoneypot !== null && m.isHoneypot !== undefined) {
    if (String(m.isHoneypot).toLowerCase() === 'yes') {
      add('HONEY', -2, 'CoinGecko flags this token as a honeypot', `is_honeypot: ${m.isHoneypot}`);
      flags.push({ level: 'critical', text: 'Honeypot flag from CoinGecko — selling may be blocked. Do not buy.', evidence: `is_honeypot: ${m.isHoneypot}` });
    } else {
      add('HONEY', 0, `Honeypot flag: ${m.isHoneypot}`, `is_honeypot: ${m.isHoneypot}`);
    }
  }

  // --- Pool dominance ---
  if (m.topPoolSharePct !== null) {
    if (m.topPoolSharePct > 80) {
      add('POOL', -1, `Top pool holds ${m.topPoolSharePct.toFixed(1)}% of liquidity — single-pool risk`, `${m.topPoolSharePct.toFixed(1)}%`);
      flags.push({ level: 'warning', text: 'Liquidity is concentrated in one pool — if that pool / DEX has an issue, exit gets hard.', evidence: `top pool ${m.topPoolSharePct.toFixed(1)}%` });
    } else {
      add('POOL', 0, `Top pool holds ${m.topPoolSharePct.toFixed(1)}% of liquidity`, `${m.topPoolSharePct.toFixed(1)}%`);
    }
  } else {
    add('POOL', 0, 'Pool split missing (pool detail endpoint needs an API key) — no point given', 'missing');
  }

  // --- Distance from all-time high ---
  if (m.athUsd !== null && m.priceUsd !== null && m.athUsd > 0) {
    const dd = ((m.priceUsd - m.athUsd) / m.athUsd) * 100;
    if (dd < -70) add('ATH', -1, `Price is ${dd.toFixed(1)}% below all-time high ($${m.athUsd}) — deep drawdown, not by itself a buy signal`, `${dd.toFixed(1)}% vs ATH`);
    else if (dd > -20) add('ATH', 1, `Price is only ${dd.toFixed(1)}% below all-time high`, `${dd.toFixed(1)}% vs ATH`);
    else add('ATH', 0, `Price is ${dd.toFixed(1)}% below all-time high`, `${dd.toFixed(1)}% vs ATH`);
    m.athDrawdownPct = dd;
  } else {
    add('ATH', 0, 'ATH comparison missing — no point given', 'missing');
  }

  const score = rules.reduce((s, r) => s + r.points, 0);
  const hasCritical = flags.some((f) => f.level === 'critical');
  let verdict, verdictReason;
  if (hasCritical || score <= -2) {
    verdict = 'Bear';
    verdictReason = hasCritical
      ? 'At least one CRITICAL risk flag is present (see Risk flags). A critical flag overrides a middling score.'
      : `Score ${score} is at or below the -2 Bear threshold.`;
  } else if (score >= 3) {
    verdict = 'Bull';
    verdictReason = `Score ${score} meets the +3 Bull threshold and no critical flag is present.`;
  } else {
    verdict = 'Watch';
    verdictReason = `Score ${score} is between -1 and +2: not enough evidence for Bull, no Bear trigger. Watch for the missing data and the flags above.`;
  }

  return { rules, flags, score, verdict, verdictReason, hasCritical };
}

module.exports = { analyze, num };
