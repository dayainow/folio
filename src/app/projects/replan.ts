import { hours, type Task } from "./model";

export type Line = {
  target:string; title:string; owner:string; start:string; end:string;
  estimate:string; output:string; hold:boolean; selected:boolean; deferred?:boolean;
};
export type Plan = {memo?:{id:number; version:number}; deadline:string; people:number; reason:string; source:string; lines:Line[]};
export type Revision = Plan & {id:number; token:string; author:string; status:"pending"|"approved"|"rejected"; at:string; reviewer?:string; reply?:string};
export type Link = {from:number; to:number};
export type Change = {prior?:Task; next:Task; output:string; hold:boolean};
export const blank = ():Line => ({target:"+",title:"",owner:"",start:"",end:"",estimate:"",output:"",hold:false,selected:true});

export function parseLines(text:string) {
  const rows=text.replace(/^\uFEFF/,"").split(/\r?\n/).filter(s=>s.trim());
  if (!rows.length || rows.length>101 || text.length>60000) throw Error("format");
  const result:Line[]=[];
  const aliases=[
    /^(대상|번호|업무번호|target|id|task id)$/i,/^(업무명|제목|title|task name)$/i,
    /^(담당자|owner|assignee)$/i,/^(시작일|start|start date)$/i,/^(종료일|end|end date)$/i,
    /^(시간|예상시간|공수\(시간\)|hours)$/i,/^(산출물|deliverable)$/i,/^(조치|action)$/i,
  ];
  let columns:number[]|undefined;
  for (const row of rows) {
    const parts=row.split(row.includes("\t")?"\t":"|").map(v=>v.trim());
    if (!result.length && !columns && parts.length>1 && parts.some(value=>aliases[0].test(value)) && (aliases[0].test(parts[0]) || parts.some(value=>aliases.slice(1).some(pattern=>pattern.test(value))))) {
      columns=parts.map(value=>aliases.findIndex(pattern=>pattern.test(value)));
      if(columns.includes(-1) || new Set(columns).size!==columns.length) throw Error("header");
      continue;
    }
    if (parts.length>8 || (columns && parts.length>columns.length)) throw Error("format");
    const fields=columns?aliases.map((_,i)=>parts[columns!.indexOf(i)]??""):parts;
    if (/^-?\d+$/.test(fields[0])) fields[0]="#"+fields[0];
    if (fields.length===1) {
      const match=fields[0].match(/^(보류|삭제|제외|hold|remove)\s+(.+)$/i);
      result.push(match ? {...blank(),target:match[2],hold:true} :
        {...blank(),title:fields[0].replace(/^(신규|추가|add|new|\+)\s+/i,""),selected:/^(신규|추가|add|new|\+)\s+/i.test(fields[0])});
      continue;
    }
    const [target,title,owner="",start="",end="",estimate="",output="",action=""]=fields;
    if (!target || (/^(신규|add)$/i.test(action) && target!=="+") || (action && !/^(보류|삭제|제외|hold|remove|수정|변경|신규|add|edit)$/i.test(action))) throw Error("format");
    result.push({target,title,owner,start,end,estimate,output,hold:/^(보류|삭제|제외|hold|remove)$/i.test(action),selected:true});
  }
  if (!result.length || result.length>100) throw Error("format");
  return result;
}

