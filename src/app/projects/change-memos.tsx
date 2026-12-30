import {RelatedTasks} from "./memo-related";
import {MemoFollowup} from "./memo-followup";
import {orderFollowups} from "./memo-calendar";
import {useRef,useState} from "react";
import type {Task} from "./model";
import type {Revision} from "./replan";

export type Memo = {
  id:number; version:number; text:string; at:string; author?:string; by?:string;
  followup?:{on:string;owner:string};
  status:"open"|"linked"|"closed"; taskId?:number;
};
export function LinkedMemos({memos,taskId,en=false}:{memos?:Memo[];taskId:number;en?:boolean}) {
  const linked=memos?.filter(m=>m.status==="linked" && m.taskId===taskId);
  if(!linked?.length)return null;
  return <details className="taskMemos" key={taskId}>
    <summary>{en?"Linked notes":"연결 메모"} · {linked.length}</summary>
    <ul>{linked.reverse().map(m=><li key={m.id}>
      <div>{m.text}</div>
      <span>{[m.author,new Date(m.at).toLocaleDateString(en?"en-US":"ko-KR")].filter(Boolean).join(" · ")}</span>
    </li>)}</ul>
  </details>;
}

export type MemoAction =
  | {action:"add"; text:string}
  | {action:"add-linked"; text:string; taskId:number; taskVersion:number}
  | {action:"batch"; texts:string[]}
  | ({id:number; version:number} & ({action:"link"; taskId:number; taskVersion?:number}|{action:"close"|"reopen"}|{action:"followup";on:string;owner:string}));

type Props = {
  today:string;owners:string[];team?:boolean;inline?:boolean; memos:Memo[]; rows:Task[]; revisions:Revision[]; en?:boolean; number:(id:number)=>number;
  change:(action:MemoAction)=>Promise<boolean>; reviewMemo:(memo:Memo,target?:string)=>void; open:(task:Task)=>void;
};

const normalized = (s:string)=>s.trim().replace(/\s+/g," ").toLowerCase();

