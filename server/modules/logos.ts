import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, basename } from 'node:path'
import sharp from 'sharp'
import { domains, skipTicker, urls } from '../stock/logo-overrides.js'

/** Company marks: resolved once per symbol from a source chain, normalised to a 64px PNG with a transparent background
 *  and dark glyphs, and cached on disk. Marks drawn on an opaque square (white, dark or brand colour) are keyed out so
 *  nothing prints as a filled block on the paper. */
const dir = 'data/logos'
mkdirSync(dir, { recursive: true })
const indexPath = join(dir, 'index.json')
type Entry = { source: string; at: number } | { source: 'none'; at: number }
const index: Record<string, Entry> = existsSync(indexPath) ? JSON.parse(readFileSync(indexPath, 'utf8')) : {}
const saveIndex = () => writeFileSync(indexPath, JSON.stringify(index, null, 1))
const pending = new Map<string, Promise<Buffer | null>>()
const SIZE = 64
const RETRY_MS = 6 * 3600 * 1000

const MAX_BYTES = 1024 * 1024
/** Read a response body with a running byte cap, so a chunked or lying Content-Length cannot buffer more than 1 MB. */
const readCapped = async (r: Response): Promise<Buffer | null> => {
  if (!r.body) return null
  const reader = r.body.getReader(); const chunks: Uint8Array[] = []; let total = 0
  for (;;) {
    const { done, value } = await reader.read(); if (done) break
    total += value.byteLength; if (total > MAX_BYTES) { await reader.cancel().catch(() => {}); return null }
    chunks.push(value)
  }
  return Buffer.concat(chunks)
}
/** Fetch one candidate image: no redirects (a source may not send us to another host), capped at 1 MB while streaming,
 *  with a timeout. The format is decided by sharp's own metadata read: SVG is accepted only when `allowSvg` (the curated
 *  override list), never from the ticker or favicon services, so untrusted vector input never reaches librsvg. */
export const fetchImage = async (url: string, allowSvg: boolean) => {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(12000), redirect: 'error', headers: { accept: 'image/*', 'user-agent': 'PinkSheet/1.0 (company mark fetch)' } })
    if (!r.ok) return null
    const type = r.headers.get('content-type') ?? ''
    if (!type.startsWith('image/')) return null
    const declared = Number(r.headers.get('content-length') ?? 0); if (declared > MAX_BYTES) return null
    const buf = await readCapped(r)
    if (!buf || buf.length < 100) return null
    let format: string | undefined
    try { format = (await sharp(buf, { limitInputPixels: 16_000_000 }).metadata()).format } catch { return null }
    const ok = new Set(['png', 'jpeg', 'webp', 'gif', 'avif', 'heif', 'tiff', ...(allowSvg ? ['svg'] : [])])
    if (!format || !ok.has(format)) { console.error(`logo: rejected ${format ?? 'unknown'} from ${allowSvg ? 'an override' : 'a non-override source'} ${url}`); return null }
    return buf
  } catch { return null }
}

