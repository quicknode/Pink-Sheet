import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { streamSSE } from 'hono/streaming'
import { serve } from '@hono/node-server'
import { isAddress, isHex, type Address, type Hex } from 'viem'
import { config } from './config.js'
import { startHeads, startFinalityTags, onHead, latestHead, finalityTags, blockAtTime, rpc, hexBlock, getBlock, setBlockAtPersistence, endpointHealth } from './rpc/client.js'
import { meta } from './store/db.js'
import { startRegistry, allTokens, tokenBySymbol, tokenByAddress, hasStockTokenApi, registryUpdatedAt } from './stock/registry.js'
import { getStockTokenBalances, getOracleHealth, getTransactionFinality, getCorporateActions } from './stock/api.js'
import { startFlight, inFlight, recent, transfersForTx, volume, priceCount, series, earliestTs, lastScannedBlock } from './modules/flight.js'
import { drill, listProtocols, scenarios, drillHistory } from './modules/drill.js'
import { walletEvents } from './modules/events.js'
import { walletTransfers, explorerApiAvailable } from './modules/explorer.js'
import { startMorphoIndex, indexProgress, ingestFromStream as morphoIngest } from './modules/morpho.js'
import { logoFor, logoSources, forgetLogo } from './modules/logos.js'
import { tokenPage, listings } from './modules/listings.js'
import { ingestFromStream as flightIngest } from './modules/flight.js'
import { startRetention, retentionInfo, lagAt, dbBytes } from './modules/retention.js'

const app = new Hono()
app.use('*', cors())

const bad = (c: any, msg: string, status = 400) => c.json({ error: msg }, status)
const blockTagParam = (s: string | undefined) => (!s || s === 'latest' || s === 'safe' || s === 'finalized') ? (s as any) ?? 'latest' : (/^\d+$/.test(s) ? hexBlock(Number(s)) : (s as Hex))

app.get('/api/status', (c) => c.json({
  chainId: config.chainId, rpc: config.usingDemoRpc ? 'docs-demo (no add-ons)' : 'configured', wss: !!config.wss,
  stockTokenApi: hasStockTokenApi(), explorerApi: explorerApiAvailable(), pricedTokens: priceCount(), morphoIndex: indexProgress(), endpoint: endpointHealth, head: latestHead(), finality: finalityTags(), tokens: allTokens().length, registryUpdatedAt: registryUpdatedAt(),
}))

/** Liveness for Docker and the box: 200 while the head is fresh, 503 otherwise. */
const startedAt = Date.now(); let streamsLastAt = 0
app.get('/api/health', (c) => {
  const head = latestHead(); const now = Math.floor(Date.now() / 1000)
  const headAge = head ? now - head.timestamp : null
  const scanned = lastScannedBlock(); const collectorLag = head && scanned ? head.number - scanned : null
  const ok = headAge != null && headAge < 120 && allTokens().length > 0
  return c.json({
    ok, uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
    head: head ? { number: head.number, ageSeconds: headAge } : null, finality: finalityTags(), collectorLagBlocks: collectorLag,
    db: { path: config.dbPath, bytes: dbBytes() }, retention: retentionInfo(), morphoIndex: indexProgress(),
    streams: { only: config.streamsOnly, lastDeliveryAt: streamsLastAt || null, delivering: streamsLastAt > 0 && Date.now() - streamsLastAt < 300_000 },
    stockTokenApi: hasStockTokenApi(), endpoint: endpointHealth,
  }, ok ? 200 : 503)
})

app.get('/api/tokens', (c) => c.json(allTokens().map((t) => ({ ...t, multiplier: t.multiplier.toString() }))))

app.get('/api/desk', async (c) => {
  const q = c.req.query('block'); const n = q && /^\d+$/.test(q) ? Number(q) : null
  const tag = blockTagParam(q)
  if (n == null) {
    const [oh, actions] = await Promise.all([getOracleHealth(tag), getCorporateActions({ limit: 500 })])
    const fl = inFlight(60)
    const t = finalityTags(); const h = latestHead()
    const finalityLag = t && h ? { blocks: h.number - t.finalized, sampledAt: Math.floor(t.at / 1000), available: true } : { blocks: 0, sampledAt: 0, available: false }
    return c.json({ head: h, finality: t, finalityLag, oracle: oh, inFlight: fl, actions: actions.actions.slice(0, 50), actionsTotal: actions.actions.length, volume: volume(3600), tokens: allTokens().length, historic: false })
  }
  // a past edition: head, tags, in-flight window, volume and actions all read relative to that block
  const [oh, actions, raw] = await Promise.all([getOracleHealth(tag), getCorporateActions({ limit: 500 }), getBlock(hexBlock(n))])
  const head = { number: n, hash: raw.hash, timestamp: Number(raw.timestamp) }
  const tags = finalityTags()
  const finality = tags ? { latest: n, safe: Math.min(tags.safe, n), finalized: Math.min(tags.finalized, n), at: tags.at } : null
  const fl = inFlight(60, n)
  const first = earliestTs(); const volumeAvailable = first != null && head.timestamp - 3600 >= first
  const past = actions.actions.filter((a) => a.effectiveAt <= head.timestamp)
  const finalityLag = lagAt(head.timestamp)
  return c.json({ head, finality, finalityLag, oracle: oh, inFlight: fl, actions: past.slice(0, 50), actionsTotal: past.length, volume: volumeAvailable ? volume(3600, head.timestamp) : [], volumeAvailable, tokens: allTokens().length, historic: true })
})

