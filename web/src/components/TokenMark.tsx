import { memo, useState } from 'react'

/** Company mark in a fixed box, grayscale, no background. Robinhood's CDN and Trust Wallet serve the Robinhood feather
 *  for every token, so marks come from ticker-keyed logo services, then a bordered box with the first two letters.
 *  Each symbol resolves its source once (module-level), and a faint or mostly-white image falls back to the letter box. */
const sources = (symbol: string) => { const t = encodeURIComponent(symbol); return [`https://financialmodelingprep.com/image-stock/${t}.png`, `https://assets.parqet.com/logos/symbol/${t}?format=png`] }
const resolved = new Map<string, number>()
const listeners = new Map<string, Set<() => void>>()
const settle = (symbol: string, i: number) => { resolved.set(symbol, i); listeners.get(symbol)?.forEach((f) => f()); listeners.delete(symbol) }

/** Ink coverage of a loaded image, 0..1. Returns null when the canvas is tainted by CORS. */
const coverage = (img: HTMLImageElement) => {
  try {
    const c = document.createElement('canvas'); c.width = 16; c.height = 16
    const ctx = c.getContext('2d', { willReadFrequently: true }); if (!ctx) return null
    ctx.drawImage(img, 0, 0, 16, 16)
    const d = ctx.getImageData(0, 0, 16, 16).data; let ink = 0
    for (let i = 0; i < d.length; i += 4) { const lum = (d[i] + d[i + 1] + d[i + 2]) / 3; if (d[i + 3] > 80 && lum < 200) ink++ }
    return ink / 256
  } catch { return null }
}

const TokenMark = memo(function TokenMark({ symbol, size = 20, className = '', eager }: { symbol: string; size?: number; className?: string; eager?: boolean }) {
  const [i, setI] = useState(() => resolved.get(symbol) ?? 0)
  const srcs = sources(symbol)
  if (i >= srcs.length) return <span className={`inline-grid place-items-center border border-ink t-small font-semibold shrink-0 ${className}`} style={{ width: size, height: size }}>{symbol.slice(0, 2)}</span>
  const next = () => { const n = i + 1; if (!resolved.has(symbol) || resolved.get(symbol)! < n) settle(symbol, n); setI(n) }
  return (
    <img key={i} src={srcs[i]} alt="" width={size} height={size} loading={eager ? 'eager' : 'lazy'} decoding="async" crossOrigin={i === 0 ? 'anonymous' : undefined}
      onError={next}
      onLoad={(e) => { if (resolved.has(symbol)) return; const cov = coverage(e.currentTarget); if (cov != null && cov < 0.06) next(); else settle(symbol, i) }}
      className={`shrink-0 object-contain ${className}`} style={{ width: size, height: size, filter: 'grayscale(1)' }} />
  )
})
export default TokenMark

export const TokenCell = memo(function TokenCell({ symbol, name, size = 20, eager }: { symbol: string; name?: string; size?: number; eager?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 min-w-0 max-w-full">
      <TokenMark symbol={symbol} size={size} eager={eager} />
      <span className="font-semibold">{symbol}</span>
      {name && <span className="t-small text-ink-2 truncate min-w-0">{name}</span>}
    </span>
  )
})
