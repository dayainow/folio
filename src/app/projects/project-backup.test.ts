import { revisionChanges, sharedCopy } from "./team-history";
import { afterEach, expect, it, vi } from "vitest";
import { example } from "../api/openproject/example";
import { checksumString } from "../../lib/checksum-string";
import { decodeBackup, encodeBackup, maxBackupBytes, readBackup, type ProjectCopy } from "./project-backup";
import { activeProject, addProject, cachedSource, readWorkspace, withDrafts, writeChange } from "./project-workspace";
import { captureBaseline, compareBaseline } from "./schedule-baseline";
import { nextDraftId } from "./import-tasks";
import { wbsNumbers } from "./model";

const key = "folio:backup-test:";
const rows = example().rows;
function sample(): ProjectCopy {
  const tasks = [...rows.slice(0, 2).map(row => ({ ...row })), {
    ...rows[6], id: -7, parent: 1, predecessorIds: [1, 2], status: "Blocked",
    title: "QA 🚀", description: "검토\nLine 2", owner: "J. Park", end: "2028-02-29",
  }];
  const baseline = captureBaseline([tasks[0], { ...tasks[2], end: "" }, { ...rows[1], id: -88 }]);
  return { name: "검토 QA", tasks, baseline };
}

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

it("round trips Unicode, descriptions, custom status and estimates without touching the source", () => {
  const original = sample();
  const encoded = encodeBackup(original);
  const { project } = decodeBackup(encoded);
  expect(project).toEqual(original);
  project.tasks[2].title = "Changed";
  expect(original.tasks[2].title).toBe("QA 🚀");
  expect(decodeBackup(encoded).project).toEqual(original);
});

it("restores a separate WBS with predecessor links, added, removed and changed baseline rows", () => {
  vi.spyOn(Date, "now").mockReturnValue(123456789);
  const { tasks, name, baseline } = decodeBackup(encodeBackup(sample())).project;
  const current = addProject(readWorkspace(key), "Pilot", tasks);
  const restored = addProject(current, name, tasks, baseline);
  const project = activeProject(restored)!;
  const copy = Object.values(project.drafts);
  expect(restored.projects[0]).toBe(current.projects[0]);
  expect(project.id).not.toBe(current.activeId);
  expect(copy.every(task => task.id < 0)).toBe(true);
  expect([...wbsNumbers(copy).values()]).toEqual(["1", "1.1", "1.2"]);
  expect(copy[2]).toMatchObject({ parent: copy[0].id, predecessorIds: [copy[0].id, copy[1].id] });
  expect(project.baseline!.savedAt).toBe(baseline!.savedAt);
  expect(compareBaseline(project.baseline!, copy)).toMatchObject({ changed: new Set([copy[2].id]), added: 1, removed: 1 });
  const dates = project.baseline!.dates;
  expect(dates[nextDraftId(copy, Object.keys(dates).map(Number))]).toBeUndefined();
});

it("can carry an empty project with a baseline of removed tasks", () => {
  const { tasks, baseline } = decodeBackup(encodeBackup({ ...sample(), tasks: [] })).project;
  const local = activeProject(addProject(readWorkspace(key), "Empty", tasks, baseline))!;
  expect(compareBaseline(local.baseline!, [])).toMatchObject({ added: 0, removed: 3 });
});

