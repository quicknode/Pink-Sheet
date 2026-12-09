import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ago, num, timeOnly } from '../lib/format'
import { useNow } from '../lib/live'

/** Lead story: kicker, serif headline written as a sentence, deck. */
/** A loading placeholder is any string that starts with "Loading". It prints small and quiet, never in the headline or figure size. */
export const isPending = (v: ReactNode) => typeof v === 'string' && /^Loading\b/.test(v)
/** Small italic placeholder that reserves the height of the real element it stands in for. */
export const Pending = ({ text = 'Loading…', as = 't-figure' }: { text?: string; as?: string }) => (
  <span className="relative block"><span className={`${as} invisible block`}>0</span><span className="absolute left-0 top-1/2 -translate-y-1/2 t-body italic text-ink-2 whitespace-nowrap">{text.endsWith('…') ? text : `${text}…`}</span></span>
)

export const Lead = ({ kicker, headline, deck, className = '' }: { kicker: string; headline: ReactNode; deck?: ReactNode; className?: string }) => (
  <div className={`mb-[22px] ${className}`}>
    <div className="t-label text-accent mb-2">{kicker}</div>
    {isPending(headline) ? <Pending as="t-headline" text={headline as string} /> : <h1 className="t-headline text-ink max-w-[62ch]">{headline}</h1>}
    {deck && <p className="t-deck text-ink-2 max-w-[62ch] mt-3">{deck}</p>}
  </div>
)
/** A figure inside a deck sentence. */
export const F = ({ children }: { children: ReactNode }) => <span className="text-ink font-medium">{children}</span>

/** Section header: 2px ink rule above, label, right slot. `sub` uses a 1px rule (sidebar sections). */
export const Sec = ({ title, right, sub, children, className = '' }: { title: ReactNode; right?: ReactNode; sub?: boolean; children?: ReactNode; className?: string }) => (
  <section className={`min-w-0 ${className}`}>
    <header className={`sec ${sub ? 'sec-sub' : ''}`}><h2>{title}</h2>{right != null && <div className="right">{right}</div>}</header>
    {children}
  </section>
)

export const LiveOnly = () => <p className="t-caption text-ink-2 mb-3">Live only. The edition setting does not apply to this page.</p>

/** Key figures sidebar: a column of cells. The first may be the hero. */
export type KeyCell = { label: ReactNode; value: ReactNode; note?: ReactNode; hero?: boolean; unit?: string }
export const KeyFigures = ({ cells }: { cells: KeyCell[] }) => (
  <div className="flex flex-col">
    {cells.map((c, i) => (
      <div key={i} className="kcell">
        <div className="t-label text-ink-2">{c.label}</div>
        <div className={`${c.hero ? 't-display' : 't-figure'} text-ink mt-1 whitespace-nowrap overflow-hidden text-ellipsis`}>{isPending(c.value) ? <Pending as={c.hero ? 't-display' : 't-figure'} /> : <>{c.value}{c.unit && <span className="t-body text-ink-2 ml-1.5">{c.unit}</span>}</>}</div>
        {c.note != null && !isPending(c.value) && !isPending(c.note) && <div className="t-small text-ink-2 mt-[3px] text-right line-clamp-2">{c.note}</div>}
      </div>
    ))}
  </div>
)

/** Pull figures: a ruled row of cells. */
export type PullItem = { label: ReactNode; value: ReactNode; delta?: ReactNode; red?: boolean; hero?: boolean; note?: ReactNode }
export const PullFigures = ({ items, className = '' }: { items: PullItem[]; className?: string }) => (
  <div className={`grid border-y border-rule ${className}`} style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
    {items.map((it, i) => (
      <div key={i} className="py-[10px] pl-[14px] first:pl-0 border-l border-rule first:border-l-0 min-w-0">
        <div className="t-label text-ink-2 whitespace-nowrap">{it.label}</div>
        <div className={`${it.hero ? 't-display' : 't-figure'} mt-[2px] whitespace-nowrap overflow-hidden text-ellipsis ${it.red ? 'text-red' : 'text-ink'}`}>{isPending(it.value) ? <Pending as={it.hero ? 't-display' : 't-figure'} /> : <>{it.value}{it.delta != null && <span className="t-small ml-1 align-middle">{it.delta}</span>}</>}</div>
        {it.note != null && <div className="t-small text-ink-2 mt-[2px] line-clamp-2">{it.note}</div>}
      </div>
    ))}
  </div>
)

