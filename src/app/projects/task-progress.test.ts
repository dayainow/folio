import { expect, it } from "vitest";
import { example } from "../api/openproject/example";
import { decodeBackup, encodeBackup } from "./project-backup";
import { percent, recordProgress, setPercent, setStatus, summarize } from "./task-progress";

const rows = example().rows;
const now = "2026-12-18T10:00:00.000Z";

it("counts leaves once, chooses weights per branch, and ignores filters and ordering", () => {
  const {project, parents, tasks} = summarize([...rows].reverse());
  expect(project).toMatchObject({ count:7, done:2, missing:true });
  expect(percent(project)).toBe(47);
  expect(percent(parents.get(4)!)).toBe(63);
  expect(tasks.find(t => t.id === 4)?.progress).toBe(63);
  const nested = summarize(rows.map(t => t.id === 4 ? {...t, parent:1} : t));
  expect(nested.parents.get(1)?.count).toBe(5);
  expect(nested.tasks[0].status).toBe("In Progress");
  expect(percent(nested.project)).toBe(47);
});

it("never rounds an unfinished project to complete", () => {
  const a = {...rows[1], parent:null, effort:"PT1000H"};
  const b = {...rows[6], parent:null, effort:"PT1H"};
  expect(percent(summarize([a,b]).project)).toBe(99);
  expect(percent(summarize([a,setStatus(b,"Done")]).project)).toBe(100);
});

it("saves timestamps and restores the previous review after a backup round trip", () => {
  const todo = {...rows[6], parent:null};
  const active = recordProgress(setPercent(todo,45),todo,now);
  expect(active.status).toBe("In Progress");
  const review = recordProgress(setStatus(active,"Review"),active);
  const done = recordProgress({...setPercent(review,100), outcome:"QA passed"},review,now);
  expect(done.actual).toEqual({started:now,finished:now,previous:{status:"Review",progress:45}});
  const [copy] = decodeBackup(encodeBackup({tasks:[done],baseline:null,name:"QA"})).project.tasks;
  expect(copy.outcome).toBe("QA passed");
  const reopened = recordProgress(setStatus(copy,"Review"),copy);
  expect(reopened.actual).toEqual({started:now, reopened:[{finished:now, by:"", at:expect.any(String)}]});
  expect(reopened.progress).toBe(45);
  expect(setPercent(done,70).status).toBe("In Progress");
  expect(setStatus(review,"Backlog").progress).toBe(0);
});
