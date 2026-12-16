import { expect, it } from "vitest";
import { monday, peers, period, points, slices } from "./insights";
import type { Task } from "./model";

const parent: Task = {
  id: 1,
  parent: null,
  title: "Design",
  owner: "",
  kind: "Phase",
  status: "Done",
  start: "2026-12-31",
  end: "2027-01-01",
  description: "",
  progress: 100,
  version: 1,
  effort: "",
};
const child = { ...parent, id: -2, parent: 1, status: "Waiting", start: "" };

it("counts both endpoints and includes a due date without a start in the heatmap", () => {
  expect(monday("2027-01-01")).toBe("2026-12-28");
  const days = period(points([parent, child]), parent.start, 3);
  expect(days.map((d) => [d.active.length, d.due.length])).toEqual([
    [1, 0],
    [1, 2],
    [0, 0],
  ]);
});
it("keeps draft children and hides filtered parents", () => {
  expect(peers(points([parent, child]), "#1").after[0].task).toBe(child);
  expect(points([child])[0].before).toEqual([]);
});
it("includes custom statuses once", () => {
  const groups = slices(points([parent, child]));
  expect(groups.flatMap((s) => s.rows)).toHaveLength(2);
  expect(groups.find((s) => s.key === "Waiting")?.rows[0].task).toBe(child);
});
