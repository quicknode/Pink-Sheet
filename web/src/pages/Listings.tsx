import { memo, useEffect, useMemo, useState, type MouseEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useFetch } from '../lib/useFetch'
import { useScrub, blockParam, useNow, useBp } from '../lib/live'
import type { Listings as ListingsT, Listing } from '../lib/api'
import { Lead, F, Sec, Box, Empty, Loading, Note, Cols, W, Th, useSort, feedWord, feedClass } from '../components/ui'
import { TokenCell } from '../components/TokenMark'
import { usd, usdWords, usdOrDash, num, fixed, ago, blockNum, DASH } from '../lib/format'
import { Countdown } from '../components/SessionClock'

const names: Record<string, string> = { symbol: 'symbol', last: 'last price', age: 'feed age', mult: 'multiplier', transfers: 'transfers', usd: 'volume', debt: 'Morpho debt' }

export default function Listings() {
  const { block } = useScrub(); const pinned = block != null; const { md, xl } = useBp()
  const [params, setParams] = useSearchParams(); const navigate = useNavigate()
  const { data, error, loading } = useFetch<ListingsT>(`/listings${blockParam(block)}`, pinned ? 0 : 30000)
  const [q, setQ] = useState(params.get('q') ?? '')
  const [query, setQuery] = useState(q.trim().toLowerCase())
  useEffect(() => { const t = setTimeout(() => { setQuery(q.trim().toLowerCase()); const n = new URLSearchParams(window.location.search); if (q.trim()) n.set('q', q.trim()); else n.delete('q'); setParams(n, { replace: true }) }, 120); return () => clearTimeout(t) }, [q]) // eslint-disable-line react-hooks/exhaustive-deps
  const rows = data?.tokens ?? []
  const shown = useMemo(() => !query ? rows : rows.filter((t) => t.symbol.toLowerCase().startsWith(query) || t.name.toLowerCase().split(/[\s,.]+/).some((w) => w.startsWith(query))), [rows, query])
  const keys = useMemo(() => ({ symbol: (t: Listing) => t.symbol, last: (t: Listing) => t.price, age: (t: Listing) => t.priceUpdatedAt == null ? null : -t.priceUpdatedAt, mult: (t: Listing) => Number(t.multiplier), transfers: (t: Listing) => t.transfers || null, usd: (t: Listing) => t.usd || null, debt: (t: Listing) => t.morphoBorrowUsd || null }), [])
  const { sorted, key, dir, onSort } = useSort(shown, keys, { key: 'usd', dir: 'desc' }); const sort = { key, dir, onSort }
  const t = data?.totals; const volOk = !data || data.volumeAvailable !== false
  const onRow = (e: MouseEvent<HTMLTableSectionElement>) => {
    const el = e.target as HTMLElement; if (el.closest('a')) return
    const tr = el.closest('tr[data-symbol]') as HTMLElement | null; if (!tr) return
    navigate({ pathname: `/token/${tr.dataset.symbol}`, search: pinned ? `?edition=${block}` : '' })
  }
  const headline = error ? 'The listings could not be printed' : loading || !t ? 'Loading the listings' : <>{num(t.tokens, 0)} stock tokens listed, {num(t.live, 0)} with a live feed{volOk ? <>, {usdWords(t.volumeUsd)} moved in the {pinned ? 'hour to that block' : 'last hour'}</> : null}</>
  const deck = error ? error : !loading && t && <><F>{num(t.tradable, 0)}</F> {t.tradable === 1 ? 'is' : 'are'} tradable. <F>{num(t.pending, 0)}</F> {t.pending === 1 ? 'carries' : 'carry'} a pending multiplier. <F>{num(t.collateralised, 0)}</F> {t.collateralised === 1 ? 'is' : 'are'} used as collateral on Morpho Blue, with {usd(t.borrowUsd, { compact: true })} borrowed against them. Prices {pinned ? 'were' : 'are'} Chainlink answers at block <F>{blockNum(data!.block)}</F>.</>
  return (
    <div className="flex flex-col gap-8 md:gap-10 xl:gap-12">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-7">
        <div className="col md:col-span-7 xl:col-span-8"><Lead kicker="Listings" headline={headline} deck={deck} /></div>
        <div className="col md:col-span-5 xl:col-span-4">
          <Box title="Find a listing">
            <div className="t-small text-ink-2 mb-3">Symbol or company name</div>
            <input className="input" placeholder="nvda" inputMode="search" enterKeyHint="search" autoCapitalize="off" spellCheck={false} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a listing" />
          </Box>
        </div>
      </div>
      <Sec keepRight title="All listings" right={data ? <span>{num(shown.length, 0)} of {num(rows.length, 0)}{key && md ? ` · sorted by ${names[key] ?? key}` : ''}</span> : undefined}>
        {pinned && data && !volOk && <Note>Transfer counts and volume are not available for past editions.</Note>}
        {(!data && !error) || loading ? <Loading h={400} /> : error ? <Empty>{error}</Empty> : shown.length === 0 ? <Empty>No listing matches “{q.trim()}”.</Empty> : (
          <table>
            <Cols widths={[undefined, W.last, xl && W.ageShort, md && W.feedStatus, xl && W.mult, xl && W.count, md && W.count, W.usd, md && W.usd]} />
            <thead><tr><Th k="symbol" sort={sort}>Token</Th><Th k="last" sort={sort} num>Last</Th>{xl && <Th k="age" sort={sort} num>Age</Th>}{md && <Th className="text-right">Status</Th>}{xl && <Th k="mult" sort={sort} num>Multiplier</Th>}{xl && <Th num>Pending</Th>}{md && <Th k="transfers" sort={sort} num>Transfers</Th>}<Th k="usd" sort={sort} num>Volume</Th>{md && <Th k="debt" sort={sort} num>Morpho debt</Th>}</tr></thead>
            <tbody onClick={onRow}>
              {sorted.map((r, i) => <ListingRow key={r.symbol} symbol={r.symbol} name={r.name} price={r.price} updatedAt={r.priceUpdatedAt} ageSeconds={r.priceAgeSeconds} historic={!!data?.historic} status={r.feedStatus} multiplier={r.multiplier} pendingAt={r.pendingEffectiveAt} pendingMultiplier={r.pendingMultiplier} transfers={r.transfers} usd={r.usd} debt={r.morphoBorrowUsd} volOk={volOk} eager={i < 12} md={md} xl={xl} />)}
            </tbody>
          </table>
        )}
      </Sec>
    </div>
  )
}

