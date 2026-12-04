import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useFetch } from '../lib/useFetch'
import { useLive } from '../lib/live'
import type { Action, Token } from '../lib/api'
import { Card, Stat, Pill, Empty, Spinner } from '../components/ui'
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
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-4 gap-4 rise">
        <Stat glow label="Next action" mono={false} value={next ? <span className="flex items-center gap-2.5"><TokenMark address={next.token} symbol={next.symbol} size={30} />{next.symbol} <span className="num">{countdown(next.effectiveAt, live.now)}</span></span> : 'None scheduled'} sub={next ? `${label(next.type)} · ratio ${Number(next.ratio).toFixed(6)} · ${dtFull(next.effectiveAt)}` : 'Robinhood schedules the multiplier change onchain ahead of time; it appears here the moment it does.'} />
        <Stat label="Actions on record" value={num(past.length, 0)} sub={Object.entries(byType).map(([t, n]) => `${n} ${label(t).toLowerCase()}`).join(' · ')} />
        <Stat label="Latest batch" mono={false} value={latestDay.length ? <span className="flex items-center -space-x-2">{latestDay.slice(0, 6).map((a) => <TokenMark key={a.token} address={a.token} symbol={a.symbol} size={30} className="ring-2 ring-card" />)}{latestDay.length > 6 && <span className="ml-3 text-[14px] text-ink-3 font-sans">+{latestDay.length - 6}</span>}</span> : '—'} sub={past[0] ? `${latestDay.length} dividends landed ${dt(past[0].effectiveAt)}` : ''} />
        <Stat label="Source" mono={false} value={<Pill tone={data?.source === 'api' ? 'up' : 'warn'}>{data?.source === 'api' ? 'Stock Token API' : 'contract storage'}</Pill>} sub={data?.source === 'api' ? `Full history · ${pending.length} tokens with a pending multiplier` : 'Only the latest action per token is readable without the API'} />
      </div>

      {next && <Countdown a={next} now={live.now} />}

      <Card title="Corporate actions" pad={false} className="rise-2" right={
        <div className="flex items-center gap-2">
          <select className="input py-1.5 w-44" value={sym} onChange={(e) => setSym(e.target.value)}><option value="">All tokens</option>{symbols.map((s) => <option key={s}>{s}</option>)}</select>
          {loading && <Spinner />}
        </div>}>
        {shown.length === 0 ? <Empty>{loading ? 'Loading…' : 'No actions.'}</Empty> : (
          <table className="w-full">
            <thead><tr><th className="th">Token</th><th className="th">Type</th><th className="th">Source</th><th className="th">Effective</th><th className="th">Block</th><th className="th">Old multiplier</th><th className="th">New multiplier</th><th className="th">Ratio</th><th className="th">Share impact</th></tr></thead>
            <tbody>
              {shown.map((a, i) => (
                <tr key={`${a.token}-${a.effectiveAt}-${i}`} className="row-hover">
                  <td className="td"><TokenCell address={a.token} symbol={a.symbol} name={byAddr.get(a.token.toLowerCase())?.name} /></td>
                  <td className="td">{label(a.type)}</td>
                  <td className="td"><Pill tone={a.typeSource === 'ROBINHOOD' ? 'accent' : 'neutral'}>{a.typeSource === 'ROBINHOOD' ? 'Robinhood' : 'inferred'}</Pill></td>
                  <td className="td text-ink-2">{dt(a.effectiveAt)}</td>
                  <td className="td num text-ink-3">{a.txHash ? <a className="hover:text-accent" href={`https://robinhoodchain.blockscout.com/tx/${a.txHash}`} target="_blank" rel="noreferrer">{blockNum(a.blockNumber ?? undefined)}</a> : blockNum(a.blockNumber ?? undefined)}</td>
                  <td className="td num text-ink-3">{Number(a.oldMultiplier).toFixed(6)}</td>
                  <td className="td num">{Number(a.newMultiplier).toFixed(6)}</td>
                  <td className="td num">×{Number(a.ratio).toFixed(6)}</td>
                  <td className="td num text-accent">+{((Number(a.ratio) - 1) * 100).toFixed(3)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  )
}

function Countdown({ a, now }: { a: Action; now: number }) {
  const secs = Math.max(0, a.effectiveAt - now)
  return (
    <section className="card card-glow p-6 flex items-center gap-8 rise-2">
      <TokenMark address={a.token} symbol={a.symbol} size={56} />
      <div><div className="label">Scheduled</div><div className="display text-[44px] font-bold num leading-none mt-1">{countdown(a.effectiveAt, now)}</div></div>
      <div className="h-12 w-px bg-line-2" />
      <div className="flex-1 grid grid-cols-4 gap-6 text-[13px]">
        <div><div className="label">Token</div><div className="font-semibold text-[18px]">{a.symbol}</div></div>
        <div><div className="label">Action</div><div>{label(a.type)}</div></div>
        <div><div className="label">Multiplier</div><div className="num">{Number(a.oldMultiplier).toFixed(6)} → {Number(a.newMultiplier).toFixed(6)}</div></div>
        <div><div className="label">Lands</div><div>{dtFull(a.effectiveAt)}</div></div>
      </div>
      <div className="text-[12px] text-ink-3 max-w-[220px]">{secs < 3600 ? 'Feeds for this token should read PAUSED around the flip. Watch the Desk feed board.' : 'Every holder’s share count changes in one block. Raw balances do not move.'}</div>
    </section>
  )
}
