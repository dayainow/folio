import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
const read = (file: string) => readFileSync(file, "utf8");
it("keeps release defaults aligned with package.json", () => {
  const { version } = JSON.parse(read("package.json"));
  const lock = JSON.parse(read("package-lock.json"));
  expect([lock.version, lock.packages[""].version]).toEqual([version, version]);
  for (const file of [".env.example", ".env.production.example"])
    expect(read(file).split("\n")).toContain("FOLIO_VERSION=" + version);
  expect(read("docker-compose.yml").match(/FOLIO_VERSION:-[^}]+/g)).toEqual(
    Array(2).fill("FOLIO_VERSION:-" + version),
  );
  for (const file of ["ci", "deploy", "docker"])
    expect(read(".github/workflows/" + file + ".yml")).toContain(
      'FOLIO_VERSION: "' + version + '"',
    );
  expect(read("Dockerfile").match(/^ARG FOLIO_VERSION=.*$/gm)).toEqual(
    Array(2).fill("ARG FOLIO_VERSION=" + version),
  );
  for (const file of [
    "src/mcp/create-server.ts",
    "src/app/api/health/route.ts",
    "src/lib/export.ts",
    "src/components/full-export-button.tsx",
  ])
    expect(read(file), file).toContain("'" + version + "'");
});
