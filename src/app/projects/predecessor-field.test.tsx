import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { I18nProvider } from "@/components/i18n-provider";
import { example } from "../api/openproject/example";
import Projects from "./page";
import type { Drafts } from "./model";

vi.mock("@/lib/csrf", () => ({ csrfFetch: async () => Response.json(example()) }));
vi.mock("@/components/theme-toggle", () => ({ ThemeToggle: () => null }));

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

const key = "folio:projects:drafts";
const drafts = (): Drafts => JSON.parse(localStorage.getItem(key) ?? "{}");
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const details = () => within(screen.getByRole("dialog"));
const picker = () => details().getByRole("combobox", { name: /선행 업무 추가|Add predecessor/ });
const change = (element: HTMLElement, value: string | number) =>
  fireEvent.change(element, { target: { value: String(value) } });
const link = (id: number) => change(picker(), id);
async function start() {
  const page = render(<Projects />);
  await screen.findByText("제품 출시 예시");
  click("WBS");
  return page;
}

it("adds multiple predecessors outside the filter, restores them, then unlinks one", async () => {
  const page = await start();
  click("일정 미정 · 1");
  click(/키보드 탐색 점검/);
  expect(details().getByText(/상위 업무 · 2 · 제품 개발/)).toBeInTheDocument();
  expect(picker()).not.toHaveTextContent("키보드 탐색 점검");
  link(5);
  expect(picker()).not.toHaveTextContent("검색 화면 구현");
  link(6);
  expect(drafts()).toEqual({});
  click("변경사항 저장");
  expect(drafts()[7]).toEqual({ ...example().rows[6], predecessorIds: [5, 6] });
  expect(screen.getByText("선행 업무 · 2.1, 2.2")).toBeInTheDocument();
  click(/초안 변경 취소/);
  expect(drafts()).toEqual({});
  click(/다시 실행/);
  page.unmount();
  await start();
  click(/키보드 탐색 점검/);
  click(/해제 · 2.1 · 검색 화면 구현/);
  click("변경사항 저장");
  expect(drafts()[7].predecessorIds).toEqual([6]);
  click("대시보드");
  click("선행·후속");
  expect(screen.getByRole("combobox", { name: "순서 기준 업무" }).children).toHaveLength(2);
  click(/키보드 탐색 점검 기준으로 보기/);
  expect(screen.getByRole("button", { name: /모바일 레이아웃 조정 기준으로 보기/ })).toBeInTheDocument();
  click("상위·하위");
  expect(screen.getByRole("button", { name: /제품 개발 기준으로 보기/ })).toBeInTheDocument();
});

it("blocks an indirect cycle through hidden tasks even on form submission, then recovers", async () => {
  const rows = example().rows;
  localStorage.setItem(key, JSON.stringify({
    6: { ...rows[5], predecessorIds: [5] },
    7: { ...rows[6], predecessorIds: [6] },
  }));
  await start();
  change(screen.getByLabelText("업무 검색"), "검색 화면");
  click(/검색 화면 구현/);
  link(7);
  const alert = details().getByRole("alert");
  expect(alert).toHaveTextContent("선행 업무가 순환합니다");
  expect(alert).toHaveTextContent(/검색 화면 구현 → .*모바일 레이아웃 조정 → .*키보드 탐색 점검 → .*검색 화면 구현/);
  const save = details().getByRole("button", { name: "변경사항 저장" });
  expect(save).toBeDisabled();
  fireEvent.submit(save.closest("form")!);
  expect(drafts()[5]).toBeUndefined();
  click(/해제 · .*키보드 탐색 점검/);
  expect(details().queryByRole("alert")).toBeNull();
  link(3);
  click("변경사항 저장");
  expect(drafts()[5].predecessorIds).toEqual([3]);
});

it("prevents deleting a referenced local task until its successor unlinks it", async () => {
  await start();
  click("업무 추가");
  change(details().getByLabelText("업무명"), "검증 준비");
  change(details().getByRole("combobox", { name: "상위 업무" }), 4);
  link(3);
  click("변경사항 저장");
  const local = Object.values(drafts())[0];
  expect(local).toMatchObject({ parent: 4, predecessorIds: [3] });
  click(/전체 업무 · 10|전체 업무 11/);
  click(/키보드 탐색 점검/);
  link(local.id);
  click("변경사항 저장");
  click(/검증 준비/);
  expect(details().getByRole("button", { name: "초안 삭제" })).toBeDisabled();
  expect(details().getByText(/후속 업무에서 이 연결/)).toBeInTheDocument();
  fireEvent.click(details().getAllByRole("button", { name: "닫기" })[0]);
  click(/키보드 탐색 점검/);
  click(/해제 · .*검증 준비/);
  click("변경사항 저장");
  click(/검증 준비/);
  click("초안 삭제");
  expect(drafts()[local.id]).toBeUndefined();
  expect(drafts()[7].predecessorIds).toEqual([]);
});

