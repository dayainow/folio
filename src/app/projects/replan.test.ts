import { it, expect } from "vitest";
import { impact,parseLines,review,scheduleNew } from "./replan";
import type {Task} from "./model";

const rows:Task[]=[1,2,3,4,5].map(id=>({id,title:"Task "+id,owner:"Sam",start:"2026-12-23",end:"2026-12-24",effort:"PT8H",kind:"Task",parent:id===2?1:null,version:1,description:"keep",progress:0,status:id===4?"Review":id===5?"Done":"Backlog"}));
it("keeps completed, parent, review, ambiguous and unmatched tasks safe",()=>{
  const changes=parseLines("#1|a\n#4|b\n#5|c\n#23|d\n#2|e\nTask 2|f");
  expect(review(rows,changes,true).map(x=>!!x.error)).toEqual([true,true,true,true,false,true]);
  expect(review([...rows,rows[1]],parseLines("Task 2|edit"),true)[0].error).toBeTruthy();
});
it("parses spreadsheet rows, treats removal as a hold and leaves notes unchecked",()=>{
  const lines=parseLines("+\t시험\tSam\t2026-12-22\t2026-12-23\t2.5\n삭제 #2\ncheck details");
  const results=review(rows,lines,false);
  expect(results[0].next.effort).toBe("PT2H30M");
  expect(results[1].next).toMatchObject({status:"Blocked",description:"keep"});
  expect(lines[2].selected).toBe(false);
  expect(rows[1].status).toBe("Backlog");
});
it("estimates capacity and checks successors outside the selected rows",()=>{
  const changes=review(rows,parseLines("#2|new name||||16"),true);
  const r=impact(rows,changes,[{from:2,to:3},{from:3,to:4}],"2026-12-25","2026-12-28",1);
  expect([r.remaining,r.available,r.needed,r.workdays]).toEqual([32,2,2,4]);
  expect(r.downstream).toEqual([3,4]);
  expect(r.conflicts.length).toBe(2);
});
it("rejects invalid dates, unknown assignees and duplicates and recognizes unchanged work",()=>{
  expect(review(rows,parseLines("#3|Task 3"),true)[0].same).toBe(true);
  for(const text of ["+|test||2026-02-30","+|test|Unknown","+|Task 2","+|test||||-1"])
    expect(review(rows,parseLines(text),true,["Sam"])[0].error).toBeTruthy();
});

it("uses stable shared IDs after a copy is renumbered",()=>{
  const local={...rows[1],id:-901};
  expect(review([local],parseLines("#2|Updated"),true,undefined,{"-901":2})[0].prior?.id).toBe(-901);
});

it("compares keeping an owner with meeting a deadline without overwriting reservations",()=>{
  const lines=parseLines("+|Design|Sam|||16\n+|Test|Sam|||8");
  const tasks=[{...rows[1],end:"2026-12-25"}];
  const dates=(fit:boolean)=>scheduleNew(tasks,lines,"2026-12-23","2026-12-25",["Sam","Lee"],fit);
  expect(dates(false)[0]).toMatchObject({owner:"Sam",start:"2026-12-28",end:"2026-12-29"});
  expect(dates(true)[0]).toMatchObject({owner:"Lee",start:"2026-12-23",end:"2026-12-24"});
  expect(dates(true)[1].start).toBe("2026-12-25");
  expect(lines[0].start).toBe("");
});

it("maps reordered spreadsheet columns and rejects unnamed and duplicate headers",()=>{
  const change=parseLines("담당자\t번호\t산출물\t업무명\nLee\t2\t출시 문서\t검증");
  expect(change[0]).toMatchObject({owner:"Lee",target:"#2",output:"출시 문서",title:"검증"});
  expect(()=>parseLines("번호|제목|업무명\n2|first|second")).toThrow();
  expect(()=>parseLines("번호|알수없음\n2|value")).toThrow();
});

