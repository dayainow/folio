import { adjustDates } from "./gantt-dates";
import { interval, type Task } from "./model";

export type ScheduleMove = {
  before: Task;
  after: Task;
  days: number;
  predecessor: Task;
};
type Skipped = { task: Task; reason: "done" | "unscheduled" | "range" | "links" };
export type ScheduleImpact = {
  before: Task;
  after: Task;
  moves: ScheduleMove[];
  skipped: Skipped[];
};

// The Gantt chart treats a single known endpoint as a one-day interval.
export function conflict(task: Task, tasks: ReadonlyMap<number, Task>) {
  const [start] = interval(task);
  if (!start) return;
  let latest: Task | undefined;
  for (const id of task.predecessorIds ?? []) {
    const prior = tasks.get(id);
    if (!prior) continue;
    const finish = interval(prior)[1];
    if (finish >= start && (!latest || finish > interval(latest)[1])) latest = prior;
  }
  return latest;
}

// Visit each successor once, after all its predecessors. A join can depend
// on a longer path or on a task outside the edited branch and current filter.
export function scheduleImpact(rows: Task[], after: Task): ScheduleImpact | undefined {
  const before = rows.find(t => t.id === after.id);
  if (!before || interval(after)[1] <= interval(before)[1]) return;
  const projected = new Map(rows.map(t => [t.id, t]));
  projected.set(after.id, after);
  const following = new Map<number, Task[]>();
  const remaining = new Map<number, number>();
  const queue: Task[] = [];
  for (const task of projected.values()) {
    const ids = task.predecessorIds ?? [];
    if (!ids.length) queue.push(task);
    else remaining.set(task.id, ids.length);
    for (const id of ids) {
      const list = following.get(id) ?? [];
      list.push(task);
      following.set(id, list);
    }
  }
  if (!following.has(after.id)) return;

  const moves: ScheduleMove[] = [];
  const skipped: Skipped[] = [];
  const changed = new Set([after.id]);
  function affected(task: Task) {
    const [start] = interval(task);
    return task.predecessorIds?.some(id =>
      changed.has(id) && interval(projected.get(id)!)[1] >= start,
    );
  }
  for (const task of queue) {
    for (const child of following.get(task.id) ?? []) {
      const count = remaining.get(child.id)! - 1;
      if (count === 0) {
        remaining.delete(child.id);
        queue.push(child);
      } else remaining.set(child.id, count);
    }
    if (task.id === after.id || !affected(task)) continue;
    const [start] = interval(task);
    if (!start || task.status === "Done") {
      skipped.push({ task, reason: start ? "done" : "unscheduled" });
      continue;
    }
    const predecessor = conflict(task, projected)!;
    const finish = interval(predecessor)[1];
    // Both dates are inclusive. Date-only ISO strings parse at midnight UTC.
    const days = (Date.parse(finish) - Date.parse(start)) / 86400000 + 1;
    const shifted = adjustDates(task, "move", days);
    if (shifted === task) {
      skipped.push({ task, reason: "range" });
      continue;
    }
    moves.push({ before: task, after: shifted, days, predecessor });
    changed.add(task.id);
    projected.set(task.id, shifted);
  }
  // An older draft may reference a missing source task or contain a cycle.
  for (const id of remaining.keys()) {
    const task = projected.get(id)!;
    if (id !== after.id && affected(task)) skipped.push({ task, reason: "links" });
  }
  if (moves.length || skipped.length) return { before, after, moves, skipped };
}
