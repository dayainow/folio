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
const drafts = (): Drafts => JSON.parse(localStorage.getItem(key) ?? "{}");
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const panel = () => within(screen.getByRole("dialog", { name: /업무 가져오기|Import tasks/ }));
const field = (name: string) => panel().getByLabelText(name);
const change = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
const confirm = () => panel().getByRole("button", { name: /건 가져오기|Import \d/ });
const paste = (target: Element, text: string) => {
  const data = new DataTransfer();
  data.setData("text/plain", text);
  data.setData("text/html", "<table><tr><td>Ignored</td></tr></table>");
  return fireEvent(target, new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data }));
};
const sample = "Task name\tAssignee\nQA draft\tSora";
async function start(en = false, wbs = true) {
  localStorage.setItem("folio_locale", en ? "en" : "ko");
  const page = render(<I18nProvider><Projects /></I18nProvider>);
  await screen.findByText(en ? "Product launch (sample)" : "제품 출시 예시");
  if (wbs) click("WBS");
  return page;
}

it("previews Korean Excel rows before a single write, remaps both link types and undoes the entire paste", async () => {
  const before = { 1: { ...example().rows[0], owner: "기존 담당자" } };
  localStorage.setItem(key, JSON.stringify(before));
  await start();
  const writes = vi.spyOn(localStorage, "setItem");
  const text = "번호\t상위 번호\t업무명\t선행 업무 번호\t담당자\t상태\t진행률\t설명\r\n" +
    'C\tA\t출시 점검\tA,B\t소라\t진행 중\t50%\t"첫 줄\n둘째 줄"\r\nA\t\t출시 준비\t\t\t\t\t\r\nB\t\t문서 확인\t\t\t\t\t\r\n';
  expect(paste(document.querySelector(".wpTable")!, text)).toBe(false);
  expect(panel().getByText("미리보기 · 3")).toBeInTheDocument();
  expect(panel().getAllByRole("listitem")[0]).toHaveTextContent("상위 A · 선행 A,B · 소라");
  expect(panel().queryByText(/Ignored/)).toBeNull();
  expect(writes).not.toHaveBeenCalled();
  expect(drafts()).toEqual(before);
  fireEvent.click(confirm());
  expect(writes).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("dialog")).toBeNull();
  const after = drafts();
  expect(after[1]).toEqual(before[1]);
  const [child, parent, check] = Object.values(after).filter(t => t.id < 0);
  expect(child).toMatchObject({
    title: "출시 점검", status: "In Progress", progress: 50, owner: "소라", description: "첫 줄\n둘째 줄",
    parent: parent.id, predecessorIds: [parent.id, check.id],
  });
  click(/초안 변경 취소/);
  expect(drafts()).toEqual(before);
  click(/다시 실행/);
  expect(drafts()).toEqual(after);
});

it("opens an empty, focused paste area and replaces stale previews on invalid input, clear and cancel", async () => {
  await start(true);
  click("Paste table");
  const input = field("Table copied from Excel");
  expect(input).toHaveFocus();
  expect(confirm()).toBeDisabled();
  paste(input, sample);
  expect(confirm()).toBeEnabled();
  paste(input, 'Title\tNotes\nBroken\t"oops');
  expect(panel().getByRole("alert")).toHaveTextContent("Check quotes");
  expect(panel().queryByText(/QA draft/)).toBeNull();
  expect(confirm()).toBeDisabled();
  paste(input, "Title\tStart\nInvalid\t2027-02-29");
  expect(panel().getByRole("alert")).toHaveTextContent("Row 2");
  expect(confirm()).toBeDisabled();
  change("Table copied from Excel", "Title\tStart\nValid\t2027-02-28");
  expect(confirm()).toBeEnabled();
  click("Clear");
  expect(input).toHaveValue("");
  expect(confirm()).toBeDisabled();
  paste(input, sample);
  click("Cancel");
  click("Paste table");
  expect(field("Table copied from Excel")).toHaveValue("");
  expect(drafts()).toEqual({});
});

