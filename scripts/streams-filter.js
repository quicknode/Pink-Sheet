// Quicknode Streams filter for Pink Sheet. Dataset: logs (payload is nested: blocks -> transactions -> logs).
// Keeps every ERC-20 Transfer log (the server drops non-stock-token emitters) and Morpho Blue CreateMarket / Borrow logs.
function main(stream) {
  const MORPHO = '0x9d53d5e3bd5e8d4cbfa6db1ca238aea02e651010'
  const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
  const CREATE = '0xac4b2400f169220b0c0afdde7a0b32e775ba727ea1cb30b35f935cdaab8683ac'
  const BORROW = '0x570954540bed6b1304a87dfe815a5eda4a648f7097a16240dcd85c9b5fd42a43'
  const out = []
  // every log carries its block's timestamp so the server never has to read a header for a delivery
  const visit = (x, ts) => {
    if (Array.isArray(x)) { for (const y of x) visit(y, ts); return }
    if (!x || typeof x !== 'object') return
    if (x.timestamp != null && x.number != null) ts = x.timestamp   // a block header
    if (Array.isArray(x.topics)) {
      const t0 = x.topics[0]
      const keep = (t0 === TRANSFER && x.topics.length === 3) || ((t0 === CREATE || t0 === BORROW) && String(x.address || '').toLowerCase() === MORPHO)
      if (keep) out.push(x.blockTimestamp != null ? x : { ...x, blockTimestamp: ts })
      return
    }
    if (x.logs) visit(x.logs, ts)
    if (x.transactions) visit(x.transactions, ts)
  }
  visit(stream.data, undefined)
  return out.length ? { logs: out } : null
}
