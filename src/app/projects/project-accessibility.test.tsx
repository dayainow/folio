import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nProvider } from "@/components/i18n-provider";
import { example } from "../api/openproject/example";
import Projects from "./page";

vi.mock("@/lib/csrf", () => ({ csrfFetch: async () => Response.json(example()) }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

async function start(en = false) {
  localStorage.setItem("folio_locale", en ? "en" : "ko");
  const result = render(<I18nProvider><Projects /></I18nProvider>);
  await screen.findByText(en ? "Product launch (sample)" : "제품 출시 예시");
  return result;
}
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const check = (name: RegExp) => screen.getByRole("checkbox", { name });

it.each([false, true])("keeps the dashboard title when late layout metadata replaces it, en=%s", async en => {
  document.title = "Folio";
  const page = await start(en);
  const title = en ? "Dashboard · Folio" : "대시보드 · Folio";
  expect(document.title).toBe(title);
  const replacement = document.createElement("title");
  replacement.textContent = "Folio";
  document.head.querySelector("title")!.replaceWith(replacement);
  await waitFor(() => expect(document.title).toBe(title));
  document.title = "Another page";
  page.unmount();
  expect(document.title).toBe("Another page");
});

it("lets the first Tab skip the header and announces the current view after a language change", async () => {
  const user = userEvent.setup();
  document.title = "Previous";
  const page = await start();
  await user.tab();
  expect(button("현재 보기로 바로가기")).toHaveFocus();
  await user.keyboard("{Enter}");
  expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
  await user.tab();
  expect(button("메뉴 및 업무 찾기")).toHaveFocus();
  await user.click(button("주간 배정"));
  expect(document.title).toBe("주간 배정 · Folio");
  await user.click(button("Switch to English"));
  expect(screen.getByRole("navigation", { name: "Project views" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Weekly workload");
  expect(document.title).toBe("Weekly workload · Folio");
  page.unmount();
  expect(document.title).toBe("Previous");
});

it("skips context rows for checkboxes, keeps them for titles, and supports Shift+Space and Escape", async () => {
  const user = userEvent.setup();
  await start();
  await user.click(button("WBS"));
  await user.click(button("미배정 · 2"));
  const first = check(/키보드 탐색/);
  const last = check(/사용 안내서/);
  first.focus();
  await user.keyboard(" {ArrowDown}");
  expect(last).toHaveFocus();
  await user.keyboard("{Shift>} {/Shift}");
  expect(first).toBeChecked();
  expect(last).toBeChecked();
  expect(check(/전체 선택/)).toBeChecked();
  await user.keyboard("{Escape}");
  expect(check(/전체 선택/)).toHaveFocus();
  expect(first).not.toBeChecked();
  document.getElementById("wp-task-7")!.focus();
  await user.keyboard("{ArrowUp}");
  expect(document.getElementById("wp-task-4")).toHaveFocus();
  await user.keyboard("{ArrowDown}{Enter}");
  expect(screen.getByLabelText("업무명")).toHaveFocus();
});

it("leaves composing and modified keystrokes alone and never selects collapsed descendants", async () => {
  await start(true);
  fireEvent.click(button("WBS"));
  fireEvent.click(button("Collapse all"));
  const first = check(/Product design/);
  first.focus();
  for (const options of [{ metaKey: true }, { ctrlKey: true }, { altKey: true }, { isComposing: true }]) {
    expect(fireEvent.keyDown(first, { key: "End", ...options })).toBe(true);
    expect(fireEvent.keyDown(first, { key: " ", shiftKey: true, ...options })).toBe(true);
    expect(first).toHaveFocus();
    expect(first).not.toBeChecked();
  }
  fireEvent.click(first);
  fireEvent.keyDown(first, { key: "End" });
  fireEvent.keyDown(document.activeElement!, { key: " ", shiftKey: true });
  expect(screen.getByText("3 selected")).toBeInTheDocument();
  fireEvent.click(button("Expand all"));
  expect(check(/Select visible/)).toBePartiallyChecked();
  expect(check(/keyboard navigation/)).not.toBeChecked();
});

it.each([false, true])("offers a keyboard exit from a no-match filter without editing tasks, en=%s", async en => {
  await start(en);
  fireEvent.click(button("WBS"));
  const field = screen.getByLabelText(en ? "Search tasks" : "업무 검색");
  fireEvent.change(field, { target: { value: "unmatched-404" } });
  fireEvent.click(button(en ? "Clear filters and show all tasks" : "필터 해제하고 전체 업무 보기"));
  expect(field).toHaveValue("");
  expect(document.activeElement).toHaveTextContent(en ? "All tasks · 10" : "전체 업무 · 10");
  expect(within(document.querySelector(".wpTable")!).getAllByRole("checkbox")).toHaveLength(10);
  expect(localStorage.getItem("folio:projects:drafts")).toBeNull();
});

it.each([false, true])("returns focus from import, paste, template and backup dialogs, en=%s", async en => {
  await start(en);
  fireEvent.click(button("WBS"));
  for (const name of en ? ["Import", "Paste table", "Templates", "Backup and restore"]
    : ["가져오기", "표 붙여넣기", "템플릿", "백업 및 복원"]) {
    const trigger = button(name);
    expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
    trigger.focus();
    fireEvent.click(trigger);
    const panel = screen.getByRole("dialog");
    expect(panel.contains(document.activeElement)).toBe(true);
    fireEvent(panel, new Event("cancel", { cancelable: true }));
    expect(trigger).toHaveFocus();
    expect(screen.queryByRole("dialog")).toBeNull();
  }
});

it.each([false, true])("localizes theme settings, isolates shortcuts and updates header state on close, en=%s", async en => {
  await start(en);
  const trigger = button(en ? "Theme settings" : "테마 설정");
  trigger.focus();
  fireEvent.click(trigger);
  const dialog = screen.getByRole("dialog", { name: en ? "Theme and accessibility" : "테마와 접근성" });
  const panel = within(dialog);
  const close = panel.getByRole("button", { name: en ? "Close" : "닫기" });
  expect(close).toHaveFocus();
  fireEvent.keyDown(close, { key: "k", ctrlKey: true });
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
  if (en) expect(dialog.textContent).not.toMatch(/[가-힣]/);
  fireEvent.click(panel.getByRole("button", { name: en ? "System theme" : "시스템 테마" }));
  const high = en ? "High contrast" : "고대비 모드";
  fireEvent.click(panel.getByRole("checkbox", { name: high }));
  expect(panel.getByRole("status")).toHaveTextContent(en ? "High contrast on" : "고대비 켜짐");
  expect(panel.getByLabelText(en ? "Name" : "이름")).toHaveValue(en ? "My theme" : "내 테마");
  fireEvent(dialog, new Event("cancel", { cancelable: true }));
  expect(trigger).toHaveFocus();
  expect(button(high)).toHaveAttribute("aria-pressed", "true");
  expect(button(en ? /Current theme System theme/ : /현재 테마 시스템 테마/)).toBeInTheDocument();
});

it("translates an existing save failure when switching languages without retrying the write", async () => {
  await start();
  fireEvent.click(button("WBS"));
  vi.spyOn(localStorage, "setItem").mockImplementationOnce(() => { throw new Error("quota"); });
  fireEvent.click(button("기준 일정 저장"));
  expect(screen.getByRole("alert")).toHaveTextContent("기준 일정을 저장할 수 없습니다.");
  fireEvent.click(button("Switch to English"));
  expect(screen.getByRole("alert")).toHaveTextContent("Could not save the baseline.");
  expect(localStorage.getItem("folio:projects:baseline")).toBeNull();
});

it("keeps unsaved titles per assignee, restores them on return and undoes quick capture", async () => {
  const user = userEvent.setup();
  await start();
  await user.click(button("내 업무"));
  const owner = () => screen.getByRole("combobox", { name: /담당자/ });
  const title = () => screen.getByLabelText("새 업무명");
  await user.selectOptions(owner(), "소라");
  fireEvent.change(title(), { target: { value: "회의 안건" } });
  await user.selectOptions(owner(), "준");
  expect(title()).toHaveValue("");
  await user.selectOptions(owner(), "소라");
  await user.click(button("WBS"));
  await user.click(button("내 업무"));
  expect(title()).toHaveValue("회의 안건");
  await user.click(button(/^추가$/));
  expect(title()).toHaveValue("");
  expect(button(/회의 안건/)).toBeInTheDocument();
  expect(Object.values(JSON.parse(localStorage.getItem("folio:projects:drafts")!))).toMatchObject([{ owner: "소라", title: "회의 안건" }]);
  await user.click(button(/초안 변경 취소/));
  expect(screen.queryByRole("button", { name: /회의 안건/ })).toBeNull();
});

it.each([false, true])("checks every predecessor before starting and preserves the stored owner (done=%s)", async done => {
  const user = userEvent.setup();
  const rows = example().rows;
  localStorage.setItem("folio:projects:drafts", JSON.stringify({
    5: { ...rows[4], status: done ? "Done" : "Review", progress: done ? 100 : 90 },
    7: { ...rows[6], owner: "소라", predecessorIds: [2, 5] },
  }));
  await start(true);
  await user.click(button("My work"));
  await user.selectOptions(screen.getByRole("combobox", { name: /Assignee/ }), "소라");
  fireEvent.change(screen.getByLabelText("Search my work"), { target: { value: "#7" } });
  expect(screen.queryByRole("button", { name: /#6/ })).toBeNull();
  if (!done) {
    expect(button(/Waiting for/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Start" })).toBeNull();
    return;
  }
  await user.click(button(/^Start$/));
  const task = JSON.parse(localStorage.getItem("folio:projects:drafts")!)[7];
  expect(task).toMatchObject({ status: "In Progress", title: rows[6].title, owner: "소라" });
  expect(task.actual.started).toBeTruthy();
});

it.each([false, true])("finishes my active task once with its result, supports undo (en=%s)", async en => {
  const user = userEvent.setup();
  await start(en);
  await user.click(button(en ? "My work" : "내 업무"));
  await user.selectOptions(screen.getByRole("combobox", { name: en ? /Assignee/ : /담당자/ }), "소라");
  const finish = () => button(en ? /^Finish ·/ : /^마무리 ·/);
  await user.click(finish());
  await user.click(button(en ? "Cancel" : "취소"));
  expect(localStorage.getItem("folio:projects:drafts")).toBeNull();
  await user.click(finish());
  fireEvent.change(screen.getByLabelText(en ? /Result \(optional\)/ : /작업 결과/), { target: { value: "모바일 확인" } });
  await user.click(button(en ? "Save as done" : "완료로 저장"));
  const draft = JSON.parse(localStorage.getItem("folio:projects:drafts")!)[6];
  expect(draft).toMatchObject({ title: "모바일 레이아웃 조정", owner: "소라", outcome: "모바일 확인",
    status: "Done", progress: 100, actual: {previous: { status: "In Progress", progress: 40 }} });
  expect(draft.actual.finished).toBeTruthy();
  await user.click(button(en ? "Weekly summary" : "주간 정리"));
  const weekly = screen.getByLabelText(en ? "Weekly draft" : "주간 정리 내용") as HTMLTextAreaElement;
  expect(weekly.value).toContain("모바일 확인");
  fireEvent.change(weekly, {target: {value: "private draft"}});
  await user.click(button(en ? "Close" : "닫기"));
  expect(JSON.parse(localStorage.getItem("folio:projects:drafts")!)[6]).toEqual(draft);
  await user.click(button(en ? /↶ Undo/ : /초안 변경 취소/));
  expect(finish()).toBeInTheDocument();
});
