import { memo, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useFetch } from '../lib/useFetch'
import { useFlight, useScrub, blockParam } from '../lib/live'
import type { Desk as DeskT, Token, Action } from '../lib/api'
import { DocHead, Section, Strip, Figure, StageText, Age, Bar, LineChart, Empty, Loading, Cols, W, Mini, feedWord, feedClass } from '../components/ui'
import TokenMark, { TokenCell } from '../components/TokenMark'
import { usd, num, shares, short, ago, dt, dtFull, blockNum, label, shortLabel, impact, sequencerWord } from '../lib/format'
import { Countdown, sessionName } from '../components/SessionClock'

export default function Desk() {
  const liveFlight = useFlight(); const { block } = useScrub()
  const { data, loading, error } = useFetch<DeskT>(`/desk${blockParam(block)}`, block == null ? 15000 : 0)
  const { data: series } = useFetch<{ t: number; count: number; usd: number }[]>('/series?minutes=90', 30000)
  const { data: tokens } = useFetch<Token[]>('/tokens', 0)
  const byAddr = useMemo(() => new Map((tokens ?? []).map((t) => [t.address.toLowerCase(), t])), [tokens])
  const flight = block == null && liveFlight ? liveFlight : data?.inFlight
  const feeds = useMemo(() => (data?.oracle.feeds ?? []).filter((f) => f.token && f.status !== 'NOT_CONFIGURED').sort((a, b) => a.symbol.localeCompare(b.symbol)), [data])
  const next = useMemo(() => (data?.actions ?? []).filter((a) => a.scheduled).sort((a, b) => a.effectiveAt - b.effectiveAt)[0], [data])
  const recentActions = useMemo(() => (data?.actions ?? []).filter((a) => !a.scheduled).slice(0, 7), [data])
  const inflightRows = useMemo(() => (flight?.rows ?? []).filter((r) => r.shares > 0.0001).sort((a, b) => Number(b.usd != null) - Number(a.usd != null)).slice(0, 10), [flight])
  const vol = data?.volume ?? []
  const volTotal = vol.reduce((s, v) => s + v.usd, 0)
  const volCount = vol.reduce((a, v) => a + v.count, 0)
  const head = data?.head; const finality = data?.finality
  const lag = head && finality ? head.number - finality.finalized : flight?.lagBlocks ?? 0
  const s = series ?? []
  const points = useMemo(() => s.map((p) => ({ t: p.t, v: p.usd })), [s])
  const lastHourUsd = s.slice(-60).reduce((a, p) => a + p.usd, 0)
  const last15 = s.slice(-15).reduce((a, p) => a + p.count, 0), prev15 = s.slice(-30, -15).reduce((a, p) => a + p.count, 0)
  const session = data?.oracle.session
  if (error) return <Empty>{error}</Empty>
  return (
    <div className="flex flex-col gap-12">
      <DocHead title="Daily blotter" form="Daily blotter · Form 1" scrub={{ block, mode: 'honoured' }} fields={[
        ['Date', head ? dtFull(head.timestamp) : 'Loading…'],
        ['Block', head ? blockNum(head.number) : 'Loading…'],
        ['Session', data ? sessionName(session) : 'Loading…'],
        ['Sequencer', data ? sequencerWord(data.oracle.sequencer.status) : 'Loading…'],
      ]} />

      <Strip>
        <Figure hero label="Value in flight" value={usd(flight?.valueUsd, { compact: true })} sub={flight ? `${num(flight.count, 0)} transfers past the sequencer, not yet final on Ethereum` : 'Loading…'} />
        <Figure label="Finality lag" value={<>{blockNum(lag)} <span className="t-body text-ink-2">blocks</span></>} sub={finality ? `About ${ago(lag / 10)} of chain behind the finalized tag` : 'Loading…'} />
        <Figure label="Session" value={sessionName(session)} sub={session ? <>{session.name === 'CLOSED' ? 'Reopens' : 'Next'} in <Countdown until={session.nextChangeAt} /> · mint window {session.mintWindowOpen ? 'open' : 'closed'}, changes in <Countdown until={session.nextMintWindowChangeAt} /></> : 'Loading…'} />
        <Figure label="Next corporate action" value={next ? <span className="inline-flex items-center gap-2"><TokenMark symbol={next.symbol} eager />{next.symbol}<span className="t-body text-ink-2"><Countdown until={next.effectiveAt} prefix="in " /></span></span> : <span className="text-ink-2">None scheduled</span>} sub={next ? `${label(next.type)} · ratio ${Number(next.ratio).toFixed(4)} · ${dt(next.effectiveAt)}` : data ? `Latest ${data.actions.length} actions on record` : 'Loading…'} />
      </Strip>

      <div className="grid grid-cols-12 gap-6">
        <Section className="col-span-8" no="1" title="Transfer flow, last 90 minutes" right={<span>Last hour <span className="text-ink">{usd(lastHourUsd, { compact: true })}</span></span>}>
          <LineChart points={points} h={160} format={(v) => usd(v, { compact: true })} />
          <div className="mt-6 grid grid-cols-4">
            <Mini k="Transfers / 15 min" v={<>{num(last15, 0)} {prev15 ? <span className={`t-small ${last15 >= prev15 ? 'text-green' : 'text-red'}`}>{last15 >= prev15 ? '+' : ''}{(((last15 - prev15) / prev15) * 100).toFixed(0)}%</span> : null}</>} />
            <Mini k="Peak minute" v={usd(Math.max(0, ...s.map((x) => x.usd)), { compact: true })} />
            <Mini k="Tokens traded" v={num(vol.length, 0)} />
            <Mini k="Avg transfer" v={usd(volCount ? volTotal / volCount : 0)} />
          </div>
        </Section>
        <Section className="col-span-4" no="2" title="Last hour by token" right={<span className="text-ink">{usd(volTotal, { compact: true })}</span>}>
          {vol.length === 0 ? <Empty>Loading…</Empty> : (
            <div className="flex flex-col gap-3">
              {vol.slice(0, 9).map((v) => (
                <div key={v.symbol} className="flex items-center gap-3 h-5">
                  <TokenMark symbol={v.symbol} eager />
                  <span className="w-14 font-semibold">{v.symbol}</span>
                  <Bar frac={v.usd / (vol[0].usd || 1)} />
                  <span className="w-20 text-right t-small">{usd(v.usd, { compact: true })}</span>
                </div>))}
            </div>
          )}
        </Section>
      </div>

      <div className="grid grid-cols-12 gap-6">
        <Section className="col-span-8" no="3" title="In flight now" right={<Link to="/flight">Settlement log</Link>}>
          {!flight ? <Loading h={200} /> : inflightRows.length === 0 ? <Empty>No transfers in flight.</Empty> : (
            <table className="w-full">
              <Cols widths={[undefined, W.shares, W.usd, W.addr, W.block, W.age, W.stage]} />
              <thead><tr><th className="th">Token</th><th className="th num">Shares</th><th className="th num">USD</th><th className="th">To</th><th className="th num">Block</th><th className="th num">Age</th><th className="th">Stage</th></tr></thead>
              <tbody>{inflightRows.map((r) => <InflightRow key={`${r.txHash}-${r.logIndex}`} txHash={r.txHash} symbol={r.symbol} name={byAddr.get(r.token.toLowerCase())?.name} sh={r.shares} usd={r.usd} to={r.to} block={r.block} ts={r.ts} stage={r.stage} />)}</tbody>
            </table>
          )}
        </Section>
        <Section className="col-span-4" no="4" title="Recent corporate actions" right={<Link to="/events">All notices</Link>}>
          {!data ? <Loading h={200} /> : recentActions.length === 0 ? <Empty>No actions on record.</Empty> : (
            <div>{recentActions.map((a, i) => <ActionRow key={`${a.token}-${a.effectiveAt}-${i}`} a={a} />)}</div>
          )}
        </Section>
      </div>

      <Section no="5" title="Price feeds" right={<span>{feeds.filter((f) => f.status === 'OK').length} live · {feeds.filter((f) => f.status === 'MARKET_CLOSED').length} closed</span>}>
        {loading && !data ? <Loading h={240} /> : (
          <div className="grid grid-cols-4 gap-x-6">
            {feeds.map((f) => <FeedRow key={f.feed ?? f.symbol} symbol={f.symbol} answer={f.answer} age={f.ageSeconds} status={f.status} />)}
          </div>
        )}
      </Section>
    </div>
  )
}

