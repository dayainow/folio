import { expect, it } from "vitest";
import { example } from "../api/openproject/example";
import { bulkChanges, selectRow } from "./wbs-bulk";

const rows = example().rows;
const none = { ids: new Set<number>() };

it("uses displayed tree order for shift ranges in either direction, including negative IDs", () => {
  const order = [4, -8, 3, -2, 7];
  const first = selectRow(none, order, -2, true, false);
  const range = selectRow(first, order, -8, true, true);
  expect(range.ids).toEqual(new Set([-8, 3, -2]));
  expect(selectRow(range, order, 3, false, true).ids).toEqual(new Set([-2]));
  expect(first.ids).toEqual(new Set([-2]));
  expect(none.ids.size).toBe(0);
});

it("ignores hidden targets and falls back to one row for an absent anchor", () => {
  const first = selectRow(none, [7, 9], 7, true, false);
  expect(selectRow(first, [7, 9], 10, true, true)).toBe(first);
  expect(selectRow({ ...none, anchor: 10 }, [7, 9], 9, true, true).ids).toEqual(new Set([9]));
});

it("preserves draft-only fields, dates and links including when completing a task", () => {
  const task = { ...rows[5], predecessorIds: [5], description: "QA", version: 8 };
  const [changed] = bulkChanges([task], new Set([6]), { status: "Done" });
  expect(changed).toEqual({ ...task, status: "Done" });
  expect(task.status).toBe("In Progress");
});

it("distinguishes keep from unassign and excludes unchanged or unknown IDs", () => {
  const selected = new Set([6, 7, 1000]);
  expect(bulkChanges(rows, selected, {})).toEqual([]);
  expect(bulkChanges(rows, selected, { owner: "" })).toEqual([{ ...rows[5], owner: "" }]);
  expect(bulkChanges(rows, selected, { owner: "소라" })).toEqual([{ ...rows[6], owner: "소라" }]);
});

it("updates 1,000 mixed task types without touching the input", () => {
  const tasks = Array.from({ length: 1000 }, (_, i) => ({ ...rows[i % 10], id: -i - 1 }));
  const before = structuredClone(tasks);
  const changes = bulkChanges(tasks, new Set(tasks.map(t => t.id)), { owner: "QA", status: "Blocked" });
  expect(changes).toHaveLength(1000);
  expect(changes.every(t => t.status === "Blocked" && t.owner === "QA")).toBe(true);
  expect(tasks).toEqual(before);
});
