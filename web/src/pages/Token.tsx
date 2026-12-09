import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { useFetch } from '../lib/useFetch'
import { useFlight, useScrub, blockParam, useBp } from '../lib/live'
import type { TokenPage, TokenMarket, SeriesPoint, Status } from '../lib/api'
import { Lead, F, Sec, KeyFigures, LiveValue, Empty, Loading, Note, Unavailable, Cols, W, Th, useSort, Copy, feedWord, feedClass, T } from '../components/ui'
import TokenMark from '../components/TokenMark'
import { Ledger } from '../components/Ledger'
import { Flow } from '../components/Flow'
import { ActionBrief } from '../components/ActionBrief'
import { rowKey } from '../components/Ticket'
import { usd, usdWords, usdOrDash, num, shares, short, ago, blockNum, plural, pct, DASH } from '../lib/format'
import { Countdown, sessionName } from '../components/SessionClock'
import { EXPLORER_ADDR } from '../lib/constants'

const sessionWord = (n?: string) => n === 'REGULAR' ? 'open' : n === 'CLOSED' ? 'closed' : n === 'PRE' ? 'in pre-market' : n === 'POST' ? 'in after-hours' : n === 'OVERNIGHT' ? 'in the overnight session' : ''

export default function Token() {
  const { symbol: raw = '' } = useParams(); const symbol = raw.toUpperCase()
  const [params] = useSearchParams()
  if (raw !== symbol) return <Navigate to={{ pathname: `/token/${symbol}`, search: params.toString() ? `?${params}` : '' }} replace />
  return <TearSheet key={symbol} symbol={symbol} />
}

