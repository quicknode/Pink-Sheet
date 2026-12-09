import { config } from '../config.js'
import { rpc, client } from '../rpc/client.js'
import { parseAbi, type Address } from 'viem'

export type TradingStatus = 'TRADING_STATUS_TRADABLE' | 'TRADING_STATUS_NOT_TRADABLE' | string
export type StockToken = {
  address: Address
  symbol: string
  name: string
  isin?: string
  logoUrl?: string
  firstBlock?: number
  status: 'ACTIVE' | 'INACTIVE'
  multiplier: bigint          // uiMultiplier, 1e18 = 1.0
  multiplierDecimal: string
  pendingMultiplier?: string  // from Robinhood when scheduled
  feed?: Address              // Chainlink 24/5 "Robinhood X / USD" proxy
  feed247?: Address           // Chainlink 24/7 proxy when one exists
  feedHeartbeat?: number
  feedThreshold?: number
  tradingCapabilities?: Record<string, { whole: TradingStatus; fractional: TradingStatus }>
  kind: 'EQUITY' | 'ETF' | 'UNKNOWN'
}

const stockAbi = parseAbi([
  'function uiMultiplier() view returns (uint256)',
  'function balanceOf(address) view returns (uint256)',
  'function balanceOfUI(address) view returns (uint256)',
  'function totalSupply() view returns (uint256)',
  'function totalSupplyUI() view returns (uint256)',
  'function newUIMultiplier() view returns (uint256)',
  'function effectiveAt() view returns (uint256)',
  'function oraclePaused() view returns (bool)',
])
export { stockAbi }

let tokens: StockToken[] = []
let bySymbol = new Map<string, StockToken>()
let byAddress = new Map<string, StockToken>()
let lastRefresh = 0
let stockApiAvailable: boolean | null = null

export const allTokens = () => tokens
export const tokenBySymbol = (s: string) => bySymbol.get(s.toUpperCase())
export const tokenByAddress = (a: string | null | undefined) => (a ? byAddress.get(a.toLowerCase()) : undefined)
export const hasStockTokenApi = () => stockApiAvailable === true
export const registryUpdatedAt = () => lastRefresh


/** Build the registry. Primary source: the Stock Token API (qn_getStockTokens) on the Quicknode endpoint. Chainlink's feed directory adds the 24/7 feeds. The Stock Token API add-on is required; there is no other token source. */
export async function refreshRegistry(): Promise<void> {
  const next: StockToken[] = []
  let api: any[] | null = null
  try {
    const r = await rpc<any>('qn_getStockTokens', [{ includeInactive: true }])
    api = r.tokens ?? r; stockApiAvailable = true
  } catch (e: any) {
    stockApiAvailable = e.code === -32601 ? false : stockApiAvailable
    if (e.code !== -32601) console.error('qn_getStockTokens', e.message)
  }
  if (api) {
    for (const t of api) {
      next.push({
        address: t.address, symbol: String(t.symbol).toUpperCase(), name: String(t.name ?? t.symbol).replace(/\s*•\s*Robinhood Token$/, ''),
        status: t.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE', multiplier: BigInt(t.uiMultiplier), multiplierDecimal: t.uiMultiplierDecimal ?? formatDecimal18(BigInt(t.uiMultiplier)),
        pendingMultiplier: t.pending?.newMultiplierDecimal ?? undefined, feed: t.priceFeed ?? undefined, firstBlock: t.firstBlock, tradingCapabilities: t.tradingCapabilities ?? undefined,
        kind: /ETF|Trust|Fund|iShares|SPDR|Vanguard|Invesco/i.test(t.name ?? '') ? 'ETF' : 'EQUITY',
      })
    }
  } else {
    console.error('qn_getStockTokens is not available on this endpoint: enable the Stock Token API add-on. The token registry stays empty until it is.')
  }
  // the Stock Token API's oracle view registers more feeds than qn_getStockTokens reports per token; take those first
  if (api) {
    try {
      const oh = await rpc<any>('qn_getOracleHealth', [{}])
      for (const f of oh.feeds ?? []) { if (!f.token) continue; const tok = next.find((t) => t.address.toLowerCase() === String(f.token).toLowerCase()); if (tok && f.feed && !tok.feed) { tok.feed = f.feed; tok.feedHeartbeat = f.heartbeatSeconds ?? tok.feedHeartbeat } }
    } catch (e) { console.error('qn_getOracleHealth (registry)', (e as Error).message) }
  }
  tokens = next.sort((a, b) => a.symbol.localeCompare(b.symbol))
  bySymbol = new Map(tokens.map((t) => [t.symbol, t]))
  byAddress = new Map(tokens.map((t) => [t.address.toLowerCase(), t]))
  lastRefresh = Date.now()
  console.log(`registry: ${tokens.length} stock tokens, ${tokens.filter((t) => t.feed).length} with feeds, source ${api ? 'Stock Token API' : 'none'}`)
}

export function parseDecimal18(s: string): bigint {
  const [i, f = ''] = s.split('.')
  return BigInt(i) * 10n ** 18n + BigInt((f + '0'.repeat(18)).slice(0, 18))
}
export function formatDecimal18(v: bigint, places = 18): string {
  const neg = v < 0n; const a = neg ? -v : v
  const i = a / 10n ** 18n; const f = (a % 10n ** 18n).toString().padStart(18, '0').slice(0, places).replace(/0+$/, '')
  return (neg ? '-' : '') + i.toString() + (f ? '.' + f : '')
}

export function startRegistry() {
  const tick = () => refreshRegistry().catch((e) => console.error('registry', e.message)).finally(() => setTimeout(tick, 10 * 60_000))
  return tick()
}
