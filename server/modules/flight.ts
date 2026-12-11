/**
 * Flight: every stock token Transfer, tracked from the sequencer to Ethereum finality.
 * Logs are pulled per block range (eth_getLogs, 10k block cap), decoded into shares and USD,
 * stored in SQLite, and classified against the safe/finalized tags on every head.
 */
import { parseAbiItem, type Address, type Hex, decodeEventLog } from 'viem'
import { rpc, client, hexBlock, onHead, latestHead, finalityTags, blockTimestamp } from '../rpc/client.js'
import { allTokens, tokenByAddress, hasStockTokenApi } from '../stock/registry.js'
import { getOracleHealth, getTransactionFinality, type FeedHealth } from '../stock/api.js'
import { db, meta, withTransaction } from '../store/db.js'
import { config } from '../config.js'

const transferEvent = parseAbiItem('event Transfer(address indexed from, address indexed to, uint256 value)')
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'

export type Transfer = { txHash: Hex; logIndex: number; block: number; ts: number; token: Address; symbol: string; from: Address; to: Address; raw: string; shares: number; usd: number | null }
export type FlightRow = Transfer & { stage: 'SOFT' | 'POSTED' | 'SAFE' | 'FINALIZED'; ageSeconds: number }
/** One log as validated by the webhook (eth_getLogs shape, hex or numeric block fields). */
export type StreamLog = { address: string; topics: string[]; data: string; blockNumber: string | number; logIndex: string | number; transactionHash: string; blockTimestamp: string | number }

const ins = db.prepare('insert or ignore into transfers(txHash, logIndex, block, ts, token, symbol, fromAddr, toAddr, raw, shares, usd) values (?,?,?,?,?,?,?,?,?,?,?)')
let prices = new Map<string, { usd: number; multiplier: bigint }>()   // by token address (lowercase)
let scanning = false
let lastScanned = Number(meta.get('flight.lastScanned') ?? 0)
/** Highest block the log collector has scanned (0 before the first scan). */
export const lastScannedBlock = () => lastScanned
const BACKFILL_BLOCKS = 60 * 60 * 10 * 2   // ~2 hours at 10 blocks/s on first start

const fillUsd = db.prepare('update transfers set usd = shares * ? where token = ? and usd is null')
async function refreshPrices() {
  try {
    const oh = await getOracleHealth('latest')
    const next = new Map<string, { usd: number; multiplier: bigint }>()
    for (const f of oh.feeds as FeedHealth[]) {
      const t = f.token ? tokenByAddress(f.token) : undefined; if (!t || f.answer == null) continue
      next.set(t.address.toLowerCase(), { usd: f.answer, multiplier: t.multiplier })
    }
    prices = next
    // value any rows that were collected before a price was known
    withTransaction(() => { for (const [addr, p] of next) fillUsd.run(p.usd, tokenByAddress(addr)!.address) })
  } catch (e) { console.error('refreshPrices', (e as Error).message) }
}
export const priceOf = (token: string) => prices.get(token.toLowerCase())
export const priceCount = () => prices.size

async function scan(from: number, to: number) {
  const addrs = allTokens().map((t) => t.address)
  const logs = await rpc<any[]>('eth_getLogs', [{ address: addrs, topics: [TRANSFER_TOPIC], fromBlock: hexBlock(from), toBlock: hexBlock(to) }])
  const tsByBlock = new Map<number, number>()
  const rows: Transfer[] = []
  for (const l of logs) {
    const t = tokenByAddress(l.address); if (!t) continue
    const { args } = decodeEventLog({ abi: [transferEvent], data: l.data, topics: l.topics })
    const block = Number(l.blockNumber)
    let ts = tsByBlock.get(block)
    if (ts === undefined) { ts = l.blockTimestamp ? Number(l.blockTimestamp) : await blockTimestamp(block); tsByBlock.set(block, ts) }
    const raw = args.value as bigint
    const shares = Number((raw * t.multiplier) / 10n ** 18n) / 1e18
    const p = prices.get(t.address.toLowerCase())
    rows.push({ txHash: l.transactionHash, logIndex: Number(l.logIndex), block, ts, token: t.address, symbol: t.symbol, from: args.from as Address, to: args.to as Address, raw: raw.toString(), shares, usd: p ? shares * p.usd : null })
  }
  withTransaction(() => { for (const r of rows) ins.run(r.txHash, r.logIndex, r.block, r.ts, r.token, r.symbol, r.from, r.to, r.raw, r.shares, r.usd) })
  return rows.length
}

