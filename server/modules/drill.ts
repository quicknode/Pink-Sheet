/**
 * Drill: stress-test protocols holding stock tokens against corporate-action and oracle scenarios,
 * on live mainnet state, via eth_simulateV1 state overrides. Nothing is signed or sent.
 *
 * Scenario mechanics (per stock token):
 *   split / reverse split / dividend  -> override the token's ERC-7201 `_newMultiplier` slot (x ratio) and divide every
 *                                        Chainlink answer for that token by the same ratio (what a real action does)
 *   price shock                       -> scale the Chainlink answer only
 *   stale feed                        -> push the aggregator transmission timestamps back N seconds
 * Then re-run each protocol's own valuation (Morpho oracle.price()) inside the same simulated block and recompute
 * every borrower's LTV against the market's LLTV.
 */
import { parseAbi, encodeFunctionData, decodeFunctionResult, type Address, type Hex } from 'viem'
import { config } from '../config.js'
import { rpc, latestHead, multicallAt, type BlockTag } from '../rpc/client.js'
import { allTokens, tokenByAddress, tokenBySymbol, stockAbi, formatDecimal18 } from '../stock/registry.js'
import { db } from '../store/db.js'
import { stockMarkets, borrowersOf as indexedBorrowers, indexProgress } from './morpho.js'

export type Scenario = { id: string; name: string; description: string; param?: { name: string; default: number; min: number; max: number; step: number } }
export const scenarios: Scenario[] = [
  { id: 'split', name: 'Forward split', description: 'The multiplier is multiplied by the ratio and the per-share Chainlink price divides by it. Raw balances do not move. Any valuation of raw balance times per-share price falls by the ratio.', param: { name: 'ratio', default: 2, min: 2, max: 10, step: 1 } },
  { id: 'reverse_split', name: 'Reverse split', description: 'The multiplier divides by the ratio and the per-share price multiplies by it.', param: { name: 'ratio', default: 10, min: 2, max: 50, step: 1 } },
  { id: 'dividend', name: 'Reinvested dividend', description: 'A small multiplier increase with the matching price decrease, the way every dividend lands on the chain.', param: { name: 'bps', default: 50, min: 1, max: 500, step: 1 } },
  { id: 'price_shock', name: 'Price shock', description: 'The Chainlink answer moves by a percentage with no multiplier change. A plain market move.', param: { name: 'pct', default: -30, min: -90, max: 90, step: 5 } },
  { id: 'stale_feed', name: 'Stale feed', description: 'The aggregator timestamps are pushed back so the feed looks unrefreshed. Shows which valuations keep trusting an old price.', param: { name: 'hours', default: 72, min: 1, max: 240, step: 1 } },
]

const morphoAbi = parseAbi([
  'function idToMarketParams(bytes32) view returns (address loanToken, address collateralToken, address oracle, address irm, uint256 lltv)',
  'function market(bytes32) view returns (uint128 totalSupplyAssets, uint128 totalSupplyShares, uint128 totalBorrowAssets, uint128 totalBorrowShares, uint128 lastUpdate, uint128 fee)',
  'function position(bytes32, address) view returns (uint256 supplyShares, uint128 borrowShares, uint128 collateral)',
])
const oracleAbi = parseAbi(['function price() view returns (uint256)'])
const feedAbi = parseAbi(['function latestRoundData() view returns (uint80,int256,uint256,uint256,uint80)'])


export type Market = { marketId: Hex; symbol: string; token: Address; loanToken: Address; loanSymbol: string; oracle: Address; lltv: number; creationBlock: number; totalBorrowAssets?: string; totalSupplyAssets?: string; borrowUsd?: number; supplyUsd?: number }
type SimCall = { status: Hex; returnData: Hex }
let markets: Market[] = []; let marketsAt = 0