const dateOK=(s:string)=>!s || (/^\d{4}-\d\d-\d\d$/.test(s) && s>="0100-01-01" && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s);
export function review(rows:Task[], lines:Line[], en:boolean, owners?:string[], sharedIds?:Record<number,number>) {
  const parents=new Set(rows.map(r=>r.parent));
  const floor=rows.reduce((n,r)=>Math.min(n,r.id),0);
  const seen=new Set<number>(), names=new Set<string>();
  const say=(ko:string,eng:string)=>en?eng:ko;
  return lines.map((line,i)=>{
    const key=line.target.trim();
    const candidates=key==="+" ? [] : rows.filter(t=>key==="#"+(sharedIds?.[t.id]??t.id) || key===t.title);
    const prior=candidates[0];
    const title=line.title.trim() || prior?.title || "";
    const owner=line.owner.trim() || prior?.owner || "";
    const start=line.start.trim() || prior?.start || "", end=line.end.trim() || prior?.end || "";
    const output=line.output.trim();
    const minutes=Math.round(Number(line.estimate)*60);
    const effort=line.estimate ? "PT"+Math.floor(minutes/60)+"H"+minutes%60+"M" : prior?.effort || "";
    const next:Task={...(prior ?? {id:floor-i-1,parent:null,kind:"Task",status:"Backlog",version:0,progress:0,description:""}),
      title,owner,start,end,effort,...(line.hold && {status:"Blocked"})};
    let error="";
    if (key!=="+" && candidates.length!==1) error=say("한 업무의 #번호를 지정하세요.","Choose one task by #ID.");
    else if (line.hold && !prior) error=say("기존 업무만 보류할 수 있습니다.","Only existing tasks can be put on hold.");
    else if (prior && (parents.has(prior.id) || ["Done","Review"].includes(prior.status))) error=say("상위·검토·완료 업무는 보호됩니다.","Parent, review and completed tasks are protected.");
    else if (prior && seen.has(prior.id)) error=say("같은 업무를 두 번 선택했습니다.","Task selected twice.");
    else if (!title || names.has(title) || rows.some(t=>t.id!==prior?.id && t.title===title)) error=say("업무명이 없거나 중복됩니다.","Missing or duplicate title.");
    else if (owner && owner!==prior?.owner && owners && !owners.includes(owner)) error=say("활성 팀원만 배정할 수 있습니다.","Choose an active team member.");
    else if (!dateOK(start) || !dateOK(end) || (start && end && start>end) || (prior?.kind==="Milestone" && start!==end)) error=say("시작일과 종료일을 확인하세요.","Check dates.");
    else if (line.estimate && (!/^\d{1,4}(\.\d{1,2})?$/.test(line.estimate) || minutes<=0)) error=say("예상 시간을 양수로 입력하세요.","Enter positive hours.");
    else if (title.length>200 || output.length>300 || owner.length>100) error=say("업무명 200자, 산출물 300자, 담당자 100자 이내로 입력하세요.","Title, deliverable and owner limits are 200, 300 and 100 characters.");
    const same=!!prior && !output && title===prior.title && owner===prior.owner && start===prior.start && end===prior.end &&
      (!line.estimate || minutes===Math.round(hours(prior.effort)*60)) && next.status===prior.status;
    if (line.selected && !error && !same) {
      if (prior) seen.add(prior.id);
      names.add(title);
    }
    return {prior,next,output,hold:line.hold,same,error};
  });
}

