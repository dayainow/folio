import { expect, it } from "vitest";
import { example } from "../api/openproject/example";
import { searchIndex, searchProject, type MenuItem } from "./project-search";

const menu: MenuItem[] = [
  { title: "Weekly workload", destination: { kind: "view", index: 6 } },
  { title: "My drafts", destination: { kind: "scope", index: -2 } },
  { title: "Add task", destination: { kind: "create" } },
];
const rows = example().rows;
const entries = searchIndex(menu, rows, "미배정");
const find = (q: string) => searchProject(entries, q).map(item => item.title);

it("lists menus and tasks in stable source order on blank input", () => {
  expect(find("   ")).toEqual([...menu, ...rows].map(item => item.title));
});

it("normalizes full-width, mixed case, whitespace and decomposed Hangul", () => {
  expect(find(" ＷｅＥＫＬＹ    WORK ")).toEqual(["Weekly workload"]);
  expect(find("키보드".normalize("NFD"))).toEqual(["키보드 탐색 점검"]);
});

it("matches assignees and task names together in either order", () => {
  expect(find("소라 모바일")).toEqual(["모바일 레이아웃 조정"]);
  expect(find("모바일 소라")).toEqual(find("소라 모바일"));
  expect(find("미배정")).toEqual(["키보드 탐색 점검", "사용 안내서 작성"]);
});

it("prioritizes a full title over prefixes and substrings without changing IDs", () => {
  const tasks = ["Plan tasks", "Plan", "My plan", "Plan"].map((title, i) => ({ ...rows[i], title }));
  const results = searchProject(searchIndex([], tasks, ""), "plan");
  expect(results.map(r => r.id)).toEqual(["#2", "#4", "#1", "#3"]);
  expect(tasks[0].title).toBe("Plan tasks");
});

it("distinguishes exact #IDs from hierarchical numbers and draft IDs", () => {
  expect(find("#1")).toEqual(["제품 설계"]);
  expect(find("2.3")).toEqual(["키보드 탐색 점검"]);
  expect(find("#7 미배정")).toEqual(["키보드 탐색 점검"]);
  expect(find("#7 소라")).toEqual([]);
  const local = searchIndex([], [{ ...rows[6], id: -1, parent: null }], "");
  expect(searchProject(local, "#-1")[0].title).toBe("키보드 탐색 점검");
});

it("finds both ends of a 1,000-task project with duplicate titles", () => {
  const tasks = Array.from({ length: 1000 }, (_, i) => ({ ...rows[0], id: i + 1, title: "Launch" }));
  const index = searchIndex([], tasks, "");
  expect(searchProject(index, "launch")).toHaveLength(1000);
  expect(searchProject(index, "#1")).toHaveLength(1);
  expect(searchProject(index, "#1000")[0].number).toBe("1000");
});

it("does not search descriptions or return unrelated results", () => {
  expect(find("브라우저")).toEqual([]);
  expect(find("no such name")).toEqual([]);
});

it("accepts the displayed WBS prefix and does not treat a literal #ID in a name as a second ID", () => {
  expect(find("WBS 2.3")).toEqual(["키보드 탐색 점검"]);
  const duplicate = { ...rows[0], title: "#7 별도 점검" };
  const index = searchIndex([], [duplicate, rows[6]], "");
  expect(searchProject(index, "#7").map(item => item.id)).toEqual(["#7"]);
});
