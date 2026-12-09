export const DASH = '–'
export const usd = (v: number | null | undefined, opts: { compact?: boolean; digits?: number } = {}) => {
  if (v == null || Number.isNaN(v)) return DASH
  if (opts.compact && Math.abs(v) >= 1000) return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 }).format(v).toLowerCase()
  const d = opts.digits ?? 2
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: d, maximumFractionDigits: d }).format(v)
}
/** Fixed decimals so columns align: fixed(v, 2) → 348.22, 255.00 */
export const fixed = (v: number | null | undefined, digits = 2) => v == null || Number.isNaN(v) ? DASH : new Intl.NumberFormat('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v)
/** Headline money: "$4.5 million", "$789k", "$502.55" */
export const usdWords = (v: number | null | undefined) => {
  if (v == null || Number.isNaN(v)) return DASH
  if (Math.abs(v) >= 1e9) return `$${(v / 1e9).toFixed(1).replace(/\.0$/, '')} billion`
  if (Math.abs(v) >= 1e6) return `$${(v / 1e6).toFixed(1).replace(/\.0$/, '')} million`
  return usd(v, { compact: true })
}
export const num = (v: number | null | undefined, digits = 2) => v == null || Number.isNaN(v) ? DASH : new Intl.NumberFormat('en-US', { maximumFractionDigits: digits }).format(v)
/** Share counts: four fixed decimals; six when the count is under 0.0001 but not zero. */
export const shares = (v: number | null | undefined) => v == null ? DASH : v !== 0 && Math.abs(v) < 0.0001 ? fixed(v, 6) : fixed(v, 4)
export const pct = (v: number | null | undefined, digits = 1, signed = true) => v == null || !Number.isFinite(v) ? DASH : `${signed && v > 0 ? '+' : ''}${v.toFixed(digits)}%`
/** Compact USD, or an en dash under a cent (dust and zero read the same). */
export const usdOrDash = (v: number | null | undefined) => v == null || Math.abs(v) < 0.01 ? DASH : usd(v, { compact: true })
export const short = (a: string, n = 4) => a ? `${a.slice(0, 2 + n)}…${a.slice(-n)}` : ''
export const ago = (s: number) => s < 60 ? `${Math.max(0, Math.floor(s))}s` : s < 3600 ? `${Math.floor(s / 60)}m ${Math.floor(s % 60)}s` : s < 86400 ? `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m` : `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h`
/** Countdown text: "3h 12m 08s" above an hour, "12m 08s" under, "now" at zero. */
export const countdown = (untilUnix: number, now = Date.now() / 1000) => {
  const d = Math.floor(untilUnix - now); if (d <= 0) return 'now'
  if (d >= 48 * 3600) return `${Math.floor(d / 86400)}d ${Math.floor((d % 86400) / 3600)}h`
  const h = Math.floor(d / 3600), m = Math.floor((d % 3600) / 60), s = d % 60
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}h ${m}m ${ss}s` : `${m}m ${ss}s`
}
/** Unix seconds for a datetime-local string ("2026-12-02T16:10") read as Eastern time. */
export const etToUnix = (local: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(local); if (!m) return NaN
  const [y, mo, d, h, mi] = m.slice(1).map(Number)
  const guess = Date.UTC(y, mo - 1, d, h, mi)
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(guess))
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value)
  const asEt = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour') % 24, g('minute'))
  return Math.floor((guess - (asEt - guess)) / 1000)
}
export const minutesOf = (seconds: number) => Math.max(1, Math.round(seconds / 60))
/** "1 block", "2 blocks", "1 minute", "16 minutes" */
export const plural = (n: number, word: string, formatted?: string) => `${formatted ?? num(n, 0)} ${word}${n === 1 ? '' : 's'}`
const ET = 'America/New_York'
export const dt = (unix: number, opts: Intl.DateTimeFormatOptions = {}) => new Date(unix * 1000).toLocaleString('en-US', { timeZone: ET, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', ...opts }) + ' ET'
export const dtSec = (unix: number) => new Date(unix * 1000).toLocaleString('en-US', { timeZone: ET, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' }) + ' ET'
export const dtDay = (unix: number) => new Date(unix * 1000).toLocaleString('en-US', { timeZone: ET, month: 'short', day: 'numeric' })
export const dtFull = (unix: number) => new Date(unix * 1000).toLocaleString('en-US', { timeZone: ET, weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' }) + ' ET'
export const timeOnly = (unix: number) => new Date(unix * 1000).toLocaleTimeString('en-US', { timeZone: ET, hour: 'numeric', minute: '2-digit' })
/** Dateline: "Monday 7 December 2026 · 9:21 PM ET" */
/** Phone dateline: "Mon 7 Dec · 9:21 PM ET". */
export const dateShort = (unix: number) => {
  const d = new Date(unix * 1000)
  const day = d.toLocaleDateString('en-GB', { timeZone: ET, weekday: 'short', day: 'numeric', month: 'short' }).replace(/,/g, '')
  return `${day} · ${timeOnly(unix)} ET`
}
export const dateline = (unix: number) => {
  const d = new Date(unix * 1000)
  const day = d.toLocaleDateString('en-GB', { timeZone: ET, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).replace(',', '')
  return `${day} · ${timeOnly(unix)} ET`
}
export const blockNum = (n: number | null | undefined) => n == null ? DASH : n.toLocaleString('en-US')

export const label = (t: string) => ({ CASH_DIVIDEND: 'Dividend reinvested', FORWARD_SPLIT: 'Forward split', REVERSE_SPLIT: 'Reverse split', UNKNOWN: 'Multiplier change' } as Record<string, string>)[t] ?? t.replace(/_/g, ' ').toLowerCase()
export const shortLabel = (t: string) => ({ CASH_DIVIDEND: 'Dividend', FORWARD_SPLIT: 'Split', REVERSE_SPLIT: 'Reverse split', UNKNOWN: 'Multiplier' } as Record<string, string>)[t] ?? t.replace(/_/g, ' ').toLowerCase()
/** Share impact of a multiplier ratio, signed: ×2 → +100.000%, ×0.333 → -66.667% */
export const impact = (ratio: string | number) => pct((Number(ratio) - 1) * 100, 3)
/** "GOOGL reinvests a dividend", "SNDK splits 8 for 1", "SOXX reverse splits 1 for 3" */
export const actionVerb = (type: string, ratio: string | number, tense: 'present' | 'past' = 'present') => {
  const r = Number(ratio); const past = tense === 'past'
  if (type === 'FORWARD_SPLIT') return `${past ? 'split' : 'splits'} ${Number.isInteger(r) ? r : r.toFixed(2)} for 1`
  if (type === 'REVERSE_SPLIT') { const inv = 1 / r; return `${past ? 'reverse split' : 'reverse splits'} 1 for ${Number.isInteger(+inv.toFixed(6)) ? Math.round(inv) : inv.toFixed(2)}` }
  if (type === 'CASH_DIVIDEND') return `${past ? 'reinvested' : 'reinvests'} a dividend of ${impact(ratio)}`
  return `${past ? 'changed' : 'changes'} its multiplier by ${impact(ratio)}`
}
export const sequencerWord = (s?: string | null) => { const v = (s ?? '').toLowerCase(); return !v || v === 'unknown' ? 'status unavailable' : ['ok', 'up', 'healthy', 'active', 'running'].includes(v) ? 'healthy' : v.replace(/_/g, ' ') }