/** Logs delivered by a Quicknode Stream (eth_getLogs shape). Transfers of non-stock tokens are dropped here. */
export async function ingestFromStream(logs: StreamLog[]) {
  const rows: Transfer[] = []
  for (const l of logs) {
    if (l.topics?.[0] !== TRANSFER_TOPIC) continue
    const t = tokenByAddress(l.address); if (!t) continue
    const { args } = decodeEventLog({ abi: [transferEvent], data: l.data as Hex, topics: l.topics as [Hex, ...Hex[]] })
    const block = Number(l.blockNumber); const ts = Number(l.blockTimestamp)   // the Streams filter carries the block timestamp, so a delivery never costs a header read
    const raw = args.value as bigint; const shares = Number((raw * t.multiplier) / 10n ** 18n) / 1e18; const p = prices.get(t.address.toLowerCase())
    rows.push({ txHash: l.transactionHash as Hex, logIndex: Number(l.logIndex), block, ts, token: t.address, symbol: t.symbol, from: args.from as Address, to: args.to as Address, raw: raw.toString(), shares, usd: p ? shares * p.usd : null })
  }
  let stored = 0
  withTransaction(() => { for (const r of rows) stored += Number(ins.run(r.txHash, r.logIndex, r.block, r.ts, r.token, r.symbol, r.from, r.to, r.raw, r.shares, r.usd).changes) })
  // In Streams-only mode the delivery is the collector, so the highest delivered block is the scanned boundary that
  // /api/health reports as collector lag. Left to the poller otherwise, so it never skips a range the Stream covered.
  if (config.streamsOnly) {
    let top = 0; for (const l of logs) { const b = Number(l.blockNumber); if (b > top) top = b }
    if (top > lastScanned) { lastScanned = top; meta.set('flight.lastScanned', String(lastScanned)) }
  }
  return stored
}

export function startFlight() {
  refreshPrices(); setInterval(refreshPrices, 60_000)
  setInterval(() => learnPostedBoundary().catch(() => {}), 5_000)
  let lastRun = 0
  if (config.streamsOnly) { console.log('flight: transfers arrive via Streams webhook, log polling off'); return }
  onHead(async (h) => {
    if (scanning || Date.now() - lastRun < 2500) return
    scanning = true; lastRun = Date.now()
    try {
      if (!lastScanned) lastScanned = h.number - BACKFILL_BLOCKS
      while (lastScanned < h.number) {
        const to = Math.min(h.number, lastScanned + 9_999)
        const from = lastScanned + 1
        const n = await scan(from, to)
        lastScanned = to; meta.set('flight.lastScanned', String(lastScanned))
        if (n && to - from > 500) console.log(`flight: ${n} transfers in ${from}..${to}`)
      }
    } catch (e) { console.error('flight scan', (e as Error).message) }
    finally { scanning = false }
  })
}

/** Highest block known to be inside a posted batch, learned from qn_getTransactionFinality on recent transfers. */
let postedUpTo = 0
export const postedBoundary = () => postedUpTo
async function learnPostedBoundary() {
  if (!hasStockTokenApi()) return
  const t = finalityTags(); if (!t) return
  const now = Math.floor(Date.now() / 1000)
  // two probes: the newest transfer, and the newest one older than 45 s (batches post roughly every 40 s)
  const newest = db.prepare('select txHash, block from transfers where block > ? order by block desc limit 1').get(Math.max(postedUpTo, t.safe)) as any
  const older = db.prepare('select txHash, block from transfers where block > ? and ts < ? order by block desc limit 1').get(Math.max(postedUpTo, t.safe), now - 45) as any
  for (const r of [older, newest].filter(Boolean)) {
    try {
      const f = await getTransactionFinality(r.txHash)
      if (f.stage !== 'SOFT' && f.stage !== 'REORGED') postedUpTo = Math.max(postedUpTo, r.block)
    } catch { /* probe only */ }
  }
}

export function stageFor(block: number): FlightRow['stage'] {
  const t = finalityTags(); if (!t) return 'SOFT'
  if (block <= t.finalized) return 'FINALIZED'
  if (block <= t.safe) return 'SAFE'
  if (postedUpTo && block > postedUpTo) return 'SOFT'
  return 'POSTED'
}

