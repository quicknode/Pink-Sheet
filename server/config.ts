import 'dotenv/config'

export const config = {
  rpc: process.env.ROBINHOOD_RPC || '',
  wss: process.env.ROBINHOOD_WSS || '',
  port: Number(process.env.PORT || 8790),
  streamsSecret: process.env.STREAMS_SECRET || '',
  // when a Stream delivers transfers, the collector stops polling eth_getLogs
  streamsOnly: process.env.STREAMS_ONLY === '1',
  // transfers and tag samples older than this are pruned every hour; past editions beyond it are "not available"
  retentionDays: Math.max(1, Number(process.env.RETENTION_DAYS || 4)),
  // dev only: "SYMBOL:MINUTES" injects one synthetic scheduled corporate action, never persisted
  demoScheduled: parseDemo(process.env.DEMO_SCHEDULED),
  // set when a proxy (the Vercel middleware) fronts the API: /api then answers only requests carrying it in x-pinksheet-proxy,
  // and rate limits key on the visitor address the proxy reports in x-pinksheet-client-ip instead of the socket
  proxySecret: process.env.PINKSHEET_PROXY_SECRET || '',
  // authorises /api/logo/<SYM>?refresh (x-pinksheet-refresh-secret); refresh is refused while unset
  logoRefreshSecret: process.env.LOGO_REFRESH_SECRET || '',
  chainId: 4663,
  dbPath: process.env.DB_PATH || 'pinksheet.db',
  // contracts on Robinhood Chain mainnet
  morphoBlue: '0x9D53d5E3bd5E8d4Cbfa6DB1ca238AEA02E651010' as const,
  uniV4PoolManager: '0x8366a39cc670b4001a1121b8f6a443a643e40951' as const,
  usdg: '0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168' as const,
  weth: '0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73' as const,
  multicall3: '0xcA11bde05977b3631167028862bE2a173976CA11' as const,
  // ERC-7201 namespace base for robinhood.storage.ERC20Rebase (shared by every stock token implementation)
  scaledUiStorageBase: 0x395525728d1d6f4af44d273368682dd92b28e7464d750ef3212d3cb7f5959d00n,
}
if (!config.rpc) { console.error('ROBINHOOD_RPC is not set. Pink Sheet reads everything from one Quicknode Robinhood Chain Mainnet endpoint with the Stock Token API add-on; put its HTTP URL in .env (see .env.example).'); process.exit(1) }
if (config.streamsOnly && !config.streamsSecret) throw new Error('STREAMS_ONLY=1 requires STREAMS_SECRET: the webhook is the only transfer source in that mode and must be authenticated')

function parseDemo(v: string | undefined): { symbol: string; minutes: number } | null {
  const m = v?.match(/^([A-Za-z0-9.]{1,12}):(\d{1,5})$/); if (!m) return null
  return { symbol: m[1].toUpperCase(), minutes: Number(m[2]) }
}
