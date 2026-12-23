import type { Task } from "./model";
import type { Baseline } from "./schedule-baseline";

export function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function validId(value: unknown): value is number {
  return Number.isSafeInteger(value) && value !== 0;
}

export function timestamp(value: unknown): value is string {
  return typeof value === "string" && value.length === 24 &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
}

function day(value: unknown): value is string {
  if (value === "") return true;
  return typeof value === "string" && /^\d{4}-\d\d-\d\d$/.test(value) && value >= "0100-01-01" &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

function dates(row: Record<string, unknown>) {
  return day(row.start) && day(row.end) && (!row.start || !row.end || row.start <= row.end);
}

export function validBaseline(value: unknown): value is Baseline {
  return record(value) && timestamp(value.savedAt) && record(value.dates) &&
    Object.keys(value).length === 2 && Object.entries(value.dates).every(([key, range]) =>
      validId(Number(key)) && String(Number(key)) === key && record(range) &&
      Object.keys(range).length === 2 && dates(range));
}

// Connected projects and imported sheets may have custom workflow labels.
// Never let inherited property names resolve to values in the UI dictionaries.
function label(value: unknown) {
  return typeof value === "string" && !!value.trim() && !(value in Object.prototype);
}

function validActual(value: unknown) {
  if (!record(value) || Object.keys(value).some(k => !["started", "finished", "previous", "by", "reopened"].includes(k))) return false;
  const prev = value.previous;
  if (value.by !== undefined && (typeof value.by !== "string" || value.by.length > 80)) return false;
  if (value.reopened !== undefined && !(Array.isArray(value.reopened) && value.reopened.every(item =>
    record(item) && Object.keys(item).length === 3 && timestamp(item.at) && timestamp(item.finished) &&
    typeof item.by === "string" && item.by.length <= 80))) return false;
  return (value.started === undefined || timestamp(value.started)) &&
    (value.finished === undefined || timestamp(value.finished)) &&
    (prev === undefined || (record(prev) && Object.keys(prev).length === 2 && label(prev.status) &&
      prev.status !== "Done" && Number.isInteger(prev.progress) && typeof prev.progress === "number" &&
      prev.progress >= 0 && prev.progress < 100));
}

export function validTask(value: unknown): value is Task {
  return record(value) && (value.actual === undefined || validActual(value.actual)) &&
    (value.outcome === undefined || (typeof value.outcome === "string" && value.outcome.length <= 1000)) &&
    (value.decisions === undefined ||
    (Array.isArray(value.decisions) && value.decisions.every(item =>
      record(item) && Object.keys(item).length === 4 && timestamp(item.at) &&
      typeof item.note === "string" && item.note.trim() && item.note.length <= 300 &&
      record(item.before) && Object.keys(item.before).length === 2 && dates(item.before) &&
      record(item.after) && Object.keys(item.after).length === 2 && dates(item.after)))) &&
    validId(value.id) && (value.parent === null || validId(value.parent)) &&
    (value.predecessorIds === undefined ||
      (Array.isArray(value.predecessorIds) && value.predecessorIds.every(validId))) &&
    typeof value.title === "string" && !!value.title.trim() && typeof value.owner === "string" &&
    typeof value.description === "string" && typeof value.effort === "string" &&
    label(value.kind) && label(value.status) && value.status !== "*" &&
    typeof value.progress === "number" && Number.isInteger(value.progress) && value.progress >= 0 && value.progress <= 100 &&
    typeof value.version === "number" && Number.isSafeInteger(value.version) && value.version >= 0 &&
    dates(value);
}

// The WBS renderer walks the hierarchy recursively. Check depth and cycles
// iteratively before rendering. Drafts may reference parents in the source.
export function validHierarchy(tasks: Task[], allowExternal = false) {
  const parents = new Map(tasks.map(task => [task.id, task.parent]));
  if (parents.size !== tasks.length) return false;
  const depths = new Map<number, number>();
  for (const task of tasks) {
    const path: number[] = [];
    let id: number | null = task.id;
    while (id !== null && !depths.has(id)) {
      if (!parents.has(id)) {
        if (!allowExternal) return false;
        break;
      }
      path.push(id);
      if (path.length > 256) return false;
      id = parents.get(id)!;
    }
    let depth = id === null ? 0 : depths.get(id) ?? 0;
    if (depth + path.length > 256) return false;
    while (path.length) depths.set(path.pop()!, ++depth);
  }
  return true;
}
