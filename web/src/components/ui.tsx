import { memo, type ReactNode } from 'react'
import { ago, num } from '../lib/format'
import { useNow } from '../lib/live'

export const Section = ({ no, title, right, children, className = '' }: { no: string; title: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={`min-w-0 ${className}`}>
    <header className="flex items-end justify-between gap-4 border-b border-ink pb-2 mb-6">
      <h2 className="t-label text-ink"><span className="text-ink-2">{no} ·</span> {title}</h2>
      {right != null && <div className="t-small text-ink-2 flex items-center gap-3 whitespace-nowrap">{right}</div>}
    </header>
    {children}
  </section>
)

/** Document head: title, form name, one row of fields, ink rule. */
/** `scrub`: 'honoured' adds the red Read-at field when a block is pinned; 'live' adds the plain live-only note. */
export const DocHead = ({ title, form, fields, scrub }: { title: string; form: string; fields: [string, ReactNode, string?][]; scrub?: { block: number | null; mode: 'honoured' | 'live' } }) => (
  <div className="border-b border-ink pb-6">
    <div className="flex items-baseline justify-between gap-6"><h1 className="t-title">{title}</h1><span className="t-label">{form}</span></div>
    <div className="flex flex-wrap gap-x-8 gap-y-2 mt-4">
      {fields.map(([k, v, cls]) => <div key={k} className="flex items-baseline gap-2 min-w-0"><span className="t-label">{k}</span><span className={`t-body ${cls ?? ''}`}>{v}</span></div>)}
      {scrub?.block != null && scrub.mode === 'honoured' && <div className="flex items-baseline gap-2"><span className="t-label">Read at</span><span className="t-body text-red">Block {scrub.block.toLocaleString('en-US')}</span></div>}
      {scrub?.block != null && scrub.mode === 'live' && <div className="t-body text-ink-2">Live only; the As-of block does not apply here.</div>}
    </div>
  </div>
)

export const Strip = ({ children }: { children: ReactNode }) => <div className="grid grid-flow-col auto-cols-fr border-y border-rule">{children}</div>
export const Figure = ({ label, value, sub, hero }: { label: ReactNode; value: ReactNode; sub?: ReactNode; hero?: boolean }) => (
  <div className="px-6 py-4 border-l border-rule first:border-l-0 first:pl-0 last:pr-0 min-w-0">
    <div className="t-label">{label}</div>
    <div className={`${hero ? 't-display' : 't-figure'} mt-2 whitespace-nowrap overflow-hidden text-ellipsis`}>{value}</div>
    <div className="t-small text-ink-2 mt-1 min-h-[16px] line-clamp-2">{sub}</div>
  </div>
)

export const Stamp = ({ tone, verdict, children, animate }: { tone: 'red' | 'green' | 'ink' | 'ink-2'; verdict?: boolean; children: ReactNode; animate?: boolean }) => (
  <span className={`stamp stamp-${tone} ${verdict ? 'stamp-verdict' : ''} ${animate ? 'stamp-in' : ''}`}>{children}</span>
)

export const stageWord = (s: string) => ({ SOFT: 'Received', POSTED: 'Posted', SAFE: 'Cleared', FINALIZED: 'Final', REORGED: 'Void' } as Record<string, string>)[s] ?? s
export const stageClass = (s: string) => s === 'SAFE' || s === 'FINALIZED' ? 'text-green' : s === 'REORGED' ? 'text-red' : 'text-ink-2'
export const StageText = ({ stage }: { stage: string }) => <span className={`t-label ${stageClass(stage)}`}>{stageWord(stage)}</span>
export const feedWord = (s: string) => s === 'OK' ? 'Live' : s === 'MARKET_CLOSED' ? 'Closed' : s === 'NOT_CONFIGURED' ? 'No feed' : s.toLowerCase().replace('_', ' ')
export const feedClass = (s: string) => s === 'OK' || s === 'MARKET_CLOSED' || s === 'NOT_CONFIGURED' ? 'text-ink-2' : 'text-red'

const STAGES = ['SOFT', 'POSTED', 'SAFE', 'FINALIZED']
export const Progress = memo(function Progress({ stage }: { stage: string }) {
  const i = STAGES.indexOf(stage)
  return <span className="inline-flex items-center gap-1.5">{STAGES.map((s, k) => <span key={s} className={`tick ${k <= i ? 'tick-on' : ''}`} />)}</span>
})

/** Age cell on the coarse clock, so the one-second tick never touches a table. */
export const Age = memo(function Age({ ts }: { ts: number }) { const now = useNow(15000); return <>{ago(Math.max(0, now - ts))}</> })

export const Bar = ({ frac }: { frac: number }) => <div className="h-2 bg-paper-2 w-full"><div className="h-full bg-ink" style={{ width: `${Math.max(1, Math.min(100, frac * 100))}%` }} /></div>

export const Empty = ({ children }: { children: ReactNode }) => <div className="t-body text-ink-2 py-6">{children}</div>
export const Loading = ({ h = 120 }: { h?: number }) => <div className="border border-rule" style={{ height: h }} />

/** Plain line chart: ink line, three hairline gridlines, peak dot. */
export const LineChart = ({ points, h = 160, format = (v: number) => num(v, 0) }: { points: { t: number; v: number }[]; h?: number; format?: (v: number) => string }) => {
  const w = 1000
  if (points.length < 2) return <Loading h={h} />
  const vs = points.map((p) => p.v); const max = Math.max(...vs, 1)
  const x = (i: number) => (i / (points.length - 1)) * w; const y = (v: number) => h - 2 - (v / max) * (h - 28)
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')
  const peak = vs.indexOf(Math.max(...vs))
  const fmtT = (t: number) => new Date(t * 1000).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', timeZone: 'America/New_York' })
  const px = (peak / (points.length - 1)) * 100
  return (
    <div className="relative" style={{ height: h }}>
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="w-full block absolute inset-0" style={{ height: h }}>
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1="0" x2={w} y1={y(max * f)} y2={y(max * f)} stroke="var(--color-rule)" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
        <path d={d} fill="none" stroke="var(--color-ink)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      </svg>
      <span className="absolute rounded-full bg-red" style={{ width: 6, height: 6, left: `calc(${px}% - 3px)`, top: y(vs[peak]) - 3 }} />
      <span className={`absolute t-small text-red whitespace-nowrap ${px > 80 ? '-translate-x-full' : ''}`} style={{ left: `calc(${px}% + ${px > 80 ? -8 : 8}px)`, top: y(vs[peak]) - 8 }}>{format(vs[peak])}</span>
      <span className="absolute left-0 top-0 t-small text-ink-2">{format(max)}</span>
      <span className="absolute left-0 bottom-0 t-small text-ink-2">{fmtT(points[0].t)} ET</span>
      <span className="absolute right-0 bottom-0 t-small text-ink-2">now</span>
    </div>
  )
}

/** Column widths for a table, so numeric columns never shift between renders. */
export const Cols = ({ widths }: { widths: (number | undefined)[] }) => <colgroup>{widths.map((w, i) => <col key={i} style={w ? { width: w } : undefined} />)}</colgroup>
export const W = { shares: 120, usd: 120, block: 128, age: 72, mult: 112, pct: 104, addr: 144, stage: 96, ticks: 96, type: 176, when: 192, time: 96, count: 96 }

/** Small figure used under the chart and in the drill finding strip. */
export const Mini = ({ k, v, red }: { k: string; v: ReactNode; red?: boolean }) => <div className="px-6 py-4 first:pl-0 border-l border-rule first:border-l-0 min-w-0"><div className="t-label whitespace-nowrap">{k}</div><div className={`t-figure mt-2 whitespace-nowrap ${red ? 'text-red' : ''}`}>{v}</div></div>
