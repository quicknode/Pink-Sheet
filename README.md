# Pink Sheet

A back office for stock tokens on Robinhood Chain Mainnet, laid out as the markets pages of a salmon financial daily. Every headline is written from live chain state, every table under it is chain state at a named block, and the dateline is a control: open any past block and the whole paper re-reads at it. The data arrives over a [Quicknode](https://www.quicknode.com/chains/robinhood) endpoint with the Stock Token API and Explorer API add-ons. There is no seeded data and no indexer in the path. When the chain has not told us something, the page says so.

Pink sheets were the paper that over-the-counter stock quotes used to be printed on. This one is printed from the chain.

![Desk](docs/screenshots/desk.png)

## What it answers

- How much stock token value is past the sequencer but not yet final on Ethereum, and how far behind is finality?
- Where is my transfer on its way to finality, and when does it clear?
- Which corporate actions have landed, which are scheduled, and what did each one do to the multiplier?
- If a split, a dividend, a price shock or a stale feed hit a token right now, which Morpho Blue borrowers would be liquidated, and which oracles would get it wrong?
- What does a wallet hold at a block, what did it earn from dividends, and can someone else recompute the statement?
- Is each token's Chainlink feed live, closed for the session, or stale?
- What is one token's whole picture: price, multiplier, flow, settlement, actions, and the Morpho markets built on it?

## Running it

You need Node 22 and a [Quicknode Robinhood Chain Mainnet](https://www.quicknode.com/chains/robinhood) endpoint, HTTP and WebSocket, with two add-ons enabled: **Stock Token API** (token registry, balances, oracle health, corporate actions, finality) and **Explorer API** (wallet transfer history). The Stock Token API add-on is required for the token registry; the Explorer API add-on is optional and only affects wallet transfer history.

```sh
cp .env.example .env     # paste your Quicknode endpoint URLs
npm install && npm --prefix web install
npm run dev              # API on :8790, UI on :5190
```

With the [Quicknode CLI](https://www.quicknode.com/docs/cli) installed, fill `.env` from an existing endpoint without copying tokens by hand:

```sh
qn endpoint list -o json                 # find a robinhood-mainnet endpoint id
qn endpoint urls <id> -o json            # http_url and wss_url go into .env
```

`RETENTION_DAYS` (default 4) bounds the SQLite file: transfers and finality samples older than that are pruned every hour and the file is vacuumed in place. Balances, prices and multipliers at a past block come from the chain, so past editions keep working beyond retention; only the transfer flow and the in-flight window are limited to it. `DEMO_SCHEDULED=NVDA:90` injects one synthetic scheduled corporate action for development and is labelled as such on every page; never set it in production.

The first start builds an index of Morpho Blue markets and borrowers from the chain, which takes about ten minutes on a paid endpoint. The Drill page says "index still backfilling" until it is done. Everything else is live from the first head.

## Deploying

Two halves, deployed separately, the same shape as [Styx](https://github.com/quicknode/Styx): the API in one container on a host that stays on, the web on Vercel, and a shared secret so that only the Vercel proxy can reach the API.

**The API.** It keeps a WebSocket open and a SQLite file on disk. One container from the `Dockerfile`, API only, running as the unprivileged `node` user on a read-only filesystem with every capability dropped; the data volume is the only writable path:

```sh
cp .env.example .env            # the Quicknode endpoint, PINKSHEET_PROXY_SECRET, LOGO_REFRESH_SECRET (openssl rand -hex 32 each)
chmod 600 .env
docker compose up -d --build    # listens on 127.0.0.1:8791, data on the pinksheet-data volume
docker exec pinksheet wget -qO- http://127.0.0.1:8790/api/health
```

Put a reverse proxy that terminates TLS and compresses in front of it. Route only `/api/*` and `/webhooks/streams`, and `/api/*` only when the request carries the proxy secret, so the API is unreachable except through the Vercel middleware. With Caddy, which fetches its own certificate:

```
api.example.com {
        encode zstd gzip
        handle /api/* {
                @proxy header X-Pinksheet-Proxy <PINKSHEET_PROXY_SECRET>
                handle @proxy {
                        reverse_proxy 127.0.0.1:8791
                }
                handle {
                        respond 403
                }
        }
        handle /webhooks/streams {
                reverse_proxy 127.0.0.1:8791
        }
        handle {
                respond 404
        }
}
```

The nested `handle` blocks matter: Caddy evaluates a bare `respond 403` before `reverse_proxy` whatever order they are written in. Keep the Caddyfile readable by root and the Caddy user only, validate it, then reload. The server checks the same secret again in constant time and refuses `/api` without it (loopback inside the container is exempt so the Docker health check works), rate limits the expensive routes itself (`POST /api/drill` six runs per client per ten minutes and two at a time, `/api/block-at` and `/api/wallet/:addr` sixty a minute, 600 a minute across `/api`, 120 a minute on past-block reads and transaction lookups, at most 200 live SSE connections), clamps every numeric parameter, and only accepts symbols that are in the registry. The limiter keys on the visitor address the middleware reports in `x-pinksheet-client-ip`, which is honoured only on requests that carry the proxy secret, so one busy visitor cannot lock the others out and nobody can spoof the header. The Streams webhook answers 404 until `STREAMS_SECRET` is set, compares the secret in constant time, validates every log before storing it, and caps deliveries at 2 MB. `GET /api/logo/<SYM>?refresh` needs `LOGO_REFRESH_SECRET` in `x-pinksheet-refresh-secret` and is refused while that is unset. `GET /api/health` returns 200 while the head is fresh and 503 otherwise, with the collector lag, the database size, the retention settings and whether a Stream is delivering. Transfers and tag samples older than `RETENTION_DAYS` (default 4) are pruned every hour and the file is vacuumed incrementally, so disk use stays flat at roughly 350 MB a day of retention; drill results age out with it.

**The web on Vercel.** `vercel.json` builds `web/` and `middleware.ts` proxies every `/api` request to the API. Set two variables in the Vercel project: `PINKSHEET_API_ORIGIN`, the API's HTTPS origin (`https://api.example.com`), and `PINKSHEET_PROXY_SECRET`, marked sensitive, the same value as in the API's `.env` and the proxy config. The middleware drops any `x-pinksheet-proxy` or `x-pinksheet-client-ip` header a visitor sent, sets the secret and the visitor's address, and rewrites. Browsers only ever talk to Vercel, so the API's address stays out of the page and out of this repository. The rewrite streams, so the live updates at `/api/stream` pass through.

**Then Streams.** Once the API has its HTTPS URL, deliver transfers and Morpho events through a [Quicknode Stream](https://www.quicknode.com/streams) instead of polling `eth_getLogs` on every head. Robinhood Chain produces blocks in under a second, so an open-ended Stream needs a batch size of at least five with elastic batching, which delivers as soon as blocks arrive; the script sets both, plus the `x-pinksheet-secret` header the webhook checks:

```sh
QN_API_KEY=... STREAMS_WEBHOOK_URL=https://api.example.com/webhooks/streams STREAMS_SECRET=... node scripts/create-stream.mjs [start_block]
```

`qn stream test-filter --network robinhood-mainnet --dataset logs --block <n> --filter-file scripts/streams-filter.js --filter-language javascript` checks the filter against any block first. `qn stream create` has no flag for custom headers, so if you create the Stream with the CLI or the dashboard, add the `x-pinksheet-secret` header to the webhook destination afterwards; without it every delivery is refused with 401 and the Stream terminates after its retries. When `/api/health` shows `streams.delivering: true`, set `STREAMS_ONLY=1` (which requires `STREAMS_SECRET`) and restart to stop the polling collector.

**Checks.** `docker exec pinksheet id -u` is not 0. From outside, `/api/status` without the header answers 403, with it 200, and port 8791 is filtered. The Vercel site loads, the live updates tick, a drill runs, and after six drills a second person on another network can still run one.

**Without Docker.** `npm run build:server` compiles the server to `dist/` and `npm run start` runs it with plain Node; `npm run build` produces the static web in `web/dist`, which expects `/api` on the same origin.

## How it is built

Two processes and one SQLite file.

The server (`server/`) is Hono on Node with viem. It subscribes to new heads over WebSocket, scans stock token `Transfer` logs and Morpho Blue `CreateMarket` and `Borrow` logs as blocks arrive, tracks the `safe` and `finalized` tags, and keeps transfers, corporate actions, the Morpho index and drill results in `node:sqlite`. Live updates go out over Server Sent Events at `/api/stream`.

The UI (`web/`) is Vite, React and Tailwind. It is set like a newspaper: Newsreader for the masthead, headlines, decks and figures, Source Sans 3 for tables and labels, both self-hosted, one paper tone, one ink, one teal, one red, no texture, no shadows, no filters on anything but the company marks. Tables use fixed column widths and tabular numerals so figures line up down the page. The one-second clock reaches only the dateline and the countdowns; tables tick every fifteen seconds with memoized rows, the departures board is capped at sixty lines with a "show more", and the production build idles at well under a quarter second of CPU per ten seconds with no long tasks.

### API

| Route | What it returns |
|---|---|
| `GET /api/status` | Chain, endpoint capabilities, head, finality tags, token count |
| `GET /api/health` | Liveness: 200 while the head is fresh, 503 otherwise; collector lag, db size, retention, Streams delivery |
| `GET /api/tokens` | The stock token registry: addresses, names, multipliers, feeds, trading capabilities |
| `GET /api/desk?block=` | The front page: head, tags, oracle health, value in flight, last-hour volume, corporate actions. With `block`, the same read at that block where the data allows it |
| `GET /api/series?minutes=&symbol=&block=` | Per-minute transfer flow for the chart, chain-wide or for one token |
| `GET /api/flight?limit=` | Every transfer in flight with its stage, plus counts and USD by stage |
| `GET /api/tx/:hash` | The settlement ticket for one transaction: receipt, finality stage, batch, L1 confirmations, estimates, transfers |
| `GET /api/oracle?block=` | Chainlink feed status per token, session, mint window, sequencer |
| `GET /api/actions?limit=` | Corporate actions, past and scheduled |
| `GET /api/wallet/:addr?block=` | Positions, dividends and splits received, transfer history |
| `GET /api/token/:symbol?block=` | One token's tear sheet: registry entry, feed, in-flight share, actions, Morpho markets and debt |
| `GET /api/listings?block=` | Every token with price, feed status, multiplier, pending action, last-hour volume and Morpho debt |
| `GET /api/drill/protocols`, `/scenarios`, `/history` | Morpho markets by token, the five scenarios, past findings |
| `POST /api/drill` | Run a scenario against live mainnet state through `eth_simulateV1` |
| `GET /api/block/:number`, `/api/block-at?t=` | Block timestamps and the first block at a time, for editions |
| `GET /api/logo/:symbol` | The company mark, resolved once and cached |
| `GET /api/stream` | SSE: `hello`, `head`, `flight` |
| `POST /webhooks/streams` | Quicknode Streams delivery |

## Where the data comes from

All chain data arrives through one Quicknode endpoint; nothing else is called for chain state. The Stock Token API methods come first; raw reads over the same endpoint are the fallback where one exists, and the page notes when it is on a fallback.

| Need | Source |
|---|---|
| Token list, names, multipliers, trading capabilities, feed addresses | Stock Token API `qn_getStockTokens` and `qn_getOracleHealth`, required |
| Balances, oracle health, corporate actions, finality | Stock Token API `qn_getStockTokenBalances`, `qn_getOracleHealth`, `qn_getCorporateActions`, `qn_getTransactionFinality` (fallbacks: multicall, feed reads, ERC-7201 storage, the safe and finalized tags) |
| Wallet transfer history | Explorer API `qn_getAssetTransfers` (fallback: the local collector's window) |
| Live transfers and Morpho events | Quicknode Streams, or `eth_getLogs` on every head |
| Morpho markets and borrowers | A log index of Morpho Blue `CreateMarket` and `Borrow`, positions read live with `position()` |
| Simulation and tracing | `eth_simulateV1` with state overrides, `debug_traceCall` with the prestate and call tracers |
| Heads and tags | `eth_subscribe` newHeads over WebSocket, `eth_getBlockByNumber` for `safe` and `finalized` |

Morpho Blue is `0x9D53d5E3bd5E8d4Cbfa6DB1ca238AEA02E651010` and USDG is `0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168`, both in `server/config.ts`.

Company marks are resolved on the server (`server/modules/logos.ts`): a curated override list, then a ticker logo service, then the company's own site icon, each keyed to ink on a transparent background and cached on disk. Robinhood's token metadata serves its own feather for every token, so none of the marks come from there.

## Methodology

A few derivations are worth spelling out.

The four stages. A transfer is **Received** once it is in a sequenced block, **Posted** once that block's batch is on Ethereum (the Stock Token API's finality call tells us the batch and its L1 confirmations), **Cleared** once the block is at or below the chain's `safe` tag, and **Final** at or below `finalized`. Value in flight is the USD value of every transfer past the sequencer but not yet final, priced from each token's Chainlink answer. Robinhood Chain produces about ten blocks a second, so the finalized tag usually trails the head by ten to twenty minutes of chain.

Shares and multipliers. Stock tokens implement ERC-8056: shares = raw balance × `uiMultiplier()`. The multiplier lives in ERC-7201 namespaced storage (`robinhood.storage.ERC20Rebase`, base slot `0x3955…9d00`) as `_multiplier`, `_newMultiplier` and `_effectiveAt`, and `uiMultiplier()` returns the new value once `block.timestamp` reaches `_effectiveAt`. Robinhood schedules the change ahead of time, so the countdown on the Events page comes from the contract, not a calendar.

Dividends a wallet received. Several blocks share one timestamp, so the gain is computed at the first block whose timestamp is at or past `_effectiveAt`: raw balance at that block × (new multiplier − old multiplier). A transfer in the same block cannot shift it.

The drill. Morpho values a position as collateral × `oracle.price()`. Collateral is stored in raw units and Chainlink quotes one share, so a split multiplies the multiplier and divides the price while the real exposure stays put. The drill overrides the three multiplier slots and the aggregator's latest transmission word (the answer in the low 192 bits, the two timestamps above it, found with `debug_traceCall`) inside one `eth_simulateV1` block, then re-runs each market's own oracle and recomputes every borrower's LTV against the market's LLTV. Oracles come out three ways and the finding names each: they **adjust** (they read `uiMultiplier()`), they **halt** (they revert with `ImplausibleUiMultiplier`, which freezes the market and its borrowers), or they **misprice** (they move by the full ratio). A `debug_traceCall` with the same overrides lists the contracts the oracle actually read, so the finding can be checked.

Editions. The dateline carries the block and time the page was read at. Finality tags are sampled once a minute, so a past edition within the retention window can report the lag that was true at its block. Choosing a past block or an Eastern time re-reads the Desk and the Wallet at that block: balances and prices come from the chain at that height, the in-flight window is rebuilt from the collector's record, and the headline switches to the past tense. Before the tag samples began, or beyond the retention window, the finality lag is not known, so the paper says "not recorded for past editions" rather than inventing one. Settlement, corporate actions and the drill have no block parameter in the API, so those pages stay live and say so.

## The pages

### Desk

![Desk](docs/screenshots/desk.png)

The front page. A headline with the value in flight and the finality lag, a deck with the numbers behind it, the ninety-minute transfer flow with a crosshair, key figures (value in flight, finality lag, the US session and Robinhood's mint window, the next corporate action), last hour by token, the newest transfers in flight, corporate action briefs, and the price feed board for every token with a feed.

### Flight

![Flight](docs/screenshots/flight.png)

The settlement log. A ledger of every transfer past the sequencer with shares, USD, counterparties, block, age and stage, sortable by column. Click a line to open its ticket inline: the four stages with the ones reached filled in, the batch and L1 confirmations, estimates for the rest, and the stock token transfers in that transaction. Paste any hash into the lookup box. The hash goes into the URL.

### Events

![Events](docs/screenshots/events.png)

Corporate action notices. The next scheduled action with a countdown from the contract, then every action on record with its block, old and new multiplier, ratio and share impact, filterable by token. Actions carry their source: matched to Robinhood's record, or inferred from the multiplier change.

### Drill

![Drill](docs/screenshots/drill.png)

The stress test. Pick a token from the ones used as Morpho collateral, pick a scenario (forward split, reverse split, reinvested dividend, price shock, stale feed), set the ratio, and run it against live mainnet state. The finding is a headline, Holds or At risk, with a deck that says how many borrowers go under and how much debt is newly liquidatable, then every market with what its oracle did and every borrower with LTV before and after. Nothing is signed or sent.

### Wallet

![Wallet](docs/screenshots/wallet.png)

A statement of account for any address. Positions in shares, raw units, multiplier, price and value at the block, every dividend and split received with the shares it added, the transfer history with each transfer's stage, and a printable statement where every number carries the block it was read at, so anyone with an archive node can recompute it.

### Listings

Every token on the chain in one sortable closing-prices table: mark, symbol, name, last price, feed age and status, multiplier, pending action, last-hour transfers and volume, and the Morpho debt borrowed against it. A filter box matches symbol or name. Click a row for the tear sheet.

### Tear sheets

Every ticker in the paper is a link to its tear sheet at `/token/SYMBOL`: the company header with contract and feed addresses, a headline written from the token's state, key figures, its own flow chart, its transfers in flight with inline tickets, its corporate actions, the Morpho markets using it as collateral with a link into the drill, and the contract block. Tokens without a feed are counted in shares and say so.

### Past editions

![Edition](docs/screenshots/edition.png)

"Read a past edition" in the dateline opens the paper at a block number or an Eastern date and time. The dateline turns red, the headlines go past tense, and "Back to live" returns to the head.

## What we refused to do

No invented history. Where the finality lag at a past block was not sampled, a past edition does not show one. No guessed logos: a mark the resolver cannot verify becomes a lettered box rather than someone else's company. No third-party indexer: the Morpho index is built from the endpoint, so the drill answers from the same chain state the rest of the page reads. And no decoration doing the work of hierarchy: when a number matters it is set larger, not coloured.

## Layout of the repo

```
server/
  index.ts          HTTP + SSE server, every route
  config.ts         endpoint, contracts, storage slots
  rpc/client.ts     JSON-RPC with retries, heads, tags, block-at-time
  stock/            token registry, Stock Token API calls, logo overrides
  modules/
    flight.ts       transfer collector, stages, series, in-flight window
    morpho.ts       Morpho Blue market and borrower index
    drill.ts        eth_simulateV1 scenarios and oracle classification
    events.ts       dividends and splits received by a wallet
    explorer.ts     Explorer API transfer history
    logos.ts        company mark resolver
    retention.ts    hourly prune, tag samples, lag at a past block
    listings.ts     tear sheet and listings reads
  store/db.ts       SQLite tables
web/src/
  App.tsx           masthead, dateline, section nav
  pages/            Desk, Flight, Events, Drill, Wallet, Listings, Token
  components/       Edition control, token marks, ledger and ticket, flow chart, shared figures
  lib/              API types, formatting, live contexts
scripts/            Streams filter and stream creation
docs/screenshots/
```

## Credits

Built by [Quicknode](https://www.quicknode.com) on Robinhood Chain. Not affiliated with or endorsed by Robinhood, Morpho or Chainlink. Contract addresses from the Robinhood Chain and Morpho documentation. Company marks belong to their owners. Newsreader and Source Sans 3 are used under the SIL Open Font License 1.1; the license texts ship next to the font files in `web/public/fonts/`. Code is MIT.
