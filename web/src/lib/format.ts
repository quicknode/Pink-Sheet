export const usd = (v: number | null | undefined, opts: { compact?: boolean; digits?: number } = {}) => {
  if (v == null || Number.isNaN(v)) return '—'
  if (opts.compact && Math.abs(v) >= 1000) return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 }).format(v)
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: opts.digits ?? 2 }).format(v)
}
export const num = (v: number | null | undefined, digits = 2) => v == null || Number.isNaN(v) ? '—' : new Intl.NumberFormat('en-US', { maximumFractionDigits: digits }).format(v)
export const shares = (v: number | null | undefined) => v == null ? '—' : Math.abs(v) < 0.01 ? v.toFixed(6) : Math.abs(v) >= 1000 ? num(v, 2) : num(v, 4)
export const pct = (v: number | null | undefined, digits = 1) => v == null || !Number.isFinite(v) ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(digits)}%`
export const short = (a: string, n = 4) => a ? `${a.slice(0, 2 + n)}…${a.slice(-n)}` : ''
export const ago = (s: number) => s < 60 ? `${Math.max(0, Math.floor(s))}s` : s < 3600 ? `${Math.floor(s / 60)}m ${Math.floor(s % 60)}s` : s < 86400 ? `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m` : `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h`
export const countdown = (untilUnix: number, now = Date.now() / 1000) => { const d = untilUnix - now; return d <= 0 ? 'now' : ago(d) }
export const dt = (unix: number, opts: Intl.DateTimeFormatOptions = {}) => new Date(unix * 1000).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', ...opts }) + ' ET'
export const dtSec = (unix: number) => new Date(unix * 1000).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' ET'
export const dtDay = (unix: number) => new Date(unix * 1000).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' })
export const dtFull = (unix: number) => new Date(unix * 1000).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' ET'
export const blockNum = (n: number | null | undefined) => n == null ? '—' : n.toLocaleString('en-US')

export const label = (t: string) => ({ CASH_DIVIDEND: 'Dividend reinvested', FORWARD_SPLIT: 'Forward split', REVERSE_SPLIT: 'Reverse split', UNKNOWN: 'Multiplier change' } as Record<string, string>)[t] ?? t.replace(/_/g, ' ').toLowerCase()
export const shortLabel = (t: string) => ({ CASH_DIVIDEND: 'Dividend', FORWARD_SPLIT: 'Split', REVERSE_SPLIT: 'Reverse split', UNKNOWN: 'Multiplier' } as Record<string, string>)[t] ?? t.replace(/_/g, ' ').toLowerCase()
/** Share impact of a multiplier ratio, signed: ×2 → +100.000%, ×0.333 → -66.667% */
export const impact = (ratio: string | number) => pct((Number(ratio) - 1) * 100, 3)
export const sequencerWord = (s?: string | null) => { const v = (s ?? '').toLowerCase(); return !v || v === 'unknown' ? 'Status unavailable' : ['ok', 'up', 'healthy', 'active', 'running'].includes(v) ? 'OK' : v.replace(/_/g, ' ') }
