import type { Task } from "./model";

export type Selection = { ids: ReadonlySet<number>; anchor?: number };

export function selectRow(
  selection: Selection, visible: number[], id: number, checked: boolean, shift: boolean,
): Selection {
  const end = visible.indexOf(id);
  if (end < 0) return selection;
  const start = shift && selection.anchor !== undefined ? visible.indexOf(selection.anchor) : -1;
  const ids = new Set(selection.ids);
  const range = start < 0 ? [id] : visible.slice(Math.min(start, end), Math.max(start, end) + 1);
  for (const item of range) {
    if (checked) ids.add(item);
    else ids.delete(item);
  }
  return { ids, anchor: id };
}

// Work on raw tasks so translated sample names never become part of a draft.
// An absent field keeps the current value. An empty owner explicitly unassigns.
export function bulkChanges(
  rows: Task[], selected: ReadonlySet<number>, patch: Partial<Pick<Task, "owner" | "status">>,
) {
  const changed: Task[] = [];
  const parents = new Set(rows.map(t => t.parent));
  for (const task of rows) {
    if (!selected.has(task.id)) continue;
    const owner = patch.owner ?? task.owner;
    const status = parents.has(task.id) ? task.status : patch.status ?? task.status;
    if (owner !== task.owner || status !== task.status) changed.push({ ...task, owner, status });
  }
  return changed;
}
