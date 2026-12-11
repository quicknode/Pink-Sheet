import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { streamSSE } from 'hono/streaming'
import { timingSafeEqual } from 'node:crypto'
import { isIP } from 'node:net'
import { z } from 'zod'
import { serve } from '@hono/node-server'
import { isAddress, isHex, type Address, type Hex } from 'viem'
import { config } from './config.js'
import { startHeads, startFinalityTags, onHead, latestHead, finalityTags, blockAtTime, rpc, hexBlock, getBlock, endpointHealth, CappedMap } from './rpc/client.js'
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
// the web is served same-origin (Vite proxy in dev, the Vercel middleware in production), so no CORS header is needed

const bad = (c: any, msg: string, status = 400) => c.json({ error: msg }, status)
/** Integer query/body value clamped into [min, max]; anything unparsable becomes `dflt`. */
const clampInt = (v: unknown, min: number, max: number, dflt: number) => { const n = typeof v === 'number' ? v : Number(String(v ?? '').trim()); return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.trunc(n))) : dflt }
const GENESIS_TS = 1_735_000_000   // before the chain's first block; timestamps earlier than this are rejected
/** A block number from a query string: a positive integer no higher than the head (+1 for a block in flight), else null. */
const blockParam = (q: string | undefined): number | null => {
  if (!q || !/^\d{1,12}$/.test(q)) return null
  const n = Number(q); const head = latestHead()?.number
  return n > 0 && (head == null || n <= head + 1) ? n : null
}
const blockTagParam = (s: string | undefined) => (!s || s === 'latest' || s === 'safe' || s === 'finalized') ? (s as any) ?? 'latest' : (/^\d+$/.test(s) ? hexBlock(blockParam(s) ?? latestHead()?.number ?? 0) : 'latest')
const SYMBOL_RE = /^[A-Za-z0-9.]{1,12}$/
/** A listed symbol or null. Nothing outside the registry reaches an RPC, a logo fetch or a drill. */
const listed = (s: string | undefined) => (s && SYMBOL_RE.test(s) ? tokenBySymbol(s) : undefined) ?? null

/** Constant-time check of a header against a configured secret; false when either is missing. */
const safeEq = (given: string | undefined, expected: string) => {
  if (!expected || !given) return false
  const a = Buffer.from(given), b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}
/** True when the request carries the proxy secret, i.e. it came through the Vercel middleware. */
const proxyOk = (c: any) => safeEq(c.req.header('x-pinksheet-proxy'), config.proxySecret)
const socketIp = (c: any): string => c.env?.incoming?.socket?.remoteAddress || 'local'
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])
/** The client address for rate limiting: the visitor address the authenticated proxy reports, otherwise the socket. */
const clientIp = (c: any): string => {
  if (proxyOk(c)) { const ip = c.req.header('x-pinksheet-client-ip') ?? ''; if (isIP(ip)) return ip }
  return socketIp(c)
}
/** Fixed-window per-client limiter: `max` hits per `windowMs`, keyed by clientIp. */
const limiter = (max: number, windowMs: number) => {
  const hits = new CappedMap<string, { n: number; until: number }>(5_000)
  return async (c: any, next: () => Promise<void>) => {
    const ip = clientIp(c)
    const now = Date.now(); let h = hits.get(ip)
    if (!h || h.until <= now) { h = { n: 0, until: now + windowMs }; hits.set(ip, h) }
    if (++h.n > max) return c.json({ error: 'too many requests, try again later' }, 429, { 'retry-after': String(Math.ceil((h.until - now) / 1000)) })
    await next()
  }
}

// With a proxy secret configured, /api answers only the proxy or loopback inside the container (the Docker health check).
app.use('/api/*', async (c, next) => {
  if (config.proxySecret && !proxyOk(c) && !LOOPBACK.has(socketIp(c))) return c.json({ error: 'forbidden' }, 403)
  await next()
})
// backstop for every API route, then a tighter limit on anything that reads the chain at an arbitrary past block
app.use('/api/*', limiter(600, 60_000))
const historic = limiter(120, 60_000)
app.use('/api/desk', (c, next) => (c.req.query('block') ? historic(c, next) : next()))
app.use('/api/series', (c, next) => (c.req.query('block') ? historic(c, next) : next()))
app.use('/api/token/*', (c, next) => (c.req.query('block') ? historic(c, next) : next()))
app.use('/api/listings', (c, next) => (c.req.query('block') ? historic(c, next) : next()))
app.use('/api/oracle', (c, next) => (c.req.query('block') ? historic(c, next) : next()))
app.use('/api/block/*', historic)
app.use('/api/tx/*', historic)

