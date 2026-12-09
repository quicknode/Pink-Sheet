import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useFetch } from '../lib/useFetch'
import { useCoarseHead, useFlight, useScrub } from '../lib/live'
import type { Flight as FlightT, Token, TxLookup } from '../lib/api'
import { Lead, F, Sec, PullFigures, LiveValue, LiveOnly, Box, stageWord, stageClass } from '../components/ui'
import { Ledger } from '../components/Ledger'
import { Ticket, lookup, STAGES } from '../components/Ticket'
import { usd, usdWords, num, blockNum } from '../lib/format'

export default function Flight() {
  const live = useCoarseHead(); const liveFlight = useFlight(); const { block } = useScrub()
  const [params, setParams] = useSearchParams()
  const urlTx = params.get('tx') ?? ''
  const [hash, setHash] = useState(urlTx)
  const [tx, setTx] = useState<TxLookup | null>(null)
  const [busy, setBusy] = useState(false)
  // one source: the live stream while connected, the polled set otherwise
  const { data } = useFetch<FlightT>('/flight?limit=300', live.connected ? 0 : 5000)
  const { data: tokens } = useFetch<Token[]>('/tokens', 0)
  const byAddr = useMemo(() => new Map((tokens ?? []).map((t) => [t.address.toLowerCase(), t])), [tokens])
  const flight = live.connected && liveFlight ? liveFlight : data
  const rows = flight?.rows ?? []
  const byStage = useMemo(() => STAGES.map((s) => { const b = flight?.byStage?.find((x) => x.stage === s); return { s, n: b?.count ?? 0, usd: b?.usd ?? 0 } }), [flight])
  const [filter, setFilter] = useState<string>('')
  const shown = useMemo(() => rows.filter((r) => (!filter || r.symbol === filter) && r.shares > 0.00001), [rows, filter])
  const symbols = useMemo(() => [...new Set(rows.map((r) => r.symbol))].sort(), [rows])

  const follow = async (h = hash) => {
    if (!/^0x[0-9a-fA-F]{64}$/.test(h)) { setTx({ error: 'Enter a 64-character transaction hash starting with 0x.' }); return }
    setBusy(true); const n = new URLSearchParams(window.location.search); n.set('tx', h); setParams(n, { replace: true })
    try { setTx(await lookup(h)) } finally { setBusy(false) }
  }
  useEffect(() => { if (urlTx && /^0x[0-9a-fA-F]{64}$/.test(urlTx)) follow(urlTx) /* eslint-disable-next-line */ }, [])

  const headline = !flight ? 'Loading the latest edition' : <>{num(flight.count, 0)} transfers await finality on Ethereum, worth {usdWords(flight.valueUsd)}</>
  const deck = flight && live.head && live.finality && <>
    The head is at block <F>{blockNum(live.head.number)}</F>; the safe tag trails by <F>{blockNum(live.head.number - live.finality.safe)} blocks</F> and the finalized tag by <F>{blockNum(live.head.number - live.finality.finalized)}</F>. {num(byStage[0].n, 0)} transfers have been received, {num(byStage[1].n, 0)} posted to Ethereum, {num(byStage[2].n, 0)} cleared and {num(byStage[3].n, 0)} are final.
  </>
  return (
    <div className="flex flex-col gap-8 md:gap-10 xl:gap-12">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-7">
        <div className="col md:col-span-7 xl:col-span-8">
          <Lead kicker="Settlement" headline={headline} deck={deck} />
          <PullFigures items={byStage.map((b) => ({ label: <span className={stageClass(b.s)}>{stageWord(b.s)}</span>, value: <LiveValue>{num(b.n, 0)}</LiveValue>, note: <LiveValue>{usd(b.usd, { compact: true })}</LiveValue> }))} />
        </div>
        <div className="col md:col-span-5 xl:col-span-4">
          <Box title="Look up a transaction">
            <div className="t-small text-ink-2 mb-3">Any Robinhood Chain Mainnet transaction hash</div>
            <div className="flex flex-col md:flex-row gap-3 md:items-end">
              <input className="input" placeholder="0x…" inputMode="text" autoCapitalize="off" spellCheck={false} value={hash} onChange={(e) => setHash(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && follow()} />
              <button className="btn btn-primary shrink-0 max-md:w-full" onClick={() => follow()} disabled={busy}>{busy ? 'Working…' : 'Look up'}</button>
            </div>
            {tx?.error && <div className="t-body text-red mt-3">{tx.error}</div>}
          </Box>
        </div>
      </div>

      {tx && !tx.error && <Ticket tx={tx} />}

      <Sec keepRight title="Departures" right={<>
        <select className="input w-40" value={filter} onChange={(e) => setFilter(e.target.value)}><option value="">All tokens</option>{symbols.map((s) => <option key={s}>{s}</option>)}</select>
        <span>{num(shown.length, 0)} lines</span>
      </>}>
        {block != null && <LiveOnly />}
        <div className="t-small text-ink-2 mb-3">Received = sequenced · Posted = batch on Ethereum · Cleared = safe · Final = finalized. Click a line to open its ticket.</div>
        <Ledger rows={shown} names={byAddr} showToken loading={!flight} emptyText="No transfers in flight." />
      </Sec>
    </div>
  )
}
