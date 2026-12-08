import { memo, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useFetch } from '../lib/useFetch'
import { useScrub } from '../lib/live'
import type { Action, Token } from '../lib/api'
import { DocHead, Section, Strip, Figure, Empty, Loading, Cols, W } from '../components/ui'
import TokenMark, { TokenCell } from '../components/TokenMark'
import { num, dtFull, dt, blockNum, label, impact } from '../lib/format'
import { Countdown } from '../components/SessionClock'

export default function Events() {
  const [params] = useSearchParams(); const { block } = useScrub()
  const { data, loading } = useFetch<{ actions: Action[]; source: string }>('/actions?limit=500', 60000)
  const { data: tokens } = useFetch<Token[]>('/tokens', 0)
  const byAddr = useMemo(() => new Map((tokens ?? []).map((t) => [t.address.toLowerCase(), t])), [tokens])
  const [sym, setSym] = useState(params.get('s') ?? '')
  const actions = data?.actions ?? []
  const scheduled = useMemo(() => actions.filter((a) => a.scheduled).sort((a, b) => a.effectiveAt - b.effectiveAt), [actions])
  const past = useMemo(() => actions.filter((a) => !a.scheduled), [actions])
  const shown = useMemo(() => (sym ? past.filter((a) => a.symbol === sym) : past), [past, sym])
  const symbols = useMemo(() => [...new Set(actions.map((a) => a.symbol))].sort(), [actions])
  const byType = useMemo(() => past.reduce<Record<string, number>>((m, a) => { m[a.type] = (m[a.type] ?? 0) + 1; return m }, {}), [past])
  const pending = (tokens ?? []).filter((t) => t.pendingMultiplier)
  const next = scheduled[0]
  const latestDay = past[0] ? past.filter((a) => Math.abs(a.effectiveAt - past[0].effectiveAt) < 3600) : []
  const api = data?.source === 'api'
  return (
    <div className="flex flex-col gap-12">
      <DocHead title="Notice of corporate action" form="Notice of corporate action · Form 3" scrub={{ block, mode: 'live' }} fields={[
        ['On record', data ? `${num(past.length, 0)} actions` : 'Loading…'],
        ['Scheduled', data ? num(scheduled.length, 0) : 'Loading…'],
        ['Pending multipliers', tokens ? `${pending.length} tokens` : 'Loading…'],
        ['Source', data ? (api ? 'Stock Token API' : 'Contract storage') : 'Loading…'],
      ]} />

      <Strip>
        <Figure hero label="Next action" value={next ? <span className="inline-flex items-center gap-2"><TokenMark symbol={next.symbol} eager />{next.symbol} <Countdown until={next.effectiveAt} /></span> : <span className="text-ink-2">None scheduled</span>} sub={next ? `${label(next.type)} · ratio ${Number(next.ratio).toFixed(6)} · ${dtFull(next.effectiveAt)}` : 'Appears here as soon as Robinhood schedules one onchain.'} />
        <Figure label="Actions on record" value={data ? num(past.length, 0) : '—'} sub={Object.entries(byType).map(([t, n]) => `${n} ${label(t).toLowerCase()}`).join(' · ')} />
        <Figure label="Latest batch" value={latestDay.length ? <span className="inline-flex items-center gap-2"><TokenMark symbol={latestDay[0].symbol} eager /><span>{latestDay.slice(0, 4).map((a) => a.symbol).join(', ')}{latestDay.length > 4 ? ` +${latestDay.length - 4}` : ''}</span></span> : '—'} sub={past[0] ? `${latestDay.length} ${latestDay.length === 1 ? 'dividend' : 'dividends'} landed ${dt(past[0].effectiveAt)}` : ''} />
        <Figure label="Source" value={api ? 'Stock Token API' : 'Storage'} sub={api ? 'Every action, with the block and tx it landed in' : 'Only the latest action per token is readable without the API'} />
      </Strip>

      {next && (
        <div>
          <div className="border-y border-rule py-6 flex items-center gap-8">
            <span className="inline-flex items-center gap-3"><TokenMark symbol={next.symbol} size={24} eager /><span className="t-figure">{next.symbol}</span></span>
            <span className="t-display"><Countdown until={next.effectiveAt} /></span>
            <div className="ml-auto grid grid-cols-4 gap-8">
              <Field k="Token" v={next.symbol} /><Field k="Action" v={label(next.type)} /><Field k="Multiplier" v={`${Number(next.oldMultiplier).toFixed(6)} → ${Number(next.newMultiplier).toFixed(6)}`} /><Field k="Lands" v={dtFull(next.effectiveAt)} />
            </div>
          </div>
          <div className="t-small text-ink-2 mt-4">Feeds for this token should read paused around the flip. Every holder’s share count changes in one block; raw balances do not move.</div>
        </div>
      )}

      <Section no="1" title="Actions on record" right={<select className="input w-40" value={sym} onChange={(e) => setSym(e.target.value)}><option value="">All tokens</option>{symbols.map((s) => <option key={s}>{s}</option>)}</select>}>
        {shown.length === 0 ? (loading ? <Loading h={200} /> : <Empty>No actions.</Empty>) : (
          <table className="w-full">
            <Cols widths={[undefined, W.type, 96, W.when, W.block, W.mult, W.mult, W.mult, W.pct]} />
            <thead><tr><th className="th">Token</th><th className="th">Type</th><th className="th">Source</th><th className="th">Effective</th><th className="th num">Block</th><th className="th num">Old multiplier</th><th className="th num">New multiplier</th><th className="th num">Ratio</th><th className="th num">Share impact</th></tr></thead>
            <tbody>{shown.map((a, i) => <Row key={`${a.token}-${a.effectiveAt}-${i}`} a={a} name={byAddr.get(a.token.toLowerCase())?.name} eager={i < 12} />)}</tbody>
          </table>
        )}
      </Section>
    </div>
  )
}

const Field = ({ k, v }: { k: string; v: string }) => <div className="min-w-0"><div className="t-label">{k}</div><div className="t-body mt-1 whitespace-nowrap">{v}</div></div>

const Row = memo(function Row({ a, name, eager }: { a: Action; name?: string; eager: boolean }) {
  return (
    <tr className="row-hover">
      <td className="td"><TokenCell symbol={a.symbol} name={name} eager={eager} /></td>
      <td className="td">{label(a.type)}</td>
      <td className="td">{a.typeSource === 'ROBINHOOD' ? 'Robinhood' : <span className="text-ink-2">Inferred</span>}</td>
      <td className="td">{dt(a.effectiveAt)}</td>
      <td className="td num text-ink-2">{a.txHash ? <a href={`https://robinhoodchain.blockscout.com/tx/${a.txHash}`} target="_blank" rel="noreferrer">{blockNum(a.blockNumber ?? undefined)}</a> : blockNum(a.blockNumber ?? undefined)}</td>
      <td className="td num text-ink-2">{Number(a.oldMultiplier).toFixed(6)}</td>
      <td className="td num">{Number(a.newMultiplier).toFixed(6)}</td>
      <td className="td num">×{Number(a.ratio).toFixed(6)}</td>
      <td className={`td num font-semibold ${Number(a.ratio) < 1 ? 'text-red' : ''}`}>{impact(a.ratio)}</td>
    </tr>
  )
})
