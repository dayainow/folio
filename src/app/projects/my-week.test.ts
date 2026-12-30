import { expect, it } from "vitest";
import { example } from "../api/openproject/example";
import { weeklyDraft } from "./my-week";

it("selects only this week's dated completions for the stored assignee and excludes reopened results", () => {
  const base = example().rows[2];
  const done = (id: number, day: number) => ({
    ...base, id, title: "task" + id, outcome: "result" + id, actual: { finished: new Date(2026, 11, day, 12).toISOString() }
  });
  const stored = [
    done(1, 28), done(2, 27), done(3, 31), { ...done(4, 28), owner: "준" },
    { ...done(5, 28), status: "In Progress", progress: 65 }, { ...done(6, 29), actual: undefined },
    { ...done(7, 29), status: "Backlog", start: "2027-01-06", end: "2027-01-08" },
    { ...done(8, 29), status: "Blocked" }, done(9, 29),
  ];
  const text = weeklyDraft({
    rows: stored.map(row => ({ ...row, owner: "Sora" })),
    byId: new Map(stored.map(row => [row.id, row])), owner: "소라", label: () => "Sora",
    parents: new Map([[9, true]]), en: true, today: "2026-12-30",
  });
  expect(text).toContain("2026-12-28 – 2027-01-03 · Sora");
  expect(text).toContain("task1 — result1");
  expect(text).toContain("task5 · 65%");
  expect(text).toContain("Next week\n• task7");
  expect(text).toContain("Waiting\n• task8");
  expect(text).not.toMatch(/task[23469]|result[2-9]/);
});

it.each([false, true])("shows last week's unfinished work once and honours local Monday and reopening (en=%s)", en => {
  const base = { ...example().rows[2], owner: "소라", start: "", end: "", status: "In Progress", progress: 45 };
  const sunday = new Date(2027, 0, 3, 23, 59).toISOString();
  const monday = new Date(2027, 0, 4, 0, 0).toISOString();
  const rows = [
    { ...base, id: 1, title: "지난주 마감", end: "2026-12-28", status: "Backlog" },
    { ...base, id: 2, title: "일요일 착수", actual: { started: sunday } },
    { ...base, id: 3, title: "월요일 착수", actual: { started: monday } },
    { ...base, id: 4, title: "재개", end: "2027-01-03", actual: { reopened: [{ at: monday, finished: sunday, by: "소라" }] } },
    { ...base, id: 5, title: "동료", owner: "준", start: "2026-12-30" },
  ];
  const text = weeklyDraft({ rows, byId: new Map(rows.map(row => [row.id, row])), parents: new Map(),
    owner: "소라", label: s => s, en, today: "2027-01-04" });
  const section = text.split("\n\n")[1];
  expect(section).toContain(en ? "From last week" : "지난주부터 이어진 일");
  expect(section).toContain("지난주 마감");
  expect(section).toContain("일요일 착수 · 45%");
  expect(section).not.toMatch(/월요일 착수|재개|동료/);
  expect(text.match(/일요일 착수/g)).toHaveLength(1);
});