function TearSheet({ symbol }: { symbol: string }) {
  const { block } = useScrub(); const pinned = block != null; const { md } = useBp()
  const liveFlight = useFlight()
  const [notFound, setNotFound] = useState(false)
  const { data, error, loading } = useFetch<TokenPage>(notFound ? null : `/token/${symbol}${blockParam(block)}`, pinned ? 0 : 15000)
  useEffect(() => { if (error?.startsWith('No listing')) setNotFound(true) }, [error])
  // flow is always live: the token's own minutes and the whole chain's, for the share of the last hour
  const { data: series } = useFetch<SeriesPoint[]>(notFound ? null : `/series?minutes=90&symbol=${symbol}`, 30000)
  const { data: allSeries } = useFetch<SeriesPoint[]>(notFound ? null : '/series?minutes=90', 30000)
  if (notFound) return <NotFound symbol={symbol} />
  const t = data?.token; const feed = data?.feed ?? null; const hasFeed = !!feed && feed.status !== 'NOT_CONFIGURED'
  const s = series ?? []; const hour = s.slice(-60); const allHour = (allSeries ?? []).slice(-60)
  const hourUsd = hour.reduce((a, p) => a + p.usd, 0), hourCount = hour.reduce((a, p) => a + p.count, 0), hourShares = hour.reduce((a, p) => a + (p.shares ?? 0), 0)
  const chainHourUsd = allHour.reduce((a, p) => a + p.usd, 0)
  const fl = data?.inFlight; const flOk = !!fl && fl.available !== false
  const busy = loading || !data
  return (
    <div className="flex flex-col gap-8 md:gap-10 xl:gap-12">
      <div>
        <Link to={{ pathname: '/listings', search: pinned ? `?edition=${block}` : '' }} className="t-label text-accent hover:text-ink inline-flex items-center gap-1.5 mb-3 md:mb-4 no-underline min-h-6"><span aria-hidden>←</span>All listings</Link>
        {t ? md ? (
          <div className="flex items-end justify-between gap-6 pb-6 border-b border-rule">
            <div className="flex items-baseline gap-3 min-w-0">
              <TokenMark symbol={symbol} size={20} eager className="self-center" />
              <span className={`${T.figure} text-ink`}>{symbol}</span>
              <span className={`${T.deck} text-ink-2 truncate`}>{t.name}</span>
            </div>
            <div className="t-small text-ink-2 whitespace-nowrap flex items-center gap-1">
              <span>Contract <span className="text-ink">{short(t.address, 4)}</span></span><Copy text={t.address} />
              <span>· <a href={`${EXPLORER_ADDR}${t.address}`} target="_blank" rel="noreferrer">Explorer ↗</a></span>
              {t.feed && <><span className="ml-1">· Feed <span className="text-ink">{short(t.feed, 4)}</span></span><Copy text={t.feed} /></>}
            </div>
          </div>
        ) : (
          <div className="pb-4 border-b border-rule">
            <div className="flex items-center gap-2"><TokenMark symbol={symbol} size={20} eager /><span className={`${T.figure} text-ink`}>{symbol}</span></div>
            <div className={`${T.deck} text-ink-2 mt-1`}>{t.name}</div>
            <div className="t-small text-ink-2 mt-3 flex items-center gap-1 h-6">Contract <span className="text-ink">{short(t.address, 4)}</span><Copy text={t.address} /> · <a className="hit" href={`${EXPLORER_ADDR}${t.address}`} target="_blank" rel="noreferrer">Explorer ↗</a></div>
            {t.feed && <div className="t-small text-ink-2 flex items-center gap-1 h-6 mt-1">Feed <span className="text-ink">{short(t.feed, 4)}</span><Copy text={t.feed} /></div>}
          </div>
        ) : <div className="h-12 border-b border-rule" />}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-7 mt-4">
          <div className="col md:col-span-7 xl:col-span-8 max-md:contents">
            <Lead className="max-md:order-1" kicker="Company" headline={headline(symbol, data, error, hasFeed, busy)} deck={!busy && data ? deck(symbol, data, hasFeed) : undefined} />
            <Sec keepRight className="max-md:order-3" title="Transfer flow, last 90 minutes" right={busy ? undefined : <span>Last hour <span className="text-ink"><LiveValue>{hasFeed ? usd(hourUsd, { compact: true }) : plural(hourCount, 'transfer')}</LiveValue></span></span>}>
              {pinned && <Note>Flow and corporate actions are live; price, multiplier, Morpho positions and the in-flight window are read at block {blockNum(block)}.</Note>}
              <Flow series={s} priced={hasFeed} format={hasFeed ? (v) => usd(v, { compact: true }) : (v) => num(v, 0)}
                caption={hasFeed ? 'Dollar value of stock token transfers per minute, Eastern time.' : 'Transfers per minute, Eastern time. This token has no Chainlink feed, so flow is counted, not priced.'}
                extra={[
                  { label: 'Share of last hour', value: <LiveValue>{hasFeed && chainHourUsd > 0 ? pct((hourUsd / chainHourUsd) * 100, 1, false) : DASH}</LiveValue> },
                  { label: 'Average transfer', value: <LiveValue>{hourCount ? (hasFeed ? usd(hourUsd / hourCount) : `${shares(hourShares / hourCount)} sh`) : DASH}</LiveValue> },
                ]} />
            </Sec>
          </div>
          <div className="col md:col-span-5 xl:col-span-4 max-md:order-2">
            <Sec title="Key figures" sub>
              <KeyFigures cells={[
                { hero: true, label: 'Last price', value: busy ? 'Loading…' : hasFeed ? <LiveValue>{usd(feed!.answer)}</LiveValue> : <span className="text-ink-2">{DASH}</span>, note: busy ? 'Loading…' : hasFeed ? <>Chainlink · {feed!.ageSeconds != null ? `${ago(feed!.ageSeconds)} ago` : DASH} · <span className={feedClass(feed!.status)}>{feedWord(feed!.status)}</span></> : 'No feed. Transfers are counted in shares; USD columns show an en dash' },
                { label: 'Session', value: busy ? 'Loading…' : sessionName(data!.session), note: busy ? 'Loading…' : pinned ? 'Session at that block' : <>Next change in <Countdown until={data!.session.nextChangeAt} /> · mint window {data!.session.mintWindowOpen ? 'open' : 'closed'}</> },
                { label: 'Multiplier', value: busy ? 'Loading…' : Number(t!.multiplierDecimal).toFixed(6), note: busy ? 'Loading…' : t!.pendingEffectiveAt != null ? <>Pending {Number(t!.pendingMultiplier).toFixed(6)} in <Countdown until={t!.pendingEffectiveAt} /></> : 'No change scheduled' },
                { label: 'Share of flight', value: busy ? 'Loading…' : !flOk ? <Unavailable /> : !hasFeed ? <span className="text-ink-2">{DASH}</span> : <LiveValue>{`${usd(fl!.valueUsd, { compact: true })}${data!.shareOfFlight != null ? ` · ${pct(data!.shareOfFlight * 100, 1, false)}` : ''}`}</LiveValue>, note: busy ? 'Loading…' : !flOk ? 'The settlement record starts after this edition' : !hasFeed ? `No feed · ${shares(fl!.sharesTotal ?? 0)} sh past the sequencer` : `${plural(fl!.count, 'transfer')} past the sequencer` },
                { label: 'Morpho debt', value: busy ? 'Loading…' : data!.morpho.markets.length === 0 ? <span className="text-ink-2">None</span> : data!.morpho.borrowUsd < 0.01 ? <span className="text-ink-2">{DASH}</span> : usd(data!.morpho.borrowUsd, { compact: true }), note: busy ? 'Loading…' : data!.morpho.markets.length === 0 ? 'Not used as collateral' : `${plural(data!.morpho.markets.length, 'market')} · ${data!.morpho.borrowUsd < 0.01 ? 'no debt' : `${plural(data!.morpho.borrowers, 'borrower')}${pinned ? ' now' : ''}`}` },
              ]} />
            </Sec>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-7">
        <div className="col md:col-span-12 xl:col-span-8 stack-t">
          <InFlight symbol={symbol} data={busy ? null : data} live={pinned ? null : liveFlight?.rows ?? null} pinned={pinned} />
        </div>
        <div className="col md:col-span-12 xl:col-span-4 stack-t">
          <Sec title="Corporate actions" right={<Link to={`/events?s=${symbol}`}>All notices →</Link>}>
            {busy ? <Loading h={160} /> : data!.actions.length === 0 ? <Empty>No corporate actions on record for {symbol}.</Empty> : <div>{data!.actions.slice(0, 7).map((a, i) => <ActionBrief key={`${a.effectiveAt}-${i}`} a={a} withSymbol={false} />)}</div>}
          </Sec>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-7">
        <div className="col md:col-span-12 xl:col-span-8 stack-t">
          <Lending symbol={symbol} markets={busy ? null : data!.morpho.markets} />
        </div>
        <div className="col md:col-span-12 xl:col-span-4 stack-t">
          <Sec title="Contract" sub>
            {busy ? <Loading h={160} /> : (
              <div className="flex flex-col">
                <Row k="Token" v={<>{short(t!.address, 4)} <Copy text={t!.address} /> <a className="hit inline-block px-1" href={`${EXPLORER_ADDR}${t!.address}`} target="_blank" rel="noreferrer">↗</a></>} />
                <Row k="Standard" v="ERC-8056 (ERC-20 with uiMultiplier)" />
                <Row k="Proxy" v="BeaconProxy → Stock" />
                <Row k="Feed" v={t!.feed ? <>{symbol} / USD · {short(t!.feed, 4)} <Copy text={t!.feed} /> <a className="hit inline-block px-1" href={`${EXPLORER_ADDR}${t!.feed}`} target="_blank" rel="noreferrer">↗</a></> : <span className="text-ink-2">No Chainlink feed</span>} />
                {t!.feed247 && <Row k="24/7 feed" v={<>{short(t!.feed247, 4)} <Copy text={t!.feed247} /> <a className="hit inline-block px-1" href={`${EXPLORER_ADDR}${t!.feed247}`} target="_blank" rel="noreferrer">↗</a></>} />}
                <Row k="Trading" v={tradingWord(t!)} />
              </div>
            )}
          </Sec>
        </div>
      </div>
    </div>
  )
}

