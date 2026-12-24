import { PlanHistory,freezePlan,type Event } from "./plan-history";
import type { Baseline } from "./schedule-baseline";
import type { Task } from "./model";

export function PublicHistory({baseline,sample,...props}:{
  tasks:Task[]; project:string; en:boolean; ids?:Record<number,number>; open:(task:Task)=>void;
  baseline?:Baseline|null; sample?:Task[];
}){
  const events=new Map<string,Event>();
  const legacy=new Set<string>();
  for(const task of props.tasks)for(const {at,revision:r,note} of task.decisions??[]){
    if(!r){legacy.add(at.slice(0,10)+" · "+note);continue;}
    const key=JSON.stringify([at,r.source,r.reason]);
    const event:Event=events.get(key)??{at,expected:r.expected,source:r.source,reason:r.reason,changes:[]};
    event.changes.push({id:task.id,before:r.before,after:r.after});
    events.set(key,event);
  }
  const t=(ko:string,en:string)=>props.en?en:ko;
  const origin=baseline?.origin??(!baseline && sample?freezePlan(sample,""):undefined);
  const basis=baseline?.origin?t("첫 기준 저장일","First saved plan"):
    baseline?t("이전 기준에는 날짜만 있습니다. 기준을 교체하면 현재 범위와 공수부터 기록합니다.","Older baseline contains dates only. Replace it to start tracking scope and effort."):
    sample?t("예시 원본 대비","Compared with sample data"):
    t("기준 일정 저장을 누르면 현재 계획부터 비교합니다.","Use Save baseline to start comparing plans.");
  return <PlanHistory {...props} origin={origin} basis={basis} events={[...events.values()]} legacy={[...legacy]}/>;
}
