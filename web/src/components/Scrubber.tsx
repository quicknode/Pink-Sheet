import { useState } from 'react'
import { useLive, useScrub } from '../lib/live'
import { api } from '../lib/api'
import { blockNum, dtFull } from '../lib/format'

/** Global block scrubber, drawn as the "as of" date stamp a clerk hits every page with. Empty = live head. */
export default function Scrubber() {
  const { block, set } = useScrub()
  const live = useLive()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [when, setWhen] = useState('')
  const apply = async () => {
    if (text.trim()) { const n = Number(text.replace(/[^\d]/g, '')); if (n > 0) set(n) }
    else if (when) { const t = Math.floor(new Date(when).getTime() / 1000); const r = await api<{ block: number }>(`/block-at?t=${t}`); set(r.block) }
    setOpen(false)
  }
  const pinned = block != null
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className={`stamp ${pinned ? 'stamp-red' : 'stamp-blue'} !transform-none !text-left !px-3 !py-1.5 !leading-tight cursor-pointer hover:opacity-100`} title="Read every page at a chosen block">
        <span className="block text-[9px] tracking-[.2em] opacity-80">As of</span>
        <span className="block text-[13px] font-typed normal-case tracking-normal">{pinned ? `block ${blockNum(block)}` : `live · ${blockNum(live.head?.number)}`}</span>
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-[360px] slip p-4 z-40 rotate-[-0.6deg]">
          <div className="label mb-3">Read the chain at</div>
          <input className="input mb-3" placeholder="block number" value={text} onChange={(e) => setText(e.target.value)} />
          <div className="label mb-1 !normal-case !tracking-normal text-[11px]">or a moment, your local time</div>
          <input className="input mb-4" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          <div className="flex gap-2">
            <button className="btn btn-primary" onClick={apply}>Apply</button>
            <button className="btn" onClick={() => { set(null); setText(''); setWhen(''); setOpen(false) }}>Back to live</button>
          </div>
          {live.head && <div className="font-typed text-[11px] text-ink-2 mt-3">Head {blockNum(live.head.number)} · {dtFull(live.head.timestamp)}</div>}
        </div>
      )}
    </div>
  )
}
