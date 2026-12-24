import {it,expect} from "vitest";
import {captureTargets,compareTargets,draftKey,taskIndex} from "./plan-draft";
import type {Task} from "./model";

const task:Task={id:5,title:"Check",owner:"Sam",effort:"PT8H",version:1,status:"Backlog",
  kind:"Task",parent:null,start:"",end:"",progress:0,description:"private"};

it("only keeps the compared values on targeted tasks",()=>{
  const lookup=taskIndex([task,{...task,id:6,title:"Other"}]);
  const before=captureTargets(["#5"," #5 ","+"],lookup);
  expect(before).toHaveLength(1);
  expect(JSON.stringify(before)).not.toContain("private");
  expect(compareTargets(before,taskIndex([task,{...task,id:6,version:2,title:"Different"}]))).toEqual([]);
  const changes=compareTargets(before,taskIndex([{...task,version:2,owner:"Lee",effort:"PT10H"}]));
  expect(changes[0].fields).toEqual(["owner","effort"]);
  expect(compareTargets(before,new Map())).toHaveLength(1);
});

it("checks remapped numbers and reports ambiguous or reassigned names",()=>{
  const before=captureTargets(["#8","Check"],taskIndex([task],{5:8}));
  expect(before).toHaveLength(2);
  expect(compareTargets(before,taskIndex([{...task,id:7}],{7:8}))).toHaveLength(2);
  expect(compareTargets(before,taskIndex([task,{...task,id:7}],{5:8}))).toHaveLength(1);
  expect(draftKey("project:1:sam:",false)).not.toEqual(draftKey("project:1:sam:",true));
  expect(draftKey("project:1:sam:",false)).not.toEqual(draftKey("project:1:kim:",false));
});
