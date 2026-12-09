import { Fragment, memo, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { FlightRow, Token } from '../lib/api'
import { StageWord, Progress, Age, Empty, Cols, W, Th, useSort, Band, BandWidth, sumW, symW } from './ui'
import { useBp, type Bp } from '../lib/live'
import { TokenCell } from './TokenMark'
import { InlineTicket, rowKey, STAGES } from './Ticket'
import { usd, num, shares, short, blockNum } from '../lib/format'
import { PAGE } from '../lib/constants'

/** The settlement ledger: sortable rows, a page of 60 with "Show more", one inline ticket at a time with `?tx=` in the URL.
 *  Shared by the Departures board (with a token column) and the tear sheet (without). */
export function Ledger({ rows, names, showToken, total, emptyText, loading }: { rows: FlightRow[]; names?: Map<string, Token>; showToken: boolean; total?: number; emptyText: string; loading?: boolean }) {
  const [params, setParams] = useSearchParams()
  const [open, setOpen] = useState<string | null>(null)
  const [openRow, setOpenRow] = useState<FlightRow | null>(null)
  const [limit, setLimit] = useState(PAGE)
  const openRef = useRef<string | null>(null)
  // keep the open row in the list even when it has left the window
  const list = useMemo(() => { if (openRow && !rows.some((r) => rowKey(r) === rowKey(openRow))) return [openRow, ...rows]; return rows }, [rows, openRow])
  const keys = useMemo(() => ({ shares: (r: FlightRow) => r.shares, usd: (r: FlightRow) => r.usd, block: (r: FlightRow) => r.block, age: (r: FlightRow) => -r.ts, stage: (r: FlightRow) => STAGES.indexOf(r.stage) }), [])
  const { sorted, key, dir, onSort } = useSort(list, keys); const sort = { key, dir, onSort }
  const setTxParam = useCallback((h: string | null) => { const n = new URLSearchParams(window.location.search); if (h) n.set('tx', h); else n.delete('tx'); setParams(n, { replace: true }) }, [setParams])
  const toggle = useCallback((r: FlightRow) => { const k = rowKey(r); const next = openRef.current === k ? null : k; openRef.current = next; setOpen(next); setOpenRow(next ? r : null); setTxParam(next ? r.txHash : null) }, [setTxParam])
  useEffect(() => { const h = params.get('tx'); if (h && !openRef.current) { const r = rows.find((x) => x.txHash === h); if (r) { openRef.current = rowKey(r); setOpen(openRef.current); setOpenRow(r) } } /* eslint-disable-next-line */ }, [rows.length])
  const bp = useBp(); const { md, lg } = bp
  // essential: Token (when shown), USD, ticks, plus Age on the token-less ledger; the Stage word joins from 768 on the token ledger (the ticks
  // carry it on a phone, so Departures fits 358px without a band); secondary (≥1024): Shares, Age, Block; tertiary (≥768): From, To
  const ageOn = showToken ? lg : true; const stageOn = showToken ? md : true
  const widths = [showToken && symW(md), lg && W.shares, W.usd, md && W.addr, md && W.addr, lg && W.block, ageOn && W.age, stageOn && W.stage, W.ticks]
  const cols = widths.filter((w) => w !== false).length
  if (loading) return <div className="border border-rule" style={{ height: 240 }} />
  if (!list.length) return <Empty>{emptyText}</Empty>
  const capped = total != null && total > rows.length
  const table = (
    <table>
      <Cols widths={widths} />
      <thead><tr>{showToken && <Th>Token</Th>}{lg && <Th k="shares" sort={sort} num>Shares</Th>}<Th k="usd" sort={sort} num>USD</Th>{md && <Th>From</Th>}{md && <Th>To</Th>}{lg && <Th k="block" sort={sort} num>Block</Th>}{ageOn && <Th k="age" sort={sort} num>Age</Th>}{stageOn && <Th k="stage" sort={sort}>Stage</Th>}<Th>R · P · C · F</Th></tr></thead>
      <tbody>
        {sorted.slice(0, limit).map((r, i) => (
          <Fragment key={rowKey(r)}>
            <Row row={r} name={showToken ? names?.get(r.token.toLowerCase())?.name : undefined} showToken={showToken} eager={i < 12} open={open === rowKey(r)} onToggle={toggle} bp={bp} ageOn={ageOn} stageOn={stageOn} />
            {open === rowKey(r) && <tr><td colSpan={cols} className="p-0 border-b border-rule span"><TicketCell hash={r.txHash} /></td></tr>}
          </Fragment>
        ))}
        {list.length > limit && <tr><td colSpan={cols} className="p-0 span"><button className="t-label text-ink w-full h-11 xl:h-8 hover:bg-paper-2" onClick={() => setLimit(limit + PAGE)}>Show {Math.min(PAGE, list.length - limit)} more</button></td></tr>}
        {list.length <= limit && capped && <tr><td colSpan={cols} className="t-caption text-ink-2 h-8 text-center span">Showing the newest {num(rows.length, 0)} of {num(total!, 0)}.</td></tr>}
      </tbody>
    </table>
  )
  // always a band: it is inert when the table fits
  return <Band min={sumW(widths)}>{table}</Band>
}

/** The inline ticket spans the band's visible width, not the scrolled table, so it never hides behind the gutter. */
function TicketCell({ hash }: { hash: string }) {
  const w = useContext(BandWidth); const { xl } = useBp()
  return <div className="bg-paper-2 px-4 py-4 md:px-6 md:py-6 max-xl:sticky max-xl:left-0" style={!xl && w ? { width: w } : undefined}><InlineTicket hash={hash} /></div>
}

const renderStats = { total: 0, rerenders: 0, seen: new Set<string>() }
const Row = memo(function Row({ row: r, name, showToken, eager, open, onToggle, bp, ageOn, stageOn }: { row: FlightRow; name?: string; showToken: boolean; eager: boolean; open: boolean; onToggle: (r: FlightRow) => void; bp: Bp; ageOn: boolean; stageOn: boolean }) {
  if (import.meta.env.DEV) { renderStats.total++; const k = rowKey(r); if (renderStats.seen.has(k)) renderStats.rerenders++; else renderStats.seen.add(k) }
  const { md, lg } = bp
  return (
    <tr className={`row-hover cursor-pointer ${open ? 'row-open' : ''}`} onClick={() => onToggle(r)}>
      {showToken && <td className="td"><TokenCell symbol={r.symbol} name={name} eager={eager} /></td>}
      {lg && <td className="td num">{shares(r.shares)}</td>}
      <td className="td num">{usd(r.usd)}</td>
      {md && <td className="td text-ink-2">{short(r.from)}</td>}
      {md && <td className="td text-ink-2">{short(r.to)}</td>}
      {lg && <td className="td num text-ink-2">{blockNum(r.block)}</td>}
      {ageOn && <td className="td num text-ink-2"><Age ts={r.ts} /></td>}
      {stageOn && <td className="td"><StageWord stage={r.stage} /></td>}
      <td className="td"><Progress stage={r.stage} /></td>
    </tr>
  )
}, (a, b) => a.row.txHash === b.row.txHash && a.row.logIndex === b.row.logIndex && a.row.stage === b.row.stage && a.row.usd === b.row.usd && a.row.shares === b.row.shares && a.name === b.name && a.open === b.open && a.onToggle === b.onToggle && a.bp.md === b.bp.md && a.bp.lg === b.bp.lg && a.ageOn === b.ageOn && a.stageOn === b.stageOn) // eager only matters on first mount
if (import.meta.env.DEV) (window as unknown as { __rowRenders: () => { total: number; rerenders: number } }).__rowRenders = () => ({ total: renderStats.total, rerenders: renderStats.rerenders })
