export const api = async <T,>(path: string, init?: RequestInit): Promise<T> => {
  const r = await fetch(`/api${path}`, init)
  const j = await r.json()
  if (!r.ok) throw new Error(j.error ?? r.statusText)
  return j as T
}
export const post = <T,>(path: string, body: unknown) => api<T>(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

export type Head = { number: number; hash: string; timestamp: number; l1BlockNumber?: number }
export type Finality = { latest: number; safe: number; finalized: number; at: number }
export type Session = { name: 'OVERNIGHT' | 'PRE' | 'REGULAR' | 'POST' | 'CLOSED'; nextChangeAt: number; mintWindowOpen: boolean; nextMintWindowChangeAt: number; calendarCovered: boolean }
export type Feed = { feed: string | null; symbol: string; token: string; answer: number | null; updatedAt: number | null; ageSeconds: number | null; status: string; stale: boolean; oraclePaused: boolean; heartbeatSeconds: number | null }
export type Oracle = { blockNumber: number; blockHash: string | null; sequencer: { status: string; latestBlockAgeSeconds: number | null; operatorStatus: { status: string } | null }; session: Session; feeds: Feed[]; warnings: string[]; source: 'api' | 'rpc' }
export type FlightRow = { txHash: string; logIndex: number; block: number; ts: number; token: string; symbol: string; from: string; to: string; raw: string; shares: number; usd: number | null; stage: 'SOFT' | 'POSTED' | 'SAFE' | 'FINALIZED'; ageSeconds: number }
export type Flight = { rows: FlightRow[]; valueUsd: number; sharesTotal?: number; count: number; lagBlocks: number; byStage: { stage: string; count: number; usd: number }[]; available?: boolean; window?: { from: number; to: number } }
export type Action = { token: string; symbol: string; effectiveAt: number; blockNumber?: number | null; txHash?: string | null; oldMultiplier: string; newMultiplier: string; ratio: string; type: string; typeSource: string; status?: string; match?: string; scheduled: boolean; synthetic?: boolean }
export type FinalityLag = { blocks: number; sampledAt: number; available: boolean }
export type Desk = { head: Head | null; finality: Finality | null; finalityLag?: FinalityLag; oracle: Oracle; inFlight: Flight; actions: Action[]; actionsTotal: number; volume: { symbol: string; count: number; shares: number; usd: number }[]; volumeAvailable?: boolean; tokens: number; historic: boolean }
export type SeriesPoint = { t: number; count: number; usd: number; shares?: number }
export type Token = { address: string; symbol: string; name: string; status: string; multiplier: string; multiplierDecimal: string; pendingMultiplier?: string; feed?: string; feed247?: string; kind: string; logoUrl?: string; tradingCapabilities?: Record<string, { whole: string; fractional: string }> }
export type Holding = { token: string; symbol: string; balanceRaw: string; uiMultiplierDecimal: string; balanceUi: string; balanceUiDecimal: string; priceUsd: number | null; priceUpdatedAt: number | null; valueUsd: number | null }
export type Balances = { blockNumber: number; blockHash: string | null; holdings: Holding[]; totalValueUsd: number | null; totalValueUsdComplete: boolean; warnings: string[]; source: 'api' | 'rpc' }
export type WalletEvent = Action & { effectiveBlock: number; sharesBefore: number | null; sharesAfter: number | null; sharesGained: number | null; usdAtBlock: number | null }
export type Wallet = { balances: Balances; transfers: FlightRow[]; transfersSource?: string; events: WalletEvent[] }
export type Scenario = { id: string; name: string; description: string; param?: { name: string; default: number; min: number; max: number; step: number } }
export type Market = { marketId: string; symbol: string; token: string; loanToken: string; loanSymbol: string; oracle: string; lltv: number; creationBlock: number; borrowUsd?: number; supplyUsd?: number }
export type Protocols = { markets: Market[]; bySymbol: { symbol: string; markets: number; borrowUsd: number }[]; updatedAt: number; index?: { scanned: number; markets: number; borrowers: number; backfilling: boolean } }
export type Borrower = { user: string; collateralRaw: string; collateralShares: number; borrowAssets: number; ltvBefore: number; ltvAfter: number; liquidatableBefore: boolean; liquidatableAfter: boolean }
export type DrillResult = {
  id?: number; scenario: string; param: number; symbol: string; block: number; createdAt: number
  markets: { marketId: string; loanSymbol: string; lltv: number; oracle: string; priceBefore: string; priceAfter: string; priceChangePct: number; multiplierAware: boolean; reverted: boolean; behavior: 'adjusts' | 'halts' | 'misprices' | 'moves'; borrowers: Borrower[]; borrowersAtRiskAfter: number; borrowersAtRiskBefore: number; debtAtRiskUsd: number; collateralUsdBefore: number; collateralUsdAfter: number }[]
  notes: string[]; evidence: { oracle: string; reads: { address: string; label: string }[] }[]
  summary: { marketsTested: number; borrowersTested: number; newlyLiquidatable: number; debtAtRiskUsd: number; collateralValueLostUsd: number; worstMarket?: string }
}
export type Status = { chainId: number; rpc: string; wss: boolean; stockTokenApi: boolean; head: Head | null; finality: Finality | null; tokens: number }
export type TxLookup = { error?: string; receipt?: { transactionHash: string; blockNumber: string | number } | null; finality?: { stage?: string; batchNumber?: number | null; l1Confirmations?: number | null; l1BatchTx?: string | null; estimates?: { safeAt?: number | null; finalizedAt?: number | null }; warnings?: string[]; error?: string } | null; transfers?: FlightRow[] }
export type DrillHistoryRow = { id?: number; createdAt: number; scenario: string; target: string; block: number; summary: DrillResult['summary'] }
export type TokenInfo = { address: string; symbol: string; name: string; status: string; kind: string; multiplier: string; multiplierDecimal: string; pendingMultiplier: string | null; pendingEffectiveAt: number | null; feed: string | null; feed247: string | null; tradingCapabilities: Record<string, { whole: string; fractional: string }> | null; tradable: boolean }
export type TokenMarket = { marketId: string; loanToken: string; loanSymbol: string; lltv: number; oracle: string; creationBlock: number; borrowers: number; borrowUsd: number }
export type TokenPage = { token: TokenInfo; head: Head | null; feed: Feed | null; session: Session; inFlight: Flight; shareOfFlight: number | null; volume: { count: number; usd: number; shares: number }; hourTotalUsd: number; volumeAvailable: boolean; actions: Action[]; scheduled: Action | null; morpho: { markets: TokenMarket[]; borrowUsd: number; borrowers: number }; historic: boolean }
export type Listing = { symbol: string; name: string; address: string; status: string; kind: string; tradable: boolean; multiplier: string; pendingMultiplier: string | null; pendingEffectiveAt: number | null; feed: string | null; price: number | null; priceUpdatedAt: number | null; priceAgeSeconds: number | null; feedStatus: string; transfers: number; usd: number; morphoBorrowUsd: number; morphoMarkets: number }
export type Listings = { block: number | null; tokens: Listing[]; totals: { tokens: number; live: number; tradable: number; pending: number; collateralised: number; borrowUsd: number; volumeUsd: number }; volumeAvailable: boolean; historic: boolean }
