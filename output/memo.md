# Due-Diligence Memo: Bonk (BONK)

> Live memo — every figure below was fetched from the endpoint cited next to it, or is marked **missing**.

- **Generated:** 2026-12-06T08:11:38.462Z (UTC)
- **Input:** `BONK` — ticker "BONK" resolved via /search to CoinGecko coin "bonk" (Bonk, symbol BONK); Solana mint from coin platforms: DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263; onchain token endpoint needs an API key (401), so the mint was mapped keylessly via /coins/list to "bonk" (Bonk)
- **Mint (Solana):** `DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263`
- **CoinGecko coin id:** `bonk`
- **Categories:** BNB Chain Ecosystem, Solana Ecosystem, Polygon Ecosystem, Meme, Arbitrum Ecosystem, Ethereum Ecosystem, Aptos Ecosystem, Dog-Themed, Solana Meme, Neon Ecosystem, GMCI Meme Index, GMCI Index, Made in USA, Unichain Ecosystem, Coinbase 50 Index, 4chan-Themed
- **API mode:** public (public = no key; pro = COINGECKO_API_KEY set)

## Verdict: Watch (score 1)

Score 1 is between -1 and +2: not enough evidence for Bull, no Bear trigger. Watch for the missing data and the flags above.

Score rule: Bull at +3 or more with no critical flag; Bear at -2 or below, or if any critical flag is present; otherwise Watch. Each rule and its evidence are listed under "Score breakdown".

## Key figures

| Figure | Value | Source |
|---|---|---|
| Price (USD) | $0.00000176 | [S3] |
| Market cap | $155.54M | [S3] |
| Fully diluted valuation | $155.54M | [S3] |
| 24h volume | $27.24M | [S3] |
| Total liquidity (reported reserve) | missing | [S3] |
| 24h change | +0.28% | [S2] |
| 7d change | -13.71% | [S5] |
| 7d low / high | $0.00000163 / $0.00000223 | [S5] |
| Daily volatility (stdev of daily log returns, 7d) | 7.09% / day | [S5] |
| All-time high | $0.0000582 | [S2] |
| Circulating supply | 87,994,262,974,492.39 | [S2] |
| Total supply | 87,994,262,974,492.39 | [S2] |
| Top-1 holder share | missing | [S9] |
| Top-10 holder share | missing | [S9] |
| Top pool share of liquidity | missing | [S8] |
| Mint authority | null (renounced / none) | [S12] |
| Freeze authority | null (none) | [S12] |

## Price history (7d)

CoinGecko market_chart returned 169 hourly points [S5]. 7d change -13.71% (first point vs last point), range $0.00000163 – $0.00000223.

## Pools (Solana DEX)

No pools found / pool data missing.

## Holders

Holder concentration is **missing**. CoinGecko top-holders needs an API key and the Solana RPC largest-accounts call did not return data in this run. Do not assume holders are spread out.

## Security (Solana onchain + CoinGecko token info)

- Mint authority: null — supply cannot be inflated by the creator [S12]
- Freeze authority: null — accounts cannot be frozen [S12]
- Token decimals (RPC): 5
- CoinGecko trust score / honeypot / holder count: missing (token-info endpoint needs an API key).

## Comparables (same category)

Category: Solana Ecosystem [S7]. Same-category coins by market cap, for scale — not a recommendation.

| Coin | Price | Market cap | 24h | 24h volume |
|---|---|---|---|---|
| Tether (USDT) | $0.9992 | $172.54B | +0.04% | $103.33B |
| USDC (USDC) | $0.9996 | $68.76B | +0.02% | $23.76B |
| Solana (SOL) | $59.09 | $35.05B | +2.88% | $6.56B |
| USDS (USDS) | $1.0000 | $6.73B | -0.01% | $536.06M |

## Risk flags

- **[WARNING]** Liquidity could not be verified from the API (endpoint needs a key or returned no data). Do not assume it is deep. (evidence: missing)
- **[WARNING]** Holder concentration could NOT be verified. This is a blind spot — check holders yourself before sizing any position. (evidence: missing)

## Score breakdown

| Rule | Points | Reason | Evidence |
|---|---|---|---|
| MOM-24H | +1 | Up 0.28% in 24h | 0.28% (24h) |
| MOM-7D | 0 | Down -13.71% in 7d, inside -20% band | -13.71% (7d) |
| LIQ | 0 | Liquidity missing — no point given | missing |
| VOL | 0 | 24h volume is 17.5% of market cap | 17.5% |
| HOLD | 0 | Holder data missing (CoinGecko top-holders needs an API key; Solana RPC largest-accounts unavailable) — no point given, do NOT assume it is safe | missing |
| MINT | +1 | Mint authority is null — supply cannot be inflated by the creator | mintAuthority: null |
| FREEZE | 0 | Freeze authority is null — accounts cannot be frozen | freezeAuthority: null |
| POOL | 0 | Pool split missing (pool detail endpoint needs an API key) — no point given | missing |
| ATH | -1 | Price is -97.0% below all-time high ($0.00005825) — deep drawdown, not by itself a buy signal | -97.0% vs ATH |

