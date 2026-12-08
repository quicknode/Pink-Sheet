import { memo, useEffect, useState } from 'react'

/** Company mark in a 16px box, printed in ink: one warm monotone so marks sit in the page like a newspaper's. Robinhood's CDN and Trust Wallet serve the Robinhood feather for every token,
 *  so marks come from a ticker-keyed logo service that sends CORS headers (the ink-coverage check needs a clean canvas),
 *  then a bordered box with the first two letters. Each symbol resolves once, module-wide, so every mark for it agrees. */
const sources = (symbol: string) => [`https://financialmodelingprep.com/image-stock/${encodeURIComponent(symbol)}.png`]
const resolved = new Map<string, number>()
const listeners = new Map<string, Set<(i: number) => void>>()
/** Once a symbol settles on a source, every mounted mark for it switches to that source. */
const settle = (symbol: string, i: number) => { resolved.set(symbol, i); listeners.get(symbol)?.forEach((f) => f(i)) }
const THRESHOLD = 0.12

/** Ink coverage of a loaded image, 0..1. Returns null when the canvas is tainted by CORS. */
const coverage = (img: HTMLImageElement) => {
  try {
    const c = document.createElement('canvas'); c.width = 16; c.height = 16
    const ctx = c.getContext('2d', { willReadFrequently: true }); if (!ctx) return null
    ctx.drawImage(img, 0, 0, 16, 16)
    const d = ctx.getImageData(0, 0, 16, 16).data; let ink = 0
    for (let i = 0; i < d.length; i += 4) { const lum = (d[i] + d[i + 1] + d[i + 2]) / 3; if (d[i + 3] > 80 && lum < 215) ink++ }
    return ink / 256
  } catch { return null }
}

const TokenMark = memo(function TokenMark({ symbol, size = 16, className = '', eager }: { symbol: string; size?: 16 | 20; className?: string; eager?: boolean }) {
  const [i, setI] = useState(() => resolved.get(symbol) ?? 0)
  useEffect(() => {
    if (resolved.has(symbol)) { setI(resolved.get(symbol)!); return }
    let set = listeners.get(symbol); if (!set) { set = new Set(); listeners.set(symbol, set) }
    set.add(setI); return () => { set!.delete(setI) }
  }, [symbol])
  const srcs = sources(symbol)
  if (i >= srcs.length) return <span className={`inline-grid place-items-center border border-ink t-small font-semibold text-ink shrink-0 leading-none ${className}`} style={{ width: size, height: size, letterSpacing: '-0.02em' }}>{symbol.slice(0, 2)}</span>
  const next = () => { if (resolved.has(symbol)) return; settle(symbol, i + 1) }
  return (
    <img key={i} src={srcs[i]} alt="" width={size} height={size} loading={eager ? 'eager' : 'lazy'} decoding="async" crossOrigin="anonymous"
      onError={next}
      onLoad={(e) => { if (resolved.has(symbol)) return; const cov = coverage(e.currentTarget); if (cov == null || cov < THRESHOLD) next(); else settle(symbol, i) }}
      className={`shrink-0 object-contain mark ${className}`} style={{ width: size, height: size }} />
  )
})
export default TokenMark

export const TokenCell = memo(function TokenCell({ symbol, name, eager }: { symbol: string; name?: string; eager?: boolean }) {
  return (
    <span className="inline-flex items-center gap-[6px] min-w-0 max-w-full align-middle">
      <TokenMark symbol={symbol} eager={eager} />
      <span className="font-bold tracking-[0.02em]">{symbol}</span>
      {name && <span className="t-small text-ink-2 truncate min-w-0">{name}</span>}
    </span>
  )
})
