import { nextActivity } from "../../projects/team-history";
import { randomUUID } from "node:crypto";
import { link, mkdir, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { hasValidApiBearer } from "@/lib/sensitive-api-auth";
import { decodeBackup, maxBackupBytes } from "../../projects/project-backup";
import { record } from "../../projects/project-integrity";

function reply(status: number, data: unknown = null) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

async function handle(request: Request) {
  const dir = process.env.FOLIO_TEAM_DIR;
  const config = process.env.FOLIO_TEAM_MEMBERS;
  if (!dir || !isAbsolute(dir) || !config || process.env.NEXT_PUBLIC_FOLIO_TEAM !== "1") return reply(404);
  const members: unknown = JSON.parse(config);
  if (!record(members)) return reply(503);
  const keys = Object.values(members);
  if (new Set(keys).size !== keys.length) return reply(503);
  let author = "";
  for (const [name, secret] of Object.entries(members)) {
    if (!name.trim() || typeof secret !== "string" || !/^\S{32,128}$/.test(secret)) return reply(503);
    if (await hasValidApiBearer(request, secret)) author = name;
  }
  if (!author) return reply(401);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const files = (await readdir(dir)).filter(name => /^v[1-9]\d*\.json$/.test(name));
  const version = files.reduce((n, file) => Math.max(n, Number(file.slice(1, -5))), 0);
  const revision = async (n: number) => {
    const data = JSON.parse(await readFile(join(dir, "v" + n + ".json"), "utf8"));
    if (!data?.id || data.version !== n) throw Error("Invalid team revision");
    return data;
  };
  const action = request.headers.get("x-folio-action");
  if (action === "history") {
    const selected = Number(request.headers.get("x-folio-version"));
    if (!Number.isSafeInteger(selected) || selected < 1 || selected > version) return reply(400);
    const compare = request.headers.get("x-folio-compare") === "first" ? 1 : selected - 1;
    return reply(200, { selected: await revision(selected),
      previous: selected > 1 ? await revision(compare) : null });
  }
  const latest = version ? await revision(version) : null;
  // Use POST even for reads to bypass older service workers caching all GET /api responses.
  if (action === "read") return reply(200, { author, latest });
  if (action !== "publish") return reply(400);
  let note: string;
  try { note = decodeURIComponent(request.headers.get("x-folio-note") ?? "").trim(); }
  catch { return reply(400); }
  if (note.length > 300) return reply(400);
  if (request.headers.get("x-folio-base") !== (latest?.id ?? "new")) return reply(409);
  const reader = request.body?.getReader();
  if (!reader) return reply(400);
  let size = 0;
  const chunks: Uint8Array[] = [];
  for (;;) {
    const {done, value} = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBackupBytes) {
      await reader.cancel();
      return reply(413);
    }
    chunks.push(value);
  }
  const backup = Buffer.concat(chunks).toString("utf8");
  let project;
  try { project = decodeBackup(backup).project; } catch { return reply(422); }
  const id = randomUUID();
  const activity = nextActivity(latest?.activity, latest?.id ?? id,
    latest ? decodeBackup(latest.backup).project.tasks : [], project.tasks, { author, version: version + 1 });
  const next = { id, activity, version: version + 1, author, note, at: new Date().toISOString(), backup };
  const temp = join(dir, next.id + ".tmp");
  // Publish a complete revision exactly once, including across server workers.
  try {
    await writeFile(temp, JSON.stringify(next), { flag: "wx", mode: 0o600, flush: true });
    await link(temp, join(dir, "v" + next.version + ".json"));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST") return reply(409);
    throw err;
  } finally {
    await unlink(temp).catch(() => {});
  }
  return reply(201, { author, latest: next });
}

export async function POST(request: Request) {
  try { return await handle(request); } catch { return reply(503); }
}
