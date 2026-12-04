/** Explorer API (qn_getAssetTransfers): full transfer history for a wallet, restricted to stock tokens. Falls back to the local collector table. */
import type { Address } from 'viem'
import { rpc } from '../rpc/client.js'
import { tokenByAddress } from '../stock/registry.js'
import { priceOf, transfersForWallet, type FlightRow, stageFor } from './flight.js'

let available: boolean | null = null
export const explorerApiAvailable = () => available === true

export async function walletTransfers(wallet: Address, limit = 200): Promise<{ rows: FlightRow[]; source: 'explorer' | 'collector' }> {
  if (available !== false) {
    try {
      const rows: FlightRow[] = []
      let cursor: string | null = null
      const now = Math.floor(Date.now() / 1000)
      for (let page = 0; page < 5 && rows.length < limit; page++) {
        // the Explorer API takes a bare params object, not a positional array
        const r: any = await rpc('qn_getAssetTransfers', { accounts: [wallet], direction: 'any', filter: { types: ['fungible'] }, limit: 50, ...(cursor ? { cursor } : {}) })
        available = true
        for (const x of r.data ?? []) {
          const t = tokenByAddress(x.asset?.address ?? ''); if (!t) continue
          const raw = BigInt(x.amount?.raw ?? '0')
          const shares = Number((raw * t.multiplier) / 10n ** 18n) / 1e18
          const p = priceOf(t.address)
          const block = Number(x.block?.height ?? 0); const ts = x.block?.timestamp ? Math.floor(Date.parse(x.block.timestamp) / 1000) : 0
          rows.push({ txHash: x.tx?.hash, logIndex: Number(x.position?.logIndex ?? 0), block, ts, token: t.address, symbol: t.symbol, from: x.from, to: x.to, raw: raw.toString(), shares, usd: p ? shares * p.usd : null, stage: stageFor(block), ageSeconds: ts ? now - ts : 0 })
        }
        cursor = r.page?.cursor ?? null
        if (!cursor) break
      }
      return { rows: rows.slice(0, limit), source: 'explorer' }
    } catch (e: any) {
      if (e.code === -32601 || /does not exist|not available|paid plan/i.test(e.message)) available = false
      else console.error('qn_getAssetTransfers', e.message)
    }
  }
  return { rows: transfersForWallet(wallet, limit), source: 'collector' }
}
