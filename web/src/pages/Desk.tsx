import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useFetch } from '../lib/useFetch'
import { useLive, useScrub, blockParam } from '../lib/live'
import type { Desk as DeskT } from '../lib/api'
import { Card, Stat, Pill, feedTone, stageTone, Sparkline, Empty, Spinner } from '../components/ui'
import { usd, num, shares, short, ago, countdown, dt, blockNum } from '../lib/format'
import SessionClock from '../components/SessionClock'

export default function Desk() {
  const live = useLive(); const { block } = useScrub()
  const { data, loading, error } = useFetch<DeskT>(`/desk${blockParam(block)}`, block == null ? 15000 : 0, [live.flight?.count])
  const flight = block == null && live.flight ? live.flight : data?.inFlight
  const feeds = data?.oracle.feeds ?? []
  const counts = useMemo(() => feeds.reduce<Record<string, number>>((m, f) => { m[f.status] = (m[f.status] ?? 0) + 1; return m }, {}), [feeds])
  const next = useMemo(() => (data?.actions ?? []).filter((a) => a.scheduled).sort((a, b) => a.effectiveAt - b.effectiveAt)[0], [data])
  const recentActions = useMemo(() => (data?.actions ?? []).filter((a) => !a.scheduled).slice(0, 6), [data])
  const vol = data?.volume ?? []
  const volTotal = vol.reduce((s, v) => s + v.usd, 0)
  const lag = live.head && live.finality ? live.head.number - live.finality.finalized : flight?.lagBlocks ?? 0
  if (error) return <Empty>{error}</Empty>
  return (
    <div className="flex flex-col gap-5 rise">
      <div className="grid grid-cols-4 gap-4">
        <Stat dark big label="Value in flight" value={usd(flight?.valueUsd, { compact: true })} sub={flight ? `${num(flight.count, 0)} transfers past the sequencer, not yet final on Ethereum` : <Spinner />} />
        <Stat label="Finality lag" value={<span>{blockNum(lag)}<span className="text-[14px] text-ink-3 font-medium ml-1.5">blocks</span></span>} sub={live.finality ? `about ${ago(lag / 10)} of chain behind the finalized tag` : '…'} />
        <Stat label="Session" value={<SessionClock session={data?.oracle.session} compact />} mono={false} sub={data?.oracle.session ? `${data.oracle.session.mintWindowOpen ? 'Mint window open' : 'Mint window closed'} · changes in ${countdown(data.oracle.session.nextMintWindowChangeAt, live.now)}` : '…'} />
        <Stat label="Next corporate action" value={next ? <span>{next.symbol}<span className="text-[14px] text-ink-3 font-medium ml-1.5">{countdown(next.effectiveAt, live.now)}</span></span> : <span className="text-ink-3 text-[20px]">none scheduled</span>} sub={next ? `${label(next.type)} · ratio ${Number(next.ratio).toFixed(4)} · ${dt(next.effectiveAt)}` : `${data?.actions.length ?? 0} past actions on record`} />
      </div>

      <div className="grid grid-cols-3 gap-4">
        <Card className="col-span-2" title="In flight now" right={<Link to="/flight" className="text-[12px] text-accent font-medium">Open departures board</Link>}>
          {!flight ? <Spinner /> : flight.rows.length === 0 ? <Empty>No transfers past the finalized tag yet.</Empty> : (
            <table className="w-full">
              <thead><tr><th className="th">Token</th><th className="th">Shares</th><th className="th">USD</th><th className="th">To</th><th className="th">Block</th><th className="th">Age</th><th className="th">Stage</th></tr></thead>
              <tbody>
                {flight.rows.slice(0, 10).map((r, i) => (
                  <tr key={`${r.txHash}-${r.logIndex}-${i}`} className="hover:bg-panel-2">
                    <td className="td font-semibold">{r.symbol}</td>
                    <td className="td num">{shares(r.shares)}</td>
                    <td className="td num">{usd(r.usd)}</td>
                    <td className="td num text-ink-2"><Link to={`/wallet?a=${r.to}`} className="hover:text-accent">{short(r.to)}</Link></td>
                    <td className="td num text-ink-2">{blockNum(r.block)}</td>
                    <td className="td num text-ink-2">{ago(live.now - r.ts)}</td>
                    <td className="td"><Pill tone={stageTone(r.stage)}>{r.stage}</Pill></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
        <Card title="Last hour by token" right={<span className="text-[12px] text-ink-3 num">{usd(volTotal, { compact: true })}</span>}>
          {vol.length === 0 ? <Empty>Collecting…</Empty> : (
            <div className="flex flex-col gap-2.5">
              {vol.slice(0, 8).map((v) => (
                <div key={v.symbol} className="flex items-center gap-3">
                  <div className="w-12 text-[13px] font-semibold">{v.symbol}</div>
                  <div className="flex-1 h-2 rounded-full bg-panel-2 overflow-hidden"><div className="h-full rounded-full bg-ink" style={{ width: `${Math.max(2, (v.usd / (vol[0].usd || 1)) * 100)}%` }} /></div>
                  <div className="w-20 text-right num text-[12px] text-ink-2">{usd(v.usd, { compact: true })}</div>
                  <div className="w-12 text-right num text-[11px] text-ink-3">{num(v.count, 0)}</div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <Card className="col-span-2" title="Feed board" right={<div className="flex gap-1.5">{Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([s, n]) => <Pill key={s} tone={feedTone(s)}>{n} {s.replace('_', ' ').toLowerCase()}</Pill>)}</div>}>
          {loading && !data ? <Spinner /> : (
            <div className="grid grid-cols-6 gap-2">
              {feeds.filter((f) => f.status !== 'NOT_CONFIGURED' && f.token).sort((a, b) => (a.status === 'OK' ? 1 : 0) - (b.status === 'OK' ? 1 : 0) || a.symbol.localeCompare(b.symbol)).map((f) => (
                <div key={f.feed ?? f.symbol} className="rounded-xl border border-line-2 bg-panel-2 px-3 py-2 flex flex-col gap-1">
                  <div className="flex items-center justify-between"><span className="text-[12px] font-semibold">{f.symbol}</span><span className={`w-1.5 h-1.5 rounded-full ${f.status === 'OK' ? 'bg-up' : f.status === 'MARKET_CLOSED' ? 'bg-ink-4' : 'bg-warn'}`} /></div>
                  <div className="num text-[13px]">{f.answer != null ? usd(f.answer) : '—'}</div>
                  <div className="text-[10px] text-ink-3">{f.ageSeconds != null ? `${ago(f.ageSeconds)} ago` : f.status.toLowerCase()}</div>
                </div>
              ))}
            </div>
          )}
          <div className="text-[11px] text-ink-3 mt-3">{feeds.filter((f) => f.token && f.status === 'NOT_CONFIGURED').length} tokens have no Chainlink feed · {feeds.filter((f) => !f.token).length} non-stock feeds registered (USDG, ETH, BTC)…{data?.oracle.source === 'rpc' ? ' · read straight from the feed contracts (Stock Token API off)' : ''}</div>
        </Card>
        <Card title="Recent corporate actions" right={<Link to="/events" className="text-[12px] text-accent font-medium">All events</Link>}>
          {recentActions.length === 0 ? <Empty>No actions on record.</Empty> : (
            <div className="flex flex-col divide-y divide-line-2">
              {recentActions.map((a, i) => (
                <Link to={`/events?s=${a.symbol}`} key={`${a.token}-${a.effectiveAt}-${i}`} className="flex items-center gap-3 py-2.5 hover:bg-panel-2 -mx-2 px-2 rounded-lg">
                  <div className="w-14 text-[13px] font-semibold">{a.symbol}</div>
                  <div className="flex-1"><div className="text-[12px]">{label(a.type)}</div><div className="text-[11px] text-ink-3">{dt(a.effectiveAt)}</div></div>
                  <div className="num text-[12px] text-ink-2">×{Number(a.ratio).toFixed(4)}</div>
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <Card title="Chain clock">
          <div className="flex flex-col gap-2 text-[12px]">
            <Row k="Head" v={<span className="num">{blockNum(live.head?.number ?? data?.head?.number)}</span>} />
            <Row k="Safe" v={<span className="num">{blockNum(live.finality?.safe ?? data?.finality?.safe)}</span>} />
            <Row k="Finalized" v={<span className="num">{blockNum(live.finality?.finalized ?? data?.finality?.finalized)}</span>} />
            <Row k="L1 block" v={<span className="num">{blockNum(live.head?.l1BlockNumber ?? data?.head?.l1BlockNumber)}</span>} />
            <Row k="Sequencer" v={<Pill tone={(data?.oracle.sequencer.latestBlockAgeSeconds ?? 0) > 60 ? 'down' : 'up'}>{data?.oracle.sequencer.operatorStatus?.status?.toLowerCase() ?? (data?.oracle.sequencer.latestBlockAgeSeconds != null ? `${data.oracle.sequencer.latestBlockAgeSeconds}s since last block` : '—')}</Pill>} />
          </div>
        </Card>
        <Card title="Transfers per minute" className="col-span-2">
          <PerMinute rows={flight?.rows ?? []} now={live.now} />
        </Card>
        <Card title="Coverage">
          <div className="flex flex-col gap-2 text-[12px]">
            <Row k="Stock tokens" v={<span className="num">{data?.tokens ?? '—'}</span>} />
            <Row k="With Chainlink feed" v={<span className="num">{feeds.filter((f) => f.feed).length}</span>} />
            <Row k="Data source" v={<Pill tone={data?.oracle.source === 'api' ? 'up' : 'warn'}>{data?.oracle.source === 'api' ? 'Stock Token API' : 'RPC fallback'}</Pill>} />
            <Row k="Read at" v={<span className="num">{blockNum(data?.oracle.blockNumber)}</span>} />
          </div>
        </Card>
      </div>
    </div>
  )
}

const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <div className="flex items-center justify-between gap-2"><span className="text-ink-3">{k}</span><span>{v}</span></div>
export const label = (t: string) => ({ CASH_DIVIDEND: 'Dividend reinvested', FORWARD_SPLIT: 'Forward split', REVERSE_SPLIT: 'Reverse split', UNKNOWN: 'Multiplier change' } as Record<string, string>)[t] ?? t.replace(/_/g, ' ').toLowerCase()

function PerMinute({ rows, now }: { rows: { ts: number; usd: number | null }[]; now: number }) {
  const buckets = new Array(30).fill(0)
  for (const r of rows) { const i = Math.floor((now - r.ts) / 60); if (i >= 0 && i < 30) buckets[29 - i] += 1 }
  return (
    <div className="flex items-end gap-1 h-16">
      {buckets.map((b, i) => <div key={i} className="flex-1 rounded-sm bg-accent/80" style={{ height: `${Math.max(3, (b / Math.max(1, ...buckets)) * 100)}%`, opacity: 0.35 + 0.65 * (i / 30) }} title={`${b} transfers`} />)}
    </div>
  )
}
