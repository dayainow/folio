import { expect, it } from "vitest";
import { example } from "../api/openproject/example";
import type { Task } from "./model";
import { compareSchedule } from "./schedule-comparison";
import { scheduleImpact } from "./schedule-impact";

const base = example().rows[6];
function task(id: number, start: string, end = start, owner = "준"): Task {
  return { ...base, id, title: "검토 " + id, parent: null, start, end, owner };
}

it("compares actual project bounds and inclusive overlap days across leap day", () => {
  const a = task(1, "2028-02-27");
  const b = { ...task(2, "2028-02-28", "2028-02-29"), predecessorIds: [1] };
  const c = task(3, "2028-03-01");
  const rows = [a, b, c];
  const after = { ...a, end: "2028-02-29" };
  const { current, single, full, people } = compareSchedule(rows, after, scheduleImpact(rows, after)!.moves);
  expect([current.finish, single.finish, full.finish]).toEqual(["2028-03-01", "2028-03-01", "2028-03-02"]);
  expect(people[0].days).toEqual([0, 2, 1]);
  expect(people[0].full?.day).toBe("2028-03-01");
  expect(people[0].full?.tasks.map(t => t.id)).toEqual([2, 3]);
  expect(b.end).toBe("2028-02-29");
});

it("flags a new collision even when one earlier collision disappears", () => {
  const a = task(1, "2027-01-10");
  const rows = [a, task(2, "2027-01-10"), task(3, "2027-01-20"), task(4, "2027-12-31")];
  const result = compareSchedule(rows, task(1, "2027-01-20"), []);
  expect(result.people[0].days).toEqual([1, 1, 1]);
  expect(result.people[0].full).toMatchObject({ day: "2027-01-20", increased: true });
  expect(result.full.finish).toBe("2027-12-31");
});

it("handles reassignment, triple overlap, missing endpoints and workload exclusions", () => {
  const day = "2027-01-01";
  const rows = [task(1, day), task(2, day), task(3, day, "", "소라"), task(4, "", day, "소라"),
    { ...task(5, day), kind: "Phase" }, { ...task(6, day), status: "Done" }, task(7, "", ""), task(8, day, day, "")];
  const result = compareSchedule(rows, task(1, day, day, "소라"), []);
  expect(result.full.missing).toBe(2);
  expect(result.people).toHaveLength(2);
  expect(result.people[0]).toMatchObject({ owner: "소라", days: [1, 1, 1] });
  expect(result.people[0].full?.increased).toBe(true);
  expect(result.people[0].full?.tasks).toHaveLength(3);
  expect(result.people[1].days).toEqual([1, 0, 0]);
});

it("does not count unassigned work together or infer missing end dates", () => {
  const a = task(1, "2027-01-01", "", "");
  const { current, full, people } = compareSchedule([a, { ...a, id: 2 }], { ...a, end: "2027-01-01" }, []);
  expect(current.finish).toBe("");
  expect(full.finish).toBe("2027-01-01");
  expect(people).toEqual([]);
});
