import { memo, useEffect, useMemo, useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { api } from '../lib/api'
import type { Wallet as WalletT, Token, FlightRow, WalletEvent } from '../lib/api'
import { useScrub, blockParam, useNow } from '../lib/live'
import { useFetch } from '../lib/useFetch'
import { DocHead, Section, Strip, Figure, StageText, Progress, Empty, Cols, W } from '../components/ui'
import TokenMark, { TokenCell } from '../components/TokenMark'
import { usd, num, shares, short, ago, dtDay, dtSec, blockNum, shortLabel } from '../lib/format'

const PAGE = 60

export default function Wallet() {
  const [params, setParams] = useSearchParams()
  const { block } = useScrub()
  const now = useNow(15000)
  const { data: tokens } = useFetch<Token[]>('/tokens', 0)
  const byAddr = useMemo(() => new Map((tokens ?? []).map((t) => [t.address.toLowerCase(), t])), [tokens])
  const [addr, setAddr] = useState(params.get('a') ?? '')
  const [data, setData] = useState<WalletT | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [limit, setLimit] = useState(PAGE)
  const load = async (a = addr) => {
    if (!/^0x[0-9a-fA-F]{40}$/.test(a)) return
    setBusy(true); setErr(null); setParams({ a }); setLimit(PAGE)
    try { setData(await api<WalletT>(`/wallet/${a}${blockParam(block)}`)) } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  useEffect(() => { if (params.get('a')) { setAddr(params.get('a')!); load(params.get('a')!) } /* eslint-disable-next-line */ }, [params.get('a'), block])
  const b = data?.balances
  const priced = b?.holdings.filter((h) => h.valueUsd != null) ?? []
  const events = data?.events ?? []
  const dividends = events.reduce((s, e) => s + (e.usdAtBlock ?? 0), 0)
  const sorted = useMemo(() => b?.holdings.slice().sort((x, y) => (y.valueUsd ?? 0) - (x.valueUsd ?? 0)) ?? [], [b])
  const top = sorted.slice(0, 6)
  const transfers = data?.transfers ?? []
  return (
    <div className="flex flex-col gap-12">
      <DocHead title="Statement of account" form="Statement of account · Form 5" scrub={{ block, mode: 'honoured' }} fields={[
        ['Block', b ? blockNum(b.blockNumber) : block != null ? blockNum(block) : 'Live head'],
        ['Block hash', b?.blockHash ? short(b.blockHash, 8) : b ? '—' : 'Not loaded'],
        ['Source', b ? (b.source === 'api' ? 'Stock Token API' : 'Multicall') : 'Not loaded'],
      ]} />

      <Section no="1" title="Account" right={busy ? 'Loading…' : 'Any address on Robinhood Chain'}>
        <div className="grid grid-cols-12 gap-6 items-center">
          <input className="input col-span-8" placeholder="0x…" value={addr} onChange={(e) => setAddr(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load()} />
          <div className="col-span-4 flex gap-2"><button className="btn btn-primary" onClick={() => load()} disabled={busy}>{busy ? 'Working…' : 'Open'}</button>{b && <Statement addr={addr} b={b} />}</div>
        </div>
        {err && <div className="t-body text-red mt-4">{err}</div>}
      </Section>

      {b && (
        <>
          <Strip>
            <Figure hero label="Holdings" value={usd(b.totalValueUsd)} sub={`${b.holdings.length} stock tokens · block ${blockNum(b.blockNumber)}`} />
            <Figure label="Top positions" value={top.length ? <span className="inline-flex items-center gap-1">{top.map((h) => <TokenMark key={h.token} symbol={h.symbol} eager />)}</span> : '—'} sub={top.map((h) => h.symbol).join(' · ')} />
            <Figure label="Dividends and splits" value={num(events.length, 0)} sub={events.length ? `Worth about ${usd(dividends)} when they landed` : 'None on the tokens held now'} />
            <Figure label="Priced" value={`${priced.length} of ${b.holdings.length}`} sub={b.totalValueUsdComplete ? 'Every position has a Chainlink answer at this block' : `${b.holdings.length - priced.length} without a feed`} />
          </Strip>
          <div className="grid grid-cols-12 gap-6">
            <Section className="col-span-8" no="2" title="Positions" right="raw × multiplier = shares">
              {b.holdings.length === 0 ? <Empty>No stock tokens at this block.</Empty> : (
                <table className="w-full"><Cols widths={[undefined, 104, 96, 88, 88, 128, 88, 64]} /><thead><tr><th className="th">Token</th><th className="th num">Shares</th><th className="th num">Raw</th><th className="th num">Multiplier</th><th className="th num">Price</th><th className="th num">Value</th><th className="th num">Price age</th><th className="th"></th></tr></thead>
                  <tbody>{sorted.map((h, i) => (
                    <tr key={h.token} className="row-hover">
                      <td className="td"><TokenCell symbol={h.symbol} name={byAddr.get(h.token.toLowerCase())?.name} eager={i < 12} /></td><td className="td num">{shares(Number(h.balanceUi) / 1e18)}</td><td className="td num text-ink-2">{shares(Number(h.balanceRaw) / 1e18)}</td><td className="td num text-ink-2">{Number(h.uiMultiplierDecimal).toFixed(6)}</td><td className="td num">{usd(h.priceUsd)}</td><td className="td num font-semibold">{usd(h.valueUsd)}</td><td className="td num t-small text-ink-2">{h.priceUpdatedAt ? ago(now - h.priceUpdatedAt) : 'no feed'}</td><td className="td num"><Link to={`/drill?s=${h.symbol}`}>Drill</Link></td>
                    </tr>))}
                  <tr><td className="td font-semibold border-t border-ink border-b-0" colSpan={5}>Total</td><td className="td num font-semibold border-t border-ink border-b-0">{usd(b.totalValueUsd)}</td><td className="td border-t border-ink border-b-0" colSpan={2}></td></tr>
                  </tbody></table>
              )}
            </Section>
            <Section className="col-span-4" no="3" title="Dividends and splits">
              {events.length === 0 ? <Empty>No corporate actions on the tokens held.</Empty> : <div>{events.map((e, i) => <EventRow key={`${e.token}-${e.effectiveAt}-${i}`} e={e} />)}</div>}
            </Section>
          </div>
          <Section no="4" title="Transfers" right={data!.transfersSource === 'explorer' ? 'Explorer API, full history' : 'Collector window'}>
            {transfers.length === 0 ? <Empty>No transfers found.</Empty> : (
              <table className="w-full"><Cols widths={[undefined, 80, W.shares, W.usd, W.addr, W.when, W.stage, W.ticks]} /><thead><tr><th className="th">Token</th><th className="th">Dr / Cr</th><th className="th num">Shares</th><th className="th num">USD</th><th className="th">Counterparty</th><th className="th">When</th><th className="th">Stage</th><th className="th">R · P · C · F</th></tr></thead>
                <tbody>
                  {transfers.slice(0, limit).map((t, i) => <TransferRow key={`${t.txHash}-${t.logIndex}-${i}`} t={t} out={t.from.toLowerCase() === addr.toLowerCase()} eager={i < 12} />)}
                  {transfers.length > limit && <tr><td colSpan={8} className="td text-center p-0"><button className="t-label text-ink w-full h-9 hover:bg-paper-2" onClick={() => setLimit(limit + PAGE)}>Show {Math.min(PAGE, transfers.length - limit)} more</button></td></tr>}
                </tbody></table>
            )}
          </Section>
        </>
      )}
    </div>
  )
}

const EventRow = memo(function EventRow({ e }: { e: WalletEvent }) {
  return (
    <div className="flex items-center gap-2 h-9 border-b border-rule">
      <TokenMark symbol={e.symbol} eager />
      <span className="font-semibold w-12 truncate">{e.symbol}</span>
      <span className="truncate text-ink-2">{shortLabel(e.type)}</span>
      <span className="t-small text-ink-2 whitespace-nowrap">{dtDay(e.effectiveAt)}</span>
      <span className="ml-auto text-right whitespace-nowrap">{e.sharesGained != null ? `+${e.sharesGained.toFixed(4)}` : '—'}</span>
      <span className="w-16 text-right t-small text-ink-2">{usd(e.usdAtBlock)}</span>
    </div>
  )
})

const TransferRow = memo(function TransferRow({ t, out, eager }: { t: FlightRow; out: boolean; eager: boolean }) {
  return (
    <tr className="row-hover"><td className="td"><TokenCell symbol={t.symbol} eager={eager} /></td><td className={`td ${out ? 'text-red' : ''}`}>{out ? 'Dr out' : 'Cr in'}</td><td className="td num">{shares(t.shares)}</td><td className="td num">{usd(t.usd)}</td><td className="td text-ink-2">{short(out ? t.to : t.from, 6)}</td><td className="td">{dtSec(t.ts)}</td><td className="td"><StageText stage={t.stage} /></td><td className="td"><Progress stage={t.stage} /></td></tr>
  )
})

function Statement({ addr, b }: { addr: string; b: WalletT['balances'] }) {
  const print = () => {
    const rows = b.holdings.map((h) => `<tr><td>${h.symbol}</td><td class=n>${(Number(h.balanceUi) / 1e18).toFixed(6)}</td><td class=n>${(Number(h.balanceRaw) / 1e18).toFixed(6)}</td><td class=n>${Number(h.uiMultiplierDecimal).toFixed(6)}</td><td class=n>${h.priceUsd != null ? h.priceUsd.toFixed(2) : '—'}</td><td class=n>${h.valueUsd != null ? h.valueUsd.toFixed(2) : '—'}</td></tr>`).join('')
    const html = `<!doctype html><html><head><title>Statement ${addr}</title><style>body{font:13px/20px "IBM Plex Mono",ui-monospace,Menlo,monospace;margin:48px;color:#1A1916;background:#F4F1EA;font-feature-settings:"tnum" 1}h1{font-size:20px;line-height:24px;margin:0;letter-spacing:.12em;text-transform:uppercase;font-weight:600}table{border-collapse:collapse;width:100%;margin-top:24px}th{font:600 11px/16px "IBM Plex Sans Condensed","Arial Narrow",sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#6B675E;background:#ECE8DF;border-bottom:1px solid #D8D3C6;text-align:left;padding:8px 12px}td{padding:8px 12px;border-bottom:1px solid #D8D3C6}.n{text-align:right}.m{color:#6B675E;font-size:11px;line-height:16px;margin-top:8px}tfoot th{border-top:1px solid #1A1916;border-bottom:0;background:none;color:#1A1916;font:600 13px/20px "IBM Plex Mono",monospace}</style></head><body>
<h1>Statement of account</h1><div class=m>Account ${addr}</div><div class=m>Read at Robinhood Chain block ${b.blockNumber}${b.blockHash ? ` · hash ${b.blockHash}` : ''} · generated ${new Date().toISOString()}</div>
<table><thead><tr><th>Token</th><th class=n>Shares</th><th class=n>Raw balance</th><th class=n>Multiplier</th><th class=n>Price (USD)</th><th class=n>Value (USD)</th></tr></thead><tbody>${rows}</tbody>
<tfoot><tr><th colspan=5>Total</th><th class=n>${b.totalValueUsd != null ? b.totalValueUsd.toFixed(2) : '—'}</th></tr></tfoot></table>
<div class=m>Shares = raw balance × uiMultiplier. Prices are the Chainlink answers at the same block. Anyone with an archive node can recompute every line from the block number above.</div></body></html>`
    const w = window.open('', '_blank'); if (w) { w.document.write(html); w.document.close(); setTimeout(() => w.print(), 300) }
  }
  return <button className="btn" onClick={print}>Print statement</button>
}
