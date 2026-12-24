import type {Task} from "./model";
import type {Line} from "./replan";

// Keep only the values needed to compare a targeted task, never the full WBS.
export type Point = Pick<Task,"id"|"title"|"owner"|"start"|"end"|"effort"|"status"|"progress"|"version">;
export type PlanDraft = {
  base:string; target:string; note:string; source:string; reason:string; text:string;
  people:number; deadline:string; lines:Line[]; memo?:{id:number;version:number};
  before:[string,Point][]; at:number;
};

function object(value:unknown):value is Record<string,unknown>{
  return !!value && typeof value==="object" && !Array.isArray(value);
}
function strings(value:Record<string,unknown>,keys:string[]){
  return keys.every(key=>typeof value[key]==="string");
}
function valid(value:unknown):value is PlanDraft{
  return object(value) && strings(value,["base","target","note","source","reason","text","deadline"]) &&
    Number.isFinite(value.at) && Number.isFinite(value.people) &&
    (value.memo===undefined || (object(value.memo) && Number.isSafeInteger(value.memo.id) && Number.isSafeInteger(value.memo.version))) &&
    Array.isArray(value.lines) && value.lines.length<=100 && value.lines.every(line=>object(line) &&
      strings(line,["title","target","owner","start","end","estimate","output"]) &&
      typeof line.hold==="boolean" && typeof line.selected==="boolean") &&
    Array.isArray(value.before) && value.before.length<=101 && value.before.every(pair=>Array.isArray(pair) &&
      typeof pair[0]==="string" && object(pair[1]) && strings(pair[1],["title","owner","start","end","effort","status"]) &&
      Number.isSafeInteger(pair[1].id) && Number.isFinite(pair[1].progress) && Number.isSafeInteger(pair[1].version));
}

// If the browser denies storage, reopening in this page still works.
const fallback = new Map<string,PlanDraft|null>();
export function draftKey(scope:string,bulk:boolean){
  return scope+"plan-input:v1:"+(bulk?"table":"one");
}
export function readPlanDraft(key:string):PlanDraft|undefined{
  if(fallback.has(key))return fallback.get(key)??undefined;
  try{
    const value:unknown=JSON.parse(sessionStorage.getItem(key)||"null");
    if(valid(value))return value;
  }catch{ /* An unavailable or corrupt draft must not block the editor. */ }
}
export function writePlanDraft(key:string,input:Omit<PlanDraft,"at">|null){
  const value=input?{...input,at:Date.now()}:null;
  try{
    if(value)sessionStorage.setItem(key,JSON.stringify(value));
    else sessionStorage.removeItem(key);
    fallback.delete(key);
    return true;
  }catch{
    fallback.set(key,value);
    return false;
  }
}

export function taskIndex(rows:Task[],ids?:Record<number,number>){
  const lookup=new Map<string,Point|null>();
  for(const {id,title,owner,start,end,effort,status,progress,version} of rows){
    const point={id,title,owner,start,end,effort,status,progress,version};
    for(const key of new Set(["#"+(ids?.[id]??id),title])){
      lookup.set(key,lookup.has(key)?null:point);
    }
  }
  return lookup;
}

export function captureTargets(keys:string[],lookup:Map<string,Point|null>){
  const items:[string,Point][]=[];
  for(const key of new Set(keys.map(k=>k.trim()))){
    const point=lookup.get(key);
    if(key!=="+" && point)items.push([key,point]);
  }
  return items;
}
export function compareTargets(before:[string,Point][],latest:Map<string,Point|null>){
  return before.flatMap(([key,old])=>{
    const now=latest.get(key);
    const fields=(["title","owner","start","end","effort","status","progress"] as const)
      .filter(k=>now && old[k]!==now[k]);
    if(now && old.id===now.id && old.version===now.version && !fields.length)return [];
    return [{key,old,now,fields}];
  });
}