/** Morpho Blue markets on Robinhood Chain whose collateral is a stock token, from the chain index, with live borrow totals. */
export async function listProtocols(): Promise<{ markets: Market[]; bySymbol: { symbol: string; markets: number; borrowUsd: number }[]; updatedAt: number; index: ReturnType<typeof indexProgress> }> {
  if (Date.now() - marketsAt > 2 * 60_000) {
    const usdg = config.usdg.toLowerCase()
    const next: Market[] = stockMarkets().map((m) => {
      const t = tokenByAddress(m.collateralToken)!
      return { marketId: m.marketId, symbol: t.symbol, token: t.address, loanToken: m.loanToken, loanSymbol: m.loanToken.toLowerCase() === usdg ? 'USDG' : (m.loanToken.toLowerCase() === config.weth.toLowerCase() ? 'WETH' : (tokenByAddress(m.loanToken)?.symbol ?? m.loanToken.slice(0, 8))), oracle: m.oracle, lltv: m.lltv, creationBlock: m.block }
    })
    if (next.length) {
      const calls = next.map((m) => ({ to: config.morphoBlue, data: encodeFunctionData({ abi: morphoAbi, functionName: 'market', args: [m.marketId] }) }))
      const res = await rpc<{ calls: SimCall[] }[]>('eth_simulateV1', [{ blockStateCalls: [{ calls }] }, 'latest'])
      res[0].calls.forEach((c, i) => {
        if (c.status !== '0x1') return
        const [tsa, , tba] = decodeFunctionResult({ abi: morphoAbi, functionName: 'market', data: c.returnData }) as readonly bigint[]
        next[i].totalBorrowAssets = tba.toString(); next[i].totalSupplyAssets = tsa.toString()
        if (next[i].loanSymbol === 'USDG') { next[i].borrowUsd = Number(tba) / 1e6; next[i].supplyUsd = Number(tsa) / 1e6 }
      })
    }
    markets = next.sort((a, b) => (b.borrowUsd ?? 0) - (a.borrowUsd ?? 0)); marketsAt = Date.now()
  }
  const bySymbol = new Map<string, { symbol: string; markets: number; borrowUsd: number }>()
  for (const m of markets) { const e = bySymbol.get(m.symbol) ?? { symbol: m.symbol, markets: 0, borrowUsd: 0 }; e.markets++; e.borrowUsd += m.borrowUsd ?? 0; bySymbol.set(m.symbol, e) }
  return { markets, bySymbol: [...bySymbol.values()].sort((a, b) => b.borrowUsd - a.borrowUsd), updatedAt: marketsAt, index: indexProgress() }
}

/** Borrow totals for every stock-collateral market at a block tag. 'latest' uses the listProtocols cache; a past block
 *  reads market() at that block through Multicall3, cached for 15 s per tag with the last eight tags kept. */
const atCache = new Map<string, { at: number; value: Market[] }>()
export async function marketsAtBlock(tag: BlockTag = 'latest'): Promise<Market[]> {
  if (tag === 'latest') return (await listProtocols()).markets
  const c = atCache.get(tag); if (c && Date.now() - c.at < 15_000) return c.value
  const usdg = config.usdg.toLowerCase()
  const list: Market[] = stockMarkets().map((m) => {
    const t = tokenByAddress(m.collateralToken)!
    return { marketId: m.marketId, symbol: t.symbol, token: t.address, loanToken: m.loanToken, loanSymbol: m.loanToken.toLowerCase() === usdg ? 'USDG' : (m.loanToken.toLowerCase() === config.weth.toLowerCase() ? 'WETH' : (tokenByAddress(m.loanToken)?.symbol ?? m.loanToken.slice(0, 8))), oracle: m.oracle, lltv: m.lltv, creationBlock: m.block }
  })
  const n = /^0x/.test(tag) ? Number(BigInt(tag)) : null
  const live = list.filter((m) => n == null || m.creationBlock <= n)
  const res = await multicallAt(live.map((m) => ({ to: config.morphoBlue, data: encodeFunctionData({ abi: morphoAbi, functionName: 'market', args: [m.marketId] }) })), tag)
  res.forEach((r, i) => {
    if (!r.success) return
    const [tsa, , tba] = decodeFunctionResult({ abi: morphoAbi, functionName: 'market', data: r.returnData }) as readonly bigint[]
    live[i].totalBorrowAssets = tba.toString(); live[i].totalSupplyAssets = tsa.toString()
    if (live[i].loanSymbol === 'USDG') { live[i].borrowUsd = Number(tba) / 1e6; live[i].supplyUsd = Number(tsa) / 1e6 }
  })
  const value = live.sort((a, b) => (b.borrowUsd ?? 0) - (a.borrowUsd ?? 0))
  atCache.set(tag, { at: Date.now(), value })
  while (atCache.size > 8) atCache.delete(atCache.keys().next().value!)
  return value
}

