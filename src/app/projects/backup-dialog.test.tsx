import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { I18nProvider } from "@/components/i18n-provider";
import { example } from "../api/openproject/example";
import { decodeBackup, encodeBackup } from "./project-backup";
import { activeProject, readWorkspace } from "./project-workspace";
import { captureBaseline } from "./schedule-baseline";
import Projects from "./page";

vi.mock("@/lib/csrf", () => ({ csrfFetch: async () => Response.json(example()) }));
vi.mock("@/components/theme-toggle", () => ({ ThemeToggle: () => null }));

const key = "folio:projects:";
const read = () => readWorkspace(key);
const rows = example().rows;
const tasks = [rows[0], rows[1], { ...rows[2], predecessorIds: [2], description: "검토\nQA" }];
const text = encodeBackup({ name: "Pilot", tasks, baseline: captureBaseline(tasks) });
const file = (data = text) => new File([data], "project.json", { type: "application/json" });
const open = () => click(/^(백업 및 복원|Backup and restore)$/);
const panel = () => within(screen.getByRole("dialog", { name: /백업 및 복원|Backup and restore/ }));
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const confirm = () => button(/새 프로젝트로 복원|Restore as new project/);
const upload = (backup: File) => fireEvent.change(panel().getByLabelText(/복원할 프로젝트 백업 선택|Choose a project backup/),
  { target: { files: [backup] } });
const preview = () => panel().findByRole("region", { name: /복원 미리보기|Restore preview/ });
const mount = () => render(<I18nProvider><Projects /></I18nProvider>);

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

async function start(en = false) {
  localStorage.setItem("folio_locale", en ? "en" : "ko");
  const page = mount();
  await screen.findByText(en ? "Product launch (sample)" : "제품 출시 예시");
  return page;
}

async function download() {
  const clickLink = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  const url = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:local");
  click(/JSON 백업 다운로드|Download JSON backup/);
  expect(clickLink).toHaveBeenCalledOnce();
  expect(clickLink.mock.instances[0]).toHaveProperty("download", expect.stringMatching(/^Folio-project-.*\.json$/));
  const data = await (url.mock.calls[0][0] as Blob).text();
  expect(decodeBackup(data)).toBeDefined();
  return data;
}

it.each([false, true])("exports a complete project through a filter, previews and cancels without any writes, en=%s", async en => {
  const raw = JSON.stringify({ 7: { ...rows[6], title: "Draft A", description: "줄 1\nLine 2", predecessorIds: [5, 6] } });
  localStorage.setItem(key + "drafts", raw);
  localStorage.setItem(key + "baseline", JSON.stringify(captureBaseline(rows)));
  await start(en);
  const filter = screen.getByLabelText(en ? "Search tasks" : "업무 검색");
  fireEvent.change(filter, { target: { value: "Draft A" } });
  const writes = vi.spyOn(localStorage, "setItem");
  open();
  expect(confirm()).toBeDisabled();
  const data = await download();
  const { project } = decodeBackup(data);
  expect(project.tasks).toHaveLength(10);
  expect(project.tasks[0].title).toBe(en ? "Product design" : "제품 설계");
  expect(project.tasks[6]).toMatchObject({ title: "Draft A", description: "줄 1\nLine 2", predecessorIds: [5, 6] });
  expect(project.baseline).toEqual(read().baseline);
  upload(file(data));
  expect(await preview()).toHaveTextContent(en ? "10 tasks · 2 predecessor links" : "업무 10건 · 선행 연결 2건");
  expect(panel().getByText(/\(2\)$/)).toBeInTheDocument();
  fireEvent.keyDown(document.body, { ctrlKey: true, key: "k" });
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
  fireEvent(screen.getByRole("dialog"), new Event("cancel", { cancelable: true }));
  expect(button(/백업 및 복원|Backup and restore/)).toHaveFocus();
  expect(filter).toHaveValue("Draft A");
  expect(writes).not.toHaveBeenCalled();
  expect(localStorage.getItem(key + "drafts")).toBe(raw);
  open();
  expect(confirm()).toBeDisabled();
});

it("restores once, handles a name collision, undoes, redoes and reopens the selected copy", async () => {
  const original = { id: 41, name: "pilot", drafts: {} };
  localStorage.setItem(key + "projects", JSON.stringify([original]));
  const page = await start();
  const writes = vi.spyOn(localStorage, "setItem");
  open();
  upload(file());
  expect(await preview()).toHaveTextContent("기준 일정 · 변경 0건");
  expect(screen.getByText("새 프로젝트 · Pilot (2)")).toBeInTheDocument();
  expect(writes).not.toHaveBeenCalled();
  fireEvent.click(confirm());
  const copy = activeProject(read())!;
  expect(writes.mock.calls.map(([name]) => name)).toEqual([key + "projects", key + "lastProject"]);
  expect(localStorage.getItem(key + "lastProject")).toBe(String(copy.id));
  expect(copy.name).toBe("Pilot (2)");
  expect(read().projects[0]).toEqual(original);
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("WBS");
  expect(document.querySelector(".wpTable")).toHaveTextContent("첫 화면 흐름 검토");
  const values = Object.values(copy.drafts);
  expect(values[2]).toMatchObject({ parent: values[0].id, predecessorIds: [values[1].id], description: "검토\nQA" });
  click(/초안 변경 취소.*프로젝트 복원/);
  expect(read().projects).toEqual([original]);
  expect(read().activeId).toBe(0);
  click(/다시 실행.*프로젝트 복원/);
  expect(activeProject(read())).toEqual(copy);
  page.unmount();
  mount();
  expect(await screen.findByRole("combobox", { name: "프로젝트" })).toHaveDisplayValue("Pilot (2)");
  open();
  const again = decodeBackup(await download()).project;
  expect(again).toEqual({ name: copy.name, tasks: values, baseline: copy.baseline });
});

