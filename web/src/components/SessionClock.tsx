import type { Session } from '../lib/api'
import { useNow } from '../lib/live'
import { countdown } from '../lib/format'

const names: Record<Session['name'], string> = { OVERNIGHT: 'Overnight', PRE: 'Pre-market', REGULAR: 'Regular', POST: 'After hours', CLOSED: 'Closed' }
export const sessionName = (s?: Session) => (s ? names[s.name] : 'Loading…')
/** Countdown on the one-second clock, isolated so only this text re-renders. */
export function Countdown({ until, prefix = '' }: { until: number; prefix?: string }) { const now = useNow(1000); return <>{prefix}{countdown(until, now)}</> }