it.each([
  ["missing header", "{}", "format"],
  ["truncated", encodeBackup(sample()).slice(0, -1), "format"],
  ["dataset", '{"format":"folio-dataset"}', "dataset"],
  ["newer version", encodeBackup(sample()).replace('"version":1', '"version":2'), "version"],
  ["edit", encodeBackup(sample()).replace("J. Park", "Lee"), "checksum"],
  ["duplicate key", encodeBackup(sample()).replace('"id":1', '"id":4,"id":1'), "checksum"],
  ["invalid timestamp", encodeBackup(sample()).replace(/"exportedAt":"[^"]+"/, '"exportedAt":"invalid"'), "format"],
])("fails closed on %s", (_, text, issue) => {
  expect(() => decodeBackup(text)).toThrow(issue);
});

it.each([
  ["ID zero", { id: 0 }, "task"],
  ["unsafe ID", { id: Number.MAX_SAFE_INTEGER + 1 }, "task"],
  ["blank title", { title: " " }, "task"],
  ["bad description", { description: {} }, "task"],
  ["invalid day", { start: "2027-02-29" }, "task"],
  ["reversed interval", { start: "2028-03-01" }, "task"],
  ["long milestone", { kind: "Milestone", start: "2028-02-28" }, "task"],
  ["fraction", { progress: 5.5 }, "task"],
  ["progress over 100", { progress: 101 }, "task"],
  ["unknown field", { source: "other" }, "task"],
  ["inherited label", { status: "constructor" }, "task"],
  ["duplicate ID", { id: 1 }, "links"],
  ["orphan", { parent: 99 }, "links"],
  ["parent cycle", { parent: -7 }, "links"],
  ["duplicate link", { predecessorIds: [1, 1] }, "links"],
  ["missing link", { predecessorIds: [99] }, "links"],
  ["self link", { predecessorIds: [-7] }, "links"],
] as const)("rejects %s even when the checksum matches", (_, patch, issue) => {
  const project = sample();
  Object.assign(project.tasks[2], patch);
  const payload = { format: "folio-project", version: 1, exportedAt: new Date().toISOString(), project };
  const text = JSON.stringify({ ...payload, checksum: checksumString(JSON.stringify(payload)) });
  expect(() => decodeBackup(text)).toThrow(issue);
  expect(() => encodeBackup(project)).toThrow(issue);
});

it("rejects indirect link and parent cycles in otherwise valid rows", () => {
  const project = sample();
  project.tasks[0].predecessorIds = [-7];
  expect(() => encodeBackup(project)).toThrow("links");
  delete project.tasks[0].predecessorIds;
  project.tasks[0].parent = -7;
  expect(() => encodeBackup(project)).toThrow("links");
});

it.each([
  { savedAt: "2028-02-30T00:00:00.000Z", dates: {} },
  { savedAt: new Date().toISOString(), dates: { "01": { start: "", end: "" } } },
  { savedAt: new Date().toISOString(), dates: { "2": { start: "", end: "2027-02-29" } } },
  { savedAt: new Date().toISOString(), dates: { "2": { start: "2028-03-01", end: "2028-02-29" } } },
])("rejects a damaged baseline instead of dropping it %#", baseline => {
  const payload = JSON.parse(encodeBackup(sample()));
  payload.project.baseline = baseline;
  expect(() => decodeBackup(JSON.stringify(payload))).toThrow("baseline");
});

it("rejects large files before reading, and invalid UTF-8 without replacement", async () => {
  const file = new File(["{}"], "backup.json");
  const read = vi.spyOn(file, "arrayBuffer");
  Object.defineProperty(file, "size", { value: maxBackupBytes + 1 });
  await expect(readBackup(file)).rejects.toThrow("size");
  expect(read).not.toHaveBeenCalled();
  await expect(readBackup(new File([new Uint8Array([0xff])], "bad.json"))).rejects.toThrow();
  expect(() => encodeBackup({ ...sample(), name: "가".repeat(1800000) })).toThrow("size");
});

it("round trips 1,000 chained tasks but rejects excessive nesting or row counts", () => {
  const tasks = Array.from({ length: 1000 }, (_, i) =>
    ({ ...rows[0], id: i + 1, predecessorIds: i ? [i] : [] }));
  const project = { name: "Load", tasks, baseline: captureBaseline(tasks) };
  const copy = decodeBackup(encodeBackup(project)).project;
  expect(copy.tasks).toHaveLength(1000);
  expect(copy.tasks.at(-1)?.predecessorIds).toEqual([999]);
  tasks.forEach((task, i) => { if (i) task.parent = i; });
  expect(() => encodeBackup(project)).toThrow("links");
  expect(() => encodeBackup({ ...project, tasks: Array(5001).fill(tasks[0]) })).toThrow("size");
});

it.each(["{", "null", "{}", '[{"id":1,"name":"Damaged","drafts":{"a":null}}]'])(
  "protects unreadable project storage %s while allowing independent edits", raw => {
    localStorage.setItem(key + "projects", raw);
    const original = readWorkspace(key);
    expect(original.damagedProjects).toBe(true);
    expect(() => writeChange(key, original, addProject(original, "New", rows))).toThrow();
    expect(writeChange(key, original, withDrafts(original, { 1: rows[0] }))).toBe(true);
    expect(localStorage.getItem(key + "projects")).toBe(raw);
  },
);

it("keeps healthy projects readable but protects mixed lists from partial rewrites", () => {
  const local = activeProject(addProject(readWorkspace(key), "Healthy", rows))!;
  const raw = JSON.stringify([null, local, { ...local, id: 7, drafts: { "-2": rows[2] } }]);
  localStorage.setItem(key + "projects", raw);
  sessionStorage.setItem(key + "activeProject", String(local.id));
  const workspace = readWorkspace(key);
  expect(activeProject(workspace)).toEqual(local);
  expect(workspace.damagedProjects).toBe(true);
  expect(() => writeChange(key, workspace, withDrafts(workspace, {}))).toThrow();
  expect(localStorage.getItem(key + "projects")).toBe(raw);
});

it("keeps damaged optional snapshots unchanged when appending another project", () => {
  const project = { id: 1, name: "A", drafts: {}, baseline: { dates: "bad" } };
  localStorage.setItem(key + "projects", JSON.stringify([project]));
  const workspace = readWorkspace(key);
  expect(workspace.projects[0].baseline).toBeNull();
  expect(writeChange(key, workspace, addProject(workspace, "New", rows))).toBe(true);
  expect(JSON.parse(localStorage.getItem(key + "projects")!)[0]).toEqual(project);
});

it("falls back from malformed or structurally invalid tab caches", () => {
  const source = { ...example(), at: new Date().toISOString() };
  for (const invalid of ["{", "null", "[]", JSON.stringify({ ...source, rows: [null] }),
    JSON.stringify({ ...source, scopes: [{}] }), JSON.stringify({ ...source, source: "bad" })]) {
    sessionStorage.setItem(key + "data", invalid);
    expect(cachedSource(key)).toBeUndefined();
  }
  sessionStorage.setItem(key + "data", JSON.stringify(source));
  expect(cachedSource(key)).toEqual(source);
});

it("keeps decision notes and their original dates through a backup, rejects malformed entries", () => {
  const project = sample();
  const note = { at: "2026-12-18T02:00:00.000Z", note: "검수 일정 합의",
    before: { start: "", end: "" }, after: { start: "2026-12-20", end: "2026-12-21" } };
  project.tasks[0].decisions = [note];
  expect(decodeBackup(encodeBackup(project)).project.tasks[0].decisions).toEqual([note]);
  for (const bad of [{ ...note, note: "  " }, { ...note, note: "A".repeat(301) },
    { ...note, at: "now" }, { ...note, after: { ...note.after, end: "2026-12-19" } }]) {
    project.tasks[0].decisions = [bad];
    expect(() => encodeBackup(project)).toThrow();
  }
});

it("keeps the same shared IDs for renamed rows, links and deleted baseline entries after opening a local copy", () => {
  const copy = sample();
  const state = addProject(readWorkspace(key), copy.name, copy.tasks, copy.baseline, "version-A");
  const project = activeProject(state)!;
  const local = { name: copy.name, tasks: Object.values(project.drafts), baseline: project.baseline! };
  expect(local.tasks[0].id).not.toBe(copy.tasks[0].id);
  const restored = sharedCopy(local, project.teamIds);
  expect(restored).toEqual(copy);
  const renamed = restored.tasks.map((task, index) => index ? task : { ...task, title: "Changed" });
  expect(revisionChanges(copy.tasks, renamed).changed).toEqual([{before: copy.tasks[0], after: renamed[0]}]);
});

import {freezePlan,point} from "./plan-history";
it("preserves the first plan and request across a restored copy with changed IDs",()=>{
  const copy=sample();
  const at=new Date().toISOString();
  const task=copy.tasks[2];
  const origin=freezePlan([...copy.tasks,{...task,id:-90} ],at);
  copy.baseline!.origin=origin;
  const before={start:task.start,end:task.end};
  task.decisions=[{at,note:"REQ-2",before,after:before,revision:{source:"REQ-2",reason:"test",before:null,after:point(task)}}];
  const restored=decodeBackup(encodeBackup(copy)).project;
  const local=activeProject(addProject(readWorkspace(key),"test",restored.tasks,restored.baseline,"team"))!;
  const shared=sharedCopy({name:"test",tasks:Object.values(local.drafts),baseline:local.baseline!},local.teamIds);
  expect(shared.baseline!.origin).toEqual(origin);
  expect(shared.tasks.find(t=>t.id===task.id)?.decisions).toEqual(task.decisions);
  expect(()=>encodeBackup({...copy,baseline:{...copy.baseline!,origin:{...origin,at:"bad"}}})).toThrow();
});

it("keeps repeated hold and resume decisions through two restores and a removed baseline task",()=>{
  const copy=sample();
  const task=copy.tasks[2];
  const original={...task,status:"Backlog",effort:"PT8H"};
  const removed={...task,status:"Backlog",id:-90,title:"removed"};
  const at="2026-12-24T00:00:00.000Z";
  copy.baseline!.origin=freezePlan([original,removed],at);
  const dates={start:task.start,end:task.end};
  const points=[point(original),point(task),point({...original,effort:"PT12H"})];
  task.status="Backlog";task.effort="PT12H";
  task.decisions=[0,1].map(i=>({at:new Date(Date.parse(at)+i*1000).toISOString(),note:"decision "+i,before:dates,after:dates,
    revision:{expected:1,source:"Meeting "+i,reason:"scope",before:points[i],after:points[i+1]}}));
  let round=copy;
  for(let n=0;n<2;n++){
    const saved=decodeBackup(encodeBackup(round)).project;
    const local=activeProject(addProject(readWorkspace(key),"test",saved.tasks,saved.baseline,"team"))!;
    round=sharedCopy({name:"test",tasks:Object.values(local.drafts),baseline:local.baseline!},local.teamIds);
    expect(round.baseline!.origin).toEqual(copy.baseline!.origin);
    expect(round.tasks.find(t=>t.id===task.id)?.decisions).toEqual(task.decisions);
    expect(round.tasks.some(t=>t.id===-90)).toBe(false);
  }
});
