/**
 * Tear sheets and the Listings index: one call per page, gathered from the registry, oracle health, the collector,
 * corporate actions and the Morpho index. Short caches keyed by block tag.
 */
import { encodeFunctionData, decodeFunctionResult, type Address } from 'viem'
import { hexBlock, getBlock, latestHead, multicallAt, type BlockTag } from '../rpc/client.js'
import { allTokens, tokenBySymbol, stockAbi, formatDecimal18 } from '../stock/registry.js'
import { getOracleHealth, getCorporateActions, type FeedHealth, type CorporateAction } from '../stock/api.js'
import { inFlight, volume, earliestTs } from './flight.js'
import { marketsAtBlock } from './drill.js'
import { borrowersOf } from './morpho.js'

const TTL = 15_000
const KEEP = 8   // past editions kept per page kind
const cache = new Map<string, { at: number; value: Promise<unknown> }>()
function memo<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const c = cache.get(key); if (c && Date.now() - c.at < TTL) return c.value as Promise<T>
  const value = fn(); cache.delete(key); cache.set(key, { at: Date.now(), value }); value.catch(() => cache.delete(key))
  const kind = key.split(':')[0]; const same = [...cache.keys()].filter((k) => k.startsWith(kind + ':'))
  while (same.length > KEEP + 1) cache.delete(same.shift()!)
  return value
}
let actionsCache: { at: number; value: Promise<{ actions: CorporateAction[] }> } | null = null
const actions = () => { if (!actionsCache || Date.now() - actionsCache.at > 60_000) actionsCache = { at: Date.now(), value: getCorporateActions({ limit: 500 }) }; return actionsCache.value }

const tagOf = (block: number | null): BlockTag => (block == null ? 'latest' : hexBlock(block))
async function headAt(block: number | null) {
  if (block == null) return latestHead()
  const raw = await getBlock(hexBlock(block)); return { number: block, hash: raw.hash, timestamp: Number(raw.timestamp) }
}
/** uiMultiplier() for a set of tokens at a block tag, one Multicall3 read. */
async function multipliersAt(addrs: Address[], tag: BlockTag): Promise<Map<string, bigint>> {
  const out = new Map<string, bigint>()
  const res = await multicallAt(addrs.map((a) => ({ to: a, data: encodeFunctionData({ abi: stockAbi, functionName: 'uiMultiplier' }) })), tag)
  res.forEach((r, i) => { if (r.success) out.set(addrs[i].toLowerCase(), decodeFunctionResult({ abi: stockAbi, functionName: 'uiMultiplier', data: r.returnData }) as bigint) })
  return out
}
const tradable = (t: ReturnType<typeof allTokens>[number]) => {
  const caps = Object.values(t.tradingCapabilities ?? {})
  return caps.length ? caps.some((c) => c.whole === 'TRADING_STATUS_TRADABLE' || c.fractional === 'TRADING_STATUS_TRADABLE') : t.status === 'ACTIVE'
}

export function tokenPage(symbol: string, block: number | null) {
  const t = tokenBySymbol(symbol); if (!t) return null
  return memo(`token:${t.symbol}:${block ?? 'live'}`, async () => {
    const tag = tagOf(block)
    const [head, oh, acts, mkts] = await Promise.all([headAt(block), getOracleHealth(tag), actions(), marketsAtBlock(tag)])
    const feed = (oh.feeds as FeedHealth[]).find((f) => f.token?.toLowerCase() === t.address.toLowerCase()) ?? null
    const mult = block == null ? t.multiplier : (await multipliersAt([t.address], tag)).get(t.address.toLowerCase()) ?? t.multiplier
    const mine = acts.actions.filter((a) => a.token.toLowerCase() === t.address.toLowerCase()).sort((a, b) => b.effectiveAt - a.effectiveAt)
    const scheduled = mine.filter((a) => a.scheduled).sort((a, b) => a.effectiveAt - b.effectiveAt)[0]
    const past = block != null && head ? mine.filter((a) => !a.scheduled && a.effectiveAt <= head.timestamp) : mine
    const fl = inFlight(300, block ?? undefined, t.address)
    const total = fl.available ? inFlight(1, block ?? undefined).valueUsd : 0
    const first = earliestTs(); const endTs = head?.timestamp
    const volumeAvailable = block == null || (first != null && endTs != null && endTs - 3600 >= first)
    const volAll = volumeAvailable ? volume(3600, block == null ? undefined : endTs) : []
    const v = volAll.find((x) => x.symbol === t.symbol); const hourTotalUsd = volAll.reduce((s, x) => s + x.usd, 0)
    const markets = mkts.filter((m) => m.token.toLowerCase() === t.address.toLowerCase()).map((m) => ({ marketId: m.marketId, loanToken: m.loanToken, loanSymbol: m.loanSymbol, lltv: m.lltv, oracle: m.oracle, creationBlock: m.creationBlock, borrowers: borrowersOf(m.marketId).length, borrowUsd: m.borrowUsd ?? 0 }))
    return {
      token: { address: t.address, symbol: t.symbol, name: t.name, status: t.status, kind: t.kind, multiplier: mult.toString(), multiplierDecimal: formatDecimal18(mult), pendingMultiplier: scheduled?.newMultiplier ?? t.pendingMultiplier ?? null, pendingEffectiveAt: scheduled?.effectiveAt ?? null, feed: t.feed ?? null, feed247: t.feed247 ?? null, tradingCapabilities: t.tradingCapabilities ?? null, tradable: tradable(t) },
      head, feed, session: oh.session,
      inFlight: fl, shareOfFlight: fl.available && total > 0 && fl.valueUsd > 0 ? fl.valueUsd / total : null,
      volume: { count: v?.count ?? 0, usd: v?.usd ?? 0, shares: v?.shares ?? 0 }, hourTotalUsd, volumeAvailable,
      actions: past, scheduled: scheduled ?? null,
      morpho: { markets, borrowUsd: markets.reduce((s, m) => s + m.borrowUsd, 0), borrowers: markets.reduce((s, m) => s + m.borrowers, 0) },
      historic: block != null,
    }
  })
}

