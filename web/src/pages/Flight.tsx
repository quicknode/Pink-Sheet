import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useFetch } from '../lib/useFetch'
import { useLive } from '../lib/live'
import type { Flight as FlightT, FlightRow } from '../lib/api'
import { api } from '../lib/api'
import { Card, Stat, Pill, stageTone, Empty, Spinner } from '../components/ui'
import { usd, num, shares, short, ago, blockNum, dtFull } from '../lib/format'

const STAGES = ['SOFT', 'POSTED', 'SAFE', 'FINALIZED'] as const

export default function Flight() {
  const live = useLive()
  const [params, setParams] = useSearchParams()
  const [hash, setHash] = useState(params.get('tx') ?? '')
  const [tx, setTx] = useState<any | null>(null)
  const [busy, setBusy] = useState(false)
  const { data } = useFetch<FlightT>('/flight?limit=300', 5000)
  const flight = live.flight && live.flight.rows.length >= (data?.rows.length ?? 0) ? live.flight : data
  const rows = flight?.rows ?? []
  const byStage = useMemo(() => STAGES.map((s) => { const b = flight?.byStage?.find((x) => x.stage === s); return { s, n: b?.count ?? 0, usd: b?.usd ?? 0 } }), [flight])
  const [filter, setFilter] = useState<string>('')
  const shown = rows.filter((r) => !filter || r.symbol === filter)
  const symbols = useMemo(() => [...new Set(rows.map((r) => r.symbol))].sort(), [rows])

  const follow = async (h = hash) => {
    if (!/^0x[0-9a-fA-F]{64}$/.test(h)) return
    setBusy(true); setParams({ tx: h })
    try { setTx(await api(`/tx/${h}`)) } catch (e) { setTx({ error: (e as Error).message }) } finally { setBusy(false) }
  }

  return (
    <div className="flex flex-col gap-5 rise">
      <div className="grid grid-cols-5 gap-4">
        <Stat dark label="In flight" value={usd(flight?.valueUsd, { compact: true })} sub={`${num(flight?.count ?? 0, 0)} transfers · ${blockNum(flight?.lagBlocks)} blocks to finality`} />
        {byStage.map((b) => <Stat key={b.s} label={b.s} value={num(b.n, 0)} sub={usd(b.usd, { compact: true })} />)}
      </div>

      <Card title="Follow a transaction" right={busy ? <Spinner /> : null}>
        <div className="flex gap-2">
          <input className="input" placeholder="0x… transaction hash from the Robinhood Chain explorer" value={hash} onChange={(e) => setHash(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && follow()} />
          <button className="btn btn-primary" onClick={() => follow()}>Follow</button>
        </div>
        {tx && <TxPanel tx={tx} now={live.now} />}
      </Card>

      <Card title="Departures" pad={false} right={
        <div className="flex items-center gap-2">
          <select className="input py-1.5 w-40" value={filter} onChange={(e) => setFilter(e.target.value)}><option value="">All tokens</option>{symbols.map((s) => <option key={s}>{s}</option>)}</select>
          <span className="text-[12px] text-ink-3">{num(shown.length, 0)} rows</span>
        </div>}>
        <Board rows={shown} now={live.now} onFollow={(h) => { setHash(h); follow(h) }} />
      </Card>
    </div>
  )
}

function Board({ rows, now, onFollow }: { rows: FlightRow[]; now: number; onFollow: (h: string) => void }) {
  if (!rows.length) return <Empty>Nothing in flight.</Empty>
  return (
    <div className="max-h-[640px] overflow-auto">
      <table className="w-full">
        <thead className="sticky top-0 bg-panel z-10"><tr><th className="th">Token</th><th className="th">Shares</th><th className="th">USD</th><th className="th">From</th><th className="th">To</th><th className="th">Block</th><th className="th">Age</th><th className="th">Stage</th><th className="th">Progress</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={`${r.txHash}-${r.logIndex}-${i}`} className="hover:bg-panel-2 cursor-pointer" onClick={() => onFollow(r.txHash)}>
              <td className="td font-semibold">{r.symbol}</td>
              <td className="td num">{shares(r.shares)}</td>
              <td className="td num">{usd(r.usd)}</td>
              <td className="td num text-ink-2">{short(r.from)}</td>
              <td className="td num text-ink-2">{short(r.to)}</td>
              <td className="td num text-ink-2">{blockNum(r.block)}</td>
              <td className="td num text-ink-2">{ago(now - r.ts)}</td>
              <td className="td"><Pill tone={stageTone(r.stage)}>{r.stage}</Pill></td>
              <td className="td w-40"><Progress stage={r.stage} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Progress({ stage }: { stage: string }) {
  const i = STAGES.indexOf(stage as any)
  return (
    <div className="flex items-center gap-1">
      {STAGES.map((s, k) => <div key={s} className={`h-1.5 flex-1 rounded-full ${k <= i ? (k === 3 ? 'bg-up' : 'bg-ink') : 'bg-line'}`} title={s} />)}
    </div>
  )
}

function TxPanel({ tx, now }: { tx: any; now: number }) {
  if (tx.error) return <div className="mt-4 text-[13px] text-down">{tx.error}</div>
  const f = tx.finality; const rc = tx.receipt
  if (!rc) return <div className="mt-4 text-[13px] text-ink-3">Not found on Robinhood Chain mainnet.</div>
  const est = f?.estimates
  return (
    <div className="mt-4 grid grid-cols-3 gap-4">
      <div className="col-span-2 rounded-xl border border-line-2 bg-panel-2 p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2"><Pill tone={stageTone(f?.stage ?? 'SOFT')}>{f?.stage ?? '…'}</Pill><span className="text-[12px] text-ink-3">block <span className="num">{blockNum(Number(rc.blockNumber))}</span></span>{f?.batchNumber != null && <span className="text-[12px] text-ink-3">· batch <span className="num">#{f.batchNumber}</span></span>}{f?.l1BatchTx && <a className="text-[12px] text-accent" href={`https://etherscan.io/tx/${f.l1BatchTx}`} target="_blank" rel="noreferrer">L1 batch tx</a>}{f?.error && <span className="text-[12px] text-down">{f.error}</span>}</div>
          <a className="text-[12px] text-accent" href={`https://robinhoodchain.blockscout.com/tx/${rc.transactionHash}`} target="_blank" rel="noreferrer">Explorer</a>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {STAGES.map((s, i) => {
            const idx = STAGES.indexOf(f?.stage); const done = i <= idx
            const when = s === 'SAFE' ? est?.safeAt : s === 'FINALIZED' ? est?.finalizedAt : null
            return (
              <div key={s} className={`rounded-lg p-3 border ${done ? 'bg-ink text-white border-ink' : 'bg-panel border-line'}`}>
                <div className={`text-[11px] font-semibold ${done ? 'text-white/70' : 'text-ink-3'}`}>{s}</div>
                <div className="text-[12px] mt-1">{done ? 'reached' : when ? `~${ago(Math.max(0, when - now))}` : s === 'POSTED' ? '~40 s after inclusion' : s === 'SAFE' ? '~6 to 13 min' : '~13 to 19 min'}</div>
              </div>
            )
          })}
        </div>
        {f?.warnings?.length ? <div className="text-[11px] text-ink-3 mt-3">{f.warnings.join(' · ')}</div> : null}
        {f?.l1Confirmations != null && <div className="text-[11px] text-ink-3 mt-1">L1 confirmations: <span className="num">{f.l1Confirmations}</span></div>}
      </div>
      <div className="rounded-xl border border-line-2 bg-panel-2 p-4">
        <div className="label mb-2">Stock token transfers in this tx</div>
        {tx.transfers?.length ? tx.transfers.map((t: FlightRow) => (
          <div key={t.logIndex} className="flex items-center justify-between py-1.5 border-b border-line-2 last:border-0 text-[12px]">
            <span className="font-semibold">{t.symbol}</span><span className="num">{shares(t.shares)} sh</span><span className="num text-ink-2">{usd(t.usd)}</span><Link className="num text-accent" to={`/wallet?a=${t.to}`}>{short(t.to)}</Link>
          </div>
        )) : <div className="text-[12px] text-ink-3">None indexed for this hash (older than the collector window, or not a stock token transfer).</div>}
        <div className="text-[11px] text-ink-3 mt-3">Included {rc.blockNumber ? dtFull(Number(tx.transfers?.[0]?.ts ?? 0) || 0) : ''}</div>
      </div>
    </div>
  )
}
