/**
 * Stock Token API wrappers (qn_* methods on a Quicknode Robinhood Chain mainnet endpoint),
 * each with a best-effort fallback computed from raw RPC when the add-on is not enabled.
 */
import { parseAbi, type Address, type Hex } from 'viem'
import { rpc, rpcBatch, client, hexBlock, finalityTags, latestHead, getBlock, type BlockTag } from '../rpc/client.js'
import { allTokens, tokenByAddress, hasStockTokenApi, stockAbi, formatDecimal18 } from './registry.js'
import { config } from '../config.js'


/** viem multicall with one retry pass over the calls that failed (rate limits on shared endpoints fail whole batches). */
async function multicallRetry(contracts: any[], blockNumber?: bigint) {
  const res = await client.multicall({ contracts, allowFailure: true, blockNumber, batchSize: 2048 })
  const failed = res.map((r, i) => (r.status === 'failure' ? i : -1)).filter((i) => i >= 0)
  if (failed.length && failed.length < contracts.length) {
    await new Promise((r) => setTimeout(r, 600))
    const again = await client.multicall({ contracts: failed.map((i) => contracts[i]), allowFailure: true, blockNumber, batchSize: 2048 })
    again.forEach((r, k) => { if (r.status === 'success') res[failed[k]] = r })
  } else if (failed.length === contracts.length) {
    await new Promise((r) => setTimeout(r, 1000))
    return client.multicall({ contracts, allowFailure: true, blockNumber, batchSize: 2048 })
  }
  return res
}

const feedAbi = parseAbi(['function latestRoundData() view returns (uint80,int256,uint256,uint256,uint80)', 'function decimals() view returns (uint8)'])

export type Holding = {
  token: Address; symbol: string; balanceRaw: string; uiMultiplier: string; uiMultiplierDecimal: string
  balanceUi: string; balanceUiDecimal: string; priceUsd: number | null; priceUpdatedAt: number | null; priceStale: boolean | null; valueUsd: number | null
}
export type Balances = { blockNumber: number; blockHash: Hex | null; holdings: Holding[]; totalValueUsd: number | null; totalValueUsdComplete: boolean; warnings: string[]; source: 'api' | 'rpc' }

export async function getStockTokenBalances(wallet: Address, blockTag: BlockTag = 'latest', opts: { includeZero?: boolean } = {}): Promise<Balances> {
  if (hasStockTokenApi()) {
    const r = await rpc<any>('qn_getStockTokenBalances', [wallet, { blockTag, includeZero: opts.includeZero ?? false, includeUsd: true }])
    const num = (v: any) => (v == null || v === '' ? null : Number(v))
    const holdings: Holding[] = (r.holdings ?? []).map((h: any) => ({ ...h, priceUsd: num(h.priceUsd), priceUpdatedAt: num(h.priceUpdatedAt), valueUsd: num(h.valueUsd) }))
    const priced = holdings.filter((h) => h.valueUsd != null)
    return { blockNumber: Number(r.blockNumber), blockHash: r.blockHash ?? null, holdings, totalValueUsd: num(r.totalValueUsd) ?? priced.reduce((s, h) => s + (h.valueUsd ?? 0), 0), totalValueUsdComplete: r.totalValueUsdComplete ?? priced.length === holdings.length, warnings: r.warnings ?? [], source: 'api' }
  }
  // fallback: multicall balanceOf + balanceOfUI + feed for every token at the block
  const toks = allTokens().filter((t) => t.status === 'ACTIVE')
  const blockNumber = blockTag === 'latest' ? undefined : BigInt(blockTag === 'safe' || blockTag === 'finalized' ? (finalityTags()?.[blockTag] ?? 0) : blockTag)
  const calls = toks.flatMap((t) => [
    { address: t.address, abi: stockAbi, functionName: 'balanceOf' as const, args: [wallet] },
    { address: t.address, abi: stockAbi, functionName: 'balanceOfUI' as const, args: [wallet] },
    { address: t.address, abi: stockAbi, functionName: 'uiMultiplier' as const },
  ])
  const res = await multicallRetry(calls, blockNumber)
  const holdings: Holding[] = []
  const feedCalls: { i: number; address: Address }[] = []
  toks.forEach((t, i) => {
    const raw = res[i * 3].status === 'success' ? (res[i * 3].result as bigint) : 0n
    if (raw === 0n && !opts.includeZero) return
    const ui = res[i * 3 + 1].status === 'success' ? (res[i * 3 + 1].result as bigint) : 0n
    const mult = res[i * 3 + 2].status === 'success' ? (res[i * 3 + 2].result as bigint) : t.multiplier
    holdings.push({ token: t.address, symbol: t.symbol, balanceRaw: raw.toString(), uiMultiplier: mult.toString(), uiMultiplierDecimal: formatDecimal18(mult), balanceUi: ui.toString(), balanceUiDecimal: formatDecimal18(ui), priceUsd: null, priceUpdatedAt: null, priceStale: null, valueUsd: null })
    if (t.feed) feedCalls.push({ i: holdings.length - 1, address: t.feed })
  })
  if (feedCalls.length) {
    const fr = await multicallRetry(feedCalls.map((f) => ({ address: f.address, abi: feedAbi, functionName: 'latestRoundData' as const })), blockNumber)
    fr.forEach((r, k) => {
      if (r.status !== 'success') return
      const [, answer, , updatedAt] = r.result as [bigint, bigint, bigint, bigint, bigint]
      const h = holdings[feedCalls[k].i]
      h.priceUsd = Number(answer) / 1e8; h.priceUpdatedAt = Number(updatedAt)
      h.valueUsd = (Number(h.balanceUi) / 1e18) * h.priceUsd
    })
  }
  const priced = holdings.filter((h) => h.valueUsd !== null)
  const blk = await getBlock(blockNumber ? hexBlock(blockNumber) : 'latest')
  return { blockNumber: Number(blk.number), blockHash: blk.hash, holdings, totalValueUsd: priced.reduce((s, h) => s + (h.valueUsd ?? 0), 0), totalValueUsdComplete: priced.length === holdings.length, warnings: ['STOCK_TOKEN_API_OFF'], source: 'rpc' }
}

