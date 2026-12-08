import { Fragment, memo, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useFetch } from '../lib/useFetch'
import { post } from '../lib/api'
import { useScrub } from '../lib/live'
import type { Protocols, Scenario, DrillResult, DrillHistoryRow } from '../lib/api'
import { Sec, PullFigures, LiveOnly, Empty, Cols, W, Th, F } from '../components/ui'
import TokenMark, { TickerLink } from '../components/TokenMark'
import { usd, num, pct, short, shares, blockNum, dtFull, timeOnly, DASH } from '../lib/format'

const GRID = 20
const behaviorWord = (b: string) => b === 'halts' ? 'Frozen' : b === 'adjusts' ? 'Adjusts' : b === 'misprices' ? 'Misprices' : 'Reprices'
const behaviorClass = (b: string) => b === 'adjusts' ? 'text-accent' : b === 'misprices' ? 'text-red' : b === 'halts' ? 'text-ink' : 'text-ink-2'

export default function Drill() {
  const [params] = useSearchParams(); const { block } = useScrub()
  const { data: protocols } = useFetch<Protocols>('/drill/protocols', 120000)
  const { data: scenarios } = useFetch<Scenario[]>('/drill/scenarios', 0)
  const { data: history, setData: setHistory } = useFetch<DrillHistoryRow[]>('/drill/history', 0)
  const [symbol, setSymbol] = useState(params.get('s') ?? '')
  const [scenario, setScenario] = useState('split')
  const [param, setParam] = useState<number | null>(null)
  const [result, setResult] = useState<DrillResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [allTokens, setAllTokens] = useState(false)
  const sc = scenarios?.find((s) => s.id === scenario)
  const scName = (id: string) => scenarios?.find((s) => s.id === id)?.name ?? id.replace('_', ' ')
  useEffect(() => { if (sc?.param) setParam(sc.param.default) }, [sc])
  useEffect(() => { if (!symbol && protocols?.bySymbol.length) setSymbol(protocols.bySymbol[0].symbol) }, [protocols, symbol])
  const exposure = useMemo(() => protocols?.bySymbol.find((b) => b.symbol === symbol), [protocols, symbol])
  const totalBorrow = protocols?.bySymbol.reduce((s, b) => s + b.borrowUsd, 0) ?? 0
  const grid = protocols?.bySymbol ?? []
  const selectedIdx = grid.findIndex((b) => b.symbol === symbol)
  const gridShown = allTokens || grid.length <= GRID ? grid : grid.slice(0, Math.max(GRID, selectedIdx + 1))

  const run = async () => {
    setBusy(true); setErr(null)
    try { const r = await post<DrillResult>('/drill', { scenario, target: symbol, param }); setResult(r); setHistory([{ id: r.id, createdAt: r.createdAt, scenario: r.scenario, target: r.symbol, block: r.block, summary: r.summary }, ...(history ?? [])]) }
    catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  const last = result ? { n: result.summary.newlyLiquidatable, note: `Newly liquidatable · ${usd(result.summary.debtAtRiskUsd, { compact: true })} debt at risk · block ${blockNum(result.block)}` } : history?.[0] ? { n: history[0].summary.newlyLiquidatable, note: `Newly liquidatable · ${history[0].target} ${scName(history[0].scenario).toLowerCase()} · ${usd(history[0].summary.debtAtRiskUsd, { compact: true })} at risk` } : null

  return (
    <div className="flex flex-col gap-12">
      <PullFigures items={[
        { hero: true, label: 'Collateral on Morpho', value: usd(totalBorrow, { compact: true }), note: protocols ? `Borrowed against ${protocols.bySymbol.length} tokens in ${protocols.markets.length} markets${protocols.index?.backfilling ? ' · index still backfilling' : ''}` : 'Loading…' },
        { label: 'Subject', value: symbol ? <span className="inline-flex items-center gap-2 align-middle"><TokenMark symbol={symbol} size={20} eager /><TickerLink plain symbol={symbol} /></span> : DASH, note: exposure ? `${usd(exposure.borrowUsd, { compact: true })} borrowed across ${exposure.markets} markets` : 'No open borrows' },
        { label: 'Scenario', value: sc?.name ?? DASH, note: sc?.param ? `${sc.param.name} = ${param ?? sc.param.default}` : '' },
        { label: 'Last finding', value: last ? num(last.n, 0) : DASH, red: !!last && last.n > 0, note: last?.note ?? 'None yet' },
      ]} />

      <div className="grid grid-cols-12 gap-7 items-start">
        <div className="col col-span-4">
          <Sec title="Stress test">
            {block != null && <LiveOnly />}
            <div className="flex flex-col gap-6">
              <div><div className="t-label text-ink-2 mb-2">Stock token</div>
                <div className="grid grid-cols-5 gap-1">
                  {gridShown.map((b, i) => { const on = symbol === b.symbol; return (
                    <div key={b.symbol} role="button" tabIndex={0} onClick={() => setSymbol(b.symbol)} onKeyDown={(e) => { if (e.target !== e.currentTarget) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSymbol(b.symbol) } }} className={`tile h-[76px] flex flex-col items-center justify-center gap-[1px] border cursor-pointer ${on ? 'tile-on bg-paper-2 border-ink' : 'border-transparent hover:bg-paper-2'}`} title={`${usd(b.borrowUsd, { compact: true })} borrowed · ${b.markets} markets`}>
                      <TokenMark symbol={b.symbol} size={20} eager={i < 20} />
                      <span className="t-label text-ink mt-[1px]">{b.symbol}</span>
                      <span className="t-small text-ink-2">{usd(b.borrowUsd, { compact: true })}</span>
                      <TickerLink plain symbol={b.symbol} className="tile-link t-small !text-accent" tabIndex={on ? 0 : -1}>Tear sheet</TickerLink>
                    </div>) })}
                </div>
                {grid.length > gridShown.length && <button className="t-label text-ink w-full h-8 hover:bg-paper-2 mt-1" onClick={() => setAllTokens(true)}>Show all {grid.length}</button>}
                {allTokens && grid.length > GRID && <button className="t-label text-ink w-full h-8 hover:bg-paper-2 mt-1" onClick={() => setAllTokens(false)}>Show fewer</button>}
              </div>
              <div><div className="t-label text-ink-2 mb-2">Scenario</div>
                <div className="flex flex-col">{(scenarios ?? []).map((s) => (
                  <button key={s.id} onClick={() => setScenario(s.id)} className={`text-left flex gap-3 items-start px-2 py-2 min-h-10 ${scenario === s.id ? 'bg-paper-2' : 'hover:bg-paper-2'}`}>
                    <span className={`mt-1 inline-block w-3 h-3 rounded-full border border-ink shrink-0 ${scenario === s.id ? 'bg-ink' : ''}`} />
                    <span><span className="t-body font-semibold text-ink">{s.name}</span><span className="block t-small text-ink-2">{s.description}</span></span>
                  </button>))}</div></div>
              {sc?.param && <div><div className="t-label text-ink-2 mb-2">{sc.param.name} <span className="text-ink ml-1">{param}</span></div>
                <input type="range" className="w-full" min={sc.param.min} max={sc.param.max} step={sc.param.step} value={param ?? sc.param.default} onChange={(e) => setParam(Number(e.target.value))} /></div>}
              <button className="btn btn-primary w-full" onClick={run} disabled={busy || !symbol}>{busy ? 'Working…' : 'Run on live mainnet state'}</button>
              <div className="t-small text-ink-2">Read only. The scenario is injected with eth_simulateV1 state overrides and every market’s own oracle and positions are re-read inside that simulated block. Nothing is signed or sent.</div>
              {err && <div className="t-body text-red">{err}</div>}
            </div>
          </Sec>
        </div>

        <div className="col col-span-8 flex flex-col gap-12">
          <Sec title="Finding" right={result ? <span>Simulated at block <span className="text-ink">{blockNum(result.block)}</span> · {dtFull(result.createdAt / 1000)}</span> : undefined}>
            {result ? <Result r={result} scenarioName={scName(result.scenario)} /> : (
              <div>
                <h1 className="t-headline text-ink max-w-[62ch]">Pick a token and a scenario, then run</h1>
                <div className="t-deck text-ink-2 max-w-[62ch] mt-3 flex flex-col gap-3">
                  <p>Morpho values a position as <F>collateral × oracle.price()</F>. Collateral is stored in raw token units. The Chainlink feed quotes one share. When a split or a dividend changes the multiplier, the per-share price moves the other way and raw balances stay put, so any oracle that does not multiply by <F>uiMultiplier()</F> misprices by the ratio.</p>
                  <p>The drill overrides the token’s multiplier slot and the feed’s answer in one simulated block, re-runs each market’s oracle, and recomputes every borrower’s LTV against the market’s liquidation LTV. Oracles come out three ways: they <span className="text-accent">adjust</span>, they <span className="text-ink">freeze</span> the market, or they <span className="text-red">misprice</span>.</p>
                  <p>Findings are saved below.</p>
                </div>
              </div>
            )}
          </Sec>
          <Sec title="Previous findings">
            {!history?.length ? <Empty>No findings yet.</Empty> : (
              <table><Cols widths={[W.time, W.sym, undefined, W.count, W.count, W.liq, W.count, W.block]} /><thead><tr><Th>When</Th><Th>Token</Th><Th>Scenario</Th><Th num>Markets</Th><Th num>Borrowers</Th><Th num>Liquidatable</Th><Th num>At risk</Th><Th num>Block</Th></tr></thead>
                <tbody>{history.slice(0, 8).map((h) => (
                  <tr key={h.id} className="row-hover"><td className="td text-ink-2">{timeOnly(h.createdAt / 1000)} ET</td><td className="td"><span className="inline-flex items-center gap-[6px]"><TokenMark symbol={h.target} eager /><TickerLink symbol={h.target} /></span></td><td className="td">{scName(h.scenario)}</td><td className="td num">{h.summary.marketsTested}</td><td className="td num">{h.summary.borrowersTested}</td><td className={`td num ${h.summary.newlyLiquidatable ? 'text-red' : ''}`}>{h.summary.newlyLiquidatable}</td><td className="td num">{usd(h.summary.debtAtRiskUsd, { compact: true })}</td><td className="td num text-ink-2">{blockNum(h.block)}</td></tr>))}</tbody></table>
            )}
          </Sec>
        </div>
      </div>
    </div>
  )
}

