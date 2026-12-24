import type { Task } from "./model";

export type Dates = Pick<Task, "start" | "end">;
export type Baseline = {
  origin?: import("./plan-history").Origin;
  savedAt: string;
  dates: Record<number, Dates>;
};

// IDs survive renames, translations, filtering and WBS renumbering. Keep
// unscheduled tasks too, so scheduling one isn't mistaken for adding a task.
export function captureBaseline(rows: Task[]): Baseline {
  const dates: Baseline["dates"] = {};
  for (const { id, start, end } of rows) dates[id] = { start, end };
  return { savedAt: new Date().toISOString(), dates };
}

export function datesChanged(before: Dates, after: Dates) {
  return before.start !== after.start || before.end !== after.end;
}

// Date-only ISO values parse at midnight UTC. Never infer a missing endpoint.
export function dateOffset(before: string, after: string) {
  if (!before || !after) return null;
  const days = (Date.parse(after) - Date.parse(before)) / 86400000;
  return Number.isInteger(days) ? days : null;
}

function bounds(rows: Dates[]): Dates {
  let start = "", end = "";
  for (const row of rows) {
    if (row.start && (!start || row.start < start)) start = row.start;
    if (row.end > end) end = row.end;
  }
  return { start, end };
}

export function compareBaseline(baseline: Baseline, rows: Task[]) {
  const saved = Object.values(baseline.dates);
  const changed = new Set<number>();
  let added = 0, later = 0, earlier = 0;
  for (const row of rows) {
    const before = baseline.dates[row.id];
    if (!before) {
      added++;
      continue;
    }
    if (!datesChanged(before, row)) continue;
    changed.add(row.id);
    const shift = dateOffset(before.end, row.end);
    if (shift && shift > 0) later++;
    if (shift && shift < 0) earlier++;
  }
  return {
    before: bounds(saved), current: bounds(rows), changed, later, earlier,
    added, removed: saved.length - (rows.length - added),
  };
}