export type FeedHealth = {
  feed: Address | null; symbol: string; token: Address; answer: number | null; updatedAt: number | null; ageSeconds: number | null
  heartbeatSeconds: number | null; thresholdSeconds: number | null; expectedUpdating: boolean; stale: boolean; oraclePaused: boolean
  status: 'OK' | 'STALE' | 'PAUSED' | 'MARKET_CLOSED' | 'SEQUENCER_DOWN' | 'INVALID_ANSWER' | 'NOT_CONFIGURED' | 'UNKNOWN'
}
export type Session = { name: 'OVERNIGHT' | 'PRE' | 'REGULAR' | 'POST' | 'CLOSED'; nextChangeAt: number; mintWindowOpen: boolean; nextMintWindowChangeAt: number; calendarCovered: boolean }
export type OracleHealth = {
  blockNumber: number; blockHash: Hex | null
  sequencer: { status: string; latestBlockAgeSeconds: number | null; operatorStatus: { status: string; source: string; observedAt: number } | null }
  session: Session; feeds: FeedHealth[]; warnings: string[]; source: 'api' | 'rpc'
}

export async function getOracleHealth(blockTag: BlockTag = 'latest', feeds?: Address[]): Promise<OracleHealth> {
  if (hasStockTokenApi()) {
    const r = await rpc<any>('qn_getOracleHealth', [feeds ? { blockTag, feeds } : { blockTag }])
    const num = (v: any) => (v == null || v === '' ? null : Number(v))
    // the API returns the raw aggregator answer with its decimals; normalise to USD
    const fl: FeedHealth[] = (r.feeds ?? []).map((f: any) => ({ ...f, answer: f.answer == null ? null : Number(f.answer) / 10 ** Number(f.decimals ?? 8), updatedAt: num(f.updatedAt), ageSeconds: num(f.ageSeconds), heartbeatSeconds: num(f.heartbeatSeconds), thresholdSeconds: num(f.thresholdSeconds) }))
    return { ...r, feeds: fl, blockNumber: Number(r.blockNumber), source: 'api' }
  }
  const blk = await getBlock(blockTag)
  const ts = Number(blk.timestamp)
  const session = computeSession(ts)
  const toks = allTokens().filter((t) => t.status === 'ACTIVE')
  const withFeed = toks.filter((t) => t.feed)
  const fr = await multicallRetry(withFeed.map((t) => ({ address: t.feed!, abi: feedAbi, functionName: 'latestRoundData' as const })), blockTag === 'latest' ? undefined : BigInt(blk.number))
  const out: FeedHealth[] = toks.map((t) => {
    const base: FeedHealth = { feed: t.feed ?? null, symbol: t.symbol, token: t.address, answer: null, updatedAt: null, ageSeconds: null, heartbeatSeconds: t.feedHeartbeat ?? null, thresholdSeconds: t.feedHeartbeat ? t.feedHeartbeat + 900 : null, expectedUpdating: session.name !== 'CLOSED', stale: false, oraclePaused: false, status: 'NOT_CONFIGURED' }
    if (!t.feed) return base
    const k = withFeed.indexOf(t); const r = fr[k]
    if (r.status !== 'success') return { ...base, status: 'UNKNOWN' }
    const [, answer, , updatedAt] = r.result as [bigint, bigint, bigint, bigint, bigint]
    base.answer = Number(answer) / 1e8; base.updatedAt = Number(updatedAt); base.ageSeconds = ts - Number(updatedAt)
    if (answer <= 0n) base.status = 'INVALID_ANSWER'
    else if (session.name === 'CLOSED') base.status = 'MARKET_CLOSED'
    else if (base.thresholdSeconds && base.ageSeconds > base.thresholdSeconds) { base.status = 'STALE'; base.stale = true }
    else base.status = 'OK'
    return base
  })
  const head = latestHead()
  return {
    blockNumber: Number(blk.number), blockHash: blk.hash,
    sequencer: { status: 'UNKNOWN', latestBlockAgeSeconds: blockTag === 'latest' && head ? Math.max(0, Math.floor(Date.now() / 1000) - head.timestamp) : null, operatorStatus: null },
    session, feeds: feeds ? out.filter((f) => f.feed && feeds.map((x) => x.toLowerCase()).includes(f.feed.toLowerCase())) : out,
    warnings: ['STOCK_TOKEN_API_OFF', 'SEQUENCER_STATUS_UNKNOWN'], source: 'rpc',
  }
}

