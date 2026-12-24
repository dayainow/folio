import type { Memo } from "./change-memos";
import { validMemos } from "./memo-store";
import { asDrafts } from "./import-tasks";
import { record, validBaseline, validHierarchy, validId, validTask } from "./project-integrity";
import type { Drafts, Snapshot, Task } from "./model";
import type { Baseline } from "./schedule-baseline";

export type LocalProject = { memos?: Memo[]; teamView?: import("./team-history").TeamView; teamBase?: string; teamIds?: Record<number, number>; id: number; name: string; drafts: Drafts; baseline?: Baseline | null };
export type Workspace = {
  memos?: Memo[];
  drafts: Drafts;
  baseline?: Baseline | null;
  projects: LocalProject[];
  damagedDrafts?: boolean;
  damagedProjects?: boolean;
  damagedBaselines?: number[];
  activeId: number; // 0 is the original sample or connected workspace.
};
export type Change = {
  before: Workspace;
  after: Workspace;
  bulkCount?: number;
  baselineEdit?: boolean;
  restored?: boolean;
  ganttMonth?: { before: Date; after: Date; id: number };
};

export function activeProject(workspace: Workspace) {
  return workspace.projects.find((p) => p.id === workspace.activeId);
}

function updateActive(workspace: Workspace, fields: Pick<LocalProject, "memos"> | Pick<LocalProject, "drafts"> | Pick<LocalProject, "baseline">): Workspace {
  if (!workspace.activeId) return { ...workspace, ...fields };
  return {
    ...workspace,
    projects: workspace.projects.map((p) =>
      p.id === workspace.activeId ? { ...p, ...fields } : p,
    ),
  };
}

export function withMemos(workspace: Workspace, memos: Memo[]) {
  return updateActive(workspace, { memos });
}

export function withDrafts(workspace: Workspace, drafts: Drafts) {
  return updateActive(workspace, { drafts });
}

export function withBaseline(workspace: Workspace, baseline: Baseline | null) {
  const updated = updateActive(workspace, { baseline });
  if (workspace.damagedBaselines?.includes(workspace.activeId)) {
    updated.damagedBaselines = workspace.damagedBaselines.filter(id => id !== workspace.activeId);
  }
  return updated;
}

export function projectName(base: string, taken: string[]) {
  const names = new Set(taken.map((name) => name.toLowerCase()));
  let name = base;
  for (let i = 2; names.has(name.toLowerCase()); i++) name = `${base} (${i})`;
  return name;
}

export function addProject(workspace: Workspace, name: string, tasks: Task[], baseline?: Baseline | null, teamBase?: string): Workspace {
  const id = workspace.projects.reduce((next, p) => Math.max(next, p.id + 1), Date.now());
  const drafts: Drafts = {};
  const copies = asDrafts(tasks, []);
  for (const task of copies) drafts[task.id] = task;
  const project: LocalProject = { id, name, drafts };
  if (teamBase) {
    project.teamBase = teamBase;
    project.teamIds = Object.fromEntries(copies.map((task, i) => [task.id, tasks[i].id]));
  }
  if (baseline) {
    const ids = new Map(tasks.map((task, i) => [task.id, copies[i].id]));
    const dates: Baseline["dates"] = {};
    // Keep deleted baseline rows distinct from new tasks, even for empty projects.
    let removed = copies[0]?.id ?? -Date.now();
    function remap(key:string){
      const old=Number(key);
      const local=ids.get(old) ?? --removed;
      ids.set(old,local);
      if(project.teamIds)project.teamIds[local]=old;
      return local;
    }
    for(const [key,value] of Object.entries(baseline.dates)) dates[remap(key)]={...value};
    project.baseline = { savedAt: baseline.savedAt, dates };
    if(baseline.origin) project.baseline.origin={at:baseline.origin.at,
      rows:Object.fromEntries(Object.entries(baseline.origin.rows).map(([key,p])=>[remap(key),p]))};
  }
  return { ...workspace, activeId: id, projects: [...workspace.projects, project] };
}

export function firstScheduledDate(tasks: Task[]) {
  const start = tasks.map((t) => t.start || t.end).filter(Boolean).sort()[0];
  return start ? new Date(start + "T12:00") : undefined;
}

// A damaged optional snapshot must not prevent opening unrelated drafts.
function readBaseline(key: string, damaged?: number[]) {
  const raw = localStorage.getItem(key + "baseline");
  try {
    const value = JSON.parse(raw ?? "null");
    if (value === null || validBaseline(value)) return value as Baseline | null;
  } catch {
    // Treat malformed JSON and invalid date maps alike.
  }
  damaged?.push(0);
  return null;
}

function validDrafts(value: unknown, local: boolean): value is Drafts {
  if (!record(value)) return false;
  const rows: Task[] = [];
  for (const [key, task] of Object.entries(value)) {
    if (!validTask(task) || key !== String(task.id) || (local && task.id > 0)) return false;
    rows.push(task);
  }
  return validHierarchy(rows, true);
}

// Keep root drafts and note resolutions in one atomic storage write.
// A workspace without notes continues to use the original task map.
function readDrafts(key: string): Pick<Workspace, "drafts" | "memos"> {
  const drafts = JSON.parse(localStorage.getItem(key + "drafts") ?? "{}");
  if (record(drafts) && drafts.format === "notes-v1" && validMemos(drafts.memos) && validDrafts(drafts.drafts, false)) {
    return {drafts: drafts.drafts, memos: drafts.memos};
  }
  if (!validDrafts(drafts, false)) throw Error("drafts");
  return {drafts};
}