export function MemoList({today,owners,team,inline,memos,rows,revisions,en,number,change,reviewMemo,open}:Props){
  const t=(ko:string,english:string)=>en?english:ko;
  const list=useRef<HTMLElement>(null);
  const [archive,showArchive]=useState(false);
  const [query,search]=useState("");
  const [linking,choose]=useState<number>();
  const [filter,find]=useState("");
  const [limit,more]=useState(6);
  const tasks=new Map(rows.map(task=>[task.id,task]));
  const parents=new Set(rows.map(task=>task.parent));
  const requests=new Map(revisions.filter(r=>r.memo && r.status==="pending").map(r=>[r.memo!.id,r.id]));
  const active=memos.filter(m=>m.status==="open");
  const matches=memos.filter(m=>{
    const task=tasks.get(m.taskId??0);
    return (m.status!=="open")===archive &&
      normalized([m.text,m.author,m.followup?.owner,m.followup?.on,task?.title,task?"#"+number(task.id):""].join(" ")).includes(normalized(query));
  }).reverse();
  if(inline)matches.sort(orderFollowups);
  const term=normalized(filter);
  const candidates=rows.filter(task=>normalized("#"+number(task.id)+" "+task.title).includes(term));
  if(term.startsWith("#"))candidates.sort((a,b)=>Number("#"+number(b.id)===term)-Number("#"+number(a.id)===term));
  function switchList(done:boolean){
    showArchive(done);search("");choose(undefined);more(6);
  }
  return <section ref={list} className="memoList" aria-label={t("변경 메모","Change notes")}>
    {!inline && <div className="rpActions">
      <button aria-pressed={!archive} onClick={()=>switchList(false)}>{t("미결 메모","Open notes")} {active.length}</button>
      <button aria-pressed={archive} onClick={()=>switchList(true)}>{t("처리한 메모","Handled")} {memos.length-active.length}</button>
    </div>}
    {(memos.length>5 || query) && <input type="search" aria-label={t("메모 검색","Search notes")}
      placeholder={t("메모 또는 연결한 업무 검색","Search notes or linked tasks")} value={query}
      onChange={e=>{search(e.target.value);more(6);}}/>}
    {!matches.length && <small>{query?t("검색 결과가 없습니다.","No matches."):archive?t("아직 처리한 메모가 없습니다.","No handled notes yet."):t("남은 메모가 없습니다.","No open notes.")}</small>}
    {matches.slice(0,limit).map(m=>{
      const key={id:m.id,version:m.version};
      const linked=tasks.get(m.taskId??0);
      const pending=requests.get(m.id);
      const exact=rows.filter(task=>normalized(task.title)===normalized(m.text));
      const label=(task:Task)=>"#"+number(task.id)+" · "+task.title;
      const link=async(task:Task)=>{
        if(await change({...key,action:"link",taskId:task.id,taskVersion:task.version})){
          switchList(!inline);
          requestAnimationFrame(()=>list.current?.scrollIntoView({block:"nearest"}));
        }
      };
      return <article key={m.id} className="memoItem">
        <strong>{m.text}</strong>
        <div className="memoMeta"><small>{[m.author,new Date(m.at).toLocaleDateString(en?"en-US":"ko-KR"),m.by&&t(m.by+" 처리","Handled by "+m.by)].filter(Boolean).join(" · ")}</small>
          {!archive && !pending && linking!==m.id && <MemoFollowup key={m.version} memo={m} {...{today,owners,team,en,change}}/>}
        </div>
        {archive?<div className="rpActions">
          {linked?<button className="memoTask" onClick={()=>open(linked)}>{label(linked)}</button>:
            <small>{m.taskId?t("연결한 업무를 찾을 수 없습니다.","Linked task unavailable."):t("변경 없이 확인","Reviewed without changes")}</small>}
          <button onClick={async()=>{if(await change({...key,action:"reopen"}))switchList(false);}}>{t("미결로 되돌리기","Reopen")}</button>
        </div>:pending?<small>{t("승인 대기","Pending approval")} #{pending}</small>:linking===m.id?<>
          <div className="rpActions">
            <input type="search" aria-label={t("기존 업무 찾기","Find a task")} placeholder={t("업무명 또는 #번호 검색","Search by title or #ID")} value={filter} onChange={e=>find(e.target.value)}/>
            <button onClick={()=>choose(undefined)}>{t("취소","Cancel")}</button>
          </div>
          {!candidates.length && <small>{t("일치하는 업무가 없습니다.","No matching tasks.")}</small>}
          <div className="memoMatches">{candidates.slice(0,30).map(task=>{
            const protectedTask=parents.has(task.id) || ["Review","Done"].includes(task.status);
            return <div className="memoMatch" role="group" key={task.id} aria-label={label(task)}>
              <span>{label(task)}</span>
              <div className="rpActions">
                <button type="button" onClick={()=>void link(task)}>{t("메모만 연결","Link only")}</button>
                {protectedTask?<small>{t("상위·검토·완료 업무는 연결만 가능","Parent, review and done tasks are link-only")}</small>:
                  <button type="button" onClick={()=>reviewMemo(m,"#"+number(task.id))}>{t("수정안 작성","Propose edit")}</button>}
              </div>
            </div>;
          })}</div>
          {candidates.length>30 && <small>{t("30건만 표시합니다. 이름이나 번호로 좁혀 보세요.","Showing 30 results. Narrow the search.")}</small>}
        </>:<>
          {exact.length!==1 && <RelatedTasks saved text={m.text} rows={rows} number={number} en={en}
            link={link} edit={task=>reviewMemo(m,"#"+number(task.id))}/>}
          {exact.length===1 && <button className="memoTask" onClick={()=>void link(exact[0])}>{t("같은 이름의 업무에 연결","Link matching task")} · {label(exact[0])}</button>}
          <div className="rpActions">
            <button disabled={!rows.length} onClick={()=>{choose(m.id);find("");
              requestAnimationFrame(()=>{const field=list.current?.querySelector<HTMLInputElement>(".memoItem input");
                field?.focus();field?.scrollIntoView({block:"center"});});
            }}>{t("기존 업무 선택","Choose task")}</button>
            {!exact.length && <button onClick={()=>reviewMemo(m)}>{t("새 업무로 검토","Review as new task")}</button>}
            <button onClick={()=>void change({...key,action:"close"})}>{t("확인 끝","Mark reviewed")}</button>
          </div>
        </>}
      </article>;
    })}
    {matches.length>limit && <button onClick={()=>more(limit+6)}>{t("더 보기","Show more")}</button>}
  </section>;
}