/** US equity session at a unix time (ET; DST-aware). Holidays: fixed list for 2026-2027. */
const HOLIDAYS = new Set(['2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03', '2026-09-07', '2026-11-26', '2026-12-25', '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24'])
export function computeSession(ts: number): Session {
  const d = new Date(ts * 1000)
  const et = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour12: false, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(d)
  const g = (t: string) => et.find((p) => p.type === t)!.value
  const wd = g('weekday'); const ymd = `${g('year')}-${g('month')}-${g('day')}`
  const mins = (Number(g('hour')) % 24) * 60 + Number(g('minute'))
  const weekend = wd === 'Sat' || wd === 'Sun'; const holiday = HOLIDAYS.has(ymd)
  // 24/5 clock: Sunday 20:00 ET through Friday 20:00 ET
  let name: Session['name'] = 'CLOSED'
  if (!holiday && !(wd === 'Sat') && !(wd === 'Sun' && mins < 20 * 60) && !(wd === 'Fri' && mins >= 20 * 60)) {
    if (mins >= 20 * 60 || mins < 4 * 60) name = 'OVERNIGHT'
    else if (mins < 9 * 60 + 30) name = 'PRE'
    else if (mins < 16 * 60) name = 'REGULAR'
    else name = 'POST'
  }
  const bounds = [4 * 60, 9 * 60 + 30, 16 * 60, 20 * 60]
  const nextBound = bounds.find((b) => b > mins) ?? 24 * 60 + 4 * 60
  const nextChangeAt = ts + (nextBound - mins) * 60 - (ts % 60)
  // mint window: Monday 02:00 to Saturday 02:00 Europe/Paris
  const paris = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Paris', hour12: false, weekday: 'short', hour: '2-digit', minute: '2-digit' }).formatToParts(d)
  const pw = paris.find((p) => p.type === 'weekday')!.value; const pm = (Number(paris.find((p) => p.type === 'hour')!.value) % 24) * 60 + Number(paris.find((p) => p.type === 'minute')!.value)
  const mintWindowOpen = !(pw === 'Sat' && pm >= 120) && pw !== 'Sun' && !(pw === 'Mon' && pm < 120)
  const dayIdx = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(pw)
  const minsToTarget = mintWindowOpen ? ((6 - dayIdx + 7) % 7) * 1440 + (120 - pm) : ((1 - dayIdx + 7) % 7) * 1440 + (120 - pm)
  return { name, nextChangeAt, mintWindowOpen, nextMintWindowChangeAt: ts + ((minsToTarget + 10080) % 10080) * 60, calendarCovered: d.getUTCFullYear() <= 2027 }
}

