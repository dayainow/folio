import { interval, type Task } from "./model";
import type { ScheduleMove } from "./schedule-impact";

const dayMs = 86400000;
type Segment = { start: number; end: number; count: number };
type Profile = { days: number; segments: Segment[] };

// Use half-open ranges in UTC. Even a multi-year task only adds two events.
function workload(tasks: Task[]): Profile {
  const events = new Map<number, number>();
  for (const task of tasks) {
    const [start, end] = interval(task);
    if (!start || start > end || task.status === "Done" || task.kind === "Phase") continue;
    const first = Date.parse(start) / dayMs;
    const limit = Date.parse(end) / dayMs + 1;
    events.set(first, (events.get(first) ?? 0) + 1);
    events.set(limit, (events.get(limit) ?? 0) - 1);
  }
  const segments: Segment[] = [];
  let active = 0, days = 0, previous = 0;
  for (const [day, delta] of [...events].sort(([a], [b]) => a - b)) {
    if (active >= 2) {
      days += day - previous;
      segments.push({ start: previous, end: day, count: active });
    }
    active += delta;
    previous = day;
  }
  return { days, segments };
}

// Prefer a new or worsened overlap, even if the total number of days is flat.
function exampleOverlap(before: Profile, after: Profile, tasks: Task[]) {
  let i = 0;
  let fallback: number | undefined;
  for (const segment of after.segments) {
    fallback ??= segment.start;
    let at = segment.start;
    while (at < segment.end) {
      while (i < before.segments.length && before.segments[i].end <= at) i++;
      const prev = before.segments[i];
      if (!prev || prev.start > at || prev.count < segment.count) return detail(at, true);
      at = prev.end;
    }
  }
  if (fallback !== undefined) return detail(fallback, false);

  function detail(at: number, increased: boolean) {
    const day = new Date(at * dayMs).toISOString().slice(0, 10);
    return { day, increased, tasks: tasks.filter(t => {
      const [start, end] = interval(t);
      return t.kind !== "Phase" && t.status !== "Done" && start <= day && day <= end;
    }) };
  }
}

function snapshot(rows: Task[], owners: Set<string>) {
  const groups = new Map<string, Task[]>();
  for (const owner of owners) groups.set(owner, []);
  let finish = "", missing = 0;
  for (const task of rows) {
    if (!task.end) missing++;
    if (task.end > finish) finish = task.end;
    groups.get(task.owner)?.push(task);
  }
  return { finish, missing, groups, last: finish ? rows.filter(t => t.end === finish) : [] };
}

export function compareSchedule(rows: Task[], edit: Task, moves: ScheduleMove[]) {
  const replacements = new Map(moves.map(move => [move.after.id, move.after]));
  const owners = new Set([edit.owner, ...moves.map(move => move.after.owner)]);
  const previous = rows.find(t => t.id === edit.id);
  if (previous) owners.add(previous.owner);
  owners.delete("");
  const only = rows.map(t => t.id === edit.id ? edit : t);
  if (!previous) only.push(edit);
  const current = snapshot(rows, owners);
  const single = snapshot(only, owners);
  const full = moves.length ? snapshot(only.map(t => replacements.get(t.id) ?? t), owners) : single;
  const people = [...owners].map(owner => {
    const before = workload(current.groups.get(owner)!);
    const one = workload(single.groups.get(owner)!);
    const all = full === single ? one : workload(full.groups.get(owner)!);
    return {
      owner, days: [before.days, one.days, all.days],
      single: exampleOverlap(before, one, single.groups.get(owner)!),
      full: exampleOverlap(before, all, full.groups.get(owner)!),
    };
  }).sort((a, b) => Number(!!b.full?.increased) - Number(!!a.full?.increased)
    || b.days[2] - a.days[2] || a.owner.localeCompare(b.owner));
  return { current, single, full, people };
}
