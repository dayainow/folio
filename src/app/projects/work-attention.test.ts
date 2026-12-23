import { expect, it } from "vitest";
import { example } from "../api/openproject/example";
import { risks } from "./work-attention";
import { nextActivity, teamView } from "./team-history";

it("keeps schedule signals independent of filters, manual blocking and due-today dates", () => {
  const tasks = example().rows.slice(0, 4).map(t => ({...t, end: "2026-12-23", status: "Blocked"}));
  tasks[0].status = "Done";
  tasks[1].end = "2026-12-21";
  tasks[1].predecessorIds = [1,3,4];
  tasks[2].end = "";
  const result = risks(tasks, "2026-12-23");
  expect([...result.late]).toEqual([[2,2]]);
  expect([...result.waiting]).toEqual([[2,[3,4]]]);
  tasks[2].status = tasks[3].status = "Done";
  expect(risks(tasks, "2026-12-23").waiting.size).toBe(0);
});

it("retains the last peer through repeated own publications and skipped versions", () => {
  const task = example().rows[0];
  const updated = {...task, title:"new"};
  const first = nextActivity(undefined,"root",[],[task],{version:1,author:"A"});
  const second = nextActivity(first,"two",[task],[updated],{version:2,author:"B"});
  const third = nextActivity(second,"three",[updated],[task],{version:3,author:"A"});
  const activity = nextActivity(third,"four",[task],[updated],{version:4,author:"A"});
  const revision = {id:"four",version:4,activity,author:"A",at:"",backup:""};
  expect(teamView(revision,"A")?.updates[1]).toEqual({version:2,author:"B"});
  expect(teamView(revision,"B")?.updates[1]).toEqual({version:4,author:"A"});
  expect(nextActivity(activity,"five",[updated],[],{version:5,author:"B"}).changes).toEqual({});
});