export type Finality = {
  txHash: Hex; stage: 'SOFT' | 'POSTED' | 'SAFE' | 'FINALIZED' | 'REORGED'; blockNumber: number; blockHash: Hex | null
  stages?: { soft: boolean; posted: boolean; safe: boolean; finalized: boolean }; batchNumber?: number | null; l1BatchTx?: Hex | null; estimatedSecondsToFinalized?: number | null
  l1BlockNumber?: number | null; l1Confirmations?: number; estimates?: { safeAt?: number | null; finalizedAt?: number | null } | null; warnings: string[]; source: 'api' | 'rpc'
}
export async function getTransactionFinality(txHash: Hex): Promise<Finality> {
  if (hasStockTokenApi()) {
    const r = await rpc<any>('qn_getTransactionFinality', [txHash])
    return { ...r, txHash, blockNumber: Number(r.blockNumber), estimates: { safeAt: r.estimatedSafeAt ?? null, finalizedAt: r.estimatedFinalizedAt ?? null }, warnings: r.warnings ?? [], source: 'api' }
  }
  const rcpt = await rpc<any>('eth_getTransactionReceipt', [txHash])
  if (!rcpt) throw Object.assign(new Error('No transaction with that hash on Robinhood Chain mainnet.'), { code: -32010 })
  const n = Number(rcpt.blockNumber)
  const t = finalityTags()
  let stage: Finality['stage'] = 'SOFT'
  if (t) { if (n <= t.finalized) stage = 'FINALIZED'; else if (n <= t.safe) stage = 'SAFE'; else { const blk = await rpc<any>('eth_getBlockByNumber', [rcpt.blockNumber, false]); if (blk?.hash !== rcpt.blockHash) stage = 'REORGED'; else stage = 'POSTED' } }
  return { txHash, stage, blockNumber: n, blockHash: rcpt.blockHash, estimates: null, warnings: ['STOCK_TOKEN_API_OFF', 'POSTED_STAGE_ASSUMED'], source: 'rpc' }
}

export type CorporateAction = { token: Address; symbol: string; effectiveAt: number; blockNumber?: number | null; txHash?: Hex | null; oldMultiplier: string; newMultiplier: string; ratio: string; type: string; typeSource: string; status?: string; match?: string; scheduled: boolean; synthetic?: boolean }
/** Dev-only fixture: one synthetic scheduled action (ratio 1.5), effective a fixed number of minutes after the server started. Never persisted. */
const demoEffectiveAt = config.demoScheduled ? Math.floor(Date.now() / 1000) + config.demoScheduled.minutes * 60 : 0
function withDemoAction(list: CorporateAction[]): CorporateAction[] {
  const d = config.demoScheduled; if (!d) return list
  const t = allTokens().find((x) => x.symbol === d.symbol); if (!t) return list
  const old = t.multiplier; const next = (old * 3n) / 2n
  const synthetic: CorporateAction = { token: t.address, symbol: t.symbol, effectiveAt: demoEffectiveAt, blockNumber: null, txHash: null, oldMultiplier: formatDecimal18(old), newMultiplier: formatDecimal18(next), ratio: '1.5', type: 'FORWARD_SPLIT', typeSource: 'SYNTHETIC', status: 'SCHEDULED', scheduled: demoEffectiveAt > Date.now() / 1000, synthetic: true }
  return [synthetic, ...list.filter((a) => !(a.token.toLowerCase() === t.address.toLowerCase() && a.effectiveAt === demoEffectiveAt))]
}

