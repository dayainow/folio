import { expect, it } from "vitest";
import type { Task } from "./model";
import { weeklyWorkload, weekOf, type WorkloadFilter } from "./weekly-workload";

const date = "2027-01-01";
const task = (id: number, fields: Partial<Task> = {}): Task => ({
  id, title: "Test", parent: null, kind: "Task", owner: "QA", status: "Review",
  start: date, end: date, description: "", effort: "", progress: 0, version: 1, ...fields,
});
const load = (rows: Task[], filter: WorkloadFilter = "week", includeDone = false) =>
  weeklyWorkload(rows, { date, filter, includeDone });

it("uses Monday to Sunday across years, including Sunday itself", () => {
  expect(weekOf("2027-01-03")).toEqual([
    "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31",
    "2027-01-01", "2027-01-02", "2027-01-03",
  ]);
  expect(weekOf("2027-01-04")[0]).toBe("2027-01-04");
  expect(weekOf("2028-03-01")[1]).toBe("2028-02-29");
});

it("never includes a malformed ISO date after the last supported year", () => {
  expect(weekOf("9999-12-31")).toEqual(["9999-12-27", "9999-12-28", "9999-12-29", "9999-12-30", "9999-12-31"]);
});

it("counts a long assignment once for the week and once per active day", () => {
  const t = task(-1, { start: "2020-01-01", end: "2030-01-01" });
  const before = task(2, { start: "2026-12-26", end: "2026-12-27" });
  const after = task(3, { start: "2027-01-04", end: "2027-01-04" });
  const week = load([t, before, after]);
  expect(week.tasks).toEqual([t]);
  expect(week.assignments[0].daily.map(list => list.length)).toEqual(Array(7).fill(1));
  expect(week.overlaps.size).toBe(0);
  expect(week.firstOverlap).toBe("2026-12-26");
});

it("includes touching endpoints and reports distinct tasks rather than pairs or task-days", () => {
  const rows = [
    task(1, { start: "2026-12-29" }),
    task(2, { start: "2026-12-31", end: "2027-01-03" }),
    task(3, { kind: "Milestone" }),
    task(4, { owner: "Docs" }),
  ];
  const week = load(rows, "overlaps");
  expect(week.firstOverlap).toBe("2026-12-31");
  expect(week.results.map(t => t.id)).toEqual([1, 2, 3]);
  expect(week.assignments[0].overlapDays).toEqual(["2026-12-31", date]);
  expect(week.overlaps.get(1)).toEqual(["2026-12-31", date]);
  expect(week.overlaps.get(3)).toEqual([date]);
  expect(week.overlaps.has(4)).toBe(false);
});

it("separates owners, same-week non-overlapping assignments and literal wildcard names", () => {
  const rows = [task(1), task(2, { start: "2027-01-02", end: "2027-01-03" }), task(3, { owner: "*" })];
  expect(load(rows).overlaps.size).toBe(0);
  expect(load(rows, { owner: "*" }).results).toEqual([rows[2]]);
  expect(load(rows, { owner: "QA" }).results).toEqual(rows.slice(0, 2));
  expect(load(rows, { owner: "QA", day: "2027-01-02" }).results).toEqual([rows[1]]);
  expect(load(rows, { owner: "QA", day: "2027-01-05" }).results).toEqual([]);
});

it("treats one known endpoint as one day and excludes undated tasks from every day", () => {
  const rows = [task(1, { start: "" }), task(2, { end: "" }), task(3, { start: "", end: "" })];
  const week = load(rows, "unscheduled");
  expect(week.results).toEqual([rows[2]]);
  expect(week.assignments[0].daily.map(list => list.length)).toEqual([0, 0, 0, 0, 2, 0, 0]);
  expect(week.overlaps.get(2)).toEqual([date]);
});

it("keeps unassigned tasks inspectable without reporting false overlaps", () => {
  const rows = [task(1, { owner: "" }), task(2, { owner: "" })];
  const week = load(rows, { owner: "", day: date });
  expect(week.results).toEqual(rows);
  expect(week.firstOverlap).toBe("");
  expect(week.overlaps.size).toBe(0);
});

it("excludes phases and completed tasks by default, even when a phase has the same owner", () => {
  const rows = [task(1, { kind: "Phase" }), task(2, { status: "Done" }), task(3, { kind: "Feature", parent: 1 })];
  expect(load(rows).tasks).toEqual([rows[2]]);
  expect(load(rows).firstOverlap).toBe("");
  expect(load(rows, "overlaps", true).results).toEqual(rows.slice(1));
});

it("locates the earliest overlap, regardless of task order or viewed week", () => {
  const earlier = task(2, { start: "2026-03-01", end: "2026-03-10" });
  const later = task(3, { start: "2026-03-10", end: "2026-03-12" });
  const rows = [task(1), later, task(-1), earlier];
  expect(load(rows).firstOverlap).toBe("2026-03-10");
  expect(load(rows).firstDate).toBe("2026-03-01");
  expect(rows.map(t => t.id)).toEqual([1, 3, -1, 2]);
});

it("does not reuse a previous owner's results when filtering removes a row", () => {
  const week = load([task(1)], { owner: "Docs", day: date });
  expect(week.results).toEqual([]);
  expect(load([]).assignments).toEqual([]);
  expect(load([]).firstDate).toBe("");
});

it("keeps translated and literal owner names separate", () => {
  const rows = [task(1, { owner: "Sora" }), task(2, { owner: "소라" })];
  expect(load(rows).assignments).toHaveLength(2);
  expect(load(rows).overlaps.size).toBe(0);
});
