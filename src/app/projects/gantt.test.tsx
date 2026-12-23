import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { I18nProvider } from "@/components/i18n-provider";
import { example } from "../api/openproject/example";
import { monthDays } from "./model";
import { Gantt } from "./gantt";
import Projects from "./page";

vi.mock("@/lib/csrf", () => ({ csrfFetch: async () => Response.json(example()) }));
vi.mock("@/components/theme-toggle", () => ({ ThemeToggle: () => null }));

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

const days = monthDays(new Date(2028, 1, 1));
const row = { ...example().rows[1], start: days[4], end: days[8] };
const pointer = (clientX: number) => ({ clientX, pointerId: 1, isPrimary: true, button: 0 });
function measure(bar: HTMLElement, count = days.length) {
  // The DOM runner has no layout or native pointer capture.
  const track = bar.parentElement!;
  vi.spyOn(track, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 20 * count, 40));
  bar.setPointerCapture = vi.fn();
}
function chart() {
  const open = vi.fn();
  const reschedule = vi.fn();
  render(<Gantt rows={[row]} days={days} label={(t) => t.title} open={open} reschedule={reschedule} />);
  const bar = screen.getByRole("button", { name: /^인터뷰 결과 정리 ·/ });
  measure(bar);
  return { bar, open, reschedule };
}

it("previews a whole-day move, commits once on release and absorbs the following click", () => {
  const { bar, open, reschedule } = chart();
  fireEvent.pointerDown(bar, pointer(100));
  expect(bar.setPointerCapture).toHaveBeenCalledWith(1);
  fireEvent.pointerMove(bar, pointer(130));
  fireEvent.pointerMove(bar, pointer(159));
  expect(bar).toHaveAccessibleName(/2028-02-08 ~ 2028-02-12/);
  expect(reschedule).not.toHaveBeenCalled();
  fireEvent.pointerUp(bar, pointer(159));
  expect(reschedule).toHaveBeenCalledExactlyOnceWith({ ...row, start: days[7], end: days[11] });
  fireEvent.click(bar, { detail: 1 });
  expect(open).not.toHaveBeenCalled();
  fireEvent.pointerDown(bar, pointer(100));
  fireEvent.pointerUp(bar, pointer(101));
  fireEvent.click(bar, { detail: 1 });
  expect(open).toHaveBeenCalledExactlyOnceWith(row);
});

it.each(["start", "end"])("resizes only the %s handle from the original dates", (edge) => {
  const { bar, reschedule } = chart();
  fireEvent.pointerDown(bar.querySelector(`[data-edge=${edge}]`)!, pointer(100));
  fireEvent.pointerMove(bar, pointer(80));
  fireEvent.pointerMove(bar, pointer(60));
  fireEvent.pointerUp(bar, pointer(50));
  expect(reschedule).toHaveBeenCalledExactlyOnceWith({ ...row, [edge]: edge === "start" ? days[1] : days[5] });
});

it.each(["Escape", "pointercancel", "lostpointercapture", "blur"])("discards preview on %s without opening details", (reason) => {
  const { bar, open, reschedule } = chart();
  fireEvent.pointerDown(bar, pointer(100));
  fireEvent.pointerMove(bar, pointer(120));
  expect(bar).toHaveAccessibleName(/2028-02-06/);
  if (reason === "Escape") fireEvent.keyDown(window, { key: "Escape" });
  if (reason === "pointercancel") fireEvent.pointerCancel(bar, pointer(120));
  if (reason === "lostpointercapture") fireEvent.lostPointerCapture(bar, pointer(120));
  if (reason === "blur") fireEvent.blur(window);
  expect(bar).toHaveAccessibleName(/2028-02-05/);
  fireEvent.pointerUp(bar, pointer(120));
  fireEvent.click(bar, { detail: 1 });
  expect(reschedule).not.toHaveBeenCalled();
  expect(open).not.toHaveBeenCalled();
});

it("does not commit on a second pointer, a return to origin or a resize against the limit", () => {
  const { bar, reschedule } = chart();
  fireEvent.pointerDown(bar, pointer(100));
  fireEvent.pointerMove(bar, pointer(150));
  fireEvent.pointerUp(bar, { ...pointer(150), pointerId: 2 });
  fireEvent.pointerUp(bar, pointer(100));
  expect(reschedule).not.toHaveBeenCalled();
  fireEvent.keyDown(bar, { key: "ArrowRight", altKey: true });
  fireEvent.keyDown(bar, { key: "ArrowLeft", metaKey: true });
  expect(reschedule).not.toHaveBeenCalled();
});

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const key = "folio:projects:drafts";
const saved = () => JSON.parse(localStorage.getItem(key) || "{}");
async function sampleChart() {
  render(<Projects />);
  await screen.findByText("제품 출시 예시");
  fireEvent.click(button("간트차트"));
}

