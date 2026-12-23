import { expect, it } from "vitest";
import { example } from "../api/openproject/example";
import { monthDays } from "./model";
import { adjustDates, visibleSpan } from "./gantt-dates";

const task = { ...example().rows[1], start: "2028-02-28", end: "2028-03-02" };

it("moves both dates across leap days, weekends, DST and year boundaries", () => {
  const next = adjustDates(task, "move", 2);
  expect(next).toEqual({ ...task, start: "2028-03-01", end: "2028-03-04" });
  expect(adjustDates(next, "move", -2)).toEqual(task);
  expect(adjustDates(task, "move", 14)).toMatchObject({ start: "2028-03-13", end: "2028-03-16" });
  expect(adjustDates(task, "move", -60)).toMatchObject({ start: "2027-12-30", end: "2028-01-02" });
});

it("clamps either edge to one inclusive day and ignores no-op edits", () => {
  const day = adjustDates(task, "start", 10);
  expect(day).toEqual({ ...task, start: task.end });
  expect(adjustDates(day, "end", -2)).toBe(day);
  expect(adjustDates(task, "end", -12)).toEqual({ ...task, end: task.start });
  expect(adjustDates(task, "move", 0)).toBe(task);
  const far = { ...task, end: "9999-12-31" };
  expect(adjustDates(far, "move", 1)).toBe(far);
});

it("preserves open dates on move and anchors an explicit extension to the known date", () => {
  const due = { ...task, start: "" };
  const from = { ...task, end: "" };
  expect(adjustDates(due, "move", -2)).toEqual({ ...due, end: "2028-02-29" });
  expect(adjustDates(from, "move", 1)).toEqual({ ...from, start: "2028-02-29" });
  expect(adjustDates(due, "start", -3)).toEqual(task);
  expect(adjustDates(from, "end", 3)).toEqual(task);
  expect(adjustDates(due, "start", 1)).toBe(due);
  const empty = { ...from, start: "" };
  expect(adjustDates(empty, "move", 1)).toBe(empty);
});

it("moves milestones without creating a duration", () => {
  const gate = { ...task, kind: "Milestone", end: task.start };
  expect(adjustDates(gate, "move", 1)).toMatchObject({ start: "2028-02-29", end: "2028-02-29" });
  expect(adjustDates(gate, "start", -1)).toBe(gate);
  expect(adjustDates(gate, "end", 1)).toBe(gate);
});

it("clips a spanning task without offering a handle for a hidden endpoint", () => {
  const feb = monthDays(new Date(2028, 1, 1));
  expect(visibleSpan(task, feb)).toEqual({
    left: 27, width: 2, showStart: true, showEnd: false, outside: false,
  });
  expect(visibleSpan(task, monthDays(new Date(2028, 2, 1)))).toMatchObject({
    left: 0, width: 2, showStart: false, showEnd: true,
  });
  expect(visibleSpan(adjustDates(task, "move", 2), feb)).toMatchObject({
    left: 28, width: 1, outside: true,
  });
});
