// logo-check.ts <image url> [keep]: run a candidate mark through the server normaliser and report whether it is accepted.
import { normalise, fetchImage } from '../../server/modules/logos.js'
const url = process.argv[2]; const keep = process.argv[3] === 'keep'
// SVG is accepted only when the third argument is "svg" (the override list allows it; the ticker and favicon sources do not)
const buf = await fetchImage(url, process.argv.includes('svg'))
if (!buf) { console.log('fetch -> REJECTED (not an image, too large, or SVG from a non-override source)'); process.exit(0) }
console.log('bytes', buf.length)
const out = await normalise(buf, keep); console.log('normalise ->', out ? out.length : 'REJECTED')
