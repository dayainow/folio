import { expect, it } from "vitest";
import { csvRows, pastedRows } from "./import-file";
import { autoMap, review } from "./import-tasks";
import { projectCsv } from "./project-csv";

it("keeps tabs, quoted line breaks, escaped quotes and empty cells in Excel text", () => {
  const rows = pastedRows('\uFEFF계획, 1차; QA\r\n번호\t업무명\t설명\t담당자\r\n1\tUI, "QA"\t"첫 줄\r\n둘째\t""점검"""\t\r\n');
  expect(rows).toEqual([
    ["계획, 1차; QA"],
    ["번호", "업무명", "설명", "담당자"],
    ["1", 'UI, "QA"', '첫 줄\n둘째\t"점검"', ""],
  ]);
  expect(review(rows, autoMap(rows[1]), false, false, false, 1).errors).toEqual([]);
});

it("keeps a one-column list intact and ignores blank rows without renumbering errors", () => {
  const rows = pastedRows("Title\rPlan, build; test\r\rReview\r");
  const result = review(rows, autoMap(rows[0]), true);
  expect(result.items.map(i => [i.row, i.task.title])).toEqual([[2, "Plan, build; test"], [4, "Review"]]);
});

it("keeps formula-like values literal and protects CSV exports", () => {
  const rows = pastedRows("Title\tOwner\n=2+2\t@pilot");
  const result = review(rows, autoMap(rows[0]), true);
  expect(result.items[0].task).toMatchObject({ title: "=2+2", owner: "@pilot" });
  expect(csvRows(projectCsv([result.items[0].task], true))[1]).toEqual(expect.arrayContaining(["'=2+2", "'@pilot"]));
});

it("uses displayed dates and percentages rather than guessing Excel serial numbers", () => {
  const rows = pastedRows("Title\tStart\tProgress\nLaunch\t2027. 1. 9.\t50%\nReview\t46376\t0.5");
  const result = review(rows, autoMap(rows[0]), true);
  expect(result.items[0].task).toMatchObject({ start: "2027-01-09", progress: 50 });
  expect(result.errors).toEqual(["Row 3 · Use valid YYYY-MM-DD dates.", "Row 3 · Progress must be a whole number from 0 to 100."]);
});

it("preserves row numbers for a cycle including the first data row without headers", () => {
  const rows = pastedRows("a\tAlpha\tb\n\nb\tBeta\ta");
  const result = review(rows, autoMap(["ID", "Title", "Predecessors"]), true, false, false, -1);
  expect(result.errors).toEqual(["Row 3 · These dependencies form a cycle."]);
});

it("accepts the inclusive row and column limits", () => {
  const rows = pastedRows("Title" + "\t".repeat(99) + "\n" + "Check\n".repeat(1000));
  expect(rows[0]).toHaveLength(100);
  expect(review(rows, autoMap(rows[0]), true).items).toHaveLength(1000);
});

it("enforces byte limits on UTF-8 before parsing", () => {
  expect(() => pastedRows("가".repeat(1024 * 1024 + 1))).toThrow("limit");
});

it.each([
  ["whitespace", "\t \r\n", "empty"],
  ["unclosed cell", 'Title\tNotes\nA\t"oops', "csv"],
  ["text after a quote", 'Title\tNotes\nA\t"oops"x', "csv"],
  ["extra row", "Title\n" + "A\n".repeat(1001), "limit"],
  ["extra column", "Title\n" + "\t".repeat(100), "limit"],
])("rejects %s", (_, text, code) => {
  expect(() => pastedRows(text)).toThrow(code);
});
