// logo-check.ts <image url> [keep]: run a candidate mark through the server normaliser and report whether it is accepted.
import { normalise } from '../../server/modules/logos.js'
const url = process.argv[2]; const keep = process.argv[3] === 'keep'
const r = await fetch(url, { signal: AbortSignal.timeout(12000), headers: { accept: 'image/*', 'user-agent': 'PinkSheet/1.0 (company mark fetch)' } })
console.log('status', r.status, r.headers.get('content-type'))
const buf = Buffer.from(await r.arrayBuffer()); console.log('bytes', buf.length)
const out = await normalise(buf, keep); console.log('normalise ->', out ? out.length : 'REJECTED')
