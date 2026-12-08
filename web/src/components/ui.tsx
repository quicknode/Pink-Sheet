import type { CSSProperties, ReactNode } from 'react'
import { usd, num } from '../lib/format'

/** Deterministic small rotation so each stamp lands a little differently. */
export const rot = (s: string, max = 5) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return ((h % 1000) / 1000) * 2 * max - max }

export type Tone = 'red' | 'green' | 'blue' | 'black' | 'pencil'
export const Stamp = ({ tone = 'red', size = 'md', children, seed, className = '', animate }: { tone?: Tone; size?: 'sm' | 'md' | 'lg' | 'xl'; children: ReactNode; seed?: string; className?: string; animate?: boolean }) => (
  <span className={`stamp stamp-${tone} ${size !== 'md' ? `stamp-${size}` : ''} ${animate ? 'stamp-in' : ''} ${className}`} style={{ '--rot': `${rot(seed ?? String(children)).toFixed(2)}deg` } as CSSProperties}>{children}</span>
)

/** Finality stages as the stamps a settlement clerk would hit the ticket with. */
export const stageWord = (s: string) => ({ SOFT: 'Received', POSTED: 'Posted', SAFE: 'Cleared', FINALIZED: 'Final', REORGED: 'Void' } as Record<string, string>)[s] ?? s
export const stageTone = (s: string): Tone => s === 'FINALIZED' ? 'red' : s === 'SAFE' ? 'green' : s === 'POSTED' ? 'black' : s === 'REORGED' ? 'red' : 'blue'
export const StageStamp = ({ stage, size = 'sm', seed, animate }: { stage: string; size?: 'sm' | 'md' | 'lg'; seed?: string; animate?: boolean }) => <Stamp tone={stageTone(stage)} size={size} seed={seed ?? stage} animate={animate}>{stageWord(stage)}</Stamp>

export const feedWord = (s: string) => s === 'OK' ? 'Live' : s === 'MARKET_CLOSED' ? 'Closed' : s === 'NOT_CONFIGURED' ? 'No feed' : s.toLowerCase()
export const feedTone = (s: string): Tone => s === 'OK' ? 'green' : s === 'MARKET_CLOSED' ? 'pencil' : s === 'NOT_CONFIGURED' ? 'pencil' : 'red'

