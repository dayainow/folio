import { encodeBackup } from "../src/app/projects/project-backup";
import { expect, test, type Page } from "@playwright/test";
import { readFile, mkdtemp, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import JSZip from "jszip";

test.use({locale:"ko-KR"});
const button=(p:Page,name:string)=>p.getByRole("button",{name,exact:true});
async function revise(p:Page) {
  await p.locator("aside nav").getByText("WBS",{exact:true}).click();
  await button(p,"기획 변경").click();
  const d=p.getByRole("dialog",{name:"기획 변경",exact:true});
  await button(p,"여러 건 · 표와 파일").click();
  await d.getByLabel("요청 출처").fill("REQ-17");
  await d.getByLabel("변경 사유").fill("검수 확대");
  await d.locator("input[type=file]").setInputFiles({name:"plan.csv",mimeType:"text/csv",buffer:Buffer.from(
    "대상,업무명,담당자,시작일,종료일,시간,산출물,조치\n#6,검수 범위 변경,준,2027-01-10,2027-01-12,12,검수표,\n+,신규 검수,준,2027-01-13,2027-01-14,8,결과서,\n#7,,,,,,,보류")});
  await button(p,"변경표 읽기").click();
  await expect(d.locator(".rpRow")).toHaveCount(3);
  await expect(d).toContainText("3건 선택");
  await button(p,"신규 선택 해제").click();
  await expect(d).toContainText("2건 선택");
  await d.locator(".rpRow").nth(1).locator("input[type=checkbox]").first().check();
  await button(p,"최종 검토").click();
  await expect(d).toContainText("잔여 공수");
  expect(await d.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await button(p,"선택한 변경을 초안에 반영").click();
  await expect(d).toBeHidden();
  await expect(p.locator(".wpTable")).toContainText("신규 검수");
  await expect(p.locator(".wpTable")).toContainText("검수 범위 변경");
}
test("revise a plan in one undoable WBS operation",async({page})=>{
  await page.goto("/projects");
  await revise(page);
  await page.locator(".wpUndo").click();
  await expect(page.locator(".wpTable")).not.toContainText("신규 검수");
  await page.locator(".wpRedo").click();
  await page.reload();
  await page.locator("aside nav").getByText("WBS",{exact:true}).click();
  await expect(page.locator(".wpTable")).toContainText("신규 검수");
});
test("offline revision at 320px",async({page})=>{
  const dir=await mkdtemp(join(tmpdir(),"folio-replan-"));
  try{
    const zip=await JSZip.loadAsync(await readFile("demo/Folio.zip"));
    const path=join(dir,"Folio.html");
    await writeFile(path,await zip.file("Folio.html")!.async("nodebuffer"));
    await page.setViewportSize({width:320,height:680});
    await page.goto(pathToFileURL(path).href);
    await revise(page);
  }finally{await rm(dir,{force:true,recursive:true});}
});
test("a published revision stays separate from the recipient's earlier copy",async({browser,baseURL})=>{
  test.skip(!process.env.FOLIO_QA_KEYS || !baseURL?.startsWith("http://127.0.0.1:"));
  const keys=JSON.parse(process.env.FOLIO_QA_KEYS!);
  const a=await browser.newPage({baseURL,locale:"ko-KR"});
  const b=await browser.newPage({baseURL,locale:"ko-KR"});
  async function connect(p:Page,key:string){
    await button(p,"팀 공유").click();
    await p.getByLabel("개인 키").fill(key);
    await button(p,"최신본 확인").click();
  }
  async function publish(){
    await connect(a,keys.Sora);
    await button(a,"전체 업무 공유").click();
    await expect(a.locator(".teamDialog")).toContainText("공유했습니다");
    await a.keyboard.press("Escape");
  }
  try{
    await Promise.all([a.goto("/projects"),b.goto("/projects")]);
    await expect(a.locator(".piePlot strong")).toHaveText("10");
    await a.locator("aside nav").getByText("WBS",{exact:true}).click();
    await button(a,"기준 일정 저장").click();
    await publish();
    await connect(b,keys.Jun);
    await button(b,"최신본을 사본으로 열기").click();
    await revise(a);
    await expect(b.locator(".wpTable")).not.toContainText("신규 검수");
    await publish();
    await connect(b,keys.Jun);
    await button(b,"최신본을 사본으로 열기").click();
    await expect(b.locator(".wpTable")).toContainText("신규 검수");
    await expect(b.locator(".wpTable")).toContainText("동료 변경 · Sora");
    const snapshots=[];
    for(const p of [a,b]){
      await button(p,"변경 이력").click();
      const history=p.getByRole("dialog",{name:"변경 이력"});
      await expect(history).toContainText("첫 기준 저장일");
      await history.locator("summary").filter({hasText:"REQ-17"}).click();
      await expect(history).toContainText("신규 검수");
      await history.locator("summary").filter({hasText:"업무별 차이"}).click();
      snapshots.push(await history.locator(".rpBody").innerText());
    }
    expect(snapshots[1].split("첫 기준 저장일")[1]).toEqual(snapshots[0].split("첫 기준 저장일")[1]);
  }finally{await a.close();await b.close();}
});

test("check results by owner and download only the filtered tasks",async({page})=>{
  await page.goto("/projects");
  await revise(page);
  await page.setViewportSize({width:320,height:740});
  await button(page,"종료 점검").click();
  const d=page.locator("dialog.closure");
  await d.getByRole("button",{name:/결과 미기록/}).click();
  await d.locator("select").selectOption({label:"준"});
  await expect(d).toContainText("예정 산출물 · 결과서");
  expect(await d.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  const event=page.waitForEvent("download");
  await button(page,"담당자별 목록 저장").click();
  const file=await event;
  const report=await readFile(await file.path(),"utf8");
  expect(report).toContain("신규 검수");
  expect(report).toContain("결과 — 미기록");
  expect(report).not.toContain("#7 ");
  await d.getByRole("button",{name:/신규 검수/}).click();
  await expect(d).toBeHidden();
  await expect(page.getByLabel("완료 메모·결과물 링크 (선택)")).toBeVisible();
});

test("first comparison survives replacing schedule dates, reload, search and reopening details",async({page})=>{
  await page.goto("/projects");
  await page.locator("aside nav").getByText("WBS",{exact:true}).click();
  await button(page,"기준 일정 저장").click();
  await revise(page);
  page.once("dialog",d=>d.accept());
  await button(page,"기준 교체").click();
  await page.reload();
  await page.locator("aside nav").getByText("WBS",{exact:true}).click();
  await button(page,"변경 이력").click();
  const d=page.getByRole("dialog",{name:"변경 이력"});
  await expect(d).toContainText("업무별 차이 · 3");
  await d.getByRole("searchbox").fill("unmatched");
  await expect(d).toContainText("해당하는 요청이 없습니다");
  await d.getByText("변경 영향 보고서",{exact:true}).click();
  const summary=await d.locator("textarea").inputValue();
  expect(summary).not.toMatch(/REQ-17|검수 확대|신규 검수/);
  await d.getByLabel("보고 대상").selectOption("internal");
  await d.getByLabel("보고 범위").selectOption("matching");
  await expect(d.locator("textarea")).not.toHaveValue(/REQ-17|계획 공수|마지막 예정일/);
  await d.getByLabel("보고 범위").selectOption("all");
  const preview=await d.locator("textarea").inputValue();
  const popup=page.waitForEvent("popup");
  await button(page,"인쇄 / PDF 미리보기").click();
  const print=await popup;
  await expect(print.locator("article")).toContainText("REQ-17");
  await expect(print.locator("article")).toContainText("검수 확대");
  await print.close();
  expect(preview).toContain("REQ-17 · 검수 확대");
  const download=page.waitForEvent("download");
  await button(page,"TXT 저장").click();
  const file=await download;
  expect((await readFile(await file.path(),"utf8")).replace(/^\uFEFF/,"")).toEqual(preview);
  await d.getByRole("searchbox").fill("검수 확대");
  await d.locator("summary").filter({hasText:"REQ-17"}).click();
  await expect(d).toContainText("+8h");
  await d.getByRole("button",{name:/#6 수정/}).click();
  await expect(page.getByLabel("완료 메모·결과물 링크 (선택)")).toBeVisible();
});

test("one change without a meeting, then change only the estimate",async({page})=>{
  await page.goto("/projects");
  await page.locator("aside nav").getByText("WBS",{exact:true}).click();
  await button(page,"기획 변경").click();
  const d=page.getByRole("dialog",{name:"기획 변경",exact:true});
  await d.locator(".rpGuide summary").click();
  await expect(d).toContainText("바뀐 일이 없으면");
  await d.getByLabel("새 업무 이름").fill("사용 안내 문구 검수");
  await d.getByLabel("새 업무 이름").press("Enter");
  await expect(d.getByLabel("요청 출처")).toHaveValue("직접 입력");
  await expect(d.getByLabel("변경 사유")).toHaveValue("사용 안내 문구 검수");
  await button(page,"최종 검토").click();
  await button(page,"선택한 변경을 초안에 반영").click();
  await expect(page.locator(".wpTable")).toContainText("사용 안내 문구 검수");
  await button(page,"기획 변경").click();
  await d.getByLabel("무엇을 바꾸나요?").selectOption("#6");
  await d.getByLabel("변경 이유").fill("고객 메일로 검수 범위 확대");
  await button(page,"다음").click();
  await expect(button(page,"최종 검토")).toBeDisabled();
  await d.getByLabel("시간",{exact:true}).fill("23");
  await button(page,"최종 검토").click();
  await button(page,"선택한 변경을 초안에 반영").click();
  await button(page,"변경 이력").click();
  const history=page.getByRole("dialog",{name:"변경 이력"});
  await expect(history.locator("summary").filter({hasText:"고객 메일"})).toContainText("+15h");
});

test("practice is isolated from the real WBS and the unfinished form",async({page})=>{
  await page.setViewportSize({width:320,height:740});
  await page.goto("/projects?tutorial=plan");
  const guide=page.getByRole("dialog",{name:"기획 변경 튜토리얼"});
  await expect(button(page,"튜토리얼")).toBeVisible();
  await expect(guide).toHaveCount(0);
  await button(page,"튜토리얼").click();
  await expect(guide).toBeVisible();
  await button(page,"기존 업무 수정").click();
  await button(page,"예시 채우기").click();
  await button(page,"다음").click();
  await guide.getByLabel("시간").fill("4");
  await button(page,"최종 검토").click();
  await expect(guide.getByRole("alert")).toContainText("12");
  await guide.getByLabel("시간").fill("12");
  await guide.getByLabel("시간").press("Enter");
  await button(page,"연습 결과 보기").click();
  await expect(guide).toContainText("+4h");
  expect(await guide.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await button(page,"마치기").click();
  await page.locator("aside nav").getByText("WBS",{exact:true}).click();
  await button(page,"기획 변경").click();
  const real=page.getByRole("dialog",{name:"기획 변경",exact:true});
  await real.getByLabel("새 업무 이름").fill("작성 중");
  await real.getByRole("button",{name:"튜토리얼",exact:true}).click();
  await guide.getByLabel("새 업무 이름").fill("연습으로만 등록");
  for(const name of ["다음","최종 검토","연습 결과 보기"]) await guide.getByRole("button",{name,exact:true}).click();
  await page.keyboard.press("Escape");
  await expect(guide).toBeHidden();
  await expect(real.getByLabel("새 업무 이름")).toHaveValue("작성 중");
  await button(page,"닫기").click();
  await expect(page.locator(".wpTable")).not.toContainText("연습으로만 등록");
});

test("notes stay out of WBS until linked or applied, across reloads and undo",async({page})=>{
  await page.setViewportSize({width:320,height:740});
  const start=async()=>{
    await page.goto("/projects");
    await page.locator("aside nav").getByText("WBS",{exact:true}).click();
    await page.locator(".rpTrigger").click();
  };
  await start();
  const d=page.getByRole("dialog",{name:"기획 변경",exact:true});
  const input=d.getByLabel("새 업무 이름");
  const count=await page.locator(".wpWbsTitle button[id]").count();
  const add=async(text:string)=>{
    await input.fill(text);
    await button(page,"메모로 저장").click();
  };
  await add("검수 추가 여부");
  await expect(input).toHaveValue("");
  await add("검수  추가 여부");
  await expect(d.getByRole("alert")).toContainText("이미");
  await start();
  await expect(d.locator(".memoItem")).toHaveCount(1);
  await button(page,"기존 업무 선택").click();
  await d.getByLabel("기존 업무 찾기").fill("#6");
  await d.locator(".memoMatches").getByRole("button",{name:"메모만 연결"}).first().click();
  await button(page,"처리한 메모 1").click();
  await expect(d.locator(".memoTask")).toContainText("#6");
  expect(await d.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await start();
  await button(page,"처리한 메모 1").click();
  await expect(d.locator(".memoTask")).toContainText("#6");
  await button(page,"미결로 되돌리기").click();
  await button(page,"확인 끝").click();
  await add("태블릿 검수");
  await expect(page.locator(".wpWbsTitle button[id]")).toHaveCount(count);
  await button(page,"새 업무로 검토").click();
  await button(page,"최종 검토").click();
  await button(page,"선택한 변경을 초안에 반영").click();
  await expect(page.locator(".wpTable")).toContainText("태블릿 검수");
  await page.locator(".wpUndo").click();
  await expect(page.locator(".wpTable")).not.toContainText("태블릿 검수");
  await start();
  await expect(d.locator(".memoItem")).toContainText("태블릿 검수");
});

async function openPlan(page:Page){
  await page.goto("/projects");
  await expect(page.locator(".piePlot strong")).toHaveText("10");
  await page.locator("aside nav").getByText("WBS",{exact:true}).click();
  await page.locator(".rpTrigger").click();
  return page.getByRole("dialog",{name:"기획 변경",exact:true});
}

test("continue one line and a table independently, clear only the intended draft",async({page})=>{
  await page.setViewportSize({width:320,height:740});
  const d=await openPlan(page);
  const note=d.getByLabel("새 업무 이름");
  await note.fill("메신저 요청 한 줄");
  await page.keyboard.press("Escape");
  await page.locator(".rpTrigger").click();
  await expect(note).toHaveValue("메신저 요청 한 줄");
  await button(page,"여러 건 · 표와 파일").click();
  await d.getByLabel("요청 출처").fill("통화");
  await d.getByLabel("변경 사유").fill("고객 요청");
  const text="#6|모바일 검수 변경\n+|기기 추가 검수";
  await d.locator("textarea").fill(text);
  await openPlan(page);
  await expect(d.locator("textarea")).toHaveValue(text);
  await button(page,"변경표 읽기").click();
  await d.locator(".rpRow").last().getByRole("checkbox",{name:/신규/}).uncheck();
  await d.getByLabel("가용 인원").fill("4");
  await button(page,"최종 검토").click();
  await button(page,"닫기").click();
  await openPlan(page);
  await expect(d.getByLabel("요청 출처")).toHaveValue("통화");
  await expect(d.getByLabel("가용 인원")).toHaveValue("4");
  await expect(d.locator(".rpRow").last().getByRole("checkbox",{name:/신규/})).not.toBeChecked();
  await expect(button(page,"선택한 변경을 초안에 반영")).toHaveCount(0);
  await button(page,"초안 지우기").click();
  await button(page,"취소").click();
  await expect(d.locator(".rpRow")).toHaveCount(2);
  await button(page,"초안 지우기").click();
  await button(page,"지우기").click();
  await expect(d.locator(".rpRow")).toHaveCount(0);
  await openPlan(page);
  await expect(note).toHaveValue("메신저 요청 한 줄");
  await button(page,"메모로 저장").click();
  await openPlan(page);
  await expect(note).toHaveValue("");
  await expect(d.locator(".memoItem")).toHaveCount(1);
});

test("another tab cannot see my input and a changed task requires a fresh review",async({page,context})=>{
  const d=await openPlan(page);
  const edit=async(p:Page,value:string)=>{
    const form=p.locator("dialog.rp[open]");
    await form.getByLabel("무엇을 바꾸나요?").selectOption("#6");
    await form.getByLabel("변경 이유").fill("모바일 검수");
    await button(p,"다음").click();
    await form.getByLabel("시간",{exact:true}).fill(value);
    await button(p,"최종 검토").click();
  };
  await edit(page,"12");
  const other=await context.newPage();
  const theirs=await openPlan(other);
  await expect(theirs.locator(".rpDraft")).toHaveCount(0);
  await edit(other,"10");
  await button(other,"선택한 변경을 초안에 반영").click();
  await expect(theirs).toBeHidden();
  await other.close();
  await button(page,"선택한 변경을 초안에 반영").click();
  await expect(d.getByRole("alert")).toContainText("저장하지 못했습니다");
  await openPlan(page);
  await expect(d.locator(".rpRecheck")).toContainText("8h → 10h · 내 입력 12h");
  await expect(button(page,"최종 검토")).toBeDisabled();
  await button(page,"입력 유지하고 다시 검토").click();
  await expect(d.getByLabel("시간",{exact:true})).toHaveValue("12");
  await button(page,"최종 검토").click();
  await button(page,"선택한 변경을 초안에 반영").click();
  await expect(d).toBeHidden();
  await openPlan(page);
  await expect(d.locator(".rpDraft")).toHaveCount(0);
});

test("blocked session storage still allows reopening a draft before reload",async({page})=>{
  await page.addInitScript(()=>{
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
      if(key.includes("plan-input:"))throw new DOMException("Denied","QuotaExceededError");
      return write.call(this,key,value);
    };
  });
  const d=await openPlan(page);
  const input=d.getByLabel("새 업무 이름");
  await input.fill("저장 제한 확인");
  await expect(d.locator(".rpDraft")).toContainText("새로고침하면 사라집니다");
  await button(page,"닫기").click();
  await page.locator(".rpTrigger").click();
  await expect(input).toHaveValue("저장 제한 확인");
  await button(page,"초안 지우기").click();
  await button(page,"지우기").click();
  await expect(input).toHaveValue("");
});

test("paste selected notes, review from today, preview impact before applying",async({page})=>{
  await page.setViewportSize({width:320,height:740});
  const d=await openPlan(page);
  await d.getByLabel("새 업무 이름").evaluate(el=>{
    const data=new DataTransfer();
    data.setData("text/plain","인사말\n- 모바일 시연\n2. 검수 의견 정리\n3. 모바일 시연");
    el.dispatchEvent(new ClipboardEvent("paste",{bubbles:true,cancelable:true,clipboardData:data}));
  });
  await expect(button(page,"선택한 메모 저장")).toBeDisabled();
  await expect(d.getByRole("checkbox",{name:/중복/})).toBeDisabled();
  for(const name of ["모바일 시연","검수 의견 정리"])await d.getByRole("checkbox",{name,exact:true}).check();
  await button(page,"선택한 메모 저장").click();
  await expect(d.locator(".memoItem")).toHaveCount(2);
  await expect(d).not.toContainText("인사말");
  await button(page,"여러 줄 붙여넣기").click();
  await d.getByLabel("회의 내용이나 대화 붙여넣기").fill("모바일 시연");
  await expect(d.getByRole("checkbox",{name:/이미 미결/})).toBeDisabled();
  await button(page,"취소").click();
  await button(page,"닫기").click();
  await expect(page.locator(".wpTable")).not.toContainText("모바일 시연");
  await button(page,"오늘 확인할 일").click();
  const daily=page.getByRole("dialog",{name:"오늘 확인할 일"});
  await expect(daily.locator(".memoItem")).toHaveCount(2);
  expect(await daily.locator(".rpBody").evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
  await daily.locator(".memoItem").filter({hasText:"검수 의견 정리"}).getByText("확인 끝").click();
  await button(page,"새 업무로 검토").click();
  await expect(d.locator(".rpEffects")).toContainText("공수 미정 1건");
  await d.getByText("업무명·담당자·일정 등 편집").click();
  await d.locator(".rpFields").getByLabel("시간").fill("6.5");
  await expect(d.locator(".rpEffects")).toContainText("+6.5h");
  await button(page,"최종 검토").click();
  await expect(d.locator(".rpEffects")).toContainText("+6.5h");
  await button(page,"선택한 변경을 초안에 반영").click();
  await expect(page.locator(".wpTable")).toContainText("모바일 시연");
  await button(page,"오늘 확인할 일").click();
  await expect(daily.locator(".memoItem")).toHaveCount(0);
});

test("edit an existing task from a note, undo the edit and restore the open note",async({page})=>{
  await page.setViewportSize({width:320,height:740});
  const d=await openPlan(page);
  const input=d.getByLabel("새 업무 이름");
  const reason="가로 모드 검수 포함";
  const tasks=page.locator(".wpWbsTitle button[id]");
  const count=await tasks.count();
  await input.fill(reason);
  await button(page,"메모로 저장").click();
  await expect(input).toHaveValue("");
  await input.fill("따로 쓰던 한 줄");
  const edit=async()=>{
    await button(page,"기존 업무 선택").click();
    const find=d.getByLabel("기존 업무 찾기");
    await find.fill("#5");
    await expect(button(page,"메모만 연결")).toBeVisible();
    await expect(button(page,"수정안 작성")).toHaveCount(0);
    await find.fill("모바일 레이아웃");
    await expect(d.locator(".memoMatch")).toHaveCount(1);
    expect(await d.locator(".rpBody").evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    await button(page,"수정안 작성").click();
  };
  await edit();
  await expect(button(page,"최종 검토")).toBeDisabled();
  await expect(d.getByLabel("변경 사유")).toHaveValue(reason);
  await expect(d.locator(".rpRow")).toContainText("#6 모바일 레이아웃 조정");
  await button(page,"다시 입력").click();
  await expect(input).toHaveValue("따로 쓰던 한 줄");
  await edit();
  await d.locator(".rpFields").getByLabel("업무명").fill("모바일 레이아웃과 가로 모드 검수");
  await button(page,"최종 검토").click();
  await button(page,"선택한 변경을 초안에 반영").click();
  await expect(tasks).toHaveCount(count);
  await expect(page.locator(".wpTable")).toContainText("모바일 레이아웃과 가로 모드 검수");
  await page.locator(".rpTrigger").click();
  await expect(input).toHaveValue("따로 쓰던 한 줄");
  await button(page,"처리한 메모 1").click();
  await expect(d.locator(".memoTask")).toContainText("#6 · 모바일 레이아웃과 가로 모드 검수");
  await button(page,"닫기").click();
  await page.locator(".wpUndo").click();
  await expect(page.locator(".wpTable")).toContainText("모바일 레이아웃 조정");
  await button(page,"오늘 확인할 일").click();
  await expect(page.locator(".rpToday .memoItem")).toContainText(reason);
});

test("follow-up leaves today's list, returns on the chosen day and stays until handled",async({page})=>{
  await page.setViewportSize({width:320,height:760});
  const day=(date:string)=>new Date(date+"T12:00:00Z");
  await page.clock.setFixedTime(day("2026-12-28"));
  const d=await openPlan(page);
  const note="검수 결과서 제출 여부";
  await d.getByLabel("새 업무 이름").fill(note);
  await button(page,"메모로 저장").click();
  await button(page,"다시 확인").click();
  await d.getByLabel("직접 날짜 선택").fill("2026-12-30");
  await button(page,"날짜 저장").click();
  await expect(d.locator(".memoDate")).toContainText("2026-12-30");
  await button(page,"닫기").click();
  await button(page,"오늘 확인할 일").click();
  const today=page.locator(".rpToday");
  await expect(today.locator(".memoItem")).toHaveCount(0);
  await button(page,"확인 예정 1 · 보기").click();
  await expect(today.locator(".memoItem")).toContainText(note);
  await today.locator(".memoDate").click();
  await button(page,"내일").click();
  await expect(today.locator(".memoDate")).toContainText("2026-12-29");
  expect(await today.locator(".rpBody").evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  for(const [date,label] of [["2026-12-29","오늘 확인"],["2026-12-30","확인일 지남"]]){
    await page.clock.setFixedTime(day(date));
    await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
    await expect(today.locator(".memoDate")).toContainText(label);
    await expect(today.locator(".memoItem")).toHaveCount(1);
    await expect(today.locator(".rpFuture")).toHaveCount(0);
  }
  await button(page,"확인 끝").click();
  await expect(today.locator(".memoItem")).toHaveCount(0);
  await button(page,"닫기").click();
  await page.locator(".wpUndo").click();
  await button(page,"오늘 확인할 일").click();
  await expect(today.locator(".memoDate")).toContainText("확인일 지남");
});

test("phone WBS shows planning actions without scrolling and reopens a linked note",async({page,context})=>{
  const dir=await mkdtemp(join(tmpdir(),"folio-task-note-"));
  try{
    const zip=await JSZip.loadAsync(await readFile("demo/Folio.zip"));
    const path=join(dir,"Folio.html");
    await writeFile(path,await zip.file("Folio.html")!.async("nodebuffer"));
    await context.setOffline(true);
    await page.setViewportSize({width:390,height:844});
    await page.goto(pathToFileURL(path).href);
    await page.locator("aside nav").getByText("WBS",{exact:true}).click();
    for(const width of [390,320]){
      await page.setViewportSize({width,height:844});
      for(const name of ["기획 변경","오늘 확인할 일"]){
        await expect(button(page,name)).toBeInViewport({ratio:1});
      }
    }
    await button(page,"기획 변경").click();
    const panel=page.locator("dialog.rp[open]");
    const note="모바일 레이아웃 조정은 금요일에 검토";
    await panel.getByLabel("새 업무 이름").fill(note);
    await panel.getByRole("button",{name:"메모만 연결"}).first().click();
    await button(page,"처리한 메모 1").click();
    await panel.locator(".memoTask").click();
    const details=page.locator("dialog[open] .taskMemos");
    await expect(details.locator("li")).toBeHidden();
    await details.locator("summary").click();
    await expect(details.locator("li")).toContainText(note);
    await expect(details.locator("li")).toBeVisible();
  }finally{await rm(dir,{force:true,recursive:true});}
});

test("offline one-line suggestions link only on click and reuse the note for edits",async({page,context})=>{
  const dir=await mkdtemp(join(tmpdir(),"folio-match-"));
  try{
    const zip=await JSZip.loadAsync(await readFile("demo/Folio.zip"));
    const path=join(dir,"Folio.html");
    await writeFile(path,await zip.file("Folio.html")!.async("nodebuffer"));
    await context.setOffline(true);
    await page.setViewportSize({width:320,height:840});
    await page.goto(pathToFileURL(path).href);
    await page.locator("aside nav").getByText("WBS",{exact:true}).click();
    await page.locator(".rpTrigger").click();
    const panel=page.locator("dialog.rp[open]");
    const input=panel.getByLabel("새 업무 이름");
    const text="모바일 레이아웃 조정을 다음 주에 다시 논의";
    await input.fill(text);
    const related=panel.locator(".relatedTask");
    await expect(related).toContainText("#6 · 모바일 레이아웃 조정");
    await expect(button(page,"처리한 메모 0")).toHaveCount(0);
    expect(await panel.locator(".rpBody").evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    await related.getByRole("button",{name:"메모만 연결"}).click();
    await expect(input).toHaveValue("");
    await button(page,"처리한 메모 1").click();
    await expect(panel.locator(".memoTask")).toContainText("#6 · 모바일 레이아웃 조정");
    await input.fill(text);
    await related.getByRole("button",{name:"메모만 연결"}).click();
    await expect(panel.getByRole("alert")).toContainText("이미 해당 업무에 연결");
    await expect(input).toHaveValue(text);
    await input.fill("#5 검토 결과 확인");
    await expect(related.getByRole("button",{name:"수정안 작성"})).toHaveCount(0);
    const reason="#6 세로 모드도 점검해 주세요";
    await input.fill(reason);
    await related.getByRole("button",{name:"수정안 작성"}).click();
    await expect(panel.getByLabel("변경 사유")).toHaveValue(reason);
    await expect(panel.locator(".rpRow")).toContainText("#6 모바일 레이아웃 조정");
    await expect(button(page,"최종 검토")).toBeDisabled();
  }finally{await rm(dir,{force:true,recursive:true});}
});

test("offline impact separates edited and projected dates, owners and target crossings",async({page,context})=>{
  const dir=await mkdtemp(join(tmpdir(),"folio-effects-"));
  try{
    const zip=await JSZip.loadAsync(await readFile("demo/Folio.zip"));
    const path=join(dir,"Folio.html");
    await writeFile(path,await zip.file("Folio.html")!.async("nodebuffer"));
    await context.setOffline(true);
    await page.clock.setFixedTime(new Date(2026,11,30,12));
    await page.setViewportSize({width:320,height:844});
    await page.goto(pathToFileURL(path).href);
    const tasks=["API 명세 확정","API 연동 테스트","고객 검수","출시 승인"].map((title,i)=>({
      id:i+1,title,owner:i===0?"소라":"준",parent:null,kind:"Task",status:"Backlog",
      progress:0,effort:"PT8H",version:0,description:"",predecessorIds:i?[i]:[],
      start:"2027-01-0"+(4+i),end:"2027-01-0"+(4+i)
    }));
    await button(page,"백업 및 복원").click();
    await page.locator(".backupDialog input[type=file]").setInputFiles({name:"impact.json",mimeType:"application/json",
      buffer:Buffer.from(encodeBackup({name:"일정 검토",tasks,baseline:null}))});
    await page.locator(".backupDialog[open] footer .wpPrimary").click();
    await page.locator("aside nav").getByText("WBS",{exact:true}).click();
    await page.locator(".rpTrigger").click();
    const d=page.locator("dialog.rp[open]");
    await button(page,"여러 건 · 표와 파일").click();
    await d.getByLabel("요청 출처").fill("고객 협의");
    await d.getByLabel("변경 사유").fill("연동 기준 확정 연기");
    await d.locator("textarea").fill("대상|종료일\nAPI 명세 확정|2027-01-08");
    await button(page,"변경표 읽기").click();
    await d.locator("input[type=date]").fill("2027-01-08");
    const impact=d.locator(".rpEffects");
    await expect(impact).toContainText("종료일 지연 4건");
    await expect(impact).toContainText("새로 초과 3건");
    const first=impact.locator(".rpDelay").first();
    await expect(first).toContainText("API 연동 테스트 · 준");
    await expect(first).toContainText("예상 시작 2027-01-09");
    await expect(first).toContainText("4일 지연");
    await expect(first).toContainText("납기 1일 초과");
    await expect(first).toContainText("API 명세 확정");
    await impact.locator("summary").filter({hasText:"더 보기"}).click();
    await expect(impact.locator(".rpDelay[data-forecast=false]")).toContainText("API 명세 확정 · 소라");
    expect(await d.locator(".rpBody").evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    await button(page,"최종 검토").click();
    await expect(first).toContainText("2027-01-05 → 2027-01-09");
    await expect(d.locator(".rpRow")).toHaveCount(1);
  }finally{await rm(dir,{force:true,recursive:true});}
});

test("offline schedule comparison previews without committing and retains deferred edits",async({page,context})=>{
  const dir=await mkdtemp(join(tmpdir(),"folio-options-"));
  try{
    const zip=await JSZip.loadAsync(await readFile("demo/Folio.zip"));
    const path=join(dir,"Folio.html");
    await writeFile(path,await zip.file("Folio.html")!.async("nodebuffer"));
    await context.setOffline(true);
    await page.clock.setFixedTime(new Date(2027,0,4,12));
    await page.setViewportSize({width:320,height:844});
    await page.goto(pathToFileURL(path).href);
    const tasks=["준","소라"].map((owner,i)=>({
      id:i+1,title:i?"자료 조사":"명세 검토",owner,parent:null,kind:"Task",status:i?"Done":"Backlog",
      progress:i?100:0,effort:"PT8H",version:0,description:"",start:"2027-01-04",end:"2027-01-06"
    }));
    await button(page,"백업 및 복원").click();
    await page.locator(".backupDialog input[type=file]").setInputFiles({name:"options.json",mimeType:"application/json",
      buffer:Buffer.from(encodeBackup({name:"일정 비교",tasks,baseline:null}))});
    await page.locator(".backupDialog[open] footer .wpPrimary").click();
    await page.locator("aside nav").getByText("WBS",{exact:true}).click();
    await page.locator(".rpTrigger").click();
    const d=page.locator("dialog.rp[open]");
    await button(page,"여러 건 · 표와 파일").click();
    await d.getByLabel("요청 출처").fill("협의");
    await d.getByLabel("변경 사유").fill("검수 일정 변경");
    await d.locator("textarea").fill("+|고객 검수|준|||8\n+|회의 준비|소라|||8");
    await button(page,"변경표 읽기").click();
    await button(page,"일정 대안 비교").click();
    const keep=d.locator('[data-option="keep"]');
    const adjust=d.locator('[data-option="adjust"]');
    await expect(keep).toContainText("납기 초과 1");
    await expect(adjust).toContainText("납기 초과 0");
    expect(await d.locator(".rpBody").evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    const owner=d.locator(".rpRow").first().getByLabel("담당자",{exact:true});
    await expect(owner).toHaveValue("준");
    await adjust.locator(".rpOptionToggle").click();
    await button(page,"담당자 조정 적용").click();
    await expect(owner).toHaveValue("소라");
    await button(page,"적용 취소").click();
    await expect(owner).toHaveValue("준");
    await page.setViewportSize({width:1366,height:850});
    await button(page,"일정 대안 비교").click();
    await button(page,"일부 변경 연기 적용").click();
    await button(page,"최종 검토").click();
    await expect(d.locator(".rpRow")).toHaveCount(1);
    await button(page,"선택한 변경을 초안에 반영").click();
    await expect(d).toBeHidden();
    await expect(page.locator(".wpTable")).toContainText("회의 준비");
    await expect(page.locator(".wpTable")).not.toContainText("고객 검수");
    await page.locator(".rpTrigger").click();
    await expect(d.locator('.rpRow[data-active="false"] .rpFields').getByLabel("업무명")).toHaveValue("고객 검수");
  }finally{await rm(dir,{force:true,recursive:true});}
});
