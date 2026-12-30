import { useState } from "react";
import { planOptions, type OptionsInput } from "./plan-options";
import type { Line } from "./replan";
import "./plan-options.css";

type Props = OptionsInput & {en?:boolean; change:(next:Line[])=>void};
type Option = ReturnType<typeof planOptions>["keep"];

export function PlanOptions(props:Props) {
  const [open,show]=useState(false);
  const [undo,remember]=useState<{before:Line[];after:Line[]}>();
  const {en,lines,change}=props;
  function apply(next:Line[]){
    remember({before:lines,after:next});
    change(next);
    show(false);
  }
  return <section className="rpOptions">
    {lines.some((l,i)=>l.selected && !props.reviewed[i].same) && <button type="button" className="rpOptionsToggle" aria-expanded={open} onClick={()=>show(!open)}>
      {open ? (en?"Close comparison":"비교 접기") : (en?"Compare schedule options":"일정 대안 비교")}
    </button>}
    {undo && undo.after===lines && <div className="rpActions">
      <span role="status">{en?"Draft updated. Review before submitting.":"작성 중인 변경안에만 적용했습니다."}</span>
      <button type="button" onClick={()=>{change(undo.before); remember(undefined);}}>
        {en?"Undo suggestion":"적용 취소"}
      </button>
    </div>}
    {open && <Comparison {...props} apply={apply}/>}
  </section>;
}

function Comparison({en,apply,...input}:Props & {apply:(next:Line[])=>void}){
  const t=(ko:string,english:string)=>en?english:ko;
  const [expanded,expand]=useState<Option["mode"]>();
  const [selection,pick]=useState<{lines:Line[];ids:Set<number>}>();
  const {keep,adjust,defer,indices,deferred}=planOptions(input,selection?.lines===input.lines?selection.ids:undefined);
  const same=adjust.lines.every((line,i)=>line.owner===keep.lines[i].owner && line.start===keep.lines[i].start && line.end===keep.lines[i].end);
  const title={keep:t("담당자 유지","Keep owners"),adjust:t("담당자 조정","Adjust owners"),defer:t("일부 변경 연기","Defer changes")};
  const owner=(name:string)=>name||t("미배정","Unassigned");
  function option(result:Option) {
    const {mode,updates,finish,remaining,late,missing,overloaded,days,available}=result;
    const duplicate=mode==="adjust" && same;
    const postponed=mode==="defer";
    const enabled=updates.length>0 && !duplicate && (!postponed || deferred.size>0);
    const note=duplicate?t("현재 조건에서 다른 배정안을 찾지 못했습니다.","No alternative assignment fits."):
      mode==="keep" && !enabled?t("현재 변경안과 같습니다.","Same as the current draft."):"";
    return <article key={mode} data-option={mode} data-expanded={expanded===mode}>
      <h4>{title[mode]}</h4>
      <button type="button" className="rpOptionToggle" aria-expanded={expanded===mode}
        onClick={()=>expand(expanded===mode?undefined:mode)}>
        {title[mode]}<span>{expanded===mode?t("접기","Hide"):t("상세","Details")}</span>
      </button>
      <b>{t("예상 종료 ","Finish ")}{finish||"—"}</b>
      <div className="rpOptionNumbers">
        <span className={late?"rpIssue":""}>{t("납기 초과 ","Past target ")}{late}</span>
        <span>{t("미정 ","Unknown ")}{missing}</span>
        {result.collisions>0 && <span className="rpIssue">{t("담당 겹침 ","Overlapping edits ")}{result.collisions}</span>}
        <span>{t("과부하 ","Overloaded ")}{overloaded}{t("명","")}</span>
      </div>
      <small>{t("잔여 ","Remaining ")}{Number(remaining.toFixed(2))}h · {days??"—"}{t(" 근무일"," workdays")}
        {days!==null && days>available && <b className="rpIssue"> · {days-available}{t("일 부족","d short")}</b>}</small>
      <div className="rpOptionDetail">
      {postponed && <details className="rpDefer">
        <summary>{t("미룰 변경 선택","Choose changes to defer")} · {deferred.size}</summary>
        {indices.map(i=><label key={i}>
          <input type="checkbox" checked={deferred.has(i)} onChange={e=>{
            const ids=new Set(deferred);
            if(e.target.checked)ids.add(i);else ids.delete(i);
            pick({lines:input.lines,ids});
          }}/>{input.reviewed[i].next.title}
        </label>)}
      </details>}
      {note && <small>{note}</small>}
      {enabled && <>
        <div className="rpOptionList">{updates.map(({index,title,oldOwner,line,start,end})=>
          <div key={index}>
            <b>{title}</b>
            <small>{!line.selected?t("이번 반영에서 제외","Deferred"):
              (oldOwner!==line.owner ? owner(oldOwner)+" → ":"")+owner(line.owner)+" · "+start+(start===end?"":" – "+end)}</small>
          </div>)}
        </div>
        <button type="button" aria-label={title[mode]+t(" 적용"," · Apply")} onClick={()=>apply(result.lines)}>
          {t("변경안에 적용","Apply to draft")}
        </button>
      </>}
      </div>
    </article>;
  }
  return <div className="rpOptionBody">
    <b>{t("목표 납기 ","Target ")}{input.deadline} · {input.people}{t("명"," people")} · {keep.available}{t(" 근무일 남음"," workdays available")}</b>
    <div className="rpOptionGrid">{[keep,adjust,defer].map(option)}</div>
    <small>{t("날짜가 없는 신규 업무는 공수로 계산합니다. 기존 업무는 시작 전이고 일정이 겹칠 때만 담당자 변경을 제안합니다.",
      "Estimates schedule undated new work. Only unstarted edits with overlapping dates qualify for handoff.")}</small>
    <small>{t("예상 종료는 계산 가능한 전체 업무 기준입니다. 담당자·공수·종료일 중 하나라도 없으면 미정으로 셉니다.",
      "Finish covers all predictable tasks. Unknown means missing owner, estimate or finish.")}</small>
  </div>;
}
