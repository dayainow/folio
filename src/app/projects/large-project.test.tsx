import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { I18nProvider } from "@/components/i18n-provider";
import { monthDays, tree, wbsNumbers, type Task } from "./model";
import { summarize } from "./task-progress";
import { addProject } from "./project-workspace";
import * as csv from "./project-csv";
import Projects from "./page";

vi.mock("@/components/theme-toggle", () => ({ ThemeToggle: () => null }));
vi.mock("@/lib/csrf", () => ({ csrfFetch: () => { throw Error("Use the synthetic cache"); } }));

const days = monthDays(new Date());
const rows: Task[] = Array.from({ length: 1000 }, (_, i) => ({
  id: i + 1, parent: i % 20 ? i - i % 20 + 1 : null,
  title: "QA 업무 " + String(i + 1).padStart(4, "0"), owner: "Team " + i % 5,
  kind: i % 20 ? "Task" : "Phase", status: "In Progress", version: 0,
  description: "", effort: "", start: days[1], end: days[2], progress: i % 101,
  predecessorIds: i % 20 > 1 ? [i] : [],
}));
const key = "folio:projects:";
const all = (query: string) => Array.from(document.querySelectorAll<HTMLElement>(query));
const one = (query: string) => all(query)[0];
const click = (selector: string) => fireEvent.click(one(selector));
const change = (selector: string, value: string) => fireEvent.change(one(selector), { target: { value } });
const press = (element: HTMLElement, key: string) => fireEvent.keyDown(element, { key });
const nav = (name: RegExp) => fireEvent.click(within(one("aside nav")).getByRole("button", { name }));
const page = ".wpPages select";
const input = ".wpQuick input";
const active = ".wpQuick [aria-selected=true]";
const filter = ".wpTools input";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

async function start(tasks = rows, en = false) {
  localStorage.setItem("folio_locale", en ? "en" : "ko");
  sessionStorage.setItem(key + "data", JSON.stringify({
    rows: tasks, at: new Date().toISOString(), name: "Synthetic", scopes: [{ name: "Even", ids: tasks.filter(t => t.id % 2 === 0).map(t => t.id) }],
  }));
  render(<I18nProvider><Projects /></I18nProvider>);
  nav(/^WBS$/);
  await waitFor(() => expect(one(".wpTools strong")).toHaveTextContent(String(tasks.length)));
}

it("walks unordered children once per level in source order, including orphan roots", () => {
  const mixed = [rows[2], rows[19], rows[20], rows[1], rows[0], rows[45]];
  expect(tree(mixed).map(({ task }) => task.id)).toEqual([21, 1, 3, 20, 2, 46]);
  expect(tree(mixed, [1]).map(({ task }) => task.id)).toEqual([21, 1, 46]);
  expect([...wbsNumbers(mixed).values()]).toEqual(["1", "2", "2.1", "2.2", "2.3", "3"]);
});

// Keep the full 1,000-row fixture in both runs. Start the second run on
// page 10 so the transition across the split is covered as well.
it.each([0, 10])("visits each WBS row in order across ten pages from offset %i", async (first) => {
  await start();
  expect(all(".wpPages")).toHaveLength(2);
  const numbers = [...wbsNumbers(rows).values()];
  expect(numbers).toHaveLength(1000);
  if (first) change(page, String(first - 1));
  for (let i = first; i < first + 10; i++) {
    if (i) change(page, String(i));
    const visible = all(".wpTable .wpNumber").map(node => node.textContent);
    expect(visible).toHaveLength(50);
    expect(visible).toEqual(numbers.slice(i * 50, (i + 1) * 50));
    if (i === 1) expect(one(".wpPageParent")).toHaveTextContent("상위 업무 · 3 QA 업무 0041");
  }
  if (first === 0) return;
  expect(one(".wpTable")).toHaveTextContent("QA 업무 1000");
  expect(one(".wpPages button:last-child")).toBeDisabled();
  fireEvent.click(all(".wpPages button:first-child").at(-1)!);
  expect(one(page)).toHaveFocus();
  expect(one(page)).toHaveValue("18");
});

