import { expect, it } from "vitest";
import {
  tree,
  wbsNumbers,
  scheduleText,
  withAncestors,
  interval,
  monthDays,
  hours,
  type Task,
} from "./model";

const rows = [1, 2, 3, 4].map(
  (id) => ({ id, parent: id === 1 ? null : id - 1 }) as Task,
);
it("검색된 하위 업무의 상위 경로를 한 번만 포함한다", () => {
  const list = withAncestors(rows.slice(2), rows);
  expect(tree(list).map((r) => r.depth)).toEqual([0, 1, 2, 3]);
  expect(tree(list, [2]).map((r) => r.task.id)).toEqual([1, 2]);
});
it("상위 업무가 조회 범위 밖이면 독립적으로 표시한다", () => {
  expect(tree(rows.slice(2))[0].depth).toBe(0);
});
it("빈 날짜와 하루짜리 마일스톤을 구별한다", () => {
  expect(interval({ ...rows[0], start: "", end: "" })).toEqual(["", ""]);
  expect(interval({ ...rows[0], start: "", end: "2026-12-31" })).toEqual([
    "2026-12-31",
    "2026-12-31",
  ]);
});
it("윤년과 월 경계를 현지 날짜로 계산한다", () => {
  expect(monthDays(new Date(2028, 1, 10)).at(-1)).toBe("2028-02-29");
  expect(monthDays(new Date(2026, 12, 1))[0]).toBe("2027-01-01");
});
it("OpenProject의 기간을 시간으로 표시한다", () => {
  expect(hours("P1DT2H30M")).toBe(26.5);
  expect(hours("PT12H")).toBe(12);
});

it("WBS 번호는 형제와 최상위 단계에서 하위 순번을 초기화한다", () => {
  const tasks = [...rows, { ...rows[1], id: 5 }, { ...rows[0], id: 6 }];
  expect([...wbsNumbers(tasks).values()]).toEqual([
    "1", "1.1", "1.1.1", "1.1.1.1", "1.2", "2",
  ]);
});
it("날짜 한쪽만 있는 업무를 하루 일정으로 오인하지 않는다", () => {
  const task = { ...rows[0], start: "", end: "2027-01-04" };
  expect(scheduleText(task)).toBe("종료 2027-01-04");
  expect(scheduleText({ ...task, kind: "Milestone" })).toBe("2027-01-04");
  expect(scheduleText({ ...task, end: "" })).toBe("일정 미정");
});
