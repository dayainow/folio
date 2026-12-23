import { statuses, type Task } from "./model";

export function shift(day: string, n: number) {
  return new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
}
export function monday(day: string) {
  return shift(day, -((new Date(day).getUTCDay() + 6) % 7));
}

export const palette: Record<string, string> = {
  Backlog: "#839fc4",
  Blocked: "#ed7966",
  "In Progress": "#38aef1",
  Review: "#9876db",
  Done: "#36b68b",
};
export type Point = {
  key: string;
  status: string;
  title: string;
  owner: string;
  start: string;
  end: string;
  task: Task;
  done: boolean;
  before: string[];
};
export function points(rows: Task[], relation: "hierarchy" | "dependencies" = "hierarchy"): Point[] {
  const ids = new Set(rows.map((t) => t.id));
  return rows.map((t) => ({
    key: "#" + t.id,
    status: t.status,
    title: t.title,
    owner: t.owner,
    start: t.start,
    end: t.end,
    done: t.status === "Done",
    task: t,
    before: relation === "dependencies"
      ? (t.predecessorIds ?? []).filter((id) => ids.has(id)).map((id) => "#" + id)
      : t.parent !== null && ids.has(t.parent) ? ["#" + t.parent] : [],
  }));
}
export function period(items: Point[], first: string, length: number) {
  return Array.from({ length }, (_, i) => {
    const day = shift(first, i);
    const active = items.filter(
      (t) => !!t.start && !!t.end && t.start <= day && t.end >= day,
    );
    const due = items.filter((t) => t.end === day);
    return { day, active, due };
  });
}
export function peers(items: Point[], key: string) {
  const center = items.find((t) => t.key === key);
  return {
    before: items.filter((t) => center?.before.includes(t.key)),
    after: items.filter((t) => t.before.includes(key)),
    center,
  };
}
export function slices(items: Point[]) {
  const keys = Array.from(
    new Set([...Object.keys(statuses), ...items.map((t) => t.status)]),
  );
  return keys.map((key) => ({
    key,
    color: palette[key] || palette.Backlog,
    rows: items.filter((t) => t.status === key),
  }));
}
