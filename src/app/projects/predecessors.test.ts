import { expect, it } from "vitest";
import { example } from "../api/openproject/example";
import { predecessorIssue } from "./predecessors";
import { peers, points } from "./insights";
import { tree, wbsNumbers, type Task } from "./model";

const sample = example().rows;
const task = (id: number, ...predecessorIds: number[]): Task => ({
  ...sample[0], id, predecessorIds,
});

it("keeps hierarchy and explicit relationships independent in both directions", () => {
  const rows = sample.map((t) => t.id === 7 ? { ...t, predecessorIds: [5, 6] } : t);
  expect(wbsNumbers(rows)).toEqual(wbsNumbers(sample));
  expect(tree(rows).map((t) => t.depth)).toEqual(tree(sample).map((t) => t.depth));
  expect(peers(points(rows), "#7").before.map((t) => t.key)).toEqual(["#4"]);
  const links = points(rows, "dependencies");
  expect(peers(links, "#7").before.map((t) => t.key)).toEqual(["#5", "#6"]);
  expect(peers(links, "#5").after.map((t) => t.key)).toEqual(["#7"]);
  expect(peers(links, "#4").after).toEqual([]);
  expect(points([rows[6]], "dependencies")[0].before).toEqual([]);
  expect(predecessorIssue(sample, { ...sample[3], predecessorIds: [7] })).toBeUndefined();
});

it("accepts shared prerequisites, draft IDs, and replacement of existing links", () => {
  const tasks = [task(-1, 2, 3), task(2, -4), task(3, -4), task(-4)];
  expect(predecessorIssue(tasks)).toBeUndefined();
  expect(predecessorIssue(tasks, task(-1, -4))).toBeUndefined();
  expect(predecessorIssue(tasks, task(-5, -1))).toBeUndefined();
  expect(tasks[0].predecessorIds).toEqual([2, 3]);
});

it.each([
  { ids: [1], kind: "self" },
  { ids: [2, 2], kind: "duplicate" },
  { ids: [-7], kind: "missing" },
])("rejects $kind links before persistence", ({ ids, kind }) => {
  expect(predecessorIssue([task(1), task(2)], task(1, ...ids))).toMatchObject({ kind });
});

it("finds direct and indirect cycles, including a branch after a valid predecessor", () => {
  const rows = [task(1), task(-2, 1), task(3, -2), task(4)];
  expect(predecessorIssue(rows, task(1, -2))).toEqual({ kind: "cycle", path: [1, -2, 1] });
  expect(predecessorIssue(rows, task(1, 4, 3))).toEqual({ kind: "cycle", path: [1, 3, -2, 1] });
  expect(predecessorIssue([task(4), task(1, 2), task(2, 1)])?.kind).toBe("cycle");
});

it("checks long dependency paths without recursion", () => {
  const rows = Array.from({ length: 10000 }, (_, i) => task(i + 1, i + 2));
  rows.push(task(10001));
  expect(predecessorIssue(rows)).toBeUndefined();
  expect(predecessorIssue(rows, task(10001, 1))?.kind).toBe("cycle");
});
