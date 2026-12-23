import { it, expect } from "vitest";
import { makePlan, templates } from "./project-templates";
import { tree } from "./model";
import { asDrafts } from "./import-tasks";

it.each(templates)(
  "generates a complete, ordered WBS for $name",
  (template) => {
    const tasks = makePlan(template, "2026-12-26", true, false, "출시");
    expect(tasks[0].start).toBe("2026-12-28");
    expect(tasks.at(-1)?.end.startsWith("2027")).toBe(true);
    expect(tasks.filter((t) => t.kind === "Milestone")).toHaveLength(3);
    const drafts = asDrafts(tasks, []);
    expect(tree(drafts)).toHaveLength(tasks.length);
    for (const phase of drafts.filter((t) => t.kind === "Phase")) {
      const children = drafts.filter((t) => t.parent === phase.id);
      expect(phase.title.startsWith("출시 · ")).toBe(true);
      expect(children[0].start).toBe(phase.start);
      expect(children.at(-1)).toMatchObject({
        kind: "Milestone",
        start: phase.end,
        end: phase.end,
      });
      for (const child of children)
        for (const d of [child.start, child.end])
          expect([0, 6]).not.toContain(new Date(d).getUTCDay());
    }
  },
);
it("allows weekend kickoff and rejects invalid input", () => {
  expect(makePlan(templates[0], "2026-12-26", false, true, "")[0].start).toBe(
    "2026-12-26",
  );
  expect(makePlan(templates[0], "2026-02-29", true, false, "")).toEqual([]);
  expect(makePlan(templates[0], "", true, false, "")).toEqual([]);
});
