import { hours, type Task } from "./model";
import { projectedEnds } from "./plan-effects";
import { impact, scheduleNew, type Change, type Line, type Link } from "./replan";

export type OptionsInput = {
  rows: Task[]; lines: Line[]; reviewed: (Change & {same: boolean; error: string})[];
  links: Link[]; members: string[]; today: string; deadline: string; people: number;
};

export function planOptions(input: OptionsInput, postpone?: Set<number>) {
  const {rows,lines,reviewed,links,members,today,deadline,people} = input;
  const parents = new Set(rows.map(task=>task.parent));
  const active = (task: Task) => !parents.has(task.id) && !["Blocked","Done"].includes(task.status);
  const indices = lines.flatMap((line,i) => line.selected && !reviewed[i].same && !reviewed[i].error ? [i] : []);

  function scenario(mode: "keep"|"adjust"|"defer", deferred = new Set<number>()) {
    const included = indices.filter(i=>!deferred.has(i));
    const edits = new Map(included.filter(i=>reviewed[i].prior).map(i=>[reviewed[i].next.id,reviewed[i].next]));
    const existing = rows.map(t=>edits.get(t.id) ?? t);
    // Reserve through the projected finish, including downstream slippage.
    // A missing or uncertain finish must never look like spare time.
    const ends = projectedEnds(existing,links);
    const reserved = existing.map(t=>({...t,end:ends.get(t.id) ?? ""}));
    for (const i of included) {
      const {prior,next} = reviewed[i];
      if (!prior && (next.start || next.end)) reserved.push(next);
    }
    const base = lines.map((line,i)=>deferred.has(i)?{...line,selected:false,deferred:true}:line);
    // Only offer a handoff for an unstarted edit with fixed, reliable dates.
    // An explicit owner in the request takes precedence over our suggestion.
    const handoffs = new Map<number,string>();
    const collisions = new Set<number>();
    for (const i of included) {
      const {prior,next} = reviewed[i];
      if (!prior || !active(next) || !next.owner || !next.start || !next.end || next.end<today) continue;
      const overlaps = (task:Task) => task.id!==next.id && active(task) &&
        task.start && task.end && task.start<=next.end && task.end>=next.start;
      if (!reserved.some(t=>t.owner===next.owner && overlaps(t))) continue;
      collisions.add(i);
      if (mode!=="adjust" || lines[i].owner || prior.status!=="Backlog" || prior.progress ||
          !hours(next.effort) || next.start<today || next.end>deadline || ends.get(next.id)!==next.end) continue;
      const available = new Set(members);
      available.delete(next.owner);
      for (const task of reserved) {
        if (!active(task))continue;
        if (!task.end || (!task.start && task.end>=next.start) || overlaps(task)) available.delete(task.owner);
      }
      const candidate = [...available].find(Boolean);
      if (!candidate) continue;
      const row = reserved.find(t=>t.id===next.id)!;
      row.owner=candidate;
      handoffs.set(i,candidate);
      collisions.delete(i);
      base[i]={...base[i],owner:candidate};
    }
    const proposed = scheduleNew(reserved,base,today,deadline,members,mode==="adjust"?"compare":false);
    const changes = included.map(i=>{
      const c=reviewed[i], line=proposed[i];
      if (handoffs.has(i))return {...c,next:{...c.next,owner:line.owner}};
      return line===lines[i] ? c : {...c,next:{...c.next,owner:line.owner,start:line.start,end:line.end}};
    });
    const scope = [...reserved.filter(t=>rowsById.has(t.id)),...changes.filter(c=>!c.prior).map(c=>c.next)].filter(active);
    const totals = impact(rows,changes,links,today,deadline,people);
    const finish = scope.reduce((end,t)=>t.end>end?t.end:end,"");
    const missing = scope.filter(t=>!t.end || !hours(t.effort) || !t.owner).length;
    const late = scope.filter(t=>t.end>deadline).length;
    const updates = indices.flatMap(i=>proposed[i]===lines[i]?[]:[{
      index:i,title:reviewed[i].next.title,oldOwner:reviewed[i].next.owner,line:proposed[i],
      start:proposed[i].start||reviewed[i].next.start,end:proposed[i].end||reviewed[i].next.end,
    }]);
    return {mode,lines:proposed,updates,finish,late,missing,collisions:collisions.size,remaining:totals.remaining,
      overloaded:totals.overload.length,days:totals.workdays,available:totals.available};
  }
  const rowsById = new Set(rows.map(t=>t.id));
  const keep = scenario("keep");
  const adjust = scenario("adjust");
  const late = indices.find(i=>keep.lines[i].end>deadline && !reviewed[i].prior);
  const candidate = late ?? indices.find(i=>!reviewed[i].prior) ??
    indices.find(i=>reviewed[i].next.end>(reviewed[i].prior?.end??"")) ?? indices[0];
  const deferred = new Set(indices.filter(i=>postpone ? postpone.has(i) : i===candidate));
  const defer = scenario("defer",deferred);
  return {keep,adjust,defer,deferred,indices};
}
