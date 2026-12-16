import { expect, it } from "vitest";
import { projectCsv } from "./project-csv";
import { example } from "../api/openproject/example";

it("exports only requested rows and excludes notes", () => {
  const item = example().rows[6];
  const csv = projectCsv([{ ...item, title: '검토, "확인"\n추가' }]);
  expect(csv.startsWith("\ufeff")).toBe(true);
  expect(csv).toContain('"#7","#4","검토, ""확인""\n추가"');
  expect(csv).not.toContain(item.description);
  expect(csv).not.toContain(example().rows[0].title);
});
it.each(["=1+1", "   -3", "\t+1", "\n@SUM(A1)", "＝1"])(
  "guards spreadsheet formula %s",
  (owner) => {
    expect(projectCsv([{ ...example().rows[0], owner }])).toContain(
      "\"'" + owner + '"',
    );
  },
);