it("keeps cross-page selection, Shift ranges, bulk undo and CSV scope independent of pagination", async () => {
  const download = vi.spyOn(csv, "downloadTasks").mockImplementation(() => {});
  await start();
  click(".wpTable input");
  click(".wpPages button:last-child");
  fireEvent.click(one(".wpTable input"), { shiftKey: true });
  expect(one(".wpBulk")).toHaveTextContent("51건 선택");
  click(".wpBulk input");
  expect(one(".wpBulk")).toHaveTextContent("모든 페이지의 업무 선택 (1000)");
  expect(one(".wpBulk")).toHaveTextContent("1000건 선택");
  change(".wpBulkFields label:nth-child(2) select", "Done");
  click(".wpBulkFields button");
  const saved = JSON.parse(localStorage.getItem(key + "drafts")!);
  expect(Object.keys(saved)).toHaveLength(950);
  expect(saved[1]).toBeUndefined();
  expect(one(".wpRollup")).toHaveTextContent("100%");
  expect(saved[1000].status).toBe("Done");
  click(".wpUndo");
  expect(JSON.parse(localStorage.getItem(key + "drafts")!)).toEqual({});
  click(".wpExport");
  expect(download.mock.calls[0][0]).toEqual(summarize(rows).tasks);
  change(".wpScope", "0");
  expect(one(page)).toHaveValue("0");
  expect(one(".wpBulk")).toHaveTextContent("(500)");
  click(".wpExport");
  expect(download.mock.calls[1][0]).toEqual(rows.filter(t => t.id % 2 === 0));
});

it("clamps on collapse and resets filters without changing WBS numbers or selecting context parents", async () => {
  await start();
  change(page, "19");
  click(".wpWbsTools button:nth-last-child(2)");
  expect(all(".wpPages")).toHaveLength(0);
  expect(all(".wpNumber")).toHaveLength(50);
  click(".wpWbsTools button:last-child");
  expect(one(page)).toHaveValue("0");
  change(page, "19");
  change(filter, "QA 업무 1000");
  expect(all(".wpNumber").map(el => el.textContent)).toEqual(["50", "50.19"]);
  expect(all(".wpTable input")).toHaveLength(1);
  change(filter, "absent");
  expect(all(".wpNumber")).toHaveLength(0);
  change(filter, "");
  expect(one(page)).toHaveValue("0");
});

it("locates a weekly task beyond the first WBS page with focus and unfolded ancestors", async () => {
  const tasks = rows.map(t => t.id === 1000 ? t : { ...t, start: "", end: "" });
  await start(tasks);
  click(".wpWbsTools button:nth-last-child(2)");
  nav(/주간 배정|Weekly workload/);
  change(".wpWeekTools input[type=date]", days[1]);
  click(".wpWeekTask button:last-child");
  expect(one("#wp-task-1000")).toHaveFocus();
  expect(one(page)).toHaveValue("1");
  expect(one(".wpTable")).toHaveTextContent("QA 업무 1000");
});

it("moves between Gantt pages in both directions and edits only the requested bar", async () => {
  await start(rows, true);
  nav(/간트차트|Gantt/);
  expect(all(".wpSpan")).toHaveLength(50);
  const last = all(".wpSpan").at(-1)!;
  press(last, "ArrowDown");
  expect(one(".wpSpan")).toHaveFocus();
  expect(one(".wpSpan")).toHaveAccessibleName(/0051/);
  expect(one(".wpConflict")).toHaveTextContent("0050");
  press(one(".wpSpan"), "ArrowUp");
  expect(all(".wpSpan").at(-1)).toHaveFocus();
  expect(one(page)).toHaveValue("0");
  change(page, "19");
  const final = all(".wpSpan").at(-1)!;
  final.focus();
  press(final, "ArrowDown");
  expect(final).toHaveFocus();
  press(final, "ArrowLeft");
  expect(JSON.parse(localStorage.getItem(key + "drafts")!)[1000].start).toBe(days[0]);
  expect(final).toHaveFocus();
  click(".wpUndo");
  expect(one(page)).toHaveValue("19");
  expect(final).toHaveAccessibleName(new RegExp(days[1]));
  change(filter, "QA 업무 0");
  expect(one(page)).toHaveValue("0");
});

