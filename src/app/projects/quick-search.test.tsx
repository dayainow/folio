import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { I18nProvider } from "@/components/i18n-provider";
import { example } from "../api/openproject/example";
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

async function start(en = false) {
  localStorage.setItem("folio_locale", en ? "en" : "ko");
  const page = render(<I18nProvider><Projects /></I18nProvider>);
  await screen.findByText(en ? "Product launch (sample)" : "제품 출시 예시");
  return page;
}
const searchName = /메뉴 및 업무 찾기|Find menus and tasks/;
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const trigger = () => button(searchName);
const input = () => screen.getByRole("combobox", { name: searchName });
const dialog = () => screen.getByRole("dialog", { name: searchName });
const change = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
const press = (key: string, options: KeyboardEventInit = {}) =>
  fireEvent.keyDown(document.activeElement!, { key, ...options });
const shortcut = () => press("k", { ctrlKey: true });
function choose(value: string) {
  change(input(), value);
  press("Enter");
}
const cancel = (panel: HTMLElement) => fireEvent(panel, new Event("cancel", { cancelable: true }));

it("focuses the search input, cycles Tab in both directions, and returns to the shortcut origin", async () => {
  await start();
  const origin = button("칸반 보드");
  origin.focus();
  expect(shortcut()).toBe(false);
  expect(input()).toHaveFocus();
  const close = within(dialog()).getByRole("button", { name: "닫기" });
  press("Tab");
  expect(close).toHaveFocus();
  press("Tab");
  expect(input()).toHaveFocus();
  press("Tab", { shiftKey: true });
  expect(close).toHaveFocus();
  press("Escape");
  expect(origin).toHaveFocus();
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("uses Meta+K and physical KeyK with a Korean keyboard, then resets the query on reopen", async () => {
  await start();
  press("ㅏ", { metaKey: true, code: "KeyK" });
  change(input(), "일정");
  cancel(dialog());
  expect(trigger()).toHaveFocus();
  press("K", { metaKey: true });
  expect(input()).toHaveValue("");
  fireEvent.click(within(dialog()).getByRole("button", { name: "닫기" }));
  expect(trigger()).toHaveFocus();
});

it("ignores unrelated, modified, composing, repeated and already handled shortcuts", async () => {
  const page = await start();
  for (const options of [{}, { ctrlKey: true, metaKey: true }, { ctrlKey: true, shiftKey: true },
    { metaKey: true, altKey: true }, { ctrlKey: true, repeat: true }, { ctrlKey: true, isComposing: true }]) {
    expect(press("k", options)).toBe(true);
  }
  press("q", { ctrlKey: true });
  const event = new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true, cancelable: true });
  event.preventDefault();
  fireEvent(document.body, event);
  expect(screen.queryByRole("dialog")).toBeNull();
  page.unmount();
  expect(shortcut()).toBe(true);
});

