// Quicknode Streams filter for Nottingham. Dataset: logs. Keeps stock token Transfer logs and Morpho Blue CreateMarket/Borrow logs.
// Paste into the Stream's filter, or let scripts/create-stream.mjs upload it.
function main(stream) {
  const MORPHO = '0x9d53d5e3bd5e8d4cbfa6db1ca238aea02e651010'
  const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
  const CREATE = '0xac4b2400f169220b0c0afdde7a0b32e775ba727ea1cb30b35f935cdaab8683ac'
  const BORROW = '0x570954540bed6b1304a87dfe815a5eda4a648f7097a16240dcd85c9b5fd42a43'
  // Robinhood stock tokens are BeaconProxies of one implementation; the list is refreshed by the server, so here keep every Transfer
  // whose emitter is a stock token by name prefix check is impossible on logs alone: keep all Transfers and let the server drop non-stock ones.
  const data = stream.data
  const blocks = Array.isArray(data) ? data : [data]
  const out = []
  for (const b of blocks) {
    const logs = Array.isArray(b) ? b : (b.logs || b.receipts?.flatMap((r) => r.logs || []) || [])
    for (const l of logs) {
      const t0 = l.topics && l.topics[0]
      if (!t0) continue
      if (t0 === TRANSFER && l.topics.length === 3) out.push(l)
      else if ((t0 === CREATE || t0 === BORROW) && (l.address || '').toLowerCase() === MORPHO) out.push(l)
    }
  }
  return out.length ? { logs: out } : null
}
