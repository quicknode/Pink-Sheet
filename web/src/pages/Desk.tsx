import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useFetch } from '../lib/useFetch'
import { useLive, useScrub, blockParam } from '../lib/live'
import type { Desk as DeskT, Token } from '../lib/api'
import { Card, Stat, Pill, stageTone, AreaChart, Empty, Spinner } from '../components/ui'
import TokenMark, { TokenCell } from '../components/TokenMark'
import { usd, num, shares, short, ago, countdown, dt, blockNum } from '../lib/format'
import SessionClock from '../components/SessionClock'

export default function Desk() {
  const live = useLive(); const { block } = useScrub()
  const { data, loading, error } = useFetch<DeskT>(`/desk${blockParam(block)}`, block == null ? 15000 : 0, [live.flight?.count])
  const { data: series } = useFetch<{ t: number; count: number; usd: number }[]>('/series?minutes=90', 30000)
  const { data: tokens } = useFetch<Token[]>('/tokens', 0)
  const byAddr = useMemo(() => new Map((tokens ?? []).map((t) => [t.address.toLowerCase(), t])), [tokens])
  const bySym = useMemo(() => new Map((tokens ?? []).map((t) => [t.symbol, t])), [tokens])
  const flight = block == null && live.flight ? live.flight : data?.inFlight
  const feeds = (data?.oracle.feeds ?? []).filter((f) => f.token)
  const next = useMemo(() => (data?.actions ?? []).filter((a) => a.scheduled).sort((a, b) => a.effectiveAt - b.effectiveAt)[0], [data])
  const recentActions = useMemo(() => (data?.actions ?? []).filter((a) => !a.scheduled).slice(0, 6), [data])
  const vol = data?.volume ?? []
  const volTotal = vol.reduce((s, v) => s + v.usd, 0)
  const lag = live.head && live.finality ? live.head.number - live.finality.finalized : flight?.lagBlocks ?? 0
  const lastHourUsd = (series ?? []).slice(-60).reduce((s, p) => s + p.usd, 0)
  if (error) return <Empty>{error}</Empty>
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-4 gap-4 rise">
        <Stat glow big label="Value in flight" value={usd(flight?.valueUsd, { compact: true })} sub={flight ? `${num(flight.count, 0)} transfers past the sequencer, not yet final on Ethereum` : <Spinner />} />
        <Stat label="Finality lag" value={<span>{blockNum(lag)}<span className="text-[14px] text-ink-3 font-medium ml-2 font-sans">blocks</span></span>} sub={live.finality ? `about ${ago(lag / 10)} of chain behind the finalized tag` : '…'} />
        <Stat label="Session" value={<SessionClock session={data?.oracle.session} compact />} mono={false} sub={data?.oracle.session ? `${data.oracle.session.mintWindowOpen ? 'Mint window open' : 'Mint window closed'} · changes in ${countdown(data.oracle.session.nextMintWindowChangeAt, live.now)}` : '…'} />
        <Stat label="Next corporate action" mono={false} value={next ? <span className="flex items-center gap-2.5"><TokenMark address={next.token} symbol={next.symbol} size={30} />{next.symbol}<span className="text-[14px] text-ink-3 font-medium">{countdown(next.effectiveAt, live.now)}</span></span> : <span className="text-ink-3 text-[22px]">None scheduled</span>} sub={next ? `${label(next.type)} · ratio ${Number(next.ratio).toFixed(4)} · ${dt(next.effectiveAt)}` : `${data?.actions.length ?? 0} past actions on record`} />
      </div>

      <div className="grid grid-cols-3 gap-4 rise-2">
        <Card className="col-span-2" title="Stock token transfers, last 90 minutes" right={<span className="text-[12px] text-ink-3">last hour <span className="num text-ink">{usd(lastHourUsd, { compact: true })}</span></span>}>
          <AreaChart points={(series ?? []).map((p) => ({ t: p.t, v: p.usd }))} h={190} format={(v) => usd(v, { compact: true })} />
          <div className="mt-2 grid grid-cols-4 gap-3 text-[12px]">
            {(() => { const s = series ?? []; const last = s.slice(-15); const prev = s.slice(-30, -15); const l = last.reduce((a, p) => a + p.count, 0); const p = prev.reduce((a, q) => a + q.count, 0); return (
              <>
                <div><div className="label">Transfers / 15 min</div><div className="num text-[16px] font-semibold mt-0.5">{num(l, 0)} <span className={`text-[11px] ${l >= p ? 'text-up' : 'text-down'}`}>{p ? `${l >= p ? '+' : ''}${(((l - p) / p) * 100).toFixed(0)}%` : ''}</span></div></div>
                <div><div className="label">Peak minute</div><div className="num text-[16px] font-semibold mt-0.5">{usd(Math.max(0, ...s.map((x) => x.usd)), { compact: true })}</div></div>
                <div><div className="label">Tokens traded</div><div className="num text-[16px] font-semibold mt-0.5">{num(vol.length, 0)}</div></div>
                <div><div className="label">Avg transfer</div><div className="num text-[16px] font-semibold mt-0.5">{usd(vol.reduce((a, v) => a + v.count, 0) ? volTotal / vol.reduce((a, v) => a + v.count, 0) : 0)}</div></div>
              </>) })()}
          </div>
        </Card>
        <Card title="Last hour by token" right={<span className="text-[12px] text-ink-3 num">{usd(volTotal, { compact: true })}</span>}>
          {vol.length === 0 ? <Empty>Collecting…</Empty> : (
            <div className="flex flex-col gap-3">
              {vol.slice(0, 8).map((v) => { const t = bySym.get(v.symbol); return (
                <div key={v.symbol} className="flex items-center gap-3">
                  <TokenMark address={t?.address ?? ''} symbol={v.symbol} size={26} />
                  <div className="w-12 text-[13px] font-semibold">{v.symbol}</div>
                  <div className="flex-1 h-1.5 rounded-full bg-bg-3 overflow-hidden"><div className="h-full rounded-full bg-accent" style={{ width: `${Math.max(2, (v.usd / (vol[0].usd || 1)) * 100)}%` }} /></div>
                  <div className="w-20 text-right num text-[12px] text-ink-2">{usd(v.usd, { compact: true })}</div>
                </div>) })}
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-3 gap-4 rise-3">
        <Card className="col-span-2" title="In flight now" right={<Link to="/flight" className="text-[12px] text-accent font-semibold">Departures board →</Link>} pad={false}>
          {!flight ? <div className="p-5"><Spinner /></div> : flight.rows.length === 0 ? <Empty>No transfers past the finalized tag yet.</Empty> : (
            <table className="w-full">
              <thead><tr><th className="th">Token</th><th className="th">Shares</th><th className="th">USD</th><th className="th">To</th><th className="th">Block</th><th className="th">Age</th><th className="th">Stage</th></tr></thead>
              <tbody>
                {flight.rows.filter((r) => r.shares > 0.0001).sort((a, b) => Number(b.usd != null) - Number(a.usd != null)).slice(0, 9).map((r, i) => (
                  <tr key={`${r.txHash}-${r.logIndex}-${i}`} className="row-hover">
                    <td className="td"><TokenCell address={r.token} symbol={r.symbol} name={byAddr.get(r.token.toLowerCase())?.name} /></td>
                    <td className="td num">{shares(r.shares)}</td>
                    <td className="td num font-semibold">{usd(r.usd)}</td>
                    <td className="td num text-ink-2"><Link to={`/wallet?a=${r.to}`} className="hover:text-accent">{short(r.to)}</Link></td>
                    <td className="td num text-ink-3">{blockNum(r.block)}</td>
                    <td className="td num text-ink-3">{ago(live.now - r.ts)}</td>
                    <td className="td"><Pill tone={stageTone(r.stage)}>{r.stage}</Pill></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
        <Card title="Recent corporate actions" right={<Link to="/events" className="text-[12px] text-accent font-semibold">All events →</Link>}>
          {recentActions.length === 0 ? <Empty>No actions on record.</Empty> : (
            <div className="flex flex-col divide-y divide-line/70">
              {recentActions.map((a, i) => (
                <Link to={`/events?s=${a.symbol}`} key={`${a.token}-${a.effectiveAt}-${i}`} className="flex items-center gap-3 py-2.5 hover:bg-white/[0.025] -mx-2 px-2 rounded-lg">
                  <TokenMark address={a.token} symbol={a.symbol} size={28} />
                  <div className="flex-1"><div className="text-[13px] font-semibold">{a.symbol} <span className="font-normal text-ink-2">{label(a.type)}</span></div><div className="text-[11px] text-ink-3">{dt(a.effectiveAt)}</div></div>
                  <div className="num text-[12px] text-accent">+{((Number(a.ratio) - 1) * 100).toFixed(3)}%</div>
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card title="Feed board" right={<span className="text-[12px] text-ink-3">{feeds.filter((f) => f.status === 'OK').length} live · {feeds.filter((f) => f.status === 'MARKET_CLOSED').length} closed · {feeds.filter((f) => f.status === 'NOT_CONFIGURED').length} without a feed</span>}>
        {loading && !data ? <Spinner /> : (
          <div className="grid grid-cols-8 gap-2.5">
            {feeds.filter((f) => f.status !== 'NOT_CONFIGURED').sort((a, b) => (a.status === 'OK' ? 1 : 0) - (b.status === 'OK' ? 1 : 0) || a.symbol.localeCompare(b.symbol)).map((f) => (
              <div key={f.feed ?? f.symbol} className="rounded-2xl border border-line bg-bg-2 px-3 py-2.5 flex items-center gap-2.5">
                <TokenMark address={f.token} symbol={f.symbol} size={30} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between"><span className="text-[12px] font-semibold">{f.symbol}</span><span className={`w-1.5 h-1.5 rounded-full ${f.status === 'OK' ? 'bg-up' : f.status === 'MARKET_CLOSED' ? 'bg-ink-4' : 'bg-warn'}`} /></div>
                  <div className="num text-[12px] text-ink-2">{f.answer != null ? usd(f.answer) : '—'}</div>
                  <div className="text-[10px] text-ink-3">{f.ageSeconds != null ? `${ago(f.ageSeconds)} ago` : f.status.toLowerCase()}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}

export const label = (t: string) => ({ CASH_DIVIDEND: 'Dividend reinvested', FORWARD_SPLIT: 'Forward split', REVERSE_SPLIT: 'Reverse split', UNKNOWN: 'Multiplier change' } as Record<string, string>)[t] ?? t.replace(/_/g, ' ').toLowerCase()