it("follows a bar across months when its new position is on a later page", async () => {
  const next = new Date(days.at(-1)! + "T12:00");
  next.setDate(next.getDate() + 1);
  const day = monthDays(next)[0];
  const tasks = rows.slice(0, 103).map(t => {
    const date = t.id === 103 ? days.at(-1)! : day;
    return { ...t, start: date, end: date, predecessorIds: [] };
  });
  await start(tasks);
  nav(/간트차트|Gantt/);
  const bar = one(".wpSpan");
  bar.focus();
  press(bar, "ArrowRight");
  expect(one(page)).toHaveValue("2");
  expect(bar).toHaveFocus();
  expect(bar).toHaveAccessibleName(new RegExp(day));
  click(".wpUndo");
  expect(all(".wpSpan")).toHaveLength(1);
  click(".wpRedo");
  expect(one(page)).toHaveValue("2");
  expect(all(".wpSpan").at(-1)).toHaveAccessibleName(/0103/);
});

it("bounds unscheduled rows and reaches the final partial page", async () => {
  await start(rows.slice(0, 103).map(t => ({ ...t, start: "", end: "" })));
  nav(/간트차트|Gantt/);
  expect(all(".wpSpan")).toHaveLength(0);
  expect(all(".wpRow")).toHaveLength(50);
  change(page, "2");
  expect(all(".wpRow")).toHaveLength(3);
  expect(all(".wpRow").at(-1)).toHaveTextContent("0103");
});

it.each([false, true])("pages all quick results by keyboard and button, en=%s", async en => {
  await start(rows, en);
  click(".wpFind");
  change(input, "QA");
  expect(all(".wpQuick [role=option]")).toHaveLength(50);
  expect(one(active)).toHaveAttribute("aria-setsize", "1000");
  press(one(input), "Tab");
  press(document.activeElement as HTMLElement, "Tab");
  expect(one(".wpQuickPages button:last-child")).toHaveFocus();
  click(".wpQuickPages button:last-child");
  expect(one(input)).toHaveFocus();
  expect(one(active)).toHaveAttribute("aria-posinset", "51");
  press(one(input), "ArrowUp");
  expect(one(active)).toHaveTextContent("0050");
  press(one(input), "PageDown");
  expect(one(active)).toHaveTextContent("0100");
  press(one(input), "PageUp");
  expect(one(active)).toHaveTextContent("0050");
  change(input, "QA 업무");
  press(one(input), "ArrowUp");
  expect(one(active)).toHaveAttribute("aria-posinset", "1000");
  expect(one(input)).toHaveAttribute("aria-activedescendant", one(active).id);
  press(one(input), "Enter");
  expect(one("dialog[open] form input")).toHaveValue("QA 업무 1000");
  expect(all(".wpLinks .wpTaskPicker > select option")).toHaveLength(51);
});

it("retains an off-page parent and can choose the final eligible parent and predecessor by search", async () => {
  const state = addProject({ activeId: 0, drafts: {}, projects: [] }, "QA", rows);
  localStorage.setItem(key + "projects", JSON.stringify(state.projects));
  sessionStorage.setItem(key + "activeProject", String(state.activeId));
  await start();
  change(page, "19");
  fireEvent.click(all(".wpWbsTitle button[id]").at(-1)!);
  const field = "form > .wpTaskPicker";
  const parent = field + " > select";
  const before = (one(parent) as HTMLSelectElement).value;
  expect(one(parent)).toHaveDisplayValue(/0981/);
  change(field + " input", "no match");
  expect(one(parent)).toHaveValue(before);
  change(field + " input", "QA 업무 0998");
  const candidate = (all(parent + " option").at(-1) as HTMLOptionElement).value;
  change(parent, candidate);
  expect(one(parent)).toHaveValue(candidate);
  change(".wpLinks input", "QA 업무 0997");
  const predecessor = (all(".wpLinks .wpTaskPicker > select option").at(-1) as HTMLOptionElement).value;
  change(".wpLinks .wpTaskPicker > select", predecessor);
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "변경사항 저장" }));
  const project = JSON.parse(localStorage.getItem(key + "projects")!)[0];
  const edited = project.drafts[Object.keys(project.drafts).at(-1)!];
  expect(edited.parent).toBe(Number(candidate));
  expect(edited.predecessorIds).toContain(Number(predecessor));
});