export function impact(rows:Task[], changes:Change[], links:Link[], today:string, deadline:string, people:number) {
  const edits=new Map(changes.filter(c=>c.prior).map(c=>[c.prior!.id,c.next]));
  const lookup=new Map(rows.map(t=>[t.id,edits.get(t.id) ?? t]));
  const parents=new Set(rows.map(t=>t.parent));
  const tasks=[...lookup.values(),...changes.filter(c=>!c.prior).map(c=>c.next)];
  const scope=tasks.filter(t=>!parents.has(t.id) && !["Blocked","Done"].includes(t.status));
  const pending=scope.filter(t=>!t.end || !hours(t.effort));
  const finish=scope.reduce((d,t)=>d>t.end?d:t.end,"");
  const remaining=scope.reduce((n,t)=>n+hours(t.effort)*(100-t.progress)/100,0);
  const downstream=new Set<number>();
  const affected=new Set(edits.keys());
  const queue=[...affected];
  const outgoing=new Map<number,number[]>();
  for (const {from,to} of links) outgoing.set(from,[...outgoing.get(from)??[],to]);
  for (const id of queue) for(const to of outgoing.get(id)??[]) if(!affected.has(to)) {
    downstream.add(to); affected.add(to); queue.push(to);
  }
  const conflicts=links.filter(({from,to})=>{
    const a=lookup.get(from),b=lookup.get(to);
    return (affected.has(from)||affected.has(to)) && a && b && a.status!=="Done" && b.status!=="Done" &&
      (a.status==="Blocked" || !a.end || !b.start || a.end>=b.start);
  });
  const days=Math.max(0,Math.round((Date.parse(deadline)-Date.parse(today))/86400000)+1);
  const weeks=Math.floor(days/7);
  let available=weeks*5;
  for(let n=weeks*7;n<days;n++) if (![0,6].includes(new Date(Date.parse(today)+86400000*n).getUTCDay())) available++;
  const needed=available ? Math.ceil(remaining/(8*available)) : remaining ? null : 0;
  const workdays=people>0?Math.ceil(remaining/(people*8)):null;
  const byOwner=new Map<string,number>();
  for(const t of scope) byOwner.set(t.owner,(byOwner.get(t.owner)??0)+hours(t.effort)*(100-t.progress)/100);
  const overload=[...byOwner].filter(([owner,h])=>owner && h>available*8);
  return {finish,remaining,needed,available,workdays,pending,conflicts,downstream:[...downstream],overload,
    held:tasks.filter(t=>t.status==="Blocked").length,unassigned:scope.filter(t=>!t.owner).length,
    beyond:scope.filter(t=>t.end>deadline).length};
}

// Schedule only new, undated work. Existing dates are reservations, not free capacity.
export function scheduleNew(rows:Task[], lines:Line[], today:string, deadline:string, members:string[], fit:boolean | "compare") {
  const calendars=new Map<string,string>();
  const parents=new Set(rows.map(t=>t.parent));
  const advance=(date:string,n:number)=>{
    const d=new Date(date);
    d.setUTCDate(d.getUTCDate()+n);
    if (d.getUTCDay()===6) d.setUTCDate(d.getUTCDate()+2);
    if (d.getUTCDay()===0) d.setUTCDate(d.getUTCDate()+1);
    return d.getUTCFullYear()>9999?"":d.toISOString().slice(0,10);
  };
  for(const name of members) if(name) calendars.set(name,advance(today,0));
  for(const row of rows) {
    if(!row.owner || parents.has(row.id) || row.status==="Done" || row.status==="Blocked" || !calendars.has(row.owner))continue;
    const free=calendars.get(row.owner);
    if(!row.end || !free) calendars.set(row.owner,"");
    else if(row.end>=free) calendars.set(row.owner,advance(row.end,1));
  }
  return lines.map(line=>{
    if (!line.selected || line.target.trim()!=="+" || line.start || line.end || line.hold ||
        !/^\d{1,4}(\.\d{1,2})?$/.test(line.estimate) || !Number(line.estimate)) return line;
    const candidates=[...calendars].filter(([owner,free])=>free && (fit || owner===line.owner))
      .sort((a,b)=>a[1].localeCompare(b[1]) || Number(b[0]===line.owner)-Number(a[0]===line.owner));
    if(!candidates.length)return line;
    const finish=(start:string)=>{
      let end=start;
      for(let i=1;i<Math.ceil(Number(line.estimate)/8) && end;i++)end=advance(end,1);
      return end;
    };
    let [owner,start]=candidates[0];
    let end=finish(start);
    if(fit==="compare"){
      // Keep the named owner if they fit. If no one fits, retain the
      // original owner's late date instead of hiding it as undated.
      const current=candidates.find(([name])=>name===line.owner);
      const ownEnd=current && finish(current[1]);
      if(current && ownEnd && (ownEnd<=deadline || !end || end>deadline)){
        [owner,start]=current;
        end=ownEnd;
      }else if(end>deadline)return line;
    }
    if (!end || (fit===true && end>deadline)) return line;
    calendars.set(owner,advance(end,1));
    return {...line,owner,start,end};
  });
}
