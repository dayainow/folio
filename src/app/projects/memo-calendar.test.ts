import {expect,it} from "vitest";
import {memoCalendar,orderFollowups} from "./memo-calendar";
import type {Memo} from "./change-memos";

const note=(id:number,on?:string):Memo=>({id,version:1,at:"",text:String(id),status:"open",
  ...(on && {followup:{on,owner:""}})});
it("brings the same note back on the chosen date and keeps overdue checks ahead of unscheduled ones",()=>{
  const notes=[note(1),note(2,"2027-01-01"),note(3,"2026-12-31"),note(4,"2027-01-02")];
  const day=(today:string)=>memoCalendar(notes,new Set(),today);
  expect(day("2026-12-30").current.map(m=>m.id)).toEqual([1]);
  expect(day("2026-12-31").current.map(m=>m.id)).toEqual([1,3]);
  expect(day("2027-01-01").current.sort(orderFollowups).map(m=>m.id)).toEqual([3,2,1]);
  expect(day("2027-01-01").future).toEqual([notes[3]]);
  expect(day("2027-01-03").future).toEqual([]);
});
it("never duplicates submitted notes and ignores handled notes",()=>{
  const result=memoCalendar([note(1),note(2,"2028-05-01"),{...note(3),status:"linked"},{...note(4),status:"closed"}],
    new Set([1,2]),"2027-12-31");
  expect(result).toEqual({current:[],future:[]});
});
