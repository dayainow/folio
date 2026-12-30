import { hours, type Task } from "./model";
import type { Change, Link } from "./replan";

const day = (date: string) => Date.parse(date) / 86400000;
const iso = (date: number) => new Date(date * 86400000).toISOString().slice(0, 10);
const active = (task: Task) => task.status !== "Done" && task.status !== "Blocked";

// Compare projected dates on both sides of the edit. Track the binding
// predecessors, not every task reachable from a changed row.
function project(rows: Task[], links: Link[]) {
  const tasks = new Map(rows.map(t => [t.id, t]));
  const incoming = new Map<number, number>();
  const children = new Map<number, Link[]>();
  const finish = new Map<number, number>();
  const drivers = new Map<number, number[]>();
  const uncertain = new Set<number>();
  for (const link of links) {
    const { from, to } = link;
    const source = tasks.get(from), target = tasks.get(to);
    if (!target || !active(target) || source?.status === "Done") continue;
    if (!source || !active(source)) {
      uncertain.add(to);
      continue;
    }
    const list = children.get(from) ?? [];
    list.push(link);
    children.set(from, list);
    incoming.set(to, (incoming.get(to) ?? 0) + 1);
  }
  const queue = rows.filter(t => active(t) && !incoming.has(t.id)).map(t => t.id);
  for (const id of queue) {
    const end = finish.get(id) ?? day(tasks.get(id)!.end);
    if (Number.isFinite(end) && !uncertain.has(id)) finish.set(id, end);
    else finish.delete(id);
    for (const link of children.get(id) ?? []) {
      const next = link.to;
      const child = tasks.get(next)!;
      const start = finish.has(id) ? end + 1 : NaN;
      const shift = Math.max(0, start - day(child.start));
      const proposed = day(child.end) + shift;
      const previous = finish.get(next) ?? day(child.end);
      if (!Number.isFinite(proposed)) uncertain.add(next);
      else if (proposed > previous) {
        finish.set(next, proposed);
        drivers.set(next, [id]);
      } else if (shift > 0 && proposed === previous) {
        drivers.get(next)?.push(id);
      }
      const left = incoming.get(next)! - 1;
      incoming.set(next, left);
      if (!left) queue.push(next);
    }
  }
  // A cycle or a dependency on one has no reliable projected date.
  for (const [id, count] of incoming) if (count) finish.delete(id);
  return { finish, drivers };
}

export function projectedEnds(rows: Task[], links: Link[]) {
  const {finish} = project(rows, links);
  return new Map(Array.from(finish, ([id,end])=>[id,iso(end)]));
}

type Delay = {
  task: Task; from: string; to: string; days: number; forecast: boolean;
  sources: Task[]; start?: string; crossesTarget: boolean;
};

export function planEffects(rows: Task[], changes: Change[], links: Link[], downstream: number[], deadline = "") {
  const edits = new Map(changes.map(c => [c.next.id, c.next]));
  const after = rows.map(t => edits.get(t.id) ?? t);
  const byId = new Map(after.map(t => [t.id, t]));
  const old = project(rows, links), current = project(after, links);
  const affected = new Set([...edits.keys(), ...downstream]);
  const delays: Delay[] = [];
  const unknown = changes.filter(c => !c.prior && !c.next.end).map(c => c.next);
  for (const prior of rows) {
    if (!affected.has(prior.id)) continue;
    const task = byId.get(prior.id)!;
    if (!active(task)) continue;
    const from = old.finish.get(task.id), to = current.finish.get(task.id);
    const direct = day(task.end) - day(prior.end);
    if (from === undefined || to === undefined) unknown.push(task);
    if (from !== undefined && to !== undefined && to > from && to > day(task.end)) {
      const sources = [...new Set(current.drivers.get(task.id))].map(id => byId.get(id)!);
      delays.push({ task, from: iso(from), to: iso(to), days: to - from, forecast: true, sources,
        start: iso(day(task.start) + to - day(task.end)),
        crossesTarget: from <= day(deadline) && to > day(deadline) });
    } else if (direct > 0) {
      delays.push({ task, from: prior.end, to: task.end, days: direct, forecast: false, sources: [],
        crossesTarget: prior.end <= deadline && task.end > deadline });
    }
  }
  const missingHours = changes.filter(({next}) => active(next) && !hours(next.effort)).length;
  return { delays: delays.sort((a,b) => b.days - a.days), unknown, missingDates: unknown.length, missingHours };
}
