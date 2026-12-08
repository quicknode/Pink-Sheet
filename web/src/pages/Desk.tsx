import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useFetch } from '../lib/useFetch'
import { useLive, useScrub, blockParam } from '../lib/live'
import type { Desk as DeskT, Token } from '../lib/api'
import { DocHead, Section, Strip, Figure, Stamp, StageStamp, Box, HatchBar, GraphChart, Empty, Spinner, feedTone, feedWord } from '../components/ui'
import TokenMark, { TokenCell } from '../components/TokenMark'
import { usd, num, shares, short, ago, countdown, dt, dtFull, blockNum } from '../lib/format'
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
  const recentActions = useMemo(() => (data?.actions ?? []).filter((a) => !a.scheduled).slice(0, 7), [data])
  const vol = data?.volume ?? []
  const volTotal = vol.reduce((s, v) => s + v.usd, 0)
  const volCount = vol.reduce((a, v) => a + v.count, 0)
  const lag = live.head && live.finality ? live.head.number - live.finality.finalized : flight?.lagBlocks ?? 0
  const s = series ?? []
  const lastHourUsd = s.slice(-60).reduce((a, p) => a + p.usd, 0)
  const last15 = s.slice(-15).reduce((a, p) => a + p.count, 0), prev15 = s.slice(-30, -15).reduce((a, p) => a + p.count, 0)
  const head = data?.head ?? live.head
  if (error) return <Empty>{error}</Empty>
  return (
    <div className="flex flex-col gap-7">
      <DocHead title="Daily blotter" form="Form N-1" note={block != null ? 'historical read, not live' : undefined} fields={[
        ['Date', head ? dtFull(head.timestamp) : '…'],
        ['Block', blockNum(head?.number)],
        ['Session', data?.oracle.session ? data.oracle.session.name.toLowerCase() : '…'],
        ['Sequencer', data?.oracle.sequencer.status?.toLowerCase() ?? '…'],
        ['Prepared by', 'Nottingham, from Quicknode Stock Token API and core RPC'],
      ]} />

      <Strip cols={4}>
        <Figure big label="Value in flight" value={usd(flight?.valueUsd, { compact: true })} sub={flight ? `${num(flight.count, 0)} transfers past the sequencer, not yet final on Ethereum` : <Spinner />} />
        <Figure label="Finality lag" value={<span>{blockNum(lag)}<span className="text-[13px] font-normal text-ink-2 ml-2">blocks</span></span>} sub={live.finality ? `about ${ago(lag / 10)} of chain behind the finalized tag` : '…'} />
        <Figure label="Session" value={<SessionClock session={data?.oracle.session} compact />} sub={data?.oracle.session ? <Box on={data.oracle.session.mintWindowOpen}>mint window open · changes in {countdown(data.oracle.session.nextMintWindowChangeAt, live.now)}</Box> : '…'} />
        <Figure label="Next corporate action" value={next ? <span className="flex items-center gap-2.5"><TokenMark address={next.token} symbol={next.symbol} size={28} />{next.symbol}<span className="text-[14px] font-normal text-ink-2">in {countdown(next.effectiveAt, live.now)}</span></span> : <span className="text-pencil text-[20px]">none scheduled</span>} sub={next ? `${label(next.type)} · ratio ${Number(next.ratio).toFixed(4)} · ${dt(next.effectiveAt)}` : `${data?.actions.length ?? 0} past actions on record`} />
      </Strip>

      <div className="grid grid-cols-3 gap-8 rise">
        <Section className="col-span-2" no="1." title="Transfer flow, last 90 minutes" right={<span>last hour <b>{usd(lastHourUsd, { compact: true })}</b></span>}>
          <GraphChart points={s.map((p) => ({ t: p.t, v: p.usd }))} h={180} format={(v) => usd(v, { compact: true })} />
          <div className="mt-3 grid grid-cols-4 divide-x divide-rule">
            <Mini k="Transfers / 15 min" v={<span>{num(last15, 0)} <span className={`text-[11px] font-normal ${last15 >= prev15 ? 'text-green' : 'text-red'}`}>{prev15 ? `${last15 >= prev15 ? '+' : ''}${(((last15 - prev15) / prev15) * 100).toFixed(0)}%` : ''}</span></span>} />
            <Mini k="Peak minute" v={usd(Math.max(0, ...s.map((x) => x.usd)), { compact: true })} />
            <Mini k="Tokens traded" v={num(vol.length, 0)} />
            <Mini k="Avg transfer" v={usd(volCount ? volTotal / volCount : 0)} />
          </div>
        </Section>
        <Section no="2." title="Last hour by token" right={<b>{usd(volTotal, { compact: true })}</b>}>
          {vol.length === 0 ? <Empty>collecting…</Empty> : (
            <div className="flex flex-col gap-2">
              {vol.slice(0, 9).map((v) => { const t = bySym.get(v.symbol); return (
                <div key={v.symbol} className="flex items-center gap-2.5">
                  <TokenMark address={t?.address ?? ''} symbol={v.symbol} size={20} />
                  <div className="w-12 font-typed font-bold text-[12px]">{v.symbol}</div>
                  <HatchBar frac={v.usd / (vol[0].usd || 1)} />
                  <div className="w-20 text-right font-typed text-[11.5px]">{usd(v.usd, { compact: true })}</div>
                </div>) })}
            </div>
          )}
        </Section>
      </div>

      <div className="grid grid-cols-3 gap-8 rise-2">
        <Section className="col-span-2" no="3." title="In flight now" right={<Link to="/flight" className="underline decoration-dotted hover:text-red">settlement log →</Link>}>
          {!flight ? <Spinner /> : flight.rows.length === 0 ? <Empty>No transfers past the finalized tag yet.</Empty> : (
            <table className="w-full greenbar">
              <thead><tr><th className="th">Token</th><th className="th text-right">Shares</th><th className="th text-right">USD</th><th className="th">To</th><th className="th text-right">Block</th><th className="th text-right">Age</th><th className="th">Stage</th></tr></thead>
              <tbody>
                {flight.rows.filter((r) => r.shares > 0.0001).sort((a, b) => Number(b.usd != null) - Number(a.usd != null)).slice(0, 10).map((r, i) => (
                  <tr key={`${r.txHash}-${r.logIndex}-${i}`} className="row-hover">
                    <td className="td"><TokenCell address={r.token} symbol={r.symbol} name={byAddr.get(r.token.toLowerCase())?.name} /></td>
                    <td className="td text-right">{shares(r.shares)}</td>
                    <td className="td text-right font-bold">{usd(r.usd)}</td>
                    <td className="td"><Link to={`/wallet?a=${r.to}`} className="underline decoration-dotted hover:text-red">{short(r.to)}</Link></td>
                    <td className="td text-right text-ink-2">{blockNum(r.block)}</td>
                    <td className="td text-right text-ink-2">{ago(live.now - r.ts)}</td>
                    <td className="td"><StageStamp stage={r.stage} seed={r.txHash} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Section>
        <Section no="4." title="Recent corporate actions" right={<Link to="/events" className="underline decoration-dotted hover:text-red">all notices →</Link>}>
          {recentActions.length === 0 ? <Empty>No actions on record.</Empty> : (
            <div className="copy px-4 py-3 -rotate-[0.3deg]">
              <div className="label mb-2">Credit advice · copy</div>
              {recentActions.map((a, i) => (
                <Link to={`/events?s=${a.symbol}`} key={`${a.token}-${a.effectiveAt}-${i}`} className="flex items-center gap-3 py-1.5 border-b border-carbon/20 last:border-0 hover:bg-white/30">
                  <TokenMark address={a.token} symbol={a.symbol} size={20} />
                  <div className="flex-1 font-typed text-[12px]"><b>{a.symbol}</b> {label(a.type).toLowerCase()}<div className="text-[10.5px] opacity-70">{dt(a.effectiveAt)}</div></div>
                  <div className="font-typed text-[12px]">+{((Number(a.ratio) - 1) * 100).toFixed(3)}%</div>
                </Link>
              ))}
            </div>
          )}
        </Section>
      </div>

      <Section className="rise-3" no="5." title="Price feeds" right={<span>{feeds.filter((f) => f.status === 'OK').length} live · {feeds.filter((f) => f.status === 'MARKET_CLOSED').length} closed · {feeds.filter((f) => f.status === 'NOT_CONFIGURED').length} without a feed</span>}>
        {loading && !data ? <Spinner /> : (
          <div className="columns-4 gap-8">
            {feeds.filter((f) => f.status !== 'NOT_CONFIGURED').sort((a, b) => a.symbol.localeCompare(b.symbol)).map((f) => (
              <div key={f.feed ?? f.symbol} className="flex items-center gap-2 py-1 border-b border-rule break-inside-avoid">
                <TokenMark address={f.token} symbol={f.symbol} size={18} />
                <span className="font-typed font-bold text-[12px] w-12">{f.symbol}</span>
                <span className="font-typed text-[12px] flex-1 text-right">{f.answer != null ? usd(f.answer) : '—'}</span>
                <span className="font-typed text-[10.5px] text-ink-2 w-14 text-right">{f.ageSeconds != null ? ago(f.ageSeconds) : ''}</span>
                <span className="w-14 text-right"><Stamp tone={feedTone(f.status)} size="sm" seed={f.symbol}>{feedWord(f.status)}</Stamp></span>
              </div>
            ))}
          </div>
        )}
      </Section>
    </div>
  )
}

const Mini = ({ k, v }: { k: string; v: React.ReactNode }) => <div className="px-3 first:pl-0"><div className="label">{k}</div><div className="fig text-[17px] mt-1.5">{v}</div></div>

export const label = (t: string) => ({ CASH_DIVIDEND: 'Dividend reinvested', FORWARD_SPLIT: 'Forward split', REVERSE_SPLIT: 'Reverse split', UNKNOWN: 'Multiplier change' } as Record<string, string>)[t] ?? t.replace(/_/g, ' ').toLowerCase()
