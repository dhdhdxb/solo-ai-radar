import { readFile } from "node:fs/promises";
import path from "node:path";
import { sql, sqlExec } from "./db";
import { rowToSnapshot, rowToTool, toolValues } from "./rowMap";
import { nowIso } from "./time";
import type { CollectStatus, HeatSnapshot, Tool } from "./types";

const cache = globalThis as unknown as { radarPgReady?: Promise<void> };

export async function ensurePostgres(): Promise<void> {
  cache.radarPgReady ??= (async () => {
    const migration = await readFile(path.join(process.cwd(), "migrations/002_radar_v2.sql"), "utf8");
    await sqlExec(migration);
    await sqlExec("alter table tools add column if not exists use_case text not null default ''");
    await sqlExec(await readFile(path.join(process.cwd(), "migrations/004_sources.sql"), "utf8"));
    await sqlExec("alter table tools add column if not exists tags_json text not null default '[]'");
    await sqlExec("alter table tools add column if not exists is_must_see integer not null default 0");
    await sqlExec("alter table tools add column if not exists must_see_reason text not null default ''");
    await sqlExec(`
      create table if not exists radar_store (
        id text primary key,
        payload jsonb not null,
        updated_at timestamptz not null default now()
      )
    `);
  })().catch((error: unknown) => {
    cache.radarPgReady = undefined;
    throw error;
  });
  await cache.radarPgReady;
}

export async function pgCountTools(): Promise<number> {
  await ensurePostgres();
  const rows = await sql<{ count: string | number }>("select count(*) as count from tools");
  return Number(rows[0]?.count ?? 0);
}

export async function pgLoadTools(): Promise<Tool[]> {
  await ensurePostgres();
  const rows = await sql<Record<string, unknown>>("select * from tools");
  return rows.map(rowToTool);
}

export async function pgLoadSnapshots(): Promise<HeatSnapshot[]> {
  await ensurePostgres();
  const rows = await sql<Record<string, unknown>>(
    "select tool_id, recorded_at, platform, raw_heat, normalized_heat, stars from heat_snapshots",
  );
  return rows.map(rowToSnapshot);
}

export async function pgReplaceTools(tools: Tool[]): Promise<void> {
  await ensurePostgres();
  const keep = new Set(tools.map((tool) => tool.id));
  for (const tool of tools) {
    const values = toolValues(tool);
    const placeholders = values.map((_, index) => `$${index + 1}`).join(", ");
    await sql(
      `insert into tools (
        id, name, url, source_url, source, license, category, summary, use_case, pricing, pricing_kind,
        is_free, is_agent, is_major_update, is_must_see, must_see_reason, alternatives, stars, heat, language, meta,
        published_at, first_seen_at, last_seen_at, updated_at, collected_at, data_origin,
        is_seed, curated, score_total, score_value, score_growth, score_solo, score_cross,
        score_innovation, score_price, score_ease, growth_velocity, growth_basis,
        sources_json, editor_score_json, tags_json
      ) values (${placeholders})
      on conflict (id) do update set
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
        tags_json=excluded.tags_json`,
      values,
    );
  }
  const existing = await sql<{ id: string }>("select id from tools");
  for (const row of existing) {
    if (!keep.has(row.id)) {
      await sql("delete from tools where id = $1", [row.id]);
    }
  }
}

export async function pgInsertSnapshots(snapshots: HeatSnapshot[]): Promise<void> {
  if (snapshots.length === 0) return;
  await ensurePostgres();
  for (const snap of snapshots) {
    await sql(
      `insert into heat_snapshots (tool_id, recorded_at, platform, raw_heat, normalized_heat, stars)
       values ($1, $2, $3, $4, $5, $6)`,
      [snap.toolId, snap.recordedAt, snap.platform, snap.rawHeat, snap.normalizedHeat, snap.stars],
    );
  }
}

export async function pgSaveRun(status: CollectStatus): Promise<void> {
  await ensurePostgres();
  await sql(
    `insert into collect_runs (started_at, finished_at, status, trigger, added, updated, total, sources_json, errors_json, message)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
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
    ],
  );
}

export async function pgSetMeta(key: string, value: string): Promise<void> {
  await ensurePostgres();
  await sql(
    "insert into meta (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value",
    [key, value],
  );
}

export async function pgGetMeta(key: string): Promise<string | null> {
  await ensurePostgres();
  const rows = await sql<{ value: string }>("select value from meta where key = $1", [key]);
  return rows[0]?.value ?? null;
}

export async function pgQueryTools(text: string, params: Array<string | number> = []): Promise<Tool[]> {
  await ensurePostgres();
  const rows = await sql<Record<string, unknown>>(text, params);
  return rows.map(rowToTool);
}

export async function pgCountSnapshots(): Promise<number> {
  await ensurePostgres();
  const rows = await sql<{ count: string | number }>("select count(*) as count from heat_snapshots");
  return Number(rows[0]?.count ?? 0);
}