/** A numbered section on the sheet, ruled like a pre-printed form. */
export const Section = ({ no, title, right, children, className = '' }: { no?: string; title: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={`flex flex-col min-w-0 ${className}`}>
    <header className="flex items-end justify-between gap-3 border-b-2 border-ink pb-1.5 mb-3">
      <h3 className="font-form text-[12px] font-bold uppercase tracking-[.18em] leading-none">{no && <span className="text-form font-semibold mr-2">{no}</span>}{title}</h3>
      {right && <div className="font-typed text-[11.5px] text-ink-2 leading-none">{right}</div>}
    </header>
    {children}
  </section>
)

/** Document header: title, form number, and a row of filled-in fields. */
export const DocHead = ({ title, form, fields, note }: { title: string; form: string; fields: [string, ReactNode][]; note?: ReactNode }) => (
  <div className="flex flex-col gap-4 pb-4 border-b-2 border-ink">
    <div className="flex items-start justify-between gap-6">
      <div><h1 className="doc-title">{title}</h1>{note && <div className="hand mt-2">{note}</div>}</div>
      <div className="label text-right leading-tight">{form}<br /><span className="font-normal">Nottingham · Robinhood Chain 4663</span></div>
    </div>
    <div className="flex flex-wrap gap-x-7 gap-y-2">
      {fields.map(([k, v]) => <div key={k} className="flex items-baseline gap-2 min-w-0"><span className="label">{k}</span><span className="field text-[12.5px]">{v}</span></div>)}
    </div>
  </div>
)

/** Row of typed figures separated by vertical rules. */
export const Strip = ({ children, cols }: { children: ReactNode; cols: number }) => (
  <div className="grid border-b-2 border-ink divide-x divide-rule-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>{children}</div>
)
export const Figure = ({ label, value, sub, big, head }: { label: ReactNode; value: ReactNode; sub?: ReactNode; big?: boolean; head?: ReactNode }) => (
  <div className="px-5 py-3.5 flex flex-col gap-2 min-w-0 first:pl-1 last:pr-1">
    <div className="flex items-center justify-between gap-2 min-h-[16px]"><span className="label">{label}</span>{head}</div>
    <div className={`fig ${big ? 'text-[42px]' : 'text-[26px]'} whitespace-nowrap overflow-hidden text-ellipsis`}>{value}</div>
    {sub != null && <div className="font-typed text-[11.5px] text-ink-2 leading-snug">{sub}</div>}
  </div>
)

export const Box = ({ on, children }: { on: boolean; children?: ReactNode }) => <span className="inline-flex items-center gap-1.5 font-typed text-[12px] whitespace-nowrap"><span className="box">{on ? 'X' : ''}</span>{children}</span>

const STAGES = ['SOFT', 'POSTED', 'SAFE', 'FINALIZED']
/** Four tick boxes: R P C F */
export const Progress = ({ stage }: { stage: string }) => {
  const i = STAGES.indexOf(stage)
  return <span className="inline-flex items-center gap-2">{STAGES.map((s, k) => <span key={s} className="inline-flex items-center gap-1" title={stageWord(s)}><span className="box">{k <= i ? 'X' : ''}</span><span className="label text-[9.5px]">{stageWord(s)[0]}</span></span>)}</span>
}

export const HatchBar = ({ frac, red }: { frac: number; red?: boolean }) => (
  <div className="h-[11px] border border-ink/70 bg-paper w-full"><div className={`h-full ${red ? 'hatch-red' : 'hatch'}`} style={{ width: `${Math.max(1.5, Math.min(100, frac * 100))}%` }} /></div>
)

export const Empty = ({ children }: { children: ReactNode }) => <div className="font-typed text-[12.5px] text-pencil py-8 text-center italic">{children}</div>
export const Spinner = () => <span className="font-typed text-[12px] text-pencil">working<span className="cursor ml-0.5" /></span>

/** Ink line plotted on graph paper. */
export const GraphChart = ({ points, h = 170, format = (v: number) => num(v, 0) }: { points: { t: number; v: number }[]; h?: number; format?: (v: number) => string }) => {
  const w = 1000
  if (points.length < 2) return <div className="inset" style={{ height: h }} />
  const vs = points.map((p) => p.v); const max = Math.max(...vs, 1)
  const x = (i: number) => (i / (points.length - 1)) * w; const y = (v: number) => h - 4 - (v / max) * (h - 24)
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')
  const peak = vs.indexOf(Math.max(...vs))
  const fmtT = (t: number) => new Date(t * 1000).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', timeZone: 'America/New_York' })
  return (
    <div className="relative border border-rule-2" style={{ background: 'linear-gradient(#9fc0e0 1px, transparent 1px) 0 0 / 100% 20px, linear-gradient(90deg, #9fc0e0 1px, transparent 1px) 0 0 / 20px 100%', backgroundColor: '#EEF1F3' }}>
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="w-full block" style={{ height: h }}>
        <path d={`${d} L${w},${h} L0,${h} Z`} fill="#221F1A" fillOpacity=".06" />
        <path d={d} fill="none" stroke="#221F1A" strokeWidth="1.9" vectorEffect="non-scaling-stroke" strokeLinejoin="round" style={{ filter: 'url(#pencil)' }} />
        <line x1={x(peak)} x2={x(peak)} y1={y(vs[peak])} y2={h} stroke="#B3261E" strokeWidth="1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="absolute left-2 top-1 font-typed text-[11px]">{format(max)}</div>
      <div className="absolute left-2 bottom-1 font-typed text-[10.5px] text-ink-2">{fmtT(points[0].t)} ET</div>
      <div className="absolute right-2 bottom-1 font-typed text-[10.5px] text-ink-2">now</div>
      <div className="absolute font-hand text-red text-[17px] leading-none" style={{ left: `calc(${(peak / (points.length - 1)) * 100}% + 6px)`, top: 4 }}>peak {format(vs[peak])}</div>
    </div>
  )
}

export const Money = ({ v, compact }: { v: number | null | undefined; compact?: boolean }) => <span className="font-typed">{usd(v, { compact })}</span>
