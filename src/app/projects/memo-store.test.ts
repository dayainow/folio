import {afterEach, expect,it} from "vitest";
import {editMemos} from "./memo-store";
import {addProject,readWorkspace,withMemos,writeChange} from "./project-workspace";
const key="memo-test:";
afterEach(()=>localStorage.clear());

it("isolates project notes, guards stale tabs, retains the legacy no-note format",()=>{
  localStorage.setItem(key+"drafts","{}");
  const before=readWorkspace(key);
  const memos=editMemos([],{action:"add",text:" Check export "},false);
  const saved=withMemos(before,memos);
  expect(writeChange(key,before,saved)).toBe(true);
  expect(readWorkspace(key).memos).toEqual(memos);
  expect(writeChange(key,before,saved)).toBe(false);
  expect(()=>editMemos(memos,{action:"add",text:"CHECK   export"},false)).toThrow();
  const next=addProject(saved,"Separate",[]);
  expect(next.projects[0].memos).toBeUndefined();
  const local=withMemos(next,editMemos([],{action:"add",text:"Other"},true));
  expect(writeChange(key,saved,local)).toBe(true);
  const loaded=readWorkspace(key);
  expect(loaded.projects[0].memos?.[0].text).toBe("Other");
  expect(loaded.memos?.[0].text).toBe("Check export");
  expect(writeChange(key,local,saved)).toBe(true);
  expect(writeChange(key,saved,before)).toBe(true);
  expect(localStorage.getItem(key+"drafts")).toBe("{}");
});
it("does not overwrite a damaged store",()=>{
  const bad=JSON.stringify({format:"notes-v1",drafts:{},memos:[{}]});
  localStorage.setItem(key+"drafts",bad);
  const view=readWorkspace(key);
  expect(view.damagedDrafts).toBe(true);
  expect(()=>writeChange(key,view,withMemos(view,[]))).toThrow();
  expect(localStorage.getItem(key+"drafts")).toEqual(bad);
});

it("commits selected notes together and rejects a whole batch if any line conflicts",()=>{
  const original=editMemos([],{action:"add",text:"One"},true);
  expect(()=>editMemos(original,{action:"batch",texts:["Two"," one "]},true)).toThrow();
  expect(original).toHaveLength(1);
  expect(editMemos(original,{action:"batch",texts:["Two","Three"]},true).map(n=>n.id)).toEqual([1,2,3]);
});

it("persists follow-ups and restores them with undo, without keeping them on resolved notes",()=>{
  const before=readWorkspace(key);
  const initial=editMemos([],{action:"add",text:"Confirm export"},true);
  const request={action:"followup" as const,id:1,version:1,on:"2099-01-15",owner:"Lee"};
  const items=editMemos(initial,request,true);
  expect(items[0]).toMatchObject({id:1,version:2,followup:{owner:"Lee",on:"2099-01-15"}});
  const scheduled=withMemos(before,items);
  expect(writeChange(key,before,scheduled)).toBe(true);
  expect(readWorkspace(key).memos).toEqual(items);
  expect(()=>editMemos(items,request,true)).toThrow();
  for(const on of ["2099-02-29","2001-01-01","20990101",""])expect(()=>editMemos(initial,{...request,on},true)).toThrow();
  const resolved=editMemos(items,{action:"close",id:1,version:2},true);
  expect(resolved[0].followup).toBeUndefined();
  const handled=withMemos(scheduled,resolved);
  expect(writeChange(key,scheduled,handled)).toBe(true);
  expect(writeChange(key,handled,scheduled)).toBe(true);
  expect(readWorkspace(key).memos).toEqual(items);
  expect(editMemos(items,{...request,version:2,on:"",owner:""},true)[0].followup).toBeUndefined();
});

it("links in one undoable write and rejects duplicate, open or invalid notes",()=>{
  const action={action:"add-linked" as const,taskId:-3,taskVersion:0,text:"  일정 확인 "};
  const before=readWorkspace(key);
  const items=editMemos([],action,false);
  expect(items).toMatchObject([{id:1,status:"linked",text:"일정 확인",taskId:-3}]);
  expect(writeChange(key,before,withMemos(before,items))).toBe(true);
  expect(readWorkspace(key).memos).toEqual(items);
  expect(()=>editMemos(items,{...action,text:"일정   확인"},false)).toThrow(/이미/);
  expect(()=>editMemos([],{...action,taskId:0},false)).toThrow();
  const reopened=editMemos(items,{action:"reopen",id:1,version:1},false);
  expect(reopened[0].taskId).toBeUndefined();
  expect(()=>editMemos(reopened,action,false)).toThrow(/미결/);
});
