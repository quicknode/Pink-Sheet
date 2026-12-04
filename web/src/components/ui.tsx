import type { ReactNode } from 'react'
import { usd, num, pct } from '../lib/format'

export const Card = ({ children, className = '', title, right, pad = true, glow = false }: { children: ReactNode; className?: string; title?: ReactNode; right?: ReactNode; pad?: boolean; glow?: boolean }) => (
  <section className={`card ${glow ? 'card-glow' : ''} ${pad ? 'p-5' : ''} ${className}`}>
    {(title || right) && (
      <header className={`flex items-center justify-between gap-3 ${pad ? 'mb-4' : 'px-5 pt-4 pb-3'}`}>
        <h3 className="text-[13px] font-semibold text-ink">{title}</h3>
        <div className="flex items-center gap-2">{right}</div>
      </header>
    )}
    {children}
  </section>
)

export const Stat = ({ label, value, sub, delta, glow, mono = true, big, icon }: { label: string; value: ReactNode; sub?: ReactNode; delta?: number | null; glow?: boolean; mono?: boolean; big?: boolean; icon?: ReactNode }) => (
  <div className={`card ${glow ? 'card-glow' : ''} p-5 flex flex-col gap-2.5 min-h-[128px]`}>
    <div className="flex items-center justify-between"><div className="label">{label}</div>{icon}</div>
    <div className={`display ${big ? 'text-[38px]' : 'text-[30px]'} leading-none font-bold ${mono ? 'num' : ''}`}>{value}</div>
    <div className="flex items-center gap-2 mt-auto">
      {delta != null && Number.isFinite(delta) && <span className={`pill ${delta >= 0 ? 'pill-up' : 'pill-down'}`}>{pct(delta)}</span>}
      {sub && <span className="text-[12px] text-ink-3 leading-snug">{sub}</span>}
    </div>
  </div>
)

export const Pill = ({ tone = 'neutral', children }: { tone?: 'up' | 'down' | 'warn' | 'neutral' | 'accent'; children: ReactNode }) => <span className={`pill pill-${tone}`}>{children}</span>

export const stageTone = (s: string): 'up' | 'down' | 'warn' | 'neutral' | 'accent' => s === 'FINALIZED' ? 'up' : s === 'SAFE' ? 'accent' : s === 'POSTED' ? 'warn' : s === 'REORGED' ? 'down' : 'neutral'
export const feedTone = (s: string): 'up' | 'down' | 'warn' | 'neutral' | 'accent' => s === 'OK' ? 'up' : s === 'MARKET_CLOSED' ? 'neutral' : s === 'STALE' || s === 'PAUSED' ? 'warn' : s === 'NOT_CONFIGURED' ? 'neutral' : 'down'

export const Empty = ({ children }: { children: ReactNode }) => <div className="text-[13px] text-ink-3 py-10 text-center">{children}</div>
export const Spinner = () => <span className="inline-block w-3.5 h-3.5 rounded-full border-2 border-line-2 border-t-accent animate-spin" />
export const Skeleton = ({ h = 14, w = '100%' }: { h?: number; w?: string | number }) => <span className="skeleton inline-block" style={{ height: h, width: w }} />

export const Sparkline = ({ values, w = 120, h = 32, tone = 'accent' }: { values: number[]; w?: number; h?: number; tone?: 'accent' | 'up' | 'down' | 'ink' | 'accent-2' }) => {
  if (values.length < 2) return <svg width={w} height={h} />
  const min = Math.min(...values), max = Math.max(...values)
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - ((v - min) / (max - min || 1)) * (h - 4) - 2])
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')
  const color = tone === 'up' ? 'var(--color-up)' : tone === 'down' ? 'var(--color-down)' : tone === 'ink' ? 'var(--color-ink)' : tone === 'accent-2' ? 'var(--color-accent-2)' : 'var(--color-accent)'
  const id = `g-${tone}-${w}`
  return (
    <svg width={w} height={h} className="overflow-visible">
      <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".28" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      <path d={`${d} L${w},${h} L0,${h} Z`} fill={`url(#${id})`} />
      <path d={d} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

/** Area chart with axis labels for a time series of {t, v}. */
export const AreaChart = ({ points, h = 160, format = (v: number) => num(v, 0), tone = 'accent' }: { points: { t: number; v: number }[]; h?: number; format?: (v: number) => string; tone?: 'accent' | 'accent-2' }) => {
  const w = 1000
  if (points.length < 2) return <div className="skeleton" style={{ height: h }} />
  const vs = points.map((p) => p.v); const max = Math.max(...vs, 1); const min = 0
  const x = (i: number) => (i / (points.length - 1)) * w; const y = (v: number) => h - 18 - ((v - min) / (max - min || 1)) * (h - 36)
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')
  const color = tone === 'accent-2' ? 'var(--color-accent-2)' : 'var(--color-accent)'
  const last = points[points.length - 1]
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="w-full" style={{ height: h }}>
        <defs><linearGradient id={`area-${tone}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".35" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1="0" x2={w} y1={y(max * f)} y2={y(max * f)} stroke="var(--color-line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
        <path d={`${d} L${w},${h - 18} L0,${h - 18} Z`} fill={`url(#area-${tone})`} />
        <path d={d} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        <circle cx={x(points.length - 1)} cy={y(last.v)} r="4" fill={color} />
      </svg>
      <div className="absolute left-0 top-0 text-[10px] text-ink-3 num">{format(max)}</div>
      <div className="absolute left-0 bottom-0 text-[10px] text-ink-3 num">{new Date(points[0].t * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
      <div className="absolute right-0 bottom-0 text-[10px] text-ink-3 num">now</div>
    </div>
  )
}

export const Money = ({ v, compact }: { v: number | null | undefined; compact?: boolean }) => <span className="num">{usd(v, { compact })}</span>
export const Num = ({ v, d = 2 }: { v: number | null | undefined; d?: number }) => <span className="num">{num(v, d)}</span>
