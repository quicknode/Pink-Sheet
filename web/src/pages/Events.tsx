import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useFetch } from '../lib/useFetch'
import { useLive } from '../lib/live'
import type { Action, Token } from '../lib/api'
import { DocHead, Section, Strip, Figure, Stamp, Empty, Spinner } from '../components/ui'
import TokenMark, { TokenCell } from '../components/TokenMark'
import { num, countdown, dtFull, dt, blockNum } from '../lib/format'
import { label } from './Desk'

export default function Events() {
  const live = useLive()
  const [params] = useSearchParams()
  const { data, loading } = useFetch<{ actions: Action[]; source: string }>('/actions?limit=500', 60000)
  const { data: tokens } = useFetch<Token[]>('/tokens', 0)
  const byAddr = useMemo(() => new Map((tokens ?? []).map((t) => [t.address.toLowerCase(), t])), [tokens])
  const [sym, setSym] = useState(params.get('s') ?? '')
  const actions = data?.actions ?? []
  const scheduled = actions.filter((a) => a.scheduled).sort((a, b) => a.effectiveAt - b.effectiveAt)
  const past = actions.filter((a) => !a.scheduled)
  const shown = (sym ? past.filter((a) => a.symbol === sym) : past)
  const symbols = useMemo(() => [...new Set(actions.map((a) => a.symbol))].sort(), [actions])
  const byType = useMemo(() => past.reduce<Record<string, number>>((m, a) => { m[a.type] = (m[a.type] ?? 0) + 1; return m }, {}), [past])
  const pending = (tokens ?? []).filter((t) => t.pendingMultiplier)
  const next = scheduled[0]
  const latestDay = past[0] ? past.filter((a) => Math.abs(a.effectiveAt - past[0].effectiveAt) < 3600) : []
  return (
    <div className="flex flex-col gap-7">
      <DocHead title="Notice of corporate action" form="Form N-3" fields={[
        ['On record', `${num(past.length, 0)} actions`],
        ['Scheduled', `${num(scheduled.length, 0)}`],
        ['Pending multipliers', `${pending.length} tokens`],
        ['Source', data?.source === 'api' ? 'Stock Token API, full history' : 'contract storage, latest action per token'],
      ]} />

      <Strip cols={4}>
        <Figure big label="Next action" value={next ? <span className="flex items-center gap-2.5"><TokenMark address={next.token} symbol={next.symbol} size={30} />{next.symbol}<span className="text-[16px] font-normal text-ink-2">in {countdown(next.effectiveAt, live.now)}</span></span> : <span className="text-pencil text-[22px]">none scheduled</span>} sub={next ? `${label(next.type)} · ratio ${Number(next.ratio).toFixed(6)} · ${dtFull(next.effectiveAt)}` : 'Robinhood schedules the multiplier change onchain ahead of time. It appears here the moment it does.'} />
        <Figure label="Actions on record" value={num(past.length, 0)} sub={Object.entries(byType).map(([t, n]) => `${n} ${label(t).toLowerCase()}`).join(' · ')} />
        <Figure label="Latest batch" value={latestDay.length ? <span className="flex items-center gap-1">{latestDay.slice(0, 7).map((a) => <TokenMark key={a.token} address={a.token} symbol={a.symbol} size={26} />)}{latestDay.length > 7 && <span className="ml-2 text-[14px] font-normal text-ink-2">+{latestDay.length - 7}</span>}</span> : '—'} sub={past[0] ? `${latestDay.length} dividends landed ${dt(past[0].effectiveAt)}` : ''} />
        <Figure label="Source" value={<Stamp tone={data?.source === 'api' ? 'blue' : 'pencil'} seed="src">{data?.source === 'api' ? 'Stock Token API' : 'Storage'}</Stamp>} sub={data?.source === 'api' ? 'every action, with the block and tx it landed in' : 'only the latest action per token is readable without the API'} />
      </Strip>

      {next && <Countdown a={next} now={live.now} />}

      <Section className="rise-2" no="1." title="Actions on record" right={
        <div className="flex items-center gap-3">
          <select className="input py-1 w-40" value={sym} onChange={(e) => setSym(e.target.value)}><option value="">All tokens</option>{symbols.map((s) => <option key={s}>{s}</option>)}</select>
          {loading && <Spinner />}
        </div>}>
        {shown.length === 0 ? <Empty>{loading ? 'Loading…' : 'No actions.'}</Empty> : (
          <table className="w-full greenbar">
            <thead><tr><th className="th">Token</th><th className="th">Type</th><th className="th">Source</th><th className="th">Effective</th><th className="th text-right">Block</th><th className="th text-right">Old multiplier</th><th className="th text-right">New multiplier</th><th className="th text-right">Ratio</th><th className="th text-right">Share impact</th></tr></thead>
            <tbody>
              {shown.map((a, i) => (
                <tr key={`${a.token}-${a.effectiveAt}-${i}`} className="row-hover">
                  <td className="td"><TokenCell address={a.token} symbol={a.symbol} name={byAddr.get(a.token.toLowerCase())?.name} /></td>
                  <td className="td">{label(a.type)}</td>
                  <td className="td">{a.typeSource === 'ROBINHOOD' ? <Stamp tone="blue" size="sm" seed={`${a.token}${a.effectiveAt}`}>Robinhood</Stamp> : <span className="hand text-[16px]">inferred</span>}</td>
                  <td className="td">{dt(a.effectiveAt)}</td>
                  <td className="td text-right text-ink-2">{a.txHash ? <a className="underline decoration-dotted hover:text-red" href={`https://robinhoodchain.blockscout.com/tx/${a.txHash}`} target="_blank" rel="noreferrer">{blockNum(a.blockNumber ?? undefined)}</a> : blockNum(a.blockNumber ?? undefined)}</td>
                  <td className="td text-right text-ink-2">{Number(a.oldMultiplier).toFixed(6)}</td>
                  <td className="td text-right">{Number(a.newMultiplier).toFixed(6)}</td>
                  <td className="td text-right">×{Number(a.ratio).toFixed(6)}</td>
                  <td className="td text-right font-bold">+{((Number(a.ratio) - 1) * 100).toFixed(3)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>
    </div>
  )
}

function Countdown({ a, now }: { a: Action; now: number }) {
  const secs = Math.max(0, a.effectiveAt - now)
  return (
    <section className="slip px-6 py-5 flex items-center gap-8 rise rotate-[0.3deg]">
      <TokenMark address={a.token} symbol={a.symbol} size={54} />
      <div><div className="label">Scheduled</div><div className="fig text-[44px] mt-1.5">{countdown(a.effectiveAt, now)}</div></div>
      <div className="h-12 w-px bg-ink/30" />
      <div className="flex-1 grid grid-cols-4 gap-6 font-typed text-[12.5px]">
        <div><div className="label mb-1">Token</div><div className="font-bold text-[16px]">{a.symbol}</div></div>
        <div><div className="label mb-1">Action</div><div>{label(a.type)}</div></div>
        <div><div className="label mb-1">Multiplier</div><div>{Number(a.oldMultiplier).toFixed(6)} → {Number(a.newMultiplier).toFixed(6)}</div></div>
        <div><div className="label mb-1">Lands</div><div>{dtFull(a.effectiveAt)}</div></div>
      </div>
      <div className="hand max-w-[230px] text-[17px] leading-tight">{secs < 3600 ? 'feeds for this token should read PAUSED around the flip, watch the blotter' : 'every holder’s share count changes in one block, raw balances do not move'}</div>
    </section>
  )
}
