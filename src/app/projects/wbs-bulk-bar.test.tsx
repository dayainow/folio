import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { I18nProvider } from "@/components/i18n-provider";
import { example } from "../api/openproject/example";
import type { Drafts } from "./model";
import Projects from "./page";

vi.mock("@/lib/csrf", () => ({ csrfFetch: async () => Response.json(example()) }));
vi.mock("@/components/theme-toggle", () => ({ ThemeToggle: () => null }));

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

const key = "folio:projects:drafts";
const read = (): Drafts => JSON.parse(localStorage.getItem(key) ?? "{}");
const rows = example().rows;
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const check = (name: RegExp) => screen.getByRole("checkbox", { name });
const toggle = (name: RegExp, shiftKey = false) => fireEvent.click(check(name), { shiftKey });
const all = /보이는 업무 전체 선택|Select visible tasks/;
const field = (name: string) => screen.getByLabelText(name);
const change = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
const selected = () => screen.queryAllByRole("checkbox", { checked: true }).filter(el => !el.closest(".wpBulk"));

async function start(drafts: Drafts = {}, en = false) {
  localStorage.setItem("folio_locale", en ? "en" : "ko");
  localStorage.setItem(key, JSON.stringify(drafts));
  const page = render(<I18nProvider><Projects /></I18nProvider>);
  await screen.findByText(en ? "Product launch (sample)" : "제품 출시 예시");
  click("WBS");
  return page;
}

it("applies only to unassigned matches, skips context parents and undoes and redoes both fields together", async () => {
  const before = { 7: { ...rows[6], predecessorIds: [5] } };
  await start(before);
  click("미배정 · 2");
  expect(screen.getAllByRole("checkbox")).toHaveLength(3);
  expect(screen.queryByRole("checkbox", { name: /제품 개발/ })).toBeNull();
  toggle(/키보드 탐색/);
  expect(check(all)).toBePartiallyChecked();
  toggle(all);
  expect(check(all)).toBeChecked();
  expect(selected()).toHaveLength(2);
  expect(button("0건 적용")).toBeDisabled();
  change("담당자 변경", "owner:소라");
  change("상태 변경", "In Progress");
  expect(read()).toEqual(before);
  const writes = vi.spyOn(localStorage, "setItem");
  click("2건 적용");
  expect(writes).toHaveBeenCalledTimes(1);
  const after = {
    7: { ...before[7], owner: "소라", status: "In Progress", actual: { started: expect.any(String) } },
    9: { ...rows[8], owner: "소라", status: "In Progress", actual: { started: expect.any(String) } },
  };
  expect(read()).toEqual(after);
  expect(button("미배정 · 0")).toHaveAttribute("aria-pressed", "true");
  expect(check(all)).toBeDisabled();
  click(/초안 변경 취소 \(1\).*일괄 편집 2건/);
  expect(read()).toEqual(before);
  expect(selected()).toHaveLength(0);
  click(/다시 실행.*일괄 편집 2건/);
  expect(read()).toEqual(after);
});

it("selects a shift range, then drops children on collapse without silently selecting them on expand", async () => {
  await start();
  toggle(/검색 화면 구현/);
  toggle(/키보드 탐색/, true);
  expect(selected()).toHaveLength(3);
  toggle(/출시 승인/);
  click("제품 개발 하위 업무");
  expect(selected()).toEqual([check(/출시 승인/)]);
  click("제품 개발 하위 업무");
  expect(selected()).toHaveLength(1);
  change("상태 변경", "Done");
  click("1건 적용");
  expect(read()).toEqual({ 10: { ...rows[9], status: "Done", progress: 100, actual: { finished: expect.any(String), previous: { status: "Backlog", progress: 0 } } } });
  click("모두 접기");
  toggle(all);
  expect(selected()).toHaveLength(3);
  click("모두 펼치기");
  expect(check(all)).toBePartiallyChecked();
  expect(selected()).toHaveLength(3);
});