/** Live number: plays ink-flash once when its text changes after first paint. */
export const LiveValue = memo(function LiveValue({ children, className = '' }: { children: string; className?: string }) {
  const prev = useRef(children); const [k, setK] = useState(0)
  useEffect(() => { if (prev.current !== children) { prev.current = children; setK((x) => x + 1) } }, [children])
  return <span key={k} className={`${k ? 'ink-flash' : ''} ${className}`}>{children}</span>
})

/** Column widths, shared by every table. */
export const W = { symbol: 168, sym: 96, shares: 104, usd: 104, addr: 128, block: 112, age: 64, stage: 88, ticks: 88, type: 160, when: 176, mult: 112, pct: 96, count: 88, liq: 120, time: 88, cpty: 112, drcr: 56, action: 56, bar: 72, val: 76, price: 68, ageShort: 44, feedStatus: 64, wide: 144, status: 176, market: 112, lltv: 64, oracle: 88, last: 88 }
export const Cols = ({ widths }: { widths: (number | undefined)[] }) => <colgroup>{widths.map((w, i) => <col key={i} style={w ? { width: w } : undefined} />)}</colgroup>

/** Client-side sort: click cycles desc, asc, default. */
export type Dir = 'desc' | 'asc' | null
export function useSort<T>(rows: T[], keys: Record<string, (r: T) => number | string | null | undefined>, init?: { key: string; dir: Dir }) {
  const [key, setKey] = useState<string | null>(init?.key ?? null); const [dir, setDir] = useState<Dir>(init?.dir ?? null)
  // click cycles desc, asc, then the default: no sort, or the initial sort when one was given (an index has no natural order)
  const onSort = (k: string) => { if (key !== k) { setKey(k); setDir('desc') } else if (dir === 'desc') { setDir('asc') } else { setKey(init?.key ?? null); setDir(init?.dir ?? null) } }
  const sorted = useMemo(() => {
    if (!key || !dir) return rows
    const f = keys[key]; const m = dir === 'desc' ? -1 : 1
    return rows.slice().sort((a, b) => { const x = f(a), y = f(b); if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1; return (x < y ? -1 : x > y ? 1 : 0) * m })
  }, [rows, key, dir, keys])
  return { sorted, key, dir, onSort }
}
export const Th = ({ children, k, sort, num: n, className = '' }: { children?: ReactNode; k?: string; sort?: { key: string | null; dir: Dir; onSort: (k: string) => void }; num?: boolean; className?: string }) => {
  const on = !!k && !!sort && sort.key === k
  if (!k || !sort) return <th className={`th ${n ? 'num' : ''} ${className}`}>{children}</th>
  return (
    <th className={`th ${n ? 'num' : ''} ${on ? 'sorted' : ''} ${className}`} aria-sort={on ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" className="sort" onClick={() => sort.onSort(k)}>{children}{on && <span className={`tri ${sort.dir === 'asc' ? 'tri-asc' : 'tri-desc'}`} />}</button>
    </th>
  )
}

export const stageWord = (s: string) => ({ SOFT: 'Received', POSTED: 'Posted', SAFE: 'Cleared', FINALIZED: 'Final', REORGED: 'Void' } as Record<string, string>)[s] ?? s
export const stageClass = (s: string) => s === 'SAFE' || s === 'FINALIZED' ? 'text-accent' : s === 'REORGED' ? 'text-red' : 'text-ink-2'
export const StageWord = ({ stage }: { stage: string }) => <span className={`t-label ${stageClass(stage)}`}>{stageWord(stage)}</span>
export const feedWord = (s: string) => s === 'OK' ? 'Live' : s === 'MARKET_CLOSED' ? 'Closed' : s === 'NOT_CONFIGURED' ? 'No feed' : s === 'STALE' ? 'Stale' : s === 'PAUSED' ? 'Paused' : s.toLowerCase().replace(/_/g, ' ')
export const feedClass = (s: string) => s === 'STALE' || s === 'PAUSED' || s === 'ERROR' ? 'text-red' : 'text-ink-2'

const STAGES = ['SOFT', 'POSTED', 'SAFE', 'FINALIZED']
export const Progress = memo(function Progress({ stage }: { stage: string }) {
  const i = STAGES.indexOf(stage)
  return <span className="inline-flex items-center gap-[5px]">{STAGES.map((s, k) => <span key={s} className={`tick ${k <= i ? 'tick-on' : ''}`} />)}</span>
})

/** Age cell on the coarse clock, so the one-second tick never touches a table. */
export const Age = memo(function Age({ ts }: { ts: number }) { const now = useNow(15000); return <>{ago(Math.max(0, now - ts))}</> })

export const Bar = ({ frac }: { frac: number }) => <span className="inline-block h-[7px] bg-ink align-middle" style={{ width: `${Math.max(2, Math.min(100, frac * 100))}%` }} />

export const Empty = ({ children }: { children: ReactNode }) => <div className="t-body text-ink-2 py-6">{children}</div>
export const Note = ({ children }: { children: ReactNode }) => <p className="t-caption text-ink-2">{children}</p>
export const Unavailable = () => <span className="t-caption text-ink-2">Not available for past editions</span>
export const Loading = ({ h = 120 }: { h?: number }) => <div className="border border-rule grid place-items-center t-body italic text-ink-2" style={{ height: h }}>Loading…</div>
export const Box = ({ title, children, className = '' }: { title: ReactNode; children: ReactNode; className?: string }) => <div className={`box ${className}`}><div className="box-title">{title}</div>{children}</div>

/** Briefs: serif headings with a small line under each. */
export const Brief = ({ heading, line }: { heading: ReactNode; line: ReactNode }) => (
  <div className="pt-[9px] pb-[10px] border-b border-rule last:border-b-0">
    <div className="t-brief text-ink">{heading}</div>
    <div className="t-small text-ink-2 mt-[2px]">{line}</div>
  </div>
)

/** Line chart with crosshair. Points per minute. The labels live in a 72px gutter to the right of the plot. */
export type Pt = { t: number; v: number; n?: number }
const GUTTER = 72
/** Smallest of 1, 2, 2.5, 5 × 10^n that is at least `raw`. */
const niceStep = (raw: number) => { const p = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1e-9)))); return [1, 2, 2.5, 5, 10].map((m) => m * p).find((c) => c >= raw) ?? 10 * p }

