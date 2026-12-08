import { useEffect, useRef, useState } from 'react'
import { useHead, useScrub } from '../lib/live'
import { api } from '../lib/api'
import { blockNum, dtFull } from '../lib/format'

/** Global block scrubber: every module that can read history reads it at this block. Empty = live head. */
export default function Scrubber() {
  const { block, set } = useScrub()
  const { head } = useHead()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [when, setWhen] = useState('')
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    const onClick = (e: MouseEvent) => { if (root.current && !root.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('keydown', onKey); document.addEventListener('mousedown', onClick)
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onClick) }
  }, [open])
  const apply = async () => {
    if (text.trim()) { const n = Number(text.replace(/[^\d]/g, '')); if (n > 0) set(n) }
    else if (when) { const t = Math.floor(new Date(when).getTime() / 1000); const r = await api<{ block: number }>(`/block-at?t=${t}`); set(r.block) }
    setOpen(false)
  }
  const pinned = block != null
  return (
    <div className="relative" ref={root}>
      <button onClick={() => setOpen(!open)} className={`btn ${pinned ? 'btn-pinned' : ''}`}>As of · {pinned ? <span className="font-mono font-semibold normal-case tracking-normal ml-1">Block {blockNum(block)}</span> : 'Live'}</button>
      {open && (
        <div className="absolute right-0 mt-2 w-[320px] bg-paper border border-rule p-6 z-40" style={{ boxShadow: '0 8px 24px rgba(26,25,22,.12)' }}>
          <div className="t-label mb-2">Read the chain at</div>
          <input className="input mb-4" placeholder="Block number" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && apply()} autoFocus />
          <div className="t-label mb-2">Or a moment in your local time</div>
          <input className="input mb-4" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          <div className="flex gap-2">
            <button className="btn btn-primary" onClick={apply}>Apply</button>
            <button className="btn" onClick={() => { set(null); setText(''); setWhen(''); setOpen(false) }}>Back to live</button>
          </div>
          {head && <div className="t-small text-ink-2 mt-4">Head {blockNum(head.number)} · {dtFull(head.timestamp)}</div>}
        </div>
      )}
    </div>
  )
}
