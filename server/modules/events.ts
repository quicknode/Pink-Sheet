/** Events: corporate actions with per-wallet impact (shares gained at each multiplier change). */
import { encodeFunctionData, type Address, type Hex } from 'viem'
import { getCorporateActions, getStockTokenBalances, type CorporateAction } from '../stock/api.js'
import { tokenByAddress, stockAbi, parseDecimal18 } from '../stock/registry.js'
import { rpcBatch, hexBlock, firstBlockAtOrAfter } from '../rpc/client.js'

export type WalletEvent = CorporateAction & { effectiveBlock: number; sharesBefore: number | null; sharesAfter: number | null; sharesGained: number | null; usdAtBlock: number | null }

/** For a wallet, every past action on the tokens it holds, with the shares it gained.
 *  Gain = raw balance at the effective block x (new - old multiplier): immune to transfers landing in the same block. */
export async function walletEvents(wallet: Address): Promise<WalletEvent[]> {
  const now = await getStockTokenBalances(wallet, 'latest')
  const held = new Map(now.holdings.map((h) => [h.token.toLowerCase(), h]))
  if (!held.size) return []
  const { actions } = await getCorporateActions({ addresses: [...held.keys()] as Address[], limit: 200 })
  const past = actions.filter((a) => !a.scheduled && held.has(a.token.toLowerCase()))
  const blocks = await Promise.all(past.map((a) => firstBlockAtOrAfter(a.effectiveAt)))
  const data = encodeFunctionData({ abi: stockAbi, functionName: 'balanceOf', args: [wallet] })
  const res = await rpcBatch<Hex>(past.map((a, i) => ({ method: 'eth_call', params: [{ to: a.token, data }, hexBlock(blocks[i])] })))
  const out: WalletEvent[] = []
  past.forEach((a, i) => {
    const r = res[i]
    if (!r) { out.push({ ...a, effectiveBlock: blocks[i], sharesBefore: null, sharesAfter: null, sharesGained: null, usdAtBlock: null }); return }
    const raw = BigInt(r); if (raw === 0n) return   // not held at the time
    const oldM = parseDecimal18(a.oldMultiplier); const newM = parseDecimal18(a.newMultiplier)
    const sb = Number((raw * oldM) / 10n ** 18n) / 1e18; const sa = Number((raw * newM) / 10n ** 18n) / 1e18
    const price = held.get(a.token.toLowerCase())?.priceUsd ?? null
    out.push({ ...a, effectiveBlock: blocks[i], sharesBefore: sb, sharesAfter: sa, sharesGained: sa - sb, usdAtBlock: price != null ? (sa - sb) * price : null })
  })
  return out
}

/** Share counts of candidate wallets just before and at a block (used by Events pages). */
export async function holdersAt(token: Address, block: number, candidates: Address[]) {
  const t = tokenByAddress(token); if (!t) return []
  const res = await rpcBatch<Hex>(candidates.flatMap((w) => {
    const data = encodeFunctionData({ abi: stockAbi, functionName: 'balanceOfUI', args: [w] })
    return [{ method: 'eth_call', params: [{ to: token, data }, hexBlock(block - 1)] }, { method: 'eth_call', params: [{ to: token, data }, hexBlock(block)] }]
  }))
  return candidates.map((w, i) => ({ wallet: w, before: res[i * 2] ? Number(BigInt(res[i * 2]!)) / 1e18 : 0, after: res[i * 2 + 1] ? Number(BigInt(res[i * 2 + 1]!)) / 1e18 : 0 })).filter((r) => r.after > 0).sort((x, y) => y.after - x.after)
}
