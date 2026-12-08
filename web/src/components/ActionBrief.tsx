import { memo } from 'react'
import { Link } from 'react-router-dom'
import type { Action } from '../lib/api'
import { Brief } from './ui'
import { TickerLink } from './TokenMark'
import { dt, blockNum, actionVerb, impact } from '../lib/format'

/** A corporate action as a brief: "GOOGL reinvests a dividend, +0.053%" with the facts line under it.
 *  On a tear sheet the symbol is the page, so the verb starts the heading. */
export const ActionBrief = memo(function ActionBrief({ a, withSymbol = true }: { a: Action; withSymbol?: boolean }) {
  const neg = Number(a.ratio) < 1
  const verb = actionVerb(a.type, a.ratio).replace(/ of [+-][\d.]+%$/, '')
  return <Brief heading={<>{withSymbol && <><TickerLink plain symbol={a.symbol} /> </>}<Link to={`/events?s=${a.symbol}`} className="text-ink hover:no-underline">{withSymbol ? verb : verb.charAt(0).toUpperCase() + verb.slice(1)}, <span className={neg ? 'text-red' : 'text-accent'}>{impact(a.ratio)}</span></Link></>}
    line={<>{dt(a.effectiveAt)}{a.blockNumber ? <> · block <span className="text-ink">{blockNum(a.blockNumber)}</span></> : null} · multiplier {Number(a.oldMultiplier).toFixed(6)} → {Number(a.newMultiplier).toFixed(6)} · {a.typeSource === 'ROBINHOOD' ? 'Robinhood' : 'inferred'}</>} />
})
