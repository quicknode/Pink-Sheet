import { useState } from 'react'
import { getAddress } from 'viem'

/** Company logo for a stock token. Robinhood's own CDN and Trust Wallet both serve the Robinhood feather for every token,
 *  so the real company mark comes from ticker-keyed logo services, with the feather and then initials as fallbacks. */
const sources = (address: string, symbol: string) => {
  const t = encodeURIComponent(symbol)
  const out = [`https://financialmodelingprep.com/image-stock/${t}.png`, `https://assets.parqet.com/logos/symbol/${t}?format=png`]
  try { out.push(`https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/robinhoodchain/assets/${getAddress(address)}/logo.png`) } catch { /* bad address */ }
  return out
}
const hue = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h }

export default function TokenMark({ address, symbol, size = 28, className = '' }: { address: string; symbol: string; size?: number; className?: string }) {
  const [i, setI] = useState(0)
  const srcs = sources(address, symbol)
  const style = { width: size, height: size }
  if (i >= srcs.length) {
    return <span className={`inline-grid place-items-center rounded-full font-semibold text-black shrink-0 ${className}`} style={{ ...style, background: `hsl(${hue(symbol)} 70% 70%)`, fontSize: Math.max(9, size * 0.36) }}>{symbol.slice(0, 3)}</span>
  }
  // company marks are drawn for light backgrounds, so each sits on a white disc
  return <img src={srcs[i]} alt={symbol} width={size} height={size} loading="lazy" onError={() => setI(i + 1)} className={`rounded-full bg-white object-contain shrink-0 ${className}`} style={{ ...style, padding: Math.max(1, Math.round(size * 0.08)) }} />
}

export const TokenCell = ({ address, symbol, name, size = 26 }: { address: string; symbol: string; name?: string; size?: number }) => (
  <span className="inline-flex items-center gap-2.5 min-w-0">
    <TokenMark address={address} symbol={symbol} size={size} />
    <span className="flex flex-col leading-tight min-w-0">
      <span className="font-semibold text-[13px]">{symbol}</span>
      {name && <span className="text-[11px] text-ink-3 truncate max-w-[160px]">{name}</span>}
    </span>
  </span>
)
