import { kinds, statuses, type Task } from "./model";
import { linkMessage, predecessorIssue } from "./predecessors";

export const columns = {
  title: [
    "업무명",
    "Task name",
    "title",
    "task",
    "업무",
    "작업명",
    "제목",
    "name",
  ],
  id: ["번호", "ID", "WBS", "업무번호", "task id", "wbs code"],
  parent: [
    "상위 번호",
    "Parent ID",
    "parent",
    "상위 업무",
    "상위ID",
    "상위 WBS",
  ],
  kind: ["유형", "Type", "kind", "종류"],
  status: ["상태", "Status", "진행상태"],
  owner: ["담당자", "Assignee", "Owner", "담당"],
  start: ["시작일", "Start date", "start", "착수일", "계획 시작일"],
  end: ["종료일", "End date", "end", "due date", "마감일", "계획 종료일"],
  progress: [
    "진행률(%)",
    "Progress (%)",
    "progress",
    "진행률",
    "진척률",
    "진척률(%)",
  ],
  description: ["설명", "Description", "비고", "notes"],
  predecessors: ["선행 업무 번호", "Predecessor IDs", "선행 업무", "선행 번호", "Predecessors", "Predecessor ID"],
};
export type Field = keyof typeof columns;
export type Mapping = Record<Field, number>;
export const fields = Object.keys(columns) as Field[];
const normalize = (s: string) => s.toLowerCase().replace(/[\s_-]/g, "");
export function autoMap(header: string[]) {
  return Object.fromEntries(
    fields.map((key) => [
      key,
      header.findIndex(
        (h) =>
          h && columns[key].some((alias) => normalize(alias) === normalize(h)),
      ),
    ]),
  ) as Mapping;
}
export function dateValue(value: string, excel: boolean, use1904: boolean) {
  if (!value) return "";
  if (excel && /^\d+(\.\d+)?$/.test(value)) {
    const n = Math.floor(Number(value));
    if (n > 2958465 || (!use1904 && n === 60)) return null;
    const day = new Date(
      (n - (use1904 ? 24107 : n < 60 ? 25568 : 25569)) * 86400000,
    );
    return day.getUTCFullYear() <= 9999 ? day.toISOString().slice(0, 10) : null;
  }
  const m =
    /^(\d{4})[-./]\s*(\d{1,2})[-./]\s*(\d{1,2})\.?(?:T00:00:00(?:\.000)?Z?)?$/.exec(
      value,
    );
  if (!m) return null;
  const iso = m[1] + "-" + m[2].padStart(2, "0") + "-" + m[3].padStart(2, "0");
  const time = Date.parse(iso);
  return Number.isFinite(time) &&
    new Date(time).toISOString().slice(0, 10) === iso
    ? iso
    : null;
}
function lookup(
  labels: Record<string, string>,
  value: string,
  fallback: string,
) {
  if (!value) return fallback;
  return (
    Object.keys(labels).find((k) =>
      [k, labels[k]].some((v) => normalize(v) === normalize(value)),
    ) ?? value
  );
}
export function review(
  rows: string[][],
  map: Mapping,
  en: boolean,
  excel = false,
  use1904 = false,
  header = 0,
) {
  const errors: string[] = [];
  const items: { row: number; key: string; parent: string; predecessors: string; task: Task }[] = [];
  const ids = new Map<string, number>();
  const mapped = Object.values(map).filter((i) => i >= 0);
  if (new Set(mapped).size !== mapped.length)
    errors.push(
      en
        ? "Assign each column only once."
        : "같은 열을 두 번 지정할 수 없습니다.",
    );
  if (map.title < 0)
    errors.push(
      en ? "Choose the task name column." : "업무명 열을 선택하세요.",
    );
  if (map.parent >= 0 && map.id < 0)
    errors.push(
      en
        ? "Parent ID requires an ID column."
        : "상위 번호를 연결하려면 번호 열을 지정하세요.",
    );
  if (map.predecessors >= 0 && map.id < 0)
    errors.push(en ? "Predecessor IDs require an ID column." : "선행 업무 번호를 연결하려면 번호 열을 지정하세요.");
  if (errors.length) return { errors, items };
  const issue = (n: number, ko: string, eng: string) =>
    errors.push(en ? "Row " + n + " · " + eng : n + "행 · " + ko);
  for (let i = header + 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r.some((c) => c?.trim())) continue;
    const val = (k: Field) => r[map[k]]?.trim() ?? "";
    const key = val("id").replace(/^#/, "");
    const parent = val("parent").replace(/^#/, "");
    const title = val("title");
    if (!title) issue(i + 1, "업무명이 비어 있습니다.", "Missing task name.");
    if (key && ids.has(key))
      issue(i + 1, "번호 중복 " + key, "Duplicate ID " + key);
    if (key) ids.set(key, items.length);
    const start = dateValue(val("start"), excel, use1904);
    const end = dateValue(val("end"), excel, use1904);
    if (start === null || end === null)
      issue(
        i + 1,
        "날짜를 YYYY-MM-DD로 확인하세요.",
        "Use valid YYYY-MM-DD dates.",
      );
    if (start && end && start > end)
      issue(i + 1, "종료일이 시작일보다 빠릅니다.", "End precedes start.");
    const kind = lookup(kinds, val("kind"), "Task");
    if (!Object.hasOwn(kinds, kind))
      issue(
        i + 1,
        "유형을 단계, 업무, 기능, 마일스톤 중에서 선택하세요.",
        "Use Phase, Task, Feature or Milestone.",
      );
    if (kind === "Milestone" && start && end && start !== end)
      issue(
        i + 1,
        "마일스톤 날짜를 하나로 맞추세요.",
        "A milestone needs a single date.",
      );
    const status = lookup(statuses, val("status"), "Backlog");
    const raw = val("progress");
    let progress = raw
      ? Number(raw.replace(/%$/, ""))
      : status === "Done"
        ? 100
        : 0;
    if (excel && progress > 0 && progress < 1 && !raw.endsWith("%"))
      progress = Math.round(progress * 100);
    if (
      !Number.isInteger(progress) ||
      progress < 0 ||
      progress > 100 ||
      raw === "%"
    )
      issue(
        i + 1,
        "진행률은 0~100 사이 정수입니다.",
        "Progress must be a whole number from 0 to 100.",
      );
    items.push({
      row: i + 1,
      key,
      parent,
      predecessors: val("predecessors"),
      task: {
        // Keep IDs positive even if row 1 is data. Source row numbers
        // remain separate so blanks and extra headings survive validation.
        id: items.length + 1,
        title,
        kind,
        status,
        owner: val("owner"),
        description: val("description"),
        start: start ?? "",
        end: end ?? "",
        progress,
        effort: "",
        parent: null,
        version: 0,
      },
    });
  }
  if (!items.length)
    errors.push(en ? "No tasks found." : "가져올 업무가 없습니다.");
  for (const entry of items) {
    if (entry.predecessors) {
      const links: number[] = [];
      for (const value of entry.predecessors.split(/[,;]/)) {
        const key = value.trim().replace(/^#/, "");
        const index = ids.get(key);
        if (index === undefined) {
          issue(entry.row, "선행 업무를 찾을 수 없습니다. " + key, "Predecessor not found: " + key);
          break;
        }
        links.push(items[index].task.id);
      }
      entry.task.predecessorIds = links;
    }
    const seen = new Set([entry]);
    let current = entry;
    while (current.parent) {
      const index = ids.get(current.parent);
      if (index === undefined) {
        if (current === entry)
          issue(
            entry.row,
            "상위 번호를 찾을 수 없습니다. " + current.parent,
            "Parent not found: " + current.parent,
          );
        break;
      }
      const next = items[index];
      if (seen.has(next)) {
        issue(
          entry.row,
          "상위 업무가 순환합니다.",
          "Circular parent reference.",
        );
        break;
      }
      if (current === entry) entry.task.parent = next.task.id;
      seen.add(next);
      current = next;
    }
  }
  const problem = predecessorIssue(items.map((entry) => entry.task));
  if (problem) {
    const row = items[problem.path.at(-2)! - 1].row;
    issue(row, linkMessage(problem.kind, false), linkMessage(problem.kind, true));
  }
  return { errors, items };
}
export function nextDraftId(existing: Task[], reserved: number[] = []) {
  // A deleted task may still be referenced by the project baseline.
  const floor = reserved.reduce((min, id) => Math.min(min, id), -Date.now());
  return existing.reduce((min, task) => Math.min(min, task.id), floor) - 1;
}
export function asDrafts(tasks: Task[], existing: Task[], reserved?: number[]) {
  const first = nextDraftId(existing, reserved) - tasks.length + 1;
  const ids = new Map(tasks.map((t, i) => [t.id, first + i]));
  return tasks.map((t) => ({
    ...t,
    id: ids.get(t.id)!,
    parent: t.parent === null ? null : ids.get(t.parent) ?? null,
    ...(t.predecessorIds && { predecessorIds: t.predecessorIds.map((id) => ids.get(id)!) }),
  }));
}
