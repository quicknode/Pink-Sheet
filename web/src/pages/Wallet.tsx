import { useEffect, useMemo, useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { api } from '../lib/api'
import type { Wallet as WalletT, Token } from '../lib/api'
import { useScrub, blockParam, useLive } from '../lib/live'
import { useFetch } from '../lib/useFetch'
import { DocHead, Section, Strip, Figure, Stamp, StageStamp, Progress, Empty, Spinner } from '../components/ui'
import TokenMark, { TokenCell } from '../components/TokenMark'
import { usd, num, shares, short, ago, dt, blockNum, dtFull } from '../lib/format'
import { label } from './Desk'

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
    <div className="flex flex-col gap-7">
      <DocHead title="Statement of account" form="Form N-5" fields={[
        ['Read at block', b ? blockNum(b.blockNumber) : block != null ? blockNum(block) : 'live head'],
        ['Block hash', b?.blockHash ? short(b.blockHash, 8) : '…'],
        ['Source', b ? (b.source === 'api' ? 'Stock Token API' : 'multicall') : '…'],
      ]} />

      <Section className="rise" no="1." title="Account" right={busy ? <Spinner /> : 'any address on Robinhood Chain'}>
        <div className="flex gap-3 items-end">
          <span className="label pb-2">Address</span>
          <input className="input" placeholder="0x…" value={addr} onChange={(e) => setAddr(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load()} />
          <button className="btn btn-primary" onClick={() => load()}>Open</button>
          {b && <Statement addr={addr} b={b} />}
        </div>
        {err && <div className="font-typed text-[12px] text-red mt-2">{err}</div>}
      </Section>

      {b && (
        <>
          <Strip cols={4}>
            <Figure big label="Holdings" value={usd(b.totalValueUsd)} sub={`${b.holdings.length} stock tokens · ${b.totalValueUsdComplete ? 'all priced' : `${b.holdings.length - priced.length} without a feed`} · block ${blockNum(b.blockNumber)}`} />
            <Figure label="Top positions" value={<span className="flex items-center gap-1.5">{top.map((h) => <TokenMark key={h.token} address={h.token} symbol={h.symbol} size={26} />)}</span>} sub={top.map((h) => h.symbol).join(' · ')} />
            <Figure label="Dividends and splits" value={num(events.length, 0)} sub={events.length ? `worth about ${usd(dividends)} when they landed` : 'none on the tokens held now'} />
            <Figure label="Audit" value={<Stamp tone="blue" seed="audit">Recomputable</Stamp>} sub="every number carries the block it was read at" />
          </Strip>
          <div className="grid grid-cols-3 gap-8 rise-2">
            <Section className="col-span-2" no="2." title="Positions" right={<span>raw × multiplier = shares</span>}>
              {b.holdings.length === 0 ? <Empty>No stock tokens at this block.</Empty> : (
                <div className="max-h-[560px] overflow-auto"><table className="w-full greenbar"><thead className="sticky top-0 bg-paper"><tr><th className="th">Token</th><th className="th text-right">Shares</th><th className="th text-right">Raw</th><th className="th text-right">Multiplier</th><th className="th text-right">Price</th><th className="th text-right">Value</th><th className="th">Priced</th><th className="th"></th></tr></thead>
                  <tbody>{sorted.map((h) => (
                    <tr key={h.token} className="row-hover">
                      <td className="td"><TokenCell address={h.token} symbol={h.symbol} name={byAddr.get(h.token.toLowerCase())?.name} /></td><td className="td text-right">{shares(Number(h.balanceUi) / 1e18)}</td><td className="td text-right text-ink-2">{(Number(h.balanceRaw) / 1e18).toFixed(4)}</td><td className="td text-right text-ink-2">{Number(h.uiMultiplierDecimal).toFixed(6)}</td><td className="td text-right">{usd(h.priceUsd)}</td><td className="td text-right font-bold">{usd(h.valueUsd)}</td><td className="td text-[11px] text-ink-2">{h.priceUpdatedAt ? `${ago(live.now - h.priceUpdatedAt)} ago` : <span className="hand text-[15px]">no feed</span>}</td><td className="td"><Link to={`/drill?s=${h.symbol}`} className="underline decoration-dotted hover:text-red text-[11.5px]">drill</Link></td>
                    </tr>))}
                  <tr><td className="td font-bold border-t-2 border-ink border-b-0 border-double" colSpan={5}>Total</td><td className="td text-right font-bold border-t-2 border-ink border-b-0" colSpan={3}>{usd(b.totalValueUsd)}</td></tr>
                  </tbody></table></div>
              )}
            </Section>
            <Section no="3." title="Credit advices">
              {events.length === 0 ? <Empty>No corporate actions on the tokens held.</Empty> : (
                <div className="flex flex-col gap-2.5 max-h-[560px] overflow-auto pr-1 py-1">{events.map((e, i) => (
                  <div key={`${e.token}-${e.effectiveAt}-${i}`} className="copy px-3.5 py-2.5 flex items-center gap-3" style={{ transform: `rotate(${(i % 3 - 1) * 0.4}deg)` }}>
                    <TokenMark address={e.token} symbol={e.symbol} size={24} />
                    <div className="flex-1 min-w-0 font-typed text-[12px]"><b>{e.symbol}</b> {label(e.type).toLowerCase()}<div className="text-[10.5px] opacity-70">{dt(e.effectiveAt)} · block {blockNum(e.effectiveBlock)}</div></div>
                    <div className="text-right font-typed"><div className="text-[12px] font-bold">{e.sharesGained != null ? `+${e.sharesGained.toFixed(6)} sh` : '—'}</div><div className="text-[10.5px] opacity-70">{usd(e.usdAtBlock)}</div></div>
                  </div>))}</div>
              )}
            </Section>
          </div>
          <Section className="rise-3" no="4." title="Transfers" right={data!.transfersSource === 'explorer' ? 'Explorer API, full history' : 'collector window'}>
            {data!.transfers.length === 0 ? <Empty>No transfers found.</Empty> : (
              <div className="sprocket border-y border-rule-2 -mx-9">
                <table className="w-full greenbar"><thead><tr><th className="th">Token</th><th className="th">Dr / Cr</th><th className="th text-right">Shares</th><th className="th text-right">USD</th><th className="th">Counterparty</th><th className="th">When</th><th className="th">Stage</th><th className="th">R P C F</th></tr></thead>
                  <tbody>{data!.transfers.slice(0, 50).map((t, i) => { const out = t.from.toLowerCase() === addr.toLowerCase(); return (
                    <tr key={`${t.txHash}-${t.logIndex}-${i}`} className="row-hover"><td className="td"><TokenCell address={t.token} symbol={t.symbol} /></td><td className={`td font-bold ${out ? 'text-red' : ''}`}>{out ? 'Dr out' : 'Cr in'}</td><td className="td text-right">{shares(t.shares)}</td><td className="td text-right">{usd(t.usd)}</td><td className="td text-ink-2">{short(out ? t.to : t.from)}</td><td className="td">{dtFull(t.ts)}</td><td className="td"><StageStamp stage={t.stage} seed={t.txHash} /></td><td className="td"><Progress stage={t.stage} /></td></tr>) })}</tbody></table>
              </div>
            )}
          </Section>
        </>
      )}
    </div>
  )
}

