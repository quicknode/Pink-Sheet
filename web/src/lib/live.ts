import { createContext, useContext, useEffect, useState } from 'react'
import type { Head, Finality, Flight } from './api'

export type Live = { head: Head | null; finality: Finality | null; flight: Flight | null; stockTokenApi: boolean; connected: boolean; now: number }
export const LiveContext = createContext<Live>({ head: null, finality: null, flight: null, stockTokenApi: false, connected: false, now: Date.now() / 1000 })
export const useLive = () => useContext(LiveContext)

export function useLiveSource(): Live {
  const [s, set] = useState<Live>({ head: null, finality: null, flight: null, stockTokenApi: false, connected: false, now: Date.now() / 1000 })
  useEffect(() => {
    const es = new EventSource('/api/stream')
    es.addEventListener('hello', (e) => { const d = JSON.parse((e as MessageEvent).data); set((p) => ({ ...p, head: d.head, finality: d.finality, stockTokenApi: d.stockTokenApi, connected: true })) })
    es.addEventListener('head', (e) => { const d = JSON.parse((e as MessageEvent).data); set((p) => ({ ...p, head: d.head, finality: d.finality, connected: true })) })
    es.addEventListener('flight', (e) => { const d = JSON.parse((e as MessageEvent).data); set((p) => ({ ...p, flight: d })) })
    es.onerror = () => set((p) => ({ ...p, connected: false }))
    const iv = setInterval(() => set((p) => ({ ...p, now: Date.now() / 1000 })), 1000)
    return () => { es.close(); clearInterval(iv) }
  }, [])
  return s
}

/** Block scrubber: null means live. */
export type Scrub = { block: number | null; set: (b: number | null) => void }
export const ScrubContext = createContext<Scrub>({ block: null, set: () => {} })
export const useScrub = () => useContext(ScrubContext)
export const blockParam = (b: number | null) => (b == null ? '' : `?block=${b}`)
