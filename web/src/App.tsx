import { useMemo, useState } from 'react'
import { Routes, Route, NavLink, useLocation } from 'react-router-dom'
import { LiveContext, ScrubContext, useLiveSource } from './lib/live'
import Desk from './pages/Desk'
import Flight from './pages/Flight'
import Events from './pages/Events'
import Drill from './pages/Drill'
import Wallet from './pages/Wallet'
import Scrubber from './components/Scrubber'
import { Stamp } from './components/ui'
import { blockNum, ago } from './lib/format'

const nav = [
  { to: '/', label: 'Desk', form: 'N-1' },
  { to: '/flight', label: 'Flight', form: 'N-2' },
  { to: '/events', label: 'Events', form: 'N-3' },
  { to: '/drill', label: 'Drill', form: 'N-4' },
  { to: '/wallet', label: 'Wallet', form: 'N-5' },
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
        <Filters />
        <div className="min-h-full flex flex-col">
          <header className="sticky top-0 z-30 bg-desk/95 backdrop-blur-sm">
            <div className="mx-auto max-w-[1440px] px-6 pt-4">
              <div className="flex items-center justify-between gap-6 pb-3">
                {/* file label sticker */}
                <div className="bg-paper px-4 py-2 border-y-[3px] border-red shadow-sm -rotate-[0.4deg]">
                  <div className="font-typed font-bold uppercase tracking-[.22em] text-[15px] leading-none">Nottingham</div>
                  <div className="label mt-1.5 !text-[9.5px]">Stock token back office · Robinhood Chain</div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="hidden lg:flex items-center gap-3 font-typed text-[11.5px] text-paper/85">
                    <span>Head <b className="text-paper">{blockNum(live.head?.number)}</b>{live.head && <span className="text-paper/60"> · {ago(live.now - live.head.timestamp)} ago</span>}</span>
                    {lag != null && <span>Final lag <b className="text-paper">{blockNum(lag)}</b></span>}
                    <span className="text-paper/60">{live.stockTokenApi ? 'Stock Token API' : 'RPC fallback'}</span>
                    <span className="bg-paper px-1.5 py-1 rounded-[2px]"><Stamp tone={live.connected ? 'green' : 'red'} size="sm" seed="live">{live.connected ? 'Live' : 'Offline'}</Stamp></span>
                  </div>
                  <div className="bg-paper px-1.5 py-1 rounded-[2px]"><Scrubber /></div>
                </div>
              </div>
              <nav className="flex items-end pl-6">
                {nav.map((n) => <NavLink key={n.to} to={n.to} end className={({ isActive }) => `tab ${isActive ? 'tab-active' : ''}`}>{n.label}<span className="ml-2 opacity-50 tracking-normal">{n.form}</span></NavLink>)}
              </nav>
            </div>
          </header>
          <main className="flex-1 mx-auto w-full max-w-[1440px] px-6">
            <div className="folder px-6 pt-6 pb-8 min-h-[70vh]">
              <div className="sheet px-9 py-8" key={loc.pathname}>
                <Routes>
                  <Route path="/" element={<Desk />} />
                  <Route path="/flight" element={<Flight />} />
                  <Route path="/events" element={<Events />} />
                  <Route path="/drill" element={<Drill />} />
                  <Route path="/wallet" element={<Wallet />} />
                </Routes>
                <footer className="mt-10 pt-3 border-t border-rule flex items-center gap-5 label !text-[9.5px] !font-normal">
                  <span>Form {nav.find((n) => n.to === loc.pathname)?.form ?? 'N'} (rev. 12/26)</span><span>Powered by Quicknode: Stock Token API, Explorer API, core RPC</span><span className="ml-auto">Read only. Nothing here signs or sends.</span>
                </footer>
              </div>
            </div>
            <div className="h-10" />
          </main>
        </div>
      </ScrubContext.Provider>
    </LiveContext.Provider>
  )
}

/** SVG filters: eroded rubber-stamp ink and a pencil wobble for plotted lines. */
const Filters = () => (
  <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
    <defs>
      <filter id="stamp-ink" x="-5%" y="-10%" width="110%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency="1.3" numOctaves="2" seed="5" result="n" />
        <feColorMatrix in="n" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1.5 0.05" result="a" />
        <feComposite in="SourceGraphic" in2="a" operator="in" />
      </filter>
      <filter id="pencil">
        <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed="7" result="t" />
        <feDisplacementMap in="SourceGraphic" in2="t" scale="2.4" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </defs>
  </svg>
)
