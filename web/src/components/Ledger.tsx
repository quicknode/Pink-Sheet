import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { FlightRow, Token } from '../lib/api'
import { StageWord, Progress, Age, Empty, Cols, W, Th, useSort } from './ui'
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
  const cols = showToken ? 9 : 8
  if (loading) return <div className="border border-rule" style={{ height: 240 }} />
  if (!list.length) return <Empty>{emptyText}</Empty>
  const capped = total != null && total > rows.length
  return (
    <table>
      <Cols widths={showToken ? [W.symbol, W.shares, W.usd, W.addr, W.addr, W.block, W.age, W.stage, undefined] : [W.shares, W.usd, W.addr, W.addr, W.block, W.age, W.stage, undefined]} />
      <thead><tr>{showToken && <Th>Token</Th>}<Th k="shares" sort={sort} num>Shares</Th><Th k="usd" sort={sort} num>USD</Th><Th>From</Th><Th>To</Th><Th k="block" sort={sort} num>Block</Th><Th k="age" sort={sort} num>Age</Th><Th k="stage" sort={sort}>Stage</Th><Th>R · P · C · F</Th></tr></thead>
      <tbody>
        {sorted.slice(0, limit).map((r, i) => (
          <Fragment key={rowKey(r)}>
            <Row row={r} name={showToken ? names?.get(r.token.toLowerCase())?.name : undefined} showToken={showToken} eager={i < 12} open={open === rowKey(r)} onToggle={toggle} />
            {open === rowKey(r) && <tr><td colSpan={cols} className="p-0 border-b border-rule"><div className="bg-paper-2 px-6 py-6"><InlineTicket hash={r.txHash} /></div></td></tr>}
          </Fragment>
        ))}
        {list.length > limit && <tr><td colSpan={cols} className="p-0"><button className="t-label text-ink w-full h-8 hover:bg-paper-2" onClick={() => setLimit(limit + PAGE)}>Show {Math.min(PAGE, list.length - limit)} more</button></td></tr>}
        {list.length <= limit && capped && <tr><td colSpan={cols} className="t-caption text-ink-2 h-8 text-center">Showing the newest {num(rows.length, 0)} of {num(total!, 0)}.</td></tr>}
      </tbody>
    </table>
  )
}

const renderStats = { total: 0, rerenders: 0, seen: new Set<string>() }
const Row = memo(function Row({ row: r, name, showToken, eager, open, onToggle }: { row: FlightRow; name?: string; showToken: boolean; eager: boolean; open: boolean; onToggle: (r: FlightRow) => void }) {
  if (import.meta.env.DEV) { renderStats.total++; const k = rowKey(r); if (renderStats.seen.has(k)) renderStats.rerenders++; else renderStats.seen.add(k) }
  return (
    <tr className={`row-hover cursor-pointer ${open ? 'row-open' : ''}`} onClick={() => onToggle(r)}>
      {showToken && <td className="td"><TokenCell symbol={r.symbol} name={name} eager={eager} /></td>}
      <td className="td num">{shares(r.shares)}</td>
      <td className="td num">{usd(r.usd)}</td>
      <td className="td text-ink-2">{short(r.from)}</td>
      <td className="td text-ink-2">{short(r.to)}</td>
      <td className="td num text-ink-2">{blockNum(r.block)}</td>
      <td className="td num text-ink-2"><Age ts={r.ts} /></td>
      <td className="td"><StageWord stage={r.stage} /></td>
      <td className="td"><Progress stage={r.stage} /></td>
    </tr>
  )
}, (a, b) => a.row.txHash === b.row.txHash && a.row.logIndex === b.row.logIndex && a.row.stage === b.row.stage && a.row.usd === b.row.usd && a.row.shares === b.row.shares && a.name === b.name && a.open === b.open && a.onToggle === b.onToggle) // eager only matters on first mount
if (import.meta.env.DEV) (window as unknown as { __rowRenders: () => { total: number; rerenders: number } }).__rowRenders = () => ({ total: renderStats.total, rerenders: renderStats.rerenders })
