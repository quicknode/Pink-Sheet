// Create the Nottingham Stream through the Quicknode Streams REST API.
//   QN_API_KEY=... STREAMS_WEBHOOK_URL=https://your-host/webhooks/streams node scripts/create-stream.mjs [start_block]
import fs from 'node:fs'
const key = process.env.QN_API_KEY; const url = process.env.STREAMS_WEBHOOK_URL
if (!key || !url) { console.error('QN_API_KEY and STREAMS_WEBHOOK_URL are required'); process.exit(1) }
const filter = fs.readFileSync(new URL('./streams-filter.js', import.meta.url), 'utf8')
const body = {
  name: 'nottingham-robinhood-stock-tokens',
  network: 'robinhood-mainnet',
  dataset: 'logs',
  filter_function: Buffer.from(filter).toString('base64'),
  region: 'usa_east',
  start_range: process.argv[2] ? Number(process.argv[2]) : -1,
  dataset_batch_size: 1,
  include_stream_metadata: 'body',
  destination: 'webhook',
  fix_block_reorgs: 0,
  keep_distance_from_tip: 0,
  status: 'active',
  destination_attributes: { url, compression: 'none', headers: { 'content-type': 'application/json', 'x-nottingham-secret': process.env.STREAMS_SECRET ?? '' }, max_retry: 3, retry_interval_sec: 1, post_timeout_sec: 10 },
}
const r = await fetch('https://api.quicknode.com/streams/rest/v1/streams', { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json', 'x-api-key': key }, body: JSON.stringify(body) })
console.log(r.status, await r.text())
