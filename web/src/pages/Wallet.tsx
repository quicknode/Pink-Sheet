import { useEffect, useMemo, useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { api } from '../lib/api'
import type { Wallet as WalletT, Token } from '../lib/api'
import { useScrub, blockParam, useLive } from '../lib/live'
import { useFetch } from '../lib/useFetch'
import { Card, Stat, Pill, stageTone, Empty, Spinner } from '../components/ui'
import TokenMark, { TokenCell } from '../components/TokenMark'
import { usd, num, shares, short, ago, dt, blockNum, dtFull } from '../lib/format'
import { label } from './Desk'
import { Progress } from './Flight'

export default function Wallet() {
  const [params, setParams] = useSearchParams()
  const { block } = useScrub(); const live = useLive()
  const { data: tokens } = useFetch<Token[]>('/tokens', 0)
  const byAddr = useMemo(() => new Map((tokens ?? []).map((t) => [t.address.toLowerCase(), t])), [tokens])
  const [addr, setAddr] = useState(params.get('a') ?? '')
  const [data, setData] = useState<WalletT | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const load = async (a = addr) => {
    if (!/^0x[0-9a-fA-F]{40}$/.test(a)) return
    setBusy(true); setErr(null); setParams({ a })
    try { setData(await api<WalletT>(`/wallet/${a}${blockParam(block)}`)) } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  useEffect(() => { if (params.get('a')) { setAddr(params.get('a')!); load(params.get('a')!) } /* eslint-disable-next-line */ }, [params.get('a'), block])
  const b = data?.balances
  const priced = b?.holdings.filter((h) => h.valueUsd != null) ?? []
  const events = data?.events ?? []
  const dividends = events.reduce((s, e) => s + (e.usdAtBlock ?? 0), 0)
  const sorted = b?.holdings.slice().sort((x, y) => (y.valueUsd ?? 0) - (x.valueUsd ?? 0)) ?? []
  const top = sorted.slice(0, 6)
  return (
    <div className="flex flex-col gap-5">
      <Card className="rise" glow>
        <div className="flex gap-2 items-center">
          <div className="hidden md:block pr-3 border-r border-line mr-1"><div className="label">Wallet</div><div className="text-[12px] text-ink-3">any address on Robinhood Chain</div></div>
          <input className="input" placeholder="0x… wallet address" value={addr} onChange={(e) => setAddr(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load()} />
          <button className="btn btn-primary" onClick={() => load()}>{busy ? <Spinner /> : 'Open'}</button>
        </div>
        {err && <div className="text-[12px] text-down mt-2">{err}</div>}
      </Card>
      {b && (
        <>
          <div className="grid grid-cols-4 gap-4 rise-2">
            <Stat glow big label="Holdings" value={usd(b.totalValueUsd)} sub={`${b.holdings.length} stock tokens · ${b.totalValueUsdComplete ? 'all priced' : `${b.holdings.length - priced.length} without a feed`} · block ${blockNum(b.blockNumber)}`} />
            <Stat label="Top positions" mono={false} value={<span className="flex items-center -space-x-2">{top.map((h) => <TokenMark key={h.token} address={h.token} symbol={h.symbol} size={32} className="ring-2 ring-card" />)}</span>} sub={top.map((h) => h.symbol).join(' · ')} />
            <Stat label="Dividends and splits" value={num(events.length, 0)} sub={events.length ? `worth about ${usd(dividends)} when they landed` : 'none on the tokens held now'} />
            <Stat label="Statement" mono={false} value={<Statement addr={addr} b={b} />} sub="every number carries the block it was read at" />
          </div>
          <div className="grid grid-cols-3 gap-4 rise-3">
            <Card className="col-span-2" title="Positions" pad={false} right={<span className="text-[11px] text-ink-3 num">{b.blockHash ? short(b.blockHash, 6) : ''}</span>}>
              {b.holdings.length === 0 ? <Empty>No stock tokens at this block.</Empty> : (
                <div className="max-h-[560px] overflow-auto"><table className="w-full"><thead className="sticky top-0 bg-card"><tr><th className="th">Token</th><th className="th">Shares</th><th className="th">Raw</th><th className="th">Multiplier</th><th className="th">Price</th><th className="th">Value</th><th className="th">Priced</th><th className="th"></th></tr></thead>
                  <tbody>{sorted.map((h) => (
                    <tr key={h.token} className="row-hover">
                      <td className="td"><TokenCell address={h.token} symbol={h.symbol} name={byAddr.get(h.token.toLowerCase())?.name} /></td><td className="td num">{shares(Number(h.balanceUi) / 1e18)}</td><td className="td num text-ink-3">{(Number(h.balanceRaw) / 1e18).toFixed(4)}</td><td className="td num text-ink-3">{Number(h.uiMultiplierDecimal).toFixed(6)}</td><td className="td num">{usd(h.priceUsd)}</td><td className="td num font-semibold">{usd(h.valueUsd)}</td><td className="td text-[11px] text-ink-3">{h.priceUpdatedAt ? `${ago(live.now - h.priceUpdatedAt)} ago` : 'no feed'}</td><td className="td"><Link to={`/drill?s=${h.symbol}`} className="text-[12px] text-accent font-semibold">drill →</Link></td>
                    </tr>))}</tbody></table></div>
              )}
            </Card>
            <Card title="Dividends and splits" pad={false}>
              {events.length === 0 ? <Empty>No corporate actions on the tokens held.</Empty> : (
                <div className="divide-y divide-line/70 max-h-[560px] overflow-auto">{events.map((e, i) => (
                  <div key={`${e.token}-${e.effectiveAt}-${i}`} className="px-5 py-3 flex items-center gap-3">
                    <TokenMark address={e.token} symbol={e.symbol} size={28} />
                    <div className="flex-1 min-w-0"><div className="text-[13px] font-semibold">{e.symbol} <span className="font-normal text-ink-2">{label(e.type)}</span></div><div className="text-[11px] text-ink-3">{dt(e.effectiveAt)} · block {blockNum(e.effectiveBlock)}</div></div>
                    <div className="text-right"><div className="num text-[12px] text-accent">{e.sharesGained != null ? `+${e.sharesGained.toFixed(6)} sh` : '—'}</div><div className="num text-[11px] text-ink-3">{usd(e.usdAtBlock)}</div></div>
                  </div>))}</div>
              )}
            </Card>
          </div>
          <Card title={`Transfers${data!.transfersSource === 'explorer' ? ' · Explorer API' : ' · collector window'}`} pad={false}>
            {data!.transfers.length === 0 ? <Empty>No transfers found.</Empty> : (
              <table className="w-full"><thead><tr><th className="th">Token</th><th className="th">Direction</th><th className="th">Shares</th><th className="th">USD</th><th className="th">Counterparty</th><th className="th">When</th><th className="th">Stage</th><th className="th">Progress</th></tr></thead>
                <tbody>{data!.transfers.slice(0, 50).map((t, i) => { const out = t.from.toLowerCase() === addr.toLowerCase(); return (
                  <tr key={`${t.txHash}-${t.logIndex}-${i}`} className="row-hover"><td className="td"><TokenCell address={t.token} symbol={t.symbol} /></td><td className="td"><Pill tone={out ? 'down' : 'up'}>{out ? 'out' : 'in'}</Pill></td><td className="td num">{shares(t.shares)}</td><td className="td num">{usd(t.usd)}</td><td className="td num text-ink-3">{short(out ? t.to : t.from)}</td><td className="td text-ink-2">{dtFull(t.ts)}</td><td className="td"><Pill tone={stageTone(t.stage)}>{t.stage}</Pill></td><td className="td w-36"><Progress stage={t.stage} /></td></tr>) })}</tbody></table>
            )}
          </Card>
        </>
      )}
    </div>
  )
}

function Statement({ addr, b }: { addr: string; b: WalletT['balances'] }) {
  const print = () => {
    const rows = b.holdings.map((h) => `<tr><td>${h.symbol}</td><td class=n>${(Number(h.balanceUi) / 1e18).toFixed(6)}</td><td class=n>${(Number(h.balanceRaw) / 1e18).toFixed(6)}</td><td class=n>${Number(h.uiMultiplierDecimal).toFixed(6)}</td><td class=n>${h.priceUsd != null ? h.priceUsd.toFixed(2) : '—'}</td><td class=n>${h.valueUsd != null ? h.valueUsd.toFixed(2) : '—'}</td></tr>`).join('')
    const html = `<!doctype html><html><head><title>Statement ${addr}</title><style>body{font:13px Inter,system-ui;margin:40px;color:#111}h1{font-size:20px;margin:0}table{border-collapse:collapse;width:100%;margin-top:16px}td,th{padding:8px;border-bottom:1px solid #e5e7eb;text-align:left}.n{font-family:ui-monospace,monospace;text-align:right}.m{color:#6b7280;font-size:11px;margin-top:6px}</style></head><body>
<h1>Stock token statement</h1><div class=m>Wallet ${addr}</div><div class=m>Read at Robinhood Chain block ${b.blockNumber}${b.blockHash ? ` · hash ${b.blockHash}` : ''} · generated ${new Date().toISOString()}</div>
<table><thead><tr><th>Token</th><th class=n>Shares</th><th class=n>Raw balance</th><th class=n>Multiplier</th><th class=n>Price (USD)</th><th class=n>Value (USD)</th></tr></thead><tbody>${rows}</tbody>
<tfoot><tr><th colspan=5>Total</th><th class=n>${b.totalValueUsd != null ? b.totalValueUsd.toFixed(2) : '—'}</th></tr></tfoot></table>
<div class=m>Shares = raw balance × uiMultiplier. Prices are the Chainlink answers at the same block. Anyone with an archive node can recompute every line from the block number above.</div></body></html>`
    const w = window.open('', '_blank'); if (w) { w.document.write(html); w.document.close(); setTimeout(() => w.print(), 300) }
  }
  return <button className="btn" onClick={print}>Print statement</button>
}