it("leaves the filter, selection and editable content alone", async () => {
  const page = await start();
  const filter = screen.getByLabelText("업무 검색");
  change(filter, "키보드");
  const rich = document.createElement("div");
  rich.setAttribute("contenteditable", "true");
  rich.tabIndex = 0;
  page.container.append(rich);
  for (const field of [filter, screen.getByLabelText("상태 필터"), rich]) {
    field.focus();
    expect(shortcut()).toBe(true);
    expect(field).toHaveFocus();
  }
  expect(filter).toHaveValue("키보드");
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("keeps a single modal while typing or using the close button of another dialog", async () => {
  await start();
  fireEvent.click(button("업무 추가"));
  const name = screen.getByLabelText("업무명");
  expect(name).toHaveFocus();
  change(name, "작성 중인 내용");
  expect(shortcut()).toBe(true);
  expect(name).toHaveValue("작성 중인 내용");
  const close = within(screen.getByRole("dialog")).getAllByRole("button", { name: "닫기" })[0];
  close.focus();
  expect(shortcut()).toBe(true);
  expect(close).toHaveFocus();
  expect(document.querySelectorAll("dialog[open]")).toHaveLength(1);
  expect(screen.queryByRole("dialog", { name: searchName })).toBeNull();
});

it("does not steal focus from import, paste or template dialogs", async () => {
  await start();
  fireEvent.click(button("WBS"));
  for (const label of ["가져오기", "표 붙여넣기", "템플릿"]) {
    fireEvent.click(button(label));
    const panel = screen.getByRole("dialog");
    const control = within(panel).getAllByRole("button")[0];
    control.focus();
    expect(shortcut()).toBe(true);
    expect(control).toHaveFocus();
    expect(screen.getByRole("dialog")).toBe(panel);
    fireEvent.click(within(panel).getAllByRole("button", { name: "닫기" })[0]);
  }
});

it("keeps active descendant, visible selection and keyboard navigation in sync", async () => {
  await start();
  fireEvent.click(trigger());
  const field = input();
  const selected = () => within(dialog()).getByRole("option", { selected: true });
  expect(selected()).toHaveTextContent("대시보드");
  press("ArrowUp");
  expect(selected()).toHaveTextContent("출시 승인");
  press("ArrowDown");
  press("ArrowDown");
  expect(selected()).toHaveTextContent("내 업무");
  press("ArrowDown");
  expect(selected()).toHaveTextContent("칸반 보드");
  expect(field).toHaveAttribute("aria-activedescendant", selected().id);
  expect(field).toHaveFocus();
  press("Enter");
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("칸반 보드");
  expect(button("칸반 보드")).toHaveFocus();
});

it("does not open an empty result or retain stale selection when narrowing the query", async () => {
  await start();
  shortcut();
  press("ArrowUp");
  change(input(), "존재하지 않는 이름");
  expect(within(dialog()).getByRole("status")).toHaveTextContent("검색 결과가 없습니다.");
  expect(input()).not.toHaveAttribute("aria-activedescendant");
  press("ArrowDown");
  press("Enter");
  expect(input()).toHaveFocus();
  choose("주간");
  expect(button("주간 배정")).toHaveFocus();
});

it("does not open, close or move the active result during Korean input composition", async () => {
  await start();
  shortcut();
  change(input(), "점검");
  const id = input().getAttribute("aria-activedescendant");
  for (const key of ["ArrowDown", "Enter", "Escape"]) press(key, { isComposing: true });
  expect(input()).toHaveAttribute("aria-activedescendant", id);
  expect(input()).toHaveFocus();
  expect(shortcut()).toBe(true);
  expect(input()).toHaveValue("점검");
});

it("opens a hidden task even with a saved view, search and status filter, then returns on cancel", async () => {
  await start();
  fireEvent.click(button(/진행 및 검토/));
  const filter = screen.getByLabelText("업무 검색");
  change(filter, "모바일");
  change(screen.getByLabelText("상태 필터"), "Review");
  const origin = button("WBS");
  origin.focus();
  shortcut();
  choose("2.3");
  expect(document.querySelectorAll("dialog[open]")).toHaveLength(1);
  const editor = screen.getByRole("dialog", { name: "업무 상세" });
  const field = within(editor).getByLabelText("업무명");
  expect(field).toHaveFocus();
  expect(field).toHaveValue("키보드 탐색 점검");
  cancel(editor);
  expect(origin).toHaveFocus();
  expect(filter).toHaveValue("모바일");
  expect(screen.getByLabelText("상태 필터")).toHaveValue("Review");
  expect(screen.getByLabelText("저장된 보기")).toHaveValue("1");
});

it("opens an English result by click, edits it once and finds the revised draft after switching languages", async () => {
  await start(true);
  fireEvent.click(trigger());
  change(input(), "SORA mobile");
  fireEvent.click(within(dialog()).getByRole("option"));
  const task = screen.getByLabelText("Task name");
  expect(task).toHaveFocus();
  expect(task).toHaveValue("Adjust the mobile layout");
  change(task, "My new layout");
  fireEvent.click(button("Save changes"));
  expect(trigger()).toHaveFocus();
  expect(JSON.parse(localStorage.getItem("folio:projects:drafts")!)[6].owner).toBe("소라");
  fireEvent.click(button("한국어로 전환"));
  shortcut();
  choose("소라 new");
  expect(screen.getByLabelText("업무명")).toHaveValue("My new layout");
});

it("opens a saved view via the same filter reset as the sidebar and focuses the result count", async () => {
  await start(true);
  change(screen.getByLabelText("Search tasks"), "mobile");
  shortcut();
  choose("launch checklist");
  expect(screen.getByLabelText("Search tasks")).toHaveValue("");
  expect(screen.getByLabelText("Saved views")).toHaveValue("0");
  expect(document.activeElement).toHaveTextContent("Launch checklist · 3");
});

it("offers only the current project's tasks and menus, including a newly created task", async () => {
  await start();
  fireEvent.click(button("템플릿"));
  fireEvent.click(button("프로젝트 만들기"));
  fireEvent.click(trigger());
  expect(dialog()).not.toHaveTextContent("키보드 탐색 점검");
  expect(dialog()).not.toHaveTextContent("저장된 보기");
  choose("업무 추가");
  const task = screen.getByLabelText("업무명");
  expect(task).toHaveFocus();
  change(task, "테스트 초안");
  fireEvent.click(button("변경사항 저장"));
  shortcut();
  choose("테스트 초안");
  expect(screen.getByLabelText("업무명")).toHaveValue("테스트 초안");
  cancel(screen.getByRole("dialog"));
  change(screen.getByLabelText("프로젝트"), "0");
  shortcut();
  expect(dialog()).not.toHaveTextContent("테스트 초안");
  expect(dialog()).toHaveTextContent("키보드 탐색 점검");
});

it("falls back to the active menu if the editor's original control disappears", async () => {
  await start();
  fireEvent.click(button("WBS"));
  const filter = screen.getByLabelText("업무 검색");
  change(filter, "키보드");
  const origin = document.getElementById("wp-task-7")!;
  origin.focus();
  shortcut();
  choose("#7");
  change(screen.getByLabelText("업무명"), "새로운 이름");
  fireEvent.click(button("변경사항 저장"));
  expect(origin.isConnected).toBe(false);
  expect(button("WBS")).toHaveFocus();
});

it("does not clear the status filter after saving a task that was already outside it", async () => {
  await start();
  const status = screen.getByLabelText("상태 필터");
  change(status, "Done");
  shortcut();
  choose("#7");
  change(screen.getByLabelText("업무명"), "수정한 키보드 점검");
  fireEvent.click(button("변경사항 저장"));
  expect(status).toHaveValue("Done");
  shortcut();
  choose("수정한");
  expect(screen.getByLabelText("업무명")).toHaveValue("수정한 키보드 점검");
});

it("keeps the old visibility behavior when a visible task is moved out of its status column", async () => {
  await start();
  const status = screen.getByLabelText("상태 필터");
  change(status, "Backlog");
  shortcut();
  choose("#7");
  change(within(screen.getByRole("dialog")).getByLabelText("상태"), "Review");
  fireEvent.click(button("변경사항 저장"));
  expect(status).toHaveValue("*");
});

it("closes on the backdrop and retains WBS selection and focus", async () => {
  await start();
  fireEvent.click(button("WBS"));
  const origin = document.getElementById("wp-task-7")!;
  const checkbox = screen.getByRole("checkbox", { name: /키보드 탐색/ });
  fireEvent.click(checkbox);
  origin.focus();
  shortcut();
  fireEvent.click(dialog());
  expect(checkbox).toBeChecked();
  expect(origin).toHaveFocus();
});

it("keeps focus and input when an unsaved edit is not discarded", async () => {
  await start();
  const confirm = vi.fn<typeof window.confirm>().mockReturnValueOnce(false).mockReturnValueOnce(true);
  vi.stubGlobal("confirm", confirm);
  shortcut();
  choose("#7");
  const name = screen.getByLabelText("업무명");
  change(name, "편집 중");
  cancel(screen.getByRole("dialog"));
  expect(name).toHaveFocus();
  expect(name).toHaveValue("편집 중");
  cancel(screen.getByRole("dialog"));
  expect(confirm).toHaveBeenCalledTimes(2);
  expect(trigger()).toHaveFocus();
  expect(localStorage.getItem("folio:projects:drafts")).toBeNull();
});

it("protects a nested schedule preview and preserves the unsaved editor after cancellation", async () => {
  const rows = example().rows;
  localStorage.setItem("folio:projects:drafts", JSON.stringify({
    6: { ...rows[5], predecessorIds: [5] },
  }));
  await start();
  shortcut();
  choose("#5");
  const editor = screen.getByRole("dialog", { name: "업무 상세" });
  const end = within(editor).getByLabelText("종료일");
  change(end, rows[5].end);
  fireEvent.click(button("변경사항 저장"));
  const preview = screen.getByRole("dialog", { name: "후속 일정 미리보기" });
  const stop = within(preview).getByRole("button", { name: "취소" });
  stop.focus();
  expect(shortcut()).toBe(true);
  expect(stop).toHaveFocus();
  expect(screen.queryByRole("dialog", { name: searchName })).toBeNull();
  cancel(preview);
  expect(screen.getByRole("dialog")).toBe(editor);
  expect(end).toHaveValue(rows[5].end);
  vi.stubGlobal("confirm", vi.fn(() => true));
  cancel(editor);
  expect(trigger()).toHaveFocus();
});

it("keeps the selection on the exact task when two tasks have the same name", async () => {
  const rows = example().rows;
  localStorage.setItem("folio:projects:drafts", JSON.stringify({
    6: { ...rows[5], title: "공통 제목" }, 7: { ...rows[6], title: "공통 제목" },
  }));
  await start();
  shortcut();
  change(input(), "공통 제목");
  expect(within(dialog()).getAllByRole("option")).toHaveLength(2);
  press("ArrowDown");
  expect(within(dialog()).getByRole("option", { selected: true })).toHaveTextContent("WBS 2.3 · #7");
  press("Enter");
  expect(within(screen.getByRole("dialog")).getByRole("heading")).toHaveTextContent("#7");
  expect(screen.getByLabelText("업무명")).toHaveFocus();
});