function readProjects(key: string) {
  const stored: unknown = JSON.parse(localStorage.getItem(key + "projects") ?? "[]");
  if (!Array.isArray(stored)) throw Error("projects");
  const ids = new Set<number>();
  const projects: LocalProject[] = [];
  const invalidBaselines = new Map<number, unknown>();
  for (const item of stored) {
    if (!record(item) || !validId(item.id) || item.id < 0 || ids.has(item.id) ||
        typeof item.name !== "string" || !item.name.trim() || !validDrafts(item.drafts, true)) continue;
    if (item.memos !== undefined && !validMemos(item.memos)) continue;
    if (item.teamIds !== undefined && (!record(item.teamIds) ||
      Object.entries(item.teamIds).some(([local, shared]) => !validId(Number(local)) ||
        String(Number(local)) !== local || !validId(shared)) ||
      new Set(Object.values(item.teamIds)).size !== Object.keys(item.teamIds).length)) continue;
    ids.add(item.id);
    if (item.baseline != null && !validBaseline(item.baseline)) {
      invalidBaselines.set(item.id, item.baseline);
      item.baseline = null;
    }
    projects.push(item as LocalProject);
  }
  return { projects, invalidBaselines, damaged: projects.length !== stored.length };
}

export function cachedSource(key: string): Snapshot | undefined {
  try {
    const value = JSON.parse(sessionStorage.getItem(key + "data") ?? "null");
    if (!record(value) || typeof value.at !== "string" || !Number.isFinite(Date.parse(value.at)) ||
        (value.name !== undefined && typeof value.name !== "string") ||
        (value.source !== undefined && (typeof value.source !== "string" || !/^https?:\/\//.test(value.source) || !URL.canParse(value.source))) ||
        !Array.isArray(value.rows) || !value.rows.every(validTask) || !validHierarchy(value.rows, true) ||
        !Array.isArray(value.scopes) || !value.scopes.every(s => record(s) && typeof s.name === "string" &&
          Array.isArray(s.ids) && s.ids.every(validId))) return;
    return value as Snapshot;
  } catch {
    // Only the disposable source cache can be reloaded automatically.
    return;
  }
}

// Read stores independently. A partially readable project list may be
// inspected and exported, but must never replace the original list.
export function readWorkspace(key: string): Workspace {
  const workspace: Workspace = { drafts: {}, projects: [], baseline: null, activeId: 0 };
  const damagedBaselines: number[] = [];
  try {
    Object.assign(workspace, readDrafts(key));
    workspace.baseline = readBaseline(key, damagedBaselines);
  } catch {
    workspace.damagedDrafts = true;
  }
  try {
    const { projects, damaged, invalidBaselines } = readProjects(key);
    for (const id of invalidBaselines.keys()) damagedBaselines.push(id);
    workspace.projects = projects;
    if (damaged) workspace.damagedProjects = true;
  } catch {
    workspace.damagedProjects = true;
  }
  try {
    const selected = Number(sessionStorage.getItem(key + "activeProject") ?? localStorage.getItem(key + "lastProject"));
    if (workspace.projects.some(p => p.id === selected)) workspace.activeId = selected;
  } catch {
    // A denied tab store only affects the current selection.
  }
  if (damagedBaselines.length) workspace.damagedBaselines = damagedBaselines;
  return workspace;
}

// Pin the initial choice so another tab cannot redirect this one on reload.
export function rememberProject(key: string, id: number, initial = false) {
  try {
    sessionStorage.setItem(key + "activeProject", String(id));
  } catch {
    // Storage may be denied. The open project is still usable.
  }
  if (initial) return;
  try {
    if (id === 0) localStorage.removeItem(key + "lastProject");
    else localStorage.setItem(key + "lastProject", String(id));
  } catch {
    // The project was already saved. Remembering a preference is optional.
  }
}

export function writeChange(key: string, current: Workspace, next: Workspace) {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  if (current.projects !== next.projects) {
    if (current.damagedProjects) throw Error("projects");
    const stored = readProjects(key);
    if (stored.damaged || !same(stored.projects, current.projects)) return false;
    // Preserve damaged optional snapshots on unrelated edits and restores.
    const projects = next.projects.map(p => {
      if (!Number.isSafeInteger(p.id) || !validDrafts(p.drafts, true) || (p.memos && !validMemos(p.memos))) throw Error("projects");
      return p.baseline == null && stored.invalidBaselines.has(p.id)
        ? { ...p, baseline: stored.invalidBaselines.get(p.id) } : p;
    });
    localStorage.setItem(key + "projects", JSON.stringify(projects));
  } else {
    if (current.damagedDrafts) throw Error("drafts");
    if (!same(readDrafts(key), {drafts:current.drafts, memos:current.memos}) || !same(readBaseline(key), current.baseline ?? null)) return false;
    const field = current.baseline !== next.baseline ? "baseline" : "drafts";
    if (field === "drafts" && !validDrafts(next.drafts, false)) throw Error("drafts");
    if (field === "drafts" && next.memos?.length) {
      if (!validMemos(next.memos)) throw Error("memos");
      localStorage.setItem(key + field, JSON.stringify({format:"notes-v1", drafts:next.drafts, memos:next.memos}));
    } else localStorage.setItem(key + field, JSON.stringify(next[field] ?? null));
  }
  return true;
}