const InflightRow = memo(function InflightRow(p: { txHash: string; symbol: string; name?: string; sh: number; usd: number | null; to: string; block: number; ts: number; stage: string }) {
  return (
    <tr className="row-hover">
      <td className="td"><TokenCell symbol={p.symbol} eager /></td>
      <td className="td num">{shares(p.sh)}</td>
      <td className="td num font-semibold">{usd(p.usd)}</td>
      <td className="td"><Link to={`/wallet?a=${p.to}`}>{short(p.to, 6)}</Link></td>
      <td className="td num text-ink-2">{blockNum(p.block)}</td>
      <td className="td num text-ink-2"><Age ts={p.ts} /></td>
      <td className="td"><StageText stage={p.stage} /></td>
    </tr>
  )
})

const ActionRow = memo(function ActionRow({ a }: { a: Action }) {
  return (
    <Link to={`/events?s=${a.symbol}`} className="flex items-center gap-2 h-9 border-b border-rule text-ink hover:no-underline hover:bg-paper-2">
      <TokenMark symbol={a.symbol} eager />
      <span className="font-semibold">{a.symbol}</span>
      <span className="truncate">{shortLabel(a.type)}</span>
      <span className="t-small text-ink-2 ml-auto whitespace-nowrap">{dt(a.effectiveAt)}</span>
      <span className="w-20 text-right">{impact(a.ratio)}</span>
    </Link>
  )
})

const FeedRow = memo(function FeedRow({ symbol, answer, age, status }: { symbol: string; answer: number | null; age: number | null; status: string }) {
  return (
    <div className="flex items-center gap-2 h-8 border-b border-rule">
      <TokenMark symbol={symbol} />
      <span className="font-semibold w-14">{symbol}</span>
      <span className="flex-1 text-right">{answer != null ? usd(answer) : '—'}</span>
      <span className="w-16 text-right t-small text-ink-2">{age != null ? ago(age) : ''}</span>
      <span className={`w-14 text-right t-label ${feedClass(status)}`}>{feedWord(status)}</span>
    </div>
  )
})