const Row = ({ k, v }: { k: string; v: ReactNode }) => <div className="flex items-center justify-between gap-4 min-h-11 md:min-h-0 md:h-8 py-1 md:py-0 border-b border-rule last:border-b-0"><span className="t-label text-ink-2 shrink-0">{k}</span><span className="t-body text-ink text-right md:whitespace-nowrap overflow-hidden text-ellipsis">{v}</span></div>
const tradingWord = (t: TokenPage['token']) => {
  const caps = t.tradingCapabilities; if (!caps) return t.status === 'ACTIVE' ? 'Active' : t.status.toLowerCase()
  const whole = Object.values(caps).some((c) => c.whole === 'TRADING_STATUS_TRADABLE'), frac = Object.values(caps).some((c) => c.fractional === 'TRADING_STATUS_TRADABLE')
  return !whole && !frac ? 'Not tradable' : `Tradable · ${whole && frac ? 'whole and fractional' : whole ? 'whole shares' : 'fractional'}`
}

function headline(sym: string, d: TokenPage | null, error: string | null, hasFeed: boolean, busy: boolean) {
  if (error) return 'This tear sheet could not be printed'
  if (busy || !d) return `Loading ${sym}`
  if (!hasFeed) return `${sym} has no Chainlink feed on Robinhood Chain Mainnet`
  if (d.historic) return <>The {sym} feed read {usd(d.feed!.answer)} at block {blockNum(d.head?.number)}</>
  if (d.volumeAvailable === false || d.volume.count === 0) return <>{sym} has not moved in the last hour; the feed reads {usd(d.feed!.answer)}</>
  return <>{sym} moved {usdWords(d.volume.usd)} in the last hour across {plural(d.volume.count, 'transfer')}</>
}
function deck(sym: string, d: TokenPage, hasFeed: boolean) {
  const past = d.historic; const t = d.token; const f = d.feed; const fl = d.inFlight
  const flOk = fl.available !== false
  return <>
    {hasFeed ? <>The feed {past ? 'read' : 'reads'} <F>{usd(f!.answer)}</F>{f!.ageSeconds != null ? <>, {ago(f!.ageSeconds)} old</> : null}{sessionWord(d.session?.name) ? <>, with the market {sessionWord(d.session.name)}</> : null}. </> : <>Transfers are counted in shares only; nothing on this page is priced. </>}
    The multiplier {past ? 'was' : 'is'} <F>{Number(t.multiplierDecimal).toFixed(6)}</F>{t.pendingEffectiveAt != null ? <> and changes to {Number(t.pendingMultiplier).toFixed(6)} in <Countdown until={t.pendingEffectiveAt} /></> : null}.
    {flOk && hasFeed && <> <F>{usd(fl.valueUsd, { compact: true })}</F> of {sym} {past ? 'was' : 'is'} past the sequencer and not yet final{d.shareOfFlight != null ? <>, {pct(d.shareOfFlight * 100, 1, false)} of everything in flight</> : null}.</>}
    {flOk && !hasFeed && <> <F>{shares(fl.sharesTotal ?? 0)} shares</F> of {sym} {past ? 'were' : 'are'} past the sequencer; it has no Chainlink feed, so no dollar value.</>}
    {d.morpho.borrowUsd >= 0.01 && <> <F>{usd(d.morpho.borrowUsd, { compact: true })}</F> {past ? 'was' : 'is'} borrowed against it on Morpho across {plural(d.morpho.markets.length, 'market')}.</>}
  </>
}

