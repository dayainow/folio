import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { I18nProvider } from "@/components/i18n-provider";
import { example } from "../api/openproject/example";
import { iso, type Drafts } from "./model";
import { readWorkspace } from "./project-workspace";
import * as csv from "./project-csv";
import Projects from "./page";

vi.mock("@/lib/csrf", () => ({ csrfFetch: async () => Response.json(example()) }));
vi.mock("@/components/theme-toggle", () => ({ ThemeToggle: () => null }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

const key = "folio:projects:";
const read = () => readWorkspace(key);
const date = "2026-12-17";
const rows = example().rows;
const drafts = {
  6: { ...rows[5], start: "2026-12-11", end: "2026-12-18" },
  7: { ...rows[6], owner: "소라", start: date, end: "2026-12-19" },
};
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const results = () => within(screen.getByRole("region", { name: /선택한 업무|Selected tasks/ }));
const details = () => within(screen.getByRole("dialog"));
const mount = () => render(<I18nProvider><Projects /></I18nProvider>);

async function start(en = false, initial: Drafts = drafts) {
  localStorage.setItem("folio_locale", en ? "en" : "ko");
  localStorage.setItem(key + "drafts", JSON.stringify(initial));
  const page = mount();
  await screen.findByText(en ? "Product launch (sample)" : "제품 출시 예시");
  click(en ? "Weekly workload" : "주간 배정");
  change(en ? "Jump to date" : "날짜로 이동", date);
  return page;
}

it("opens either exact task from a busy day, saves a reassignment, undoes and redoes it", async () => {
  await start();
  click("소라 · 2026-12-17 · 2건 · 겹침");
  expect(results().getByRole("heading")).toHaveTextContent("소라 · 2026-12-17 · 2건");
  expect(results().getAllByText("겹침 · 12/17, 12/18")).toHaveLength(2);
  click(/^2.3 키보드 탐색 점검/);
  expect(details().getByLabelText("업무명")).toHaveValue("키보드 탐색 점검");
  change("업무 담당자", "owner:준");
  click("변경사항 저장");
  expect(read().drafts[7]).toEqual({ ...drafts[7], owner: "준" });
  expect(button("겹친 업무 · 0")).toBeInTheDocument();
  expect(results().queryByText(/키보드/)).toBeNull();
  expect(results().getByText(/모바일 레이아웃/)).toBeInTheDocument();
  click(/초안 변경 취소/);
  expect(button("겹친 업무 · 2")).toBeInTheDocument();
  click(/다시 실행/);
  expect(button("준 · 2026-12-17 · 1건")).toBeInTheDocument();
});

it("unfolds the WBS and focuses the correct child while keeping the search and the selected week", async () => {
  await start();
  click("WBS");
  click("모두 접기");
  click("주간 배정");
  change("업무 검색", "키보드");
  click("소라 · 2026-12-17 · 1건");
  click("WBS에서 보기 · 2.3 키보드 탐색 점검");
  expect(screen.getByLabelText("업무 검색")).toHaveValue("키보드");
  expect(document.activeElement).toHaveTextContent("키보드 탐색 점검");
  expect(screen.getByText(/상위 ·/)).toBeInTheDocument();
  expect(screen.queryByRole("checkbox", { checked: true })).toBeNull();
  click("주간 배정");
  expect(screen.getByLabelText("날짜로 이동")).toHaveValue(date);
  expect(results().getByRole("heading")).toHaveTextContent("소라 · 2026-12-17");
});

it("reveals a child previously hidden by a collapse even without a filter change", async () => {
  await start();
  click("WBS");
  click("모두 접기");
  expect(screen.queryByText(/키보드 탐색/)).toBeNull();
  click("주간 배정");
  click("WBS에서 보기 · 2.3 키보드 탐색 점검");
  expect(document.activeElement).toHaveTextContent("키보드 탐색 점검");
  expect(button("출시 준비 하위 업무")).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(document.activeElement!);
  expect(details().getByLabelText("업무명")).toHaveValue("키보드 탐색 점검");
});

it("keeps selection on language changes and stores the raw assignee on an English sample edit", async () => {
  await start(true);
  click("Sora · 2026-12-17 · 2 tasks · Overlap");
  click("한국어로 전환");
  expect(results().getByRole("heading")).toHaveTextContent("소라 · 2026-12-17 · 2건");
  click("Switch to English");
  click(/^2.2 Adjust the mobile layout/);
  expect(details().getByLabelText("Task assignee")).toHaveDisplayValue("Sora");
  change("Task assignee", "owner:준");
  click("Save changes");
  expect(read().drafts[6]).toEqual({ ...drafts[6], owner: "준" });
  click("한국어로 전환");
  click("준 · 2026-12-17 · 1건");
  expect(results().getByText(/모바일 레이아웃/)).toBeInTheDocument();
});

it("supports new names, collision-safe sample labels and clearing an assignee", async () => {
  await start(true);
  click(/^2.3 Check keyboard navigation/);
  change("Task assignee", "new");
  change("New assignee", "  Sora  ");
  click("Save changes");
  expect(read().drafts[7].owner).toBe("Sora");
  expect(button("Sora (소라) · 2026-12-17 · 1 task")).toBeInTheDocument();
  click("Sora · 2026-12-17 · 1 task");
  click(/^2.3 Check keyboard navigation/);
  change("Task assignee", "owner:");
  click("Save changes");
  expect(read().drafts[7].owner).toBe("");
  click("Unassigned · 2026-12-17 · 1 task");
  expect(results().getByText(/Check keyboard/)).toBeInTheDocument();
});

it("allows scheduling and assigning the undated sample from a different week", async () => {
  await start(false, { 6: drafts[6] });
  click("일정 미정 · 1");
  click(/^2.3 키보드 탐색 점검/);
  change("시작일", date);
  change("종료일", "2026-12-19");
  change("업무 담당자", "owner:소라");
  click("변경사항 저장");
  expect(button("일정 미정 · 0")).toBeInTheDocument();
  click("겹친 업무 · 2");
  expect(results().getByText(/모바일 레이아웃/)).toBeInTheDocument();
  expect(results().getByText(/키보드 탐색/)).toBeInTheDocument();
});

it("navigates empty weeks and locates the first overlap directly", async () => {
  await start();
  change("날짜로 이동", "2030-01-01");
  expect(screen.getByText(/이 기간에 예정된 업무 없음/)).toBeInTheDocument();
  expect(button("CSV 다운로드")).toBeDisabled();
  click("첫 겹침 · 2026-12-17 →");
  expect(results().getByRole("heading")).toHaveTextContent("겹친 업무 · 2건");
  click("다음 주");
  expect(screen.getByLabelText("날짜로 이동")).toHaveValue("2026-12-21");
  click("이전 주");
  expect(screen.getByLabelText("날짜로 이동")).toHaveValue("2026-12-14");
  click("이번 주");
  expect(screen.getByLabelText("날짜로 이동")).toHaveValue(iso(new Date()));
});

it("respects scope, assignee and status filters and exports only the selected tasks once", async () => {
  const download = vi.spyOn(csv, "downloadTasks").mockImplementation(() => {});
  await start();
  click("겹친 업무 · 2");
  click("CSV 다운로드");
  expect(download).toHaveBeenCalledWith([drafts[6], drafts[7]], false);
  change("상태 필터", "Backlog");
  expect(button("겹친 업무 · 0")).toBeInTheDocument();
  change("상태 필터", "*");
  change("담당자", "owner:준");
  expect(button("겹친 업무 · 0")).toBeInTheDocument();
  change("저장된 보기", "0");
  expect(button("소라 · 2026-12-17 · 1건")).toBeInTheDocument();
  expect(screen.queryByText(/모바일 레이아웃/)).toBeNull();
});

it("includes completed work on request and when Done is the only status", async () => {
  await start(false, { ...drafts, 7: { ...drafts[7], status: "Done" } });
  expect(button("겹친 업무 · 0")).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText("완료 포함"));
  expect(button("겹친 업무 · 2")).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText("완료 포함"));
  change("상태 필터", "Done");
  expect(screen.getByLabelText("완료 포함")).toBeChecked();
  expect(screen.getByLabelText("완료 포함")).toBeDisabled();
  expect(results().getByText(/키보드 탐색/)).toBeInTheDocument();
});

