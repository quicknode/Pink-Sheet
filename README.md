# Nottingham

A back office for self-custody stock tokens on Robinhood Chain. It does the four things a brokerage's back office does, for wallets instead of accounts: settlement monitoring, corporate action processing, risk stress tests, and statements. Every screen is the chain's state at a chosen block.

Built on a Quicknode Robinhood Chain mainnet endpoint with the Stock Token API add-on. Falls back to raw RPC reads when the add-on is off, with reduced coverage.

## Modules

- **Desk**: value in flight (stock token USD past the sequencer but not Ethereum-final), the finality lag, the US market session and Robinhood's mint window, every token's Chainlink feed status, the next scheduled corporate action, and last-hour volume by token.
- **Flight**: a departures board of every stock token transfer, in shares and dollars, rolling SOFT, POSTED, SAFE, FINALIZED against the chain's safe and finalized tags. Paste a hash to follow one.
- **Events**: corporate actions, scheduled and past. Robinhood schedules the multiplier change onchain ahead of time (`_newMultiplier`, `_effectiveAt`), so the countdown comes from the contract itself.
- **Drill**: stress-tests every Morpho Blue market that uses a stock token as collateral against a split, a reverse split, a reinvested dividend, a price shock, or a stale feed, on live mainnet state, through `eth_simulateV1` state overrides. It re-runs each market's own oracle inside the simulated block and recomputes every borrower's LTV against the market's LLTV. Oracles are classified as *adjusts* (multiplier-aware), *halts* (reverts, which freezes the market), or *misprices* (moves by the full ratio). Nothing is signed or sent.
- **Wallet**: positions in shares and USD at any block, every dividend and split the wallet received with the shares it gained, and a printable statement where every number carries the block it was read at.

The block scrubber in the header puts every module at the same historical block.

## How the Drill works

Stock tokens implement ERC-8056. Shares = raw balance × `uiMultiplier()`. The multiplier lives in ERC-7201 namespaced storage (`robinhood.storage.ERC20Rebase`, base slot `0x3955…9d00`): `_multiplier`, `_newMultiplier`, `_effectiveAt`. Chainlink quotes one share. A split multiplies the multiplier and divides the price, so any valuation of *raw balance × per-share price* moves by the ratio while real exposure does not.

The drill overrides those slots and the Chainlink aggregator's latest transmission word (answer in the low 192 bits, timestamps above) in one `eth_simulateV1` block, then calls `oracle.price()`, `market()` and `position()` on Morpho Blue for each borrower. A `debug_traceCall` with the same overrides shows which contracts the oracle read.

## Run it

```
cp .env.example .env     # add your Quicknode Robinhood Chain mainnet endpoint (HTTP and WSS)
npm install && npm --prefix web install
npm run dev              # server on :8790, web on :5190
```

Without `ROBINHOOD_RPC` the server uses Quicknode's docs demo endpoint, which has no add-ons and is rate limited. Enable the **Stock Token API** add-on on your endpoint for full corporate action history, Robinhood-matched action types, finality estimates, and USD valuations for every token. Enable the **Explorer API** add-on for full transfer history in Wallet.

## Data sources

| Need | Source |
|---|---|
| Token list, names, trading capabilities | Robinhood asset API |
| Chainlink feed addresses | Chainlink reference directory for Robinhood Chain, overlaid by `qn_getStockTokens` |
| Balances, oracle health, corporate actions, finality | Stock Token API (`qn_*`), with raw-RPC fallbacks |
| Transfers | `eth_getLogs` over all stock token contracts, every head |
| Morpho markets and borrowers | Morpho REST API (`/v0/blue/markets`) and the Morpho Blue GraphQL index |
| Simulation and tracing | `eth_simulateV1`, `debug_traceCall` (prestateTracer, callTracer) |

Chain ID 4663. Morpho Blue `0x9D53d5E3bd5E8d4Cbfa6DB1ca238AEA02E651010`. USDG `0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168`.
