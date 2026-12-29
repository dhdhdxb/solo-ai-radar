import { allowedFetchSite, guardApi } from "@/lib/apiGuard";
import { backupDataStore, listBackups, pruneBackups } from "@/lib/sqliteStore";
import { loadStore } from "@/lib/storage";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const blocked = await guardApi(request, "admin");
  if (blocked) return blocked;
  return Response.json({ backups: await listBackups() }, { headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request) {
  const blocked = await guardApi(request, "admin");
  if (blocked) return blocked;
  if (!allowedFetchSite(request)) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }
  const store = await loadStore();
  const written = await backupDataStore("admin");
  const dataDir = process.env.DATA_DIR?.trim() || path.join(process.cwd(), "data");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  await mkdir(path.join(dataDir, "backups"), { recursive: true });
  const jsonBackup = path.join(dataDir, "backups", `catalog-${stamp}-admin.json`);
  await writeFile(jsonBackup, `${JSON.stringify(store, null, 2)}\n`, "utf8");
  await pruneBackups(8);
  return Response.json(
    { ok: true, files: [...written, jsonBackup], total: store.tools.length },
    { headers: { "cache-control": "no-store" } },
  );
}
