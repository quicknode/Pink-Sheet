import { useState } from 'react'
import { getAddress } from 'viem'

/** Company logo for a stock token, printed in ink on the paper. Robinhood's own CDN and Trust Wallet both serve the
 *  Robinhood feather for every token, so the real company mark comes from ticker-keyed logo services, then initials. */
const sources = (address: string, symbol: string) => {
  const t = encodeURIComponent(symbol)
  const out = [`https://financialmodelingprep.com/image-stock/${t}.png`, `https://assets.parqet.com/logos/symbol/${t}?format=png`]
  try { out.push(`https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/robinhoodchain/assets/${getAddress(address)}/logo.png`) } catch { /* bad address */ }
  return out
}

export default function TokenMark({ address, symbol, size = 26, className = '' }: { address: string; symbol: string; size?: number; className?: string }) {
  const [i, setI] = useState(0)
  const srcs = sources(address, symbol)
  if (i >= srcs.length) {
    return <span className={`inline-grid place-items-center border-[1.5px] border-ink font-typed font-bold text-ink shrink-0 ${className}`} style={{ width: size, height: size, fontSize: Math.max(8, size * 0.34) }}>{symbol.slice(0, 3)}</span>
  }
  return <img src={srcs[i]} alt={symbol} width={size} height={size} loading="lazy" onError={() => setI(i + 1)} className={`mark shrink-0 ${className}`} style={{ width: size, height: size }} />
}

export const TokenCell = ({ address, symbol, name, size = 24 }: { address: string; symbol: string; name?: string; size?: number }) => (
  <span className="inline-flex items-center gap-2.5 min-w-0">
    <TokenMark address={address} symbol={symbol} size={size} />
    <span className="flex flex-col leading-tight min-w-0">
      <span className="font-typed font-bold text-[12.5px]">{symbol}</span>
      {name && <span className="font-form text-[11px] text-form truncate max-w-[170px]">{name}</span>}
    </span>
  </span>
)