app.get('/api/flight', (c) => c.json(inFlight(Number(c.req.query('limit') ?? 200))))
app.get('/api/series', async (c) => {
  const q = c.req.query('block'); const n = q && /^\d+$/.test(q) ? Number(q) : null
  const minutes = Number(c.req.query('minutes') ?? 60)
  const sym = c.req.query('symbol'); const token = sym ? tokenBySymbol(sym)?.address : undefined
  if (sym && !token) return bad(c, `No listing for ${sym.toUpperCase()}`, 404)
  if (n == null) return c.json(series(minutes, undefined, token))
  const raw = await getBlock(hexBlock(n)); const end = Number(raw.timestamp); const first = earliestTs()
  if (first == null || end - minutes * 60 < first) return c.json({ available: false, points: [] })
  return c.json({ available: true, points: series(minutes, end, token) })
})
app.get('/api/token/:symbol', async (c) => {
  const q = c.req.query('block'); const n = q && /^\d+$/.test(q) ? Number(q) : null
  const sym = c.req.param('symbol'); if (!/^[A-Za-z0-9.]{1,12}$/.test(sym)) return bad(c, 'bad symbol')
  const p = tokenPage(sym, n); if (!p) return bad(c, `No listing for ${sym.toUpperCase()}`, 404)
  return c.json(await p)
})
app.get('/api/listings', async (c) => {
  const q = c.req.query('block'); const n = q && /^\d+$/.test(q) ? Number(q) : null
  return c.json(await listings(n))
})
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

app.get('/api/logo/:symbol', async (c) => {
  const sym = c.req.param('symbol'); if (!/^[A-Za-z0-9.]{1,12}$/.test(sym)) return bad(c, 'bad symbol')
  if (c.req.query('refresh') != null) forgetLogo(sym)
  const png = await logoFor(sym)
  if (!png) return c.body(null, 404, { 'cache-control': 'public, max-age=3600' })
  return c.body(new Uint8Array(png), 200, { 'content-type': 'image/png', 'cache-control': 'public, max-age=604800, immutable' })
})
app.get('/api/logos', (c) => c.json(logoSources()))

app.get('/api/block-at', async (c) => {
  const t = Number(c.req.query('t')); if (!t) return bad(c, 't (unix seconds) required')
  return c.json({ block: await blockAtTime(t) })
})

const blockCache = new Map<number, { number: number; hash: string; timestamp: number }>()
app.get('/api/block/:number', async (c) => {
  const n = Number(c.req.param('number')); if (!Number.isInteger(n) || n < 0) return bad(c, 'block number required')
  let b = blockCache.get(n)
  if (!b) { const raw = await getBlock(hexBlock(n)); b = { number: n, hash: raw.hash, timestamp: Number(raw.timestamp) }; blockCache.set(n, b) }
  return c.json(b)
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
  if (config.streamsSecret && c.req.header('x-pinksheet-secret') !== config.streamsSecret) return bad(c, 'bad secret', 401)
  const body = await c.req.json().catch(() => null)
  const payload = body?.data ?? body
  const items: any[] = Array.isArray(payload) ? payload : [payload]
  const logs: any[] = items.flatMap((x) => Array.isArray(x) ? x : (x?.logs ?? []))
  if (!logs.length) return c.json({ ok: true, logs: 0 })
  await flightIngest(logs); morphoIngest(logs); streamsLastAt = Date.now()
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
  console.log(`pink sheet server: rpc=${config.usingDemoRpc ? 'docs-demo' : 'configured endpoint'} wss=${config.wss ? 'yes' : 'no'}`)
  setBlockAtPersistence({ get: (t) => { const v = meta.get(`blockAt:${t}`); return v ? Number(v) : undefined }, set: (t, b) => meta.set(`blockAt:${t}`, String(b)) })
  await startRegistry()
  startHeads(); startFinalityTags(); startFlight(); startMorphoIndex(); startRetention()
  if (config.demoScheduled) console.log(`DEMO_SCHEDULED: synthetic ${config.demoScheduled.symbol} action in ${config.demoScheduled.minutes} min (dev only)`)
  console.log(`retention: ${config.retentionDays} days`)
  serve({ fetch: app.fetch, port: config.port }, (i) => console.log(`listening on http://localhost:${i.port}`))
}
main().catch((e) => { console.error(e); process.exit(1) })