it("allows manual mapping, revalidates edits and detects duplicate mappings", async () => {
  await start(true);
  paste(document.body, "Heading\t\nAction\tPerson\nTest\tLee");
  change("Header row", "1");
  expect(confirm()).toBeDisabled();
  change("Task name", "0");
  change("Assignee", "0");
  expect(panel().getByRole("alert")).toHaveTextContent("Assign each column only once");
  expect(confirm()).toBeDisabled();
  change("Assignee", "1");
  change("Table copied from Excel", "Heading\t\nAction\tPerson\nTest\tKim");
  expect(field("Assignee")).toHaveValue("1");
  fireEvent.click(confirm());
  expect(Object.values(drafts())).toMatchObject([{ title: "Test", owner: "Kim" }]);
});

it("supports headerless ranges with a parent in the first row and errors at original row numbers", async () => {
  await start();
  paste(document.body, "A\t기획\t\nB\t시안\tB");
  change("열 이름이 있는 행", "-1");
  change("업무명", "1");
  change("번호", "0");
  change("상위 번호", "2");
  expect(panel().getByRole("alert")).toHaveTextContent("2행 · 상위 업무가 순환합니다.");
  expect(confirm()).toBeDisabled();
  change("엑셀에서 복사한 표", "A\t기획\t\nB\t시안\tA");
  fireEvent.click(confirm());
  const [parent, child] = Object.values(drafts());
  expect(parent.title).toBe("기획");
  expect(child.parent).toBe(parent.id);
});

it("does not intercept other views, plain notes, editable fields, modal dialogs or unmounted screens", async () => {
  const page = await start(false, false);
  expect(paste(document.body, sample)).toBe(true);
  click("WBS");
  expect(paste(document.body, "한 줄 메모\r\n")).toBe(true);
  expect(paste(document.body, "\t\n")).toBe(true);
  expect(paste(screen.getByLabelText("업무 검색"), sample)).toBe(true);
  expect(paste(screen.getByLabelText("상태 필터"), sample)).toBe(true);
  fireEvent.click(screen.getByRole("checkbox", { name: /출시 승인/ }));
  fireEvent.change(screen.getByLabelText("담당자 변경"), { target: { value: "new" } });
  expect(paste(screen.getByLabelText("새 담당자"), sample)).toBe(true);
  click("업무 추가");
  expect(paste(document.body, sample)).toBe(true);
  expect(paste(screen.getByRole("dialog").querySelector("textarea")!, sample)).toBe(true);
  expect(screen.queryByRole("dialog", { name: "업무 가져오기" })).toBeNull();
  page.unmount();
  expect(paste(document.body, sample)).toBe(true);
});

it("keeps the current filters and bulk selection when cancelling and clears them only after a successful import", async () => {
  await start();
  click("미배정 · 2");
  const check = screen.getByRole("checkbox", { name: /키보드 탐색/ });
  fireEvent.click(check);
  paste(check, sample);
  fireEvent(screen.getByRole("dialog"), new Event("cancel", { cancelable: true }));
  expect(check).toBeChecked();
  expect(screen.getByRole("button", { name: "미배정 · 2" })).toHaveAttribute("aria-pressed", "true");
  paste(check, sample);
  fireEvent.click(confirm());
  expect(screen.getByRole("checkbox", { name: /QA draft/ })).not.toBeChecked();
  expect(screen.queryByRole("checkbox", { checked: true })).toBeNull();
});

it("keeps file import working and switches between sources without carrying over data", async () => {
  await start(true, false);
  click("Import");
  const upload = () => fireEvent.change(field("Task file"), { target: {
    files: [new File(["Title,Owner\nFrom CSV,Lee"], "sample.csv", { type: "text/csv" })],
  } });
  upload();
  expect(await panel().findByRole("listitem")).toHaveTextContent("From CSV");
  paste(screen.getByRole("dialog"), sample);
  expect(panel().getByRole("listitem")).toHaveTextContent("QA draft");
  expect(panel().queryByLabelText("Task file")).toBeNull();
  click("File");
  expect(confirm()).toBeDisabled();
  expect(panel().queryByRole("listitem")).toBeNull();
  upload();
  expect(await panel().findByRole("listitem")).toHaveTextContent("From CSV");
  fireEvent.click(confirm());
  expect(Object.values(drafts())).toMatchObject([{ title: "From CSV", owner: "Lee" }]);
});