it("keeps focus across month boundaries, undo and redo, and leaves milestones as points", async () => {
  await sampleChart();
  const bar = button(/^출시 승인 · 마일스톤/);
  expect(bar.querySelector("[data-edge]")).toBeNull();
  bar.focus();
  fireEvent.keyDown(bar, { key: "ArrowLeft", ctrlKey: true });
  fireEvent.keyDown(bar, { key: "ArrowRight", shiftKey: true });
  expect(saved()).toEqual({});
  const month = monthDays(new Date());
  const next = new Date();
  next.setDate(1);
  next.setMonth(next.getMonth() + 1);
  const first = monthDays(next)[0];
  for (let i = 26; i <= month.length; i++) fireEvent.keyDown(bar, { key: "ArrowRight" });
  expect(saved()[10]).toMatchObject({ start: first, end: first });
  expect(bar).toHaveFocus();
  expect(bar).toHaveAccessibleName(new RegExp(first));
  fireEvent.click(button(/초안 변경 취소/));
  expect(button(/^출시 승인 · 마일스톤/)).toHaveAccessibleName(new RegExp(month.at(-1)!));
  fireEvent.click(button(/다시 실행/));
  expect(button(/^출시 승인 · 마일스톤/)).toHaveAccessibleName(new RegExp(first));
});

it("persists one drag, moves focus by row, adjusts both ends and updates WBS", async () => {
  await sampleChart();
  const bar = button(/^검색 화면 구현 ·/);
  const month = monthDays(new Date());
  measure(bar, month.length);
  fireEvent.pointerDown(bar, pointer(100));
  fireEvent.pointerMove(bar, pointer(140));
  expect(saved()).toEqual({});
  fireEvent.pointerUp(bar, pointer(140));
  expect(saved()[5]).toEqual({ ...example().rows[4], start: month[8], end: month[13] });
  expect(button(/초안 변경 취소/)).toHaveTextContent("(1)");
  fireEvent.keyDown(bar, { key: "ArrowDown" });
  expect(button(/^모바일 레이아웃 조정 ·/)).toHaveFocus();
  fireEvent.keyDown(document.activeElement!, { key: "ArrowUp" });
  expect(bar).toHaveFocus();
  fireEvent.keyDown(bar, { key: "ArrowLeft", ctrlKey: true });
  fireEvent.keyDown(bar, { key: "ArrowRight", shiftKey: true });
  expect(saved()[5]).toMatchObject({ start: month[7], end: month[14] });
  fireEvent.click(button("WBS"));
  expect(screen.getByText(month[7] + " ~ " + month[14])).toBeInTheDocument();
});

it("exposes English day controls without translating stored data or changing redo on a no-op", async () => {
  localStorage.setItem("folio_locale", "en");
  render(<I18nProvider><Projects /></I18nProvider>);
  await screen.findByText("Product launch (sample)");
  fireEvent.click(button("Gantt"));
  fireEvent.click(button(/^Adjust dates · Summarize interviews/));
  const controls = within(screen.getByRole("group", { name: "Summarize interviews" }));
  const later = controls.getByRole("button", { name: "Start date one day later" });
  fireEvent.click(later);
  fireEvent.click(later);
  expect(later).toBeDisabled();
  expect(saved()[2]).toEqual({ ...example().rows[1], start: example().rows[1].end });
  fireEvent.click(controls.getByRole("button", { name: "Move one day later" }));
  fireEvent.click(button(/Undo/));
  fireEvent.keyDown(button(/^Summarize interviews ·/), { key: "ArrowLeft", shiftKey: true });
  expect(button(/Redo/)).toBeInTheDocument();
  fireEvent.click(button("한국어로 전환"));
  expect(button(/^인터뷰 결과 정리 ·/)).toHaveAccessibleName(new RegExp(example().rows[1].end));
  fireEvent.click(button(/^일정 조정 · 출시 승인/));
  expect(within(screen.getByRole("group", { name: "출시 승인" })).getAllByRole("button")).toHaveLength(2);
});

it("keeps a stale tab from silently overwriting newer dates or switching month", async () => {
  await sampleChart();
  const task = example().rows[1];
  localStorage.setItem(key, JSON.stringify({ [task.id]: { ...task, title: "다른 탭" } }));
  const bar = button(/^인터뷰 결과 정리 ·/);
  fireEvent.keyDown(bar, { key: "ArrowLeft", shiftKey: true });
  expect(screen.getByRole("alert")).toHaveTextContent("다른 탭");
  expect(saved()[2].title).toBe("다른 탭");
  expect(bar).toHaveAccessibleName(new RegExp(task.end));
  expect(screen.queryByRole("button", { name: /초안 변경 취소/ })).not.toBeInTheDocument();
});
