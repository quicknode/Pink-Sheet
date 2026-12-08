import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { Head, Finality, Flight } from './api'

/** Head context: updated at most once a second. Only the header subscribes to it. */
export type HeadState = { head: Head | null; finality: Finality | null; stockTokenApi: boolean; connected: boolean }
const empty: HeadState = { head: null, finality: null, stockTokenApi: false, connected: false }
export const HeadContext = createContext<HeadState>(empty)
/** Coarse head context: the same data, updated at most every 15 seconds. Pages subscribe to this one. */
export const CoarseHeadContext = createContext<HeadState>(empty)
/** Flight context: the in-flight set, pushed by the server only when the count changes. */
export const FlightContext = createContext<Flight | null>(null)
export const useHead = () => useContext(HeadContext)
export const useCoarseHead = () => useContext(CoarseHeadContext)
export const useFlight = () => useContext(FlightContext)

export function useLiveSource(): { head: HeadState; coarse: HeadState; flight: Flight | null } {
  const [head, setHead] = useState<HeadState>(empty)
  const [coarse, setCoarse] = useState<HeadState>(empty)
  const [flight, setFlight] = useState<Flight | null>(null)
  const latest = useRef<HeadState>(empty)
  useEffect(() => {
    const es = new EventSource('/api/stream')
    const commit = (s: HeadState) => { latest.current = s; setHead(s) }
    let pending: { head: Head; finality: Finality } | null = null; let flush: ReturnType<typeof setTimeout> | null = null
    es.addEventListener('hello', (e) => { const d = JSON.parse((e as MessageEvent).data); const s = { head: d.head, finality: d.finality, stockTokenApi: d.stockTokenApi, connected: true }; commit(s); setCoarse(s) })
    es.addEventListener('head', (e) => {
      pending = JSON.parse((e as MessageEvent).data)
      if (!flush) flush = setTimeout(() => { flush = null; if (pending) commit({ ...latest.current, head: pending.head, finality: pending.finality, connected: true }) }, 1000)
    })
    es.addEventListener('flight', (e) => setFlight(JSON.parse((e as MessageEvent).data)))
    es.onerror = () => commit({ ...latest.current, connected: false })
    const coarseTimer = setInterval(() => setCoarse(latest.current), 15000)
    return () => { es.close(); clearInterval(coarseTimer); if (flush) clearTimeout(flush) }
  }, [])
  return { head, coarse, flight }
}

/** Shared clock. One interval per cadence; a component re-renders only at the cadence it asks for.
 *  Countdowns use 1000, tables and age cells use 15000. */
const timers = new Map<number, { subs: Set<(t: number) => void>; id: ReturnType<typeof setInterval> }>()
export function useNow(intervalMs = 1000) {
  const [now, set] = useState(() => Date.now() / 1000)
  useEffect(() => {
    let e = timers.get(intervalMs)
    if (!e) { const entry = { subs: new Set<(t: number) => void>(), id: setInterval(() => { const t = Date.now() / 1000; entry.subs.forEach((f) => f(t)) }, intervalMs) }; e = entry; timers.set(intervalMs, e) }
    e.subs.add(set)
    return () => { e!.subs.delete(set); if (e!.subs.size === 0) { clearInterval(e!.id); timers.delete(intervalMs) } }
  }, [intervalMs])
  return now
}

/** Block scrubber: null means live. */
export type Scrub = { block: number | null; set: (b: number | null) => void }
export const ScrubContext = createContext<Scrub>({ block: null, set: () => {} })
export const useScrub = () => useContext(ScrubContext)
export const blockParam = (b: number | null) => (b == null ? '' : `?block=${b}`)

/** Media query hook for the one responsive breakpoint (five feed columns from 1366px). */
export function useWide(query = '(min-width: 1366px)') {
  const [m, set] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches)
  useEffect(() => { const mq = window.matchMedia(query); const f = () => set(mq.matches); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f) }, [query])
  return m
}