import { closureRows } from "./closure";
it("separates plans from results, retains completed tasks missing evidence and ignores parents",()=>{
  const planned=rows.map(r=>({...r,description:"[산출물] 시험서",status:r.id===3?"Blocked":r.status}));
  const report=closureRows({rows:planned,project:"test",today:"2026-12-25",open:()=>{},sharedIds:{2:12},
    expected:()=>"설계서",evidence:r=>r.id===4?"test.pdf":"  "});
  expect(report.map(r=>r.id)).toEqual([12,3,4,5]);
  expect(report.filter(r=>r.late)).toHaveLength(3);
  expect(report[3]).toMatchObject({planned:"설계서 · 시험서",missing:true,open:false,late:false});
  expect(report[2]).toMatchObject({missing:false,result:"test.pdf",open:true});
});

import {compareScope,freezePlan,effortChange,point} from "./plan-history";
it("compares leaf scope, counted hours, holds and calendar finish without mutating the original",()=>{
  const base=freezePlan(rows,"");
  const updated=rows.map(t=>({...t}));
  updated[1].effort="PT12H";
  updated[2].status="Blocked";
  updated.push({...rows[1],id:6,title:"New",end:"2026-12-28",effort:"PT16H"});
  const {before,after,shift,changes}=compareScope(base,freezePlan(updated,""));
  expect(before).toMatchObject({count:4,hours:32});
  expect(after).toMatchObject({count:4,held:1,hours:44});
  expect(shift).toBe(4);
  expect(changes.map(c=>c.id)).toEqual([2,3,6]);
  expect(changes.map(c=>effortChange(c.a,c.b))).toEqual([4,-8,16]);
  expect(effortChange(null,point({...rows[1],effort:""}))).toBeNull();
  expect(compareScope(base,freezePlan([],"")).shift).toBeNull();
});

import { impactReport } from "./plan-history";
it("reports overall dates separately from applied requests without disclosing owners",()=>{
  const origin=freezePlan(rows,"");
  const updated=rows.map(t=>t.id===2?{...t,end:"2026-12-28",effort:"PT12H"}:t);
  const event={source:"REQ-99",reason:"검수 추가",author:"PRIVATE",at:"2026-12-23T00:00:00Z",
    changes:[{id:2,before:point(rows[1]),after:point(updated[1])}]};
  const props={project:"Folio",basis:"착수",events:[event],ids:{2:123},origin};
  const text=impactReport(props,compareScope(origin,freezePlan(updated,"")),"2026-12-23");
  expect(text).toContain("32h → 36h  (+4h)");
  expect(text).toContain("+4일");
  expect(text).toContain("REQ-99 · 검수 추가 · +4h");
  expect(text).toContain("#123");
  expect(text).not.toMatch(/Sam|PRIVATE/);
  expect(impactReport({...props,origin:undefined,events:[{...event,expected:2}]},undefined,"2026-12-23")).toContain("일부 업무 기록 없음");
});

it("shows assignment-only and start-only changes without publishing names or notes",()=>{
  const before=point(rows[1]);
  const after={...before,owner:"SECRET",start:"2026-12-22"};
  const props={project:"PRIVATE",basis:"baseline",events:[{source:"CLIENT",reason:"SECRET",at:"2026-12-23",changes:[{id:-999999,before,after}]}]};
  const detail=impactReport(props,undefined,"2026-12-23");
  expect(detail).toContain("담당자 변경");
  expect(detail).toContain("2026-12-22");
  expect(detail).not.toContain("-999999");
  const summary=impactReport(props,undefined,"2026-12-23",true);
  expect(summary).not.toMatch(/CLIENT|SECRET|PRIVATE|Sam|Task 2/);
  expect(summary).toContain("일정 변경 1");
  expect(summary).toContain("담당자 변경 1");
});
it("restores held scope once and does not count deleted or unknown effort as a known estimate",()=>{
  const task=rows[1];
  const initial=freezePlan([task],"");
  const held=freezePlan([{...task,status:"Blocked"}],"");
  const restored=freezePlan([{...task,effort:"PT12H"}],"");
  expect(compareScope(initial,held).after.count).toBe(0);
  expect(compareScope(held,restored).after.hours).toBe(12);
  expect(compareScope(initial,restored).changes).toHaveLength(1);
  expect(compareScope(initial,freezePlan([],"")).after.count).toBe(0);
  expect(effortChange(point({...task,effort:""}),null)).toBeNull();
});
