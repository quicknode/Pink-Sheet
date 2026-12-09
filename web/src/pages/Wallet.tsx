import { memo, useEffect, useMemo, useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { api } from '../lib/api'
import type { Wallet as WalletT, Token, FlightRow, WalletEvent, Holding } from '../lib/api'
import { useScrub, blockParam, useNow } from '../lib/live'
import { useFetch } from '../lib/useFetch'
import { Lead, F, Sec, KeyFigures, StageWord, Progress, Empty, Box, Cols, W, Th, useSort, Note } from '../components/ui'
import TokenMark, { TokenCell, TickerLink, useRowNav } from '../components/TokenMark'
import { usd, usdWords, num, shares, short, ago, dtDay, dtSec, blockNum, shortLabel, DASH } from '../lib/format'

const PAGE = 60

export default function Wallet() {
  const rowNav = useRowNav()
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
    if (!/^0x[0-9a-fA-F]{40}$/.test(a)) { setErr('Enter a 40-character hex address starting with 0x.'); return }
    setBusy(true); setErr(null); setLimit(PAGE)
    const n = new URLSearchParams(window.location.search); n.set('a', a); setParams(n)
    try { setData(await api<WalletT>(`/wallet/${a}${blockParam(block)}`)) } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  useEffect(() => { if (params.get('a')) { setAddr(params.get('a')!); load(params.get('a')!) } /* eslint-disable-next-line */ }, [params.get('a'), block])
  const b = data?.balances
  const priced = b?.holdings.filter((h) => h.valueUsd != null) ?? []
  const events = data?.events ?? []
  const dividends = events.reduce((s, e) => s + (e.usdAtBlock ?? 0), 0)
  const holdings = useMemo(() => b?.holdings.slice().sort((x, y) => (y.valueUsd ?? 0) - (x.valueUsd ?? 0)) ?? [], [b])
  const top = holdings.slice(0, 6)
  const transfers = data?.transfers ?? []
  const keys = useMemo(() => ({ shares: (h: Holding) => Number(h.balanceUi), value: (h: Holding) => h.valueUsd }), [])
  const { sorted, key, dir, onSort } = useSort(holdings, keys); const sort = { key, dir, onSort }
  const n = b?.holdings.length ?? 0
  return (
    <div className="flex flex-col gap-12">
      <Box title="Statement of account">
        <div className="t-small text-ink-2 mb-3">Any address on Robinhood Chain Mainnet</div>
        <div className="flex gap-3 items-end">
          <input className="input" placeholder="0x…" value={addr} onChange={(e) => setAddr(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load()} />
          <button className="btn btn-primary shrink-0" onClick={() => load()} disabled={busy}>{busy ? 'Working…' : 'Open'}</button>
          {b && <Statement addr={addr} b={b} />}
        </div>
        {err && <div className="t-body text-red mt-3">{err}</div>}
      </Box>
      {!b && !busy && <p className="t-caption text-ink-2 -mt-6">Enter an address to print its statement at the current edition.</p>}

      {b && (
        <>
          <div className="grid grid-cols-12 gap-7">
            <div className="col col-span-8">
              <Lead kicker="Statement" headline={<>This account {block != null ? 'held' : 'holds'} {usdWords(b.totalValueUsd)} in {num(n, 0)} stock {n === 1 ? 'token' : 'tokens'}</>}
                deck={<>Read at block <F>{blockNum(b.blockNumber)}</F>{b.blockHash ? <>, hash {short(b.blockHash, 6)}</> : null}. <F>{priced.length} of {n}</F> {n === 1 ? 'position carries' : 'positions carry'} a Chainlink answer at that block. {events.length ? <>{num(events.length, 0)} {events.length === 1 ? 'dividend or split has' : 'dividends and splits have'} landed on these tokens, worth about {usd(dividends)} when {events.length === 1 ? 'it' : 'they'} did.</> : 'No dividends or splits have landed on the tokens held now.'}</>} />
              <Sec title="Positions" right="raw × multiplier = shares">
                {holdings.length === 0 ? <Empty>No stock tokens at this block.</Empty> : (
                  <table><Cols widths={[undefined, W.shares, W.shares, W.mult, W.usd, W.usd, W.count, W.action]} /><thead><tr><Th>Token</Th><Th k="shares" sort={sort} num>Shares</Th><Th num>Raw</Th><Th num>Multiplier</Th><Th num>Price</Th><Th k="value" sort={sort} num>Value</Th><Th num>Price age</Th><Th>{''}</Th></tr></thead>
                    <tbody {...rowNav}>{sorted.map((h, i) => (
                      <tr key={h.token} className="row-hover cursor-pointer" data-symbol={h.symbol}>
                        <td className="td"><TokenCell symbol={h.symbol} name={byAddr.get(h.token.toLowerCase())?.name} eager={i < 12} /></td><td className="td num">{shares(Number(h.balanceUi) / 1e18)}</td><td className="td num text-ink-2">{shares(Number(h.balanceRaw) / 1e18)}</td><td className="td num text-ink-2">{Number(h.uiMultiplierDecimal).toFixed(6)}</td><td className="td num">{usd(h.priceUsd)}</td><td className="td num">{usd(h.valueUsd)}</td><td className="td num text-ink-2">{h.priceUpdatedAt ? ago(now - h.priceUpdatedAt) : 'No feed'}</td><td className="td num"><Link to={`/drill?s=${h.symbol}`}>Drill</Link></td>
                      </tr>))}
                    <tr><td className="td font-semibold border-t border-ink border-b-0" colSpan={5}>Total</td><td className="td num font-semibold border-t border-ink border-b-0">{usd(b.totalValueUsd)}</td><td className="td border-t border-ink border-b-0" colSpan={2}></td></tr>
                    </tbody></table>
                )}
              </Sec>
            </div>
            <div className="col col-span-4">
              <Sec title="Key figures" sub>
                <KeyFigures cells={[
                  { hero: true, label: 'Holdings', value: usd(b.totalValueUsd), note: `${n} stock ${n === 1 ? 'token' : 'tokens'} · block ${blockNum(b.blockNumber)}` },
                  { label: 'Top positions', value: top.length ? <span className="inline-flex items-center gap-3 align-middle flex-wrap">{top.map((h) => <span key={h.token} className="inline-flex items-center gap-[6px] t-body"><TokenMark symbol={h.symbol} eager /><TickerLink symbol={h.symbol} /></span>)}</span> : DASH },
                  { label: 'Dividends and splits', value: num(events.length, 0), note: events.length ? `Worth about ${usd(dividends)} when they landed` : 'None on the tokens held now' },
                  { label: 'Priced', value: `${priced.length} of ${n}`, note: b.totalValueUsdComplete ? `Every position has a Chainlink answer at this block` : `${n - priced.length} without a feed` },
                  { label: 'Source', value: b.source === 'api' ? 'Stock Token API' : 'Multicall', note: data?.transfersSource === 'explorer' ? 'Transfers from the Explorer API' : 'Transfers from the collector window' },
                ]} />
              </Sec>
            </div>
          </div>
          <div className="grid grid-cols-12 gap-7">
            {events.length > 0 && (
              <div className="col col-span-4">
                <Sec title="Dividends and splits"><div>{events.map((e, i) => <EventRow key={`${e.token}-${e.effectiveAt}-${i}`} e={e} />)}</div></Sec>
              </div>
            )}
            <div className={`col ${events.length > 0 ? 'col-span-8' : 'col-span-12'}`}>
              <Sec title="Transfers" right={data!.transfersSource === 'explorer' ? 'Explorer API, full history' : 'Collector window'}>
                {events.length === 0 && <Note>No dividends or splits have landed on the tokens held.</Note>}
                {transfers.length === 0 ? <Empty>No transfers found.</Empty> : (
                  <table className={events.length === 0 ? 'mt-3' : ''}><Cols widths={[undefined, W.drcr, W.shares, W.usd, W.cpty, W.when, W.stage, W.bar]} /><thead><tr><Th>Token</Th><Th>Dr / Cr</Th><Th num>Shares</Th><Th num>USD</Th><Th>Counterparty</Th><Th>When</Th><Th>Stage</Th><Th>R · P · C · F</Th></tr></thead>
                    <tbody>
                      {transfers.slice(0, limit).map((t, i) => <TransferRow key={`${t.txHash}-${t.logIndex}-${i}`} t={t} out={t.from.toLowerCase() === addr.toLowerCase()} eager={i < 12} />)}
                      {transfers.length > limit && <tr><td colSpan={8} className="p-0"><button className="t-label text-ink w-full h-8 hover:bg-paper-2" onClick={() => setLimit(limit + PAGE)}>Show {Math.min(PAGE, transfers.length - limit)} more</button></td></tr>}
                    </tbody></table>
                )}
              </Sec>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

const EventRow = memo(function EventRow({ e }: { e: WalletEvent }) {
  return (
    <div className="flex items-center gap-2 h-8 border-b border-rule t-body">
      <TokenMark symbol={e.symbol} eager />
      <TickerLink symbol={e.symbol} className="w-12 truncate" />
      <span className="truncate text-ink-2">{shortLabel(e.type)}</span>
      <span className="t-small text-ink-2 whitespace-nowrap">{dtDay(e.effectiveAt)}</span>
      <span className="ml-auto text-right whitespace-nowrap">{e.sharesGained != null ? `+${e.sharesGained.toFixed(4)}` : DASH}</span>
      <span className="w-16 text-right t-small text-ink-2">{usd(e.usdAtBlock)}</span>
    </div>
  )
})

const TransferRow = memo(function TransferRow({ t, out, eager }: { t: FlightRow; out: boolean; eager: boolean }) {
  return (
    <tr className="row-hover"><td className="td"><TokenCell symbol={t.symbol} eager={eager} /></td><td className={`td ${out ? 'text-red' : ''}`}>{out ? 'Dr out' : 'Cr in'}</td><td className="td num">{shares(t.shares)}</td><td className="td num">{usd(t.usd)}</td><td className="td text-ink-2">{short(out ? t.to : t.from)}</td><td className="td">{dtSec(t.ts)}</td><td className="td"><StageWord stage={t.stage} /></td><td className="td"><Progress stage={t.stage} /></td></tr>
  )
})

function Statement({ addr, b }: { addr: string; b: WalletT['balances'] }) {
  const print = () => {
    const rows = b.holdings.map((h) => `<tr><td>${h.symbol}</td><td class=n>${(Number(h.balanceUi) / 1e18).toFixed(6)}</td><td class=n>${(Number(h.balanceRaw) / 1e18).toFixed(6)}</td><td class=n>${Number(h.uiMultiplierDecimal).toFixed(6)}</td><td class=n>${h.priceUsd != null ? h.priceUsd.toFixed(2) : '–'}</td><td class=n>${h.valueUsd != null ? h.valueUsd.toFixed(2) : '–'}</td></tr>`).join('')
    const html = `<!doctype html><html><head><title>Pink Sheet · Statement ${addr}</title><style>body{font:13px/20px "Source Sans 3",system-ui,sans-serif;margin:48px;color:#1F1A17;background:#FFF1E5;font-variant-numeric:tabular-nums}h1{font:500 36px/40px "Newsreader",Georgia,serif;margin:0 0 4px}.m{color:#6B5F57;font-size:13px;line-height:20px}table{border-collapse:collapse;width:100%;margin-top:24px}th{font:600 11px/16px "Source Sans 3",system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#6B5F57;border-bottom:1px solid #1F1A17;text-align:left;padding:0 8px 5px 0}td{padding:6px 8px 6px 0;border-bottom:1px solid #E8D2C1}.n{text-align:right}tfoot th{border-top:1px solid #1F1A17;border-bottom:0;color:#1F1A17;font:600 13px/20px "Source Sans 3",system-ui,sans-serif;text-transform:none;letter-spacing:0;padding-top:6px}.foot{margin-top:24px;font:italic 13px/20px "Newsreader",Georgia,serif;color:#6B5F57}</style></head><body>
<h1>Statement of account</h1><div class=m>Pink Sheet · Robinhood Chain Mainnet</div><div class=m>Account ${addr}</div><div class=m>Read at block ${b.blockNumber}${b.blockHash ? ` · hash ${b.blockHash}` : ''} · generated ${new Date().toISOString()}</div>
<table><thead><tr><th>Token</th><th class=n>Shares</th><th class=n>Raw balance</th><th class=n>Multiplier</th><th class=n>Price (USD)</th><th class=n>Value (USD)</th></tr></thead><tbody>${rows}</tbody>
<tfoot><tr><th colspan=5>Total</th><th class=n>${b.totalValueUsd != null ? b.totalValueUsd.toFixed(2) : '–'}</th></tr></tfoot></table>
<div class=foot>Shares = raw balance × uiMultiplier. Prices are the Chainlink answers at the same block. Anyone with an archive node can recompute every line from the block number above.</div></body></html>`
    const w = window.open('', '_blank'); if (w) { w.document.write(html); w.document.close(); setTimeout(() => w.print(), 300) }
  }
  return <button className="btn shrink-0" onClick={print}>Print statement</button>
}
