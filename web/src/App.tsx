import { useMemo, useState } from 'react'
import { Routes, Route, NavLink, useLocation } from 'react-router-dom'
import { LiveContext, ScrubContext, useLiveSource } from './lib/live'
import Desk from './pages/Desk'
import Flight from './pages/Flight'
import Events from './pages/Events'
import Drill from './pages/Drill'
import Wallet from './pages/Wallet'
import Scrubber from './components/Scrubber'
import { blockNum, ago } from './lib/format'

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
  const lag = live.head && live.finality ? live.head.number - live.finality.finalized : null
  return (
    <LiveContext.Provider value={live}>
      <ScrubContext.Provider value={scrub}>
        <div className="min-h-full flex flex-col">
          <header className="sticky top-0 z-30 border-b border-line bg-bg/75 backdrop-blur-xl">
            <div className="mx-auto max-w-[1480px] px-6 h-[64px] flex items-center gap-6">
              <div className="flex items-center gap-3 shrink-0">
                <div className="w-9 h-9 rounded-xl bg-accent text-black grid place-items-center font-display font-extrabold text-[17px]">N</div>
                <div className="leading-tight"><div className="font-display font-bold text-[15px]">Nottingham</div><div className="text-[11px] text-ink-3">Robinhood Chain back office</div></div>
              </div>
              <nav className="flex items-center gap-1 ml-2">
                {nav.map((n) => <NavLink key={n.to} to={n.to} end className={({ isActive }) => `tab ${isActive ? 'tab-active' : ''}`}>{n.label}</NavLink>)}
              </nav>
              <div className="ml-auto flex items-center gap-3">
                <div className="hidden lg:flex items-center gap-4 text-[11px] text-ink-3">
                  <span className="flex items-center gap-2"><span className={live.connected ? 'live-dot' : 'inline-block w-2 h-2 rounded-full bg-ink-4'} />{live.connected ? 'Live' : 'Reconnecting'}</span>
                  <span>Head <span className="num text-ink-2">{blockNum(live.head?.number)}</span>{live.head && <span className="text-ink-4"> · {ago(live.now - live.head.timestamp)}</span>}</span>
                  {lag != null && <span>Finality lag <span className="num text-ink-2">{blockNum(lag)}</span></span>}
                  <span className={live.stockTokenApi ? 'text-accent' : 'text-warn'}>{live.stockTokenApi ? 'Stock Token API' : 'RPC fallback'}</span>
                </div>
                <Scrubber />
              </div>
            </div>
          </header>
          <main className="flex-1 mx-auto w-full max-w-[1480px] px-6 py-6" key={loc.pathname}>
            <Routes>
              <Route path="/" element={<Desk />} />
              <Route path="/flight" element={<Flight />} />
              <Route path="/events" element={<Events />} />
              <Route path="/drill" element={<Drill />} />
              <Route path="/wallet" element={<Wallet />} />
            </Routes>
          </main>
          <footer className="mx-auto w-full max-w-[1480px] px-6 py-6 text-[11px] text-ink-4 flex items-center gap-4">
            <span>Robinhood Chain · chain 4663</span><span>Powered by Quicknode: Stock Token API, Explorer API, core RPC</span><span className="ml-auto">Read only. Nothing here signs or sends.</span>
          </footer>
        </div>
      </ScrubContext.Provider>
    </LiveContext.Provider>
  )
}
