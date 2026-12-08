import { Fragment, memo, useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useFetch } from '../lib/useFetch'
import { useCoarseHead, useFlight, useScrub, useNow } from '../lib/live'
import type { Flight as FlightT, FlightRow, Token, TxLookup } from '../lib/api'
import { api } from '../lib/api'
import { Lead, F, Sec, PullFigures, LiveValue, LiveOnly, StageWord, Progress, Age, Empty, Box, Cols, W, Th, useSort, stageWord, stageClass } from '../components/ui'
import TokenMark, { TokenCell } from '../components/TokenMark'
import { usd, usdWords, num, shares, short, ago, blockNum, dtSec, dtFull } from '../lib/format'

const STAGES = ['SOFT', 'POSTED', 'SAFE', 'FINALIZED'] as const
const PAGE = 60
const txCache = new Map<string, Promise<TxLookup>>()
const lookup = (h: string) => { let p = txCache.get(h); if (!p) { p = api<TxLookup>(`/tx/${h}`).catch((e) => ({ error: (e as Error).message })); txCache.set(h, p) } return p }
const rowKey = (r: FlightRow) => `${r.txHash}-${r.logIndex}`

export default function Flight() {
  const live = useCoarseHead(); const liveFlight = useFlight(); const { block } = useScrub()
  const [params, setParams] = useSearchParams()
  const urlTx = params.get('tx') ?? ''
  const [hash, setHash] = useState(urlTx)
  const [tx, setTx] = useState<TxLookup | null>(null)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [openRow, setOpenRow] = useState<FlightRow | null>(null)
  // one source: the live stream while connected, the polled set otherwise
  const { data } = useFetch<FlightT>('/flight?limit=300', live.connected ? 0 : 5000)
  const { data: tokens } = useFetch<Token[]>('/tokens', 0)
  const byAddr = useMemo(() => new Map((tokens ?? []).map((t) => [t.address.toLowerCase(), t])), [tokens])
  const flight = live.connected && liveFlight ? liveFlight : data
  const rows = flight?.rows ?? []
  const byStage = useMemo(() => STAGES.map((s) => { const b = flight?.byStage?.find((x) => x.stage === s); return { s, n: b?.count ?? 0, usd: b?.usd ?? 0 } }), [flight])
  const [filter, setFilter] = useState<string>('')
  const [limit, setLimit] = useState(PAGE)
  const shown = useMemo(() => {
    const list = rows.filter((r) => (!filter || r.symbol === filter) && r.shares > 0.00001)
    // keep the open row in the list even when it has left the window
    if (openRow && !list.some((r) => rowKey(r) === rowKey(openRow))) list.unshift(openRow)
    return list
  }, [rows, filter, openRow])
  const symbols = useMemo(() => [...new Set(rows.map((r) => r.symbol))].sort(), [rows])
  const keys = useMemo(() => ({ shares: (r: FlightRow) => r.shares, usd: (r: FlightRow) => r.usd, block: (r: FlightRow) => r.block, age: (r: FlightRow) => -r.ts, stage: (r: FlightRow) => STAGES.indexOf(r.stage) }), [])
  const { sorted, key, dir, onSort } = useSort(shown, keys); const sort = { key, dir, onSort }

  const setTxParam = useCallback((h: string | null) => { const n = new URLSearchParams(window.location.search); if (h) n.set('tx', h); else n.delete('tx'); setParams(n, { replace: true }) }, [setParams])
  const follow = async (h = hash) => {
    if (!/^0x[0-9a-fA-F]{64}$/.test(h)) { setTx({ error: 'Enter a 64-character transaction hash starting with 0x.' }); return }
    setBusy(true); setTxParam(h)
    try { setTx(await lookup(h)) } finally { setBusy(false) }
  }
  useEffect(() => { if (urlTx && /^0x[0-9a-fA-F]{64}$/.test(urlTx)) follow(urlTx) /* eslint-disable-next-line */ }, [])
  const toggle = useCallback((r: FlightRow) => {
    const k = rowKey(r)
    setOpen((cur) => { const next = cur === k ? null : k; setOpenRow(next ? r : null); setTxParam(next ? r.txHash : null); return next })
  }, [setTxParam])

  const headline = !flight ? 'Loading the latest edition' : <>{num(flight.count, 0)} transfers await finality on Ethereum, worth {usdWords(flight.valueUsd)}</>
  const deck = flight && live.head && live.finality && <>
    The head is at block <F>{blockNum(live.head.number)}</F>; the safe tag trails by <F>{blockNum(live.head.number - live.finality.safe)} blocks</F> and the finalized tag by <F>{blockNum(live.head.number - live.finality.finalized)}</F>. {num(byStage[0].n, 0)} transfers have been received, {num(byStage[1].n, 0)} posted to Ethereum, {num(byStage[2].n, 0)} cleared and {num(byStage[3].n, 0)} are final.
  </>
  return (
    <div className="flex flex-col gap-12">
      <div className="grid grid-cols-12 gap-7">
        <div className="col col-span-8">
          <Lead kicker="Settlement" headline={headline} deck={deck} />
          <PullFigures items={byStage.map((b) => ({ label: <span className={stageClass(b.s)}>{stageWord(b.s)}</span>, value: <LiveValue>{num(b.n, 0)}</LiveValue>, note: <LiveValue>{usd(b.usd, { compact: true })}</LiveValue> }))} />
        </div>
        <div className="col col-span-4">
          <Box title="Look up a transaction">
            <div className="t-small text-ink-2 mb-3">Any Robinhood Chain Mainnet transaction hash</div>
            <div className="flex gap-3 items-end">
              <input className="input" placeholder="0x…" value={hash} onChange={(e) => setHash(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && follow()} />
              <button className="btn btn-primary shrink-0" onClick={() => follow()} disabled={busy}>{busy ? 'Working…' : 'Look up'}</button>
            </div>
            {tx?.error && <div className="t-body text-red mt-3">{tx.error}</div>}
          </Box>
        </div>
      </div>

      {tx && !tx.error && <Ticket tx={tx} />}

      <Sec title="Departures" right={<>
        <select className="input w-40" value={filter} onChange={(e) => { setFilter(e.target.value); setLimit(PAGE) }}><option value="">All tokens</option>{symbols.map((s) => <option key={s}>{s}</option>)}</select>
        <span>{num(shown.length, 0)} lines</span>
      </>}>
        {block != null && <LiveOnly />}
        <div className="t-small text-ink-2 mb-3">Received = sequenced · Posted = batch on Ethereum · Cleared = safe · Final = finalized. Click a line to open its ticket.</div>
        {!flight ? <div className="border border-rule" style={{ height: 240 }} /> : !shown.length ? <Empty>No transfers in flight.</Empty> : (
          <table>
            <Cols widths={[W.symbol, W.shares, W.usd, W.addr, W.addr, W.block, W.age, W.stage, undefined]} />
            <thead><tr><Th>Token</Th><Th k="shares" sort={sort} num>Shares</Th><Th k="usd" sort={sort} num>USD</Th><Th>From</Th><Th>To</Th><Th k="block" sort={sort} num>Block</Th><Th k="age" sort={sort} num>Age</Th><Th k="stage" sort={sort}>Stage</Th><Th>R · P · C · F</Th></tr></thead>
            <tbody>
              {sorted.slice(0, limit).map((r, i) => (
                <Fragment key={rowKey(r)}>
                  <Row row={r} name={byAddr.get(r.token.toLowerCase())?.name} eager={i < 12} open={open === rowKey(r)} onToggle={toggle} />
                  {open === rowKey(r) && <tr><td colSpan={9} className="p-0 border-b border-rule"><div className="bg-paper-2 px-6 py-6"><InlineTicket hash={r.txHash} /></div></td></tr>}
                </Fragment>
              ))}
              {shown.length > limit && <tr><td colSpan={9} className="p-0"><button className="t-label text-ink w-full h-8 hover:bg-paper-2" onClick={() => setLimit(limit + PAGE)}>Show {Math.min(PAGE, shown.length - limit)} more</button></td></tr>}
            </tbody>
          </table>
        )}
      </Sec>
    </div>
  )
}

const renderStats = { total: 0, rerenders: 0, seen: new Set<string>() }
const Row = memo(function Row({ row: r, name, eager, open, onToggle }: { row: FlightRow; name?: string; eager: boolean; open: boolean; onToggle: (r: FlightRow) => void }) {
  if (import.meta.env.DEV) { renderStats.total++; const k = rowKey(r); if (renderStats.seen.has(k)) renderStats.rerenders++; else renderStats.seen.add(k) }
  return (
    <tr className={`row-hover cursor-pointer ${open ? 'row-open' : ''}`} onClick={() => onToggle(r)}>
      <td className="td"><TokenCell symbol={r.symbol} name={name} eager={eager} /></td>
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

function InlineTicket({ hash }: { hash: string }) {
  const [tx, setTx] = useState<TxLookup | null>(null)
  useEffect(() => { let alive = true; lookup(hash).then((t) => { if (alive) setTx(t) }); return () => { alive = false } }, [hash])
  if (!tx) return <div className="t-body text-ink-2">Loading…</div>
  if (tx.error) return <div className="t-body text-red">{tx.error}</div>
  return <Ticket tx={tx} />
}

export function Ticket({ tx }: { tx: TxLookup }) {
  const now = useNow(15000)
  const f = tx.finality; const rc = tx.receipt
  if (!rc) return <div className="t-body text-ink-2">Not found on Robinhood Chain Mainnet.</div>
  const est = f?.estimates
  const idx = STAGES.indexOf(f?.stage as typeof STAGES[number])
  const included = tx.transfers?.[0]?.ts
  return (
    <div className="grid grid-cols-12 gap-7">
      <div className="col col-span-8">
        <div className="flex items-center gap-4 t-small text-ink-2 mb-3 flex-wrap">
          <span>Tx <span className="text-ink">{short(rc.transactionHash, 8)}</span></span>
          <span>Block <span className="text-ink">{blockNum(Number(rc.blockNumber))}</span></span>
          {f?.batchNumber != null && <span>Batch <span className="text-ink">#{f.batchNumber}</span></span>}
          {f?.l1Confirmations != null && <span><span className="text-ink">{num(f.l1Confirmations, 0)}</span> L1 confirmations</span>}
          {f?.l1BatchTx && <a href={`https://etherscan.io/tx/${f.l1BatchTx}`} target="_blank" rel="noreferrer">L1 batch tx ↗</a>}
          <a href={`https://robinhoodchain.blockscout.com/tx/${rc.transactionHash}`} target="_blank" rel="noreferrer">Explorer ↗</a>
          {f?.error && <span className="text-red">{f.error}</span>}
        </div>
        <div className="grid grid-cols-4 border-y border-rule">
          {STAGES.map((s, i) => {
            const done = i <= idx
            const when = s === 'SAFE' ? est?.safeAt : s === 'FINALIZED' ? est?.finalizedAt : null
            const eta = when ? `about ${ago(Math.max(0, when - now))}` : s === 'POSTED' ? 'about 40 s after inclusion' : s === 'SAFE' ? '6 to 13 min' : '13 to 19 min'
            return (
              <div key={s} className="h-20 pl-[14px] first:pl-0 border-l border-rule first:border-l-0 flex flex-col justify-center">
                <div className="t-label text-ink-2">{i + 1}</div>
                <div className={`inline-flex items-center gap-2 ${done ? 't-figure text-ink' : 't-body text-ink-2'}`}><span className={`tick ${done ? 'tick-on' : ''}`} />{stageWord(s)}</div>
                <div className="t-small text-ink-2">{done ? (s === 'SOFT' && included ? dtSec(included) : 'Reached') : eta}</div>
              </div>
            )
          })}
        </div>
        {f?.warnings?.length ? <div className="t-small text-ink-2 mt-3">{f.warnings.join(' · ')}</div> : null}
      </div>
      <div className="col col-span-4">
        <div className="t-label text-ink border-b border-ink pb-[5px] mb-1">Stock token transfers in this tx</div>
        {tx.transfers?.length ? tx.transfers.map((t: FlightRow) => (
          <div key={t.logIndex} className="flex items-center gap-2 h-8 border-b border-rule t-body">
            <TokenMark symbol={t.symbol} eager /><span className="font-bold tracking-[0.02em]">{t.symbol}</span><span className="ml-auto text-ink-2">{shares(t.shares)} sh</span><span className="w-20 text-right">{usd(t.usd)}</span><Link to={`/wallet?a=${t.to}`}>{short(t.to)}</Link>
          </div>
        )) : <div className="t-body text-ink-2 py-2">None indexed for this hash.</div>}
        {included ? <div className="t-small text-ink-2 mt-3">Included {dtFull(included)}</div> : null}
      </div>
    </div>
  )
}
