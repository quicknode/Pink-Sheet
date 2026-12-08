import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useFetch } from '../lib/useFetch'
import { post } from '../lib/api'
import type { Protocols, Scenario, DrillResult, Token } from '../lib/api'
import { DocHead, Section, Strip, Figure, Stamp, Box, Empty, Spinner } from '../components/ui'
import TokenMark from '../components/TokenMark'
import { usd, num, pct, short, shares, blockNum, dtFull } from '../lib/format'

export default function Drill() {
  const [params] = useSearchParams()
  const { data: protocols } = useFetch<Protocols>('/drill/protocols', 120000)
  const { data: scenarios } = useFetch<Scenario[]>('/drill/scenarios', 0)
  const { data: history, setData: setHistory } = useFetch<any[]>('/drill/history', 0)
  const { data: tokens } = useFetch<Token[]>('/tokens', 0)
  const bySym = useMemo(() => new Map((tokens ?? []).map((t) => [t.symbol, t])), [tokens])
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
  const tok = bySym.get(symbol)

  const run = async () => {
    setBusy(true); setErr(null)
    try { const r = await post<DrillResult>('/drill', { scenario, target: symbol, param }); setResult(r); setHistory([{ id: r.id, createdAt: r.createdAt, scenario: r.scenario, target: r.symbol, block: r.block, summary: r.summary }, ...(history ?? [])]) }
    catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <div className="flex flex-col gap-7">
      <DocHead title="Stress test memorandum" form="Form N-4" fields={[
        ['To', 'Risk desk'],
        ['From', 'Nottingham'],
        ['Re', symbol ? `${symbol} · ${sc?.name ?? scenario}${sc?.param ? ` · ${sc.param.name} ${param ?? sc.param.default}` : ''}` : '…'],
        ['Method', 'eth_simulateV1 with state overrides, every oracle re-read inside the simulated block'],
      ]} />

      <Strip cols={4}>
        <Figure big label="Stock token collateral on Morpho" value={usd(totalBorrow, { compact: true })} sub={protocols ? `borrowed against ${protocols.bySymbol.length} tokens in ${protocols.markets.length} markets${protocols.index?.backfilling ? ' · index still backfilling' : ''}` : <Spinner />} />
        <Figure label="Subject" value={symbol ? <span className="flex items-center gap-2.5">{tok && <TokenMark address={tok.address} symbol={symbol} size={30} />}{symbol}</span> : '—'} sub={exposure ? `${usd(exposure.borrowUsd, { compact: true })} borrowed across ${exposure.markets} markets` : 'no open borrows'} />
        <Figure label="Scenario" value={sc?.name ?? '—'} sub={sc?.param ? `${sc.param.name} = ${param ?? sc.param.default}` : ''} />
        <Figure label="Last finding" value={result ? `${result.summary.newlyLiquidatable}` : history?.[0] ? `${history[0].summary.newlyLiquidatable}` : '—'} sub={result ? `newly liquidatable · ${usd(result.summary.debtAtRiskUsd, { compact: true })} debt at risk · block ${blockNum(result.block)}` : history?.[0] ? `newly liquidatable · ${history[0].target} ${history[0].scenario} · ${usd(history[0].summary.debtAtRiskUsd, { compact: true })} at risk` : 'none yet'} />
      </Strip>

      <div className="grid grid-cols-3 gap-8 rise">
        <Section no="1." title="Set up" right="tick one of each">
          <div className="flex flex-col gap-5">
            <div><div className="label mb-2.5">Stock token <span className="hand ml-2">circle one</span></div>
              <div className="grid grid-cols-5 gap-y-3 gap-x-1 max-h-[250px] overflow-auto pr-1 py-2">
                {(protocols?.bySymbol ?? []).map((b) => { const t = bySym.get(b.symbol); const on = symbol === b.symbol; return (
                  <button key={b.symbol} onClick={() => setSymbol(b.symbol)} className="flex flex-col items-center gap-1.5 group" title={`${usd(b.borrowUsd, { compact: true })} borrowed · ${b.markets} markets`}>
                    <span className={`inline-grid place-items-center w-9 h-9 ${on ? 'circled' : ''}`}><TokenMark address={t?.address ?? ''} symbol={b.symbol} size={26} /></span>
                    <span className={`font-typed text-[11px] ${on ? 'font-bold' : 'text-ink-2 group-hover:text-ink'}`}>{b.symbol}</span>
                    <span className="font-typed text-[9.5px] text-pencil -mt-1">{usd(b.borrowUsd, { compact: true })}</span>
                  </button>) })}
              </div></div>
            <div><div className="label mb-2">Scenario</div>
              <div className="flex flex-col gap-1.5">{(scenarios ?? []).map((s) => (
                <button key={s.id} onClick={() => setScenario(s.id)} className={`text-left flex gap-2.5 items-start px-2 py-1.5 -mx-2 hover:bg-hl/30 ${scenario === s.id ? 'bg-hl/50' : ''}`}>
                  <span className="box mt-0.5">{scenario === s.id ? 'X' : ''}</span>
                  <span><span className="font-typed font-bold text-[12.5px]">{s.name}</span><span className="block font-typed text-[11px] text-ink-2 leading-snug">{s.description}</span></span>
                </button>))}</div></div>
            {sc?.param && <div><div className="label mb-2">{sc.param.name} <span className="font-typed text-ink text-[12px] normal-case tracking-normal ml-1">{param}</span></div>
              <input type="range" className="w-full" min={sc.param.min} max={sc.param.max} step={sc.param.step} value={param ?? sc.param.default} onChange={(e) => setParam(Number(e.target.value))} /></div>}
            <button className="btn btn-primary py-3 text-[13px]" onClick={run} disabled={busy || !symbol}>{busy ? <Spinner /> : 'Run on live mainnet state'}</button>
            <div className="font-typed text-[11px] text-ink-2 leading-snug">Read only. The scenario is injected with eth_simulateV1 state overrides and every market’s own oracle and positions are re-read inside that simulated block. Nothing is signed or sent.</div>
            {err && <div className="font-typed text-[12px] text-red">{err}</div>}
          </div>
        </Section>

        <div className="col-span-2 flex flex-col gap-8">
          {result ? <Result r={result} tok={bySym.get(result.symbol)} /> : (
            <Section no="2." title="How to read a finding">
              <div className="font-typed text-[12.5px] text-ink-2 leading-relaxed flex flex-col gap-2.5 max-w-[720px]">
                <p>Morpho values a position as <b className="text-ink">collateral × oracle.price()</b>. Collateral is stored in raw token units. The Chainlink feed quotes one share. When a split or a dividend changes the multiplier, the per-share price moves the other way and raw balances stay put, so any oracle that does not multiply by <b className="text-ink">uiMultiplier()</b> misprices by the ratio.</p>
                <p>The drill overrides the token’s multiplier slot and the feed’s answer in one simulated block, re-runs each market’s oracle, and recomputes every borrower’s LTV against the market’s liquidation LTV. Oracles come out three ways: they <Stamp tone="green" size="sm" seed="a">adjust</Stamp>, they <Stamp tone="black" size="sm" seed="h">halt</Stamp> and freeze the market, or they <Stamp tone="red" size="sm" seed="m">misprice</Stamp>.</p>
                <p className="hand text-[18px]">circle a token on the left and run.</p>
              </div>
            </Section>
          )}
          <Section no={result ? '3.' : '3.'} title="Previous findings">
            {!history?.length ? <Empty>No drills yet.</Empty> : (
              <table className="w-full greenbar"><thead><tr><th className="th">When</th><th className="th">Token</th><th className="th">Scenario</th><th className="th text-right">Markets</th><th className="th text-right">Borrowers</th><th className="th text-right">Newly liquidatable</th><th className="th text-right">Debt at risk</th><th className="th text-right">Block</th></tr></thead>
                <tbody>{history.slice(0, 8).map((h) => { const t = bySym.get(h.target); return (
                  <tr key={h.id} className="row-hover"><td className="td text-ink-2">{new Date(h.createdAt).toLocaleTimeString()}</td><td className="td"><span className="flex items-center gap-2"><TokenMark address={t?.address ?? ''} symbol={h.target} size={20} /><b>{h.target}</b></span></td><td className="td">{h.scenario.replace('_', ' ')}</td><td className="td text-right">{h.summary.marketsTested}</td><td className="td text-right">{h.summary.borrowersTested}</td><td className={`td text-right ${h.summary.newlyLiquidatable ? 'text-red font-bold' : ''}`}>{h.summary.newlyLiquidatable}</td><td className="td text-right">{usd(h.summary.debtAtRiskUsd, { compact: true })}</td><td className="td text-right text-ink-2">{blockNum(h.block)}</td></tr>) })}</tbody></table>
            )}
          </Section>
        </div>
      </div>
    </div>
  )
}

