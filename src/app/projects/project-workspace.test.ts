import { afterEach, expect, it } from "vitest";
import { example } from "../api/openproject/example";
import { asDrafts, nextDraftId } from "./import-tasks";
import { iso, tree, wbsNumbers } from "./model";
import { makePlan, templates } from "./project-templates";
import {
  activeProject, addProject, firstScheduledDate, projectName,
  readWorkspace, rememberProject, withDrafts, writeChange,
} from "./project-workspace";

const key = "folio:test:";
const plan = makePlan(templates[1], "2027-01-02", true, true, "");
afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

it("keeps old draft storage intact across project creation, reload, undo and redo", () => {
  const sample = example().rows[6];
  const legacy = JSON.stringify({ [sample.id]: sample, [-1]: { ...sample, id: -1 } });
  localStorage.setItem(key + "drafts", legacy);
  const before = readWorkspace(key);
  const after = addProject(before, "Pilot", plan);
  expect(writeChange(key, before, after)).toBe(true);
  sessionStorage.setItem(key + "activeProject", String(after.activeId));
  const restored = readWorkspace(key);
  expect(restored).toEqual(after);
  const tasks = Object.values(activeProject(restored)!.drafts);
  expect(tree(tasks)).toHaveLength(14);
  expect(iso(firstScheduledDate(tasks)!)).toBe("2027-01-04");
  expect([...wbsNumbers(tasks).values()].at(-1)).toBe("3.4");
  expect(writeChange(key, after, before)).toBe(true);
  expect(readWorkspace(key)).toEqual(before);
  expect(writeChange(key, before, after)).toBe(true);
  expect(readWorkspace(key)).toEqual(after);
  expect(localStorage.getItem(key + "drafts")).toBe(legacy);
});

it("isolates repeated templates, imports, and new tasks even with the same clock tick", () => {
  const one = addProject(readWorkspace(key), "Pilot", plan);
  const two = addProject(one, projectName("pilot", ["Pilot"]), plan);
  expect(activeProject(two)!.name).toBe("pilot (2)");
  expect(one.activeId).not.toBe(two.activeId);
  const drafts = { ...activeProject(two)!.drafts };
  for (const task of asDrafts(example().rows, Object.values(drafts))) drafts[task.id] = task;
  const id = nextDraftId(Object.values(drafts));
  drafts[id] = { ...plan[0], id };
  const changed = withDrafts(two, drafts);
  expect(Object.values(activeProject(changed)!.drafts)).toHaveLength(25);
  expect(changed.projects[0]).toBe(one.projects[0]);
  expect(changed.drafts).toEqual({});
  expect(Object.values(activeProject(two)!.drafts)).toHaveLength(14);
});

it("refuses stale project writes without blocking an independent sample edit", () => {
  const before = readWorkspace(key);
  const created = addProject(before, "First tab", plan);
  expect(writeChange(key, before, created)).toBe(true);
  expect(writeChange(key, before, addProject(before, "Other tab", plan))).toBe(false);
  const sample = withDrafts(before, { 1: example().rows[0] });
  expect(writeChange(key, before, sample)).toBe(true);
  expect(readWorkspace(key).projects).toEqual(created.projects);
  expect(readWorkspace(key).drafts).toEqual(sample.drafts);
});

it("resumes the last selected project without redirecting an existing tab", () => {
  const original = readWorkspace(key);
  const next = addProject(original, "Pilot", plan);
  expect(writeChange(key, original, next)).toBe(true);
  rememberProject(key, next.activeId);
  sessionStorage.clear();
  expect(readWorkspace(key).activeId).toBe(next.activeId);
  rememberProject(key, 0, true);
  expect(readWorkspace(key).activeId).toBe(0);
  expect(localStorage.getItem(key + "lastProject")).toBe(String(next.activeId));
  rememberProject(key, 0);
  sessionStorage.clear();
  expect(readWorkspace(key).activeId).toBe(0);
  localStorage.setItem(key + "lastProject", "999999");
  expect(readWorkspace(key).activeId).toBe(0);
});
