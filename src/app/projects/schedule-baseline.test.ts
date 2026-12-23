import { afterEach, expect, it, vi } from "vitest";
import { example } from "../api/openproject/example";
import { captureBaseline, compareBaseline, dateOffset } from "./schedule-baseline";
import { activeProject, addProject, readWorkspace, withBaseline, withDrafts, writeChange } from "./project-workspace";

const key = "folio:baseline-test:";
const row = { ...example().rows[5], start: "2028-02-28", end: "2028-03-01" };
const pending = { ...row, id: -7, start: "", end: "" };

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

it.each([
  ["2028-02-28", "2028-03-01", 2],
  ["2027-01-02", "2026-12-31", -2],
  ["2027-03-13", "2027-03-15", 2],
  ["2027-11-06", "2027-11-08", 2],
  ["2028-02-29", "2028-02-29", 0],
  ["", "2027-01-01", null],
  ["2027-01-01", "", null],
  ["", "", null],
] as const)("counts calendar days from %s to %s", (from, to, days) => {
  expect(dateOffset(from, to)).toBe(days);
});

it("copies only dates, including blanks, without retaining mutable tasks", () => {
  const task = { ...row };
  const baseline = captureBaseline([task, pending]);
  task.end = "";
  expect(baseline.dates).toEqual({
    6: { start: "2028-02-28", end: "2028-03-01" },
    "-7": { start: "", end: "" },
  });
  expect(new Date(baseline.savedAt).toISOString()).toBe(baseline.savedAt);
});

it("matches by stable ID across order, hierarchy, name, and status changes", () => {
  const baseline = captureBaseline([row, pending]);
  const result = compareBaseline(baseline, [pending, { ...row, title: "Updated", parent: null, status: "Done" }]);
  expect(result.changed.size).toBe(0);
  expect(result.before).toEqual(result.current);
  expect(result.added + result.removed).toBe(0);
});

it("separates changes, additions, removals and finish shifts across the entire plan", () => {
  const baseline = captureBaseline([row, pending, { ...row, id: 2 }, { ...row, id: 3 }, { ...row, id: 4 }]);
  const result = compareBaseline(baseline, [
    { ...row, start: "2028-02-29" },
    { ...pending, end: "2028-03-01" },
    { ...row, id: 2, end: "2028-03-03" },
    { ...row, id: 3, end: "2028-02-29" },
    { ...row, id: 5, start: "2028-02-10" },
  ]);
  expect(result).toEqual({
    before: { start: row.start, end: row.end },
    current: { start: "2028-02-10", end: "2028-03-03" },
    changed: new Set([6, -7, 2, 3]), later: 1, earlier: 1, added: 1, removed: 1,
  });
});

it("keeps unknown starts and ends distinct, even after deleting the last task", () => {
  const baseline = captureBaseline([{ ...row, start: "" }]);
  expect(compareBaseline(baseline, [{ ...row, end: "" }])).toMatchObject({
    before: { start: "", end: row.end }, current: { start: row.start, end: "" },
    later: 0, earlier: 0, changed: new Set([6]),
  });
  expect(compareBaseline(baseline, [])).toMatchObject({ current: { start: "", end: "" }, removed: 1 });
});

it("preserves legacy drafts and checks both stores before saving, editing or undoing", () => {
  const raw = JSON.stringify({ 6: row });
  localStorage.setItem(key + "drafts", raw);
  const before = readWorkspace(key);
  const saved = withBaseline(before, captureBaseline([row]));
  const writes = vi.spyOn(localStorage, "setItem");
  expect(writeChange(key, before, saved)).toBe(true);
  expect(writes).toHaveBeenCalledTimes(1);
  expect(localStorage.getItem(key + "drafts")).toBe(raw);
  expect(readWorkspace(key)).toEqual(saved);
  expect(writeChange(key, before, withDrafts(before, {}))).toBe(false);
  expect(writeChange(key, before, saved)).toBe(false);
  expect(writeChange(key, saved, before)).toBe(true);
  expect(readWorkspace(key)).toEqual(before);
  localStorage.setItem(key + "drafts", "{}");
  expect(writeChange(key, before, saved)).toBe(false);
});

it("isolates equal task IDs across projects, stale tabs and workspace keys", () => {
  vi.spyOn(Date, "now").mockReturnValue(123456789);
  const before = readWorkspace(key);
  const first = addProject(before, "Pilot", [row]);
  const saved = withBaseline(first, captureBaseline(Object.values(activeProject(first)!.drafts)));
  const second = addProject(saved, "Trial", [{ ...row, end: "2028-03-02" }]);
  const both = withBaseline(second, captureBaseline(Object.values(activeProject(second)!.drafts)));
  expect(writeChange(key, before, both)).toBe(true);
  const [a, b] = readWorkspace(key).projects;
  const id = Object.values(a.drafts)[0].id;
  expect(a.baseline!.dates[id].end).toBe("2028-03-01");
  expect(b.baseline!.dates[id].end).toBe("2028-03-02");
  expect(writeChange(key, second, both)).toBe(false);
  expect(readWorkspace(key).baseline).toBeNull();
  expect(readWorkspace("other:").projects).toHaveLength(0);
});

it("opens intact drafts and projects when an optional baseline is damaged", () => {
  localStorage.setItem(key + "baseline", "{");
  localStorage.setItem(key + "drafts", JSON.stringify({ 6: row }));
  const project = { id: 5, name: "Pilot", drafts: { "-7": pending } };
  localStorage.setItem(key + "projects", JSON.stringify([
    { ...project, baseline: { savedAt: new Date().toISOString(), dates: { "-7": null } } },
  ]));
  const before = readWorkspace(key);
  expect(before.drafts).toEqual({ 6: row });
  expect(before.baseline).toBeNull();
  expect(before.projects[0]).toEqual({ ...project, baseline: null });
  const saved = withBaseline(before, captureBaseline([row]));
  expect(writeChange(key, before, saved)).toBe(true);
  expect(readWorkspace(key)).toEqual(saved);
});
