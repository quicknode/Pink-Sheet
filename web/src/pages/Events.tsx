import { Fragment, memo, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useFetch } from '../lib/useFetch'
import { useScrub } from '../lib/live'
import type { Action, Token } from '../lib/api'
import { Lead, F, Sec, KeyFigures, PullFigures, LiveOnly, Empty, Loading, Box, Cols, W, Th, useSort, type KeyCell } from '../components/ui'
import TokenMark, { TokenCell, TickerLink, useRowNav } from '../components/TokenMark'
import { num, dtFull, dt, blockNum, label, impact, actionVerb, DASH } from '../lib/format'
import { Countdown } from '../components/SessionClock'

export default function Events() {
  const rowNav = useRowNav()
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
  const latest = past[0] ? past.filter((a) => Math.abs(a.effectiveAt - past[0].effectiveAt) < 3600) : []
  const api = data?.source === 'api'
  const keys = useMemo(() => ({ effective: (a: Action) => a.effectiveAt, impact: (a: Action) => Number(a.ratio) }), [])
  const { sorted, key, dir, onSort } = useSort(shown, keys); const sort = { key, dir, onSort }

  const headline = !data ? 'Loading the latest edition' : next ? <>{next.symbol} {actionVerb(next.type, next.ratio)} in <Countdown until={next.effectiveAt} /></> : <>No corporate action is scheduled; {num(past.length, 0)} are on record</>
  const deck = data && <>
    {past[0] && <>The last batch landed <F>{dt(past[0].effectiveAt)}</F>: {latest.length} {latest.length === 1 ? 'dividend' : 'dividends'} across {latest.slice(0, 5).map((a) => a.symbol).join(', ')}{latest.length > 5 ? ` and ${latest.length - 5} more` : ''}. </>}
    Robinhood schedules the multiplier change onchain ahead of time; it appears here the moment it does.
  </>
  const cells: KeyCell[] = [
    { hero: true, label: 'Next action', value: next ? <><TickerLink plain symbol={next.symbol} /> · <Countdown until={next.effectiveAt} /></> : <span className="text-ink-2">None scheduled</span>, note: next ? `${label(next.type)} · ratio ${Number(next.ratio).toFixed(6)} · ${dtFull(next.effectiveAt)}` : 'Appears here as soon as Robinhood schedules one onchain' },
    { label: 'Actions on record', value: data ? num(past.length, 0) : 'Loading…', note: Object.entries(byType).map(([t, n]) => `${n} ${label(t).toLowerCase()}`).join(' · ') },
    { label: 'Latest batch', value: latest.length ? <span className="inline-flex items-center gap-1 align-middle">{latest.slice(0, 3).map((a) => <TokenMark key={a.token} symbol={a.symbol} eager />)}<span className="ml-1">{latest.slice(0, 3).map((a, i) => <Fragment key={a.token}>{i > 0 && ', '}<TickerLink plain symbol={a.symbol} /></Fragment>)}{latest.length > 3 ? ` +${latest.length - 3}` : ''}</span></span> : DASH, note: past[0] ? `${latest.length} ${latest.length === 1 ? 'dividend' : 'dividends'} landed ${dt(past[0].effectiveAt)}` : '' },
    { label: 'Pending multipliers', value: tokens ? num(pending.length, 0) : 'Loading…', unit: 'tokens' },
    { label: 'Source', value: data ? (api ? 'Stock Token API' : 'Storage') : 'Loading…', note: api ? 'Every action, with the block and tx it landed in' : 'Only the latest action per token is readable without the API' },
  ]
  return (
    <div className="flex flex-col gap-12">
      {next ? (
        <div className="grid grid-cols-12 gap-7">
          <div className="col col-span-8">
            <Lead kicker="Corporate actions" headline={headline} deck={deck} />
            <Box title={`Notice of ${label(next.type).toLowerCase()}`}>
              <div className="flex items-center gap-3 mb-3"><TokenMark symbol={next.symbol} size={20} eager /><TickerLink plain symbol={next.symbol} className="t-figure" /><span className="t-figure text-ink-2 ml-auto"><Countdown until={next.effectiveAt} /></span></div>
              <div className="grid grid-cols-4 gap-7">
                <Field k="Token" v={next.symbol} /><Field k="Action" v={label(next.type)} /><Field k="Multiplier" v={`${Number(next.oldMultiplier).toFixed(6)} → ${Number(next.newMultiplier).toFixed(6)}`} /><Field k="Lands" v={dtFull(next.effectiveAt)} />
              </div>
              <p className="t-caption text-ink-2 mt-3">Feeds for this token should read paused around the flip. Every holder’s share count changes in one block; raw balances do not move.</p>
            </Box>
          </div>
          <div className="col col-span-4"><Sec title="Key figures" sub><KeyFigures cells={cells} /></Sec></div>
        </div>
      ) : (
        <div>
          <Lead kicker="Corporate actions" headline={headline} deck={deck} />
          <PullFigures items={cells.map((c) => ({ label: c.label, value: c.value, note: c.note, hero: false }))} />
        </div>
      )}

      <Sec title="Notices" right={<select className="input w-40" value={sym} onChange={(e) => setSym(e.target.value)}><option value="">All tokens</option>{symbols.map((s) => <option key={s}>{s}</option>)}</select>}>
        {block != null && <LiveOnly />}
        {shown.length === 0 ? (loading ? <Loading h={200} /> : <Empty>No actions.</Empty>) : (
          <table>
            <Cols widths={[undefined, W.type, W.count, W.when, W.block, W.mult, W.mult, W.mult, W.pct]} />
            <thead><tr><Th>Token</Th><Th>Type</Th><Th>Source</Th><Th k="effective" sort={sort}>Effective</Th><Th num>Block</Th><Th num>Old mult.</Th><Th num>New mult.</Th><Th num>Ratio</Th><Th k="impact" sort={sort} num>Share impact</Th></tr></thead>
            <tbody {...rowNav}>{sorted.map((a, i) => <Row key={`${a.token}-${a.effectiveAt}-${i}`} a={a} name={byAddr.get(a.token.toLowerCase())?.name} eager={i < 12} />)}</tbody>
          </table>
        )}
      </Sec>
    </div>
  )
}

