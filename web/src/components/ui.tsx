import type { ReactNode } from 'react'
import { usd, num, pct } from '../lib/format'

export const Card = ({ children, className = '', title, right, pad = true }: { children: ReactNode; className?: string; title?: ReactNode; right?: ReactNode; pad?: boolean }) => (
  <section className={`card ${pad ? 'p-5' : ''} ${className}`}>
    {(title || right) && (
      <header className={`flex items-center justify-between gap-3 ${pad ? 'mb-4' : 'px-5 pt-4 pb-3'}`}>
        <h3 className="text-[13px] font-semibold text-ink">{title}</h3>
        <div className="flex items-center gap-2">{right}</div>
      </header>
    )}
    {children}
  </section>
)

export const Stat = ({ label, value, sub, delta, dark, mono = true, big }: { label: string; value: ReactNode; sub?: ReactNode; delta?: number | null; dark?: boolean; mono?: boolean; big?: boolean }) => (
  <div className={`${dark ? 'card-dark' : 'card'} p-5 flex flex-col gap-2 min-h-[118px]`}>
    <div className={`label ${dark ? 'text-night-ink/70' : ''}`}>{label}</div>
    <div className={`${big ? 'text-[34px]' : 'text-[26px]'} leading-none font-semibold tracking-tight ${mono ? 'num' : ''}`}>{value}</div>
    <div className="flex items-center gap-2 mt-auto">
      {delta != null && Number.isFinite(delta) && <span className={`pill ${delta >= 0 ? 'pill-up' : 'pill-down'}`}>{pct(delta)}</span>}
      {sub && <span className={`text-[12px] ${dark ? 'text-night-ink/70' : 'text-ink-3'}`}>{sub}</span>}
    </div>
  </div>
)

export const Pill = ({ tone = 'neutral', children }: { tone?: 'up' | 'down' | 'warn' | 'neutral' | 'accent'; children: ReactNode }) => <span className={`pill pill-${tone}`}>{children}</span>

export const stageTone = (s: string): 'up' | 'down' | 'warn' | 'neutral' | 'accent' => s === 'FINALIZED' ? 'up' : s === 'SAFE' ? 'accent' : s === 'POSTED' ? 'warn' : s === 'REORGED' ? 'down' : 'neutral'
export const feedTone = (s: string): 'up' | 'down' | 'warn' | 'neutral' | 'accent' => s === 'OK' ? 'up' : s === 'MARKET_CLOSED' ? 'neutral' : s === 'STALE' || s === 'PAUSED' ? 'warn' : s === 'NOT_CONFIGURED' ? 'neutral' : 'down'

export const Empty = ({ children }: { children: ReactNode }) => <div className="text-[13px] text-ink-3 py-8 text-center">{children}</div>
export const Spinner = () => <span className="inline-block w-3.5 h-3.5 rounded-full border-2 border-line border-t-ink-3 animate-spin" />

export const Sparkline = ({ values, w = 120, h = 32, tone = 'accent' }: { values: number[]; w?: number; h?: number; tone?: 'accent' | 'up' | 'down' | 'ink' }) => {
  if (values.length < 2) return <svg width={w} height={h} />
  const min = Math.min(...values), max = Math.max(...values)
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - ((v - min) / (max - min || 1)) * (h - 4) - 2])
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')
  const color = tone === 'up' ? 'var(--color-up)' : tone === 'down' ? 'var(--color-down)' : tone === 'ink' ? 'var(--color-ink)' : 'var(--color-accent)'
  return (
    <svg width={w} height={h} className="overflow-visible">
      <defs><linearGradient id={`g-${tone}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".18" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      <path d={`${d} L${w},${h} L0,${h} Z`} fill={`url(#g-${tone})`} />
      <path d={d} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

export const Money = ({ v, compact }: { v: number | null | undefined; compact?: boolean }) => <span className="num">{usd(v, { compact })}</span>
export const Num = ({ v, d = 2 }: { v: number | null | undefined; d?: number }) => <span className="num">{num(v, d)}</span>