const listStats = { total: 0, rerenders: 0, seen: new Set<string>() }
if (import.meta.env.DEV) (window as unknown as { __listingRenders: () => { total: number; rerenders: number } }).__listingRenders = () => ({ total: listStats.total, rerenders: listStats.rerenders })
const ListingRow = memo(function ListingRow(p: { symbol: string; name: string; price: number | null; updatedAt: number | null; ageSeconds: number | null; historic: boolean; status: string; multiplier: string; pendingAt: number | null; pendingMultiplier: string | null; transfers: number; usd: number; debt: number; volOk: boolean; eager: boolean; md: boolean; xl: boolean }) {
  if (import.meta.env.DEV) { listStats.total++; if (listStats.seen.has(p.symbol)) listStats.rerenders++; else listStats.seen.add(p.symbol) }
  const one = Number(p.multiplier) === 1
  return (
    <tr className="row-hover cursor-pointer" data-symbol={p.symbol}>
      <td className="td td-dense"><TokenCell symbol={p.symbol} name={p.name} eager={p.eager} /></td>
      <td className="td td-dense num">{fixed(p.price, 2)}</td>
      {p.xl && <td className="td td-dense num text-ink-2">{p.historic ? (p.ageSeconds != null ? ago(p.ageSeconds).split(' ')[0] : DASH) : p.updatedAt != null ? <FeedAge ts={p.updatedAt} /> : DASH}</td>}
      {p.md && <td className={`td td-dense text-right ${feedClass(p.status)}`}>{feedWord(p.status)}</td>}
      {p.xl && <td className={`td td-dense num ${one ? 'text-ink-2' : ''}`}>{Number(p.multiplier).toFixed(6)}</td>}
      {p.xl && <td className="td td-dense num t-small text-ink-2">{p.pendingAt != null ? <Countdown until={p.pendingAt} /> : DASH}</td>}
      {p.md && <td className="td td-dense num text-ink-2">{p.volOk && p.transfers ? num(p.transfers, 0) : DASH}</td>}
      <td className="td td-dense num">{p.volOk ? usdOrDash(p.usd) : DASH}</td>
      {p.md && <td className="td td-dense num">{usdOrDash(p.debt)}</td>}
    </tr>
  )
})
/** Feed age on the coarse clock: the first unit only ("22m", "1h"). */
const FeedAge = memo(function FeedAge({ ts }: { ts: number }) { const now = useNow(15000); return <>{ago(Math.max(0, now - ts)).split(' ')[0]}</> })

