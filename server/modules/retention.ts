/**
 * Retention: the transfers table grows by roughly a million rows a day, so rows older than RETENTION_DAYS are pruned
 * every hour, in small batches so the event loop never stalls. Drill results age out on the same schedule. Finality tags are sampled once a minute into `tags`
 * (pruned on the same schedule) so a past edition can report the lag that was true at its block.
 */
import { statSync } from 'node:fs'
import { db } from '../store/db.js'
import { config } from '../config.js'
import { latestHead, finalityTags } from '../rpc/client.js'

const BATCH = 20_000
let last: { at: number; deleted: number; tagsDeleted: number; drillsDeleted: number; bytesBefore: number; bytesAfter: number; ms: number } | null = null

const fileBytes = () => { let n = 0; for (const f of [config.dbPath, `${config.dbPath}-wal`]) { try { n += statSync(f).size } catch { /* no file */ } } return n }
export const dbBytes = fileBytes

/** Delete transfers and tag samples older than the retention window, then give the freed pages back to the OS. */
export async function prune() {
  const t0 = Date.now(); const before = fileBytes()
  const cutoff = Math.floor(Date.now() / 1000) - config.retentionDays * 86_400
  // never touch the in-flight window: only rows at or below the finalized tag are candidates
  const fin = finalityTags()?.finalized ?? 0
  const del = db.prepare('delete from transfers where rowid in (select rowid from transfers where ts < ? and block <= ? limit ?)')
  let deleted = 0
  // one batch per turn of the event loop, so requests and the head stream keep flowing during a large prune
  for (;;) { const r = del.run(cutoff, fin, BATCH); deleted += Number(r.changes); if (Number(r.changes) < BATCH) break; await new Promise((r) => setImmediate(r)) }
  const tagsDeleted = Number(db.prepare('delete from tags where ts < ?').run(cutoff).changes)
  const drillsDeleted = Number(db.prepare('delete from drills where createdAt < ?').run(cutoff * 1000).changes)
  db.exec('pragma incremental_vacuum; pragma wal_checkpoint(TRUNCATE);')
  last = { at: Date.now(), deleted, tagsDeleted, drillsDeleted, bytesBefore: before, bytesAfter: fileBytes(), ms: Date.now() - t0 }
  console.log(`retention: pruned ${deleted} transfers, ${tagsDeleted} tag samples and ${drillsDeleted} drills older than ${config.retentionDays} d in ${last.ms} ms; db ${(before / 1e6).toFixed(0)} MB -> ${(last.bytesAfter / 1e6).toFixed(0)} MB`)
  return last
}

const insTag = db.prepare('insert or replace into tags(ts, head, safe, finalized) values (?,?,?,?)')
function sampleTags() {
  const h = latestHead(); const t = finalityTags(); if (!h || !t) return
  try { insTag.run(Math.floor(Date.now() / 1000), h.number, t.safe, t.finalized) }
  catch (e) { console.error('tags sample skipped', (e as Error).message) } // a busy database (another instance vacuuming) must not take the process down
}

/** The lag that was true at a moment: the nearest sample at or before `ts`, if one exists within 10 minutes of it. */
export function lagAt(ts: number): { blocks: number; sampledAt: number; available: boolean } {
  const r = db.prepare('select ts, head, finalized from tags where ts <= ? order by ts desc limit 1').get(ts) as { ts: number; head: number; finalized: number } | undefined
  if (!r || ts - r.ts > 600) return { blocks: 0, sampledAt: r?.ts ?? 0, available: false }
  return { blocks: r.head - r.finalized, sampledAt: r.ts, available: true }
}

export function startRetention() {
  const safe = () => { prune().catch((e) => console.error('retention', (e as Error).message)) }
  setTimeout(safe, 5_000); setInterval(safe, 3_600_000)
  setInterval(sampleTags, 60_000)
}
export const retentionInfo = () => ({ days: config.retentionDays, lastPrune: last })
