import { useMemo } from 'react'
import type { SeriesPoint } from '../lib/api'
import { LineChart, LiveValue, PullFigures, type PullItem } from './ui'
import { num, timeOnly } from '../lib/format'

/** The transfer-flow block under a section header: the per-minute chart, its caption, and a ruled row of pull figures.
 *  The first two figures (transfers per 15 minutes with its delta, the peak minute) come from the series; the caller adds two. */
export function Flow({ series, priced, format, caption, extra }: { series: SeriesPoint[]; priced: boolean; format: (v: number) => string; caption: string; extra: PullItem[] }) {
  const points = useMemo(() => series.map((p) => ({ t: p.t, v: priced ? p.usd : p.count, n: p.count })), [series, priced])
  const last15 = series.slice(-15).reduce((a, p) => a + p.count, 0), prev15 = series.slice(-30, -15).reduce((a, p) => a + p.count, 0)
  const delta = prev15 ? Math.round(((last15 - prev15) / prev15) * 100) : null
  const peakV = Math.max(0, ...points.map((p) => p.v)); const peakP = points.find((p) => p.v === peakV)
  return <>
    <LineChart points={points} h={230} format={format} />
    <p className="t-caption text-ink-2 mt-2">{caption}{peakP && peakV > 0 ? ` Peak of ${format(peakV)} at ${timeOnly(peakP.t)}.` : ''} Source: Quicknode Stock Token API and core RPC.</p>
    <PullFigures className="mt-[18px]" items={[
      { label: 'Transfers / 15 min', value: <LiveValue>{num(last15, 0)}</LiveValue>, delta: delta != null ? <span className={delta >= 0 ? 'text-accent' : 'text-red'}>{delta >= 0 ? '+' : ''}{delta}%</span> : undefined },
      { label: 'Peak minute', value: <LiveValue>{format(peakV)}</LiveValue> },
      ...extra,
    ]} />
  </>
}