it("tracks a shorter mobile visual viewport and removes listeners on close", async () => {
  const viewport = Object.assign(new EventTarget(), { height: 700, offsetTop: 0 });
  vi.stubGlobal("visualViewport", viewport);
  const stop = vi.spyOn(viewport, "removeEventListener");
  await start(rows.slice(0, 55));
  click(".wpFind");
  const panel = one(".wpQuick");
  expect(panel.style.getPropertyValue("--search-height")).toBe("700px");
  viewport.height = 255;
  viewport.offsetTop = 37;
  viewport.dispatchEvent(new Event("resize"));
  expect(panel).toHaveAttribute("data-short");
  expect(panel.style.getPropertyValue("--search-offset")).toBe("37px");
  expect(panel.style.getPropertyValue("--search-height")).toBe("255px");
  viewport.height = 690;
  viewport.dispatchEvent(new Event("resize"));
  expect(panel).not.toHaveAttribute("data-short");
  press(one(input), "Escape");
  expect(stop).toHaveBeenCalledWith("resize", expect.any(Function));
  expect(stop).toHaveBeenCalledWith("scroll", expect.any(Function));
});

it.each([false, true])("moves WBS focus across pages and applies a keyboard range only once, en=%s", async en => {
  await start(rows, en);
  const title = one("#wp-task-50");
  title.focus();
  press(title, "ArrowDown");
  expect(one("#wp-task-51")).toHaveFocus();
  press(one("#wp-task-51"), "ArrowUp");
  expect(one("#wp-task-50")).toHaveFocus();
  press(one("#wp-task-50"), "End");
  expect(one("#wp-task-1000")).toHaveFocus();
  press(one("#wp-task-1000"), "Home");
  expect(one("#wp-task-1")).toHaveFocus();
  const first = one(".wpTable input");
  first.focus();
  fireEvent.click(first);
  press(first, "End");
  const last = all(".wpTable input").at(-1)!;
  expect(last).toHaveFocus();
  const range = { key: " ", shiftKey: true };
  expect(fireEvent.keyDown(last, range)).toBe(false);
  fireEvent.keyDown(last, { ...range, repeat: true });
  expect(one(".wpBulk [role=status]")).toHaveTextContent(en ? "1000 selected" : "1000건 선택");
  press(last, "Home");
  fireEvent.keyDown(one(".wpTable input"), range);
  expect(one(".wpBulk input")).not.toBeChecked();
  expect(all(".wpBulkFields")).toHaveLength(0);
  expect(localStorage.getItem(key + "drafts")).toBeNull();
});

it.each([false, true])("pages weekly owners independently of task results, CSV and WBS links, en=%s", async en => {
  const download = vi.spyOn(csv, "downloadTasks").mockImplementation(() => {});
  const tasks = rows.map(task => ({ ...task, owner: "QA-" + String(task.id).padStart(4, "0") }));
  await start(tasks, en);
  nav(/주간 배정|Weekly workload/);
  change(".wpWeekTools input[type=date]", days[1]);
  const ownerPage = ".wpWeekly > .wpPages select";
  const taskPage = ".wpWeekResults .wpPages select";
  expect(one(ownerPage)).toHaveAccessibleName(en ? "Weekly assignees · Row range" : "주간 담당자 · 행 범위");
  expect(one(taskPage)).toHaveAccessibleName(en ? "Selected tasks · Row range" : "선택한 업무 · 행 범위");
  expect(all(".wpWeekOwner")).toHaveLength(50);
  expect(all(".wpWeekTask")).toHaveLength(50);
  change(ownerPage, "18");
  expect(one(taskPage)).toHaveValue("0");
  expect(all(".wpWeekOwner").at(-1)).toHaveTextContent("QA-1000");
  change(taskPage, "18");
  expect(one(".wpWeekResults [role=status]")).toHaveTextContent(en ? "Rows 901 to 950 of 950" : "전체 950행 중 901행부터 950행까지");
  click(".wpExport");
  expect(download.mock.calls[0][0]).toHaveLength(950);
  fireEvent.click(all(".wpWeekOwner").at(-1)!);
  expect(all(".wpWeekTask")).toHaveLength(1);
  expect(all(taskPage)).toHaveLength(0);
  expect(one(ownerPage)).toHaveValue("18");
  click(".wpExport");
  expect(download.mock.calls[1][0].map(task => task.id)).toEqual([1000]);
  click(".wpWeekTask button:last-child");
  expect(one("#wp-task-1000")).toHaveFocus();
});
