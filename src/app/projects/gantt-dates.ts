import { interval, type Task } from "./model";

export type Adjustment = "move" | "start" | "end";

// ISO calendar dates have no time zone. Count whole days even across DST.
function shift(day: string, offset: number) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + offset);
  if (!(date.getUTCFullYear() >= 100 && date.getUTCFullYear() <= 9999)) return null;
  return date.toISOString().slice(0, 10);
}

export function adjustDates(task: Task, action: Adjustment, offset: number): Task {
  const [first, last] = interval(task);
  if (!first || !offset || !Number.isInteger(offset)) return task;

  if (action === "move") {
    const start = task.start && shift(task.start, offset);
    const end = task.end && shift(task.end, offset);
    return start === null || end === null ? task : { ...task, start, end };
  }

  if (task.kind === "Milestone") return task;
  // A task with one known date can be extended from that day. Merely
  // pressing against the one-day limit must not fill the missing field.
  const edge = shift(action === "start" ? first : last, offset);
  if (!edge) return task;
  const start = action === "start" ? (edge > last ? last : edge) : first;
  const end = action === "end" ? (edge < first ? first : edge) : last;
  return start === first && end === last ? task : { ...task, start, end };
}

// Draw only the visible part. Never use clipped endpoints for an edit.
export function visibleSpan(task: Pick<Task, "start" | "end">, days: string[]) {
  const [start, end] = interval(task);
  const last = days.at(-1)!;
  const left = start < days[0] ? 0 : start > last ? days.length - 1 : days.indexOf(start);
  const right = end > last ? days.length - 1 : end < days[0] ? 0 : days.indexOf(end);
  return {
    left, width: right - left + 1,
    showStart: start >= days[0] && start <= last,
    showEnd: end >= days[0] && end <= last,
    outside: end < days[0] || start > last,
  };
}