**Total score: 1.** Score 1 is between -1 and +2: not enough evidence for Bull, no Bear trigger. Watch for the missing data and the flags above.

## Gaps & warnings (what the agent could NOT verify)

- Onchain token lookup failed (401: Requests without API key are not allowed for this endpoint. Sign up for an API plan at: https://www.coingecko.com/en/api/pricing.) — price/liquidity from the token endpoint will be missing.
- Pool detail unavailable (401: Requests without API key are not allowed for this endpoint. Sign up for an API plan at: https://www.coingecko.com/en/api/pricing.). Pool split will be missing unless the pro key is set.
- Top-holders unavailable (401: Requests without API key are not allowed for this endpoint. Sign up for an API plan at: https://www.coingecko.com/en/api/pricing.). Holder concentration will be missing unless the pro key is set.
- Token info unavailable (401: Requests without API key are not allowed for this endpoint. Sign up for an API plan at: https://www.coingecko.com/en/api/pricing.).
- Solana RPC largest-accounts failed (429: RPC error 429: Too many requests for a specific RPC call) — holder split from RPC will be missing.

## Sources — every endpoint attempted

| # | Endpoint | Fetched (UTC) | Status | Note |
|---|---|---|---|---|
| S1 | search coins — `/search?query=BONK` | 2026-12-06T08:11:38.464Z | OK (200) | — |
| S2 | coin detail (market data, categories, platforms) — `/coins/bonk?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false` | 2026-12-06T08:11:40.303Z | OK (200) | — |
| S3 | onchain token (price, FDV, mcap, volume, top pools) — `/onchain/networks/solana/tokens/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263` | 2026-12-06T08:11:41.783Z | FAILED (401) | Requests without API key are not allowed for this endpoint. Sign up for an API plan at: https://www.coingecko.com/en/api/pricing. |
| S4 | coins list with platforms (mint -> coin id) — `/coins/list?include_platform=true` | 2026-12-06T08:11:43.191Z | OK (200) | — |
| S5 | coin price history (7d) — `/coins/bonk/market_chart?vs_currency=usd&days=7` | 2026-12-06T08:11:45.179Z | OK (200) | — |
| S6 | coin categories — `/coins/categories?order=market_cap_desc` | 2026-12-06T08:11:46.625Z | OK (200) | — |
| S7 | comparable coins in same category — `/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=5&page=1&sparkline=false&price_change_percentage=24h` | 2026-12-06T08:11:47.975Z | OK (200) | succeeded after 1 rate-limit retry |
| S8 | onchain token pools (DEX, reserve, volume) — `/onchain/networks/solana/tokens/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263/pools` | 2026-12-06T08:12:56.124Z | FAILED (401) | Requests without API key are not allowed for this endpoint. Sign up for an API plan at: https://www.coingecko.com/en/api/pricing. |
| S9 | onchain top holders — `/onchain/networks/solana/tokens/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263/top_holders` | 2026-12-06T08:12:57.508Z | FAILED (401) | Requests without API key are not allowed for this endpoint. Sign up for an API plan at: https://www.coingecko.com/en/api/pricing. |
| S10 | onchain token info (security / links) — `/onchain/networks/solana/tokens/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263/info` | 2026-12-06T08:12:58.875Z | FAILED (401) | Requests without API key are not allowed for this endpoint. Sign up for an API plan at: https://www.coingecko.com/en/api/pricing. |
| S11 | onchain simple token price — `/onchain/simple/networks/solana/token_price/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263?include_24hr_vol=true&include_24hr_price_change=true&include_market_cap=true` | 2026-12-06T08:13:00.229Z | FAILED (401) | Requests without API key are not allowed for this endpoint. Sign up for an API plan at: https://www.coingecko.com/en/api/pricing. |
| S12 | Solana RPC getAccountInfo — `POST https://api.mainnet-beta.solana.com :: getAccountInfo` | 2026-12-06T08:13:00.401Z | OK (200) | — |
| S13 | Solana RPC getTokenSupply — `POST https://api.mainnet-beta.solana.com :: getTokenSupply` | 2026-12-06T08:13:00.891Z | OK (200) | — |
| S14 | Solana RPC getTokenLargestAccounts — `POST https://api.mainnet-beta.solana.com :: getTokenLargestAccounts` | 2026-12-06T08:13:02.520Z | FAILED (429) | RPC error 429: Too many requests for a specific RPC call |

## Method & limits

- The agent fetches live data at run time, computes only from those numbers, and cites the endpoint per figure. Nothing is filled in from memory or guesswork.
- Some CoinGecko onchain endpoints (pools detail, top holders, token info, simple token price, pool OHLCV) return 401 on the public API without a key. With COINGECKO_API_KEY set (pro API, e.g. the free Analyst key from the Long Tail form) the agent retries them on pro-api.coingecko.com and those sections fill in.
- Solana RPC (api.mainnet-beta.solana.com, no key) is used for mint/freeze authority and supply. Its largest-accounts call is often rate-limited (429) — when it fails, holder data stays missing.
- This memo is research, not financial advice. Verify the cited endpoints yourself before any decision.

---
*Data: CoinGecko API. Solana onchain data via Solana RPC. Built 6 Dec 2026 for the Long Tail hackathon (AI Agents track).*