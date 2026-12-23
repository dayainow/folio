import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { I18nProvider } from "@/components/i18n-provider";
import { example } from "../api/openproject/example";
import { monthDays, type Drafts } from "./model";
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
const days = monthDays(new Date());
const day = (n: number) => days[n - 1];
const rows = example().rows;
const chain = {
  6: { ...rows[5], start: day(13), end: day(14), predecessorIds: [5] },
  10: { ...rows[9], start: day(15), end: day(15), predecessorIds: [6] },
};
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const change = (input: HTMLElement, value: string) => fireEvent.change(input, { target: { value } });
const details = () => within(screen.getByRole("dialog", { name: /업무 상세|Task details/ }));
const preview = () => screen.getByRole("dialog", { name: /후속 일정 미리보기|Preview schedule changes/ });
const cancel = () => fireEvent(preview(), new Event("cancel", { cancelable: true }));

async function start(drafts: Drafts = chain, en = false) {
  localStorage.setItem("folio_locale", en ? "en" : "ko");
  localStorage.setItem(key, JSON.stringify(drafts));
  const page = render(<I18nProvider><Projects /></I18nProvider>);
  await screen.findByText(en ? "Product launch (sample)" : "제품 출시 예시");
  return page;
}

it("previews hidden successors, cancels back to the form and commits all fields as one undo step", async () => {
  const page = await start();
  click("WBS");
  change(screen.getByLabelText("업무 검색"), "검색 화면");
  expect(screen.queryByText(/모바일 레이아웃 조정/)).toBeNull();
  click(/검색 화면 구현/);
  change(details().getByLabelText("종료일"), day(14));
  change(details().getByLabelText("설명"), "확인 후 반영");
  click("변경사항 저장");
  const panel = preview();
  expect(panel).toHaveTextContent("이동할 후속 업무 · 2");
  expect(panel).toHaveTextContent("2.2 · 모바일 레이아웃 조정");
  expect(panel).toHaveTextContent("3.2 · 출시 승인");
  expect(panel).toHaveTextContent(day(13) + " ~ " + day(14));
  expect(panel).toHaveTextContent(day(15) + " ~ " + day(16));
  expect(within(panel).getAllByText("+2일")).toHaveLength(2);
  expect(read()).toEqual(chain);
  click("취소");
  expect(details().getByLabelText("종료일")).toHaveValue(day(14));
  expect(details().getByLabelText("설명")).toHaveValue("확인 후 반영");
  expect(read()).toEqual(chain);
  expect(screen.queryByRole("button", { name: /초안 변경 취소/ })).toBeNull();
  click("변경사항 저장");
  click("모두 적용 (3건)");
  expect(screen.queryByRole("dialog")).toBeNull();
  const saved = read();
  expect(saved).toEqual({
    5: { ...rows[4], end: day(14), description: "확인 후 반영" },
    6: { ...chain[6], start: day(15), end: day(16) },
    10: { ...chain[10], start: day(17), end: day(17) },
  });
  expect(screen.getByLabelText("업무 검색")).toHaveValue("검색 화면");
  click(/초안 변경 취소 \(1\)/);
  expect(read()).toEqual(chain);
  click(/다시 실행/);
  expect(read()).toEqual(saved);
  page.unmount();
  render(<Projects />);
  await screen.findByText("제품 출시 예시");
  click("간트차트");
  expect(button(/^출시 승인 ·/)).toHaveAccessibleName(new RegExp(day(17)));
});

it("keeps the Gantt bar and redo intact on Escape, then offers a predecessor-only save", async () => {
  await start();
  click("간트차트");
  const bar = button(/^검색 화면 구현 ·/);
  fireEvent.keyDown(bar, { key: "ArrowLeft" });
  click(/초안 변경 취소/);
  fireEvent.keyDown(bar, { key: "ArrowRight", shiftKey: true });
  expect(bar).toHaveAccessibleName(new RegExp(day(12)));
  cancel();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(read()).toEqual(chain);
  expect(button(/다시 실행/)).toBeInTheDocument();
  fireEvent.keyDown(bar, { key: "ArrowRight", shiftKey: true });
  click("선행 업무만 저장");
  expect(read()).toEqual({ ...chain, 5: { ...rows[4], end: day(13) } });
  expect(screen.queryByRole("button", { name: /다시 실행/ })).toBeNull();
  expect(screen.getByText(/일정 충돌 · 검색 화면 구현/)).toHaveTextContent(day(13));
  click(/모바일 레이아웃 조정$/);
  expect(details().getByText(/일정 충돌 · 2.1 · 검색 화면 구현/)).toHaveTextContent(day(13));
});

it("uses English day controls and keeps original sample names and owners in both drafts", async () => {
  await start(chain, true);
  click("Gantt");
  click(/^Adjust dates · Build the search page/);
  click("Move one day later");
  expect(preview()).toHaveTextContent("Adjust the mobile layout");
  expect(preview()).toHaveTextContent("Approve the launch");
  expect(within(preview()).getAllByText("+1 day")).toHaveLength(2);
  click("Cancel");
  expect(read()).toEqual(chain);
  click("End date one day later");
  click("Apply all (3)");
  expect(read()[5]).toEqual({ ...rows[4], end: day(13) });
  expect(read()[6]).toEqual({ ...chain[6], start: day(14), end: day(15) });
  click("한국어로 전환");
  expect(button(/^출시 승인 ·/)).toHaveAccessibleName(new RegExp(day(16)));
  click(/초안 변경 취소/);
  expect(read()).toEqual(chain);
});

