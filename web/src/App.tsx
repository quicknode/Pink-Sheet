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
  { to: '/', label: 'Desk', icon: 'M4 5h16v3H4zM4 10h16v9H4z' },
  { to: '/flight', label: 'Flight', icon: 'M3 12h12l4-4M15 12l4 4' },
  { to: '/events', label: 'Events', icon: 'M5 4h14v16H5zM8 2v4M16 2v4M5 9h14' },
  { to: '/drill', label: 'Drill', icon: 'M12 3l9 16H3zM12 10v4M12 17v.5' },
  { to: '/wallet', label: 'Wallet', icon: 'M3 7h18v12H3zM15 12h3M3 7l2-3h12l2 3' },
]

export default function App() {
  const live = useLiveSource()
  const [block, setBlock] = useState<number | null>(null)
  const scrub = useMemo(() => ({ block, set: setBlock }), [block])
  const loc = useLocation()
  const title = nav.find((n) => n.to === loc.pathname)?.label ?? 'Nottingham'
  return (
    <LiveContext.Provider value={live}>
      <ScrubContext.Provider value={scrub}>
        <div className="h-full flex">
          <aside className="w-[232px] shrink-0 border-r border-line bg-panel flex flex-col">
            <div className="h-16 flex items-center gap-3 px-5 border-b border-line">
              <div className="w-8 h-8 rounded-xl bg-ink text-white grid place-items-center font-semibold">N</div>
              <div><div className="text-[14px] font-semibold leading-tight">Nottingham</div><div className="text-[11px] text-ink-3 leading-tight">Robinhood Chain back office</div></div>
            </div>
            <nav className="p-3 flex flex-col gap-0.5">
              {nav.map((n) => (
                <NavLink key={n.to} to={n.to} end className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-colors ${isActive ? 'bg-ink text-white' : 'text-ink-2 hover:bg-panel-2'}`}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={n.icon} /></svg>
                  {n.label}
                </NavLink>
              ))}
            </nav>
            <div className="mt-auto p-4 border-t border-line text-[11px] text-ink-3 flex flex-col gap-2">
              <div className="flex items-center gap-2"><span className={live.connected ? 'live-dot' : 'inline-block w-2 h-2 rounded-full bg-ink-4'} /> {live.connected ? 'Live' : 'Reconnecting'} · chain 4663</div>
              <div>Head <span className="num text-ink-2">{blockNum(live.head?.number)}</span>{live.head && <span> · {ago(live.now - live.head.timestamp)} ago</span>}</div>
              <div>Finalized <span className="num text-ink-2">{blockNum(live.finality?.finalized)}</span>{live.finality && live.head && <span> · {blockNum(live.head.number - live.finality.finalized)} behind</span>}</div>
              <div className={live.stockTokenApi ? 'text-up' : 'text-warn'}>{live.stockTokenApi ? 'Stock Token API on' : 'Stock Token API off · RPC fallback'}</div>
            </div>
          </aside>
          <div className="flex-1 min-w-0 flex flex-col">
            <header className="h-16 shrink-0 border-b border-line bg-panel/80 backdrop-blur flex items-center gap-4 px-6">
              <h1 className="text-[16px] font-semibold">{title}</h1>
              <div className="ml-auto"><Scrubber /></div>
            </header>
            <main className="flex-1 overflow-auto p-6">
              <Routes>
                <Route path="/" element={<Desk />} />
                <Route path="/flight" element={<Flight />} />
                <Route path="/events" element={<Events />} />
                <Route path="/drill" element={<Drill />} />
                <Route path="/wallet" element={<Wallet />} />
              </Routes>
            </main>
          </div>
        </div>
      </ScrubContext.Provider>
    </LiveContext.Provider>
  )
}
