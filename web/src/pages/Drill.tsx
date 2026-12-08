import { Fragment, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useFetch } from '../lib/useFetch'
import { post } from '../lib/api'
import { useScrub } from '../lib/live'
import type { Protocols, Scenario, DrillResult, DrillHistoryRow } from '../lib/api'
import { DocHead, Section, Strip, Figure, Stamp, Empty, Cols, Mini } from '../components/ui'
import TokenMark from '../components/TokenMark'
import { usd, num, pct, short, shares, blockNum, dtFull } from '../lib/format'

const GRID = 20
const behaviorWord = (b: string) => b === 'halts' ? 'Frozen' : b === 'adjusts' ? 'Adjusts' : b === 'misprices' ? 'Misprices' : 'Reprices'
const behaviorClass = (b: string) => b === 'adjusts' ? 'text-green' : b === 'misprices' ? 'text-red' : b === 'halts' ? 'text-ink' : 'text-ink-2'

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
  const last = result ? { n: result.summary.newlyLiquidatable, sub: `Newly liquidatable · ${usd(result.summary.debtAtRiskUsd, { compact: true })} debt at risk · block ${blockNum(result.block)}` } : history?.[0] ? { n: history[0].summary.newlyLiquidatable, sub: `Newly liquidatable · ${history[0].target} ${scName(history[0].scenario).toLowerCase()} · ${usd(history[0].summary.debtAtRiskUsd, { compact: true })} at risk` } : null

  return (
    <div className="flex flex-col gap-12">
      <DocHead title="Stress test memorandum" form="Stress test memorandum · Form 4" scrub={{ block, mode: 'live' }} fields={[
        ['To', 'Risk desk'],
        ['From', 'Nottingham'],
        ['Re', symbol ? `${symbol} · ${sc?.name ?? scenario}${sc?.param ? ` · ${sc.param.name} ${param ?? sc.param.default}` : ''}` : 'Loading…'],
        ['Method', 'eth_simulateV1 with state overrides'],
      ]} />

      <Strip>
        <Figure hero label="Collateral on Morpho" value={usd(totalBorrow, { compact: true })} sub={protocols ? `Borrowed against ${protocols.bySymbol.length} tokens in ${protocols.markets.length} markets${protocols.index?.backfilling ? ' · index still backfilling' : ''}` : 'Loading…'} />
        <Figure label="Subject" value={symbol ? <span className="inline-flex items-center gap-2"><TokenMark symbol={symbol} size={24} eager />{symbol}</span> : '—'} sub={exposure ? `${usd(exposure.borrowUsd, { compact: true })} borrowed across ${exposure.markets} markets` : 'No open borrows'} />
        <Figure label="Scenario" value={sc?.name ?? '—'} sub={sc?.param ? `${sc.param.name} = ${param ?? sc.param.default}` : ''} />
        <Figure label="Last finding" value={last ? num(last.n, 0) : '—'} sub={last?.sub ?? 'None yet'} />
      </Strip>

      <div className="grid grid-cols-12 gap-6 items-start">
        <Section className="col-span-4" no="1" title="Set up">
          <div className="flex flex-col gap-6">
            <div><div className="t-label mb-3">Stock token</div>
              <div className="grid grid-cols-5 gap-1">
                {gridShown.map((b, i) => { const on = symbol === b.symbol; return (
                  <button key={b.symbol} onClick={() => setSymbol(b.symbol)} className={`h-14 flex flex-col items-center justify-center border ${on ? 'bg-paper-2 border-ink' : 'border-transparent hover:bg-paper-2'}`} title={`${usd(b.borrowUsd, { compact: true })} borrowed · ${b.markets} markets`}>
                    <TokenMark symbol={b.symbol} eager={i < 20} />
                    <span className="t-label text-ink">{b.symbol}</span>
                    <span className="t-small text-ink-2">{usd(b.borrowUsd, { compact: true })}</span>
                  </button>) })}
              </div>
              {grid.length > gridShown.length && <button className="t-label text-ink w-full h-9 hover:bg-paper-2 mt-1" onClick={() => setAllTokens(true)}>Show all {grid.length}</button>}
              {allTokens && grid.length > GRID && <button className="t-label text-ink w-full h-9 hover:bg-paper-2 mt-1" onClick={() => setAllTokens(false)}>Show fewer</button>}
            </div>
            <div><div className="t-label mb-3">Scenario</div>
              <div className="flex flex-col">{(scenarios ?? []).map((s) => (
                <button key={s.id} onClick={() => setScenario(s.id)} className={`text-left flex gap-3 items-start px-2 py-2 ${scenario === s.id ? 'bg-paper-2' : 'hover:bg-paper-2'}`}>
                  <span className={`tick mt-1 ${scenario === s.id ? 'tick-on' : ''}`} />
                  <span><span className="font-semibold">{s.name}</span><span className="block t-small text-ink-2">{s.description}</span></span>
                </button>))}</div></div>
            {sc?.param && <div><div className="t-label mb-2">{sc.param.name} <span className="text-ink font-mono normal-case tracking-normal ml-1">{param}</span></div>
              <input type="range" className="w-full" min={sc.param.min} max={sc.param.max} step={sc.param.step} value={param ?? sc.param.default} onChange={(e) => setParam(Number(e.target.value))} /></div>}
            <button className="btn btn-primary w-full" onClick={run} disabled={busy || !symbol}>{busy ? 'Working…' : 'Run on live mainnet state'}</button>
            <div className="t-small text-ink-2">Read only. The scenario is injected with eth_simulateV1 state overrides and every market’s own oracle and positions are re-read inside that simulated block. Nothing is signed or sent.</div>
            {err && <div className="t-body text-red">{err}</div>}
          </div>
        </Section>

        <div className="col-span-8 flex flex-col gap-12">
          {result ? <Result r={result} scenarioName={scName(result.scenario)} /> : (
            <Section no="2" title="How to read a finding">
              <div className="t-body text-ink-2 flex flex-col gap-3 max-w-[640px]">
                <p>Morpho values a position as <span className="text-ink">collateral × oracle.price()</span>. Collateral is stored in raw token units. The Chainlink feed quotes one share. When a split or a dividend changes the multiplier, the per-share price moves the other way and raw balances stay put, so any oracle that does not multiply by <span className="text-ink">uiMultiplier()</span> misprices by the ratio.</p>
                <p>The drill overrides the token’s multiplier slot and the feed’s answer in one simulated block, re-runs each market’s oracle, and recomputes every borrower’s LTV against the market’s liquidation LTV. Oracles come out three ways: they <span className="text-green">adjust</span>, they <span className="text-ink">freeze</span> the market, or they <span className="text-red">misprice</span>.</p>
                <p>Pick a token and a scenario, then run.</p>
              </div>
            </Section>
          )}
          <Section no="3" title="Previous findings">
            {!history?.length ? <Empty>No drills yet.</Empty> : (
              <table className="w-full"><Cols widths={[88, 88, undefined, 64, 80, 88, 88, 112]} /><thead><tr><th className="th">When</th><th className="th">Token</th><th className="th">Scenario</th><th className="th num">Markets</th><th className="th num">Borrowers</th><th className="th num">Liquidatable</th><th className="th num">At risk</th><th className="th num">Block</th></tr></thead>
                <tbody>{history.slice(0, 8).map((h) => (
                  <tr key={h.id} className="row-hover"><td className="td text-ink-2">{new Date(h.createdAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</td><td className="td"><span className="inline-flex items-center gap-2"><TokenMark symbol={h.target} eager /><span className="font-semibold">{h.target}</span></span></td><td className="td">{scName(h.scenario)}</td><td className="td num">{h.summary.marketsTested}</td><td className="td num">{h.summary.borrowersTested}</td><td className={`td num ${h.summary.newlyLiquidatable ? 'text-red font-semibold' : ''}`}>{h.summary.newlyLiquidatable}</td><td className="td num">{usd(h.summary.debtAtRiskUsd, { compact: true })}</td><td className="td num text-ink-2">{blockNum(h.block)}</td></tr>))}</tbody></table>
            )}
          </Section>
        </div>
      </div>
    </div>
  )
}

function Result({ r, scenarioName }: { r: DrillResult; scenarioName: string }) {
  const [open, setOpen] = useState<string | null>(null)
  const unaware = r.markets.filter((m) => m.behavior === 'misprices').length
  const halted = r.markets.filter((m) => m.behavior === 'halts').length
  const bad = r.summary.newlyLiquidatable > 0
  return (
    <Section no="2" title={<>Finding · {r.symbol}, {scenarioName.toLowerCase()}, ratio {r.param}</>} right={<span>Simulated at block <span className="text-ink">{blockNum(r.block)}</span> · {dtFull(r.createdAt / 1000)}</span>}>
      <div className="grid border-y border-rule mb-6" style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr)) 160px' }}>
        <Mini k="Markets" v={num(r.summary.marketsTested, 0)} />
        <Mini k="Misprice" v={`${unaware} of ${r.markets.length}`} red={unaware > 0} />
        <Mini k="Frozen" v={`${halted}`} red={halted > 0} />
        <Mini k="Borrowers" v={num(r.summary.borrowersTested, 0)} />
        <Mini k="Liquidatable" v={num(r.summary.newlyLiquidatable, 0)} red={bad} />
        <div className="grid place-items-center border-l border-rule" key={r.id}><Stamp verdict animate tone={bad ? 'red' : 'green'}>{bad ? 'At risk' : 'Holds'}</Stamp></div>
      </div>
      <table className="w-full">
        <Cols widths={[128, undefined, 64, 88, 88, 88, 104, 96]} />
        <thead><tr><th className="th">Market</th><th className="th">Pair</th><th className="th num">LLTV</th><th className="th num">Price</th><th className="th">Oracle</th><th className="th num">Borrowers</th><th className="th num">Liquidatable</th><th className="th num">At risk</th></tr></thead>
        <tbody>
          {r.markets.map((m) => (
            <Fragment key={m.marketId}>
              <tr className="row-hover cursor-pointer" onClick={() => setOpen(open === m.marketId ? null : m.marketId)}>
                <td className="td text-ink-2">{short(m.marketId, 5)}</td>
                <td className="td font-semibold">{r.symbol} / {m.loanSymbol}</td>
                <td className="td num">{(m.lltv * 100).toFixed(1)}%</td>
                <td className="td num">{m.reverted ? <span className="text-ink-2">Reverted</span> : <span className={m.priceChangePct < -1 ? 'text-red' : ''}>{pct(m.priceChangePct)}</span>}</td>
                <td className={`td ${behaviorClass(m.behavior)}`}>{behaviorWord(m.behavior)}</td>
                <td className="td num">{m.borrowers.length}</td>
                <td className="td num">{m.borrowersAtRiskBefore} → <span className={m.borrowersAtRiskAfter > m.borrowersAtRiskBefore ? 'text-red font-semibold' : ''}>{m.borrowersAtRiskAfter}</span></td>
                <td className="td num">{usd(m.debtAtRiskUsd, { compact: true })}</td>
              </tr>
              {open === m.marketId && (
                <tr><td colSpan={8} className="p-0 border-b border-rule">
                  <div className="px-3 py-4 bg-paper-2">
                    <div className="t-small text-ink-2 mb-4">Oracle {m.oracle}</div>
                    {m.borrowers.length === 0 ? <div className="t-body text-ink-2">No borrower positions in this market.</div> : (
                      <table className="w-full"><Cols widths={[undefined, 160, 160, 96, 96, 176]} /><thead><tr><th className="th">Borrower</th><th className="th num">Collateral (shares)</th><th className="th num">Debt</th><th className="th num">LTV before</th><th className="th num">LTV after</th><th className="th">Status</th></tr></thead>
                        <tbody>{m.borrowers.slice(0, 25).map((b) => (
                          <tr key={b.user}><td className="td">{short(b.user, 6)}</td><td className="td num">{shares(b.collateralShares)}</td><td className="td num">{num(b.borrowAssets)} {m.loanSymbol}</td><td className="td num">{(b.ltvBefore * 100).toFixed(1)}%</td><td className={`td num ${b.liquidatableAfter ? 'text-red font-semibold' : ''}`}>{(b.ltvAfter * 100).toFixed(1)}%</td><td className={`td ${b.liquidatableAfter && !b.liquidatableBefore ? 'text-red' : b.liquidatableAfter ? 'text-ink-2' : 'text-green'}`}>{b.liquidatableAfter && !b.liquidatableBefore ? 'Liquidated by scenario' : b.liquidatableAfter ? 'Already liquidatable' : 'Safe'}</td></tr>))}</tbody></table>
                    )}
                  </div>
                </td></tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
      <div className="mt-6 grid grid-cols-2 gap-6">
        <div><div className="t-label mb-2">What was overridden</div><ul className="t-small text-ink-2 flex flex-col gap-1">{r.notes.map((n, i) => <li key={i}>{n}</li>)}</ul></div>
        {r.evidence[0] && <div><div className="t-label mb-2">What the oracle read under the scenario</div><ul className="t-small text-ink-2 flex flex-col gap-1">{r.evidence[0].reads.map((e) => <li key={e.address}><span className="text-ink">{short(e.address, 6)}</span> {e.label}</li>)}</ul></div>}
      </div>
    </Section>
  )
}
