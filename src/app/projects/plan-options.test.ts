import { expect,it } from "vitest";
import { planOptions } from "./plan-options";
import { parseLines,review,type Link } from "./replan";
import type { Task } from "./model";

const today="2027-01-04",deadline="2027-01-06";
const task=(id:number,owner:string,start=today,end=deadline):Task=>({
  id,title:"업무"+id,owner,start,end,kind:"Task",parent:null,description:"",progress:0,status:"Backlog",version:1,effort:"PT8H"
});
function setup(rows:Task[],text:string,links:Link[]=[]){
  const lines=parseLines(text);
  return {rows,lines,reviewed:review(rows,lines,false),links,today,deadline,members:["준","소라"],people:2};
}
it("previews alternatives without touching fixed dates, unchecked rows or input",()=>{
  const input=setup([task(1,"준")],"+|검수|준|||8\n+|문서|소라|2027-01-06|2027-01-06|4\n다음 회의");
  const before=JSON.stringify(input);
  const {keep,adjust,defer}=planOptions(input,new Set([0]));
  expect(keep).toMatchObject({late:1,finish:"2027-01-07",remaining:20});
  expect(adjust).toMatchObject({late:1,finish:"2027-01-07"});
  expect(defer).toMatchObject({late:0,finish:deadline,remaining:12});
  expect(defer.lines[0]).toMatchObject({deferred:true,selected:false,title:"검수"});
  for(const option of [keep,adjust,defer]){
    expect(option.lines[1]).toBe(input.lines[1]);
    expect(option.lines[2]).toBe(input.lines[2]);
  }
  expect(JSON.stringify(input)).toBe(before);
});
it("uses an available owner only if the requested owner misses the target",()=>{
  const input=setup([task(1,"준")],"+|검수|준|||16");
  const {keep,adjust}=planOptions(input);
  expect(keep.late).toBe(1);
  expect(adjust.late).toBe(0);
  expect(adjust.lines[0]).toMatchObject({owner:"소라",start:today,end:"2027-01-05"});
  expect(planOptions({...input,deadline:"2027-01-08"}).adjust.lines[0].owner).toBe("준");
});
it("reserves projected work and never treats uncertain dates as free time",()=>{
  const input=setup([task(1,"준"),task(2,"소라",today,today)],"+|검수|준|||8",[{from:1,to:2}]);
  const {adjust}=planOptions(input);
  expect(adjust.lines[0].owner).toBe("준");
  expect(adjust.late).toBe(2);
  const unknown=planOptions(setup([task(1,"준"),task(2,"소라",today,"")],"+|검수|준|||8"));
  expect(unknown.adjust.lines[0].owner).toBe("준");
  expect(unknown.adjust.missing).toBe(1);
});
it("only hands off a conflicting unstarted edit, leaving the chosen dates unchanged",()=>{
  const rows=[task(1,"준"),task(2,"준")];
  const input=setup(rows,"#1|검수");
  const {keep,adjust}=planOptions(input);
  expect(keep.collisions).toBe(1);
  expect(adjust.collisions).toBe(0);
  expect(adjust.lines[0]).toMatchObject({owner:"소라",start:"",end:""});
  expect(adjust.updates[0]).toMatchObject({start:today,end:deadline});
  expect(rows[0].owner).toBe("준");
  for(const props of [{status:"In Progress"},{progress:1}]){
    expect(planOptions(setup([{...rows[0],...props},rows[1]],"#1|검수")).adjust.updates).toHaveLength(0);
  }
  expect(planOptions(setup(rows,"#1|검수|준")).adjust.updates).toHaveLength(0);
});