const Field = ({ k, v }: { k: string; v: string }) => <div className="min-w-0"><div className="t-label text-ink-2">{k}</div><div className="t-body text-ink mt-1 whitespace-nowrap overflow-hidden text-ellipsis">{v}</div></div>

const Row = memo(function Row({ a, name, eager }: { a: Action; name?: string; eager: boolean }) {
  return (
    <tr className="row-hover cursor-pointer" data-symbol={a.symbol}>
      <td className="td"><TokenCell symbol={a.symbol} name={name} eager={eager} /></td>
      <td className="td">{label(a.type)}</td>
      <td className="td">{a.typeSource === 'ROBINHOOD' ? 'Robinhood' : <span className="text-ink-2">Inferred</span>}</td>
      <td className="td">{dt(a.effectiveAt)}</td>
      <td className="td num text-ink-2">{a.txHash ? <a href={`https://robinhoodchain.blockscout.com/tx/${a.txHash}`} target="_blank" rel="noreferrer">{blockNum(a.blockNumber ?? undefined)}</a> : blockNum(a.blockNumber ?? undefined)}</td>
      <td className="td num text-ink-2">{Number(a.oldMultiplier).toFixed(6)}</td>
      <td className="td num">{Number(a.newMultiplier).toFixed(6)}</td>
      <td className="td num">×{Number(a.ratio).toFixed(6)}</td>
      <td className={`td num ${Number(a.ratio) < 1 ? 'text-red' : ''}`}>{impact(a.ratio)}</td>
    </tr>
  )
})
