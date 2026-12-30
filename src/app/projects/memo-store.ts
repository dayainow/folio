import type {Memo, MemoAction} from "./change-memos";
import {iso} from "./model";
import {record, timestamp, validId} from "./project-integrity";

function validFollowup(on:unknown,owner:unknown){
  return typeof on==="string" && /^\d{4}-\d{2}-\d{2}$/.test(on) && Number.isFinite(Date.parse(on)) &&
    new Date(on).toISOString().slice(0,10)===on && typeof owner==="string" && owner.length<=100;
}

export function validMemos(value:unknown):value is Memo[]{
  return Array.isArray(value) && value.every((m,i)=>record(m) && m.id===i+1 &&
    validId(m.version) && m.version>0 && timestamp(m.at) &&
    typeof m.text==="string" && m.text.trim().length>0 && m.text.length<=120 &&
    (m.followup===undefined || (m.status==="open" && record(m.followup) && validFollowup(m.followup.on,m.followup.owner))) &&
    (m.status==="linked"?validId(m.taskId):(m.status==="closed" || m.status==="open") && m.taskId===undefined));
}

export function editMemos(items:Memo[],action:MemoAction,en:boolean):Memo[]{
  const same=(s:string)=>s.trim().replace(/\s+/g," ").toLowerCase();
  const duplicate=(text:string)=>items.some(m=>m.status==="open" && same(m.text)===same(text));
  const repeated=en?"This note is already open.":"같은 메모가 이미 미결 목록에 있습니다.";
  const invalid=en?"Check the note and try again.":"메모를 다시 확인하세요.";
  if(action.action==="batch"){
    if(!action.texts.length || action.texts.length>100)throw Error(invalid);
    // Commit the completed array once, so undo and storage failures apply to the whole selection.
    return action.texts.reduce((next,text)=>editMemos(next,{action:"add",text},en),items);
  }
  if(action.action==="add" || action.action==="add-linked"){
    const text=action.text.trim();
    if(!text || text.length>120 || /[\r\n]/.test(text))throw Error(invalid);
    if(duplicate(text))throw Error(repeated);
    const entry={id:items.length+1,text,version:1,at:new Date().toISOString()};
    if(action.action==="add-linked"){
      if(!validId(action.taskId))throw Error(invalid);
      if(items.some(m=>m.status==="linked" && m.taskId===action.taskId && same(m.text)===same(text)))
        throw Error(en?"Already linked to this task.":"이미 해당 업무에 연결한 메모입니다.");
      return [...items,{...entry,status:"linked",taskId:action.taskId}];
    }
    return [...items,{...entry,status:"open"}];
  }
  const m=items.find(item=>item.id===action.id);
  if(!m || m.version!==action.version || (m.status==="open")===(action.action==="reopen"))throw Error(invalid);
  if(action.action==="reopen" && duplicate(m.text))throw Error(repeated);
  if(action.action==="followup"){
    const {on,owner}=action;
    if(on===""?owner!=="":!validFollowup(on,owner) || on<iso(new Date()))throw Error(invalid);
    const updated={...m,version:m.version+1};
    if(on)updated.followup={on,owner};
    else delete updated.followup;
    return items.map(item=>item.id===m.id?updated:item);
  }
  const next:Memo={...m,version:m.version+1,status:action.action==="link"?"linked":action.action==="close"?"closed":"open"};
  delete next.followup;
  if(action.action==="link")next.taskId=action.taskId;
  else delete next.taskId;
  return items.map(item=>item.id===m.id?next:item);
}
