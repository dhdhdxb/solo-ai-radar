import { copyFile, mkdir, readdir, unlink } from "node:fs/promises";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { rowToSnapshot, rowToTool, toolValues } from "./rowMap";
import { nowIso } from "./time";
import type { CollectStatus, HeatSnapshot, Tool } from "./types";

function dataDir(): string {
  return process.env.DATA_DIR?.trim() || path.join(process.cwd(), "data");
}

export function sqlitePath(): string {
  return process.env.SQLITE_PATH?.trim() || path.join(dataDir(), "radar.sqlite");
}

function backupDir(): string {
  return path.join(dataDir(), "backups");
}

const SCHEMA = `
create table if not exists tools (
  id text primary key,
  name text not null,
  url text not null,
  source_url text not null,
  source text not null,
  license text not null,
  category text not null,
  summary text not null,
  use_case text not null default '',
  pricing text,
  pricing_kind text not null default 'freemium',
  is_free integer not null default 0,
  is_agent integer not null default 0,
  is_major_update integer not null default 0,
  is_must_see integer not null default 0,
  must_see_reason text not null default '',
  alternatives text,
  stars integer,
  heat real not null default 0,
  language text,
  meta text not null default '',
  published_at text,
  first_seen_at text not null,
  last_seen_at text not null,
  updated_at text not null,
  collected_at text not null,
  data_origin text not null,
  is_seed integer not null default 0,
  curated integer not null default 0,
  score_total real,
  score_value real,
  score_growth real,
  score_solo real,
  score_cross real,
  score_innovation real,
  score_price real,
  score_ease real,
  growth_velocity real,
  growth_basis text,
  sources_json text not null default '[]',
  editor_score_json text not null default '',
  tags_json text not null default '[]'
);
create table if not exists heat_snapshots (
  id integer primary key autoincrement,
  tool_id text not null,
  recorded_at text not null,
  platform text not null,
  raw_heat real not null,
  normalized_heat real not null,
  stars integer
);
create index if not exists heat_snapshots_tool_time on heat_snapshots (tool_id, recorded_at);
create table if not exists collect_runs (
  id integer primary key autoincrement,
  started_at text not null,
  finished_at text,
  status text not null,
  trigger text,
  added integer not null default 0,
  updated integer not null default 0,
  total integer not null default 0,
  sources_json text,
  errors_json text,
  message text
);
create table if not exists meta (
  key text primary key,
  value text not null
);
`;

const cache = globalThis as unknown as { radarSqlite?: DatabaseSync; radarSqlitePath?: string };