export const LineChart = ({ points, h = 230, format = (v: number) => num(v, 0), unit = 'transfers' }: { points: Pt[]; h?: number; format?: (v: number) => string; unit?: string }) => {
  const [hover, setHover] = useState<number | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const w = 1000; const top = 10; const bottom = 26
  const vs = points.map((p) => p.v); const peakV = Math.max(...vs, 1)
  // axis in round steps above the peak, so the top label is a scale mark and not the peak value again
  const step = niceStep(peakV / 3); const max = Math.max(step, Math.ceil(peakV / step) * step); const ticks = [1, 2, 3].map((k) => k * step).filter((t) => t <= max + 1e-9)
  const x = (i: number) => (i / Math.max(1, points.length - 1)) * w; const y = (v: number) => h - bottom - (v / max) * (h - bottom - top)
  const d = useMemo(() => points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' '), [points, h]) // eslint-disable-line react-hooks/exhaustive-deps
  if (points.length < 2) return <Loading h={h} />
  const peak = vs.indexOf(Math.max(...vs))
  const n = points.length; const third = Math.floor((n - 1) / 3), two = Math.floor((2 * (n - 1)) / 3)
  const onMove = (e: React.MouseEvent | React.TouchEvent) => {
    const r = box.current?.getBoundingClientRect(); if (!r) return
    const cx = 'touches' in e ? e.touches[0]?.clientX ?? 0 : e.clientX
    const f = Math.min(1, Math.max(0, (cx - r.left) / r.width)); setHover(Math.round(f * (n - 1)))
  }
  const hp = hover != null ? points[hover] : null
  const hx = hover != null ? (hover / (n - 1)) * 100 : 0
  const flip = box.current ? (hx / 100) * box.current.clientWidth > box.current.clientWidth - 160 : hx > 80
  return (
    <div className="relative" style={{ height: h, paddingRight: GUTTER }}>
      <div ref={box} className="relative h-full select-none" onMouseMove={onMove} onMouseLeave={() => setHover(null)} onTouchStart={onMove} onTouchMove={onMove} onTouchEnd={() => setHover(null)}>
        <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="absolute inset-0 w-full block" style={{ height: h }}>
          {ticks.map((t) => <line key={t} x1="0" x2={w} y1={y(t)} y2={y(t)} stroke="var(--color-rule)" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
          <line x1="0" x2={w} y1={h - bottom} y2={h - bottom} stroke="var(--color-ink)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          <path d={d} fill="none" stroke="var(--color-ink)" strokeWidth="1.3" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </svg>
        <span className="absolute rounded-full border-[1.5px] border-ink bg-paper" title="Peak minute" style={{ width: 9, height: 9, left: `calc(${(peak / (n - 1)) * 100}% - 4.5px)`, top: y(vs[peak]) - 4.5 }} />
        <span className="absolute left-0 bottom-0 t-small text-ink-2">{timeOnly(points[0].t)}</span>
        <span className="absolute t-small text-ink-2 -translate-x-1/2 bottom-0" style={{ left: `${(third / (n - 1)) * 100}%` }}>{timeOnly(points[third].t)}</span>
        <span className="absolute t-small text-ink-2 -translate-x-1/2 bottom-0" style={{ left: `${(two / (n - 1)) * 100}%` }}>{timeOnly(points[two].t)}</span>
        <span className="absolute right-0 bottom-0 t-small text-ink-2">now</span>
        {hp && (
          <div className="absolute inset-y-0 pointer-events-none" style={{ left: `${hx}%` }}>
            <span className="absolute top-0 w-px bg-ink-2" style={{ bottom: bottom }} />
            <span className="absolute rounded-full bg-accent" style={{ width: 8, height: 8, left: -4, top: y(hp.v) - 4 }} />
            <span className={`absolute t-small text-ink bg-paper-2 border border-rule px-2 py-1 whitespace-nowrap ${flip ? '-translate-x-full' : ''}`} style={{ left: flip ? -8 : 8, top: Math.max(0, y(hp.v) - 12 - 26) }}>{timeOnly(hp.t)} · {format(hp.v)}{hp.n != null ? ` · ${num(hp.n, 0)} ${unit}` : ''}</span>
          </div>
        )}
      </div>
      <div className="absolute top-0 right-0 bottom-0 text-right" style={{ width: GUTTER - 8 }}>
        {ticks.map((t) => <span key={t} className="absolute right-0 t-small text-ink-2" style={{ top: Math.max(0, y(t) - 8) }}>{format(t)}</span>)}
      </div>
    </div>
  )
}

/** Copy-to-clipboard glyph that reads "Copied" for 1.2 s. */
export function Copy({ text, className = '' }: { text: string; className?: string }) {
  const [done, setDone] = useState(false)
  const go = () => { navigator.clipboard?.writeText(text).catch(() => {}); setDone(true); setTimeout(() => setDone(false), 1200) }
  return <button type="button" className={`link inline-block w-[44px] text-left align-baseline ${className}`} onClick={go} title="Copy">{done ? <span className="t-small">Copied</span> : <span className="text-[12px] leading-none">⧉</span>}</button>
}
