import { createPublicClient, http, defineChain, parseAbi, encodeFunctionData, decodeFunctionResult, type Hex, type Address } from 'viem'
import WebSocket from 'ws'
import { config } from '../config.js'

export const robinhoodChain = defineChain({
  id: config.chainId,
  name: 'Robinhood Chain',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: [config.rpc] } },
  contracts: { multicall3: { address: config.multicall3 } },
})

export const client = createPublicClient({ chain: robinhoodChain, transport: http(config.rpc, { batch: true, timeout: 30_000 }) })

/** Raw JSON-RPC for methods viem does not type (qn_*, eth_simulateV1, debug_*). */
export let endpointHealth: { ok: boolean; message: string; at: number } = { ok: true, message: '', at: 0 }

// Shared endpoints (the docs demo) allow 5 requests/second; pace requests so retries are the exception.
const PACE_MS = config.usingDemoRpc ? 230 : 0
let nextSlot = 0
async function pace() {
  if (!PACE_MS) return
  const now = Date.now(); const at = Math.max(now, nextSlot); nextSlot = at + PACE_MS
  if (at > now) await new Promise((r) => setTimeout(r, at - now))
}

export async function rpc<T = unknown>(method: string, params: unknown[] | Record<string, unknown> = []): Promise<T> {
  let lastErr: any = null
  for (let attempt = 0; attempt < 6; attempt++) {
    await pace()
    const res = await fetch(config.rpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })
    const body = (await res.json().catch(() => ({ error: { code: -1, message: `bad response ${res.status}` } }))) as any
    // Quicknode's rate-limit reply is a bare { code, message } with no "error" wrapper
    const err = body?.error ?? (body && typeof body.code === 'number' && body.message && !('result' in body) ? { code: body.code, message: body.message } : null)
    if (!err) { if (!endpointHealth.ok) endpointHealth = { ok: true, message: '', at: Date.now() }; return body.result as T }
    lastErr = Object.assign(new Error(err.message), { code: err.code, data: err.data })
    if (err.code === -32003 || /daily request limit/i.test(err.message)) { endpointHealth = { ok: false, message: 'endpoint daily request limit reached', at: Date.now() }; throw lastErr }
    const transient = res.status === 429 || err.code === -32007 || /limit|rate|too many|timeout|busy/i.test(err.message)
    if (!transient) throw lastErr
    await new Promise((r) => setTimeout(r, 500 * (attempt + 1)))
  }
  throw lastErr
}

/** JSON-RPC batch: one HTTP request, results in order (null where a call errored). */
export async function rpcBatch<T = unknown>(calls: { method: string; params: unknown[] }[]): Promise<(T | null)[]> {
  if (!calls.length) return []
  let body: any = null
  for (let attempt = 0; attempt < 6; attempt++) {
    await pace()
    const res = await fetch(config.rpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(calls.map((c, i) => ({ jsonrpc: '2.0', id: i, method: c.method, params: c.params }))) })
    body = await res.json().catch(() => null)
    if (Array.isArray(body)) break
    const msg = body?.error?.message ?? body?.message ?? 'batch failed'
    if (!(res.status === 429 || body?.code === -32007 || /limit|rate/i.test(msg))) throw new Error(msg)
    await new Promise((r) => setTimeout(r, 500 * (attempt + 1)))
  }
  if (!Array.isArray(body)) throw new Error('batch failed after retries')
  const out: (T | null)[] = new Array(calls.length).fill(null)
  for (const b of body) if (typeof b.id === 'number' && !b.error) out[b.id] = b.result
  return out
}

export class RpcError extends Error {
  code?: number
}

export type BlockTag = 'latest' | 'safe' | 'finalized' | Hex

export const hexBlock = (n: number | bigint) => `0x${BigInt(n).toString(16)}` as Hex


/** eth_getBlockByNumber with retries on null results (shared endpoints drop responses under load). */
export async function getBlock(tag: BlockTag | string): Promise<any> {
  let b: any = null
  for (let attempt = 0; attempt < 4 && !b; attempt++) {
    b = await rpc<any>('eth_getBlockByNumber', [tag, false]).catch(() => null)
    if (!b) await new Promise((r) => setTimeout(r, 300 * (attempt + 1)))
  }
  if (!b) throw new Error(`block ${tag} unavailable`)
  return b
}

// ---- head subscription ----------------------------------------------------

export type Head = { number: number; hash: Hex; timestamp: number; l1BlockNumber?: number }
type Listener = (h: Head) => void

const listeners = new Set<Listener>()
let latest: Head | null = null
export const onHead = (fn: Listener) => { listeners.add(fn); return () => listeners.delete(fn) }
export const latestHead = () => latest

function emit(h: Head) {
  if (latest && h.number <= latest.number) return
  latest = h
  for (const fn of listeners) { try { fn(h) } catch (e) { console.error('head listener', e) } }
}

function parseHeader(b: any): Head {
  return { number: Number(b.number), hash: b.hash, timestamp: Number(b.timestamp), l1BlockNumber: b.l1BlockNumber ? Number(b.l1BlockNumber) : undefined }
}

