import { childIndex, hours, tree, type Task } from "./model";

export function setStatus(task: Task, status: string): Task {
  const progress = status === "Done" ? 100 : status === "Backlog" ? 0 :
    task.status === "Done" ? task.actual?.previous?.progress ?? 0 : task.progress;
  return { ...task, status, progress };
}

export function setPercent(task: Task, progress: number): Task {
  const status = progress === 100 ? "Done" :
    task.status === "Done" || (task.status === "Backlog" && progress > 0) ? "In Progress" : task.status;
  return { ...task, status, progress };
}

// Record transitions only when committed, never while typing or during a render.
export function recordProgress(task: Task, before?: Task, at = new Date().toISOString()): Task {
  if (task.status === before?.status && task.progress === before.progress &&
    (task.status === "Done" || !task.actual?.by)) return task;
  const actual = { ...task.actual };
  if (task.status === "Done") {
    if (before?.status !== "Done") {
      actual.finished = at;
      actual.previous = before && before.progress < 100 ?
        { status: before.status, progress: before.progress } : { status: "Backlog", progress: 0 };
    }
    return { ...task, progress: 100, actual };
  }
  if (before?.status === "Done" && before.actual?.finished) {
    actual.reopened = [...(actual.reopened ?? []), {
      finished: before.actual.finished, by: before.actual.by ?? "", at,
    }];
  }
  delete actual.by;
  delete actual.finished;
  delete actual.previous;
  if (!actual.started && before?.status !== "Done" && (task.status === "In Progress" || task.status === "Review" || task.progress > 0))
    actual.started = at;
  if (!task.actual && !actual.started) return task;
  return { ...task, actual };
}

function empty() {
  return { count: 0, done: 0, started: 0, total: 0, weight: 0, weighted: 0, missing: false };
}
type Totals = ReturnType<typeof empty>;
function add(sum: Totals, value: Totals) {
  sum.count += value.count;
  sum.done += value.done;
  sum.started += value.started;
  sum.total += value.total;
  sum.weight += value.weight;
  sum.weighted += value.weighted;
  sum.missing ||= value.missing;
}
export function percent(sum: Totals) {
  if (!sum.count) return 0;
  if (sum.done === sum.count) return 100;
  return Math.min(99, Math.round(sum.missing ? sum.total / sum.count : sum.weighted / sum.weight));
}

// Fold the entire hierarchy before filtering. Each leaf contributes exactly once.
export function summarize(rows: Task[]) {
  const children = childIndex(rows);
  const totals = new Map<number, Totals>();
  const project = empty();
  const parents = new Map<number, Totals>();
  for (const {task} of tree(rows).reverse()) {
    const sum = empty();
    const branch = children.get(task.id);
    if (branch) {
      for (const child of branch) add(sum, totals.get(child.id)!);
      parents.set(task.id, sum);
    } else {
      const weight = hours(task.effort);
      sum.count = 1;
      sum.done = Number(task.status === "Done");
      sum.started = Number(task.status !== "Backlog" || task.progress > 0);
      sum.total = sum.done ? 100 : Math.min(99, task.progress);
      sum.missing = !weight || !Number.isFinite(weight);
      sum.weight = weight;
      sum.weighted = weight * sum.total;
      add(project, sum);
    }
    totals.set(task.id, sum);
  }
  const tasks = rows.map(task => {
    const sum = parents.get(task.id);
    if (!sum) return task;
    const status = sum.done === sum.count ? "Done" : sum.started ? "In Progress" : "Backlog";
    return { ...task, status, progress: percent(sum) };
  });
  return { tasks, parents, project };
}