it("does not let a bad replacement or a late file read reuse a previous confirmation", async () => {
  await start(true);
  open();
  upload(file());
  await preview();
  expect(confirm()).toBeEnabled();
  const slow = file();
  let finish!: (buffer: ArrayBuffer) => void;
  const pending = new Promise<ArrayBuffer>(resolve => { finish = resolve; });
  vi.spyOn(slow, "arrayBuffer").mockReturnValue(pending);
  upload(slow);
  expect(confirm()).toBeDisabled();
  upload(file(text.replace("Pilot", "Other")));
  expect(await panel().findByRole("alert")).toHaveTextContent("File changed or damaged");
  await act(async () => finish(await file().arrayBuffer()));
  expect(confirm()).toBeDisabled();
  expect(panel().queryByRole("region")).toBeNull();
  expect(read().projects).toHaveLength(0);
  upload(file());
  await preview();
  expect(confirm()).toBeEnabled();
});

it("blocks a full dataset and a truncated file without changing the undo stack", async () => {
  await start();
  click("WBS");
  click("기준 일정 저장");
  open();
  upload(file('{"format":"folio-dataset"}'));
  expect(await panel().findByRole("alert")).toHaveTextContent("전체 데이터 백업");
  upload(file("{"));
  expect(await panel().findByRole("alert")).toHaveTextContent("프로젝트 백업 JSON");
  expect(confirm()).toBeDisabled();
  click("취소");
  click(/초안 변경 취소.*기준 일정/);
  expect(read().baseline).toBeNull();
  expect(localStorage.getItem(key + "projects")).toBeNull();
});

it("keeps the preview and custom name on quota failure and retries without duplicating anything", async () => {
  await start(true);
  open();
  upload(file());
  await preview();
  const name = panel().getByLabelText("New project name (optional)");
  fireEvent.change(name, { target: { value: "  Retry QA  " } });
  vi.spyOn(localStorage, "setItem").mockImplementationOnce(() => { throw new Error("quota"); });
  fireEvent.click(confirm());
  expect(panel().getByRole("alert")).toHaveTextContent("Could not save the project");
  expect(read().projects).toHaveLength(0);
  expect(screen.queryByRole("button", { name: /Undo/ })).toBeNull();
  expect(name).toHaveValue("  Retry QA  ");
  fireEvent.click(confirm());
  expect(read().projects.map(p => p.name)).toEqual(["Retry QA"]);
});

it("refuses a stale preview when another tab changes projects", async () => {
  await start();
  open();
  upload(file());
  await preview();
  const newer = JSON.stringify([{ id: 1, name: "Another", drafts: {} }]);
  localStorage.setItem(key + "projects", newer);
  fireEvent.click(confirm());
  expect(panel().getByRole("alert")).toHaveTextContent("다른 탭");
  expect(localStorage.getItem(key + "projects")).toBe(newer);
  expect(sessionStorage.getItem(key + "activeProject")).toBe("0");
  expect(localStorage.getItem(key + "lastProject")).toBeNull();
});

it("restores separately even when the legacy drafts and cached response are unreadable", async () => {
  localStorage.setItem(key + "drafts", "{");
  sessionStorage.setItem(key + "data", "{");
  await start();
  expect(screen.getByRole("alert")).toHaveTextContent("초안을 읽을 수 없어");
  open();
  expect(panel().queryByRole("button", { name: /다운로드/ })).toBeNull();
  upload(file());
  await preview();
  fireEvent.click(confirm());
  expect(activeProject(read())?.name).toBe("Pilot");
  expect(localStorage.getItem(key + "drafts")).toBe("{");
});

it("protects an unreadable project list while keeping preview and sample download available", async () => {
  localStorage.setItem(key + "projects", "[");
  await start(true);
  expect(screen.getByRole("alert")).toHaveTextContent("read-only");
  open();
  expect(decodeBackup(await download()).project.tasks).toHaveLength(10);
  upload(file());
  await preview();
  expect(confirm()).toBeDisabled();
  expect(panel().getByRole("alert")).toHaveTextContent("another browser");
  expect(localStorage.getItem(key + "projects")).toBe("[");
});

it("warns when a damaged optional baseline is skipped, preserves it across restore and allows explicit replacement", async () => {
  localStorage.setItem(key + "baseline", "{");
  await start();
  expect(screen.getByRole("alert")).toHaveTextContent("기준 일정이 손상");
  open();
  expect(panel().getByRole("alert")).toHaveTextContent("백업에서 제외");
  const data = await download();
  expect(decodeBackup(data).project.baseline).toBeNull();
  upload(file(data));
  await preview();
  fireEvent.click(confirm());
  expect(localStorage.getItem(key + "baseline")).toBe("{");
  expect(screen.queryByRole("alert")).toBeNull();
  click(/초안 변경 취소.*프로젝트 복원/);
  expect(screen.getByRole("alert")).toHaveTextContent("기준 일정이 손상");
  click("기준 일정 저장");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(Object.keys(read().baseline!.dates)).toHaveLength(10);
});

it("avoids duplicate sample names when restoring across languages", async () => {
  await start(true);
  open();
  upload(file(encodeBackup({ name: "제품 출시 예시", tasks, baseline: null })));
  await preview();
  expect(panel().getByText("New project: 제품 출시 예시 (2)")).toBeInTheDocument();
  fireEvent.click(confirm());
  click("한국어로 전환");
  expect(screen.getByRole("combobox", { name: "프로젝트" })).toHaveDisplayValue("제품 출시 예시 (2)");
  expect(screen.getByRole("option", { name: "제품 출시 예시" })).toBeInTheDocument();
});