/** Subscribe to newHeads over WSS when configured, otherwise poll the head every 500 ms. */
export function startHeads() {
  if (config.wss) {
    let ws: WebSocket | null = null
    const connect = () => {
      ws = new WebSocket(config.wss)
      ws.on('open', () => ws!.send(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_subscribe', params: ['newHeads'] })))
      ws.on('message', (raw) => {
        const m = JSON.parse(raw.toString())
        if (m.method === 'eth_subscription' && m.params?.result) emit(parseHeader(m.params.result))
      })
      ws.on('close', () => setTimeout(connect, 2000))
      ws.on('error', (e) => { console.error('wss', e.message); ws?.close() })
    }
    connect()
  }
  const poll = async () => {
    try {
      const b = await rpc<any>('eth_getBlockByNumber', ['latest', false])
      if (b) emit(parseHeader(b))
    } catch (e) { /* transient */ }
    setTimeout(poll, config.wss ? 5000 : (config.usingDemoRpc ? 2500 : 500))
  }
  poll()
}

/** Block numbers behind the safe and finalized tags, refreshed every few seconds. */
export type FinalityTags = { latest: number; safe: number; finalized: number; at: number }
let tags: FinalityTags | null = null
export const finalityTags = () => tags
export function startFinalityTags() {
  const tick = async () => {
    try {
      const [l, s, f] = await Promise.all([
        rpc<any>('eth_getBlockByNumber', ['latest', false]),
        rpc<any>('eth_getBlockByNumber', ['safe', false]),
        rpc<any>('eth_getBlockByNumber', ['finalized', false]),
      ])
      if (l && s && f) tags = { latest: Number(l.number), safe: Number(s.number), finalized: Number(f.number), at: Date.now() }
    } catch (e) { console.error('finality tags', (e as Error).message) }
    setTimeout(tick, config.usingDemoRpc ? 12000 : 4000)
  }
  tick()
}

/** Binary search the block whose timestamp is the last one <= t. */
const tsCache = new Map<number, number>()
export async function blockTimestamp(n: number): Promise<number> {
  const c = tsCache.get(n); if (c) return c
  let b: any = null
  if (config.usingDemoRpc) {
    // keep the shared endpoint's budget for state reads; headers can come from the public node
    const res = await fetch(config.publicRpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_getBlockByNumber', params: [hexBlock(n), false] }) }).then((r) => r.json()).catch(() => null)
    b = res?.result ?? null
  }
  if (!b) b = await getBlock(hexBlock(n))
  const t = Number(b.timestamp); tsCache.set(n, t); return t
}
const blockAtCache = new Map<number, number>()
let persist: { get: (t: number) => number | undefined; set: (t: number, b: number) => void } | null = null
export const setBlockAtPersistence = (p: typeof persist) => { persist = p }
export async function blockAtTime(t: number): Promise<number> {
  const cached = blockAtCache.get(t) ?? persist?.get(t)
  if (cached) return cached
  const b = await blockAtTimeUncached(t)
  blockAtCache.set(t, b); persist?.set(t, b)
  return b
}
/** First block whose timestamp is >= t. Robinhood Chain mints ~10 blocks per second, so several blocks share a timestamp;
 *  a multiplier that becomes effective at t applies from this block on, and the block before it still reports the old value. */
export async function firstBlockAtOrAfter(t: number): Promise<number> {
  const key = -t   // separate cache namespace from blockAtTime
  const cached = blockAtCache.get(key) ?? persist?.get(key)
  if (cached) return cached
  const last = await blockAtTime(t)          // last block with ts <= t
  let b = last
  while (b > 1 && (await blockTimestamp(b - 1)) >= t) b--
  if ((await blockTimestamp(b)) < t) b = last + 1
  blockAtCache.set(key, b); persist?.set(key, b)
  return b
}

async function blockAtTimeUncached(t: number): Promise<number> {
  const head = latest ?? parseHeader(await getBlock('latest'))
  if (t >= head.timestamp) return head.number
  // ~10 blocks per second; start with a generous bracket
  let hi = head.number
  let lo = Math.max(1, head.number - Math.ceil((head.timestamp - t) * 12) - 10_000)
  while (lo > 1 && (await blockTimestamp(lo)) > t) lo = Math.max(1, lo - 2_000_000)
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if ((await blockTimestamp(mid)) <= t) lo = mid; else hi = mid - 1
  }
  return lo
}

export type { Address, Hex }

/** One Multicall3 aggregate3 read at a block tag (works at archive heights on eth_call, cheaper than eth_simulateV1 for many reads). */
const multicallAbi = parseAbi(['function aggregate3((address target, bool allowFailure, bytes callData)[] calls) view returns ((bool success, bytes returnData)[] returnData)'])
export async function multicallAt(calls: { to: Address; data: Hex }[], tag: BlockTag, chunk = 48): Promise<{ success: boolean; returnData: Hex }[]> {
  if (!calls.length) return []
  const groups: typeof calls[] = []; for (let i = 0; i < calls.length; i += chunk) groups.push(calls.slice(i, i + chunk))
  const parts = await Promise.all(groups.map(async (g) => {
    const data = encodeFunctionData({ abi: multicallAbi, functionName: 'aggregate3', args: [g.map((c) => ({ target: c.to, allowFailure: true, callData: c.data }))] })
    const out = await rpc<Hex>('eth_call', [{ to: config.multicall3, data }, tag])
    return decodeFunctionResult({ abi: multicallAbi, functionName: 'aggregate3', data: out }) as { success: boolean; returnData: Hex }[]
  }))
  return parts.flat()
}