app.get('/api/status', (c) => c.json({
  chainId: config.chainId, rpc: 'configured', wss: !!config.wss,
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
    db: { bytes: dbBytes() }, retention: retentionInfo(), morphoIndex: indexProgress(),
    streams: { only: config.streamsOnly, lastDeliveryAt: streamsLastAt || null, delivering: streamsLastAt > 0 && Date.now() - streamsLastAt < 300_000 },
    stockTokenApi: hasStockTokenApi(), endpoint: endpointHealth,
  }, ok ? 200 : 503)
})

app.get('/api/tokens', (c) => c.json(allTokens().map((t) => ({ ...t, multiplier: t.multiplier.toString() }))))

app.get('/api/desk', async (c) => {
  const q = c.req.query('block'); const n = blockParam(q)
  if (q && n == null) return bad(c, 'block must be a positive integer at or below the head')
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

app.get('/api/flight', (c) => c.json(inFlight(clampInt(c.req.query('limit'), 1, 500, 200))))
app.get('/api/series', async (c) => {
  const q = c.req.query('block'); const n = blockParam(q)
  if (q && n == null) return bad(c, 'block must be a positive integer at or below the head')
  const minutes = clampInt(c.req.query('minutes'), 1, 1440, 60)
  const sym = c.req.query('symbol'); const token = sym ? listed(sym)?.address : undefined
  if (sym && !token) return bad(c, `No listing for ${sym.slice(0, 12).toUpperCase()}`, 404)
  if (n == null) return c.json(series(minutes, undefined, token))
  const raw = await getBlock(hexBlock(n)); const end = Number(raw.timestamp); const first = earliestTs()
  if (first == null || end - minutes * 60 < first) return c.json({ available: false, points: [] })
  return c.json({ available: true, points: series(minutes, end, token) })
})
app.get('/api/token/:symbol', async (c) => {
  const q = c.req.query('block'); const n = blockParam(q)
  if (q && n == null) return bad(c, 'block must be a positive integer at or below the head')
  const sym = c.req.param('symbol'); const t = listed(sym)
  if (!t) return bad(c, `No listing for ${sym.slice(0, 12).toUpperCase()}`, 404)
  const p = tokenPage(t.symbol, n); if (!p) return bad(c, `No listing for ${t.symbol}`, 404)
  return c.json(await p)
})
app.get('/api/listings', async (c) => {
  const q = c.req.query('block'); const n = blockParam(q)
  if (q && n == null) return bad(c, 'block must be a positive integer at or below the head')
  return c.json(await listings(n))
})
app.get('/api/flight/recent', (c) => c.json(recent(clampInt(c.req.query('limit'), 1, 500, 100))))
app.get('/api/tx/:hash', async (c) => {
  const h = c.req.param('hash') as Hex
  if (!isHex(h) || h.length !== 66) return bad(c, 'not a transaction hash')
  try {
    const [fin, receipt] = await Promise.all([getTransactionFinality(h).catch((e) => { console.error('tx finality', h, (e as Error).message); return { error: 'finality unavailable' } }), rpc<any>('eth_getTransactionReceipt', [h])])
    return c.json({ finality: fin, receipt, transfers: transfersForTx(h) })
  } catch (e) { console.error('tx lookup', h, (e as Error).message); return bad(c, 'the transaction could not be read', 500) }
})

app.get('/api/oracle', async (c) => {
  const q = c.req.query('block'); if (q && /^\d+$/.test(q) && blockParam(q) == null) return bad(c, 'block must be a positive integer at or below the head')
  return c.json(await getOracleHealth(blockTagParam(q)))
})
app.get('/api/actions', async (c) => {
  const cursor = c.req.query('cursor'); if (cursor != null && !/^[A-Za-z0-9+/=_-]{1,256}$/.test(cursor)) return bad(c, 'bad cursor')
  return c.json(await getCorporateActions({ limit: clampInt(c.req.query('limit'), 1, 500, 200), cursor }))
})

app.get('/api/wallet/:addr', limiter(60, 60_000), async (c) => {
  const a = c.req.param('addr') as Address
  if (!isAddress(a)) return bad(c, 'not an address')
  const q = c.req.query('block'); if (q && /^\d+$/.test(q) && blockParam(q) == null) return bad(c, 'block must be a positive integer at or below the head')
  const tag = blockTagParam(q)
  const [bal, ev, tr] = await Promise.all([getStockTokenBalances(a, tag, { includeZero: false }), walletEvents(a).catch((e) => { console.error('wallet events', a, e.stack ?? e.message); return [] }), walletTransfers(a)])
  return c.json({ balances: bal, transfers: tr.rows, transfersSource: tr.source, events: ev })
})

app.get('/api/logo/:symbol', async (c) => {
  const t = listed(c.req.param('symbol')); if (!t) return c.body(null, 404, { 'cache-control': 'public, max-age=3600' })
  // re-resolving a mark is an operator action (after editing the override map): it needs its own secret, refused while none is set
  if (c.req.query('refresh') != null) { if (!safeEq(c.req.header('x-pinksheet-refresh-secret'), config.logoRefreshSecret)) return bad(c, 'refresh needs the logo refresh secret', 403); forgetLogo(t.symbol) }
  const png = await logoFor(t.symbol)
  if (!png) return c.body(null, 404, { 'cache-control': 'public, max-age=3600' })
  return c.body(new Uint8Array(png), 200, { 'content-type': 'image/png', 'cache-control': 'public, max-age=604800, immutable' })
})
app.get('/api/logos', (c) => c.json(logoSources()))

app.get('/api/block-at', limiter(60, 60_000), async (c) => {
  const now = Math.floor(Date.now() / 1000)
  const t = clampInt(c.req.query('t'), 0, Number.MAX_SAFE_INTEGER, 0)
  if (t < GENESIS_TS || t > now + 60) return bad(c, 't must be a unix time between the chain launch and now')
  return c.json({ block: await blockAtTime(Math.min(t, now)) })
})

const blockCache = new CappedMap<number, { number: number; hash: string; timestamp: number }>(2_000)
app.get('/api/block/:number', async (c) => {
  const n = blockParam(c.req.param('number')); if (n == null) return bad(c, 'block must be a positive integer at or below the head')
  let b = blockCache.get(n)
  if (!b) { const raw = await getBlock(hexBlock(n)); b = { number: n, hash: raw.hash, timestamp: Number(raw.timestamp) }; blockCache.set(n, b) }
  return c.json(b)
})

app.get('/api/drill/protocols', async (c) => c.json(await listProtocols()))
app.get('/api/drill/scenarios', (c) => c.json(scenarios))
app.get('/api/drill/history', (c) => c.json(drillHistory()))
let drillsRunning = 0
const DRILL_CONCURRENCY = 2
const drillBody = z.object({ scenario: z.string().min(1).max(32), target: z.string().regex(SYMBOL_RE), param: z.number().finite().optional(), marketIds: z.array(z.string().regex(/^0x[0-9a-fA-F]{64}$/)).max(12).optional() })
app.post('/api/drill', limiter(6, 600_000), bodyLimit({ maxSize: 8 * 1024 }), async (c) => {
  const parsed = drillBody.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) return bad(c, 'scenario and target required')
  const body = parsed.data
  const sc = scenarios.find((s) => s.id === body.scenario); if (!sc) return bad(c, 'unknown scenario')
  const t = listed(body.target); if (!t) return bad(c, `No listing for ${body.target.toUpperCase()}`, 404)
  const param = sc.param ? clampInt(body.param ?? sc.param.default, sc.param.min, sc.param.max, sc.param.default) : 0
  if (drillsRunning >= DRILL_CONCURRENCY) return c.json({ error: 'the drill is busy, try again in a moment' }, 503, { 'retry-after': '15' })
  drillsRunning++
  try { return c.json(await drill({ scenario: sc.id, target: t.symbol, param, marketIds: body.marketIds as Hex[] | undefined })) }
  catch (e: any) { if (/^(no Morpho markets|the Morpho index|unknown)/.test(String(e?.message))) return bad(c, e.message, 409); console.error('drill failed', e.stack ?? e); return bad(c, 'the drill could not be run', 500) }
  finally { drillsRunning-- }
})

// Quicknode Streams delivery: logs filtered by scripts/streams-filter.js, posted here.
// Closed (404) unless STREAMS_SECRET is configured; the secret is compared in constant time; every log is validated before it is stored.
const secretOk = (given: string | undefined) => safeEq(given, config.streamsSecret)
const hex = (n: number) => z.string().regex(new RegExp(`^0x[0-9a-fA-F]{${n}}$`))
const hexOrInt = z.union([z.string().regex(/^0x[0-9a-fA-F]{1,16}$/), z.number().int().nonnegative()])
const streamLog = z.object({
  address: hex(40), topics: z.array(hex(64)).min(1).max(4), data: z.string().regex(/^0x([0-9a-fA-F]{2})*$/).max(4096),
  blockNumber: hexOrInt, logIndex: hexOrInt, transactionHash: hex(64), blockHash: hex(64).optional(), blockTimestamp: hexOrInt,
}).passthrough()
const num = (v: string | number) => (typeof v === 'number' ? v : Number(v))
// the filter emits { logs: [...] }; Streams may wrap it as { data: ... } or batch several; the raw dataset nests blocks -> transactions -> logs
class TooDeep extends Error {}
const logsOf = (x: unknown, depth = 0): unknown[] => {
  if (depth > 8) throw new TooDeep('payload nested too deeply')
  if (Array.isArray(x)) return x.flatMap((y) => logsOf(y, depth + 1))
  if (!x || typeof x !== 'object') return []
  const o = x as Record<string, unknown>
  if ('topics' in o) return [o]
  for (const k of ['data', 'logs', 'transactions', 'txs', 'blocks', 'receipts']) if (k in o) return logsOf(o[k], depth + 1)
  return []
}
app.post('/webhooks/streams', bodyLimit({ maxSize: 2 * 1024 * 1024 }), async (c) => {
  if (!config.streamsSecret) return c.body(null, 404)
  if (!secretOk(c.req.header('x-pinksheet-secret'))) return bad(c, 'bad secret', 401)
  const body = await c.req.json().catch(() => undefined)
  if (body === undefined) return bad(c, 'body must be JSON')
  let raw: unknown[]
  try { raw = logsOf(body) } catch (e) { return bad(c, e instanceof TooDeep ? e.message : 'invalid log payload') }
  if (raw.length > 20_000) return bad(c, 'too many logs in one delivery')
  const parsed = z.array(streamLog).safeParse(raw)
  if (!parsed.success) { console.error('streams: rejected delivery', parsed.error.issues[0]?.path.join('.'), parsed.error.issues[0]?.message); return bad(c, 'invalid log payload') }
  const logs = parsed.data
  // a delivery can only describe blocks that exist: anything above the head would send the collector fetching headers that are not there
  const head = latestHead()?.number ?? Infinity
  if (logs.some((l) => num(l.blockNumber) > head + 1)) return bad(c, 'log block is above the current head')
  if (!logs.length) return c.json({ ok: true, received: 0, stored: 0 })
  let stored = 0
  try { stored = await flightIngest(logs); morphoIngest(logs); streamsLastAt = Date.now() }
  catch (e) { console.error('streams: ingest failed', (e as Error).message); return bad(c, 'ingest failed', 500) }
  return c.json({ ok: true, received: logs.length, stored })
})

// live stream: heads, finality tags, new transfers
let sseOpen = 0
const SSE_MAX = 200
app.get('/api/stream', (c) => {
  if (sseOpen >= SSE_MAX) return c.json({ error: 'too many live connections' }, 503, { 'retry-after': '30' })
  sseOpen++
  return streamSSE(c, async (stream) => {
  let lastCount = -1
  const send = (event: string, data: unknown) => stream.writeSSE({ event, data: JSON.stringify(data) })
  const off = onHead((h) => { send('head', { head: h, finality: finalityTags() }) })
  const iv = setInterval(() => { const f = inFlight(40); if (f.count !== lastCount) { lastCount = f.count; send('flight', f) } }, 2000)
  await send('hello', { head: latestHead(), finality: finalityTags(), stockTokenApi: hasStockTokenApi(), endpoint: endpointHealth })
  let closed = false
  const close = () => { if (closed) return; closed = true; sseOpen--; off(); clearInterval(iv) }
  stream.onAbort(close)
  try { while (true) { await stream.sleep(15000); await send('ping', Date.now()) } } finally { close() }
  })
})

async function main() {
  console.log(`pink sheet server: rpc=configured endpoint wss=${config.wss ? 'yes' : 'no'}`)
  await startRegistry()
  startHeads(); startFinalityTags(); startFlight(); startMorphoIndex(); startRetention()
  if (config.demoScheduled) console.log(`DEMO_SCHEDULED: synthetic ${config.demoScheduled.symbol} action in ${config.demoScheduled.minutes} min (dev only)`)
  console.log(`retention: ${config.retentionDays} days`)
  serve({ fetch: app.fetch, port: config.port }, (i) => console.log(`listening on http://localhost:${i.port}`))
}
main().catch((e) => { console.error(e); process.exit(1) })