export async function getCorporateActions(opts: { addresses?: Address[]; limit?: number; cursor?: string } = {}): Promise<{ actions: CorporateAction[]; nextCursor: string | null; source: 'api' | 'rpc' }> {
  const r = await getCorporateActionsRaw(opts)
  return config.demoScheduled ? { ...r, actions: withDemoAction(r.actions) } : r
}
async function getCorporateActionsRaw(opts: { addresses?: Address[]; limit?: number; cursor?: string } = {}): Promise<{ actions: CorporateAction[]; nextCursor: string | null; source: 'api' | 'rpc' }> {
  if (hasStockTokenApi()) {
    const r = await rpc<any>('qn_getCorporateActions', [{ limit: opts.limit ?? 200, ...(opts.addresses ? { addresses: opts.addresses } : {}), ...(opts.cursor ? { cursor: opts.cursor } : {}) }])
    const list: any[] = r.actions ?? r.items ?? []
    const dec = (v: any) => typeof v === 'string' && /^\d{10,}$/.test(v) ? formatDecimal18(BigInt(v)) : String(v)
    return { actions: list.map((a) => ({ token: a.token, symbol: a.symbol, effectiveAt: Number(a.effectiveAt), blockNumber: a.events?.[0]?.blockNumber != null ? Number(a.events[0].blockNumber) : (a.blockNumber != null ? Number(a.blockNumber) : null), txHash: a.events?.[0]?.txHash ?? null, oldMultiplier: dec(a.oldMultiplier), newMultiplier: dec(a.newMultiplier), ratio: String(a.ratio), type: a.type, typeSource: a.typeSource, status: a.status, match: a.match, scheduled: a.status === 'SCHEDULED' || a.status === 'PENDING' || Number(a.effectiveAt) * 1000 > Date.now() })), nextCursor: r.nextCursor ?? null, source: 'api' }
  }
  // fallback: only the currently scheduled action per token is observable without history (newUIMultiplier/effectiveAt)
  if (actionsCache && Date.now() - actionsCache.at < 60_000) return actionsCache.value
  // The token keeps the previous multiplier in `_multiplier` (ERC-7201 slot base+0) and the scheduled one in `_newMultiplier` (base+1) with `_effectiveAt` (base+2)
  const toks = allTokens().filter((t) => t.status === 'ACTIVE')
  const res = await client.multicall({ contracts: toks.flatMap((t) => [{ address: t.address, abi: stockAbi, functionName: 'newUIMultiplier' as const }, { address: t.address, abi: stockAbi, functionName: 'effectiveAt' as const }]), allowFailure: true })
  const olds = await rpcBatch<Hex>(toks.map((t) => ({ method: 'eth_getStorageAt', params: [t.address, `0x${config.scaledUiStorageBase.toString(16)}`, 'latest'] })))
  const actions: CorporateAction[] = []
  const now = Math.floor(Date.now() / 1000)
  toks.forEach((t, i) => {
    const nm = res[i * 2].status === 'success' ? (res[i * 2].result as bigint) : 0n
    const eff = res[i * 2 + 1].status === 'success' ? Number(res[i * 2 + 1].result) : 0
    if (nm === 0n || eff === 0) return
    const old = BigInt(olds[i] ?? 0) || 10n ** 18n
    actions.push({ token: t.address, symbol: t.symbol, effectiveAt: eff, blockNumber: null, oldMultiplier: formatDecimal18(old), newMultiplier: formatDecimal18(nm), ratio: formatDecimal18((nm * 10n ** 18n) / old, 6), type: inferType(nm, old), typeSource: 'NONE', scheduled: eff > now })
  })
  const value = { actions: actions.sort((a, b) => b.effectiveAt - a.effectiveAt), nextCursor: null, source: 'rpc' as const }
  actionsCache = { at: Date.now(), value }
  return value
}
let actionsCache: { at: number; value: { actions: CorporateAction[]; nextCursor: string | null; source: 'api' | 'rpc' } } | null = null
function inferType(n: bigint, o: bigint): string {
  if (o === 0n) return 'UNKNOWN'
  const r = Number((n * 10n ** 18n) / o) / 1e18
  if (r > 1 && r <= 1.02) return 'CASH_DIVIDEND'
  if (r >= 2 && Number.isInteger(r)) return 'FORWARD_SPLIT'
  if (r < 1 && Number.isInteger(Math.round(1 / r)) && Math.abs(1 / r - Math.round(1 / r)) < 1e-9) return 'REVERSE_SPLIT'
  return 'UNKNOWN'
}

export const describeToken = (a: string) => tokenByAddress(a)
