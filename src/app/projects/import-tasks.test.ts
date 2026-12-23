// @vitest-environment jsdom
import { expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { csvRows, workbook } from "./import-file";
import { review, autoMap, asDrafts } from "./import-tasks";
import { example } from "../api/openproject/example";
import { projectCsv } from "./project-csv";
import { tree } from "./model";

function read(csv: string) {
  const rows = csvRows(csv);
  return review(rows, autoMap(rows[0]), true);
}
it.each([true, false])(
  "round trips launch CSV and remaps IDs, English=%s",
  (en) => {
    const tasks = example().rows;
    const result = read(projectCsv(tasks, en));
    expect(result.errors).toEqual([]);
    const drafts = asDrafts(
      result.items.map((t) => t.task),
      tasks,
    );
    expect(drafts.every((t) => t.id < 0)).toBe(true);
    expect(tree(drafts).map((r) => r.depth)).toEqual(
      tree(tasks).map((r) => r.depth),
    );
    expect(drafts.map((r) => r.status)).toEqual(tasks.map((r) => r.status));
  },
);
it("parses quoted CSV and out-of-order references", () => {
  const r = read(
    '번호,업무명,상위 번호,설명\r\n2,"UI, ""QA""",1,"첫 줄\n두 번째"\r\n1,출시,,',
  );
  expect(r.errors).toEqual([]);
  expect(r.items[0].task).toMatchObject({
    parent: 2,
    title: 'UI, "QA"',
    description: "첫 줄\n두 번째",
  });
});
it.each([
  ["A,A,one", "Circular"],
  ["A,B,one", "Parent not found"],
  ["A,,one\nA,,two", "Duplicate"],
  ["A,,", "Missing"],
])("rejects invalid row %s", (line, error) => {
  expect(read("ID,Parent ID,Title\n" + line).errors.join(" ")).toContain(error);
});
it("rejects invalid dates, reversed dates and progress without rolling into next month", () => {
  expect(
    read(
      "Title;Start;End;Progress\na;2026-02-29;;200\nb;2026-12-10;2026-12-01;0",
    ).errors,
  ).toHaveLength(3);
});
it("rejects unterminated quotes and oversized files", () => {
  expect(() => csvRows('Title\n"bad')).toThrow();
  expect(() => csvRows("Title\n" + "abc\n".repeat(1001))).toThrow("limit");
});
it("reads shared strings, dates, 100 percent and literal 1 separately", () => {
  const bytes = zipSync({
    "xl/workbook.xml": strToU8(
      '<workbook xmlns:r="urn:rels"><sheets><sheet name="Tasks" r:id="r1"/></sheets></workbook>',
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      '<Relationships><Relationship Id="r1" Target="worksheets/sheet1.xml"/></Relationships>',
    ),
    "xl/styles.xml": strToU8(
      '<styleSheet><cellXfs><xf numFmtId="0"/><xf numFmtId="10"/></cellXfs></styleSheet>',
    ),
    "xl/sharedStrings.xml": strToU8("<sst><si><t>Task name</t></si></sst>"),
    "xl/worksheets/sheet1.xml": strToU8(
      '<worksheet><c r="A1" t="s"><v>0</v></c><c r="B1" t="inlineStr"><is><t>Progress</t></is></c><c r="C1" t="inlineStr"><is><t>Start date</t></is></c><c r="A2"><v>A</v></c><c r="B2" s="1"><v>1</v></c><c r="C2"><v>46376</v></c><c r="A3"><v>B</v></c><c r="B3"><v>1</v></c></worksheet>',
    ),
  });
  const rows = workbook(bytes)[0].read();
  const r = review(rows, autoMap(rows[0]), true, true);
  expect(r.errors).toEqual([]);
  expect(r.items.map((i) => i.task.progress)).toEqual([100, 1]);
  expect(r.items[0].task.start).toBe("2026-12-20");
});

it.each([false, true])("retains both link types on CSV round trip, English=%s", (en) => {
  const tasks = example().rows;
  tasks[6].predecessorIds = [5, 6];
  const csv = projectCsv(tasks, en);
  expect(csv).toContain(en ? "Predecessor IDs" : "선행 업무 번호");
  const result = read(csv);
  expect(result.errors).toEqual([]);
  const drafts = asDrafts(result.items.map((entry) => entry.task), tasks);
  expect(drafts[6].parent).toBe(drafts[3].id);
  expect(drafts[6].predecessorIds).toEqual([drafts[4].id, drafts[5].id]);
  const again = read(projectCsv(drafts, !en));
  expect(again.errors).toEqual([]);
  expect(again.items[6].task.predecessorIds).toEqual([5, 6]);
});

it.each([
  ["a,one,a", "Row 2 · A task cannot"],
  ['a,one,"b,#b"\nb,two,', "Row 2 · This predecessor is listed twice"],
  ["a,one,b", "Row 2 · Predecessor not found"],
  ["a,one,b\n\nb,two,c\nc,three,a", "Row 5 · These dependencies form a cycle"],
])("rejects invalid predecessor IDs in %s", (data, message) => {
  const result = read("ID,Title,Predecessor IDs\n" + data);
  expect(result.errors.join(" ")).toContain(message);
});

it("requires IDs, resolves forward references and reports a Korean cycle error", () => {
  expect(read("Title,Predecessors\nTask,2").errors[0]).toContain("ID column");
  const rows = csvRows("번호,업무명,선행 업무 번호\nA,검사,B\nB,작성,");
  expect(review(rows, autoMap(rows[0]), false).items[0].task.predecessorIds).toEqual([2]);
  rows[2][2] = "A";
  expect(review(rows, autoMap(rows[0]), false).errors).toEqual(["3행 · 선행 업무가 순환합니다."]);
});
