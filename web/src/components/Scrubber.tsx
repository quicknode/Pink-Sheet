import { useEffect, useState } from 'react'
import { useLive, useScrub } from '../lib/live'
import { api } from '../lib/api'
import { blockNum, dtFull } from '../lib/format'

/** Global block scrubber: every module reads chain state at this block. Empty = live head. */
export default function Scrubber() {
  const { block, set } = useScrub()
  const live = useLive()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [when, setWhen] = useState('')
  const [ts, setTs] = useState<number | null>(null)
  useEffect(() => { if (block == null) { setTs(null); return } let a = true; api<any>(`/oracle?block=${block}`).then((o) => { if (a) setTs(o.session ? Number(o.session.nextChangeAt) : null) }).catch(() => {}); return () => { a = false } }, [block])
  void ts
  const apply = async () => {
    if (text.trim()) { const n = Number(text.replace(/[^\d]/g, '')); if (n > 0) set(n) }
    else if (when) { const t = Math.floor(new Date(when).getTime() / 1000); const r = await api<{ block: number }>(`/block-at?t=${t}`); set(r.block) }
    setOpen(false)
  }
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className={`btn ${block != null ? 'border-accent text-accent bg-accent-soft' : ''}`}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
        {block == null ? <span>Live · block <span className="num">{blockNum(live.head?.number)}</span></span> : <span>At block <span className="num">{blockNum(block)}</span></span>}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-[360px] card p-4 z-20" style={{ boxShadow: 'var(--shadow-pop)' }}>
          <div className="label mb-2">Read the chain at</div>
          <input className="input mb-2" placeholder="block number" value={text} onChange={(e) => setText(e.target.value)} />
          <div className="text-[11px] text-ink-3 mb-1">or a moment (your local time)</div>
          <input className="input mb-3" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          <div className="flex gap-2">
            <button className="btn btn-primary" onClick={apply}>Apply</button>
            <button className="btn" onClick={() => { set(null); setText(''); setWhen(''); setOpen(false) }}>Back to live</button>
          </div>
          {live.head && <div className="text-[11px] text-ink-3 mt-3">Head {blockNum(live.head.number)} · {dtFull(live.head.timestamp)}</div>}
        </div>
      )}
    </div>
  )
}
