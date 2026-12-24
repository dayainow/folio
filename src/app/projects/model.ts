export type Decision = {
  revision?: import("./plan-history").Delta & {expected?:number; source:string; reason:string};
  at: string; note: string;
  before: { start: string; end: string };
  after: { start: string; end: string };
};
export type Task = {
  actual?: {
    started?: string;
    finished?: string;
    by?: string;
    reopened?: { finished: string; by: string; at: string }[];
    previous?: { status: string; progress: number };
  };
  outcome?: string;
  decisions?: Decision[];
  id: number;
  title: string;
  parent: number | null;
  // Explicit task order within this project. Older drafts have no links.
  predecessorIds?: number[];
  kind: string;
  description: string;
  owner: string;
  status: string;
  start: string;
  end: string;
  progress: number;
  effort: string;
  version: number;
};
export type Snapshot = {
  example?: boolean;
  name?: string;
  source?: string;
  rows: Task[];
  scopes: { name: string; ids: number[] }[];
  at: string;
};
export type Drafts = Record<number, Task>;
export const statuses: Record<string, string> = {
  Backlog: "대기",
  "In Progress": "진행 중",
  Review: "검토",
  Done: "완료",
};
export const kinds: Record<string, string> = {
  Phase: "단계",
  Feature: "기능",
  Task: "업무",
  Milestone: "마일스톤",
};
export function childIndex(rows: Task[]) {
  const children = new Map<number, Task[]>();
  for (const row of rows) {
    if (row.parent === null) continue;
    const siblings = children.get(row.parent);
    if (siblings) siblings.push(row);
    else children.set(row.parent, [row]);
  }
  return children;
}

export function tree(rows: Task[], collapsed: number[] = []) {
  const ids = new Set(rows.map((r) => r.id));
  const children = childIndex(rows);
  const hidden = new Set(collapsed);
  const result: { task: Task; depth: number; expandable: boolean }[] = [];
  function visit(task: Task, depth: number) {
    const branch = children.get(task.id);
    result.push({ task, depth, expandable: !!branch });
    if (!hidden.has(task.id)) branch?.forEach((child) => visit(child, depth + 1));
  }
  for (const row of rows) {
    if (row.parent === null || !ids.has(row.parent)) visit(row, 0);
  }
  return result;
}
export function interval(t: Pick<Task, "start" | "end">) {
  return [t.start || t.end, t.end || t.start];
}
export function iso(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
export function monthDays(month: Date) {
  const y = month.getFullYear(),
    m = month.getMonth();
  return Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) =>
    iso(new Date(y, m, i + 1)),
  );
}
export function hours(time: string) {
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(time);
  return match
    ? Number(match[1] || 0) * 24 +
        Number(match[2] || 0) +
        Number(match[3] || 0) / 60
    : 0;
}

export function withAncestors(matches: Task[], all: Task[]) {
  const byId = new Map(all.map((t) => [t.id, t]));
  const ids = new Set<number>();
  for (const match of matches) {
    let current: Task | undefined = match;
    while (current && !ids.has(current.id)) {
      ids.add(current.id);
      current = current.parent ? byId.get(current.parent) : undefined;
    }
  }
  return all.filter((t) => ids.has(t.id));
}

// 전체 계층에서 번호를 계산해 검색과 접기 중에도 같은 번호를 유지한다.
export function wbsNumbers(tasks: Task[]) {
  const counters: number[] = [];
  const numbers = new Map<number, string>();
  for (const { task, depth } of tree(tasks)) {
    counters.length = depth + 1;
    counters[depth] = (counters[depth] || 0) + 1;
    numbers.set(task.id, counters.join("."));
  }
  return numbers;
}

export function scheduleText(t: Pick<Task, "start" | "end"> & { kind?: string }, en = false) {
  if (!t.start && !t.end) return en ? "Unscheduled" : "일정 미정";
  if (t.start === t.end || t.kind === "Milestone") return t.end || t.start;
  if (!t.start) return (en ? "Ends " : "종료 ") + t.end;
  if (!t.end) return (en ? "Starts " : "시작 ") + t.start;
  return t.start + " ~ " + t.end;
}