export async function backupDataStore(reason = "manual"): Promise<string[]> {
  await mkdir(backupDir(), { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const written: string[] = [];
  const jsonPath = path.join(dataDir(), "tools.json");
  try {
    const dest = path.join(backupDir(), `tools-${stamp}-${reason}.json`);
    await copyFile(jsonPath, dest);
    written.push(dest);
  } catch {
    // JSON may already have been copied.
  }
  try {
    const dest = path.join(backupDir(), `radar-${stamp}-${reason}.sqlite`);
    await copyFile(sqlitePath(), dest);
    written.push(dest);
  } catch {
    // SQLite file may not exist yet.
  }
  await pruneBackups(8);
  return written;
}

export async function pruneBackups(keep = 8): Promise<void> {
  const files = await listBackups();
  const extra = files.slice(0, Math.max(0, files.length - keep));
  for (const file of extra) {
    await unlink(path.join(backupDir(), file)).catch(() => undefined);
  }
}

export async function listBackups(): Promise<string[]> {
  try {
    return (await readdir(backupDir())).sort();
  } catch {
    return [];
  }
}

function openDb(): DatabaseSync {
  const file = sqlitePath();
  if (!cache.radarSqlite || cache.radarSqlitePath !== file) {
    cache.radarSqlite?.close();
    cache.radarSqlite = new DatabaseSync(file);
    cache.radarSqlitePath = file;
    cache.radarSqlite.exec("pragma journal_mode = WAL");
    cache.radarSqlite.exec("pragma foreign_keys = ON");
    cache.radarSqlite.exec(SCHEMA);
    const columns = cache.radarSqlite.prepare("pragma table_info(tools)").all() as Array<{ name: string }>;
    if (!columns.some((column) => column.name === "use_case")) {
      cache.radarSqlite.exec("alter table tools add column use_case text not null default ''");
    }
    if (!columns.some((column) => column.name === "sources_json")) {
      cache.radarSqlite.exec("alter table tools add column sources_json text not null default '[]'");
    }
    if (!columns.some((column) => column.name === "editor_score_json")) {
      cache.radarSqlite.exec("alter table tools add column editor_score_json text not null default ''");
    }
    if (!columns.some((column) => column.name === "tags_json")) {
      cache.radarSqlite.exec("alter table tools add column tags_json text not null default '[]'");
    }
    if (!columns.some((column) => column.name === "is_must_see")) {
      cache.radarSqlite.exec("alter table tools add column is_must_see integer not null default 0");
    }
    if (!columns.some((column) => column.name === "must_see_reason")) {
      cache.radarSqlite.exec("alter table tools add column must_see_reason text not null default ''");
    }
  }
  return cache.radarSqlite;
}

export async function ensureSqlite(): Promise<DatabaseSync> {
  await mkdir(dataDir(), { recursive: true });
  return openDb();
}

export async function sqliteCountTools(): Promise<number> {
  const db = await ensureSqlite();
  const row = db.prepare("select count(*) as count from tools").get() as { count: number };
  return Number(row.count ?? 0);
}

export async function sqliteLoadTools(): Promise<Tool[]> {
  const db = await ensureSqlite();
  const rows = db.prepare("select * from tools").all() as Record<string, unknown>[];
  return rows.map(rowToTool);
}

export async function sqliteLoadSnapshots(): Promise<HeatSnapshot[]> {
  const db = await ensureSqlite();
  const rows = db
    .prepare("select tool_id, recorded_at, platform, raw_heat, normalized_heat, stars from heat_snapshots")
    .all() as Record<string, unknown>[];
  return rows.map(rowToSnapshot);
}

export async function sqliteReplaceTools(tools: Tool[]): Promise<void> {
  const db = await ensureSqlite();
  const upsert = db.prepare(`
    insert into tools (
      id, name, url, source_url, source, license, category, summary, use_case, pricing, pricing_kind,
      is_free, is_agent, is_major_update, is_must_see, must_see_reason, alternatives, stars, heat, language, meta,
      published_at, first_seen_at, last_seen_at, updated_at, collected_at, data_origin,
      is_seed, curated, score_total, score_value, score_growth, score_solo, score_cross,
      score_innovation, score_price, score_ease, growth_velocity, growth_basis,
      sources_json, editor_score_json, tags_json
    ) values (
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?, ?, ?
    )
    on conflict(id) do update set
      name=excluded.name, url=excluded.url, source_url=excluded.source_url, source=excluded.source,
      license=excluded.license, category=excluded.category, summary=excluded.summary, use_case=excluded.use_case, pricing=excluded.pricing,
      pricing_kind=excluded.pricing_kind, is_free=excluded.is_free, is_agent=excluded.is_agent,
      is_major_update=excluded.is_major_update, is_must_see=excluded.is_must_see, must_see_reason=excluded.must_see_reason,
      alternatives=excluded.alternatives, stars=excluded.stars,
      heat=excluded.heat, language=excluded.language, meta=excluded.meta, published_at=excluded.published_at,
      first_seen_at=excluded.first_seen_at, last_seen_at=excluded.last_seen_at, updated_at=excluded.updated_at,
      collected_at=excluded.collected_at, data_origin=excluded.data_origin, is_seed=excluded.is_seed,
      curated=excluded.curated, score_total=excluded.score_total, score_value=excluded.score_value,
      score_growth=excluded.score_growth, score_solo=excluded.score_solo, score_cross=excluded.score_cross,
      score_innovation=excluded.score_innovation, score_price=excluded.score_price, score_ease=excluded.score_ease,
      growth_velocity=excluded.growth_velocity, growth_basis=excluded.growth_basis,
      sources_json=excluded.sources_json, editor_score_json=excluded.editor_score_json,
      tags_json=excluded.tags_json
  `);
  db.exec("begin");
  try {
    const keep = new Set(tools.map((tool) => tool.id));
    for (const tool of tools) upsert.run(...toolValues(tool));
    const existing = db.prepare("select id from tools").all() as Array<{ id: string }>;
    const remove = db.prepare("delete from tools where id = ?");
    for (const row of existing) {
      if (!keep.has(row.id)) remove.run(row.id);
    }
    db.exec("commit");
  } catch (error) {
    db.exec("rollback");
    throw error;
  }
}

export async function sqliteInsertSnapshots(snapshots: HeatSnapshot[]): Promise<void> {
  if (snapshots.length === 0) return;
  const db = await ensureSqlite();
  const insert = db.prepare(`
    insert into heat_snapshots (tool_id, recorded_at, platform, raw_heat, normalized_heat, stars)
    values (?, ?, ?, ?, ?, ?)
  `);
  db.exec("begin");
  try {
    for (const snap of snapshots) {
      insert.run(snap.toolId, snap.recordedAt, snap.platform, snap.rawHeat, snap.normalizedHeat, snap.stars);
    }
    db.exec("commit");
  } catch (error) {
    db.exec("rollback");
    throw error;
  }
}

export async function sqliteSaveRun(status: CollectStatus): Promise<void> {
  const db = await ensureSqlite();
  db.prepare(`
    insert into collect_runs (started_at, finished_at, status, trigger, added, updated, total, sources_json, errors_json, message)
    values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    status.startedAt ?? nowIso(),
    status.finishedAt,
    status.running ? "running" : "finished",
    status.trigger,
    status.added,
    status.updated,
    status.total,
    JSON.stringify(status.sources),
    JSON.stringify(
      Object.fromEntries(
        Object.entries(status.sources)
          .filter(([, item]) => !item.ok)
          .map(([key, item]) => [key, item.error]),
      ),
    ),
    status.message,
  );
}

export async function sqliteSetMeta(key: string, value: string): Promise<void> {
  const db = await ensureSqlite();
  db.prepare("insert into meta (key, value) values (?, ?) on conflict(key) do update set value = excluded.value").run(key, value);
}

export async function sqliteGetMeta(key: string): Promise<string | null> {
  const db = await ensureSqlite();
  const row = db.prepare("select value from meta where key = ?").get(key) as { value?: string } | undefined;
  return row?.value ?? null;
}

export async function sqliteQueryTools(sql: string, params: Array<string | number> = []): Promise<Tool[]> {
  const db = await ensureSqlite();
  const rows = db.prepare(sql).all(...params) as Record<string, unknown>[];
  return rows.map(rowToTool);
}

export async function sqliteCountSnapshots(): Promise<number> {
  const db = await ensureSqlite();
  const row = db.prepare("select count(*) as count from heat_snapshots").get() as { count: number };
  return Number(row.count ?? 0);
}

export async function sqliteCountRuns(): Promise<number> {
  const db = await ensureSqlite();
  const row = db.prepare("select count(*) as count from collect_runs").get() as { count: number };
  return Number(row.count ?? 0);
}
