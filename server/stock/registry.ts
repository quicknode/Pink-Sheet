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

type RhAsset = {
  tokenSymbol: string; tokenName: string; isin?: string; logoUrl?: string; status: string
  currentMultiplier: string; pendingMultiplier: string; tokenDecimals: number
  deployments: { contractAddress: string; chainId: number }[]
  tradingCapabilities?: StockToken['tradingCapabilities']
}
type ClFeed = { name: string; proxyAddress: string; heartbeat: number; threshold: number; decimals: number; docs?: { baseAsset?: string; assetClass?: string; attributeType?: string } }

const CRYPTO = new Set(['BTC', 'ETH', 'LINK', 'USDC', 'USDT', 'USDS', 'USDE', 'USDG', 'EURC', 'ENA', 'WBTC', 'CBBTC', 'LBTC', 'WEETH', 'WSTETH', 'SYRUPUSDC', 'SYRUPUSDT', 'SYRUPUSDG', 'BTC.B'])
function feedSymbol(f: ClFeed, stockSymbols: Set<string>): { symbol: string; is247: boolean } | null {
  // "Robinhood NVDA / USD", "Robinhood NVDA (24/7)", "Robinhood SGOV-USD", and a few bare "GLD / USD" style names for stock tokens
  const m = f.name.match(/^Robinhood\s+([A-Z0-9.]+)\s*(?:\/\s*USD|-USD|\(24\/7\))/)
  if (m) return { symbol: m[1].toUpperCase(), is247: /24\/7/.test(f.name) }
  const b = f.name.match(/^([A-Z0-9.]+)\s*\/\s*USD$/)
  if (b && stockSymbols.has(b[1].toUpperCase()) && !CRYPTO.has(b[1].toUpperCase())) return { symbol: b[1].toUpperCase(), is247: false }
  return null
}

/** Build the registry. Primary source: the Stock Token API (qn_getStockTokens) on the Quicknode endpoint. Fallbacks: Robinhood's asset API and Chainlink's feed directory. */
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
    // no add-on on this endpoint: Robinhood's public asset list plus multipliers read from the contracts
    const rh = await fetch(config.robinhoodAssetsApi, { headers: { accept: 'application/json' } }).then((r) => r.json() as Promise<{ assets: RhAsset[] }>)
    for (const a of rh.assets) {
      const dep = a.deployments.find((d) => d.chainId === config.chainId); if (!dep) continue
      next.push({ address: dep.contractAddress as Address, symbol: a.tokenSymbol.toUpperCase(), name: a.tokenName.replace(/\s*•\s*Robinhood Token$/, ''), isin: a.isin, logoUrl: a.logoUrl, status: a.status === 'ASSET_STATUS_ACTIVE' ? 'ACTIVE' : 'INACTIVE', multiplier: parseDecimal18(a.currentMultiplier), multiplierDecimal: a.currentMultiplier, pendingMultiplier: a.pendingMultiplier || undefined, tradingCapabilities: a.tradingCapabilities, kind: /ETF|Trust|Fund|iShares|SPDR|Vanguard|Invesco/i.test(a.tokenName) ? 'ETF' : 'EQUITY' })
    }
    try {
      const res = await client.multicall({ contracts: next.map((t) => ({ address: t.address, abi: stockAbi, functionName: 'uiMultiplier' as const })), allowFailure: true })
      res.forEach((r, i) => { if (r.status === 'success') { next[i].multiplier = r.result as bigint; next[i].multiplierDecimal = formatDecimal18(r.result as bigint) } })
    } catch (e2) { console.error('multiplier multicall', (e2 as Error).message) }
  }
  // the Stock Token API's oracle view registers more feeds than qn_getStockTokens reports per token; take those first
  if (api) {
    try {
      const oh = await rpc<any>('qn_getOracleHealth', [{}])
      for (const f of oh.feeds ?? []) { if (!f.token) continue; const tok = next.find((t) => t.address.toLowerCase() === String(f.token).toLowerCase()); if (tok && f.feed && !tok.feed) { tok.feed = f.feed; tok.feedHeartbeat = f.heartbeatSeconds ?? tok.feedHeartbeat } }
    } catch (e) { console.error('qn_getOracleHealth (registry)', (e as Error).message) }
  }
  // Chainlink's directory adds the 24/7 feeds and heartbeats, and fills feeds for tokens the API left null
  try {
    const cl = await fetch(config.chainlinkFeedsJson).then((r) => r.json() as Promise<ClFeed[]>)
    const stockSymbols = new Set(next.map((t) => t.symbol))
    for (const f of cl) {
      const sm = feedSymbol(f, stockSymbols); if (!sm) continue
      const tok = next.find((t) => t.symbol === sm.symbol); if (!tok) continue
      if (sm.is247) tok.feed247 = f.proxyAddress as Address
      else { tok.feed ??= f.proxyAddress as Address; tok.feedHeartbeat = f.heartbeat; tok.feedThreshold = f.threshold }
    }
  } catch { /* optional enrichment */ }
  tokens = next.sort((a, b) => a.symbol.localeCompare(b.symbol))
  bySymbol = new Map(tokens.map((t) => [t.symbol, t]))
  byAddress = new Map(tokens.map((t) => [t.address.toLowerCase(), t]))
  lastRefresh = Date.now()
  console.log(`registry: ${tokens.length} stock tokens, ${tokens.filter((t) => t.feed).length} with feeds, source ${api ? 'Stock Token API' : 'Robinhood asset list'}`)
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
