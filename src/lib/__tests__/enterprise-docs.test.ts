import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";

it("keeps the enterprise guide linked to local evidence", () => {
  const dir = "docs/enterprise";
  for (const name of readdirSync(dir).filter((n) => n.endsWith(".md"))) {
    const text = readFileSync(resolve(dir, name), "utf8");
    for (const [, link] of text.matchAll(/\]\(([^)#]+)\)/g)) {
      if (!link.startsWith("https://")) {
        expect(existsSync(resolve(dir, link)), name + " → " + link).toBe(true);
      }
    }
  }
});
