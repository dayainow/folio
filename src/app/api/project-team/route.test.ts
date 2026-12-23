// @vitest-environment node
import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { encodeBackup } from "../../projects/project-backup";
import { POST } from "./route";

const keys = { Sora: randomUUID(), Jun: randomUUID() };
let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "folio-team-"));
  vi.stubEnv("NEXT_PUBLIC_FOLIO_TEAM", "1");
  vi.stubEnv("FOLIO_TEAM_DIR", dir);
  vi.stubEnv("FOLIO_TEAM_MEMBERS", JSON.stringify(keys));
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

const request = (key: string, body?: string, base = "new") => new Request("http://localhost/api/project-team", {
  headers: { Authorization: "Bearer " + key, "x-folio-base": base, "x-folio-action": body ? "publish" : "read" },
  method: "POST", body,
});
const backup = encodeBackup({ name: "QA", tasks: [], baseline: null });

it("denies unknown members, malformed files and disabled sharing", async () => {
  expect((await POST(request(randomUUID()))).status).toBe(401);
  expect((await POST(request(keys.Sora, "{"))).status).toBe(422);
  vi.stubEnv("NEXT_PUBLIC_FOLIO_TEAM", "0");
  expect((await POST(request(keys.Sora, backup))).status).toBe(404);
  expect(await readdir(dir)).toEqual([]);
});

it("accepts one concurrent writer per revision and retains prior snapshots", async () => {
  const first = await POST(request(keys.Sora, backup));
  expect(first.status).toBe(201);
  const base = (await first.json()).latest.id;
  const results = await Promise.all(Object.values(keys).map(key => POST(request(key, backup, base))));
  expect(results.map(result => result.status).sort()).toEqual([201, 409]);
  expect((await POST(request(keys.Sora, backup, base))).status).toBe(409);
  const read = await POST(request(keys.Jun));
  expect(read.headers.get("cache-control")).toContain("no-store");
  expect(await read.json()).toMatchObject({ author: "Jun", latest: { version: 2, backup } });
  expect((await readdir(dir)).sort()).toEqual(["v1.json", "v2.json"]);
});

it("returns only requested revisions to a team member and binds the note to its publisher", async () => {
  const publish = request(keys.Sora, backup);
  publish.headers.set("x-folio-note", encodeURIComponent("첫 합의"));
  const first = (await (await POST(publish)).json()).latest;
  const second = (await (await POST(request(keys.Jun, backup, first.id))).json()).latest;
  await POST(request(keys.Sora, backup, second.id));
  const history = (key: string, version: string) => {
    const req = request(key);
    req.headers.set("x-folio-action", "history");
    req.headers.set("x-folio-version", version);
    req.headers.set("x-folio-compare", "first");
    return POST(req);
  };
  expect((await history(randomUUID(), "3")).status).toBe(401);
  expect((await history(keys.Jun, "../1")).status).toBe(400);
  expect((await history(keys.Jun, "4")).status).toBe(400);
  expect(await (await history(keys.Jun, "3")).json()).toMatchObject({
    selected: { version: 3, author: "Sora" }, previous: { version: 1, author: "Sora", note: "첫 합의" },
  });
});
