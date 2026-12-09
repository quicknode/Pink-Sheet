import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Routes, Route, NavLink, useLocation, useSearchParams } from 'react-router-dom'
import { HeadContext, CoarseHeadContext, FlightContext, ScrubContext, BpContext, useLiveSource, useBpSource, useHead, useScrub, useBp } from './lib/live'
import Desk from './pages/Desk'
import Flight from './pages/Flight'
import Events from './pages/Events'
import Drill from './pages/Drill'
import Wallet from './pages/Wallet'
import Listings from './pages/Listings'
import Token from './pages/Token'
import Edition from './components/Edition'
import { blockNum } from './lib/format'
import { TOPLINE_M } from './lib/constants'

const nav = [
  { to: '/', label: 'Desk' },
  { to: '/flight', label: 'Flight' },
  { to: '/events', label: 'Events' },
  { to: '/drill', label: 'Drill' },
  { to: '/wallet', label: 'Wallet' },
  { to: '/listings', label: 'Listings' },
]

export default function App() {
  const live = useLiveSource(); const bp = useBpSource()
  const [sp, setSp] = useSearchParams()
  const edition = sp.get('edition'); const block = edition && /^\d+$/.test(edition) ? Number(edition) : null
  const set = useCallback((b: number | null) => { const n = new URLSearchParams(window.location.search); if (b == null) n.delete('edition'); else n.set('edition', String(b)); setSp(n) }, [setSp])
  const scrub = useMemo(() => ({ block, set }), [block, set])
  const loc = useLocation()
  const onTearSheet = loc.pathname.startsWith('/token/')
  const search = block != null ? `?edition=${block}` : ''
  return (
    <BpContext.Provider value={bp}>
    <HeadContext.Provider value={live.head}>
      <CoarseHeadContext.Provider value={live.coarse}>
        <FlightContext.Provider value={live.flight}>
          <ScrubContext.Provider value={scrub}>
            <div className="mx-auto w-full max-w-[1320px] px-4 md:px-6 xl:px-8">
              <Topline />
              <header className="text-center pt-[14px] pb-[6px] md:pt-[18px] md:pb-2 xl:pt-[22px] xl:pb-[10px] border-b border-ink">
                <div className="t-masthead-m md:t-masthead-t xl:t-masthead text-ink">The Pink Sheet</div>
                <div className="t-label text-ink-2 mt-[10px] flex items-center justify-center gap-4 max-md:text-[10px]"><span className="w-6 md:w-16 xl:w-[120px] h-px bg-ink-2 shrink-0" /><span className="md:hidden">Stock token back office</span><span className="max-md:hidden">Stock token back office · Robinhood Chain Mainnet</span><span className="w-6 md:w-16 xl:w-[120px] h-px bg-ink-2 shrink-0" /></div>
                <div className="t-small text-ink-2 mt-1 md:hidden">Robinhood Chain Mainnet</div>
              </header>
              <div className="h-1 border-b border-ink" />
              <Nav search={search} onTearSheet={onTearSheet} />
              <main className="fade-in pt-6 md:pt-8" key={loc.pathname}>
                <Routes>
                  <Route path="/" element={<Desk />} />
                  <Route path="/flight" element={<Flight />} />
                  <Route path="/events" element={<Events />} />
                  <Route path="/drill" element={<Drill />} />
                  <Route path="/wallet" element={<Wallet />} />
                  <Route path="/listings" element={<Listings />} />
                  <Route path="/token/:symbol" element={<Token />} />
                </Routes>
              </main>
              <Footer />
            </div>
          </ScrubContext.Provider>
        </FlightContext.Provider>
      </CoarseHeadContext.Provider>
    </HeadContext.Provider>
    </BpContext.Provider>
  )
}

/** Six sections. On phone the row scrolls sideways inside its own container, the active tab is scrolled into view,
 *  and a solid paper edge shows that the row continues until it is scrolled to the end. */
function Nav({ search, onTearSheet }: { search: string; onTearSheet: boolean }) {
  const loc = useLocation(); const { md } = useBp()
  const row = useRef<HTMLElement>(null); const [edges, setEdges] = useState({ l: false, r: false })
  useEffect(() => {
    const el = row.current; if (!el || md) { setEdges({ l: false, r: false }); return }
    const check = () => setEdges({ l: el.scrollLeft > 1, r: el.scrollWidth - el.clientWidth - el.scrollLeft > 1 })
    const active = el.querySelector<HTMLElement>('.tab-active'); active?.scrollIntoView({ inline: 'center', block: 'nearest' })
    check(); el.addEventListener('scroll', check, { passive: true }); return () => el.removeEventListener('scroll', check)
  }, [loc.pathname, md])
  return (
    <div className="relative border-b border-rule">
      <nav ref={row} className="nav-row">
        {nav.map((n) => <NavLink key={n.to} to={{ pathname: n.to, search }} end className={({ isActive }) => `tab ${isActive || (n.to === '/listings' && onTearSheet) ? 'tab-active' : ''}`}>{n.label}</NavLink>)}
      </nav>
      {edges.l && <span className="edge edge-l md:hidden" aria-hidden />}
      {edges.r && <span className="edge md:hidden" aria-hidden />}
    </div>
  )
}

/** The only subscriber to the one-second head context: the dateline and the status cluster.
 *  Desktop: one 40px line with the status cluster. Tablet: one line, live dot and word only. Phone: two 56px lines. */
function Topline() {
  const live = useHead(); const { md, xl } = useBp()
  const lag = live.head && live.finality ? live.head.number - live.finality.finalized : null
  const dot = <span className={`inline-block w-[6px] h-[6px] rounded-full shrink-0 ${live.connected ? 'bg-accent' : 'bg-red'}`} title={live.connected ? 'Live' : 'Reconnecting'} />
  if (!md) return (
    <div className="sticky top-0 z-30 bg-paper border-b border-ink flex flex-col justify-center gap-[2px] t-small text-ink-2 -mx-4 px-4" style={{ height: TOPLINE_M }}>
      <Edition compact dot={dot} />
    </div>
  )
  return (
    <div className="sticky top-0 z-30 bg-paper h-10 border-b border-ink flex items-center justify-between gap-6 t-body text-ink-2 whitespace-nowrap">
      <span className="min-w-0 truncate">Robinhood Chain Mainnet · <Edition /></span>
      <span className="flex items-center gap-4 shrink-0">
        <span className="inline-flex items-center gap-2">{dot}{live.connected ? 'Live' : 'Reconnecting'}</span>
        {xl && <span>Head <span className="text-ink font-semibold">{blockNum(live.head?.number)}</span></span>}
        {xl && lag != null && <span>Final lag <span className="text-ink font-semibold">{blockNum(lag)}</span></span>}
        {live.head && !live.stockTokenApi && <span className="text-red">RPC fallback</span>}
      </span>
    </div>
  )
}

function Footer() {
  const { head } = useHead(); const { block } = useScrub()
  const n = block ?? head?.number
  return (
    <footer className="mt-9 mb-7 pt-2 border-t border-ink flex flex-col md:flex-row md:justify-between gap-1 md:gap-6 t-small text-ink-2">
      <span>Robinhood Chain Mainnet · Powered by Quicknode: Stock Token API, Explorer API, core RPC · Read only, nothing here signs or sends.</span>
      <span className="md:whitespace-nowrap">Every figure is chain state at block {blockNum(n)}</span>
    </footer>
  )
}
