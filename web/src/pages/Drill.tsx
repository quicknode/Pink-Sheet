import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useFetch } from '../lib/useFetch'
import { post } from '../lib/api'
import type { Protocols, Scenario, DrillResult } from '../lib/api'
import { Card, Stat, Pill, Empty, Spinner } from '../components/ui'
import { usd, num, pct, short, shares, blockNum } from '../lib/format'

export default function Drill() {
  const [params] = useSearchParams()
  const { data: protocols } = useFetch<Protocols>('/drill/protocols', 120000)
  const { data: scenarios } = useFetch<Scenario[]>('/drill/scenarios', 0)
  const { data: history, setData: setHistory } = useFetch<any[]>('/drill/history', 0)
  const [symbol, setSymbol] = useState(params.get('s') ?? '')
  const [scenario, setScenario] = useState('split')
  const [param, setParam] = useState<number | null>(null)
  const [result, setResult] = useState<DrillResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const sc = scenarios?.find((s) => s.id === scenario)
  useEffect(() => { if (sc?.param) setParam(sc.param.default) }, [sc])
  useEffect(() => { if (!symbol && protocols?.bySymbol.length) setSymbol(protocols.bySymbol[0].symbol) }, [protocols, symbol])
  const exposure = useMemo(() => protocols?.bySymbol.find((b) => b.symbol === symbol), [protocols, symbol])
  const totalBorrow = protocols?.bySymbol.reduce((s, b) => s + b.borrowUsd, 0) ?? 0

  const run = async () => {
    setBusy(true); setErr(null)
    try { const r = await post<DrillResult>('/drill', { scenario, target: symbol, param }); setResult(r); setHistory([{ id: r.id, createdAt: r.createdAt, scenario: r.scenario, target: r.symbol, block: r.block, summary: r.summary }, ...(history ?? [])]) }
    catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <div className="flex flex-col gap-5 rise">
      <div className="grid grid-cols-4 gap-4">
        <Stat dark label="Stock token collateral on Morpho" value={usd(totalBorrow, { compact: true })} sub={protocols ? `borrowed against ${protocols.bySymbol.length} tokens in ${protocols.markets.length} markets` : <Spinner />} />
        <Stat label="Selected token" value={symbol || '—'} mono={false} sub={exposure ? `${usd(exposure.borrowUsd, { compact: true })} borrowed across ${exposure.markets} markets` : 'no open borrows'} />
        <Stat label="Scenario" value={sc?.name ?? '—'} mono={false} sub={sc?.param ? `${sc.param.name} = ${param ?? sc.param.default}` : ''} />
        <Stat label="Last drill" value={result ? `${result.summary.newlyLiquidatable} newly liquidatable` : history?.[0] ? `${history[0].summary.newlyLiquidatable} newly liquidatable` : '—'} mono={false} sub={result ? `${usd(result.summary.debtAtRiskUsd, { compact: true })} debt at risk · block ${blockNum(result.block)}` : history?.[0] ? `${history[0].target} ${history[0].scenario} · ${usd(history[0].summary.debtAtRiskUsd, { compact: true })} at risk` : 'none yet'} />
      </div>

      <div className="grid grid-cols-3 gap-4">
        <Card title="Set up the drill" className="col-span-1">
          <div className="flex flex-col gap-3">
            <div><div className="label mb-1.5">Stock token</div>
              <select className="input" value={symbol} onChange={(e) => setSymbol(e.target.value)}>{(protocols?.bySymbol ?? []).map((b) => <option key={b.symbol} value={b.symbol}>{b.symbol} · {usd(b.borrowUsd, { compact: true })} borrowed · {b.markets} markets</option>)}</select></div>
            <div><div className="label mb-1.5">Scenario</div>
              <div className="flex flex-col gap-1.5">{(scenarios ?? []).map((s) => (
                <button key={s.id} onClick={() => setScenario(s.id)} className={`text-left rounded-xl border px-3 py-2 transition-colors ${scenario === s.id ? 'border-ink bg-ink text-white' : 'border-line hover:bg-panel-2'}`}>
                  <div className="text-[13px] font-medium">{s.name}</div><div className={`text-[11px] mt-0.5 ${scenario === s.id ? 'text-white/70' : 'text-ink-3'}`}>{s.description}</div>
                </button>))}</div></div>
            {sc?.param && <div><div className="label mb-1.5">{sc.param.name} <span className="num text-ink">{param}</span></div>
              <input type="range" className="w-full accent-ink" min={sc.param.min} max={sc.param.max} step={sc.param.step} value={param ?? sc.param.default} onChange={(e) => setParam(Number(e.target.value))} /></div>}
            <button className="btn btn-primary justify-center py-3" onClick={run} disabled={busy || !symbol}>{busy ? <Spinner /> : 'Run on live mainnet state'}</button>
            <div className="text-[11px] text-ink-3">Read only. The scenario is injected with eth_simulateV1 state overrides and every market’s own oracle and positions are re-read inside that simulated block. Nothing is signed or sent.</div>
            {err && <div className="text-[12px] text-down">{err}</div>}
          </div>
        </Card>

        <div className="col-span-2 flex flex-col gap-4">
          {result ? <Result r={result} /> : (
            <Card title="How to read a drill">
              <div className="text-[13px] text-ink-2 leading-relaxed flex flex-col gap-2">
                <p>Morpho values a position as <span className="num">collateral × oracle.price()</span>. Collateral is stored in raw token units. The Chainlink feed quotes one share. When a split or a dividend changes the multiplier, the per-share price moves the other way and raw balances stay put, so any oracle that does not multiply by <span className="num">uiMultiplier()</span> misprices by the ratio.</p>
                <p>The drill overrides the token’s multiplier slot and the feed’s answer in one simulated block, re-runs each market’s oracle, and recomputes every borrower’s LTV against the market’s liquidation LTV. Markets whose oracle reprices by less than half the expected move are flagged as multiplier-aware.</p>
                <p>Pick a token and run. Results are saved below.</p>
              </div>
            </Card>
          )}
          <Card title="Previous drills" pad={false}>
            {!history?.length ? <Empty>No drills yet.</Empty> : (
              <table className="w-full"><thead><tr><th className="th">When</th><th className="th">Token</th><th className="th">Scenario</th><th className="th">Markets</th><th className="th">Borrowers</th><th className="th">Newly liquidatable</th><th className="th">Debt at risk</th><th className="th">Block</th></tr></thead>
                <tbody>{history.slice(0, 8).map((h) => (
                  <tr key={h.id} className="hover:bg-panel-2"><td className="td text-ink-2">{new Date(h.createdAt).toLocaleTimeString()}</td><td className="td font-semibold">{h.target}</td><td className="td">{h.scenario.replace('_', ' ')}</td><td className="td num">{h.summary.marketsTested}</td><td className="td num">{h.summary.borrowersTested}</td><td className="td num">{h.summary.newlyLiquidatable}</td><td className="td num">{usd(h.summary.debtAtRiskUsd, { compact: true })}</td><td className="td num text-ink-2">{blockNum(h.block)}</td></tr>))}</tbody></table>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}

function Result({ r }: { r: DrillResult }) {
  const [open, setOpen] = useState<string | null>(null)
  const unaware = r.markets.filter((m) => m.behavior === 'misprices').length
  const halted = r.markets.filter((m) => m.behavior === 'halts').length
  return (
    <Card title={`${r.symbol} · ${r.scenario.replace('_', ' ')} ${r.param}`} right={<span className="text-[12px] text-ink-3">simulated at block <span className="num">{blockNum(r.block)}</span></span>}>
      <div className="grid grid-cols-5 gap-3 mb-4">
        <Mini k="Markets tested" v={num(r.summary.marketsTested, 0)} />
        <Mini k="Oracles that misprice" v={`${unaware} of ${r.markets.length}`} tone={unaware ? 'down' : 'up'} />
        <Mini k="Markets that freeze" v={`${halted}`} tone={halted ? 'down' : 'up'} />
        <Mini k="Borrowers tested" v={num(r.summary.borrowersTested, 0)} />
        <Mini k="Newly liquidatable" v={num(r.summary.newlyLiquidatable, 0)} tone={r.summary.newlyLiquidatable ? 'down' : 'up'} />
      </div>
      <div className="flex flex-col gap-2">
        {r.markets.map((m) => (
          <div key={m.marketId} className="rounded-xl border border-line-2 bg-panel-2">
            <button className="w-full flex items-center gap-3 px-4 py-3 text-left" onClick={() => setOpen(open === m.marketId ? null : m.marketId)}>
              <span className="num text-[12px] text-ink-2 w-24">{short(m.marketId, 5)}</span>
              <span className="text-[12px] w-20">{r.symbol} / {m.loanSymbol}</span>
              <span className="text-[12px] text-ink-3 w-20">LLTV {(m.lltv * 100).toFixed(1)}%</span>
              <span className="num text-[12px] w-28">price {m.reverted ? <span className="text-down">reverted</span> : <span className={m.priceChangePct < -1 ? 'text-down' : 'text-ink'}>{pct(m.priceChangePct)}</span>}</span>
              <span>{m.behavior === 'halts' ? <Pill tone="warn">halts: oracle reverts, market frozen</Pill> : m.behavior === 'adjusts' ? <Pill tone="up">adjusts for the multiplier</Pill> : m.behavior === 'misprices' ? <Pill tone="down">misprices by the ratio</Pill> : <Pill tone="neutral">reprices</Pill>}</span>
              <span className="ml-auto text-[12px] text-ink-2">{m.borrowers.length} borrowers · {m.borrowersAtRiskBefore} → <span className={m.borrowersAtRiskAfter > m.borrowersAtRiskBefore ? 'text-down font-semibold' : ''}>{m.borrowersAtRiskAfter}</span> liquidatable · {usd(m.debtAtRiskUsd, { compact: true })} at risk</span>
            </button>
            {open === m.marketId && (
              <div className="px-4 pb-3">
                <div className="text-[11px] text-ink-3 mb-2">oracle <span className="num">{m.oracle}</span></div>
                {m.borrowers.length === 0 ? <div className="text-[12px] text-ink-3">No borrower positions available for this market (the Morpho positions index is not exposed for this chain yet; totals come from the chain).</div> : (
                  <table className="w-full"><thead><tr><th className="th">Borrower</th><th className="th">Collateral (shares)</th><th className="th">Debt</th><th className="th">LTV before</th><th className="th">LTV after</th><th className="th">Status</th></tr></thead>
                    <tbody>{m.borrowers.slice(0, 25).map((b) => (
                      <tr key={b.user}><td className="td num">{short(b.user)}</td><td className="td num">{shares(b.collateralShares)}</td><td className="td num">{num(b.borrowAssets)} {m.loanSymbol}</td><td className="td num">{(b.ltvBefore * 100).toFixed(1)}%</td><td className={`td num ${b.liquidatableAfter ? 'text-down font-semibold' : ''}`}>{(b.ltvAfter * 100).toFixed(1)}%</td><td className="td">{b.liquidatableAfter && !b.liquidatableBefore ? <Pill tone="down">liquidated by scenario</Pill> : b.liquidatableAfter ? <Pill tone="warn">already liquidatable</Pill> : <Pill tone="up">safe</Pill>}</td></tr>))}</tbody></table>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-4">
        <div><div className="label mb-1.5">What was overridden</div><ul className="text-[12px] text-ink-2 flex flex-col gap-1">{r.notes.map((n, i) => <li key={i} className="num">{n}</li>)}</ul></div>
        {r.evidence[0] && <div><div className="label mb-1.5">What the oracle read under the scenario</div><ul className="text-[12px] text-ink-2 flex flex-col gap-1">{r.evidence[0].reads.map((e) => <li key={e.address}><span className="num">{short(e.address, 6)}</span> <span className="text-ink-3">{e.label}</span></li>)}</ul></div>}
      </div>
    </Card>
  )
}
const Mini = ({ k, v, tone }: { k: string; v: string; tone?: 'up' | 'down' }) => <div className="rounded-xl border border-line-2 bg-panel-2 px-3 py-2.5"><div className="label">{k}</div><div className={`text-[20px] font-semibold num mt-1 ${tone === 'down' ? 'text-down' : tone === 'up' ? 'text-up' : ''}`}>{v}</div></div>
