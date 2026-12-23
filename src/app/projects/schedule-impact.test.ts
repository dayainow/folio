import { expect, it } from "vitest";
import { example } from "../api/openproject/example";
import { adjustDates } from "./gantt-dates";
import type { Task } from "./model";
import { conflict, scheduleImpact } from "./schedule-impact";

const base = example().rows[6];
function task(id: number, start: string, end: string, ...predecessorIds: number[]): Task {
  return { ...base, parent: null, id, title: "Task " + id, start, end, predecessorIds };
}
const first = task(1, "2028-02-25", "2028-02-27");
const second = task(2, "2028-02-28", "2028-03-01", 1);
const later = { ...first, end: "2028-02-29" };

it("shifts the minimum number of calendar days across leap day and keeps gaps", () => {
  const third = task(3, "2028-03-03", "2028-03-06", 2);
  const fourth = task(4, "2028-03-08", "2028-03-10", 3);
  const rows = [third, first, fourth, second];
  const original = structuredClone(rows);
  const impact = scheduleImpact(rows, later)!;
  expect(impact.moves.map(m => [m.after.id, m.days, m.after.start, m.after.end])).toEqual([
    [2, 2, "2028-03-01", "2028-03-03"],
    [3, 1, "2028-03-04", "2028-03-07"],
  ]);
  expect(rows).toEqual(original);
  expect(impact.before).toBe(first);
  expect(impact.after).toBe(later);
});

it("waits for both branches, then moves a shared milestone only once", () => {
  const point = { ...task(4, "2028-03-03", "2028-03-03", 1, 3, 2), kind: "Milestone" };
  const third = task(3, "2028-03-02", "2028-03-05", 2);
  const plan = scheduleImpact([point, third, second, first], later)!;
  expect(plan.moves.map(m => m.after.id)).toEqual([2, 3, 4]);
  expect(plan.moves[2].after).toEqual({ ...point, start: "2028-03-08", end: "2028-03-08" });
  expect(plan.moves[2].predecessor).toBe(plan.moves[1].after);
});

it("honors the last finish even outside the edited branch", () => {
  const other = task(8, "", "2028-03-10");
  const both = { ...second, predecessorIds: [8, 1] };
  const plan = scheduleImpact([other, both, first], later)!;
  expect(plan.moves[0]).toMatchObject({ predecessor: other, after: { start: "2028-03-11", end: "2028-03-13" } });
});

it("stops at spare time and ignores pre-existing conflicts on unrelated edges or WBS children", () => {
  const other = task(8, "", "2028-03-10");
  const both = task(9, "2028-03-01", "", 1, 8);
  const child = { ...second, parent: 1, predecessorIds: [] };
  expect(scheduleImpact([first, both, other, child], later)).toBeUndefined();
});

it.each([
  { ...first, title: "renamed" },
  { ...first, predecessorIds: [6] },
  { ...first, start: "2028-02-24" },
  { ...first, end: "2028-02-26" },
  { ...first, end: "", start: "" },
])("does not pull work earlier or move dates for unrelated edits %#", edit => {
  expect(scheduleImpact([first, { ...second, start: first.start }], edit)).toBeUndefined();
});

it("handles newly scheduled predecessors and preserves single-ended successors across years", () => {
  const origin = task(-1, "", "");
  const start = task(-2, "2028-12-31", "", -1);
  const due = task(-3, "", "2029-01-01", -2);
  const plan = scheduleImpact([due, origin, start], { ...origin, end: "2028-12-31" })!;
  expect(plan.moves.map(m => m.after)).toEqual([
    { ...start, start: "2029-01-01" }, { ...due, end: "2029-01-02" },
  ]);
});

it("leaves completed and undated work alone and stops propagation there", () => {
  const done = { ...second, status: "Done" };
  const empty = task(3, "", "", 1);
  const child = task(4, "2028-02-29", "", 2, 3);
  const plan = scheduleImpact([first, done, empty, child], later)!;
  expect(plan.moves).toEqual([]);
  expect(plan.skipped).toEqual([{ task: done, reason: "done" }, { task: empty, reason: "unscheduled" }]);
});

it("reports date overflows instead of moving a task partially", () => {
  const plan = scheduleImpact([first, { ...second, end: "9999-12-31" }], later)!;
  expect(plan.moves).toEqual([]);
  expect(plan.skipped[0].reason).toBe("range");
});

it("does not follow cycles or missing references in older drafts", () => {
  const cycle = { ...second, predecessorIds: [1, 3] };
  const missing = task(4, second.start, "", 1, 99);
  const plan = scheduleImpact([first, cycle, task(3, second.start, "", 2), missing], later)!;
  expect(plan.moves).toEqual([]);
  expect(plan.skipped.map(s => s.task.id)).toEqual([2, 4]);
});

it("distinguishes same-day overlap from the following day", () => {
  const tasks = new Map([[1, first]]);
  expect(conflict(second, tasks)).toBeUndefined();
  expect(conflict(adjustDates(second, "move", -1), tasks)).toBe(first);
  expect(conflict(task(5, "", "", 1), tasks)).toBeUndefined();
});

it("processes a reverse-ordered 1,000-row import without recursion", () => {
  const rows = [first];
  for (let i = 2; i <= 1000; i++) {
    rows.push(adjustDates(task(i, first.end, first.end, i - 1), "move", i - 1));
  }
  const plan = scheduleImpact(rows.reverse(), later)!;
  expect(plan.moves).toHaveLength(999);
  expect(plan.moves.at(-1)).toMatchObject({ days: 2, after: { id: 1000 } });
});
