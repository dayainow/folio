import type { ProjectCopy } from "./project-backup";
import type { Task } from "./model";
import { datesChanged } from "./schedule-baseline";

// A restored project uses new browser-local IDs. Convert all references back
// to their shared IDs before comparing or publishing it.
export function sharedCopy(copy: ProjectCopy, ids?: Record<number, number>): ProjectCopy {
  if (!ids) return copy;
  const id = (value: number) => ids[value] ?? value;
  const tasks = copy.tasks.map(task => ({
    ...task, id: id(task.id), parent: task.parent === null ? null : id(task.parent),
    ...(task.predecessorIds && { predecessorIds: task.predecessorIds.map(id) }),
  }));
  const baseline = copy.baseline && {
    ...copy.baseline,
    dates: Object.fromEntries(Object.entries(copy.baseline.dates).map(([key, dates]) => [id(Number(key)), dates])),
  };
  return { ...copy, tasks, baseline };
}

export type Revision = {
  id: string; version: number; author: string; at: string; backup: string; note?: string;
};

function snapshot(tasks: Task[]) {
  const rows = new Map<number, Task>();
  let end = "";
  for (const task of tasks) {
    rows.set(task.id, task);
    if (task.end > end) end = task.end;
  }
  return { rows, end };
}

export function revisionChanges(before: Task[], after: Task[]) {
  const left = snapshot(before), right = snapshot(after);
  const changed: { before?: Task; after?: Task }[] = [];
  for (const task of after) {
    const old = left.rows.get(task.id);
    if (!old || datesChanged(old, task) || old.title !== task.title || old.owner !== task.owner ||
      old.status !== task.status || old.progress !== task.progress || old.kind !== task.kind ||
      old.outcome !== task.outcome || JSON.stringify(old.actual) !== JSON.stringify(task.actual) ||
      old.description !== task.description || old.effort !== task.effort || old.parent !== task.parent ||
      JSON.stringify(old.predecessorIds ?? []) !== JSON.stringify(task.predecessorIds ?? []) ||
      JSON.stringify(old.decisions) !== JSON.stringify(task.decisions)) {
      changed.push({ before: old, after: task });
    }
  }
  for (const task of before) if (!right.rows.has(task.id)) changed.push({ before: task });
  return { changed, beforeEnd: left.end, afterEnd: right.end };
}