/** Decode, fit to 64px, key out an opaque background, and reject blanks and filled blocks. */
export const normalise = async (input: Buffer, keep = false): Promise<Buffer | null> => {
  let raw: Buffer; let info: { width: number; height: number }
  try {
    ({ data: raw, info } = await sharp(input, { animated: false, limitInputPixels: 16_000_000 }).ensureAlpha().resize(SIZE, SIZE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).raw().toBuffer({ resolveWithObject: true }))
  } catch { return null }
  const w = info.width, h = info.height, px = w * h
  const at = (x: number, y: number) => (y * w + x) * 4
  // candidate backgrounds: the median of the opaque border ring, and the dominant colour among all opaque pixels
  const ring: number[][] = []
  for (let x = 0; x < w; x++) for (const y of [0, 1, h - 2, h - 1]) { const i = at(x, y); if (raw[i + 3] > 200) ring.push([raw[i], raw[i + 1], raw[i + 2]]) }
  for (let y = 2; y < h - 2; y++) for (const x of [0, 1, w - 2, w - 1]) { const i = at(x, y); if (raw[i + 3] > 200) ring.push([raw[i], raw[i + 1], raw[i + 2]]) }
  const ringTotal = 4 * w + 4 * (h - 4)
  const med = (k: number) => ring.map((p) => p[k]).sort((a, b) => a - b)[ring.length >> 1]
  const bins = new Map<number, { n: number; sum: number[] }>(); let opaque = 0
  for (let i = 0; i < px * 4; i += 4) {
    if (raw[i + 3] < 200) continue; opaque++
    const key = (raw[i] >> 4) * 256 + (raw[i + 1] >> 4) * 16 + (raw[i + 2] >> 4)
    const b = bins.get(key) ?? { n: 0, sum: [0, 0, 0] }; b.n++; b.sum[0] += raw[i]; b.sum[1] += raw[i + 1]; b.sum[2] += raw[i + 2]; bins.set(key, b)
  }
  const top = [...bins.values()].sort((a, b) => b.n - a.n)[0]
  // only a mark drawn on an opaque square gets keyed; a mark with transparent margins keeps its own shape
  const candidates: number[][] = []
  if (!keep && ring.length > ringTotal * 0.5) {
    candidates.push([med(0), med(1), med(2)])
    if (top && top.n > px * 0.3) candidates.push(top.sum.map((v) => Math.round(v / top.n)))
  }
  const out = Buffer.alloc(px * 4)
  const coverageOf = (buf: Buffer) => { let ink = 0; for (let i = 3; i < px * 4; i += 4) if (buf[i] > 60) ink++; return ink / px }
  let done = false
  for (const bg of candidates) {
    for (let i = 0; i < px * 4; i += 4) {
      const d = Math.sqrt((raw[i] - bg[0]) ** 2 + (raw[i + 1] - bg[1]) ** 2 + (raw[i + 2] - bg[2]) ** 2)
      // dead zone below 60 absorbs gradients and JPEG noise, then a steep ramp to full ink
      const a = Math.round(Math.min(255, Math.max(0, (d - 60) / 110) * 255) * (raw[i + 3] / 255))
      out[i] = 31; out[i + 1] = 26; out[i + 2] = 23; out[i + 3] = a < 24 ? 0 : a
    }
    const c = coverageOf(out); if (c >= 0.03 && c <= 0.6) { done = true; break }
  }
  if (!done) {
    if (!keep && ring.length > ringTotal * 0.5 && opaque > px * 0.85) return null // an opaque image we could not key: a filled block or a photo
    // transparent background: keep the glyph colours, the client prints them in monotone
    for (let i = 0; i < px * 4; i += 4) {
      const lum = (raw[i] * 299 + raw[i + 1] * 587 + raw[i + 2] * 114) / 1000
      // near-white glyphs on a transparent background would vanish on the paper: darken them to ink
      if (lum > 215 && raw[i + 3] > 40) { out[i] = 31; out[i + 1] = 26; out[i + 2] = 23 } else { out[i] = raw[i]; out[i + 1] = raw[i + 1]; out[i + 2] = raw[i + 2] }
      out[i + 3] = raw[i + 3]
    }
    const c = coverageOf(out); if (c < 0.03 || (!keep && c > 0.9)) return null
  }
  // trim transparent margins so every mark fills its box, then pad to square
  try {
    return await sharp(out, { raw: { width: w, height: h, channels: 4 } }).trim({ threshold: 10 }).resize(SIZE, SIZE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer()
  } catch { return null }
}

const ticker = (s: string) => `https://financialmodelingprep.com/image-stock/${encodeURIComponent(s)}.png`
/** Google's favicon service, hit at gstatic directly: the www.google.com/s2 front door always 301s there and we refuse redirects.
 *  fallback_opts matters: with it a real domain answers 200 and an unknown one 404 (the globe placeholder ships as a 404). */
const favicon = (d: string) =>
  `https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=${encodeURIComponent(`http://${d}`)}&size=128`

const candidates = (symbol: string): [string, string, boolean][] => {
  const out: [string, string, boolean][] = []
  if (urls[symbol]) out.push(['override', urls[symbol].url, !!urls[symbol].keep])
  if (!skipTicker.has(symbol)) out.push(['ticker', ticker(symbol), false])
  if (domains[symbol]) out.push(['site', favicon(domains[symbol]), false])
  return out
}

const resolve = async (symbol: string): Promise<Buffer | null> => {
  const file = join(dir, `${basename(symbol)}.png`)
  const e = index[symbol]
  if (e && e.source !== 'none' && existsSync(file)) return readFileSync(file)
  if (e && e.source === 'none' && Date.now() - e.at < RETRY_MS) return null
  for (const [source, url, keep] of candidates(symbol)) {
    const raw = await fetchImage(url, source === 'override'); if (!raw) continue
    const png = await normalise(raw, keep); if (!png) continue
    writeFileSync(file, png); index[symbol] = { source, at: Date.now() }; saveIndex()
    return png
  }
  index[symbol] = { source: 'none', at: Date.now() }; saveIndex()
  return null
}

/** PNG bytes for a symbol's mark, or null when no source has a usable one. Concurrent requests share one resolution. */
export const logoFor = (symbol: string) => {
  const key = symbol.toUpperCase()
  let p = pending.get(key)
  if (!p) { p = resolve(key).finally(() => pending.delete(key)); pending.set(key, p) }
  return p
}
export const logoSources = () => index
/** Forget a symbol so the next request re-resolves it (used after editing the override map). */
export const forgetLogo = (symbol: string) => { delete index[symbol.toUpperCase()]; saveIndex() }
