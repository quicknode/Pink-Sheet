import { useMemo, useState } from 'react'
import { Routes, Route, NavLink, useLocation } from 'react-router-dom'
import { HeadContext, CoarseHeadContext, FlightContext, ScrubContext, useLiveSource, useHead } from './lib/live'
import Desk from './pages/Desk'
import Flight from './pages/Flight'
import Events from './pages/Events'
import Drill from './pages/Drill'
import Wallet from './pages/Wallet'
import Scrubber from './components/Scrubber'
import { blockNum } from './lib/format'

const nav = [
  { to: '/', label: 'Desk' },
  { to: '/flight', label: 'Flight' },
  { to: '/events', label: 'Events' },
  { to: '/drill', label: 'Drill' },
  { to: '/wallet', label: 'Wallet' },
]

export default function App() {
  const live = useLiveSource()
  const [block, setBlock] = useState<number | null>(null)
  const scrub = useMemo(() => ({ block, set: setBlock }), [block])
  const loc = useLocation()
  return (
    <HeadContext.Provider value={live.head}>
      <CoarseHeadContext.Provider value={live.coarse}>
        <FlightContext.Provider value={live.flight}>
          <ScrubContext.Provider value={scrub}>
            <header className="sticky top-0 z-30 bg-paper border-b border-rule">
              <div className="mx-auto max-w-[1280px] px-8 min-[1366px]:px-10 h-14 flex items-center gap-12">
                <div className="flex items-baseline gap-3 shrink-0"><span className="t-label text-ink">Nottingham</span><span className="t-small text-ink-2">Stock token back office</span></div>
                <nav className="flex items-center gap-6 h-14">
                  {nav.map((n) => <NavLink key={n.to} to={n.to} end className={({ isActive }) => `tab ${isActive ? 'tab-active' : ''}`}>{n.label}</NavLink>)}
                </nav>
                <div className="ml-auto flex items-center gap-4">
                  <Status />
                  <Scrubber />
                </div>
              </div>
            </header>
            <main className="mx-auto w-full max-w-[1280px] px-8 min-[1366px]:px-10 pt-8">
              <div className="fade-in" key={loc.pathname}>
                <Routes>
                  <Route path="/" element={<Desk />} />
                  <Route path="/flight" element={<Flight />} />
                  <Route path="/events" element={<Events />} />
                  <Route path="/drill" element={<Drill />} />
                  <Route path="/wallet" element={<Wallet />} />
                </Routes>
              </div>
              <footer className="mt-16 pb-12 t-small text-ink-2">Robinhood Chain 4663 · Quicknode Stock Token API, Explorer API, core RPC · Read only, nothing here signs or sends.</footer>
            </main>
          </ScrubContext.Provider>
        </FlightContext.Provider>
      </CoarseHeadContext.Provider>
    </HeadContext.Provider>
  )
}

/** The only subscriber to the one-second head context. */
function Status() {
  const live = useHead()
  const lag = live.head && live.finality ? live.head.number - live.finality.finalized : null
  return (
    <div className="hidden lg:flex items-center gap-4 t-small text-ink-2">
      <span className="inline-flex items-center gap-2"><span className={`inline-block w-1.5 h-1.5 rounded-full ${live.connected ? 'bg-green' : 'bg-red'}`} />{live.connected ? 'Live' : 'Reconnecting'}</span>
      <span>Head <span className="text-ink">{blockNum(live.head?.number)}</span></span>
      {lag != null && <span>Final lag <span className="text-ink">{blockNum(lag)}</span></span>}
      {!live.stockTokenApi && <span className="text-red">RPC fallback</span>}
    </div>
  )
}
