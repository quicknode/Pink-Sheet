import 'dotenv/config'

const DEMO_RPC = 'https://docs-demo.robinhood-mainnet.quiknode.pro/'

export const config = {
  rpc: process.env.ROBINHOOD_RPC || DEMO_RPC,
  wss: process.env.ROBINHOOD_WSS || '',
  port: Number(process.env.PORT || 8790),
  streamsSecret: process.env.STREAMS_SECRET || '',
  // when a Stream delivers transfers, the collector stops polling eth_getLogs
  streamsOnly: process.env.STREAMS_ONLY === '1',
  chainId: 4663,
  dbPath: process.env.DB_PATH || 'nottingham.db',
  // contracts on Robinhood Chain mainnet
  morphoBlue: '0x9D53d5E3bd5E8d4Cbfa6DB1ca238AEA02E651010' as const,
  uniV4PoolManager: '0x8366a39cc670b4001a1121b8f6a443a643e40951' as const,
  usdg: '0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168' as const,
  weth: '0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73' as const,
  multicall3: '0xcA11bde05977b3631167028862bE2a173976CA11' as const,
  // ERC-7201 namespace base for robinhood.storage.ERC20Rebase (shared by every stock token implementation)
  scaledUiStorageBase: 0x395525728d1d6f4af44d273368682dd92b28e7464d750ef3212d3cb7f5959d00n,
  robinhoodAssetsApi: 'https://api.robinhood.com/rhj/assets',
  chainlinkFeedsJson: 'https://reference-data-directory.vercel.app/feeds-robinhood-mainnet.json',
  morphoGraphql: 'https://api.morpho.org/graphql',
  usingDemoRpc: !process.env.ROBINHOOD_RPC,
  // Robinhood's public RPC, used only as a secondary source for historical block headers when the primary is a shared endpoint
  publicRpc: 'https://rpc.mainnet.chain.robinhood.com',
}
