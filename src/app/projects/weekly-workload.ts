import { monday, shift } from "./insights";
import { interval, type Task } from "./model";

export type WorkloadFilter = "week" | "overlaps" | "unscheduled" | { owner: string; day?: string };
export type WorkloadState = { date: string; includeDone: boolean; filter: WorkloadFilter };

type Assignment = {
  owner: string;
  tasks: Task[];
  daily: Task[][];
  overlapDays: string[];
};

export function weekOf(date: string) {
  // Keep navigation inside the four-digit ISO range, including the last partial week.
  const first = monday(date);
  return Array.from({ length: 7 }, (_, i) => shift(first, i)).filter(day => !day.startsWith("+"));
}

// Use stored owners as keys. A translated sample name may also be a literal user name.
export function weeklyWorkload(rows: Task[], { date, includeDone, filter }: WorkloadState) {
  const days = weekOf(date);
  const groups = new Map<string, Assignment>();
  const tasks: Task[] = [];
  const unscheduled: Task[] = [];
  const overlaps = new Map<number, string[]>();
  const eligible = rows.filter(t => t.kind !== "Phase" && (includeDone || t.status !== "Done"));
  eligible.sort((a, b) => (a.start || a.end).localeCompare(b.start || b.end) || a.id - b.id);

  // In start order, an earlier interval reaching this start proves an overlap.
  // This also locates the first conflict outside the displayed week without
  // expanding long tasks into a list of every day in the project.
  const latestEnd = new Map<string, string>();
  let firstOverlap = "";
  let firstDate = "";
  for (const task of eligible) {
    const [start, end] = interval(task);
    if (!start || start > end) {
      unscheduled.push(task);
      continue;
    }
    if (!firstDate) firstDate = start;
    const owner = task.owner;
    if (owner && !firstOverlap) {
      const previous = latestEnd.get(owner) ?? "";
      if (previous >= start) firstOverlap = start;
      if (end > previous) latestEnd.set(owner, end);
    }
    if (end < days[0] || start > days.at(-1)!) continue;
    let group = groups.get(owner);
    if (!group) {
      group = { owner, tasks: [], daily: days.map(() => []), overlapDays: [] };
      groups.set(owner, group);
    }
    tasks.push(task);
    group.tasks.push(task);
    for (const [index, day] of days.entries()) {
      if (start <= day && day <= end) group.daily[index].push(task);
    }
  }
  for (const group of groups.values()) {
    if (!group.owner) continue;
    group.daily.forEach((active, i) => {
      if (active.length < 2) return;
      group.overlapDays.push(days[i]);
      for (const task of active) {
        const dates = overlaps.get(task.id) ?? [];
        dates.push(days[i]);
        overlaps.set(task.id, dates);
      }
    });
  }
  const assignments = Array.from(groups.values()).sort((a, b) =>
    Number(!a.owner) - Number(!b.owner) ||
    b.overlapDays.length - a.overlapDays.length || b.tasks.length - a.tasks.length ||
    a.owner.localeCompare(b.owner));
  const group = typeof filter === "object" ? groups.get(filter.owner) : undefined;
  const results = filter === "week" ? tasks :
    filter === "unscheduled" ? unscheduled :
    filter === "overlaps" ? tasks.filter(task => overlaps.has(task.id)) :
    (filter.day ? group?.daily[days.indexOf(filter.day)] : group?.tasks) ?? [];
  return { days, tasks, assignments, overlaps, unscheduled, firstDate, firstOverlap, results };
}

export type Workload = ReturnType<typeof weeklyWorkload>;