it("shows English names and errors, preserving original titles across locales and Gantt edits", async () => {
  localStorage.setItem("folio_locale", "en");
  render(<I18nProvider><Projects /></I18nProvider>);
  await screen.findByText("Product launch (sample)");
  click("Dependencies");
  expect(screen.getByText(/No linked tasks/)).toBeInTheDocument();
  click("WBS");
  click(/Build the search page/);
  expect(picker()).toHaveTextContent("Summarize interviews");
  link(2);
  click("Save changes");
  expect(drafts()[5]).toEqual({ ...example().rows[4], predecessorIds: [2] });
  click(/Summarize interviews/);
  link(5);
  expect(details().getByRole("alert")).toHaveTextContent("These dependencies form a cycle");
  click(/Unlink · .*Build the search page/);
  click("Save changes");
  click("한국어로 전환");
  click("간트차트");
  fireEvent.keyDown(screen.getByRole("button", { name: /^검색 화면 구현 ·/ }), { key: "ArrowRight" });
  expect(drafts()[5].predecessorIds).toEqual([2]);
  expect(drafts()[5].start).not.toEqual(example().rows[4].start);
});

it("keeps projects isolated and rejects a stale tab without losing the pending link", async () => {
  await start();
  click("템플릿");
  click("소프트웨어 개발");
  click("프로젝트 만들기");
  click(/핵심 기능 구현/);
  expect(picker()).not.toHaveTextContent("키보드 탐색 점검");
  const id = within(picker()).getByRole("option", { name: /개발 범위 확정/ }).getAttribute("value")!;
  link(Number(id));
  click("변경사항 저장");
  expect(drafts()).toEqual({});
  const projectKey = "folio:projects:projects";
  const saved: Drafts = JSON.parse(localStorage.getItem(projectKey)!)[0].drafts;
  expect(Object.values(saved).find((t) => t.title.includes("핵심 기능 구현"))?.predecessorIds).toEqual([Number(id)]);
  change(screen.getByRole("combobox", { name: "프로젝트" }), 0);
  click(/키보드 탐색 점검/);
  link(5);
  localStorage.setItem(key, JSON.stringify({ 7: { ...example().rows[6], predecessorIds: [6] } }));
  click("변경사항 저장");
  expect(details().getByRole("alert")).toHaveTextContent("다른 탭");
  expect(details().getByRole("button", { name: /해제 · .*검색 화면 구현/ })).toBeInTheDocument();
  expect(drafts()[7].predecessorIds).toEqual([6]);
});

it("allows repair of missing references without losing other fields", async () => {
  const task = { ...example().rows[6], predecessorIds: [101, 5] };
  localStorage.setItem(key, JSON.stringify({ 7: task }));
  await start();
  click(/키보드 탐색 점검/);
  expect(details().getByRole("alert")).toHaveTextContent("선행 업무를 찾을 수 없습니다");
  click("해제 · #101");
  click("변경사항 저장");
  expect(drafts()[7]).toEqual({ ...task, predecessorIds: [5] });
});

it("narrows long lists by WBS number or name without submitting or changing the page filter", async () => {
  const extra: Drafts = {};
  for (let i = 1; i <= 20; i++) {
    extra[-i] = { ...example().rows[1], id: -i, title: "검사 " + i, parent: null };
  }
  localStorage.setItem(key, JSON.stringify(extra));
  await start();
  const filter = screen.getByLabelText("업무 검색");
  change(filter, "키보드");
  click(/키보드 탐색 점검/);
  const search = details().getByRole("searchbox", { name: "선행 업무 검색" });
  change(search, "해당 없음");
  expect(picker()).toBeDisabled();
  change(search, "22.1");
  expect(picker()).toHaveTextContent("검색 화면 구현");
  expect(picker()).not.toHaveTextContent("검사 20");
  change(search, "검사 20");
  fireEvent.keyDown(search, { key: "Enter" });
  expect(picker()).toHaveFocus();
  expect(picker()).toHaveTextContent("검사 20");
  link(-20);
  expect(search).toHaveValue("");
  click("변경사항 저장");
  expect(drafts()[7].predecessorIds).toEqual([-20]);
  expect(filter).toHaveValue("키보드");
});