const NotFound = ({ symbol }: { symbol: string }) => {
  const { data: status } = useFetch<Status>('/status', 0)
  return <Lead kicker="Listings" headline={`No listing for ${symbol}`} deck={<>Robinhood Chain Mainnet lists {status ? num(status.tokens, 0) : 'its'} stock tokens. Check the symbol, or find it in the <Link to="/listings">Listings</Link>.</>} />
}

function InFlight({ symbol, data, live, pinned }: { symbol: string; data: TokenPage | null; live: import('../lib/api').FlightRow[] | null; pinned: boolean }) {
  const rows = useMemo(() => {
    const base = data?.inFlight.rows ?? []
    const fresh = (live ?? []).filter((r) => r.symbol === symbol)
    const seen = new Set(base.map(rowKey)); return [...fresh.filter((r) => !seen.has(rowKey(r))), ...base].filter((r) => r.shares > 0.00001)
  }, [data, live, symbol])
  const ok = !data || data.inFlight.available !== false
  return (
    <Sec title="In flight" right={data && ok ? <span>Most recent transfers past the sequencer · {num(data.inFlight.count, 0)} lines</span> : undefined}>
      {!ok ? <Note>Not available for past editions.</Note> : <>
        <Ledger rows={rows} showToken={false} total={data?.inFlight.count} loading={!data} emptyText={`No ${symbol} transfers in flight.`} />
        {pinned && data && <Note>Window rebuilt with today's finality lag at the edition block.</Note>}
      </>}
    </Sec>
  )
}

function Lending({ symbol, markets }: { symbol: string; markets: TokenMarket[] | null }) {
  const { md, lg } = useBp()
  const keys = useMemo(() => ({ lltv: (m: TokenMarket) => m.lltv, borrowers: (m: TokenMarket) => m.borrowers, debt: (m: TokenMarket) => m.borrowUsd }), [])
  const { sorted, key, dir, onSort } = useSort(markets ?? [], keys); const sort = { key, dir, onSort }
  return (
    <Sec title="Lending" right={markets?.length ? <span>Morpho Blue markets using {symbol} as collateral · <Link to={`/drill?s=${symbol}`}>Run the drill →</Link></span> : undefined}>
      {!markets ? <Loading h={160} /> : markets.length === 0 ? <Empty>{symbol} is not used as collateral on Morpho Blue.</Empty> : (
        <table>
          <Cols widths={[W.market, lg && W.sym, W.lltv, lg && W.count, W.usd, md && W.block]} />
          <thead><tr><Th>Market</Th>{lg && <Th>Loan</Th>}<Th k="lltv" sort={sort} num>LLTV</Th>{lg && <Th k="borrowers" sort={sort} num>Borrowers</Th>}<Th k="debt" sort={sort} num>Debt</Th>{md && <Th num>Created</Th>}</tr></thead>
          <tbody>{sorted.map((m) => <tr key={m.marketId} className="row-hover"><td className="td text-ink-2">{short(m.marketId, 5)}</td>{lg && <td className="td">{m.loanSymbol}</td>}<td className="td num">{(m.lltv * 100).toFixed(1)}%</td>{lg && <td className="td num">{num(m.borrowers, 0)}</td>}<td className="td num">{usdOrDash(m.borrowUsd)}</td>{md && <td className="td num text-ink-2">{blockNum(m.creationBlock)}</td>}</tr>)}</tbody>
        </table>
      )}
    </Sec>
  )
}