export function listings(block: number | null) {
  return memo(`listings:${block ?? 'live'}`, async () => {
    const tag = tagOf(block)
    const toks = allTokens()
    const [head, oh, acts, mkts] = await Promise.all([headAt(block), getOracleHealth(tag), actions(), marketsAtBlock(tag)])
    const mults = block == null ? null : await multipliersAt(toks.map((t) => t.address), tag)
    const feeds = new Map((oh.feeds as FeedHealth[]).filter((f) => f.token).map((f) => [f.token!.toLowerCase(), f]))
    const first = earliestTs(); const endTs = head?.timestamp
    const volumeAvailable = block == null || (first != null && endTs != null && endTs - 3600 >= first)
    const vol = new Map(volumeAvailable ? volume(3600, block == null ? undefined : endTs).map((v) => [v.symbol, v]) : [])
    const sched = new Map<string, CorporateAction>()
    for (const a of acts.actions.filter((a) => a.scheduled).sort((a, b) => b.effectiveAt - a.effectiveAt)) sched.set(a.token.toLowerCase(), a)
    const morpho = new Map<string, { borrowUsd: number; markets: number }>()
    for (const m of mkts) { const e = morpho.get(m.token.toLowerCase()) ?? { borrowUsd: 0, markets: 0 }; e.borrowUsd += m.borrowUsd ?? 0; e.markets++; morpho.set(m.token.toLowerCase(), e) }
    const tokens = toks.map((t) => {
      const k = t.address.toLowerCase(); const f = feeds.get(k); const v = vol.get(t.symbol); const s = sched.get(k); const m = morpho.get(k)
      const mult = mults?.get(k) ?? t.multiplier
      return { symbol: t.symbol, name: t.name, address: t.address, status: t.status, kind: t.kind, tradable: tradable(t), multiplier: formatDecimal18(mult), pendingMultiplier: s?.newMultiplier ?? t.pendingMultiplier ?? null, pendingEffectiveAt: s?.effectiveAt ?? null, feed: t.feed ?? null, price: f?.answer ?? null, priceUpdatedAt: f?.updatedAt ?? null, priceAgeSeconds: f?.ageSeconds ?? null, feedStatus: f ? f.status : 'NOT_CONFIGURED', transfers: v?.count ?? 0, usd: v?.usd ?? 0, morphoBorrowUsd: m?.borrowUsd ?? 0, morphoMarkets: m?.markets ?? 0 }
    })
    const totals = { tokens: tokens.length, live: tokens.filter((t) => t.feedStatus === 'OK').length, tradable: tokens.filter((t) => t.tradable).length, pending: tokens.filter((t) => t.pendingEffectiveAt != null).length, collateralised: tokens.filter((t) => t.morphoMarkets > 0).length, borrowUsd: tokens.reduce((s, t) => s + t.morphoBorrowUsd, 0), volumeUsd: tokens.reduce((s, t) => s + t.usd, 0) }
    return { block: head?.number ?? null, tokens, totals, volumeAvailable, historic: block != null }
  })
}
