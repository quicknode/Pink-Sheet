import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useHead, useScrub, useBp } from '../lib/live'
import { api } from '../lib/api'
import { blockNum, dateline, dateShort, etToUnix } from '../lib/format'
import { LiveValue } from './ui'
import { TOPLINE_M } from '../lib/constants'

const blocks = new Map<number, Promise<{ number: number; hash: string; timestamp: number }>>()
export const blockInfo = (n: number) => { let p = blocks.get(n); if (!p) { p = api<{ number: number; hash: string; timestamp: number }>(`/block/${n}`); blocks.set(n, p) } return p }

/** The dateline is the edition control: live it reads the head; pinned it reads the chosen block in red. */
export default function Edition({ compact, dot }: { compact?: boolean; dot?: ReactNode }) {
  const { head } = useHead(); const { block, set } = useScrub(); const { md } = useBp()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState(''); const [when, setWhen] = useState('')
  const [ts, setTs] = useState<number | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const root = useRef<HTMLSpanElement>(null)
  useEffect(() => { if (block == null) { setTs(null); return } let alive = true; setTs(null); blockInfo(block).then((b) => { if (alive) setTs(b.timestamp) }).catch(() => {}); return () => { alive = false } }, [block])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    const onClick = (e: MouseEvent) => { if (root.current && !root.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('keydown', onKey); document.addEventListener('mousedown', onClick)
    // phone: lock the page in place (overflow:hidden alone does not stop iOS touch scrolling), restore the scroll position on close
    const y = window.scrollY; const b = document.body
    if (!md) { b.classList.add('lock'); b.style.top = `-${y}px` }
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onClick); if (!md) { b.classList.remove('lock'); b.style.top = ''; window.scrollTo(0, y) } }
  }, [open, md])
  const apply = async () => {
    setErr(null)
    if (text.trim()) {
      const n = Number(text.replace(/[^\d]/g, ''))
      if (!(n > 0)) { setErr('Enter a block number.'); return }
      if (head && n > head.number) { setErr('Block is above the head.'); return }
      set(n)
    } else if (when) {
      const t = etToUnix(when); if (!Number.isFinite(t)) { setErr('Enter a date and time.'); return }
      if (head && t > head.timestamp) { setErr('That moment is after the head.'); return }
      const r = await api<{ block: number }>(`/block-at?t=${t}`); set(r.block)
    } else return
    setOpen(false); setText(''); setWhen('')
  }
  const link = (label: string, on: () => void, expanded?: boolean) => <button type="button" className={`link underline decoration-dotted underline-offset-[3px] hover:decoration-solid ${md ? '' : 'hit'}`} onClick={on} aria-expanded={expanded}>{label}</button>
  const sheet = open && (
    <div className={`bg-paper border border-rule z-40 text-left ${md ? 'absolute left-0 top-full mt-2 w-[280px] p-6' : 'fixed left-0 right-0 p-4 border-x-0'}`} style={{ boxShadow: '0 8px 24px rgba(31,26,23,.14)', top: md ? undefined : TOPLINE_M }}>
      <div className="t-label text-ink mb-2">Choose an edition</div>
      <input className="input mb-3" placeholder="Block number" inputMode="numeric" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && apply()} autoFocus={md} />
      <div className="t-label text-ink mb-2">Or a date and time, Eastern</div>
      <input className="input mb-4" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && apply()} />
      {err && <div className="t-body text-red mb-3">{err}</div>}
      <div className="flex gap-2">
        <button className={`btn btn-primary ${md ? '' : 'flex-1'}`} onClick={apply}>Open edition</button>
        {block != null && <button className={`btn ${md ? '' : 'flex-1'}`} onClick={() => { set(null); setText(''); setWhen(''); setOpen(false) }}>Back to live</button>}
      </div>
    </div>
  )
  if (compact) return (
    <span ref={root} className="contents">
      <span className="flex items-center justify-between gap-3 min-w-0">
        <span className="truncate" onClick={() => open && setOpen(false)}>{block == null
          ? <>Block <LiveValue className="text-ink font-semibold">{blockNum(head?.number)}</LiveValue> · {head ? dateShort(head.timestamp) : 'Loading…'}</>
          : <span className="text-red">Edition: <span className="font-semibold">block {blockNum(block)}</span> · {ts != null ? dateShort(ts) : 'Loading…'}</span>}</span>
        {dot}
      </span>
      <span className="flex items-center gap-2 min-h-5">
        {link(block == null ? 'Read a past edition' : 'Change edition', () => setOpen(!open), open)}
        {block != null && <> · {link('Back to live', () => set(null))}</>}
      </span>
      {sheet}
    </span>
  )
  return (
    <span ref={root} className="relative">
      {block == null
        ? <>Block <LiveValue className="text-ink font-semibold">{blockNum(head?.number)}</LiveValue> · {head ? dateline(head.timestamp) : 'Loading…'}</>
        : <span className="text-red">Edition: <span className="font-semibold">block {blockNum(block)}</span> · {ts != null ? dateline(ts) : 'Loading…'}</span>}
      {' · '}
      {link(block == null ? 'Read a past edition' : 'Change edition', () => setOpen(!open), open)}
      {block != null && <> · {link('Back to live', () => set(null))}</>}
      {sheet}
    </span>
  )
}