const Result = memo(function Result({ r, scenarioName }: { r: DrillResult; scenarioName: string }) {
  const [open, setOpen] = useState<string | null>(null)
  const unaware = r.markets.filter((m) => m.behavior === 'misprices').length
  const halted = r.markets.filter((m) => m.behavior === 'halts').length
  const adjust = r.markets.filter((m) => m.behavior === 'adjusts').length
  const bad = r.summary.newlyLiquidatable > 0
  const above = r.summary.borrowersTested - r.summary.newlyLiquidatable
  return (
    <div>
      <h1 className={`t-headline ${bad ? 'text-red' : 'text-ink'}`}>{bad ? 'At risk' : 'Holds'}</h1>
      <p className="t-deck text-ink-2 max-w-[62ch] mt-3">A {scenarioName.toLowerCase()} of <F><TickerLink plain symbol={r.symbol} /></F> at ratio <F>{r.param}</F> leaves <F>{num(above, 0)} of {num(r.summary.borrowersTested, 0)}</F> borrowers above water across {num(r.summary.marketsTested, 0)} markets. {unaware} {unaware === 1 ? 'oracle misprices' : 'oracles misprice'} by the ratio, {halted} {halted === 1 ? 'freezes' : 'freeze'}, {adjust} {adjust === 1 ? 'adjusts' : 'adjust'}.{bad && <> <F>{usd(r.summary.debtAtRiskUsd, { compact: true })}</F> of debt is newly liquidatable.</>}</p>
      <PullFigures className="mt-[22px] mb-6" items={[
        { label: 'Markets', value: num(r.summary.marketsTested, 0) },
        { label: 'Misprice', value: `${unaware} of ${r.markets.length}`, red: unaware > 0 },
        { label: 'Frozen', value: `${halted}`, red: halted > 0 },
        { label: 'Borrowers', value: num(r.summary.borrowersTested, 0) },
        { label: 'Liquidatable', value: num(r.summary.newlyLiquidatable, 0), red: bad },
      ]} />
      <table>
        <Cols widths={[W.market, undefined, W.lltv, W.count, W.oracle, W.count, W.liq, W.count]} />
        <thead><tr><Th>Market</Th><Th>Pair</Th><Th num>LLTV</Th><Th num>Price</Th><Th>Oracle</Th><Th num>Borrowers</Th><Th num>Liquidatable</Th><Th num>At risk</Th></tr></thead>
        <tbody>
          {r.markets.map((m) => (
            <Fragment key={m.marketId}>
              <tr className={`row-hover cursor-pointer ${open === m.marketId ? 'row-open' : ''}`} onClick={() => setOpen(open === m.marketId ? null : m.marketId)}>
                <td className="td text-ink-2">{short(m.marketId, 5)}</td>
                <td className="td">{r.symbol} / {m.loanSymbol}</td>
                <td className="td num">{(m.lltv * 100).toFixed(1)}%</td>
                <td className="td num">{m.reverted ? <span className="text-ink-2">Reverted</span> : <span className={m.priceChangePct < -1 ? 'text-red' : ''}>{pct(m.priceChangePct)}</span>}</td>
                <td className={`td ${behaviorClass(m.behavior)}`}>{behaviorWord(m.behavior)}</td>
                <td className="td num">{m.borrowers.length}</td>
                <td className="td num">{m.borrowersAtRiskBefore} → <span className={m.borrowersAtRiskAfter > m.borrowersAtRiskBefore ? 'text-red' : ''}>{m.borrowersAtRiskAfter}</span></td>
                <td className="td num">{usd(m.debtAtRiskUsd, { compact: true })}</td>
              </tr>
              {open === m.marketId && (
                <tr><td colSpan={8} className="p-0 border-b border-rule">
                  <div className="px-4 py-4 bg-paper-2">
                    <div className="t-small text-ink-2 mb-3">Oracle {m.oracle}</div>
                    {m.borrowers.length === 0 ? <div className="t-body text-ink-2">No borrower positions in this market.</div> : (
                      <table><Cols widths={[undefined, W.wide, W.wide, W.pct, W.pct, W.status]} /><thead><tr><Th>Borrower</Th><Th num>Collateral (shares)</Th><Th num>Debt</Th><Th num>LTV before</Th><Th num>LTV after</Th><Th>Status</Th></tr></thead>
                        <tbody>{m.borrowers.slice(0, 25).map((b) => (
                          <tr key={b.user}><td className="td">{short(b.user, 6)}</td><td className="td num">{shares(b.collateralShares)}</td><td className="td num">{num(b.borrowAssets)} {m.loanSymbol}</td><td className="td num">{(b.ltvBefore * 100).toFixed(1)}%</td><td className={`td num ${b.liquidatableAfter ? 'text-red' : ''}`}>{(b.ltvAfter * 100).toFixed(1)}%</td><td className={`td ${b.liquidatableAfter && !b.liquidatableBefore ? 'text-red' : b.liquidatableAfter ? 'text-ink-2' : 'text-accent'}`}>{b.liquidatableAfter && !b.liquidatableBefore ? 'Liquidated by scenario' : b.liquidatableAfter ? 'Already liquidatable' : 'Safe'}</td></tr>))}</tbody></table>
                    )}
                  </div>
                </td></tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
      <div className="mt-6 grid grid-cols-2 gap-7">
        <div className="col"><div className="t-label text-ink-2 mb-2">What was overridden</div><ul className="t-small text-ink-2 flex flex-col gap-1">{r.notes.map((n, i) => <li key={i}>{n}</li>)}</ul></div>
        {r.evidence[0] && <div className="col"><div className="t-label text-ink-2 mb-2">What the oracle read under the scenario</div><ul className="t-small text-ink-2 flex flex-col gap-1">{r.evidence[0].reads.map((e) => <li key={e.address}><span className="text-ink">{short(e.address, 6)}</span> {e.label}</li>)}</ul></div>}
      </div>
      <p className="t-caption text-ink-2 mt-4">Method: eth_simulateV1 with state overrides; every market’s oracle and positions are re-read inside the simulated block. Nothing is signed or sent.</p>
    </div>
  )
})
