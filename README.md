# Pink Sheet

A back office for self-custody stock tokens on Robinhood Chain Mainnet, laid out as the markets pages of a salmon financial daily. Every page is a serif headline written from live chain state, with the tables under it. It does the four things a brokerage's back office does, for wallets instead of accounts: settlement monitoring, corporate action processing, risk stress tests, and statements. Every screen is the chain's state at a chosen block.

Built on a Quicknode Robinhood Chain Mainnet endpoint with the Stock Token API add-on. Falls back to raw RPC reads when the add-on is off, with reduced coverage.

## Modules

- **Desk** (the front page): value in flight (stock token USD past the sequencer but not Ethereum-final), the finality lag, the US market session and Robinhood's mint window, every token's Chainlink feed status, the next scheduled corporate action, and last-hour volume by token.
- **Flight** (Settlement): every stock token transfer, in shares and dollars, rolling Received, Posted, Cleared, Final against the chain's safe and finalized tags. Click a line to open its ticket, or paste a hash.
- **Events** (Corporate actions): corporate actions, scheduled and past. Robinhood schedules the multiplier change onchain ahead of time (`_newMultiplier`, `_effectiveAt`), so the countdown comes from the contract itself.
- **Drill** (Stress test): stress-tests every Morpho Blue market that uses a stock token as collateral against a split, a reverse split, a reinvested dividend, a price shock, or a stale feed, on live mainnet state, through `eth_simulateV1` state overrides. It re-runs each market's own oracle inside the simulated block and recomputes every borrower's LTV against the market's LLTV. Oracles are classified as *adjusts* (multiplier-aware), *halts* (reverts, which freezes the market), or *misprices* (moves by the full ratio). Nothing is signed or sent.
- **Wallet** (Statement of account): positions in shares and USD at any block, every dividend and split the wallet received with the shares it gained, and a printable statement where every number carries the block it was read at.

The dateline at the top is the edition control: click the block or the date to open a past edition by block number or by date and time. Desk and Wallet re-read at that block; Flight, Events and Drill are live only and say so.

## How the Drill works

Stock tokens implement ERC-8056. Shares = raw balance × `uiMultiplier()`. The multiplier lives in ERC-7201 namespaced storage (`robinhood.storage.ERC20Rebase`, base slot `0x3955…9d00`): `_multiplier`, `_newMultiplier`, `_effectiveAt`. Chainlink quotes one share. A split multiplies the multiplier and divides the price, so any valuation of *raw balance × per-share price* moves by the ratio while real exposure does not.

The drill overrides those slots and the Chainlink aggregator's latest transmission word (answer in the low 192 bits, timestamps above) in one `eth_simulateV1` block, then calls `oracle.price()`, `market()` and `position()` on Morpho Blue for each borrower. A `debug_traceCall` with the same overrides shows which contracts the oracle read.

## Run it

```
cp .env.example .env     # add your Quicknode Robinhood Chain Mainnet endpoint (HTTP and WSS)
npm install && npm --prefix web install
npm run dev              # server on :8790, web on :5190
```

With the Quicknode CLI installed (`qn`), fill `.env` from an existing endpoint without copying tokens by hand:

```
qn endpoint list -o json                 # find a robinhood-mainnet endpoint id
qn endpoint urls <id> -o json            # http_url and wss_url go into .env
```

Without `ROBINHOOD_RPC` the server uses Quicknode's docs demo endpoint, which has no add-ons and is rate limited. Enable the **Stock Token API** add-on on your endpoint for full corporate action history, Robinhood-matched action types, finality estimates, and USD valuations for every token. Enable the **Explorer API** add-on for full transfer history in Wallet.

## Data sources (Quicknode first)

| Need | Source |
|---|---|
| Token list, names, multipliers, trading capabilities, feed addresses | Stock Token API `qn_getStockTokens` (fallback: Robinhood asset list plus contract reads; Chainlink's directory adds the 24/7 feeds) |
| Balances, oracle health, corporate actions, finality | Stock Token API `qn_getStockTokenBalances`, `qn_getOracleHealth`, `qn_getCorporateActions`, `qn_getTransactionFinality` (fallbacks: multicall, feed reads, ERC-7201 storage, safe and finalized tags) |
| Wallet transfer history | Explorer API `qn_getAssetTransfers` (fallback: the local collector) |
| Live transfers and Morpho events | Quicknode Streams (logs dataset, `scripts/streams-filter.js`, delivered to `/webhooks/streams`) or `eth_getLogs` polling on every head |
| Morpho markets and borrowers | A log index of Morpho Blue `CreateMarket` and `Borrow` events built over the endpoint, positions read live with `position()` |
| Simulation and tracing | `eth_simulateV1` with state overrides, `debug_traceCall` (prestateTracer, callTracer) |
| Heads | `eth_subscribe` newHeads over WSS |

No third-party indexer is in the path. Morpho Blue `0x9D53d5E3bd5E8d4Cbfa6DB1ca238AEA02E651010`. USDG `0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168`.

### Streams

```
QN_API_KEY=... STREAMS_WEBHOOK_URL=https://your-host/webhooks/streams STREAMS_SECRET=... node scripts/create-stream.mjs
```

creates a Stream on `robinhood-mainnet` (dataset `logs`) with the bundled filter; `qn stream create --network robinhood-mainnet --dataset logs --filter-file scripts/streams-filter.js --filter-language javascript --webhook <url> --end -1` does the same from the CLI, and `qn stream test-filter` checks the filter against any block first. The server needs a public URL for the webhook, so this is for a hosted deploy, delivering stock token transfers and Morpho Blue events to the server. Set `STREAMS_ONLY=1` to stop the `eth_getLogs` collector once the Stream is live. The Morpho index backfills from block 286 on first start (about 13k ranges of 10k blocks, batched), then follows the head.
