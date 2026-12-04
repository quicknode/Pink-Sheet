/**
 * Morpho Blue index built from the chain through the Quicknode endpoint (no third-party API):
 * CreateMarket gives every market, Borrow gives every borrower. Positions are then read live with position().
 * Backfills from the Morpho deployment block in 10k-block ranges, batched; then follows the head.
 */
import { parseAbiItem, decodeEventLog, type Address, type Hex } from 'viem'
import { config } from '../config.js'
import { rpc, rpcBatch, hexBlock, onHead } from '../rpc/client.js'
import { tokenByAddress } from '../stock/registry.js'
import { db, meta } from '../store/db.js'

const MORPHO_DEPLOY_BLOCK = 286
const createMarket = parseAbiItem('event CreateMarket(bytes32 indexed id, (address loanToken, address collateralToken, address oracle, address irm, uint256 lltv) marketParams)')
const borrow = parseAbiItem('event Borrow(bytes32 indexed id, address caller, address indexed onBehalf, address indexed receiver, uint256 assets, uint256 shares)')
const TOPIC_CREATE = '0xac4b2400f169220b0c0afdde7a0b32e775ba727ea1cb30b35f935cdaab8683ac'
const TOPIC_BORROW = '0x570954540bed6b1304a87dfe815a5eda4a648f7097a16240dcd85c9b5fd42a43'

db.exec(`
  create table if not exists morpho_markets (marketId text primary key, loanToken text not null, collateralToken text not null, oracle text not null, irm text not null, lltv text not null, block integer not null);
  create table if not exists morpho_borrowers (marketId text not null, user text not null, lastBlock integer not null, primary key (marketId, user));
  create index if not exists morpho_borrowers_market on morpho_borrowers(marketId);
`)
const insMarket = db.prepare('insert or ignore into morpho_markets(marketId, loanToken, collateralToken, oracle, irm, lltv, block) values (?,?,?,?,?,?,?)')
const insBorrower = db.prepare('insert into morpho_borrowers(marketId, user, lastBlock) values (?,?,?) on conflict(marketId, user) do update set lastBlock = excluded.lastBlock')

export type IndexedMarket = { marketId: Hex; loanToken: Address; collateralToken: Address; oracle: Address; irm: Address; lltv: number; block: number }
export const indexedMarkets = (): IndexedMarket[] => (db.prepare('select * from morpho_markets order by block').all() as any[]).map((r) => ({ ...r, lltv: Number(BigInt(r.lltv)) / 1e18 }))
export const stockMarkets = () => indexedMarkets().filter((m) => tokenByAddress(m.collateralToken))
export const borrowersOf = (marketId: Hex): Address[] => (db.prepare('select user from morpho_borrowers where marketId = ? order by lastBlock desc').all(marketId) as any[]).map((r) => r.user)
export const indexProgress = () => ({ scanned: Number(meta.get('morpho.lastScanned') ?? 0), markets: (db.prepare('select count(*) as n from morpho_markets').get() as any).n, borrowers: (db.prepare('select count(*) as n from morpho_borrowers').get() as any).n, backfilling })

let backfilling = false
let lastScanned = Number(meta.get('morpho.lastScanned') ?? 0)

function ingest(logs: any[]) {
  const tx = db.prepare('begin'); const commit = db.prepare('commit'); tx.run()
  for (const l of logs) {
    try {
      if (l.topics[0] === TOPIC_CREATE) {
        const { args } = decodeEventLog({ abi: [createMarket], data: l.data, topics: l.topics }) as any
        const p = args.marketParams
        insMarket.run(args.id, p.loanToken, p.collateralToken, p.oracle, p.irm, p.lltv.toString(), Number(l.blockNumber))
      } else if (l.topics[0] === TOPIC_BORROW) {
        const { args } = decodeEventLog({ abi: [borrow], data: l.data, topics: l.topics }) as any
        insBorrower.run(args.id, args.onBehalf, Number(l.blockNumber))
      }
    } catch (e) { /* skip undecodable */ }
  }
  commit.run()
}

/** Scan [from, to] in 10k-block ranges, several ranges per JSON-RPC batch. */
async function scanRange(from: number, to: number, perBatch = 10) {
  for (let start = from; start <= to; start += 10_000 * perBatch) {
    const ranges: { from: number; to: number }[] = []
    for (let k = 0; k < perBatch && start + k * 10_000 <= to; k++) ranges.push({ from: start + k * 10_000, to: Math.min(to, start + (k + 1) * 10_000 - 1) })
    const res = await rpcBatch<any[]>(ranges.map((r) => ({ method: 'eth_getLogs', params: [{ address: config.morphoBlue, topics: [[TOPIC_CREATE, TOPIC_BORROW]], fromBlock: hexBlock(r.from), toBlock: hexBlock(r.to) }] })))
    res.forEach((logs, i) => { if (logs) ingest(logs); else console.error(`morpho: range ${ranges[i].from}..${ranges[i].to} failed, will retry on next pass`) })
    const done = ranges[ranges.length - 1].to
    if (res.every((r) => r)) { lastScanned = done; meta.set('morpho.lastScanned', String(done)) } else break
  }
}

/** Accept logs delivered by a Quicknode Stream (same shape as eth_getLogs entries). */
export const ingestFromStream = (logs: any[]) => ingest(logs.filter((l) => l.address?.toLowerCase() === config.morphoBlue.toLowerCase()))

export function startMorphoIndex() {
  let busy = false
  const run = async (head: number) => {
    if (busy) return; busy = true
    try {
      if (lastScanned < MORPHO_DEPLOY_BLOCK) lastScanned = MORPHO_DEPLOY_BLOCK - 1
      if (head - lastScanned > 100_000 && !backfilling) { backfilling = true; console.log(`morpho: backfilling ${lastScanned + 1}..${head} (${((head - lastScanned) / 10_000).toFixed(0)} ranges)`) }
      while (lastScanned < head) { const before = lastScanned; await scanRange(lastScanned + 1, head, config.usingDemoRpc ? 2 : 10); if (lastScanned === before) break }
      if (backfilling && head - lastScanned < 20_000) { backfilling = false; console.log(`morpho: index ready, ${indexProgress().markets} markets, ${indexProgress().borrowers} borrowers`) }
    } catch (e) { console.error('morpho index', (e as Error).message) }
    finally { busy = false }
  }
  onHead((h) => { run(h.number) })
}