it("keeps a filter that loses its last match and restores every assignment in a single undo", async () => {
  await start();
  change("담당자", "owner:준");
  toggle(all);
  change("담당자 변경", "clear");
  click("4건 적용");
  expect(Object.keys(read())).toEqual(["2", "4", "5", "10"]);
  expect(Object.values(read()).every(t => t.owner === "")).toBe(true);
  expect(field("담당자")).toHaveDisplayValue("준");
  expect(screen.getByText("표시할 업무가 없습니다.")).toBeInTheDocument();
  click(/초안 변경 취소/);
  expect(read()).toEqual({});
  expect(screen.getAllByRole("checkbox")).toHaveLength(5);
});

it("clears pending edits on Escape, clear, search, filter and view changes", async () => {
  await start();
  toggle(all);
  change("상태 변경", "Done");
  fireEvent.keyDown(check(all), { key: "Escape" });
  expect(selected()).toHaveLength(0);
  toggle(all);
  expect(field("상태 변경")).toHaveValue("");
  click("선택 해제");
  expect(selected()).toHaveLength(0);
  toggle(all);
  change("업무 검색", "화면");
  expect(selected()).toHaveLength(0);
  toggle(all);
  expect(selected()).toHaveLength(2);
  change("상태 필터", "Review");
  expect(selected()).toHaveLength(0);
  toggle(all);
  click("칸반 보드");
  click("WBS");
  expect(selected()).toHaveLength(0);
  expect(read()).toEqual({});
  expect(screen.queryByRole("button", { name: /초안 변경 취소/ })).toBeNull();
});

it("limits the batch to the saved view and counts just changed tasks", async () => {
  await start();
  toggle(all);
  change("저장된 보기", "0");
  expect(selected()).toHaveLength(0);
  toggle(all);
  expect(selected()).toHaveLength(3);
  change("상태 변경", "Backlog");
  expect(button("0건 적용")).toBeDisabled();
  expect(screen.getByText("선택한 업무가 모두 같은 값입니다.")).toBeInTheDocument();
  change("담당자 변경", "owner:준");
  click("2건 적용");
  expect(read()).toEqual({ 7: { ...rows[6], owner: "준" }, 9: { ...rows[8], owner: "준" } });
});

it("stores raw sample values through a language switch and subsequent individual edit", async () => {
  await start({}, true);
  toggle(/Adjust the mobile layout/);
  toggle(/Check keyboard navigation/);
  change("Change assignee", "owner:준");
  expect(field("Change assignee")).toHaveDisplayValue("Jun");
  change("Change status", "Review");
  click("한국어로 전환");
  expect(field("담당자 변경")).toHaveDisplayValue("준");
  click("Switch to English");
  click("Apply (2)");
  expect(read()).toEqual({
    6: { ...rows[5], owner: "준", status: "Review", actual: { started: expect.any(String) } },
    7: { ...rows[6], owner: "준", status: "Review", actual: { started: expect.any(String) } },
  });
  click(/Check keyboard navigation/);
  const dialog = within(screen.getByRole("dialog"));
  fireEvent.change(dialog.getByLabelText("Description"), { target: { value: "QA" } });
  click("Save changes");
  expect(read()[7]).toEqual({ ...rows[6], owner: "준", status: "Review", actual: { started: expect.any(String) }, description: "QA" });
  click(/Undo \(2\)/);
  click(/Undo \(1\).*Bulk edit \(2\)/);
  expect(read()).toEqual({});
});

it("rejects blank new names and saves trimmed names without leaking sample translations", async () => {
  const page = await start({}, true);
  toggle(/Review the onboarding/);
  change("Change assignee", "new");
  change("Change status", "Review");
  change("New assignee", "    ");
  expect(button("Apply (0)")).toBeDisabled();
  change("New assignee", "  제품 개발  ");
  click("Apply (1)");
  expect(read()[3]).toEqual({ ...rows[2], owner: "제품 개발", status: "Review", progress: 0 });
  page.unmount();
  render(<I18nProvider><Projects /></I18nProvider>);
  await screen.findByText("Product launch (sample)");
  click("WBS");
  expect(field("Assignee")).toHaveTextContent("제품 개발");
  expect(screen.getByText("제품 개발", { selector: ".wpTable span" })).toBeInTheDocument();
  expect(selected()).toHaveLength(0);
});