it("waits for pointer release, then uses the exact previewed dates", async () => {
  await start();
  click("간트차트");
  const bar = button(/^검색 화면 구현 ·/);
  vi.spyOn(bar.parentElement!, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, days.length * 20, 40));
  bar.setPointerCapture = vi.fn();
  const gesture = { button: 0, pointerId: 1, isPrimary: true, clientX: 100 };
  fireEvent.pointerDown(bar, gesture);
  fireEvent.pointerMove(bar, { ...gesture, clientX: 160 });
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.pointerUp(bar, { ...gesture, clientX: 160 });
  fireEvent.click(bar, { detail: 1 });
  expect(preview()).toHaveTextContent("+3일");
  expect(read()).toEqual(chain);
  click("모두 적용 (3건)");
  expect(read()[5]).toMatchObject({ start: day(10), end: day(15) });
  expect(read()[10]).toMatchObject({ start: day(18), end: day(18) });
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("blocks the entire batch on a stale tab and keeps form input available", async () => {
  await start();
  click("WBS");
  click(/검색 화면 구현/);
  change(details().getByLabelText("종료일"), day(17));
  click("변경사항 저장");
  const newer = { ...chain, 10: { ...chain[10], title: "바뀐 제목" } };
  localStorage.setItem(key, JSON.stringify(newer));
  click("모두 적용 (3건)");
  expect(within(preview()).getByRole("alert")).toHaveTextContent("다른 탭");
  expect(read()).toEqual(newer);
  cancel();
  expect(details().getByLabelText("종료일")).toHaveValue(day(17));
  expect(screen.queryByRole("button", { name: /초안 변경 취소/ })).toBeNull();
});

it("explains exclusions without offering an empty batch", async () => {
  const drafts = {
    6: { ...chain[6], status: "Done" },
    7: { ...rows[6], predecessorIds: [5] },
  };
  await start(drafts);
  click("간트차트");
  fireEvent.keyDown(button(/^검색 화면 구현 ·/), { key: "ArrowRight" });
  expect(preview()).toHaveTextContent("이동 제외 · 2");
  expect(preview()).toHaveTextContent("완료");
  expect(preview()).toHaveTextContent("일정 미정");
  expect(within(preview()).queryByRole("button", { name: /모두 적용/ })).toBeNull();
  click("선행 업무만 저장");
  expect(read()).toEqual({ ...drafts, 5: { ...rows[4], start: day(8), end: day(13) } });
});

it("previews a later original date on draft removal and undoes the restoration together", async () => {
  const drafts = { 5: { ...rows[4], end: day(10) }, 6: { ...rows[5], predecessorIds: [5] } };
  await start(drafts);
  click("WBS");
  click(/검색 화면 구현/);
  click("초안 삭제");
  expect(preview()).toHaveTextContent("원본 복원");
  expect(read()).toEqual(drafts);
  click("모두 적용 (2건)");
  expect(read()).toEqual({ 6: { ...drafts[6], start: day(13), end: day(20) } });
  click(/초안 변경 취소/);
  expect(read()).toEqual(drafts);
});

it("scopes a month-crossing preview, undo and redo to one local project", async () => {
  const projectKey = "folio:projects:projects";
  const drafts = {
    [-2]: { ...rows[4], parent: null, id: -2, title: "Alpha", start: "2028-02-29", end: "2028-02-29" },
    [-1]: { ...rows[9], parent: null, id: -1, title: "Beta", start: "2028-03-01", end: "2028-03-01", predecessorIds: [-2] },
  };
  const projects = [{ id: 1, name: "A", drafts }, { id: 2, name: "B", drafts }];
  const stored = () => JSON.parse(localStorage.getItem(projectKey)!);
  localStorage.setItem(projectKey, JSON.stringify(projects));
  sessionStorage.setItem("folio:projects:activeProject", "2");
  await start();
  click("간트차트");
  const bar = button(/^Alpha ·/);
  fireEvent.keyDown(bar, { key: "ArrowRight" });
  expect(preview()).toHaveTextContent("2028-03-02");
  expect(stored()).toEqual(projects);
  cancel();
  expect(bar).toHaveAccessibleName(/2028-02-29/);
  fireEvent.keyDown(bar, { key: "ArrowRight" });
  click("모두 적용 (2건)");
  expect(button(/^Beta ·/)).toHaveAccessibleName(/2028-03-02/);
  expect(stored()[0]).toEqual(projects[0]);
  expect(stored()[1].drafts[-1].end).toBe("2028-03-02");
  expect(read()).toEqual(chain);
  click(/초안 변경 취소/);
  expect(stored()).toEqual(projects);
  expect(button(/^Alpha ·/)).toHaveAccessibleName(/2028-02-29/);
  click(/다시 실행/);
  expect(button(/^Beta ·/)).toHaveAccessibleName(/2028-03-02/);
});

it("records a decision only on approved tasks and undoes and redoes it with their dates", async () => {
  await start();
  click("WBS");
  click(/검색 화면 구현/);
  change(details().getByLabelText("종료일"), day(14));
  click("변경사항 저장");
  change(within(preview()).getByLabelText(/변경 업무에 남길 사유/), "검수 합의");
  click("취소");
  expect(read()).toEqual(chain);
  expect(details().getByLabelText(/변경 사유·결정 사항/)).toHaveValue("검수 합의");
  click("변경사항 저장");
  click("모두 적용 (3건)");
  const saved = read();
  expect(saved[6].decisions?.[0]).toMatchObject({ note: "검수 합의",
    before: { start: day(13), end: day(14) }, after: { start: day(15), end: day(16) } });
  expect(saved[10].decisions?.[0].at).toEqual(saved[5].decisions?.[0].at);
  click(/초안 변경 취소/);
  expect(read()).toEqual(chain);
  click(/다시 실행/);
  expect(read()).toEqual(saved);
});