/** Transfers not yet finalized, newest first. */
export type StageCount = { stage: FlightRow['stage']; count: number; usd: number }
export function inFlight(limit = 200, upTo?: number, token?: string): { rows: FlightRow[]; valueUsd: number; sharesTotal: number; count: number; lagBlocks: number; byStage: StageCount[]; available: boolean; window: { from: number; to: number } } {
  const t = finalityTags(); const head = latestHead()
  const lag = head && t ? head.number - t.finalized : 0
  // live: everything past the finalized tag. historic: the same-sized window ending at `upTo` (the lag at that time is not recorded).
  const to = upTo ?? head?.number ?? 0
  const since = upTo != null ? upTo - lag : (t ? t.finalized : (head ? head.number - 20_000 : 0))
  const earliest = (db.prepare('select min(block) as b from transfers').get() as any)?.b as number | null
  const available = upTo == null || (earliest != null && since >= earliest)
  const all = !available ? [] : token
    ? (db.prepare('select * from transfers where block > ? and block <= ? and lower(token) = ? order by block desc, logIndex desc').all(since, to, token.toLowerCase()) as any[])
    : (db.prepare('select * from transfers where block > ? and block <= ? order by block desc, logIndex desc').all(since, to) as any[])
  const now = Math.floor(Date.now() / 1000)
  const rows = all.slice(0, limit).map((r) => toRow(r, now))
  const byStage: StageCount[] = (['SOFT', 'POSTED', 'SAFE', 'FINALIZED'] as const).map((stage) => ({ stage, count: 0, usd: 0 }))
  for (const r of all) { const st = byStage.find((b) => b.stage === stageFor(r.block))!; st.count++; st.usd += r.usd ?? 0 }
  return { rows, valueUsd: all.reduce((s, r) => s + (r.usd ?? 0), 0), sharesTotal: all.reduce((s, r) => s + (r.shares ?? 0), 0), count: all.length, lagBlocks: lag, byStage, available, window: { from: since, to } }
}
export function recent(limit = 100): FlightRow[] {
  const now = Math.floor(Date.now() / 1000)
  return (db.prepare('select * from transfers order by block desc, logIndex desc limit ?').all(limit) as any[]).map((r) => toRow(r, now))
}
export function transfersForWallet(wallet: string, limit = 500): FlightRow[] {
  const now = Math.floor(Date.now() / 1000)
  return (db.prepare('select * from transfers where lower(fromAddr) = ? or lower(toAddr) = ? order by block desc limit ?').all(wallet.toLowerCase(), wallet.toLowerCase(), limit) as any[]).map((r) => toRow(r, now))
}
export function transfersForTx(txHash: string): FlightRow[] {
  const now = Math.floor(Date.now() / 1000)
  return (db.prepare('select * from transfers where txHash = ? order by logIndex').all(txHash) as any[]).map((r) => toRow(r, now))
}
function toRow(r: any, now: number): FlightRow {
  return { txHash: r.txHash, logIndex: r.logIndex, block: r.block, ts: r.ts, token: r.token, symbol: r.symbol, from: r.fromAddr, to: r.toAddr, raw: r.raw, shares: r.shares, usd: r.usd, stage: stageFor(r.block), ageSeconds: now - r.ts }
}
/** Volume per symbol over the last N seconds. */
export function volume(seconds = 3600, endTs?: number, token?: string): { symbol: string; count: number; shares: number; usd: number }[] {
  const end = endTs ?? Math.floor(Date.now() / 1000); const since = end - seconds
  if (token) return db.prepare('select symbol, count(*) as count, sum(shares) as shares, sum(coalesce(usd,0)) as usd from transfers where ts > ? and ts <= ? and lower(token) = ? group by symbol').all(since, end, token.toLowerCase()) as any[]
  return db.prepare('select symbol, count(*) as count, sum(shares) as shares, sum(coalesce(usd,0)) as usd from transfers where ts > ? and ts <= ? group by symbol order by usd desc').all(since, end) as any[]
}
/** Earliest transfer timestamp the collector holds; historic reads before it are not available. */
export function earliestTs(): number | null { return (db.prepare('select min(ts) as t from transfers').get() as any)?.t ?? null }

/** Per-minute transfer count and USD for the last N minutes (for charts). */
export function series(minutes = 60, endTs?: number, token?: string): { t: number; count: number; usd: number; shares: number }[] {
  const now = endTs ?? Math.floor(Date.now() / 1000); const start = now - minutes * 60
  type Row = { m: number; count: number; usd: number; shares: number }
  const rows = token
    ? (db.prepare('select (ts / 60) * 60 as m, count(*) as count, sum(coalesce(usd, 0)) as usd, sum(coalesce(shares, 0)) as shares from transfers where ts > ? and ts <= ? and lower(token) = ? group by m order by m').all(start, now, token.toLowerCase()) as Row[])
    : (db.prepare('select (ts / 60) * 60 as m, count(*) as count, sum(coalesce(usd, 0)) as usd, sum(coalesce(shares, 0)) as shares from transfers where ts > ? and ts <= ? group by m order by m').all(start, now) as Row[])
  const by = new Map(rows.map((r) => [r.m, r]))
  const out: { t: number; count: number; usd: number; shares: number }[] = []
  for (let m = Math.floor(start / 60) * 60 + 60; m <= Math.floor(now / 60) * 60; m += 60) { const r = by.get(m); out.push({ t: m, count: r?.count ?? 0, usd: r?.usd ?? 0, shares: r?.shares ?? 0 }) }
  return out
}
