// Solana public RPC (no key) — second onchain source, independent of CoinGecko.
// Used for mint / freeze authority and token supply, which the CoinGecko
// /onchain/.../info endpoint only returns with an API key. Every call is
// recorded as a source; a 429 / failure is reported as "missing", never faked.

const DEFAULT_RPC = 'https://api.mainnet-beta.solana.com';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function rpcCall(method, params, sources, attempt = 1) {
  const url = process.env.SOLANA_RPC_URL || DEFAULT_RPC;
  const fetchedAt = new Date().toISOString();
  const record = {
    label: `Solana RPC ${method}`,
    endpoint: `POST ${url} :: ${method}`,
    url,
    fetchedAt,
    ok: false,
    status: null,
    note: '',
  };
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      signal: AbortSignal.timeout(20000),
    });
    record.status = res.status;
    const data = await res.json();
    if (data.error) {
      record.note = `RPC error ${data.error.code}: ${data.error.message}`;
      // One retry on rate-limit, then give up honestly.
      if (data.error.code === 429 && attempt === 1) {
        await sleep(1500);
        return rpcCall(method, params, sources, 2);
      }
    } else if (data.result) {
      record.ok = true;
      record.data = data.result;
    } else {
      record.note = 'RPC returned no result';
    }
  } catch (err) {
    record.note = `fetch failed: ${err.message}`;
  }
  sources.push(record);
  return record;
}

async function getMintAccount(mint, sources) {
  return rpcCall('getAccountInfo', [mint, { encoding: 'jsonParsed' }], sources);
}

async function getTokenSupply(mint, sources) {
  return rpcCall('getTokenSupply', [mint], sources);
}

async function getLargestAccounts(mint, sources) {
  return rpcCall('getTokenLargestAccounts', [mint], sources);
}

module.exports = { getMintAccount, getTokenSupply, getLargestAccounts };