it("blocks a batch with a duplicate ID, missing predecessor and reversed dates, including its valid rows", async () => {
  await start(true);
  paste(document.body, "ID\tTitle\tPredecessors\tStart\tEnd\nA\tFirst\t\t\t\nA\tSecond\tB\t2027-03-02\t2027-03-01");
  const alert = panel().getByRole("alert");
  expect(alert).toHaveTextContent("Row 3 · Duplicate ID A");
  expect(alert).toHaveTextContent("Row 3 · Predecessor not found: B");
  expect(alert).toHaveTextContent("Row 3 · End precedes start.");
  expect(confirm()).toBeDisabled();
  fireEvent.click(confirm());
  expect(drafts()).toEqual({});
});

it("keeps pasted text on failed storage and retries only in the selected project", async () => {
  const projects = [{ id: 1, name: "Pilot", drafts: {} }, { id: 2, name: "Plan", drafts: {} }];
  const store = "folio:projects:projects";
  localStorage.setItem(store, JSON.stringify(projects));
  sessionStorage.setItem("folio:projects:activeProject", "2");
  await start(true);
  paste(document.body, sample);
  expect(panel().getByText(/Plan/)).toBeInTheDocument();
  vi.spyOn(localStorage, "setItem").mockImplementationOnce(() => { throw Error("quota"); });
  fireEvent.click(confirm());
  expect(panel().getByRole("alert")).toHaveTextContent("Could not save");
  expect(field("Table copied from Excel")).toHaveValue(sample);
  expect(JSON.parse(localStorage.getItem(store)!)).toEqual(projects);
  fireEvent.click(confirm());
  const [pilot, plan] = JSON.parse(localStorage.getItem(store)!);
  expect(pilot).toEqual(projects[0]);
  expect(Object.values(plan.drafts)).toMatchObject([{ title: "QA draft" }]);
  expect(drafts()).toEqual({});
  click(/Undo/);
  expect(JSON.parse(localStorage.getItem(store)!)).toEqual(projects);
});

it("rejects 1,001 headerless tasks, clears outdated previews and recovers with a smaller table", async () => {
  await start(true);
  paste(document.body, "Item\n".repeat(1001));
  change("Header row", "-1");
  expect(panel().getByText(/Use up to 3 MB/)).toBeInTheDocument();
  expect(confirm()).toBeDisabled();
  paste(field("Table copied from Excel"), sample);
  expect(confirm()).toBeEnabled();
  paste(field("Table copied from Excel"), "Title\n" + "X\n".repeat(1001));
  expect(panel().getByRole("alert")).toHaveTextContent("1,000 tasks");
  expect(confirm()).toBeDisabled();
  expect(panel().queryByRole("listitem")).toBeNull();
  paste(field("Table copied from Excel"), "Title\nOne, two; three");
  fireEvent.click(confirm());
  expect(Object.values(drafts())).toMatchObject([{ title: "One, two; three" }]);
});

it("shows ignored columns, maps a blank heading and removes a stale mapping when the column disappears", async () => {
  await start(true);
  paste(document.body, "Title\tStatus\nRelease\tReview\tSam");
  expect(panel().getByText(/1 of 3 columns skipped/)).toBeInTheDocument();
  change("Assignee", "2");
  expect(panel().getByRole("listitem")).toHaveTextContent("Sam · Review");
  change("Table copied from Excel", "Title\tStatus\nRelease\tDone");
  expect(field("Assignee")).toHaveValue("-1");
  expect(panel().getByRole("listitem")).toHaveTextContent("Done");
  expect(panel().getByText(/0 of 2 columns skipped/)).toBeInTheDocument();
});

it("retains the corrected preview and the other tab's edits when a concurrent write is detected", async () => {
  await start();
  paste(document.body, "업무명\t담당자\n테스트\t가람");
  const newer = { 1: { ...example().rows[0], owner: "새 담당자" } };
  localStorage.setItem(key, JSON.stringify(newer));
  fireEvent.click(confirm());
  expect(panel().getByRole("alert")).toHaveTextContent("다른 탭");
  expect(panel().getByRole("listitem")).toHaveTextContent("가람");
  expect(drafts()).toEqual(newer);
  click("취소");
  expect(screen.queryByRole("button", { name: /초안 변경 취소/ })).toBeNull();
});
