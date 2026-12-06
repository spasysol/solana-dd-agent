// CoinGecko API client — public first, pro/demo key when present.
// No key is ever printed. No invented data: every call returns a source
// record (ok / status / error) that the memo cites, including failures.
//
// Verified 6 Dec 2026 (live probes, this VM):
//   Keyless (no key) — these work: /ping, /search, /coins/{id},
//     /coins/{id}/market_chart, /coins/markets, /coins/categories,
//     /coins/list?include_platform=true
//   Key-gated (401 without a key) — ALL /onchain/* endpoints, including
//     /onchain/networks/solana/tokens/{address}, which returned 200 without
//     a key in an early probe and then flipped to 401. They unlock with the
//     Analyst/pro key (claimed 6 Dec 15:02 WIB, emailed to the builder).
// The agent attempts the onchain endpoints anyway and records the 401 as
// "missing — requires API key", and falls back to the keyless /coins/*
// endpoints + Solana RPC so a memo is still grounded without a key.

const PUBLIC_BASE = 'https://api.coingecko.com/api/v3';
const PRO_BASE = 'https://pro-api.coingecko.com/api/v3';

function getConfig() {
  const proKey = process.env.COINGECKO_API_KEY || '';
  const demoKey = process.env.COINGECKO_DEMO_API_KEY || '';
  if (proKey) {
    return { base: PRO_BASE, headers: { 'x-cg-pro-api-key': proKey }, mode: 'pro' };
  }
  if (demoKey) {
    return { base: PUBLIC_BASE, headers: { 'x-cg-demo-api-key': demoKey }, mode: 'demo' };
  }
  return { base: PUBLIC_BASE, headers: {}, mode: 'public' };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CoinGeckoClient {
  constructor() {
    this.config = getConfig();
    this.sources = []; // every attempted call, in order
  }

  // One fetch. Never throws for HTTP errors — returns a source record.
  // Retries 429 (rate limit) up to 3 times with backoff, honouring
  // Retry-After when present — the public API is tight (~10 calls/min),
  // and a 429 must not turn a good figure into "missing".
  async fetchJson(path, label) {
    const url = this.config.base + path;
    const fetchedAt = new Date().toISOString();
    const record = { label, endpoint: path, url, fetchedAt, ok: false, status: null, note: '' };
    const started = Date.now();
    for (let attempt = 0; attempt < 4; attempt++) {
      if (attempt > 0) {
        const waitMs = [6000, 15000, 30000][attempt - 1] || 30000;
        await sleep(waitMs);
      }
      try {
        const res = await fetch(url, {
          headers: { Accept: 'application/json', ...this.config.headers },
          signal: AbortSignal.timeout(30000),
        });
        record.status = res.status;
        record.ms = Date.now() - started;
        const retryAfter = res.headers.get('retry-after');
        const text = await res.text();
        let data = null;
        try { data = JSON.parse(text); } catch { data = null; }
        if (res.status === 429) {
          if (attempt < 3) {
            if (retryAfter) await sleep(Math.min(Number(retryAfter) * 1000 || 0, 60000));
            record.note = `rate-limited (429), retry ${attempt + 1}/3`;
            continue;
          }
          record.note = 'rate-limited (429) after 3 retries';
          record.data = data;
          this.sources.push(record);
          return record;
        }
        if (res.ok && data !== null) {
          record.ok = true;
          record.data = data;
          record.note = attempt > 0 ? `succeeded after ${attempt} rate-limit retr${attempt === 1 ? 'y' : 'ies'}` : '';
        } else if (data && data.status && data.status.error_message) {
          record.note = data.status.error_message;
          record.data = data;
        } else {
          record.note = `HTTP ${res.status}`;
          record.data = data;
        }
        this.sources.push(record);
        return record;
      } catch (err) {
        record.note = `fetch failed: ${err.message}`;
        if (attempt < 3) continue;
      }
    }
    record.note = record.note || 'fetch failed after retries';
    this.sources.push(record);
    return record;
  }

  // Polite spacing between calls (public API is rate-limited).
  async spacedFetch(path, label, delayMs = 1200) {
    await sleep(delayMs);
    return this.fetchJson(path, label);
  }

  // --- Endpoints used (see README for the role of each) ---
  ping() { return this.fetchJson('/ping', 'ping'); }

  token(mint) {
    return this.fetchJson(
      `/onchain/networks/solana/tokens/${encodeURIComponent(mint)}`,
      'onchain token (price, FDV, mcap, volume, top pools)'
    );
  }

  pools(mint) {
    return this.fetchJson(
      `/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/pools`,
      'onchain token pools (DEX, reserve, volume)'
    );
  }

  topHolders(mint) {
    return this.fetchJson(
      `/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/top_holders`,
      'onchain top holders'
    );
  }

  tokenInfo(mint) {
    return this.fetchJson(
      `/onchain/networks/solana/tokens/${encodeURIComponent(mint)}/info`,
      'onchain token info (security / links)'
    );
  }

  tokenPrice(mint) {
    return this.fetchJson(
      `/onchain/simple/networks/solana/token_price/${encodeURIComponent(mint)}` +
        '?include_24hr_vol=true&include_24hr_price_change=true&include_market_cap=true',
      'onchain simple token price'
    );
  }

  poolOhlcv(poolAddress, days = 7) {
    return this.fetchJson(
      `/onchain/networks/solana/pools/${encodeURIComponent(poolAddress)}/ohlcv/day?aggregate=1&limit=${days}`,
      'onchain pool OHLCV (daily)'
    );
  }

  search(query) {
    return this.fetchJson(`/search?query=${encodeURIComponent(query)}`, 'search coins');
  }

  coin(id) {
    return this.fetchJson(
      `/coins/${encodeURIComponent(id)}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false`,
      'coin detail (market data, categories, platforms)'
    );
  }

  marketChart(id, days = 7) {
    return this.fetchJson(
      `/coins/${encodeURIComponent(id)}/market_chart?vs_currency=usd&days=${days}`,
      `coin price history (${days}d)`
    );
  }

  categories() {
    return this.fetchJson('/coins/categories?order=market_cap_desc', 'coin categories');
  }

  marketsByCategory(categoryId, perPage = 5) {
    return this.fetchJson(
      `/coins/markets?vs_currency=usd&category=${encodeURIComponent(categoryId)}&order=market_cap_desc&per_page=${perPage}&page=1&sparkline=false&price_change_percentage=24h`,
      'comparable coins in same category'
    );
  }

  // Keyless mint -> coin-id mapping. /coins/list is one call and lets the
  // agent work without the key-gated onchain token endpoint.
  coinsList() {
    return this.fetchJson('/coins/list?include_platform=true', 'coins list with platforms (mint -> coin id)');
  }
}

module.exports = { CoinGeckoClient, getConfig, PUBLIC_BASE, PRO_BASE };
