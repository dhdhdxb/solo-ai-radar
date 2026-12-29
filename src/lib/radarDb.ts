import { hasPostgres } from "./db";
import {
  pgCountSnapshots,
  pgCountTools,
  pgGetMeta,
  pgInsertSnapshots,
  pgLoadSnapshots,
  pgLoadTools,
  pgQueryTools,
  pgReplaceTools,
  pgSaveRun,
  pgSetMeta,
} from "./pgStore";
import {
  sqliteCountSnapshots,
  sqliteCountTools,
  sqliteGetMeta,
  sqliteInsertSnapshots,
  sqliteLoadSnapshots,
  sqliteLoadTools,
  sqliteQueryTools,
  sqliteReplaceTools,
  sqliteSaveRun,
  sqliteSetMeta,
} from "./sqliteStore";
import type { CollectStatus, HeatSnapshot, Tool } from "./types";

const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";

export function usingPostgres(): boolean {
  return hasPostgres() || published;
}

export function storeKind(): "postgres" | "sqlite" {
  return usingPostgres() ? "postgres" : "sqlite";
}

export async function dbCountTools(): Promise<number> {
  return usingPostgres() ? pgCountTools() : sqliteCountTools();
}

export async function dbLoadTools(): Promise<Tool[]> {
  return usingPostgres() ? pgLoadTools() : sqliteLoadTools();
}

export async function dbLoadSnapshots(): Promise<HeatSnapshot[]> {
  return usingPostgres() ? pgLoadSnapshots() : sqliteLoadSnapshots();
}

export async function dbReplaceTools(tools: Tool[]): Promise<void> {
  if (usingPostgres()) await pgReplaceTools(tools);
  else await sqliteReplaceTools(tools);
}

export async function dbInsertSnapshots(snapshots: HeatSnapshot[]): Promise<void> {
  if (usingPostgres()) await pgInsertSnapshots(snapshots);
  else await sqliteInsertSnapshots(snapshots);
}

export async function dbSaveRun(status: CollectStatus): Promise<void> {
  if (usingPostgres()) await pgSaveRun(status);
  else await sqliteSaveRun(status);
}

export async function dbSetMeta(key: string, value: string): Promise<void> {
  if (usingPostgres()) await pgSetMeta(key, value);
  else await sqliteSetMeta(key, value);
}

export async function dbGetMeta(key: string): Promise<string | null> {
  return usingPostgres() ? pgGetMeta(key) : sqliteGetMeta(key);
}

export async function dbQueryTools(sqliteSql: string, pgSql: string, params: Array<string | number> = []): Promise<Tool[]> {
  return usingPostgres() ? pgQueryTools(pgSql, params) : sqliteQueryTools(sqliteSql, params);
}

export async function dbCountSnapshots(): Promise<number> {
  return usingPostgres() ? pgCountSnapshots() : sqliteCountSnapshots();
}
