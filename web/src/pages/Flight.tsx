import { memo, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useFetch } from '../lib/useFetch'
import { useCoarseHead, useFlight, useScrub, useNow } from '../lib/live'
import type { Flight as FlightT, FlightRow, Token, TxLookup } from '../lib/api'
import { api } from '../lib/api'
import { DocHead, Section, Strip, Figure, Stamp, StageText, Progress, Age, Empty, Cols, W, stageWord } from '../components/ui'
import TokenMark, { TokenCell } from '../components/TokenMark'
import { usd, num, shares, short, ago, blockNum, dtFull } from '../lib/format'

const STAGES = ['SOFT', 'POSTED', 'SAFE', 'FINALIZED'] as const
const PAGE = 60

export default function Flight() {
  const live = useCoarseHead(); const liveFlight = useFlight(); const { block } = useScrub()
  const [params, setParams] = useSearchParams()
  const [hash, setHash] = useState(params.get('tx') ?? '')
  const [tx, setTx] = useState<TxLookup | null>(null)
  const [busy, setBusy] = useState(false)
  // one fetch to seed the board; polling only while the live stream is down
  const { data } = useFetch<FlightT>('/flight?limit=300', live.connected ? 0 : 5000)
  const { data: tokens } = useFetch<Token[]>('/tokens', 0)
  const byAddr = useMemo(() => new Map((tokens ?? []).map((t) => [t.address.toLowerCase(), t])), [tokens])
  const flight = liveFlight && liveFlight.rows.length >= (data?.rows.length ?? 0) ? liveFlight : data
  const rows = flight?.rows ?? []
  const byStage = useMemo(() => STAGES.map((s) => { const b = flight?.byStage?.find((x) => x.stage === s); return { s, n: b?.count ?? 0, usd: b?.usd ?? 0 } }), [flight])
  const [filter, setFilter] = useState<string>('')
  const [limit, setLimit] = useState(PAGE)
  const shown = useMemo(() => rows.filter((r) => (!filter || r.symbol === filter) && r.shares > 0.00001), [rows, filter])
  const symbols = useMemo(() => [...new Set(rows.map((r) => r.symbol))].sort(), [rows])
  const inquiry = useRef<HTMLElement>(null)

  const follow = async (h = hash) => {
    if (!/^0x[0-9a-fA-F]{64}$/.test(h)) return
    setBusy(true); setParams({ tx: h })
    try { setTx(await api<TxLookup>(`/tx/${h}`)) } catch (e) { setTx({ error: (e as Error).message }) } finally { setBusy(false) }
  }
  const followRow = (h: string) => { setHash(h); follow(h); inquiry.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }

  return (
    <div className="flex flex-col gap-12">
      <DocHead title="Settlement log" form="Settlement log · Form 2" scrub={{ block, mode: 'live' }} fields={[
        ['Head', live.head ? blockNum(live.head.number) : 'Loading…'],
        ['Safe', live.finality ? blockNum(live.finality.safe) : 'Loading…'],
        ['Finalized', live.finality ? blockNum(live.finality.finalized) : 'Loading…'],
        ['Window', flight ? `${num(flight.count, 0)} transfers over ${blockNum(flight.lagBlocks)} blocks` : 'Loading…'],
      ]} />

      <Strip>
        <Figure hero label="In flight" value={usd(flight?.valueUsd, { compact: true })} sub={flight ? `${num(flight.count, 0)} transfers · ${blockNum(flight.lagBlocks)} blocks to finality` : 'Loading…'} />
        {byStage.map((b) => <Figure key={b.s} label={stageWord(b.s)} value={num(b.n, 0)} sub={usd(b.usd, { compact: true })} />)}
      </Strip>

      <section ref={inquiry} className="scroll-mt-20">
        <Section no="1" title="Transaction inquiry" right="Any Robinhood Chain transaction hash">
          <div className="grid grid-cols-12 gap-6 items-center">
            <input className="input col-span-8" placeholder="0x…" value={hash} onChange={(e) => setHash(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && follow()} />
            <div className="col-span-4"><button className="btn btn-primary" onClick={() => follow()} disabled={busy}>{busy ? 'Working…' : 'Look up'}</button></div>
          </div>
          {tx && <TxPanel tx={tx} />}
        </Section>
      </section>

      <Section no="2" title="Departures" right={
        <>
          <select className="input w-40" value={filter} onChange={(e) => { setFilter(e.target.value); setLimit(PAGE) }}><option value="">All tokens</option>{symbols.map((s) => <option key={s}>{s}</option>)}</select>
          <span>{num(shown.length, 0)} lines</span>
        </>}>
        <div className="t-small text-ink-2 mb-6">Received = sequenced · Posted = batch on Ethereum · Cleared = safe · Final = finalized. Click a line to open its ticket.</div>
        {!shown.length ? <Empty>No transfers in flight.</Empty> : (
          <table className="w-full">
            <Cols widths={[undefined, W.shares, W.usd, W.addr, W.addr, W.block, W.age, W.stage, W.ticks]} />
            <thead><tr><th className="th">Token</th><th className="th num">Shares</th><th className="th num">USD</th><th className="th">From</th><th className="th">To</th><th className="th num">Block</th><th className="th num">Age</th><th className="th">Stage</th><th className="th">R · P · C · F</th></tr></thead>
            <tbody>
              {shown.slice(0, limit).map((r, i) => <Row key={`${r.txHash}-${r.logIndex}`} txHash={r.txHash} symbol={r.symbol} name={byAddr.get(r.token.toLowerCase())?.name} sh={r.shares} usd={r.usd} from={r.from} to={r.to} block={r.block} ts={r.ts} stage={r.stage} eager={i < 12} onFollow={followRow} />)}
              {shown.length > limit && <tr><td colSpan={9} className="td text-center p-0"><button className="t-label text-ink w-full h-9 hover:bg-paper-2" onClick={() => setLimit(limit + PAGE)}>Show {Math.min(PAGE, shown.length - limit)} more</button></td></tr>}
            </tbody>
          </table>
        )}
      </Section>
    </div>
  )
}

const Row = memo(function Row(p: { txHash: string; symbol: string; name?: string; sh: number; usd: number | null; from: string; to: string; block: number; ts: number; stage: string; eager: boolean; onFollow: (h: string) => void }) {
  return (
    <tr className="row-hover cursor-pointer" onClick={() => p.onFollow(p.txHash)}>
      <td className="td"><TokenCell symbol={p.symbol} name={p.name} eager={p.eager} /></td>
      <td className="td num">{shares(p.sh)}</td>
      <td className="td num font-semibold">{usd(p.usd)}</td>
      <td className="td text-ink-2">{short(p.from, 6)}</td>
      <td className="td text-ink-2">{short(p.to, 6)}</td>
      <td className="td num text-ink-2">{blockNum(p.block)}</td>
      <td className="td num text-ink-2"><Age ts={p.ts} /></td>
      <td className="td"><StageText stage={p.stage} /></td>
      <td className="td"><Progress stage={p.stage} /></td>
    </tr>
  )
}, (a, b) => a.txHash === b.txHash && a.stage === b.stage && a.usd === b.usd && a.name === b.name && a.sh === b.sh && a.onFollow === b.onFollow)

function TxPanel({ tx }: { tx: TxLookup }) {
  const now = useNow(15000)
  if (tx.error) return <div className="t-body text-red mt-6">{tx.error}</div>
  const f = tx.finality; const rc = tx.receipt
  if (!rc) return <div className="t-body text-ink-2 mt-6">Not found on Robinhood Chain mainnet.</div>
  const est = f?.estimates
  const idx = STAGES.indexOf(f?.stage as typeof STAGES[number])
  return (
    <div className="mt-6 grid grid-cols-12 gap-6">
      <div className="col-span-8">
        <div className="flex items-center gap-4 t-small text-ink-2 mb-4 flex-wrap">
          <span>Tx <span className="text-ink">{short(rc.transactionHash, 8)}</span></span>
          <span>Block <span className="text-ink">{blockNum(Number(rc.blockNumber))}</span></span>
          {f?.batchNumber != null && <span>Batch <span className="text-ink">#{f.batchNumber}</span></span>}
          {f?.l1Confirmations != null && <span><span className="text-ink">{num(f.l1Confirmations, 0)}</span> L1 confirmations</span>}
          {f?.l1BatchTx && <a href={`https://etherscan.io/tx/${f.l1BatchTx}`} target="_blank" rel="noreferrer">L1 batch tx</a>}
          <a className="ml-auto" href={`https://robinhoodchain.blockscout.com/tx/${rc.transactionHash}`} target="_blank" rel="noreferrer">Explorer</a>
          {f?.error && <span className="text-red">{f.error}</span>}
        </div>
        <div className="grid grid-cols-4 border-y border-rule">
          {STAGES.map((s, i) => {
            const done = i <= idx
            const when = s === 'SAFE' ? est?.safeAt : s === 'FINALIZED' ? est?.finalizedAt : null
            const eta = when ? `about ${ago(Math.max(0, when - now))}` : s === 'POSTED' ? 'about 40 s after inclusion' : s === 'SAFE' ? '6 to 13 min' : '13 to 19 min'
            return (
              <div key={s} className="h-24 border-l border-rule first:border-l-0 relative flex items-center justify-center">
                <span className="t-label absolute top-2 left-3">{i + 1}</span>
                {done ? <Stamp tone={s === 'FINALIZED' ? 'red' : s === 'SAFE' ? 'green' : 'ink'} animate={i === idx}>{stageWord(s)}</Stamp> : <span className="t-small text-ink-2 text-center">{stageWord(s)}<br />{eta}</span>}
              </div>
            )
          })}
        </div>
        {f?.warnings?.length ? <div className="t-small text-ink-2 mt-4">{f.warnings.join(' · ')}</div> : null}
      </div>
      <div className="col-span-4">
        <div className="t-label mb-2">Stock token transfers in this tx</div>
        {tx.transfers?.length ? tx.transfers.map((t: FlightRow) => (
          <div key={t.logIndex} className="flex items-center gap-2 h-9 border-b border-rule">
            <TokenMark symbol={t.symbol} eager /><span className="font-semibold">{t.symbol}</span><span className="ml-auto">{shares(t.shares)} sh</span><span className="w-24 text-right">{usd(t.usd)}</span><Link to={`/wallet?a=${t.to}`}>{short(t.to)}</Link>
          </div>
        )) : <div className="t-body text-ink-2">None indexed for this hash.</div>}
        {tx.transfers?.[0]?.ts ? <div className="t-small text-ink-2 mt-4">Included {dtFull(tx.transfers[0].ts)}</div> : null}
      </div>
    </div>
  )
}
