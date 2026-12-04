import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { streamSSE } from 'hono/streaming'
import { serve } from '@hono/node-server'
import { isAddress, isHex, type Address, type Hex } from 'viem'
import { config } from './config.js'
import { startHeads, startFinalityTags, onHead, latestHead, finalityTags, blockAtTime, rpc, hexBlock, setBlockAtPersistence, endpointHealth } from './rpc/client.js'
import { meta } from './store/db.js'
import { startRegistry, allTokens, tokenBySymbol, tokenByAddress, hasStockTokenApi, registryUpdatedAt } from './stock/registry.js'
import { getStockTokenBalances, getOracleHealth, getTransactionFinality, getCorporateActions } from './stock/api.js'
import { startFlight, inFlight, recent, transfersForTx, volume, priceCount, series } from './modules/flight.js'
import { drill, listProtocols, scenarios, drillHistory } from './modules/drill.js'
import { walletEvents } from './modules/events.js'
import { walletTransfers, explorerApiAvailable } from './modules/explorer.js'
import { startMorphoIndex, indexProgress, ingestFromStream as morphoIngest } from './modules/morpho.js'
import { ingestFromStream as flightIngest } from './modules/flight.js'

const app = new Hono()
app.use('*', cors())

const bad = (c: any, msg: string, status = 400) => c.json({ error: msg }, status)
const blockTagParam = (s: string | undefined) => (!s || s === 'latest' || s === 'safe' || s === 'finalized') ? (s as any) ?? 'latest' : (/^\d+$/.test(s) ? hexBlock(Number(s)) : (s as Hex))

app.get('/api/status', (c) => c.json({
  chainId: config.chainId, rpc: config.usingDemoRpc ? 'docs-demo (no add-ons)' : 'configured', wss: !!config.wss,
  stockTokenApi: hasStockTokenApi(), explorerApi: explorerApiAvailable(), pricedTokens: priceCount(), morphoIndex: indexProgress(), endpoint: endpointHealth, head: latestHead(), finality: finalityTags(), tokens: allTokens().length, registryUpdatedAt: registryUpdatedAt(),
}))

app.get('/api/tokens', (c) => c.json(allTokens().map((t) => ({ ...t, multiplier: t.multiplier.toString() }))))

app.get('/api/desk', async (c) => {
  const tag = blockTagParam(c.req.query('block'))
  const [oh, actions] = await Promise.all([getOracleHealth(tag), getCorporateActions({ limit: 50 })])
  const fl = inFlight(60)
  const head = latestHead(); const tags = finalityTags()
  return c.json({
    head, finality: tags, oracle: oh, inFlight: { valueUsd: fl.valueUsd, count: fl.count, lagBlocks: fl.lagBlocks, rows: fl.rows },
    actions: actions.actions, volume: volume(3600), tokens: allTokens().length,
  })
})

app.get('/api/flight', (c) => c.json(inFlight(Number(c.req.query('limit') ?? 200))))
app.get('/api/series', (c) => c.json(series(Number(c.req.query('minutes') ?? 60))))
app.get('/api/flight/recent', (c) => c.json(recent(Number(c.req.query('limit') ?? 100))))
app.get('/api/tx/:hash', async (c) => {
  const h = c.req.param('hash') as Hex
  if (!isHex(h) || h.length !== 66) return bad(c, 'not a transaction hash')
  const [fin, receipt] = await Promise.all([getTransactionFinality(h).catch((e) => ({ error: e.message })), rpc<any>('eth_getTransactionReceipt', [h])])
  return c.json({ finality: fin, receipt, transfers: transfersForTx(h) })
})

app.get('/api/oracle', async (c) => c.json(await getOracleHealth(blockTagParam(c.req.query('block')))))
app.get('/api/actions', async (c) => c.json(await getCorporateActions({ limit: Number(c.req.query('limit') ?? 200), cursor: c.req.query('cursor') })))

app.get('/api/wallet/:addr', async (c) => {
  const a = c.req.param('addr') as Address
  if (!isAddress(a)) return bad(c, 'not an address')
  const tag = blockTagParam(c.req.query('block'))
  const [bal, ev, tr] = await Promise.all([getStockTokenBalances(a, tag, { includeZero: false }), walletEvents(a).catch((e) => { console.error('wallet events', a, e.stack ?? e.message); return [] }), walletTransfers(a)])
  return c.json({ balances: bal, transfers: tr.rows, transfersSource: tr.source, events: ev })
})

app.get('/api/block-at', async (c) => {
  const t = Number(c.req.query('t')); if (!t) return bad(c, 't (unix seconds) required')
  return c.json({ block: await blockAtTime(t) })
})

app.get('/api/drill/protocols', async (c) => c.json(await listProtocols()))
app.get('/api/drill/scenarios', (c) => c.json(scenarios))
app.get('/api/drill/history', (c) => c.json(drillHistory()))
app.post('/api/drill', async (c) => {
  const body = await c.req.json().catch(() => null)
  if (!body?.scenario || !body?.target) return bad(c, 'scenario and target required')
  try { return c.json(await drill(body)) } catch (e: any) { console.error('drill failed', e.stack ?? e); return bad(c, e.message, 500) }
})

// Quicknode Streams delivery: logs filtered by scripts/streams-filter.js, posted here
app.post('/webhooks/streams', async (c) => {
  if (config.streamsSecret && c.req.header('x-nottingham-secret') !== config.streamsSecret) return bad(c, 'bad secret', 401)
  const body = await c.req.json().catch(() => null)
  const payload = body?.data ?? body
  const items: any[] = Array.isArray(payload) ? payload : [payload]
  const logs: any[] = items.flatMap((x) => Array.isArray(x) ? x : (x?.logs ?? []))
  if (!logs.length) return c.json({ ok: true, logs: 0 })
  await flightIngest(logs); morphoIngest(logs)
  return c.json({ ok: true, logs: logs.length })
})

// live stream: heads, finality tags, new transfers
app.get('/api/stream', (c) => streamSSE(c, async (stream) => {
  let lastCount = -1
  const send = (event: string, data: unknown) => stream.writeSSE({ event, data: JSON.stringify(data) })
  const off = onHead((h) => { send('head', { head: h, finality: finalityTags() }) })
  const iv = setInterval(() => { const f = inFlight(40); if (f.count !== lastCount) { lastCount = f.count; send('flight', f) } }, 2000)
  await send('hello', { head: latestHead(), finality: finalityTags(), stockTokenApi: hasStockTokenApi(), endpoint: endpointHealth })
  stream.onAbort(() => { off(); clearInterval(iv) })
  while (true) { await stream.sleep(15000); await send('ping', Date.now()) }
}))

async function main() {
  console.log(`nottingham server: rpc=${config.usingDemoRpc ? 'docs-demo' : 'configured endpoint'} wss=${config.wss ? 'yes' : 'no'}`)
  setBlockAtPersistence({ get: (t) => { const v = meta.get(`blockAt:${t}`); return v ? Number(v) : undefined }, set: (t, b) => meta.set(`blockAt:${t}`, String(b)) })
  await startRegistry()
  startHeads(); startFinalityTags(); startFlight(); startMorphoIndex()
  serve({ fetch: app.fetch, port: config.port }, (i) => console.log(`listening on http://localhost:${i.port}`))
}
main().catch((e) => { console.error(e); process.exit(1) })
