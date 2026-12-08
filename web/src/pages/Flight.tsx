import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useFetch } from '../lib/useFetch'
import { useLive } from '../lib/live'
import type { Flight as FlightT, FlightRow, Token } from '../lib/api'
import { api } from '../lib/api'
import { DocHead, Section, Strip, Figure, Stamp, StageStamp, Progress, Empty, Spinner, stageWord, stageTone } from '../components/ui'
import TokenMark, { TokenCell } from '../components/TokenMark'
import { usd, num, shares, short, ago, blockNum, dtFull } from '../lib/format'

const STAGES = ['SOFT', 'POSTED', 'SAFE', 'FINALIZED'] as const

export default function Flight() {
  const live = useLive()
  const [params, setParams] = useSearchParams()
  const [hash, setHash] = useState(params.get('tx') ?? '')
  const [tx, setTx] = useState<any | null>(null)
  const [busy, setBusy] = useState(false)
  const { data } = useFetch<FlightT>('/flight?limit=300', 5000)
  const { data: tokens } = useFetch<Token[]>('/tokens', 0)
  const byAddr = useMemo(() => new Map((tokens ?? []).map((t) => [t.address.toLowerCase(), t])), [tokens])
  const flight = live.flight && live.flight.rows.length >= (data?.rows.length ?? 0) ? live.flight : data
  const rows = flight?.rows ?? []
  const byStage = useMemo(() => STAGES.map((s) => { const b = flight?.byStage?.find((x) => x.stage === s); return { s, n: b?.count ?? 0, usd: b?.usd ?? 0 } }), [flight])
  const [filter, setFilter] = useState<string>('')
  const shown = rows.filter((r) => (!filter || r.symbol === filter) && r.shares > 0.00001)
  const symbols = useMemo(() => [...new Set(rows.map((r) => r.symbol))].sort(), [rows])

  const follow = async (h = hash) => {
    if (!/^0x[0-9a-fA-F]{64}$/.test(h)) return
    setBusy(true); setParams({ tx: h })
    try { setTx(await api(`/tx/${h}`)) } catch (e) { setTx({ error: (e as Error).message }) } finally { setBusy(false) }
  }

  return (
    <div className="flex flex-col gap-7">
      <DocHead title="Settlement log" form="Form N-2" fields={[
        ['Head', blockNum(live.head?.number)],
        ['Safe', blockNum(live.finality?.safe)],
        ['Finalized', blockNum(live.finality?.finalized)],
        ['Window', `${num(flight?.count ?? 0, 0)} transfers over ${blockNum(flight?.lagBlocks)} blocks`],
        ['Stamps', 'Received = sequenced · Posted = batch on Ethereum · Cleared = safe · Final = finalized'],
      ]} />

      <Strip cols={5}>
        <Figure big label="In flight" value={usd(flight?.valueUsd, { compact: true })} sub={`${num(flight?.count ?? 0, 0)} transfers · ${blockNum(flight?.lagBlocks)} blocks to finality`} />
        {byStage.map((b) => <Figure key={b.s} label={<Stamp tone={stageTone(b.s)} size="sm" seed={`hdr-${b.s}`}>{stageWord(b.s)}</Stamp>} value={num(b.n, 0)} sub={usd(b.usd, { compact: true })} />)}
      </Strip>

      <Section className="rise" no="1." title="Transaction inquiry" right={busy ? <Spinner /> : 'paste a Robinhood Chain tx hash'}>
        <div className="flex gap-3 items-end">
          <span className="label pb-2">Tx hash</span>
          <input className="input" placeholder="0x…" value={hash} onChange={(e) => setHash(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && follow()} />
          <button className="btn btn-primary" onClick={() => follow()}>Look up</button>
        </div>
        {tx && <TxPanel tx={tx} now={live.now} />}
      </Section>

      <Section className="rise-2" no="2." title="Departures" right={
        <div className="flex items-center gap-3">
          <select className="input py-1 w-40" value={filter} onChange={(e) => setFilter(e.target.value)}><option value="">All tokens</option>{symbols.map((s) => <option key={s}>{s}</option>)}</select>
          <span>{num(shown.length, 0)} lines</span>
        </div>}>
        <Board rows={shown} now={live.now} onFollow={(h) => { setHash(h); follow(h); window.scrollTo({ top: 0, behavior: 'smooth' }) }} names={byAddr} />
      </Section>
    </div>
  )
}

function Board({ rows, now, onFollow, names }: { rows: FlightRow[]; now: number; onFollow: (h: string) => void; names: Map<string, Token> }) {
  if (!rows.length) return <Empty>Nothing in flight.</Empty>
  return (
    <div className="sprocket border-y border-rule-2 -mx-9">
      <div className="max-h-[720px] overflow-auto">
        <table className="w-full greenbar">
          <thead className="sticky top-0 bg-paper z-10"><tr><th className="th">Token</th><th className="th text-right">Shares</th><th className="th text-right">USD</th><th className="th">From</th><th className="th">To</th><th className="th text-right">Block</th><th className="th text-right">Age</th><th className="th">Stage</th><th className="th">R P C F</th></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={`${r.txHash}-${r.logIndex}-${i}`} className="row-hover cursor-pointer" onClick={() => onFollow(r.txHash)}>
                <td className="td"><TokenCell address={r.token} symbol={r.symbol} name={names.get(r.token.toLowerCase())?.name} /></td>
                <td className="td text-right">{shares(r.shares)}</td>
                <td className="td text-right font-bold">{usd(r.usd)}</td>
                <td className="td text-ink-2">{short(r.from)}</td>
                <td className="td text-ink-2">{short(r.to)}</td>
                <td className="td text-right text-ink-2">{blockNum(r.block)}</td>
                <td className="td text-right text-ink-2">{ago(now - r.ts)}</td>
                <td className="td"><StageStamp stage={r.stage} seed={r.txHash} /></td>
                <td className="td"><Progress stage={r.stage} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function TxPanel({ tx, now }: { tx: any; now: number }) {
  if (tx.error) return <div className="mt-4 font-typed text-[12.5px] text-red">{tx.error}</div>
  const f = tx.finality; const rc = tx.receipt
  if (!rc) return <div className="mt-4 font-typed text-[12.5px] text-pencil italic">Not found on Robinhood Chain mainnet.</div>
  const est = f?.estimates
  const idx = STAGES.indexOf(f?.stage)
  return (
    <div className="mt-5 grid grid-cols-3 gap-8">
      <div className="col-span-2">
        <div className="flex items-center gap-4 font-typed text-[12px] mb-4 flex-wrap">
          <span>tx <b>{short(rc.transactionHash, 8)}</b></span>
          <span>block <b>{blockNum(Number(rc.blockNumber))}</b></span>
          {f?.batchNumber != null && <span>batch <b>#{f.batchNumber}</b></span>}
          {f?.l1Confirmations != null && <span><b>{num(f.l1Confirmations, 0)}</b> L1 confirmations</span>}
          {f?.l1BatchTx && <a className="underline decoration-dotted hover:text-red" href={`https://etherscan.io/tx/${f.l1BatchTx}`} target="_blank" rel="noreferrer">L1 batch tx</a>}
          <a className="underline decoration-dotted hover:text-red ml-auto" href={`https://robinhoodchain.blockscout.com/tx/${rc.transactionHash}`} target="_blank" rel="noreferrer">explorer</a>
          {f?.error && <span className="text-red">{f.error}</span>}
        </div>
        {/* the ticket: four stamp slots */}
        <div className="grid grid-cols-4 border-y-2 border-ink divide-x divide-rule-2">
          {STAGES.map((s, i) => {
            const done = i <= idx
            const when = s === 'SAFE' ? est?.safeAt : s === 'FINALIZED' ? est?.finalizedAt : null
            return (
              <div key={s} className="h-[96px] flex flex-col items-center justify-center gap-2 relative">
                <span className="label absolute top-2 left-3">{i + 1}. {stageWord(s)}</span>
                {done ? <StageStamp stage={s} size="lg" seed={`${rc.transactionHash}-${s}`} animate={i === idx} /> : <span className="hand">{when ? `~${ago(Math.max(0, when - now))}` : s === 'POSTED' ? '~40 s after inclusion' : s === 'SAFE' ? '~6 to 13 min' : '~13 to 19 min'}</span>}
              </div>
            )
          })}
        </div>
        {f?.warnings?.length ? <div className="font-typed text-[11px] text-ink-2 mt-2">{f.warnings.join(' · ')}</div> : null}
      </div>
      <div className="copy px-4 py-3 rotate-[0.4deg] self-start">
        <div className="label mb-2">Stock token transfers in this tx</div>
        {tx.transfers?.length ? tx.transfers.map((t: FlightRow) => (
          <div key={t.logIndex} className="flex items-center justify-between py-1.5 border-b border-carbon/20 last:border-0 font-typed text-[12px] gap-2">
            <span className="flex items-center gap-2"><TokenMark address={t.token} symbol={t.symbol} size={18} /><b>{t.symbol}</b></span><span>{shares(t.shares)} sh</span><span>{usd(t.usd)}</span><Link className="underline decoration-dotted" to={`/wallet?a=${t.to}`}>{short(t.to)}</Link>
          </div>
        )) : <div className="font-typed text-[12px] opacity-70">None indexed for this hash.</div>}
        {tx.transfers?.[0]?.ts ? <div className="font-typed text-[10.5px] opacity-70 mt-2">Included {dtFull(tx.transfers[0].ts)}</div> : null}
      </div>
    </div>
  )
}