// ---- feed slot discovery --------------------------------------------------
type FeedSlot = { aggregator: Address; slot: Hex; word: bigint; answer: bigint }
const feedSlots = new Map<string, FeedSlot>()
/** Find the aggregator storage word that holds the latest answer by tracing latestRoundData() and matching the low 192 bits. */
async function discoverFeedSlot(feed: Address): Promise<FeedSlot | null> {
  const c = feedSlots.get(feed.toLowerCase()); if (c) return c
  const cur = await rpc<Hex>('eth_call', [{ to: feed, data: encodeFunctionData({ abi: feedAbi, functionName: 'latestRoundData' }) }, 'latest'])
  const [, answer] = decodeFunctionResult({ abi: feedAbi, functionName: 'latestRoundData', data: cur }) as readonly bigint[]
  let tr: Record<string, { storage?: Record<string, string>; code?: string }> | null = null
  for (let attempt = 0; attempt < 3 && !tr; attempt++) {
    tr = await rpc<Record<string, { storage?: Record<string, string>; code?: string }>>('debug_traceCall', [{ to: feed, data: encodeFunctionData({ abi: feedAbi, functionName: 'latestRoundData' }) }, 'latest', { tracer: 'prestateTracer' }]).catch((e) => { console.error('trace feed', feed, e.message); return null })
    if (!tr) await new Promise((r) => setTimeout(r, 1200))
  }
  if (!tr) return null
  const mask = (1n << 192n) - 1n
  for (const [addr, st] of Object.entries(tr)) {
    for (const [slot, val] of Object.entries<string>(st.storage ?? {})) {
      const w = BigInt(val)
      if ((w & mask) === answer && answer !== 0n) { const fs = { aggregator: addr as Address, slot: slot as Hex, word: w, answer }; feedSlots.set(feed.toLowerCase(), fs); return fs }
    }
  }
  return null
}
const toWord = (v: bigint) => (`0x${v.toString(16).padStart(64, '0')}`) as Hex
const multiplierSlot = (field: 0 | 1 | 2) => toWord(config.scaledUiStorageBase + BigInt(field))

/** Build stateOverrides for one stock token under a scenario. */
async function overridesFor(symbol: string, scenario: string, param: number): Promise<{ overrides: Record<string, any>; notes: string[]; ratio: number }> {
  const t = tokenBySymbol(symbol); if (!t) throw new Error(`unknown stock token ${symbol}`)
  const notes: string[] = []
  let ratio = 1
  if (scenario === 'split') ratio = param
  else if (scenario === 'reverse_split') ratio = 1 / param
  else if (scenario === 'dividend') ratio = 1 + param / 10_000
  else if (scenario === 'price_shock') ratio = 1
  const overrides: Record<string, any> = {}
  if (scenario !== 'price_shock' && scenario !== 'stale_feed') {
    const cur = BigInt(await rpc<Hex>('eth_call', [{ to: t.address, data: encodeFunctionData({ abi: stockAbi, functionName: 'uiMultiplier' }) }, 'latest']))
    const next = (cur * BigInt(Math.round(ratio * 1e9))) / 1_000_000_000n
    overrides[t.address] = { stateDiff: { [multiplierSlot(0)]: toWord(next), [multiplierSlot(1)]: toWord(next), [multiplierSlot(2)]: toWord(1n) } }
    notes.push(`${t.symbol} uiMultiplier ${formatDecimal18(cur, 6)} -> ${formatDecimal18(next, 6)} (ERC-7201 slot ${multiplierSlot(1).slice(0, 10)}…)`)
  }
  const feeds = [t.feed, t.feed247].filter(Boolean) as Address[]
  for (const f of feeds) {
    const fs = await discoverFeedSlot(f); if (!fs) { notes.push(`feed ${f.slice(0, 10)}… slot not found, left untouched`); continue }
    const mask = (1n << 192n) - 1n; const hi = fs.word & ~mask
    let word = fs.word
    if (scenario === 'stale_feed') {
      const secs = BigInt(Math.round(param * 3600)); const obs = (fs.word >> 192n) & 0xffffffffn; const trn = (fs.word >> 224n) & 0xffffffffn
      word = ((trn - secs) << 224n) | ((obs - secs) << 192n) | fs.answer
      notes.push(`feed ${f.slice(0, 10)}… timestamps pushed back ${param} h`)
    } else {
      const factor = scenario === 'price_shock' ? 1 + param / 100 : 1 / ratio
      const ans = (fs.answer * BigInt(Math.round(factor * 1e9))) / 1_000_000_000n
      word = hi | (ans & mask)
      notes.push(`feed ${f.slice(0, 10)}… answer ${(Number(fs.answer) / 1e8).toFixed(2)} -> ${(Number(ans) / 1e8).toFixed(2)}`)
    }
    overrides[fs.aggregator] = { stateDiff: { ...(overrides[fs.aggregator]?.stateDiff ?? {}), [fs.slot]: toWord(word) } }
  }
  return { overrides, notes, ratio }
}


