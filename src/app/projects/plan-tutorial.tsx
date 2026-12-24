import {useEffect,useRef,useState} from "react";
import {blank,review} from "./replan";
import {hours,type Task} from "./model";
import "./replan.css";

type GuideProps={en?:boolean;team?:boolean;admin?:boolean};
export function PlanTutorial(props:GuideProps){
  const [visible,setVisible]=useState(false);
  return <>
    <button type="button" className="rpLearn" title={props.en?"Tutorial":"튜토리얼"} aria-haspopup="dialog" onClick={()=>setVisible(true)}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="10" cy="10" r="8.5"/><path d="M8 6.4v7.2l5.6-3.6z" fill="currentColor" stroke="none"/></svg>
      {props.en?"Tutorial":"튜토리얼"}
    </button>
    {visible && <Practice {...props} close={()=>setVisible(false)}/>}
  </>;
}

// Only synthetic tasks and local component state. No project or persistence callbacks.
function Practice({en,team,admin,close}:GuideProps & {close:()=>void}){
  const t=(ko:string,english:string)=>en?english:ko;
  const ref=useRef<HTMLDialogElement>(null);
  const heading=useRef<HTMLHeadingElement>(null);
  const [edit,setEdit]=useState(false);
  const [step,setStep]=useState(0);
  const [note,setNote]=useState("");
  const [estimate,setEstimate]=useState("");
  const [hint,setHint]=useState("");
  useEffect(()=>{
    const dialog=ref.current!;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  useEffect(()=>{
    heading.current?.focus({preventScroll:true});
    ref.current?.querySelector(".rpBody")?.scrollTo(0,0);
  },[step,edit]);
  function start(existing:boolean){
    setEdit(existing);setStep(0);setNote("");setEstimate("");setHint("");
  }
  const example=t("모바일 로그인 검수","Check mobile sign-in");
  const reason=t("태블릿 검수 추가","Include tablet testing");
  const task:Task={id:24,parent:null,title:example,owner:t("지우","Sam"),status:"Backlog",
    effort:"PT8H",start:"",end:"",version:1,kind:"Task",description:"",progress:0};
  const line={...blank(),target:edit?"#24":"+",title:edit?"":note.trim(),estimate:edit?estimate:""};
  const result=review(edit?[task]:[],[line],!!en)[0];
  const total=hours(result.next.effort);
  const ready=step===3;
  function next(){
    if(step===0 && !note.trim())return setHint(t("한 줄을 입력하거나 예시를 사용하세요.","Type a line or use the example."));
    if(step===1 && edit && total!==12)return setHint(t("추가한 4시간을 기존 8시간에 더해 12를 입력하세요.","Add 4 hours to the existing 8. Enter 12."));
    if(result.error)return setHint(result.error);
    setHint("");setStep(step+1);
  }
  const titles=edit?[t("기존 업무를 선택했어요","An existing task is selected"),t("새 합계를 입력하세요","Enter the new total"),t("달라진 값만 확인하세요","Check the difference"),t("업무 수는 그대로예요","Still one task")]:
    [t("업무 이름 한 줄로 시작하세요","Start with a task title"),t("모르는 값은 비워 두세요","Leave unknowns blank"),t("추가할 업무를 확인하세요","Review the new task"),t("새 업무 한 건을 연습했어요","You practiced adding a task")];
  const finalAction=team?(admin?"승인하고 팀에 반영":"승인 요청"):t("선택한 변경을 초안에 반영","Apply to local draft");
  return <dialog ref={ref} className="rp rpPractice" aria-label={t("기획 변경 튜토리얼","Plan tutorial")}
    onCancel={e=>{e.stopPropagation();e.preventDefault();close();}} onKeyDown={e=>e.stopPropagation()}>
    <header className="rpHead"><strong>{t("기획 변경 튜토리얼","Plan tutorial")}</strong>
      <button type="button" onClick={close}>{t("닫기","Close")}</button></header>
    <div className="rpBody">
      <small>{t("연습 전용 · 실제 업무에 저장되지 않습니다.","Practice only · No project changes are saved.")}</small>
      <div className="rpTabs rpActions" role="group" aria-label={t("연습 선택","Practice mode")}>
        <button type="button" aria-pressed={!edit} onClick={()=>edit&&start(false)}>{t("새 업무 추가","Add a task")}</button>
        <button type="button" aria-pressed={edit} onClick={()=>!edit&&start(true)}>{t("기존 업무 수정","Edit a task")}</button>
      </div>
      <div className="rpTrack" aria-hidden="true">{[0,1,2].map(i=><i key={i} data-on={i<=step}/>)}</div>
      <h2 ref={heading} tabIndex={-1}><small>{ready?t("완료","Done"):(step+1)+" / 3"}</small> {titles[step]}</h2>
      {step===0 && <>
        <p>{edit?t("기존 8시간에 4시간을 더하는 상황입니다. 실제 화면에서는 ‘무엇을 바꾸나요?’에서 해당 업무를 고르세요.","Add 4 hours to an 8-hour task. In the app, choose it under What is changing?"):t("전화로 새 요청이 왔어요. 확정되면 ‘다음’, 아직 논의 중이면 실제 화면에서 ‘메모로 저장’을 누르세요.","Imagine a request by phone. Choose Next if confirmed. In the app, choose Save as note if undecided.")}</p>
        {edit && <b>#24 · {example} · 8h</b>}
        <label>{edit?t("변경 이유","Reason for change"):t("새 업무 이름","New task title")}
          <input maxLength={120} value={note} placeholder={edit?reason:example} onChange={e=>{setNote(e.target.value);setHint("");}} onKeyDown={e=>{if(e.key==="Enter"&&!e.nativeEvent.isComposing){e.preventDefault();next();}}}/></label>
        <div><button type="button" onClick={()=>{setNote(edit?reason:example);setHint("");}}>{t("예시 채우기","Use example")}</button></div>
      </>}
      {step===1 && edit && <>
        <p>{t("바뀐 시간만 입력합니다. 담당자와 일정은 그대로 유지됩니다.","Change only the hours. The owner and dates stay the same.")}</p>
        <label>{t("시간","Hours")}<input inputMode="decimal" value={estimate} placeholder="8" maxLength={7} onChange={e=>{setEstimate(e.target.value);setHint("");}} onKeyDown={e=>{if(e.key==="Enter"&&!e.nativeEvent.isComposing){e.preventDefault();next();}}}/></label>
      </>}
      {step===1 && !edit && <p>{t("출처와 사유는 자동으로 채워집니다. 담당자와 날짜가 아직 정해지지 않았다면 바로 최종 검토로 넘어가세요.","Source and reason are filled in. If the owner and dates are unknown, go straight to review.")}</p>}
      {step>0 && <section className="rpRow">
        <b>{edit?"#24 · ":""}{result.next.title}</b>
        {edit?<><span>{task.owner} · {t("시간","Hours")} 8h → {total}h {total===12 && "(+4h)"}</span><small>{note}</small></>:
          <span>{t("미배정 · 일정 미정 · 공수 미정","Unassigned · No dates or hours yet")}</span>}
      </section>}
      {step===2 && <p>{t("실제 화면의 마지막 버튼은 ‘","The final action in the app is “")}{finalAction}{t("’입니다. 여기서는 연습 결과만 확인합니다.","”. Here, you only see a practice result.")}</p>}
      {ready && <>
        <p>{team?(admin?"관리자가 승인하면 팀 업무에 반영됩니다.":"실제 변경안은 관리자 승인 후 팀에 반영됩니다."):t("실제 변경은 내 초안에 저장됩니다. 팀 공유는 별도입니다.","Real changes go to your draft. Sharing is separate.")}</p>
        <strong>{t("실제 화면 경로","In the app")}</strong>
        <p>WBS → {t("기획 변경 → 한 건","Revise plan → One change")}</p>
        <small>{t("실제 입력은 창을 닫아도 같은 탭에서 이어 쓸 수 있어요.","Reopen the plan dialog in this tab to resume your draft.")}</small>
        <small>{t("변경이 없는 날은 입력하지 않아도 됩니다.","No change? No entry needed.")}</small>
      </>}
      {hint && <p role="alert">{hint}</p>}
    </div>
    <footer className="rpActions">
      {ready?<><button type="button" onClick={()=>start(!edit)}>{edit?t("새 업무 연습","Practice adding"):t("기존 업무 연습","Practice editing")}</button><button type="button" className="wpPrimary" onClick={close}>{t("마치기","Finish")}</button></>:
        <><button type="button" onClick={()=>{if(step){setStep(step-1);setHint("");}else close();}}>{step?t("이전","Back"):t("건너뛰기","Skip")}</button>
        <button type="button" className="wpPrimary" onClick={next}>{step===0?t("다음","Next"):step===1?t("최종 검토","Review changes"):t("연습 결과 보기","Show result")}</button></>}
    </footer>
  </dialog>;
}