function Statement({ addr, b }: { addr: string; b: WalletT['balances'] }) {
  const print = () => {
    const rows = b.holdings.map((h) => `<tr><td>${h.symbol}</td><td class=n>${(Number(h.balanceUi) / 1e18).toFixed(6)}</td><td class=n>${(Number(h.balanceRaw) / 1e18).toFixed(6)}</td><td class=n>${Number(h.uiMultiplierDecimal).toFixed(6)}</td><td class=n>${h.priceUsd != null ? h.priceUsd.toFixed(2) : '—'}</td><td class=n>${h.valueUsd != null ? h.valueUsd.toFixed(2) : '—'}</td></tr>`).join('')
    const html = `<!doctype html><html><head><title>Statement ${addr}</title><style>body{font:12.5px "Courier Prime","Courier New",monospace;margin:48px;color:#221F1A;background:#F5EFE0}h1{font-size:18px;margin:0;letter-spacing:.18em;text-transform:uppercase}table{border-collapse:collapse;width:100%;margin-top:18px}th{font:600 10.5px "Archivo Narrow","Arial Narrow",sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#7A7060;border-bottom:2px solid #221F1A;text-align:left;padding:6px 8px}td{padding:6px 8px;border-bottom:1px solid #CDC2A8}.n{text-align:right}.m{color:#4A443B;font-size:11px;margin-top:6px}tfoot th{border-top:3px double #221F1A;border-bottom:0;color:#221F1A;font:700 12.5px "Courier Prime",monospace}</style></head><body>
<h1>Statement of account</h1><div class=m>Account ${addr}</div><div class=m>Read at Robinhood Chain block ${b.blockNumber}${b.blockHash ? ` · hash ${b.blockHash}` : ''} · generated ${new Date().toISOString()}</div>
<table><thead><tr><th>Token</th><th class=n>Shares</th><th class=n>Raw balance</th><th class=n>Multiplier</th><th class=n>Price (USD)</th><th class=n>Value (USD)</th></tr></thead><tbody>${rows}</tbody>
<tfoot><tr><th colspan=5>Total</th><th class=n>${b.totalValueUsd != null ? b.totalValueUsd.toFixed(2) : '—'}</th></tr></tfoot></table>
<div class=m>Shares = raw balance × uiMultiplier. Prices are the Chainlink answers at the same block. Anyone with an archive node can recompute every line from the block number above.</div></body></html>`
    const w = window.open('', '_blank'); if (w) { w.document.write(html); w.document.close(); setTimeout(() => w.print(), 300) }
  }
  return <button className="btn whitespace-nowrap" onClick={print}>Print statement</button>
}
