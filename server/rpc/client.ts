import { createPublicClient, http, defineChain, type Hex, type Address } from 'viem'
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
export async function rpc<T = unknown>(method: string, params: unknown[] = []): Promise<T> {
  let lastErr: any = null
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(config.rpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })
    const body = (await res.json().catch(() => ({ error: { code: -1, message: `bad response ${res.status}` } }))) as { result?: T; error?: { code: number; message: string; data?: unknown } }
    if (!body.error) return body.result as T
    lastErr = Object.assign(new Error(body.error.message), { code: body.error.code, data: body.error.data })
    const transient = res.status === 429 || /limit|rate|too many|timeout|busy/i.test(body.error.message)
    if (!transient) throw lastErr
    await new Promise((r) => setTimeout(r, 400 * (attempt + 1)))
  }
  throw lastErr
}

/** JSON-RPC batch: one HTTP request, results in order (null where a call errored). */
export async function rpcBatch<T = unknown>(calls: { method: string; params: unknown[] }[]): Promise<(T | null)[]> {
  if (!calls.length) return []
  const res = await fetch(config.rpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(calls.map((c, i) => ({ jsonrpc: '2.0', id: i, method: c.method, params: c.params }))) })
  const body = (await res.json()) as any
  if (!Array.isArray(body)) throw new Error(body?.error?.message ?? 'batch failed')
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
    setTimeout(poll, config.wss ? 5000 : 500)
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
    setTimeout(tick, 4000)
  }
  tick()
}

/** Binary search the block whose timestamp is the last one <= t. */
const tsCache = new Map<number, number>()
export async function blockTimestamp(n: number): Promise<number> {
  const c = tsCache.get(n); if (c) return c
  const b = await getBlock(hexBlock(n))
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
