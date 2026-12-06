// Orchestration: resolve input -> gather live data -> compute metrics ->
// score -> render. Shared by the CLI (agent.js) and the web UI (server.js).
// Every figure in the memo carries the endpoint it came from; anything the
// API did not return is written as "missing", never filled in.

const fs = require('fs');
const path = require('path');
const { CoinGeckoClient } = require('./coingecko');
const solana = require('./solana');
const { analyze, num } = require('./analyze');
const { renderMarkdown, renderHtml } = require('./render');
const { fmtUsd, fmtPrice, fmtPct, fmtNum } = require('./format');

const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

async function runDD(rawInput, opts = {}) {
  const startedAt = new Date().toISOString();
  const input = String(rawInput || '').trim();
  if (!input) throw new Error('No token given. Usage: node agent.js <mint-address | ticker>');

  // ---- Sample mode: offline demo from a captured live run, clearly marked ----
  if (opts.sample) {
    const samplePath = path.join(__dirname, '..', 'sample', 'sample-sol.json');
    const saved = JSON.parse(fs.readFileSync(samplePath, 'utf8'));
    saved.sample = true;
    saved.generatedAt = startedAt;
    saved.input = input;
    return saved;
  }

  const cg = new CoinGeckoClient();
  const sources = cg.sources;
  const warnings = [];
  let mint = null;
  let coinId = null;
  let coin = null;

  // ---- 1. Resolve input ----
  let resolvedVia = '';
  if (MINT_RE.test(input)) {
    mint = input;
    resolvedVia = 'input is a Solana mint address (base58, 32–44 chars)';
  } else {
    // Ticker / name -> CoinGecko search -> coin detail -> Solana platform address
    const s = await cg.spacedFetch(`/search?query=${encodeURIComponent(input)}`, 'search coins', 0);
    const coins = (s.ok && s.data && s.data.coins) || [];
    if (!coins.length) throw new Error(`Could not resolve "${input}": CoinGecko search returned no coins.`);
    const exact = coins.find((c) => String(c.symbol || '').toLowerCase() === input.toLowerCase());
    const picked = exact || coins[0];
    coinId = picked.id;
    resolvedVia = `ticker "${input}" resolved via /search to CoinGecko coin "${picked.id}" (${picked.name}, symbol ${picked.symbol})`;
    const cd = await cg.spacedFetch(
      `/coins/${encodeURIComponent(coinId)}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false`,
      'coin detail (market data, categories, platforms)'
    );
    if (cd.ok) {
      coin = cd.data;
      const solMint = coin && coin.platforms && coin.platforms.solana;
      if (solMint) {
        mint = solMint;
        resolvedVia += `; Solana mint from coin platforms: ${mint}`;
      } else {
        warnings.push(`Coin "${coinId}" has no Solana platform address in CoinGecko — Solana onchain checks will be missing.`);
      }
    } else {
      warnings.push(`Coin detail for "${coinId}" failed (${cd.status}: ${cd.note || 'no data'}) — continuing with search result only.`);
    }
  }

  // ---- 2. Gather CoinGecko onchain data for the mint ----
  let token = null;
  let tokenAttrs = null;
  let topPoolIds = [];
  let listEntry = null; // keyless fallback identity, from /coins/list
  if (mint) {
    const t = await cg.spacedFetch(`/onchain/networks/solana/tokens/${encodeURIComponent(mint)}`, 'onchain token (price, FDV, mcap, volume, top pools)');
    if (t.ok && t.data && t.data.data && t.data.data.attributes) {
      token = t.data.data;
      tokenAttrs = token.attributes;
      coinId = coinId || tokenAttrs.coingecko_coin_id || null;
      topPoolIds = ((token.relationships && token.relationships.top_pools && token.relationships.top_pools.data) || []).map((p) => String(p.id || '').replace(/^solana_/, ''));
    } else {
      warnings.push(`Onchain token lookup failed (${t.status}: ${t.note || 'no data'}) — price/liquidity from the token endpoint will be missing.`);
      // Keyless fallback: map the mint to a CoinGecko coin id via /coins/list,
      // so price / mcap / history can still come from the keyless /coins/*
      // endpoints. Liquidity and pool split stay missing without the key.
      const lst = await cg.spacedFetch('/coins/list?include_platform=true', 'coins list with platforms (mint -> coin id)');
      if (lst.ok && Array.isArray(lst.data)) {
        listEntry = lst.data.find((c) => c.platforms && c.platforms.solana === mint) || null;
        if (listEntry) {
          coinId = coinId || listEntry.id;
          resolvedVia += `; onchain token endpoint needs an API key (${t.status}), so the mint was mapped keylessly via /coins/list to "${listEntry.id}" (${listEntry.name})`;
        } else {
          warnings.push(`Mint ${mint} was not found in the keyless /coins/list either — CoinGecko may not track it, or it is too new.`);
        }
      } else {
        warnings.push(`Mint -> coin mapping failed (${lst.status}: ${lst.note || 'no data'}).`);
      }
    }
  }

  // ---- 3. Coin detail + price history + comparables (public endpoints first:
  // the key-gated onchain calls below return 401 without a key, and burning
  // rate-limit budget on them first starves the calls that CAN succeed) ----
  if (coinId && !coin) {
    const cd = await cg.spacedFetch(
      `/coins/${encodeURIComponent(coinId)}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false`,
      'coin detail (market data, categories, platforms)'
    );
    if (cd.ok) coin = cd.data;
    else warnings.push(`Coin detail for "${coinId}" failed (${cd.status}: ${cd.note || 'no data'}).`);
  }
  let chart = null;
  if (coinId) {
    const ch = await cg.spacedFetch(`/coins/${encodeURIComponent(coinId)}/market_chart?vs_currency=usd&days=7`, 'coin price history (7d)');
    if (ch.ok) chart = ch.data;
    else warnings.push(`Price history failed (${ch.status}: ${ch.note || 'no data'}). 7d change will be missing.`);
  }

  // Comparables: match the coin's first category name to a /coins/categories id.
  let comparables = [];
  let comparableCategory = null;
  const coinCategories = (coin && coin.categories) || [];
  if (coinCategories.length) {
    const catList = await cg.spacedFetch('/coins/categories?order=market_cap_desc', 'coin categories');
    if (catList.ok && Array.isArray(catList.data)) {
      // Pick the coin's MOST relevant category, not the biggest one that
      // happens to contain it: the old code took the first match in the
      // market-cap-ordered list, which matched BONK to "Made in USA".
      // Prefer Solana-specific / theme categories, else the coin's own order.
      const byName = new Map(catList.data.map((c) => [String(c.name).toLowerCase(), c]));
      const preferred = ['solana ecosystem', 'solana meme', 'meme', 'dog-themed', 'pump.fun ecosystem'];
      const pickName =
        preferred.find((p) => coinCategories.some((n) => String(n).toLowerCase() === p && byName.has(p))) ||
        coinCategories.find((n) => byName.has(String(n).toLowerCase()));
      const match = pickName ? byName.get(String(pickName).toLowerCase()) : null;
      if (match) {
        comparableCategory = match.name;
        const mk = await cg.spacedFetch(
          `/coins/markets?vs_currency=usd&category=${encodeURIComponent(match.id)}&order=market_cap_desc&per_page=5&page=1&sparkline=false&price_change_percentage=24h`,
          'comparable coins in same category'
        );
        if (mk.ok && Array.isArray(mk.data)) {
          comparables = mk.data.filter((c) => c.id !== coinId).slice(0, 4).map((c) => ({
            name: c.name, symbol: (c.symbol || '').toUpperCase(), priceUsd: num(c.current_price),
            marketCapUsd: num(c.market_cap), change24hPct: num(c.price_change_percentage_24h),
            volume24hUsd: num(c.total_volume),
          }));
        }
      }
    }
  }

  // ---- 4. Key-gated onchain endpoints. Verified 6 Dec 2026: these return
  // 401 on the public API without a key. Attempted anyway (last, so a 401
  // cannot starve the public calls above); on 401 they are recorded as
  // missing. With COINGECKO_API_KEY set they run on the pro API and fill in.
  let pools = null;
  let holders = null;
  let info = null;
  let tokenPrice = null;
  if (mint) {
    const p = await cg.spacedFetch(`/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/pools`, 'onchain token pools (DEX, reserve, volume)');
    if (p.ok) pools = p.data;
    else warnings.push(`Pool detail unavailable (${p.status}: ${p.note || 'no data'}). Pool split will be missing unless the pro key is set.`);
    const h = await cg.spacedFetch(`/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/top_holders`, 'onchain top holders');
    if (h.ok) holders = h.data;
    else warnings.push(`Top-holders unavailable (${h.status}: ${h.note || 'no data'}). Holder concentration will be missing unless the pro key is set.`);
    const i = await cg.spacedFetch(`/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/info`, 'onchain token info (security / links)');
    if (i.ok) info = i.data;
    else warnings.push(`Token info unavailable (${i.status}: ${i.note || 'no data'}).`);
    const tp = await cg.spacedFetch(
      `/onchain/simple/networks/solana/token_price/${encodeURIComponent(mint)}?include_24hr_vol=true&include_24hr_price_change=true&include_market_cap=true`,
      'onchain simple token price'
    );
    if (tp.ok) tokenPrice = tp.data;
  }

  // ---- 5. Solana RPC: mint/freeze authority + supply (no key needed) ----
  let mintAuthority; // undefined = missing, null = renounced, string = held
  let freezeAuthority;
  let rpcSupply = null;
  let rpcDecimals = null;
  if (mint) {
    const acc = await solana.getMintAccount(mint, sources);
    if (acc.ok && acc.data && acc.data.value && acc.data.value.data && acc.data.value.data.parsed) {
      const inf = acc.data.value.data.parsed.info;
      mintAuthority = inf.mintAuthority === undefined ? null : inf.mintAuthority;
      freezeAuthority = inf.freezeAuthority === undefined ? null : inf.freezeAuthority;
      rpcDecimals = num(inf.decimals);
      rpcSupply = inf.supply !== undefined ? num(inf.supply) : null;
    } else {
      warnings.push(`Solana RPC getAccountInfo failed (${acc.status}: ${acc.note || 'no data'}) — mint/freeze authority will be missing.`);
    }
    const sup = await solana.getTokenSupply(mint, sources);
    if (sup.ok && sup.data && sup.data.value) {
      if (rpcSupply === null) rpcSupply = num(sup.data.value.amount);
    }
  }

  // Holder concentration, second source: Solana largest accounts (rate-limited
  // on the public RPC — often 429; recorded honestly when it fails).
  let largestAccounts = null;
  if (mint) {
    const la = await solana.getLargestAccounts(mint, sources);
    if (la.ok && la.data && Array.isArray(la.data.value)) largestAccounts = la.data.value;
    else warnings.push(`Solana RPC largest-accounts failed (${la.status}: ${la.note || 'no data'}) — holder split from RPC will be missing.`);
  }

  // ---- 5. Compute metrics (only from fetched values) ----
  const md = coin && coin.market_data ? coin.market_data : null;
  const priceUsd = num(tokenAttrs && tokenAttrs.price_usd) ?? (md ? num(md.current_price && md.current_price.usd) : null);
  const marketCapUsd = num(tokenAttrs && tokenAttrs.market_cap_usd) ?? (md ? num(md.market_cap && md.market_cap.usd) : null);
  const fdvUsd = num(tokenAttrs && tokenAttrs.fdv_usd) ?? (md ? num(md.fully_diluted_valuation && md.fully_diluted_valuation.usd) : null);
  let volume24hUsd = num(tokenAttrs && tokenAttrs.volume_usd && tokenAttrs.volume_usd.h24) ?? (md ? num(md.total_volume && md.total_volume.usd) : null);
  const liquidityUsd = num(tokenAttrs && tokenAttrs.total_reserve_in_usd);
  // Real simple-token-price shape (verified keyed, 6 Dec 2026):
  // data.attributes.{token_prices, market_cap_usd, h24_volume_usd,
  // h24_price_change_percentage} are maps keyed by mint address.
  let tpPrice = null; let tpChange24h = null;
  if (tokenPrice && tokenPrice.data && tokenPrice.data.attributes && mint) {
    const a = tokenPrice.data.attributes;
    tpPrice = num(a.token_prices && a.token_prices[mint]);
    tpChange24h = num(a.h24_price_change_percentage && a.h24_price_change_percentage[mint]);
    if (volume24hUsd === null) volume24hUsd = num(a.h24_volume_usd && a.h24_volume_usd[mint]);
    if (marketCapUsd === null) marketCapUsd = num(a.market_cap_usd && a.market_cap_usd[mint]);
  }
  const change24hPct = (md ? num(md.price_change_percentage_24h) : null) ?? tpChange24h;
  const athUsd = md ? num(md.ath && md.ath.usd) : null;
  const circulatingSupply = md ? num(md.circulating_supply) : null;
  const totalSupply = md ? num(md.total_supply) : (tokenAttrs ? num(tokenAttrs.normalized_total_supply) : null);

  // Token-info extras (keyed endpoint; real shape verified 6 Dec 2026):
  // attributes.{mint_authority, freeze_authority} are "yes"/"no" strings,
  // holders.distribution_percentage.top_10 is a string percent,
  // plus gt_score, is_honeypot, holders.count, developer_holding_percentage.
  let mintAuthorityInfo = null; let freezeAuthorityInfo = null;
  let gtScore = null; let isHoneypot = null; let holderCount = null; let developerHoldingPct = null;
  let infoTop10Pct = null;
  if (info && info.data && info.data.attributes) {
    const a = info.data.attributes;
    mintAuthorityInfo = typeof a.mint_authority === 'string' ? a.mint_authority.toLowerCase() : null;
    freezeAuthorityInfo = typeof a.freeze_authority === 'string' ? a.freeze_authority.toLowerCase() : null;
    gtScore = num(a.gt_score);
    isHoneypot = a.is_honeypot === undefined || a.is_honeypot === null ? null : String(a.is_honeypot);
    developerHoldingPct = num(a.developer_holding_percentage);
    if (a.holders) {
      holderCount = num(a.holders.count);
      if (a.holders.distribution_percentage) infoTop10Pct = num(a.holders.distribution_percentage.top_10);
    }
  }

  // Price history (7d) from market_chart.
  let change7dPct = null; let low7d = null; let high7d = null; let dailyVolatilityPct = null;
  let chartPoints = 0;
  if (chart && Array.isArray(chart.prices) && chart.prices.length > 1) {
    chartPoints = chart.prices.length;
    const first = chart.prices[0][1]; const last = chart.prices[chart.prices.length - 1][1];
    if (first > 0) change7dPct = ((last - first) / first) * 100;
    const vals = chart.prices.map((p) => p[1]);
    low7d = Math.min(...vals); high7d = Math.max(...vals);
    // Daily closes: last price of each UTC day, then stdev of daily returns.
    const byDay = new Map();
    for (const [ts, price] of chart.prices) byDay.set(new Date(ts).toISOString().slice(0, 10), price);
    const closes = [...byDay.values()];
    if (closes.length > 2) {
      const rets = [];
      for (let i = 1; i < closes.length; i++) if (closes[i - 1] > 0) rets.push(Math.log(closes[i] / closes[i - 1]));
      const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
      const sd = Math.sqrt(rets.reduce((a, r) => a + (r - mean) ** 2, 0) / rets.length);
      dailyVolatilityPct = sd * 100;
    }
  }

  // Pools (only when the key-gated endpoint succeeded).
  let poolRows = [];
  let topPoolSharePct = null;
  if (pools && Array.isArray(pools.data)) {
    poolRows = pools.data.slice(0, 5).map((p) => {
      const a = p.attributes || {};
      const dex = (p.relationships && p.relationships.dex && p.relationships.dex.data && p.relationships.dex.data.id) || 'missing';
      return {
        address: a.address || String(p.id || '').replace(/^solana_/, ''),
        name: a.name || 'missing',
        dex,
        reserveUsd: num(a.reserve_in_usd),
        volume24hUsd: num(a.volume_usd && a.volume_usd.h24),
        priceUsd: num(a.base_token_price_usd),
        createdAt: a.pool_created_at || 'missing',
      };
    });
    const total = poolRows.reduce((s, r) => s + (r.reserveUsd || 0), 0);
    if (total > 0 && poolRows[0] && poolRows[0].reserveUsd) topPoolSharePct = (poolRows[0].reserveUsd / total) * 100;
  }

  // Holders: CoinGecko top_holders first, else token-info distribution,
  // else Solana largest accounts.
  const holderFromList = (list, totalSupplyForShare) => {
    const rows = list.slice(0, 10).map((h) => {
      const a = h.attributes || h;
      const amount = num(a.amount ?? a.uiAmount);
      let pct = num(a.percentage);
      if (pct === null && amount !== null && totalSupplyForShare) pct = (amount / totalSupplyForShare) * 100;
      return { address: a.address || 'missing', amount, pct };
    });
    return rows;
  };
  // Real top_holders shape (verified keyed, 6 Dec 2026):
  //   data.attributes.holders = [{rank, address, label, amount, percentage, value}]
  // (NOT data[] of {attributes:{...}} — that assumed shape was wrong.)
  let top1Pct = null; let top10Pct = null; let holderRows = []; let holderSource = 'missing';
  if (holders && holders.data && holders.data.attributes && Array.isArray(holders.data.attributes.holders)) {
    holderSource = 'CoinGecko /onchain/.../top_holders';
    holderRows = holders.data.attributes.holders.slice(0, 10).map((h) => ({
      address: h.address || 'missing', amount: num(h.amount), pct: num(h.percentage),
    }));
    top1Pct = holderRows[0] ? holderRows[0].pct : null;
    top10Pct = holderRows.reduce((s, r) => s + (r.pct || 0), 0) || null;
  } else if (holders && Array.isArray(holders.data) && holders.data.length) {
    holderSource = 'CoinGecko /onchain/.../top_holders';
    holderRows = holderFromList(holders.data, totalSupply);
    top1Pct = holderRows[0] ? holderRows[0].pct : null;
    top10Pct = holderRows.reduce((s, r) => s + (r.pct || 0), 0) || null;
  } else if (infoTop10Pct !== null) {
    holderSource = 'CoinGecko /onchain/.../info (holders.distribution_percentage)';
    top10Pct = infoTop10Pct;
  } else if (largestAccounts && largestAccounts.length && rpcSupply) {
    holderSource = 'Solana RPC getTokenLargestAccounts';
    holderRows = largestAccounts.slice(0, 10).map((h) => ({
      address: h.address, amount: num(h.uiAmount),
      pct: h.uiAmount !== null && rpcSupply > 0 ? (Number(h.uiAmount) / (rpcSupply / Math.pow(10, rpcDecimals || 0))) * 100 : null,
    }));
    // Note: rpcSupply from getTokenSupply is raw amount; uiAmount is human.
    // Recompute against human supply if decimals known.
    const humanSupply = rpcDecimals !== null ? rpcSupply / Math.pow(10, rpcDecimals) : null;
    if (humanSupply) {
      holderRows = largestAccounts.slice(0, 10).map((h) => ({
        address: h.address, amount: num(h.uiAmount),
        pct: h.uiAmount !== null ? (Number(h.uiAmount) / humanSupply) * 100 : null,
      }));
      top1Pct = holderRows[0] ? holderRows[0].pct : null;
      top10Pct = holderRows.reduce((s, r) => s + (r.pct || 0), 0) || null;
    }
  }

  const metrics = {
    priceUsd, marketCapUsd, fdvUsd, volume24hUsd, liquidityUsd,
    change24hPct, change7dPct, low7d, high7d, dailyVolatilityPct, chartPoints,
    athUsd, circulatingSupply, totalSupply,
    top1Pct, top10Pct, holderSource, topPoolSharePct,
    mintAuthority, freezeAuthority, rpcSupply, rpcDecimals,
    mintAuthorityInfo, freezeAuthorityInfo, gtScore, isHoneypot,
    holderCount, developerHoldingPct,
  };

  const analysis = analyze(metrics);

  const result = {
    sample: false,
    generatedAt: startedAt,
    finishedAt: new Date().toISOString(),
    input,
    resolvedVia,
    name: (tokenAttrs && tokenAttrs.name) || (coin && coin.name) || (listEntry && listEntry.name) || 'missing',
    symbol: ((tokenAttrs && tokenAttrs.symbol) || (coin && coin.symbol) || (listEntry && listEntry.symbol) || 'missing').toUpperCase(),
    mint: mint || 'missing',
    coinId: coinId || 'missing',
    categories: coinCategories,
    comparableCategory,
    comparables,
    metrics,
    poolRows,
    topPoolIds,
    holderRows,
    analysis,
    warnings,
    sources: sources.map((s) => ({
      label: s.label, endpoint: s.endpoint, fetchedAt: s.fetchedAt,
      ok: s.ok, status: s.status, note: s.note || '',
    })),
    apiMode: cg.config.mode,
  };
  result.markdown = renderMarkdown(result);
  result.html = renderHtml(result);
  return result;
}

module.exports = { runDD };