/** Borrowers of a market: every onBehalf address seen in a Borrow event, from the chain index. Positions are read live. */
async function borrowersOf(marketId: Hex): Promise<{ user_address: Address }[]> {
  return indexedBorrowers(marketId).slice(0, 300).map((user_address) => ({ user_address }))
}

export type Borrower = { user: Address; collateralRaw: string; collateralShares: number; borrowAssets: number; ltvBefore: number; ltvAfter: number; liquidatableBefore: boolean; liquidatableAfter: boolean }
export type DrillResult = {
  id?: number; scenario: string; param: number; symbol: string; block: number; createdAt: number
  markets: { marketId: Hex; loanSymbol: string; lltv: number; oracle: Address; priceBefore: string; priceAfter: string; priceChangePct: number; multiplierAware: boolean; reverted: boolean; behavior: 'adjusts' | 'halts' | 'misprices' | 'moves'; borrowers: Borrower[]; borrowersAtRiskAfter: number; borrowersAtRiskBefore: number; debtAtRiskUsd: number; collateralUsdBefore: number; collateralUsdAfter: number }[]
  notes: string[]; evidence: { oracle: Address; reads: { address: Address; label: string }[] }[]
  summary: { marketsTested: number; borrowersTested: number; newlyLiquidatable: number; debtAtRiskUsd: number; collateralValueLostUsd: number; worstMarket?: string }
}

