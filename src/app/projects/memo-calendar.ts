import type {Memo} from "./change-memos";

// Keep undated notes in the list. Scheduled notes return on the chosen
// calendar day and stay visible until someone handles or reschedules them.
export function memoCalendar(memos:Memo[],submitted:Set<number|undefined>,today:string){
  const current:Memo[]=[],future:Memo[]=[];
  for(const memo of memos){
    if(memo.status!=="open" || submitted.has(memo.id))continue;
    if(memo.followup && memo.followup.on>today)future.push(memo);
    else current.push(memo);
  }
  return {current,future};
}
export function orderFollowups(a:Memo,b:Memo){
  const first=a.followup?.on??"",second=b.followup?.on??"";
  if(!first || !second)return Number(!!second)-Number(!!first);
  return first.localeCompare(second);
}