it("keeps redo after a no-op and clears it only when another change succeeds", async () => {
  await start();
  toggle(/출시 승인/);
  change("상태 변경", "Review");
  click("1건 적용");
  click(/초안 변경 취소/);
  toggle(/출시 승인/);
  change("상태 변경", "Backlog");
  expect(button("0건 적용")).toBeDisabled();
  expect(button(/다시 실행/)).toBeEnabled();
  change("담당자 변경", "clear");
  click("1건 적용");
  expect(read()).toEqual({ 10: { ...rows[9], owner: "" } });
  expect(screen.queryByRole("button", { name: /다시 실행/ })).toBeNull();
});

it("keeps selection and draft controls intact on a stale write, with no partial save", async () => {
  await start();
  toggle(all);
  change("상태 변경", "Review");
  const newer = { 8: { ...rows[7], title: "다른 탭" } };
  localStorage.setItem(key, JSON.stringify(newer));
  click("6건 적용");
  expect(screen.getByRole("alert")).toHaveTextContent("다른 탭");
  expect(read()).toEqual(newer);
  expect(selected()).toHaveLength(10);
  expect(field("상태 변경")).toHaveValue("Review");
  expect(screen.queryByRole("button", { name: /초안 변경 취소/ })).toBeNull();
});

it("isolates matching task IDs across local projects, including history after switching projects", async () => {
  const projectKey = "folio:projects:projects";
  const drafts = {
    [-2]: { ...rows[4], id: -2, title: "A", parent: null, owner: "", status: "Blocked" },
    [-1]: { ...rows[6], id: -1, title: "B", parent: -2, predecessorIds: [-2] },
  };
  const projects = [{ id: 1, name: "Pilot", drafts }, { id: 2, name: "Plan", drafts }];
  const stored = () => JSON.parse(localStorage.getItem(projectKey)!);
  localStorage.setItem(projectKey, JSON.stringify(projects));
  sessionStorage.setItem("folio:projects:activeProject", "1");
  await start();
  toggle(all);
  change("프로젝트", "2");
  expect(selected()).toHaveLength(0);
  toggle(all);
  change("담당자 변경", "new");
  change("새 담당자", "QA");
  change("상태 변경", "Blocked");
  click("2건 적용");
  expect(stored()[0]).toEqual(projects[0]);
  expect(stored()[1].drafts[-1]).toEqual({ ...drafts[-1], owner: "QA", status: "Blocked" });
  expect(read()).toEqual({});
  change("프로젝트", "1");
  click(/초안 변경 취소.*Plan/);
  expect(stored()).toEqual(projects);
  expect(field("프로젝트")).toHaveDisplayValue("Plan");
  click(/다시 실행/);
  expect(stored()[1].drafts[-2].owner).toBe("QA");
});

it("supports a literal wildcard as a new name without turning the assignee filter into select-all", async () => {
  await start();
  toggle(/출시 승인/);
  change("담당자 변경", "new");
  change("새 담당자", "*");
  click("1건 적용");
  change("담당자", "owner:*");
  toggle(all);
  expect(selected()).toEqual([check(/출시 승인/)]);
  change("담당자", "*");
  expect(screen.getAllByRole("checkbox")).toHaveLength(11);
});

it("recovers from a storage failure without consuming undo or losing the entered name", async () => {
  await start();
  toggle(/인터뷰 결과/);
  toggle(/출시 승인/);
  change("담당자 변경", "new");
  change("새 담당자", "QA");
  vi.spyOn(localStorage, "setItem").mockImplementationOnce(() => { throw new Error("quota"); });
  click("2건 적용");
  expect(screen.getByRole("alert")).toHaveTextContent("저장 공간");
  expect(read()).toEqual({});
  expect(field("새 담당자")).toHaveValue("QA");
  expect(selected()).toHaveLength(2);
  click("2건 적용");
  expect(read()).toEqual({ 2: { ...rows[1], owner: "QA" }, 10: { ...rows[9], owner: "QA" } });
  expect(screen.queryByRole("alert")).toBeNull();
  click(/초안 변경 취소 \(1\)/);
  expect(read()).toEqual({});
});

it("does not revive a hidden selection when a translated search loses all matches", async () => {
  await start();
  change("업무 검색", "화면");
  toggle(all);
  change("상태 변경", "Done");
  click("Switch to English");
  expect(screen.getByText("No tasks to display.")).toBeInTheDocument();
  click("한국어로 전환");
  expect(selected()).toHaveLength(0);
  expect(read()).toEqual({});
});
