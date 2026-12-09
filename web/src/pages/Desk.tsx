import { memo, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useFetch } from '../lib/useFetch'
import { useFlight, useScrub, blockParam, useWide, useBp } from '../lib/live'
import type { Desk as DeskT, Token, Feed, SeriesPoint } from '../lib/api'
import { Lead, F, Sec, KeyFigures, LiveValue, StageWord, Age, Bar, Empty, Loading, Cols, W, Th, useSort, Unavailable, Note, feedWord, feedClass } from '../components/ui'
import { Flow } from '../components/Flow'
import { ActionBrief } from '../components/ActionBrief'
import { TokenCell, TickerLink, useRowNav } from '../components/TokenMark'
import { usd, usdWords, num, fixed, shares, short, ago, dt, timeOnly, blockNum, label, minutesOf, plural, DASH } from '../lib/format'
import { Countdown, sessionName } from '../components/SessionClock'

type SeriesResp = SeriesPoint[] | { available: boolean; points: SeriesPoint[] }

export default function Desk() {
  const liveFlight = useFlight(); const { block } = useScrub()
  const pinned = block != null
  const { data, loading, error, reload } = useFetch<DeskT>(`/desk${blockParam(block)}`, pinned ? 0 : 15000)
  const { data: seriesResp } = useFetch<SeriesResp>(`/series?minutes=90${pinned ? `&block=${block}` : ''}`, pinned ? 0 : 30000)
  const { data: tokens } = useFetch<Token[]>('/tokens', 0)
  const byAddr = useMemo(() => new Map((tokens ?? []).map((t) => [t.address.toLowerCase(), t])), [tokens])
  const flight = !pinned && liveFlight ? liveFlight : data?.inFlight
  const flightOk = !!flight && flight.available !== false
  const seriesOk = !seriesResp || Array.isArray(seriesResp) || seriesResp.available
  const s: SeriesPoint[] = useMemo(() => (Array.isArray(seriesResp) ? seriesResp : seriesResp?.points ?? []), [seriesResp])
  const volOk = !data || data.volumeAvailable !== false
  const feeds = useMemo(() => (data?.oracle.feeds ?? []).filter((f) => f.token && f.status !== 'NOT_CONFIGURED'), [data])
  const next = useMemo(() => (data?.actions ?? []).filter((a) => a.scheduled).sort((a, b) => a.effectiveAt - b.effectiveAt)[0], [data])
  const recentActions = useMemo(() => (data?.actions ?? []).filter((a) => !a.scheduled).slice(0, 7), [data])
  const inflightRows = useMemo(() => (flight?.rows ?? []).filter((r) => r.shares > 0.0001).sort((a, b) => Number(b.usd != null) - Number(a.usd != null)).slice(0, 10), [flight])
  const vol = data?.volume ?? []
  // one hour total, used by the deck, the chart header and the by-token table
  const hourUsd = vol.reduce((a, v) => a + v.usd, 0); const hourCount = vol.reduce((a, v) => a + v.count, 0)
  const head = data?.head; const finality = data?.finality
  const lag = head && finality ? head.number - finality.finalized : flight?.lagBlocks ?? 0
  const peakV = Math.max(0, ...s.map((x) => x.usd))
  const session = data?.oracle.session
  // a pinned edition reads the lag from the sampled history when a sample exists at or before that block
  const sampled = pinned && data?.finalityLag?.available ? data.finalityLag : null
  const lead = vol[0]
  const past = pinned

  const headline = error ? 'This edition could not be printed'
    : !data ? 'Loading the latest edition'
    : !flightOk ? (past ? 'This edition is older than the settlement record' : 'Waiting for the first transfers of this edition')
    : <>{usdWords(flight!.valueUsd)} of stock tokens {past ? 'sat' : 'sits'} between the sequencer and Ethereum</>
  const deck = error ? <>{error}. <a href="#" onClick={(e) => { e.preventDefault(); reload() }}>Retry</a></>
    : data && !flightOk ? <>The settlement record starts after this edition, so in-flight figures are not available. Prices, the session and corporate actions below are read at block <F>{blockNum(head?.number)}</F>.</>
    : data && flightOk ? <>
      <F>{plural(flight!.count, 'transfer')}</F> {past ? 'had' : 'have'} been sequenced but {past ? 'were' : 'are'} not yet final. {past ? <>The window is today's finality lag of {plural(flight!.lagBlocks, 'block')} applied at block <F>{blockNum(head?.number)}</F>.</> : <>The finalized tag trails the head by <F>{plural(lag, 'block')}</F>, about {plural(minutesOf(lag / 10), 'minute')} of chain.</>}
      {volOk && lead && <> <F>{lead.symbol}</F> led the last hour with {usd(lead.usd, { compact: true })} of the {usd(hourUsd, { compact: true })} that moved{seriesOk && peakV > 0 ? <>; the heaviest minute carried {usd(peakV, { compact: true })}.</> : '.'}</>}
    </> : undefined
  return (
    <div className="flex flex-col gap-8 md:gap-10 xl:gap-12">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-7">
        <div className="col md:col-span-7 max-md:contents">
          <Lead kicker="In flight" headline={headline} deck={deck} className="max-md:order-1" />
          <Sec keepRight className="max-md:order-3" title="Transfer flow, last 90 minutes" right={volOk && data ? <span>Last hour <span className="text-ink"><LiveValue>{usd(hourUsd, { compact: true })}</LiveValue></span></span> : undefined}>
            {!seriesOk ? <Note>Not available for past editions: the per-minute record starts after this edition.</Note> : (
              <Flow series={s} priced format={(v) => usd(v, { compact: true })} caption="Dollar value of stock token transfers per minute, Eastern time." extra={[
                { label: 'Tokens traded', value: volOk ? <LiveValue>{num(vol.length, 0)}</LiveValue> : <Unavailable /> },
                { label: 'Average transfer', value: volOk ? <LiveValue>{usd(hourCount ? hourUsd / hourCount : 0)}</LiveValue> : <Unavailable /> },
              ]} />
            )}
          </Sec>
        </div>
        <div className="col md:col-span-5 xl:col-span-2 max-md:order-2">
          <Sec title="Key figures" sub>
            <KeyFigures cells={[
              { hero: true, label: 'Value in flight', value: flightOk ? <LiveValue>{usd(flight!.valueUsd, { compact: true })}</LiveValue> : data ? <Unavailable /> : 'Loading…', note: flightOk ? `${num(flight!.count, 0)} transfers past the sequencer, not yet final on Ethereum` : data ? 'The settlement record starts after this edition' : 'Loading…' },
              { label: 'Finality lag', value: !finality ? 'Loading…' : past ? (sampled ? blockNum(sampled.blocks) : '') : <LiveValue>{blockNum(lag)}</LiveValue>, unit: !finality || (past && !sampled) ? undefined : (past ? sampled!.blocks : lag) === 1 ? 'block' : 'blocks', note: past ? (sampled ? `Sampled at ${timeOnly(sampled.sampledAt)} ET` : 'Not recorded for past editions') : finality ? `About ${plural(minutesOf(lag / 10), 'minute')} behind the finalized tag` : 'Loading…' },
              { label: 'Session', value: sessionName(session), note: !session ? 'Loading…' : past ? 'Session at that block' : <>Next change in <Countdown until={session.nextChangeAt} /> · mint window {session.mintWindowOpen ? 'open' : 'closed'}, changes in <Countdown until={session.nextMintWindowChangeAt} /></> },
              { label: 'Next corporate action', value: !data ? 'Loading…' : next ? <><TickerLink plain symbol={next.symbol} /> <span className="t-body text-ink-2 ml-1">in <Countdown until={next.effectiveAt} /></span></> : <span className="text-ink-2">None scheduled</span>, note: next ? <>{label(next.type)} · ratio {Number(next.ratio).toFixed(4)} · {dt(next.effectiveAt)}{next.synthetic && <> · <span className="text-red">synthetic, dev only</span></>}</> : data ? `${num(data.actionsTotal, 0)} actions on record` : 'Loading…' },
            ]} />
          </Sec>
        </div>
        <div className="col md:col-span-12 xl:col-span-3 stack-t max-md:order-4">
          <ByToken vol={vol} total={hourUsd} ok={volOk} loading={!data} />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-7">
        <div className="col md:col-span-12 xl:col-span-8">
          <InFlight rows={inflightRows} loading={!data && !flight} ok={flightOk} names={byAddr} />
        </div>
        <div className="col md:col-span-12 xl:col-span-4 stack-t">
          <Sec title="Corporate actions" right={<Link to="/events">All notices →</Link>}>
            {!data ? <Loading h={200} /> : recentActions.length === 0 ? <Empty>No actions on record.</Empty> : <div>{recentActions.map((a, i) => <ActionBrief key={`${a.token}-${a.effectiveAt}-${i}`} a={a} />)}</div>}
          </Sec>
        </div>
      </div>

      <Feeds feeds={feeds} loading={loading && !data} />
    </div>
  )
}

type Vol = DeskT['volume'][number]
const ByToken = ({ vol, total, ok, loading }: { vol: Vol[]; total: number; ok: boolean; loading: boolean }) => {
  const keys = useMemo(() => ({ transfers: (v: Vol) => v.count, value: (v: Vol) => v.usd }), [])
  const rowNav = useRowNav(); const { md, lg } = useBp()
  const { sorted, key, dir, onSort } = useSort(vol, keys); const sort = { key, dir, onSort }
  const max = vol[0]?.usd || 1
  return (
    <Sec keepRight title="Last hour by token" right={ok && !loading ? <span className="text-ink"><LiveValue>{usd(total, { compact: true })}</LiveValue></span> : undefined}>
      {!ok ? <Note>Not available for past editions.</Note> : loading ? <Loading h={200} /> : vol.length === 0 ? <Empty>No transfers in the last hour.</Empty> : (
        <table>
          <Cols widths={[undefined, lg && W.bar, md && W.val, W.bar]} />
          <thead><tr><Th>Symbol</Th>{lg && <Th>Share</Th>}{md && <Th k="transfers" sort={sort} num>Transfers</Th>}<Th k="value" sort={sort} num>Value</Th></tr></thead>
          <tbody {...rowNav}>{sorted.slice(0, 11).map((v) => <tr key={v.symbol} className="row-hover cursor-pointer" data-symbol={v.symbol}><td className="td"><TokenCell symbol={v.symbol} eager /></td>{lg && <td className="td"><Bar frac={v.usd / max} /></td>}{md && <td className="td num text-ink-2">{num(v.count, 0)}</td>}<td className="td num">{usd(v.usd, { compact: true })}</td></tr>)}</tbody>
        </table>
      )}
    </Sec>
  )
}

type R = DeskT['inFlight']['rows'][number]
const InFlight = ({ rows, loading, ok, names }: { rows: R[]; loading: boolean; ok: boolean; names: Map<string, Token> }) => {
  const rowNav = useRowNav(); const bp = useBp(); const { md, lg } = bp
  const keys = useMemo(() => ({ shares: (r: R) => r.shares, usd: (r: R) => r.usd, block: (r: R) => r.block, age: (r: R) => -r.ts, stage: (r: R) => ['SOFT', 'POSTED', 'SAFE', 'FINALIZED'].indexOf(r.stage) }), [])
  const { sorted, key, dir, onSort } = useSort(rows, keys); const sort = { key, dir, onSort }
  return (
    <Sec title="In flight now" right={<span>Most recent transfers past the sequencer · <Link to="/flight">Settlement log →</Link></span>}>
      {!ok ? <Note>Not available for past editions.</Note> : loading ? <Loading h={200} /> : rows.length === 0 ? <Empty>No transfers in flight.</Empty> : (
        <table>
          <Cols widths={[undefined, lg && W.shares, W.usd, md && W.addr, md && W.block, lg && W.age, W.stage]} />
          <thead><tr><Th>Token</Th>{lg && <Th k="shares" sort={sort} num>Shares</Th>}<Th k="usd" sort={sort} num>USD</Th>{md && <Th>To</Th>}{md && <Th k="block" sort={sort} num>Block</Th>}{lg && <Th k="age" sort={sort} num>Age</Th>}<Th k="stage" sort={sort}>Stage</Th></tr></thead>
          <tbody {...rowNav}>{sorted.map((r) => <InflightRow key={`${r.txHash}-${r.logIndex}`} tx={r.txHash} symbol={r.symbol} name={names.get(r.token.toLowerCase())?.name} sh={r.shares} usd={r.usd} to={r.to} block={r.block} ts={r.ts} stage={r.stage} md={md} lg={lg} />)}</tbody>
        </table>
      )}
    </Sec>
  )
}

const InflightRow = memo(function InflightRow(p: { tx: string; symbol: string; name?: string; sh: number; usd: number | null; to: string; block: number; ts: number; stage: string; md: boolean; lg: boolean }) {
  return (
    <tr className="row-hover cursor-pointer" data-tx={p.tx}>
      <td className="td"><TokenCell symbol={p.symbol} name={p.name} eager /></td>
      {p.lg && <td className="td num">{shares(p.sh)}</td>}
      <td className="td num">{usd(p.usd)}</td>
      {p.md && <td className="td"><Link to={`/wallet?a=${p.to}`}>{short(p.to)}</Link></td>}
      {p.md && <td className="td num text-ink-2">{blockNum(p.block)}</td>}
      {p.lg && <td className="td num text-ink-2"><Age ts={p.ts} /></td>}
      <td className="td"><StageWord stage={p.stage} /></td>
    </tr>
  )
})

const Feeds = ({ feeds, loading }: { feeds: Feed[]; loading: boolean }) => {
  const keys = useMemo(() => ({ symbol: (f: Feed) => f.symbol, last: (f: Feed) => f.answer, age: (f: Feed) => f.ageSeconds }), [])
  const base = useMemo(() => feeds.slice().sort((a, b) => a.symbol.localeCompare(b.symbol)), [feeds])
  const rowNav = useRowNav()
  const { sorted, key, dir, onSort } = useSort(base, keys); const sort = { key, dir, onSort }
  const live = feeds.filter((f) => f.status === 'OK').length, closed = feeds.filter((f) => f.status === 'MARKET_CLOSED').length
  const wide = useWide(); const { md, lg, xl } = useBp()
  const n = wide ? 5 : xl ? 4 : md ? 2 : 1
  const per = Math.ceil(sorted.length / n); const cols = Array.from({ length: n }, (_, i) => sorted.slice(i * per, (i + 1) * per))
  return (
    <Sec title="Price feeds" right={<span>{live} live · {closed} closed · Chainlink answers in USD, age since last update</span>}>
      {loading ? <Loading h={240} /> : (
        <div className="grid gap-7" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
          {cols.map((c, i) => (
            <div key={i} className="col">
              <table>
                <Cols widths={[undefined, W.price, lg && W.ageShort, W.feedStatus]} />
                <thead><tr><Th k="symbol" sort={sort}>Symbol</Th><Th k="last" sort={sort} num>Last</Th>{lg && <Th k="age" sort={sort} num>Age</Th>}<Th className="text-right">Status</Th></tr></thead>
                <tbody {...rowNav}>{c.map((f) => <FeedRow key={f.feed ?? f.symbol} symbol={f.symbol} answer={f.answer} age={f.ageSeconds} status={f.status} lg={lg} />)}</tbody>
              </table>
            </div>
          ))}
        </div>
      )}
    </Sec>
  )
}
const FeedRow = memo(function FeedRow({ symbol, answer, age, status, lg }: { symbol: string; answer: number | null; age: number | null; status: string; lg: boolean }) {
  return (
    <tr className="row-hover cursor-pointer" data-symbol={symbol}>
      <td className="td td-dense"><TokenCell symbol={symbol} /></td>
      <td className="td td-dense num">{fixed(answer, 2)}</td>
      {lg && <td className="td td-dense num text-ink-2">{age != null ? ago(age).split(' ')[0] : DASH}</td>}
      <td className={`td td-dense text-right ${feedClass(status)}`}>{feedWord(status)}</td>
    </tr>
  )
})
