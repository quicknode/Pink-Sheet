// logo-tile.ts <SYMBOL...>: tile cached marks from data/logos on salmon for a close look (writes data/logos/_tile.png)
import sharp from 'sharp'
const syms = process.argv.slice(2)
const tiles = await Promise.all(syms.map(async (s) => ({ input: await sharp(`data/logos/${s}.png`).resize(96, 96, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer() })))
await sharp({ create: { width: 104 * syms.length, height: 104, channels: 4, background: { r: 255, g: 241, b: 229, alpha: 1 } } }).composite(tiles.map((t, i) => ({ ...t, left: 4 + i * 104, top: 4 }))).png().toFile('data/logos/_tile.png')
console.log(syms.join('  '))
