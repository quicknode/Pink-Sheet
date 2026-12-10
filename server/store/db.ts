import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { config } from '../config.js'

mkdirSync(dirname(config.dbPath), { recursive: true })
export const db = new DatabaseSync(config.dbPath)
db.exec('pragma journal_mode = wal')
// incremental auto-vacuum lets the hourly prune give pages back to the OS; switching it on needs one full VACUUM
{
  const mode = (db.prepare('pragma auto_vacuum').get() as any)?.auto_vacuum as number
  if (mode !== 2) {
    const t0 = Date.now()
    db.exec('pragma auto_vacuum = incremental; vacuum;')
    console.log(`db: enabled incremental auto_vacuum (one-time VACUUM took ${((Date.now() - t0) / 1000).toFixed(1)} s)`)
  }
}
db.exec(`
  create table if not exists transfers (
    txHash text not null, logIndex integer not null, block integer not null, ts integer not null,
    token text not null, symbol text not null, fromAddr text not null, toAddr text not null,
    raw text not null, shares real not null, usd real, primary key (txHash, logIndex)
  );
  create index if not exists transfers_block on transfers(block);
  create index if not exists transfers_from on transfers(fromAddr);
  create index if not exists transfers_to on transfers(toAddr);
  create table if not exists actions (
    token text not null, symbol text not null, effectiveAt integer not null, block integer,
    oldMultiplier text, newMultiplier text, ratio text, type text, typeSource text, scheduled integer not null default 0,
    primary key (token, effectiveAt)
  );
  create table if not exists drills (
    id integer primary key autoincrement, createdAt integer not null, scenario text not null, protocol text not null, target text not null,
    block integer not null, summary text not null, result text not null
  );
  create table if not exists meta (k text primary key, v text);
  create table if not exists tags (ts integer primary key, head integer not null, safe integer not null, finalized integer not null);
`)

export const meta = {
  get: (k: string): string | undefined => (db.prepare('select v from meta where k = ?').get(k) as any)?.v,
  set: (k: string, v: string) => db.prepare('insert into meta(k, v) values(?, ?) on conflict(k) do update set v = excluded.v').run(k, v),
}

/** Run `fn` inside one transaction. Any throw rolls the transaction back and is rethrown, so a bad row can never leave
 *  the connection stuck mid-transaction (which would make every later `begin` fail and stall the collector for good). */
export function withTransaction<T>(fn: () => T): T {
  db.exec('begin')
  try { const out = fn(); db.exec('commit'); return out }
  catch (e) {
    try { db.exec('rollback') } catch (re) { console.error('rollback failed', (re as Error).message) }
    throw e
  }
}
