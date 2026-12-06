# Solana DD Agent — grounded token due-diligence agent

**Track:** Long Tail: AI Agents with CoinGecko Data (CoinGecko API × Superteam, Solana hackathon, 1–15 Dec 2026)
**Lens:** does it act reliably on its own, and are its answers grounded in data?

Give it a Solana mint address or a ticker. The agent fetches live data, scores
the token on stated, checkable rules, and writes a short due-diligence memo in
which **every figure cites the endpoint it came from** (endpoint + value +
timestamp). Anything the API did not return is written as **missing** — never
invented, never filled in from memory.

Built fresh 6 Dec 2026. Not a reskin of the Builder Kit's 24/7 market agent:
that recipe streams prices and posts updates; this agent does one autonomous
job — resolve → gather → score → memo — with a full source audit trail.

## What it does

```
node agent.js <mint-address | ticker>
```

1. **Resolves** the input: a mint address is used directly; a ticker goes
   through CoinGecko `/search` → coin detail → Solana platform address.
2. **Gathers** (each call recorded in the memo's Sources list):
   - CoinGecko onchain token: price, market cap, FDV, 24h volume, total
     reserve (liquidity), top pool ids
   - CoinGecko onchain pools / top holders / token info / simple token price
     (key-gated — see below)
   - CoinGecko coin detail + 7d price history (`market_chart`), categories,
     same-category comparables (`/coins/markets`)
   - Solana RPC (no key): mint account (mint/freeze authority, decimals,
     supply) and largest accounts
3. **Scores** with transparent rules (see "How the verdict is decided").
4. **Writes** `output/memo-<SYMBOL>-<timestamp>.{md,html,json}` plus
   `output/memo.md` / `memo.html` copies of the latest run.

## Run it

```bash
# no install step, no dependencies (Node 18+)
node agent.js So11111111111111111111111111111111111111112   # Wrapped SOL
node agent.js BONK                                          # ticker -> mint DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263
node agent.js --sample                                      # offline demo from a captured live run

# Web UI (same agent logic, thin wrapper)
node server.js        # http://localhost:3000
```

Optional: copy `.env.example` to `.env` (or export the variables) and set
`COINGECKO_API_KEY` to unlock the key-gated onchain endpoints. The agent
reads the variables straight from the environment — there is no dotenv
loader — so `COINGECKO_API_KEY=<key> node agent.js BONK` also works. Never
commit a real key; `.env` is git-ignored.

Verified live runs (6 Dec 2026, public mode, no key). Figures below are from
the cited run files; a fresh run will differ as the market moves:

| Token | Price | 24h | 7d | Verdict (score) | Memo |
|---|---|---|---|---|---|
| Wrapped SOL | $58.46 | +3.08% | −15.95% | Watch (2) | `output/memo-sol-2026-12-06T08-05-24.md` |
| BONK | $0.00000176 | +0.28% | −13.71% | Watch (1) | `output/memo-bonk-2026-12-06T08-13-03.md` |

BONK extras verified via Solana RPC in both runs: mint authority null,
freeze authority null. BONK comparables now correctly use the
"Solana Ecosystem" category (an earlier build matched the oversized
"Made in USA" category — fixed by preferring Solana-specific categories).
An earlier BONK run (`output/memo-bonk-2026-12-06T08-09-26.md`) recorded
$0.00000177 / +0.89% / −13.53% — same verdict, Watch (1).

## Screenshots

Web UI running keyless (public CoinGecko API + Solana RPC, no key). The live
BONK run shows the honest "missing" fields: liquidity and top-10 holders are
unavailable without an API key, and the memo says so instead of guessing.

![Web UI — hero](screenshots/01-ui-hero.png)
*Web UI home: paste a mint or ticker, run the agent.*

![Web UI — sample SOL memo](screenshots/02-ui-sample-sol.png)
*Offline sample run (captured live SOL data): Watch, score 2 — Top-10 holders
shown as "missing".*

![Web UI — live BONK run, keyless](screenshots/03-ui-live-bonk.png)
*Live keyless BONK run: Watch, score 1 — price $0.00000186, 24h +12.27%,
liquidity and top-10 holders "missing" (key-gated endpoints return 401).*

![Memo — Gaps & warnings](screenshots/05-memo-gaps-missing.png)
*Rendered memo (`output/memo.html`, latest BONK run): the "Gaps & warnings"
section lists every endpoint that could not be verified, with the 401/429
reason, followed by the full Sources table.*

## How CoinGecko API is used

CoinGecko data is the core of the product: price, market cap, volume,
liquidity, pools, holders, history and comparables all come from it. Solana
RPC is a second, independent onchain source for authorities/supply.

| Endpoint | Role | Without a key |
|---|---|---|
| `GET /onchain/networks/solana/tokens/{address}` | price, FDV, mcap, volume, liquidity, top pools | **Flaky 401** — worked in an early probe, then 401 (see below) |
| `GET /onchain/.../tokens/{address}/pools` | pool split: DEX, reserve, volume, age | 401 — needs key |
| `GET /onchain/.../tokens/{address}/top_holders` | holder concentration | 401 — needs key |
| `GET /onchain/.../tokens/{address}/info` | GT score, honeypot flag, holder count/distribution, mint/freeze "yes"/"no", dev holding | 401 — needs key |
| `GET /onchain/simple/.../token_price/{address}` | price / mcap / 24h change | 401 — needs key |
| `GET /onchain/.../pools/{pool}/ohlcv/day` | pool price history | 401 — needs key |
| `GET /coins/{id}`, `/coins/{id}/market_chart` | market data, 24h change, ATH, 7d history | works keyless |
| `GET /coins/markets`, `/coins/categories`, `/search` | comparables, categories, ticker resolve | works keyless |
| `GET /coins/list?include_platform=true` | mint → coin-id mapping when the onchain token endpoint 401s | works keyless |

**Key finding (verified live 6 Dec 2026):** all `/onchain/*` endpoints now
return 401 on the public API without a key. So the agent is built to degrade
honestly: keyless mode uses `/coins/*` + `/coins/list` + Solana RPC, marks
pools/holders/info as missing, and says so in the memo. With a key, those
sections fill in.

**API key (never in this repo):** the Long Tail Analyst key was claimed
6 Dec 2026 and is connected via the Secure Vault (custom.coingecko). The
agent reads it only from the environment:

```bash
COINGECKO_API_KEY=<key> node agent.js BONK   # pro-api.coingecko.com, x-cg-pro-api-key
```

No key is hardcoded, printed, or stored in any file here. `COINGECKO_DEMO_API_KEY`
is also supported (public base + `x-cg-demo-api-key`).

**Keyed path verified live 6 Dec 2026** (via the vault helper, key never
shown): `/api/v3/ping` OK; SOL simple token price $58.4573, mcap
$799,159,524.77, 24h volume $2,106,706,922.89, 24h change +2.20%; BONK
top holders live — top-1 10.40%, top-2 9.49%, top-3 6.04%, top-10 ≈ 40.78%;
BONK pools live — Bonk/SOL on Orca (reserve $175,604.68), Bonk/USDC on
Meteora ($174,119.55); BONK token info live — GT score 75.6, honeypot
"unknown", holders 1,015,159, mint/freeze authority "no", dev holding 0%.
The agent's parsers were fixed to the real response shapes from these calls
(`top_holders` is `data.attributes.holders[]`, `token_price` maps are keyed
by mint, `info.holders.distribution_percentage.top_10` is a string percent).

Rate limits: the public API is tight (~10 calls/min). The client spaces
calls ~1.2s apart and retries 429s with backoff (6s / 15s / 30s). A run takes
roughly 1–2 minutes in public mode. The Solana RPC `getTokenLargestAccounts`
call is also often 429 — when it fails, holder data stays missing.

## How Solana is used

- The token itself is a Solana mint; pools are Solana DEX pools (Orca,
  Meteora, …), holders are Solana token accounts.
- Mint/freeze authority and supply come from Solana RPC `getAccountInfo`
  (parsed mint data) — a check CoinGecko's info endpoint only gives with a key.
- No wallet connection is needed: this is a read-only research agent.

## How the verdict is decided

Rule-based, printed in full in every memo ("Score breakdown"):

| Rule | Points |
|---|---|
| 24h up / down >10% | +1 / −1 |
| 7d up / down >20% | +1 / −1 |
| Liquidity ≥$1M / <$100k / <$10k | +1 / −1 / −2 |
| 24h volume <1% of mcap | −1 |
| Holders: top-1 ≥20% or top-10 ≥50% / top-10 ≥35% / top-10 ≤20% | −2 / −1 / +1 |
| Mint authority held / renounced | −2 / +1 |
| Freeze authority held | −1 |
| Top pool >80% of liquidity | −1 |
| Price >70% below ATH / within 20% of ATH | −1 / +1 |
| Honeypot flag "yes" | −2 + critical |

**Bull** at +3 with no critical flag; **Bear** at −2 or below, or any critical
flag (mint authority live, extreme concentration, <$10k liquidity, honeypot);
otherwise **Watch**. Missing data scores 0 and is flagged — the agent never
assumes a missing check passed.

## Project layout

```
agent.js            CLI entry (node agent.js <mint|ticker>)
server.js           Web UI (http://localhost:3000, POST /api/dd)
lib/
  run.js            orchestration: resolve -> gather -> score -> render
  coingecko.js      CoinGecko client (public/pro/demo, 429 retry, source log)
  solana.js         Solana RPC client (getAccountInfo, getTokenSupply, largest accounts)
  analyze.js        transparent scoring rules + verdict
  render.js         memo as Markdown + standalone HTML
  format.js         number formatting
public/             web UI (index.html, style.css, app.js) — dark, fierce, no purple
sample/
  sample-sol.json   captured live SOL run for offline --sample demo
output/             generated memos (SOL + BONK verified runs)
.env.example        environment variables (empty placeholders, no real keys)
screenshots/        web UI + memo screenshots for this README
```

## Limits (honest)

- Without the Analyst key, pool split, holder concentration and GT/honeypot
  data are missing by design (401). The memo says so; the score does not
  pretend otherwise.
- `total_reserve_in_usd` is CoinGecko's reported figure — for wSOL it reports
  ~$16B; the memo cites it as reported, it is not independently verified.
- This is research, not financial advice. Verify the cited endpoints yourself.

## Submission status

- [x] Public GitHub repo: https://github.com/spasysol/solana-dd-agent — no
      API key in it (`.env` is git-ignored; the key lives in the Secure Vault)
- [x] Demo video ≤ 3 min: https://www.youtube.com/watch?v=lkH5IHw1arg
      (57 s, Unlisted) — shows a live run
- [x] Live demo link: https://spasysol.github.io/solana-dd-agent/
      (GitHub Pages, static mirror of `public/` — Pages-only tweaks: relative asset paths, and SAMPLE loads the captured memo client-side since there is no server backend)
- [ ] Set `COINGECKO_API_KEY` in the deployment environment so the demo shows
      the full onchain sections (pools, holders, info)
- [ ] Submit on Superteam Earn (AI Agents track) before 15 Dec 2026 23:59 UTC
- [ ] Builder: Spasy Sol — Superteam Earn @spasysol, GitHub @SpasySol,
      X @Spacy_Sol

*Data: [CoinGecko API](https://www.coingecko.com/en/api). Solana onchain data via Solana RPC.*
