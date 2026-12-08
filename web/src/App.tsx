import { useCallback, useMemo } from 'react'
import { Routes, Route, NavLink, useLocation, useSearchParams } from 'react-router-dom'
import { HeadContext, CoarseHeadContext, FlightContext, ScrubContext, useLiveSource, useHead, useScrub } from './lib/live'
import Desk from './pages/Desk'
import Flight from './pages/Flight'
import Events from './pages/Events'
import Drill from './pages/Drill'
import Wallet from './pages/Wallet'
import Listings from './pages/Listings'
import Token from './pages/Token'
import Edition from './components/Edition'
import { blockNum } from './lib/format'

const nav = [
  { to: '/', label: 'Desk' },
  { to: '/flight', label: 'Flight' },
  { to: '/events', label: 'Events' },
  { to: '/drill', label: 'Drill' },
  { to: '/wallet', label: 'Wallet' },
  { to: '/listings', label: 'Listings' },
]

export default function App() {
  const live = useLiveSource()
  const [sp, setSp] = useSearchParams()
  const edition = sp.get('edition'); const block = edition && /^\d+$/.test(edition) ? Number(edition) : null
  const set = useCallback((b: number | null) => { const n = new URLSearchParams(window.location.search); if (b == null) n.delete('edition'); else n.set('edition', String(b)); setSp(n) }, [setSp])
  const scrub = useMemo(() => ({ block, set }), [block, set])
  const loc = useLocation()
  const search = block != null ? `?edition=${block}` : ''
  return (
    <HeadContext.Provider value={live.head}>
      <CoarseHeadContext.Provider value={live.coarse}>
        <FlightContext.Provider value={live.flight}>
          <ScrubContext.Provider value={scrub}>
            <div className="mx-auto w-full max-w-[1320px] px-8">
              <Topline />
              <header className="text-center pt-[22px] pb-[10px] border-b border-ink">
                <div className="t-masthead text-ink">The Pink Sheet</div>
                <div className="t-label text-ink-2 mt-[10px] flex items-center justify-center gap-4"><span className="w-[120px] h-px bg-ink-2" />Stock token back office · Robinhood Chain Mainnet<span className="w-[120px] h-px bg-ink-2" /></div>
              </header>
              <div className="h-1 border-b border-ink" />
              <nav className="flex justify-center gap-[44px] border-b border-rule">
                {nav.map((n) => <NavLink key={n.to} to={{ pathname: n.to, search }} end className={({ isActive }) => `tab ${isActive ? 'tab-active' : ''}`}>{n.label}</NavLink>)}
                {loc.pathname.startsWith('/token/') && <span className="tab-marker" aria-current="page">Companies</span>}
              </nav>
              <main className="fade-in pt-8" key={loc.pathname}>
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
  )
}

/** The only subscriber to the one-second head context: the dateline and the status cluster. */
function Topline() {
  const live = useHead()
  const lag = live.head && live.finality ? live.head.number - live.finality.finalized : null
  return (
    <div className="sticky top-0 z-30 bg-paper h-10 border-b border-ink flex items-center justify-between gap-6 t-body text-ink-2 whitespace-nowrap">
      <span className="min-w-0">Robinhood Chain Mainnet · <Edition /></span>
      <span className="flex items-center gap-4 shrink-0">
        <span className="inline-flex items-center gap-2"><span className={`inline-block w-[6px] h-[6px] rounded-full ${live.connected ? 'bg-accent' : 'bg-red'}`} />{live.connected ? 'Live' : 'Reconnecting'}</span>
        <span>Head <span className="text-ink font-semibold">{blockNum(live.head?.number)}</span></span>
        {lag != null && <span>Final lag <span className="text-ink font-semibold">{blockNum(lag)}</span></span>}
        {live.head && !live.stockTokenApi && <span className="text-red">RPC fallback</span>}
      </span>
    </div>
  )
}

function Footer() {
  const { head } = useHead(); const { block } = useScrub()
  const n = block ?? head?.number
  return (
    <footer className="mt-9 mb-7 pt-2 border-t border-ink flex justify-between gap-6 t-small text-ink-2">
      <span>Robinhood Chain Mainnet · Powered by Quicknode: Stock Token API, Explorer API, core RPC · Read only, nothing here signs or sends.</span>
      <span className="whitespace-nowrap">Every figure is chain state at block {blockNum(n)}</span>
    </footer>
  )
}
