import { useEffect, useRef, useState } from 'react'
import { api } from './api'

/** Fetch JSON from the API; refetch when `key` changes or every `every` ms (0 = never). */
export function useFetch<T>(path: string | null, every = 0, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(!!path)
  const [gen, setGen] = useState(0)
  const alive = useRef(true); const last = useRef<string | null>(null)
  useEffect(() => {
    alive.current = true; last.current = null
    if (!path) { setData(null); setLoading(false); return }
    let t: ReturnType<typeof setTimeout>
    const run = async () => {
      // a poll that returns the same payload must not re-render anything
      try { const d = await api<T>(path); const j = JSON.stringify(d); if (alive.current && j !== last.current) { last.current = j; setData(d); setError(null) } else if (alive.current) setError(null) }
      catch (e) { if (alive.current) setError((e as Error).message) }
      finally { if (alive.current) setLoading(false); if (every && alive.current) t = setTimeout(run, every) }
    }
    setLoading(true); run()
    return () => { alive.current = false; clearTimeout(t) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, every, gen, ...deps])
  return { data, error, loading, setData, reload: () => setGen((g) => g + 1) }
}
