import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import type { TxLookup, FlightRow } from '../lib/api'
import { useNow, useBp } from '../lib/live'
import { stageWord, T } from './ui'
import TokenMark, { TickerLink } from './TokenMark'
import { usd, num, shares, short, ago, blockNum, dtSec, dtFull } from '../lib/format'
import { EXPLORER_TX, ETHERSCAN_TX } from '../lib/constants'

export const STAGES = ['SOFT', 'POSTED', 'SAFE', 'FINALIZED'] as const
const txCache = new Map<string, Promise<TxLookup>>()
/** One lookup per hash, shared by the lookup box and every inline ticket. */
export const lookup = (h: string) => { let p = txCache.get(h); if (!p) { p = api<TxLookup>(`/tx/${h}`).catch((e) => ({ error: (e as Error).message })); txCache.set(h, p) } return p }
export const rowKey = (r: FlightRow) => `${r.txHash}-${r.logIndex}`

export function InlineTicket({ hash }: { hash: string }) {
  const [tx, setTx] = useState<TxLookup | null>(null)
  useEffect(() => { let alive = true; lookup(hash).then((t) => { if (alive) setTx(t) }); return () => { alive = false } }, [hash])
  if (!tx) return <div className="t-body italic text-ink-2">Loading…</div>
  if (tx.error) return <div className="t-body text-red">{tx.error}</div>
  return <Ticket tx={tx} />
}

/** The settlement ticket: four stage slots, batch and L1 facts, the stock token transfers in the transaction. */
export function Ticket({ tx }: { tx: TxLookup }) {
  const now = useNow(15000); const { md } = useBp()
  const f = tx.finality; const rc = tx.receipt
  if (!rc) return <div className="t-body text-ink-2">Not found on Robinhood Chain Mainnet.</div>
  const est = f?.estimates
  const idx = STAGES.indexOf(f?.stage as typeof STAGES[number])
  const included = tx.transfers?.[0]?.ts
  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 xl:gap-7">
      <div className="col xl:col-span-8">
        <div className="flex items-center gap-4 t-small text-ink-2 mb-3 flex-wrap">
          <span>Tx <span className="text-ink">{short(rc.transactionHash, 8)}</span></span>
          <span>Block <span className="text-ink">{blockNum(Number(rc.blockNumber))}</span></span>
          {f?.batchNumber != null && <span>Batch <span className="text-ink">#{f.batchNumber}</span></span>}
          {f?.l1Confirmations != null && <span><span className="text-ink">{num(f.l1Confirmations, 0)}</span> L1 confirmations</span>}
          {f?.l1BatchTx && <a href={`${ETHERSCAN_TX}${f.l1BatchTx}`} target="_blank" rel="noreferrer">L1 batch tx ↗</a>}
          <a href={`${EXPLORER_TX}${rc.transactionHash}`} target="_blank" rel="noreferrer">Explorer ↗</a>
          {f?.error && <span className="text-red">{f.error}</span>}
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 border-y border-rule">
          {STAGES.map((s, i) => {
            const done = i <= idx
            const when = s === 'SAFE' ? est?.safeAt : s === 'FINALIZED' ? est?.finalizedAt : null
            const eta = when ? `about ${ago(Math.max(0, when - now))}` : s === 'POSTED' ? 'about 40 s after inclusion' : s === 'SAFE' ? '6 to 13 min' : '13 to 19 min'
            return (
              <div key={s} className={`h-16 md:h-20 pl-[14px] first:pl-0 border-l border-rule first:border-l-0 flex flex-col justify-center ${i % 2 === 0 ? 'max-md:pl-0 max-md:border-l-0' : ''} ${i >= 2 ? 'max-md:border-t' : ''}`}>
                <div className="t-label text-ink-2">{i + 1}</div>
                <div className={`inline-flex items-center gap-2 ${done ? `${T.figure} text-ink` : 't-body text-ink-2'}`}><span className={`tick ${done ? 'tick-on' : ''}`} />{stageWord(s)}</div>
                <div className="t-small text-ink-2">{done ? (s === 'SOFT' && included ? dtSec(included) : 'Reached') : eta}</div>
              </div>
            )
          })}
        </div>
        {f?.warnings?.length ? <div className="t-small text-ink-2 mt-3">{f.warnings.join(' · ')}</div> : null}
      </div>
      <div className="col xl:col-span-4">
        <div className="t-label text-ink border-b border-ink pb-[5px] mb-1">Stock token transfers in this tx</div>
        {tx.transfers?.length ? tx.transfers.map((t: FlightRow) => md ? (
          <div key={t.logIndex} className="flex items-center gap-2 h-8 border-b border-rule t-body whitespace-nowrap min-w-0">
            <TokenMark symbol={t.symbol} eager /><TickerLink symbol={t.symbol} /><span className="ml-auto text-ink-2">{shares(t.shares)} sh</span><span className="text-right">{usd(t.usd)}</span><Link to={`/wallet?a=${t.to}`} className="truncate">{short(t.to)}</Link>
          </div>
        ) : (
          <div key={t.logIndex} className="grid grid-cols-2 gap-x-2 h-11 border-b border-rule t-body whitespace-nowrap min-w-0 content-center">
            <span className="inline-flex items-center gap-2"><TokenMark symbol={t.symbol} eager /><TickerLink symbol={t.symbol} /></span><span className="text-right text-ink-2">{shares(t.shares)} sh</span>
            <span>{usd(t.usd)}</span><Link to={`/wallet?a=${t.to}`} className="text-right truncate">{short(t.to)}</Link>
          </div>
        )) : <div className="t-body text-ink-2 py-2">None indexed for this hash.</div>}
        {included ? <div className="t-small text-ink-2 mt-3">Included {dtFull(included)}</div> : null}
      </div>
    </div>
  )
}