export async function drill(input: { scenario: string; target: string; param?: number; marketIds?: Hex[] }): Promise<DrillResult> {
  const sc = scenarios.find((s) => s.id === input.scenario); if (!sc) throw new Error('unknown scenario')
  const param = sc.param ? Math.min(sc.param.max, Math.max(sc.param.min, input.param ?? sc.param.default)) : 0
  const symbol = input.target.toUpperCase(); if (!tokenBySymbol(symbol)) throw new Error(`unknown stock token ${symbol}`)
  const { markets: all } = await listProtocols()
  let ms = all.filter((m) => m.symbol === symbol)
  if (input.marketIds?.length) ms = ms.filter((m) => input.marketIds!.includes(m.marketId))
  ms = ms.filter((m) => (m.borrowUsd ?? 0) > 0 || m.loanSymbol !== 'USDG').slice(0, 12)
  if (!ms.length) throw new Error(indexProgress().backfilling ? `the Morpho index is still backfilling (block ${indexProgress().scanned}); try again in a minute` : `no Morpho markets with ${symbol} collateral and open borrows`)
  const { overrides, notes, ratio } = await overridesFor(symbol, input.scenario, param)

  // borrowers per market (from the Morpho Blue log index built over the endpoint)
  const borrowersByMarket = new Map<string, any[]>()
  await Promise.all(ms.map(async (m) => {
    try { borrowersByMarket.set(m.marketId, await borrowersOf(m.marketId)) }
    catch (e) { console.error('borrowers', m.marketId.slice(0, 10), (e as Error).message); borrowersByMarket.set(m.marketId, []) }
  }))

  // one simulation: block 1 baseline, block 2 with overrides; per market: oracle.price() + market() + position() per borrower
  const perMarketCalls = (m: Market) => {
    const bs = borrowersByMarket.get(m.marketId) ?? []
    return [
      { to: m.oracle, data: encodeFunctionData({ abi: oracleAbi, functionName: 'price' }) },
      { to: config.morphoBlue, data: encodeFunctionData({ abi: morphoAbi, functionName: 'market', args: [m.marketId] }) },
      ...bs.map((b) => ({ to: config.morphoBlue, data: encodeFunctionData({ abi: morphoAbi, functionName: 'position', args: [m.marketId, b.user_address as Address] }) })),
    ]
  }
  const calls = ms.flatMap(perMarketCalls)
  const sim = await rpc<any>('eth_simulateV1', [{ blockStateCalls: [{ calls }, { stateOverrides: overrides, calls }] }, 'latest'])
  const block = Number(sim[0].number)
  const t = tokenBySymbol(symbol)!
  const mult = Number(t.multiplier) / 1e18

  let k = 0
  const out: DrillResult['markets'] = []
  const evidence: DrillResult['evidence'] = []
  for (const m of ms) {
    const bs = borrowersByMarket.get(m.marketId) ?? []
    const n = 2 + bs.length
    const base = sim[0].calls.slice(k, k + n); const after = sim[1].calls.slice(k, k + n); k += n
    const dec = (c: SimCall, fn: 'price' | 'market' | 'position') => c.status === '0x1' ? decodeFunctionResult({ abi: fn === 'price' ? oracleAbi : morphoAbi, functionName: fn as any, data: c.returnData }) : null
    const pB = dec(base[0], 'price') as bigint | null; let pA = dec(after[0], 'price') as bigint | null
    const pAraw = pA
    const mkB = dec(base[1], 'market') as readonly bigint[] | null; const mkA = dec(after[1], 'market') as readonly bigint[] | null
    const loanDec = m.loanSymbol === 'USDG' ? 6 : 18
    const borrowers: Borrower[] = []
    bs.forEach((b, i) => {
      const posB = dec(base[2 + i], 'position') as readonly bigint[] | null; const posA = dec(after[2 + i], 'position') as readonly bigint[] | null
      if (!posB || !posA || !pB || !mkB || !mkA) return
      const halted = !pA || pA === 0n
      const pAfter: bigint = halted ? pB : (pA as bigint)   // oracle reverts under the scenario: positions keep their last valuation but nothing can be borrowed, repaid against, or liquidated
      const toAssets = (shares: bigint, mk: readonly bigint[]) => mk[3] === 0n ? 0n : (shares * (mk[2] + 1_000_000n)) / (mk[3] + 1_000_000n)   // Morpho SharesMathLib: VIRTUAL_ASSETS=1, VIRTUAL_SHARES=1e6
      if (posB[1] === 0n) return
      const debtB = toAssets(posB[1], mkB); const debtA = toAssets(posA[1], mkA)
      const coll = posB[2]
      const ltv = (debt: bigint, price: bigint) => coll === 0n || price === 0n ? Infinity : Number((debt * 10n ** 36n * 10n ** 18n) / (coll * price)) / 1e18
      const ltvB = ltv(debtB, pB); const ltvA = ltv(debtA, pAfter)
      borrowers.push({ user: b.user_address, collateralRaw: coll.toString(), collateralShares: Number(coll) / 1e18 * mult, borrowAssets: Number(debtB) / 10 ** loanDec, ltvBefore: ltvB, ltvAfter: ltvA, liquidatableBefore: ltvB > m.lltv, liquidatableAfter: ltvA > m.lltv })
    })
    const priceChangePct = pB && pAraw && pB > 0n ? (Number(pAraw) / Number(pB) - 1) * 100 : 0
    const expectedIfRaw = input.scenario === 'price_shock' ? param : (input.scenario === 'stale_feed' ? 0 : (1 / ratio - 1) * 100)
    const reverted = !pAraw || pAraw === 0n
    const multiplierAware = !reverted && input.scenario !== 'price_shock' && input.scenario !== 'stale_feed' && Math.abs(priceChangePct) < Math.abs(expectedIfRaw) / 2
    // how the oracle behaves under the scenario: it adjusts (multiplier-aware), it halts (reverts, freezing borrows and liquidations), or it misprices by the ratio
    const behavior: 'adjusts' | 'halts' | 'misprices' | 'moves' = reverted ? 'halts' : (input.scenario === 'price_shock' || input.scenario === 'stale_feed') ? 'moves' : multiplierAware ? 'adjusts' : 'misprices'
    const priceUsd = (p: bigint | null) => p ? Number(p) / 10 ** (36 + loanDec - 18) : 0   // Morpho price = loan units per collateral unit x 1e36; for USDG (6 dec) vs 18-dec token that is USD x 1e24
    const collUsd = (p: bigint | null) => borrowers.reduce((s, b) => s + Number(b.collateralRaw) / 1e18 * priceUsd(p) * (m.loanSymbol === 'USDG' ? 1 : 0), 0)
    const risk = borrowers.filter((b) => b.liquidatableAfter && !b.liquidatableBefore)
    out.push({ marketId: m.marketId, loanSymbol: m.loanSymbol, lltv: m.lltv, oracle: m.oracle, priceBefore: pB?.toString() ?? '0', priceAfter: pAraw?.toString() ?? '0', priceChangePct, multiplierAware, reverted, behavior, borrowers: borrowers.sort((a, b) => b.ltvAfter - a.ltvAfter), borrowersAtRiskAfter: borrowers.filter((b) => b.liquidatableAfter).length, borrowersAtRiskBefore: borrowers.filter((b) => b.liquidatableBefore).length, debtAtRiskUsd: m.loanSymbol === 'USDG' ? risk.reduce((s, b) => s + b.borrowAssets, 0) : 0, collateralUsdBefore: collUsd(pB), collateralUsdAfter: collUsd(reverted ? pB : pAraw) })
  }
  // evidence: which contracts the first market's oracle reads under the scenario
  try {
    const tr = await rpc<Record<string, { storage?: Record<string, string>; code?: string }>>('debug_traceCall', [{ to: ms[0].oracle, data: encodeFunctionData({ abi: oracleAbi, functionName: 'price' }) }, 'latest', { tracer: 'prestateTracer', stateOverrides: overrides }])
    const reads = Object.keys(tr).filter((a) => tr[a].code && !/^0x(0{37}|a4b)/.test(a)).map((a) => ({ address: a as Address, label: labelFor(a) }))
    evidence.push({ oracle: ms[0].oracle, reads })
  } catch { /* tracing optional */ }

  const newly = out.reduce((s, m) => s + m.borrowers.filter((b) => b.liquidatableAfter && !b.liquidatableBefore).length, 0)
  const result: DrillResult = {
    scenario: input.scenario, param, symbol, block, createdAt: Date.now(), markets: out, notes, evidence,
    summary: { marketsTested: out.length, borrowersTested: out.reduce((s, m) => s + m.borrowers.length, 0), newlyLiquidatable: newly, debtAtRiskUsd: out.reduce((s, m) => s + m.debtAtRiskUsd, 0), collateralValueLostUsd: out.reduce((s, m) => s + Math.max(0, m.collateralUsdBefore - m.collateralUsdAfter), 0), worstMarket: out.slice().sort((a, b) => b.debtAtRiskUsd - a.debtAtRiskUsd)[0]?.marketId },
  }
  const ins = db.prepare('insert into drills(createdAt, scenario, protocol, target, block, summary, result) values (?,?,?,?,?,?,?)').run(result.createdAt, input.scenario, 'morpho', symbol, block, JSON.stringify(result.summary), JSON.stringify(result))
  result.id = Number(ins.lastInsertRowid)
  return result
}

function labelFor(a: string): string {
  const t = tokenByAddress(a); if (t) return `${t.symbol} token`
  for (const tk of allTokens()) { if (tk.feed?.toLowerCase() === a.toLowerCase()) return `${tk.symbol} / USD feed proxy`; if (tk.feed247?.toLowerCase() === a.toLowerCase()) return `${tk.symbol} 24/7 feed proxy` }
  for (const fs of feedSlots.values()) if (fs.aggregator.toLowerCase() === a.toLowerCase()) return 'Chainlink aggregator'
  if (a.toLowerCase() === config.morphoBlue.toLowerCase()) return 'Morpho Blue'
  return 'contract'
}

export function drillHistory(limit = 30) {
  return (db.prepare('select id, createdAt, scenario, protocol, target, block, summary from drills order by id desc limit ?').all(limit) as any[]).map((r) => ({ ...r, summary: JSON.parse(r.summary) }))
}
export function drillById(id: number): DrillResult | null {
  const r = db.prepare('select result from drills where id = ?').get(id) as any
  return r ? JSON.parse(r.result) : null
}
