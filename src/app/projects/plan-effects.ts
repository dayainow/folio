import {hours,type Task} from "./model";
import type {Change,Link} from "./replan";

const day=(date:string)=>Date.parse(date)/86400000;
const iso=(date:number)=>new Date(date*86400000).toISOString().slice(0,10);
const active=(task:Task)=>task.status!=="Done" && task.status!=="Blocked";

// Finish-to-start with a one-day boundary. Compare both projections so an
// existing overlap is not reported as a new delay. Never rewrite task dates.
function project(rows:Task[],links:Link[]){
  const tasks=new Map(rows.filter(active).map(t=>[t.id,t]));
  const incoming=new Map<number,number>();
  const children=new Map<number,number[]>();
  const finish=new Map<number,number>();
  const uncertain=new Set<number>();
  for(const {from,to} of links){
    if(!tasks.has(from) || !tasks.has(to))continue;
    const list=children.get(from)??[];
    list.push(to);children.set(from,list);
    incoming.set(to,(incoming.get(to)??0)+1);
  }
  const queue=[...tasks.keys()].filter(id=>!incoming.has(id));
  for(const id of queue){
    const end=finish.get(id)??day(tasks.get(id)!.end);
    if(Number.isFinite(end) && !uncertain.has(id))finish.set(id,end);
    else {uncertain.add(id);finish.delete(id);}
    for(const next of children.get(id)??[]){
      const child=tasks.get(next)!;
      const shift=Math.max(0,end+1-day(child.start));
      const proposed=day(child.end)+shift;
      if(uncertain.has(id) || !Number.isFinite(proposed))uncertain.add(next);
      else finish.set(next,Math.max(finish.get(next)??proposed,proposed));
      const left=incoming.get(next)!-1;
      incoming.set(next,left);
      if(!left)queue.push(next);
    }
  }
  // A cycle or a dependency on one has no reliable projected date.
  for(const [id,count] of incoming)if(count)finish.delete(id);
  return finish;
}

export function planEffects(rows:Task[],changes:Change[],links:Link[],downstream:number[]){
  const edits=new Map(changes.map(c=>[c.next.id,c.next]));
  const after=rows.map(t=>edits.get(t.id)??t);
  const old=project(rows,links), current=project(after,links);
  const affected=new Set([...edits.keys(),...downstream]);
  const delays:{task:Task;from:string;to:string;days:number;forecast:boolean}[]=[];
  let missingDates=changes.filter(c=>!c.prior && !c.next.end).length;
  for(const prior of rows){
    if(!affected.has(prior.id))continue;
    const task=edits.get(prior.id)??prior;
    if(!active(task))continue;
    const from=old.get(task.id),to=current.get(task.id);
    const direct=day(task.end)-day(prior.end);
    if(from===undefined || to===undefined)missingDates++;
    if(from!==undefined && to!==undefined && to>from && (to>day(task.end) || !(direct>0))){
      delays.push({task,from:iso(from),to:iso(to),days:to-from,forecast:true});
    }else if(direct>0){
      delays.push({task,from:prior.end,to:task.end,days:direct,forecast:false});
    }
  }
  const missingHours=changes.filter(({next})=>active(next) && !hours(next.effort)).length;
  return {delays:delays.sort((a,b)=>b.days-a.days),missingDates,missingHours};
}
