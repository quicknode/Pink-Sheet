import { memo, useEffect, useState, type MouseEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useScrub } from '../lib/live'

/** Company mark in a 16px box, served by the API, which resolves each symbol once from a source chain (curated
 *  override, ticker-keyed logo service, company site) and keys out opaque backgrounds. The browser only keeps one
 *  answer per symbol, so every mark for it agrees; a 404 means the lettered box. */
const resolved = new Map<string, boolean>()
const listeners = new Map<string, Set<(ok: boolean) => void>>()
const settle = (symbol: string, ok: boolean) => { resolved.set(symbol, ok); listeners.get(symbol)?.forEach((f) => f(ok)) }

const TokenMark = memo(function TokenMark({ symbol, size = 16, className = '', eager }: { symbol: string; size?: 16 | 20; className?: string; eager?: boolean }) {
  const [ok, setOk] = useState<boolean>(() => resolved.get(symbol) ?? true)
  useEffect(() => {
    if (resolved.has(symbol)) { setOk(resolved.get(symbol)!); return }
    let set = listeners.get(symbol); if (!set) { set = new Set(); listeners.set(symbol, set) }
    set.add(setOk); return () => { set!.delete(setOk) }
  }, [symbol])
  if (!ok) return <span className={`inline-grid place-items-center border border-ink t-small font-semibold text-ink shrink-0 leading-none ${className}`} style={{ width: size, height: size, letterSpacing: '-0.02em' }}>{symbol.slice(0, 2)}</span>
  return (
    <img src={`/api/logo/${encodeURIComponent(symbol)}`} alt="" width={size} height={size} loading={eager ? 'eager' : 'lazy'} decoding="async"
      onError={() => settle(symbol, false)} onLoad={() => { if (!resolved.has(symbol)) settle(symbol, true) }}
      className={`shrink-0 object-contain mark ${className}`} style={{ width: size, height: size }} />
  )
})
export default TokenMark

/** A ticker is a destination: the symbol word links to its tear sheet and carries the current edition. */
export const TickerLink = memo(function TickerLink({ symbol, plain, className = '', children, onClick, tabIndex }: { symbol: string; plain?: boolean; className?: string; children?: ReactNode; onClick?: (e: MouseEvent) => void; tabIndex?: number }) {
  const { block } = useScrub()
  // a ticker inside a clickable row must open the tear sheet, not the row
  return <Link to={{ pathname: `/token/${symbol.toUpperCase()}`, search: block != null ? `?edition=${block}` : '' }} className={`ticker ${plain ? '' : 'font-bold tracking-[0.02em]'} ${className}`} tabIndex={tabIndex} onClick={(e) => { e.stopPropagation(); onClick?.(e) }}>{children ?? symbol}</Link>
})

export const TokenCell = memo(function TokenCell({ symbol, name, eager }: { symbol: string; name?: string; eager?: boolean }) {
  return (
    <span className="inline-flex items-center gap-[6px] min-w-0 max-w-full align-middle">
      <TokenMark symbol={symbol} eager={eager} />
      <TickerLink symbol={symbol} />
      {name && <span className="t-small text-ink-2 truncate min-w-0">{name}</span>}
    </span>
  )
})
