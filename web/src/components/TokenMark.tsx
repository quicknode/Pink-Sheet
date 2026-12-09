import { memo, useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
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
      {name && <span className="t-small text-ink-2 truncate min-w-0 max-md:hidden">{name}</span>}
    </span>
  )
})

/** Delegated row navigation for a tbody: a row with data-symbol opens its tear sheet, a row with data-tx opens its ticket on Flight.
 *  Live tables reorder between a press and its release, which cancels the browser's click, so the row is taken at pointer down and
 *  committed at pointer up unless the pointer moved (a text selection) or hit a link, button or input. */
export function useRowNav() {
  const navigate = useNavigate(); const { block } = useScrub()
  const down = useRef<{ tx?: string; symbol?: string; x: number; y: number; at: number } | null>(null)
  const onPointerDown = useCallback((e: PointerEvent<HTMLElement>) => {
    const t = e.target as HTMLElement; down.current = null
    if (e.button !== 0 || t.closest('a,button,input,select,label')) return
    const tr = t.closest('tr[data-symbol],tr[data-tx]') as HTMLElement | null; if (!tr) return
    down.current = { tx: tr.dataset.tx, symbol: tr.dataset.symbol, x: e.clientX, y: e.clientY, at: Date.now() }
  }, [])
  const onPointerUp = useCallback((e: PointerEvent<HTMLElement>) => {
    const d = down.current; down.current = null; if (!d) return
    if (Math.abs(e.clientX - d.x) > 6 || Math.abs(e.clientY - d.y) > 6 || Date.now() - d.at > 1500) return
    if ((e.target as HTMLElement).closest('a,button,input,select,label')) return
    if (d.tx) navigate({ pathname: '/flight', search: `?tx=${d.tx}` })
    else if (d.symbol) navigate({ pathname: `/token/${d.symbol}`, search: block != null ? `?edition=${block}` : '' })
  }, [navigate, block])
  return { onPointerDown, onPointerUp }
}
