import { DatabaseSync } from 'node:sqlite'
import { existsSync } from 'node:fs'
import { config } from '../config.js'

// one-time migration from the app's old name: copy the old database (including its WAL) into the new file
if (!existsSync(config.dbPath) && config.dbPath === 'pinksheet.db' && existsSync('nottingham.db')) {
  const old = new DatabaseSync('nottingham.db'); old.exec(`vacuum into '${config.dbPath}'`); old.close()
  console.log('migrated nottingham.db -> pinksheet.db')
}
export const db = new DatabaseSync(config.dbPath)
db.exec(`
  pragma journal_mode = wal;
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
`)

export const meta = {
  get: (k: string): string | undefined => (db.prepare('select v from meta where k = ?').get(k) as any)?.v,
  set: (k: string, v: string) => db.prepare('insert into meta(k, v) values(?, ?) on conflict(k) do update set v = excluded.v').run(k, v),
}
