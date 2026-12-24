import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { I18nProvider } from "@/components/i18n-provider";
import { example } from "../api/openproject/example";
import { monthDays } from "./model";
import { readWorkspace } from "./project-workspace";
import { captureBaseline } from "./schedule-baseline";
import Projects from "./page";

vi.mock("@/lib/csrf", () => ({ csrfFetch: async () => Response.json(example()) }));
vi.mock("@/components/theme-toggle", () => ({ ThemeToggle: () => null }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

const key = "folio:projects:";
const read = () => readWorkspace(key);
const days = monthDays(new Date());
const day = (n: number) => days[n - 1];
const rows = example().rows;
const button = (name: RegExp | string) => screen.getByRole("button", { name });
const click = (name: RegExp | string) => fireEvent.click(button(name));
const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const panel = () => screen.getByRole("region", { name: /기준 일정|Schedule baseline/ });
const table = () => document.querySelector(".wpTable");
const mount = () => render(<I18nProvider><Projects /></I18nProvider>);

async function start(en = false) {
  localStorage.setItem("folio_locale", en ? "en" : "ko");
  const page = mount();
  await screen.findByText(en ? "Product launch (sample)" : "제품 출시 예시");
  click("WBS");
  return page;
}

it("captures every task and existing draft even in a collapsed, filtered WBS", async () => {
  localStorage.setItem(key + "drafts", JSON.stringify({ 6: { ...rows[5], end: day(21) } }));
  await start();
  change("업무 검색", "검색 화면");
  click("모두 접기");
  expect(panel()).toHaveTextContent("이 프로젝트 전체 10건");
  click("기준 일정 저장");
  expect(Object.keys(read().baseline!.dates)).toHaveLength(10);
  expect(read().baseline!.dates[6]).toEqual({ start: day(11), end: day(21) });
  expect(read().baseline!.dates[7]).toEqual({ start: "", end: "" });
  expect(panel()).toHaveTextContent("일정 변경 0건");
  expect(screen.getByLabelText("업무 검색")).toHaveValue("검색 화면");
  expect(table()).not.toHaveTextContent("검색 화면 구현");
});

it("previews signed changes before saving, filters by variance, and restores the comparison after reopening", async () => {
  const page = await start();
  click("기준 일정 저장");
  const baseline = read().baseline;
  click(/모바일 레이아웃 조정$/);
  change("시작일", day(10));
  change("종료일", day(21));
  expect(screen.getByRole("dialog")).toHaveTextContent("시작 -1일 · 종료 +3일");
  expect(read().drafts).toEqual({});
  click("변경사항 저장");
  expect(read().baseline).toEqual(baseline);
  expect(panel()).toHaveTextContent("일정 변경 1건 · 종료 지연 1건");
  click("일정 변경 · 1");
  expect(table()).toHaveTextContent("기준 " + day(11) + " ~ " + day(18));
  expect(table()).toHaveTextContent("상위 ·");
  expect(table()).not.toHaveTextContent("검색 화면 구현");
  expect(screen.getAllByRole("checkbox")).toHaveLength(2);
  click(/초안 변경 취소/);
  expect(panel()).toHaveTextContent("일정 변경 0건");
  click(/다시 실행/);
  page.unmount();
  sessionStorage.clear();
  await start();
  expect(read().baseline).toEqual(baseline);
  expect(table()).toHaveTextContent("시작 -1일 · 종료 +3일");
  expect(screen.queryByRole("button", { name: /초안 변경 취소/ })).toBeNull();
});

it("restores the active template on reload and isolates it from the original after a new session", async () => {
  const page = await start();
  click("기준 일정 저장");
  const sample = read().baseline;
  click("템플릿");
  change("시작일", "2028-02-01");
  click("프로젝트 만들기");
  const id = String(read().activeId);
  click("기준 일정 저장");
  click(/사용자 요구사항과 완료 기준 합의/);
  change("종료일", "2028-02-05");
  click("변경사항 저장");
  expect(table()).toHaveTextContent("종료 +3일");
  expect(read().baseline).toEqual(sample);
  const data = read().projects;
  page.unmount();
  const reload = mount();
  expect(await screen.findByRole("combobox", { name: "프로젝트" })).toHaveValue(id);
  click("WBS");
  expect(table()).toHaveTextContent("종료 +3일");
  reload.unmount();
  sessionStorage.clear();
  await start();
  expect(screen.getByRole("combobox", { name: "프로젝트" })).toHaveValue(id);
  expect(table()).toHaveTextContent("종료 +3일");
  change("프로젝트", "0");
  expect(panel()).toHaveTextContent("일정 변경 0건");
  change("프로젝트", id);
  expect(table()).toHaveTextContent("종료 +3일");
  expect(read().projects).toEqual(data);
  change("프로젝트", "0");
  expect(read().baseline).toEqual(sample);
  expect(table()).not.toHaveTextContent("종료 +3일");
});

it("keeps the baseline fixed on Gantt moves and localizes both project and milestone shifts", async () => {
  await start(true);
  click("Gantt");
  click("Save baseline");
  const bar = button(/^Approve the launch · Milestone/);
  const line = bar.parentElement!.querySelector<HTMLElement>(".wpBaselineLine")!;
  const left = line.style.left;
  fireEvent.keyDown(bar, { key: "ArrowRight" });
  expect(line.style.left).toBe(left);
  expect(bar.style.left).not.toBe(left);
  expect(bar).toHaveAccessibleDescription(/Start \+1d · End \+1d/);
  expect(panel()).toHaveTextContent("End +1d");
  expect(panel()).toHaveTextContent("Dates changed: 1 · Later finish: 1");
  click("한국어로 전환");
  expect(panel()).toHaveTextContent("종료 +1일");
  click("WBS");
  expect(table()).toHaveTextContent("시작 +1일 · 종료 +1일");
  expect(read().drafts[10].title).toBe("출시 승인");
});

it("does not draw an off-month baseline at the edge of the chart", async () => {
  const baseline = captureBaseline(rows);
  baseline.dates[6] = { start: "2000-01-01", end: "2000-01-05" };
  localStorage.setItem(key + "baseline", JSON.stringify(baseline));
  await start();
  click("간트차트");
  const bar = button(/^모바일 레이아웃 조정 ·/);
  expect(bar.parentElement!.querySelector(".wpBaselineLine")).toBeNull();
  expect(bar).toHaveAccessibleDescription(/2000-01-01 ~ 2000-01-05/);
});

it("distinguishes dates set or cleared from a task added after capture", async () => {
  await start(true);
  click("Save baseline");
  click(/Check keyboard navigation$/);
  change("End date", day(16));
  click("Save changes");
  expect(table()).toHaveTextContent("End set");
  click(/Write the user guide$/);
  change("Start date", "");
  change("End date", "");
  click("Save changes");
  expect(table()).toHaveTextContent("Start cleared · End cleared");
  click("Add task");
  change("Task name", "New review");
  click("Save changes");
  expect(table()).toHaveTextContent("Added since baseline");
  expect(panel()).toHaveTextContent("Dates changed: 2 · Later finish: 0 · Earlier finish: 0 · Added: 1");
  click("Dates changed · 2");
  expect(table()).not.toHaveTextContent("New review");
});

it("confirms replace and removal, resets the changed filter, and undoes without changing tasks", async () => {
  const confirm = vi.fn<typeof window.confirm>().mockReturnValue(false);
  vi.stubGlobal("confirm", confirm);
  await start();
  click("기준 일정 저장");
  const original = read().baseline;
  click(/모바일 레이아웃 조정$/);
  change("종료일", day(17));
  click("변경사항 저장");
  click("일정 변경 · 1");
  expect(panel()).toHaveTextContent("종료 앞당김 1건");
  click("기준 교체");
  click("기준 삭제");
  expect(confirm).toHaveBeenCalledTimes(2);
  expect(read().baseline).toEqual(original);
  confirm.mockReturnValue(true);
  click("기준 교체");
  expect(read().baseline!.dates[6].end).toBe(day(17));
  expect(button("전체 · 10")).toHaveAttribute("aria-pressed", "true");
  click(/초안 변경 취소.*기준 일정/);
  expect(read().baseline).toEqual(original);
  click("기준 삭제");
  expect(read().baseline).toBeNull();
  expect(button("기준 일정 저장")).toBeEnabled();
  click(/초안 변경 취소.*기준 일정/);
  expect(read().baseline).toEqual(original);
  click(/다시 실행.*기준 일정/);
  expect(read().baseline).toBeNull();
  expect(read().drafts[6].end).toBe(day(17));
});

it("keeps the old comparison and history on quota failure", async () => {
  await start();
  click("기준 일정 저장");
  const saved = read();
  vi.stubGlobal("confirm", vi.fn(() => true));
  vi.spyOn(localStorage, "setItem").mockImplementationOnce(() => { throw new Error("quota"); });
  click("기준 삭제");
  expect(screen.getByRole("alert")).toHaveTextContent("기준 일정을 저장할 수 없습니다");
  expect(read()).toEqual(saved);
  expect(button(/초안 변경 취소 \(1\)/)).toBeEnabled();
  expect(within(panel()).getByRole("button", { name: "기준 삭제" })).toBeEnabled();
  click("기준 삭제");
  expect(screen.queryByRole("alert")).toBeNull();
});

it("refuses to save a stale plan from another tab without creating history", async () => {
  await start(true);
  const newer = JSON.stringify({ 6: { ...rows[5], end: day(20) } });
  localStorage.setItem(key + "drafts", newer);
  click("Save baseline");
  expect(screen.getByRole("alert")).toHaveTextContent("The project changed in another tab");
  expect(read().baseline).toBeNull();
  expect(localStorage.getItem(key + "drafts")).toBe(newer);
  expect(screen.queryByRole("button", { name: /Undo/ })).toBeNull();
});

it("reserves removed IDs when a new draft is created under the same clock tick", async () => {
  const now = Date.now();
  vi.spyOn(Date, "now").mockReturnValue(now);
  const old = { ...rows[5], id: -now - 1, parent: null, title: "Past" };
  localStorage.setItem(key + "drafts", JSON.stringify({ [old.id]: old }));
  await start();
  click("기준 일정 저장");
  click(/Past$/);
  click("초안 삭제");
  expect(panel()).toHaveTextContent("제외 1건");
  click("업무 추가");
  change("업무명", "Next");
  click("변경사항 저장");
  expect(panel()).toHaveTextContent("추가 1건 · 제외 1건");
  expect(read().drafts[old.id]).toBeUndefined();
  expect(table()).toHaveTextContent("기준 저장 후 추가");
});

it("compares a successor batch against a fixed baseline and undoes the batch independently", async () => {
  const chain = { 9: { ...rows[8], predecessorIds: [6] }, 10: { ...rows[9], predecessorIds: [9] } };
  localStorage.setItem(key + "drafts", JSON.stringify(chain));
  await start();
  click("기준 일정 저장");
  const baseline = read().baseline;
  click(/모바일 레이아웃 조정$/);
  change("종료일", day(21));
  click("변경사항 저장");
  expect(read().drafts).toEqual(chain);
  click("모두 적용 (3건)");
  expect(panel()).toHaveTextContent("일정 변경 3건 · 종료 지연 3건");
  expect(panel().querySelector(".wpBounds")).toHaveTextContent("종료 +1일");
  click("일정 변경 · 3");
  expect(table()).toHaveTextContent("종료 +3일");
  expect(table()).toHaveTextContent("시작 +2일 · 종료 +2일");
  expect(table()).toHaveTextContent("시작 +1일 · 종료 +1일");
  click(/초안 변경 취소/);
  expect(read().drafts).toEqual(chain);
  expect(read().baseline).toEqual(baseline);
  expect(panel()).toHaveTextContent("전체 기간 동일");
});

it("restores only the intended baseline across project switches and undo/redo", async () => {
  await start();
  click("기준 일정 저장");
  const sample = read().baseline;
  click("템플릿");
  click("프로젝트 만들기");
  click("기준 일정 저장");
  const local = read().projects[0].baseline;
  change("프로젝트", "0");
  click(/초안 변경 취소.*기준 일정.*소프트웨어 개발/);
  expect(read().projects[0].baseline).toBeUndefined();
  expect(read().baseline).toEqual(sample);
  expect(button("기준 일정 저장")).toBeEnabled();
  click(/다시 실행.*기준 일정/);
  expect(read().projects[0].baseline).toEqual(local);
  expect(read().baseline).toEqual(sample);
});
