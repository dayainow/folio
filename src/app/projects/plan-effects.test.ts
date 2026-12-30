import {expect,it} from "vitest";
import type {Task} from "./model";
import {planEffects} from "./plan-effects";

const task=(id:number,start:string,end:string):Task=>({id,title:"item "+id,start,end,owner:"",status:"Backlog",
  kind:"Task",parent:null,description:"",effort:"PT8H",version:1,progress:0});
const a=task(1,"2027-01-01","2027-01-03"),b=task(2,"2027-01-03","2027-01-04"),c=task(3,"2027-01-07","2027-01-08");
const links=[{from:1,to:2},{from:2,to:3}];
const change={prior:a,next:{...a,end:"2027-01-06"},hold:false,output:""};
it("charges only new calendar slip, passing through slack and existing overlap",()=>{
  const result=planEffects([a,b,c],[change],links,[2,3]);
  expect(result.delays.map(d=>[d.task.id,d.days,d.forecast,d.to])).toEqual([
    [1,3,false,"2027-01-06"],[2,3,true,"2027-01-08"],[3,2,true,"2027-01-10"]]);
  expect(c.end).toBe("2027-01-08");
});
it("uses the latest prerequisite once, excluding completed and held work",()=>{
  const d=task(4,a.start,"2027-01-09");
  const deps=[...links,{from:4,to:2}];
  expect(planEffects([a,b,c,d],[change],deps,[2,3]).delays).toHaveLength(1);
  for(const status of ["Done","Blocked"]){
    expect(planEffects([a,{...b,status},c],[change],links,[2,3]).delays).toHaveLength(1);
  }
});
it("does not predict through missing dates or cycles and reports unknown effort",()=>{
  const result=planEffects([a,b,c],[change],[...links,{from:3,to:2}],[2,3]);
  expect(result.missingDates).toBe(2);
  expect(result.delays).toHaveLength(1);
  expect(planEffects([a,{...b,start:""},c],[change],links,[2,3]).missingDates).toBe(2);
  expect(planEffects([],[{next:{...a,effort:"",end:""},hold:false,output:""}],[],[]))
    .toMatchObject({missingDates:1,missingHours:1,delays:[]});
});
it("names only the binding predecessors and counts each new target overrun once",()=>{
  const first=task(1,"2027-01-04","2027-01-05");
  const second=task(2,"2027-01-04","2027-01-06");
  const next={...task(3,"2027-01-07","2027-01-08"),owner:"준"};
  const graph=[{from:2,to:3},{from:1,to:3},{from:1,to:3}];
  const changes=[{...change,prior:first,next:{...first,end:"2027-01-07",owner:"소라"}}];
  const run=(target:string)=>planEffects([first,second,next],changes,graph,[3],target);
  const risk=run("2027-01-08").delays.find(d=>d.forecast)!;
  expect(risk.sources.map(t=>t.id)).toEqual([1]);
  expect(risk.task.owner).toBe("준");
  expect(risk.start).toBe("2027-01-08");
  expect(risk.crossesTarget).toBe(true);
  expect(run("2027-01-07").delays.some(d=>d.crossesTarget)).toBe(false);
  expect(run("2027-01-09").delays.some(d=>d.crossesTarget)).toBe(false);
  expect(next.end).toBe("2027-01-08");
});
it("names the tasks without reliable dates, including a held predecessor and its chain",()=>{
  const held={...change,hold:true,next:{...a,status:"Blocked"}};
  const result=planEffects([a,b,c],[held],links,[2,3]);
  expect(result.delays).toEqual([]);
  expect(result.unknown.map(t=>t.id)).toEqual([2,3]);
  expect(planEffects([a,b,c],[change],[...links,{from:3,to:2}],[2,3]).unknown.map(t=>t.id)).toEqual([2,3]);
});
