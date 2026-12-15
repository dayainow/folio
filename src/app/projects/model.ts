export type Task = {
  id: number;
  title: string;
  parent: number | null;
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
export function tree(rows: Task[], collapsed: number[] = []) {
  const ids = new Set(rows.map((r) => r.id));
  const result: { task: Task; depth: number; expandable: boolean }[] = [];
  function visit(task: Task, depth: number) {
    const children = rows.filter((r) => r.parent === task.id);
    result.push({ task, depth, expandable: !!children.length });
    if (!collapsed.includes(task.id))
      children.forEach((c) => visit(c, depth + 1));
  }
  rows
    .filter((r) => !r.parent || !ids.has(r.parent))
    .forEach((r) => visit(r, 0));
  return result;
}
export function interval(t: Task) {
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

export function scheduleText(t: Task) {
  if (!t.start && !t.end) return "일정 미정";
  if (t.start === t.end || t.kind === "Milestone") return t.end || t.start;
  if (!t.start) return "종료 " + t.end;
  if (!t.end) return "시작 " + t.start;
  return t.start + " ~ " + t.end;
}