it("isolates a template week and opens its negative-ID task in WBS", async () => {
  await start();
  click("겹친 업무 · 2");
  click("템플릿");
  change("시작일", "2028-02-07");
  click("프로젝트 만들기");
  click("주간 배정");
  expect(screen.getByLabelText("날짜로 이동")).toHaveValue("2028-02-07");
  expect(button("겹친 업무 · 0")).toBeInTheDocument();
  expect(screen.queryByText(/키보드 탐색/)).toBeNull();
  click(/WBS에서 보기 · 1.1 사용자 요구사항/);
  expect(document.activeElement).toHaveTextContent("사용자 요구사항");
  click("주간 배정");
  change("프로젝트", "0");
  expect(screen.getByLabelText("날짜로 이동")).toHaveValue(iso(new Date()));
  expect(screen.queryByText(/사용자 요구사항/)).toBeNull();
});

it("shows an empty result after resolving an overlap and restores assignments on reload", async () => {
  const page = await start();
  click("겹친 업무 · 2");
  click(/^2.3 키보드 탐색 점검/);
  change("시작일", "2026-12-19");
  click("변경사항 저장");
  expect(results().getByText("해당하는 업무가 없습니다.")).toBeInTheDocument();
  expect(button("CSV 다운로드")).toBeDisabled();
  page.unmount();
  sessionStorage.clear();
  mount();
  await screen.findByText("제품 출시 예시");
  click("주간 배정");
  change("날짜로 이동", date);
  expect(button("소라 · 2026-12-19 · 1건")).toBeInTheDocument();
  expect(button("겹친 업무 · 0")).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("keeps owner and dates in the editor after another tab changes the project", async () => {
  await start();
  click(/^2.3 키보드 탐색 점검/);
  change("업무 담당자", "owner:준");
  localStorage.setItem(key + "drafts", JSON.stringify({ 6: drafts[6] }));
  click("변경사항 저장");
  expect(details().getByRole("alert")).toHaveTextContent("다른 탭");
  expect(details().getByLabelText("업무 담당자")).toHaveValue("owner:준");
  expect(details().getByLabelText("시작일")).toHaveValue(date);
  expect(read().drafts[7]).toBeUndefined();
});

it("clears the previous day selection on a new assignee filter", async () => {
  await start(false, { ...drafts, 5: { ...rows[4], start: date, end: date } });
  click("소라 · 2026-12-17 · 2건 · 겹침");
  change("담당자", "owner:준");
  expect(results().getByRole("heading")).toHaveTextContent("주간 업무 · 1건");
  expect(results().getByText(/검색 화면 구현/)).toBeInTheDocument();
  expect(results().queryByText(/키보드 탐색/)).toBeNull();
});

it("drills into the entire owner week and clears the day when moving weeks", async () => {
  await start();
  click(/^소라 2건 · 겹침/);
  expect(results().getByRole("heading")).toHaveTextContent("소라 · 2건");
  click("소라 · 2026-12-19 · 1건");
  expect(results().getByRole("heading")).toHaveTextContent("소라 · 2026-12-19 · 1건");
  click("다음 주");
  expect(results().getByRole("heading")).toHaveTextContent("주간 업무");
});
