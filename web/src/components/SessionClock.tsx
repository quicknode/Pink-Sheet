import type { Session } from '../lib/api'
import { useLive } from '../lib/live'
import { countdown } from '../lib/format'

const names: Record<Session['name'], string> = { OVERNIGHT: 'Overnight', PRE: 'Pre-market', REGULAR: 'Regular', POST: 'After hours', CLOSED: 'Closed' }
export default function SessionClock({ session, compact }: { session?: Session; compact?: boolean }) {
  const live = useLive()
  if (!session) return <span className="text-pencil">…</span>
  const open = session.name !== 'CLOSED'
  return (
    <span className="inline-flex items-baseline gap-2.5">
      <span className={compact ? 'fig text-[26px]' : ''}>{names[session.name]}</span>
      <span className="font-typed text-[11.5px] text-ink-2 font-normal">{open ? '' : 'reopens '}{open ? 'next ' : ''}in {countdown(session.nextChangeAt, live.now)}</span>
    </span>
  )
}
