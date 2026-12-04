import type { Session } from '../lib/api'
import { useLive } from '../lib/live'
import { countdown } from '../lib/format'

const names: Record<Session['name'], string> = { OVERNIGHT: 'Overnight', PRE: 'Pre-market', REGULAR: 'Regular', POST: 'After hours', CLOSED: 'Closed' }
export default function SessionClock({ session, compact }: { session?: Session; compact?: boolean }) {
  const live = useLive()
  if (!session) return <span className="text-ink-3">…</span>
  const open = session.name !== 'CLOSED'
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className={`inline-block w-2.5 h-2.5 rounded-full ${open ? 'bg-up shadow-[0_0_12px_rgba(53,208,127,.8)]' : 'bg-ink-4'}`} />
      <span className={compact ? 'display text-[28px] font-bold' : ''}>{names[session.name]}</span>
      <span className="text-[12px] text-ink-3 font-normal font-sans">{session.name === 'CLOSED' ? 'reopens' : 'next'} in {countdown(session.nextChangeAt, live.now)}</span>
    </span>
  )
}