function Result({ r, tok }: { r: DrillResult; tok?: Token }) {
  const [open, setOpen] = useState<string | null>(null)
  const unaware = r.markets.filter((m) => m.behavior === 'misprices').length
  const halted = r.markets.filter((m) => m.behavior === 'halts').length
  const bad = r.summary.newlyLiquidatable > 0
  return (
    <Section no="2." title={<span className="inline-flex items-center gap-2.5">Finding · {tok && <TokenMark address={tok.address} symbol={r.symbol} size={18} />}{r.symbol} {r.scenario.replace('_', ' ')} {r.param}</span>} right={<span>simulated at block <b>{blockNum(r.block)}</b> · {dtFull(r.createdAt / 1000)}</span>}>
      <div className="grid border-b-2 border-ink divide-x divide-rule-2 mb-4" style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr)) 150px' }}>
        <Mini k="Markets tested" v={num(r.summary.marketsTested, 0)} />
        <Mini k="Oracles that misprice" v={`${unaware} of ${r.markets.length}`} red={unaware > 0} />
        <Mini k="Markets that freeze" v={`${halted}`} red={halted > 0} />
        <Mini k="Borrowers tested" v={num(r.summary.borrowersTested, 0)} />
        <Mini k="Newly liquidatable" v={num(r.summary.newlyLiquidatable, 0)} red={bad} />
        <div className="grid place-items-center"><Stamp tone={bad ? 'red' : 'green'} size="xl" seed={`${r.id}`} animate>{bad ? 'At risk' : 'Holds'}</Stamp></div>
      </div>
      <table className="w-full">
        <thead><tr><th className="th">Market</th><th className="th">Pair</th><th className="th text-right">LLTV</th><th className="th text-right">Price</th><th className="th">Oracle</th><th className="th text-right">Borrowers</th><th className="th text-right">Liquidatable</th><th className="th text-right">At risk</th></tr></thead>
        <tbody>
          {r.markets.map((m) => (
            <Fragment key={m.marketId}>
              <tr className="row-hover cursor-pointer" onClick={() => setOpen(open === m.marketId ? null : m.marketId)}>
                <td className="td text-ink-2">{short(m.marketId, 5)}</td>
                <td className="td font-bold">{r.symbol} / {m.loanSymbol}</td>
                <td className="td text-right">{(m.lltv * 100).toFixed(1)}%</td>
                <td className="td text-right">{m.reverted ? <span className="hand text-[15px]">reverted</span> : <span className={m.priceChangePct < -1 ? 'text-red' : ''}>{pct(m.priceChangePct)}</span>}</td>
                <td className="td">{m.behavior === 'halts' ? <Stamp tone="black" size="sm" seed={m.marketId}>Frozen</Stamp> : m.behavior === 'adjusts' ? <Stamp tone="green" size="sm" seed={m.marketId}>Adjusts</Stamp> : m.behavior === 'misprices' ? <Stamp tone="red" size="sm" seed={m.marketId}>Misprices</Stamp> : <Stamp tone="pencil" size="sm" seed={m.marketId}>Reprices</Stamp>}</td>
                <td className="td text-right">{m.borrowers.length}</td>
                <td className="td text-right">{m.borrowersAtRiskBefore} → <span className={m.borrowersAtRiskAfter > m.borrowersAtRiskBefore ? 'text-red font-bold' : ''}>{m.borrowersAtRiskAfter}</span></td>
                <td className="td text-right">{usd(m.debtAtRiskUsd, { compact: true })}</td>
              </tr>
              {open === m.marketId && (
                <tr><td colSpan={8} className="px-3 pb-4 pt-2 inset">
                  <div className="font-typed text-[11px] text-ink-2 mb-2">oracle {m.oracle}</div>
                  {m.borrowers.length === 0 ? <div className="font-typed text-[12px] text-pencil italic">No borrower positions in this market.</div> : (
                    <table className="w-full"><thead><tr><th className="th">Borrower</th><th className="th text-right">Collateral (shares)</th><th className="th text-right">Debt</th><th className="th text-right">LTV before</th><th className="th text-right">LTV after</th><th className="th">Status</th></tr></thead>
                      <tbody>{m.borrowers.slice(0, 25).map((b) => (
                        <tr key={b.user} className="row-hover"><td className="td">{short(b.user)}</td><td className="td text-right">{shares(b.collateralShares)}</td><td className="td text-right">{num(b.borrowAssets)} {m.loanSymbol}</td><td className="td text-right">{(b.ltvBefore * 100).toFixed(1)}%</td><td className={`td text-right ${b.liquidatableAfter ? 'text-red font-bold' : ''}`}>{(b.ltvAfter * 100).toFixed(1)}%</td><td className="td">{b.liquidatableAfter && !b.liquidatableBefore ? <Stamp tone="red" size="sm" seed={b.user}>Liquidated</Stamp> : b.liquidatableAfter ? <span className="hand text-[15px]">already under water</span> : <Box on>safe</Box>}</td></tr>))}</tbody></table>
                  )}
                </td></tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
      <div className="mt-5 grid grid-cols-2 gap-8">
        <div><div className="label mb-2">What was overridden</div><ul className="font-typed text-[11.5px] text-ink-2 flex flex-col gap-1">{r.notes.map((n, i) => <li key={i}>{n}</li>)}</ul></div>
        {r.evidence[0] && <div><div className="label mb-2">What the oracle read under the scenario</div><ul className="font-typed text-[11.5px] text-ink-2 flex flex-col gap-1">{r.evidence[0].reads.map((e) => <li key={e.address}>{short(e.address, 6)} <span className="text-pencil">{e.label}</span></li>)}</ul></div>}
      </div>
    </Section>
  )
}
import { Fragment } from 'react'
const Mini = ({ k, v, red }: { k: string; v: string; red?: boolean }) => <div className="px-3 py-2 first:pl-0"><div className="label">{k}</div><div className={`fig text-[22px] mt-1.5 ${red ? 'text-red' : ''}`}>{v}</div></div>
