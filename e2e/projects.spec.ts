import { test, expect } from "@playwright/test";
import { checkLargeProject } from "./large-project";
import { readFile } from "node:fs/promises";

test.use({ locale: "ko-KR" });

test("워크패키지 보기를 바꿔도 초안과 상위 경로를 유지한다", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const task = {
    id: 1,
    title: "설계",
    kind: "Phase",
    status: "Backlog",
    start: "",
    end: "",
    description: "",
    owner: "",
    parent: null,
    version: 1,
    progress: 0,
    effort: "",
  };
  await page.route("**/api/openproject", (route) =>
    route.fulfill({
      json: {
        rows: [
          task,
          { ...task, id: 2, title: "검토 대상", kind: "Task", parent: 1 },
        ],
        scopes: [{ name: "준비 목록", ids: [2] }],
      },
    }),
  );
  await page.goto("/projects");
  const nav = (text: string) =>
    page.locator("aside button").filter({ hasText: text }).click();
  await nav("준비 목록");
  await nav("WBS");
  await expect(page.locator(".wpTable")).toContainText("상위 · ");
  await nav("칸반 보드");
  await page.locator(".wpBoard button").first().click();
  await page.locator("dialog select").first().selectOption("Review");
  await page.getByRole("button", { name: "변경사항 저장" }).click();
  await page.reload();
  await nav("내 초안");
  await nav("칸반 보드");
  await expect(page.locator(".wpBoard>div").nth(2)).toContainText("검토 대상");
  await page.locator(".wpBoard button").first().click();
  await page.getByRole("button", { name: "초안 삭제" }).click();
  await expect(page.getByText("표시할 업무가 없습니다.")).toBeVisible();
  await nav("전체 업무");
  await nav("캘린더");
  await page.locator(".wpCalendar button").first().click();
  await page.getByLabel("업무명").fill("신규 일정");
  await page.getByRole("button", { name: "변경사항 저장" }).click();
  await nav("간트차트");
  await expect(page.locator(".wpGantt")).toContainText("신규 일정");
  await nav("로드맵");
  await expect(page.locator(".wpContent")).toContainText("신규 일정");
});

test("좁은 화면에서 일정 배치, 취소, 계층 접기와 화면 폭 확인", async ({
  page,
}) => {
  const task = {
    id: 1,
    title: "분석",
    kind: "Phase",
    status: "Backlog",
    start: "",
    end: "",
    description: "",
    owner: "",
    parent: null,
    version: 1,
    progress: 0,
    effort: "",
  };
  await page.route("**/api/openproject", (route) =>
    route.fulfill({
      json: {
        rows: [
          task,
          {
            ...task,
            id: 2,
            parent: 1,
            kind: "Task",
            title: "긴 제목 테스트 ".repeat(8),
          },
        ],
        scopes: [{ name: "대상", ids: [2] }],
      },
    }),
  );
  await page.goto("/projects");
  const nav = page.locator("aside nav button");
  await expect(page.locator(".wpTools strong")).toContainText("2");
  for (const width of [320, 390, 768, 820, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    await expect(nav).toHaveCount(8);
    for (const item of await nav.all()) {
      await item.click();
      expect(
        await page.evaluate(() => document.body.scrollWidth),
      ).toBeLessThanOrEqual(width);
    }
  }
  await page.setViewportSize({ width: 390, height: 850 });
  await page.getByLabel("저장된 보기").selectOption("0");
  await nav.filter({ hasText: /^WBS$/ }).click();
  await page.getByText("모두 접기").click();
  await expect(page.locator(".wpTable")).not.toContainText("긴 제목");
  await page.getByText("모두 펼치기").click();
  await expect(page.locator(".wpTable")).toContainText("긴 제목");
  await nav.filter({ hasText: /캘린더|Calendar/ }).click();
  await page.locator(".wpDates button").nth(5).click();
  await page.getByLabel("미정 업무 배치").selectOption("2");
  await expect(page.getByLabel("시작일")).toHaveValue(/-06$/);
  await page.getByText("변경사항 저장").click();
  await nav.filter({ hasText: /간트차트|Gantt/ }).click();
  await expect(page.locator(".wpTimeline .wpSpan")).toHaveCount(1);
  await page.locator(".wpUndo").click();
  await expect(page.locator(".wpTimeline .wpSpan")).toHaveCount(0);
});

test("예시 WBS에서 미배정과 일정 미정 필터가 번호와 상위 경로를 유지한다", async ({ page }) => {
  await page.goto("/projects");
  await page.getByText("제품 출시 예시", {exact: true}).waitFor();
  await page.getByRole("button", {name: "WBS", exact: true}).click();
  const table = page.locator(".wpTable");
  await page.getByRole("button", {name:"일정 미정 · 1",exact:true}).click();
  await expect(table).toContainText("2.3");
  await expect(table).toContainText("키보드 탐색 점검");
  await expect(table).toContainText("상위 · ");
  await expect(table).not.toContainText("사용 안내서 작성");
  await page.getByRole("button", {name:"미배정 · 2",exact:true}).click();
  await expect(table).toContainText("사용 안내서 작성");
  await expect(table).toContainText("2.3");
});

test("기본 테마와 업무 상세 닫기", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/projects");
  await expect(page.locator("main.wp")).toHaveCSS("background-color", "rgb(255, 255, 255)");
  const add = page.getByRole("button", { name: "업무 추가", exact: true });
  await expect(add).toHaveCSS("background-color", "rgb(117, 216, 252)");
  await add.click();
  const panel = page.getByRole("dialog", { name: "업무 상세" });
  await expect(panel).toBeVisible();
  await page.mouse.click(100, 220);
  await expect(panel).toBeHidden();
  await add.click();
  await page.getByLabel("업무명").fill("작성 중");
  page.once("dialog", (d) => d.dismiss());
  await page.mouse.click(100, 220);
  await expect(page.getByLabel("업무명")).toHaveValue("작성 중");
  page.once("dialog", (d) => d.accept());
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
});

test("대시보드에서 기간과 계층을 바꿔도 같은 업무를 연다", async ({ page }) => {
  await page.goto("/projects");
  const charts = page.locator(".insights");
  await expect(charts.locator(".vizPlot rect")).toHaveCount(21);
  await expect(charts.locator(".heatCells button")).toHaveCount(42);
  await charts.getByRole("button", { name: "면적", exact: true }).click();
  await expect(charts.locator(".vizPlot rect")).toHaveCount(0);
  await charts.getByRole("button", { name: "다음 3주" }).click();
  await charts.locator(".vizArea").getByText("이번 주").click();
  await charts.locator(".pieKey button").filter({ hasText: "대기" }).first().click();
  await expect(charts.locator(".vizResult")).toBeVisible();
  const key = charts.locator(".vizFlow select");
  const original = await key.inputValue();
  await charts.locator(".vizStage:not(.mainStage) .flowTask").first().click();
  await expect(key).not.toHaveValue(original);
  await charts.getByRole("button", { name: "이전 기준 업무" }).click();
  await expect(key).toHaveValue(original);
  await charts.locator(".mainStage .flowTask").click();
  await expect(page.locator("dialog[open]")).toBeVisible();
  await page.keyboard.press("Escape");
  for (const width of [1440, 1024, 390, 320]) {
    await page.setViewportSize({ width, height: 820 });
    expect(await charts.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
});

test("다른 탭에서 저장한 초안을 이전 탭이 덮어쓰지 않는다", async ({ page, context }) => {
  await page.goto("/projects");
  await page.getByRole("button", { name: "업무 추가" }).click();
  await page.getByLabel("업무명").fill("첫 탭의 편집");
  const other = await context.newPage();
  await other.goto("/projects");
  await other.getByRole("button", { name: "업무 추가" }).click();
  await other.getByLabel("업무명").fill("다른 탭의 저장");
  await other.getByRole("button", { name: "변경사항 저장" }).click();
  await expect(other.locator(".wpTable")).toContainText("다른 탭의 저장");
  await page.getByRole("button", { name: "변경사항 저장" }).click();
  await expect(page.locator("dialog [role=alert]")).toContainText("다른 탭");
  await expect(page.getByLabel("업무명")).toHaveValue("첫 탭의 편집");
  await other.reload();
  await other.locator("aside nav").getByText("WBS", {exact:true}).click();
  await expect(other.locator(".wpTable")).toContainText("다른 탭의 저장");
});

test("English views keep draft contents, filter, locale and CSV headers", async ({page}) => {
  await page.setViewportSize({ width: 320, height: 850 });
  await page.goto("/projects");
  await page.getByRole("button", {name:"Switch to English"}).click();
  await expect(page.locator(".piePlot strong")).toHaveText("10");
  const nav = page.locator("aside nav");
  for (const name of ["Dashboard","My work","Kanban","WBS","Gantt","Calendar","Roadmap","Weekly workload"]) {
    await nav.getByRole("button",{name,exact:true}).click();
    await expect(page.locator("main.wp h1")).toHaveText(name);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
  await nav.getByText("Dashboard").click();
  await page.getByText("Find unscheduled tasks in WBS",{exact:false}).click();
  await page.locator(".wpTable button").filter({hasText:"Check keyboard navigation"}).click();
  await page.getByLabel("Task name",{exact:true}).fill("직접 쓴 제목 · QA");
  await page.getByRole("button",{name:"Save changes"}).click();
  await page.getByRole("button",{name:"한국어로 전환"}).click();
  await expect(page.locator(".wpTable")).toContainText("직접 쓴 제목 · QA");
  await expect(page.locator(".wpWbsTools [aria-pressed=true]")).toContainText("일정 미정");
  await page.getByRole("button",{name:"Switch to English"}).click();
  const download=page.waitForEvent("download");
  await page.locator(".wpToolsToggle").click();
  await page.getByRole("button",{name:"Export CSV"}).click();
  const csv=await (await download).createReadStream();
  let text="";
  csv.setEncoding("utf8");
  for await(const part of csv) text+=part;
  expect(text).toContain('"Parent ID","Task name"');
  expect(text).toContain("직접 쓴 제목 · QA");
  await page.reload();
  await nav.getByText("WBS",{exact:true}).click();
  await expect(page.locator(".wpTable")).toContainText("직접 쓴 제목 · QA");
  await expect(page.locator("main.wp")).toHaveAttribute("lang","en");
});

test("CSV 오류 확인, 수동 열 연결, 계층 추가와 일괄 취소",async({page})=>{
  await page.setViewportSize({width:320,height:850});
  await page.goto("/projects");
  await expect(page.locator(".piePlot strong")).toHaveText("10");
  await page.locator(".wpToolsToggle").click();
  await page.locator(".wpImportButton").click();
  const panel=page.locator(".taskImport[open]");
  const file=(text:string)=>panel.locator("input").setInputFiles({name:"tasks.csv",mimeType:"text/csv",buffer:Buffer.from(text)});
  await file("번호,상위 번호,업무명\n1,2,누락된 상위");
  await expect(panel.getByRole("alert")).toContainText("2행");
  await expect(panel.locator(".wpPrimary")).toBeDisabled();
  await file("번호,상위 번호,점검 항목,시작일\n2,1,브라우저 검증,2027-01-04\n1,,사전 시험,2027-01-03");
  await panel.getByLabel("업무명",{exact:true}).selectOption("2");
  await expect(panel.locator("li")).toHaveCount(2);
  expect(await panel.evaluate(n=>n.scrollWidth<=n.clientWidth)).toBe(true);
  await panel.getByRole("button",{name:"2건 가져오기"}).click();
  const table=page.locator(".wpTable");
  await expect(table).toContainText("브라우저 검증");
  await expect(table.locator(".wpNumber").last()).toHaveText("1.1");
  await page.locator(".wpUndo").click();
  await expect(table).toHaveCount(0);
  await page.locator(".wpRedo").click();
  await expect(table).toContainText("사전 시험");
  await page.reload();
  await page.locator("aside nav").getByText("WBS",{exact:true}).click();
  await expect(table).toContainText("브라우저 검증");
  await expect(table).toContainText("키보드 탐색 점검");
});

test("템플릿 일정 확인, 주말 제외, 간트 이동과 일괄 취소", async ({page})=>{
  await page.goto("/projects");
  await expect(page.locator(".piePlot strong")).toHaveText("10");
  await page.setViewportSize({width:320,height:880});
  await page.locator(".wpToolsToggle").click();
  await page.getByRole("button",{name:"템플릿",exact:true}).click();
  const panel=page.locator(".templateDialog");
  await panel.getByText("고객사 구축",{exact:true}).click();
  await panel.getByLabel("프로젝트명").fill("신규 구축");
  await panel.getByLabel("시작일").fill("2026-12-26");
  await expect(panel.locator(".templateSummary")).toContainText("2026-12-28");
  await panel.getByLabel("주말 제외").uncheck();
  await expect(panel.locator(".templateSummary")).toContainText("2026-12-26");
  await panel.locator("summary").first().click();
  expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await panel.getByRole("button", { name: "프로젝트 만들기", exact: true }).click();
  const chooser = page.getByRole("combobox", { name: "프로젝트", exact: true });
  await expect(chooser).toHaveValue(/^[1-9]/);
  await expect(chooser.locator("option:checked")).toHaveText("신규 구축");
  await expect(page.locator(".wpTable .wpNumber")).toHaveCount(14);
  await expect(page.locator(".wpTable")).toContainText("신규 구축 · 착수");
  await expect(page.locator(".wpTable")).toContainText("고객 검수 완료");
  await page.locator("aside nav").getByText("간트차트").click();
  await expect(page.locator("main.wp")).toContainText("2026년 12월");
  await page.locator(".wpUndo").click();
  await expect(chooser).toHaveCount(0);
  await expect(page.locator(".wpTools strong")).toHaveText("전체 업무 · 10");
  await page.locator(".wpRedo").click();
  await expect(chooser.locator("option:checked")).toHaveText("신규 구축");
  await page.locator("aside nav").getByText("WBS",{exact:true}).click();
  await expect(page.locator(".wpTable")).toContainText("신규 구축 · 착수");
});

test("project switching keeps edits, imports and filters separate after reload", async ({ page }) => {
  await page.goto("/projects");
  await page.getByRole("button", { name: "Switch to English" }).click();
  await expect(page.locator(".piePlot strong")).toHaveText("10");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const chooser = page.getByRole("combobox", { name: "Project", exact: true });
  const table = page.locator(".wpTable");
  await button("Templates").click();
  await button("Create project").click();
  await expect(chooser.locator("option:checked")).toHaveText("Software development");
  await button("Add task").click();
  await page.getByLabel("Task name", { exact: true }).fill("Only in the first plan");
  await expect(page.locator("dialog[open]")).not.toContainText("Check keyboard navigation");
  await button("Save changes").click();
  await button("Import").click();
  await page.getByLabel("Task file").setInputFiles({
    name: "plan.csv", mimeType: "text/csv", buffer: Buffer.from("Task name\nImported checkpoint"),
  });
  await button("Import 1 draft").click();
  await expect(table).toContainText("Imported checkpoint");
  await page.getByLabel("Search tasks").fill("Only in the first plan");
  await button("Templates").click();
  await button("Create project").click();
  await expect(chooser.locator("option:checked")).toHaveText("Software development (2)");
  await expect(page.getByLabel("Search tasks")).toHaveValue("");
  await expect(table.locator(".wpNumber")).toHaveCount(13);
  await expect(table).not.toContainText("Only in the first plan");
  await expect(table).not.toContainText("Imported checkpoint");
  await chooser.selectOption({ label: "Software development" });
  await expect(table).toContainText("Only in the first plan");
  await expect(table).toContainText("Imported checkpoint");
  await page.reload();
  await expect(chooser.locator("option:checked")).toHaveText("Software development");
  await expect(page.locator(".piePlot strong")).toHaveText("15");
  await button("한국어로 전환").click();
  await button("WBS").click();
  await expect(table).toContainText("Only in the first plan");
  await page.locator(".wpProject select").selectOption("0");
  await expect(table.locator(".wpNumber")).toHaveCount(10);
  await expect(table).toContainText("키보드 탐색 점검");
  await expect(table).not.toContainText("Imported checkpoint");
});

test("간트 막대에서 이동과 양끝 조절, 취소, 키보드 편집을 이어간다", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.goto("/projects");
  await expect(page.locator(".piePlot strong")).toHaveText("10");
  await page.getByRole("button", { name: "간트차트" }).click();
  const row = page.locator(".wpGanttRow").filter({ hasText: "검색 화면 구현" });
  const bar = row.locator(".wpSpan");
  const dates = row.locator(".wpGanttDate");
  const undo = page.locator(".wpUndo");
  const drag = async (edge: "start" | "end" | "move", offset: number, cancel = false) => {
    const target = edge === "move" ? bar : bar.locator(`[data-edge="${edge}"]`);
    await target.scrollIntoViewIfNeeded();
    const box = (await target.boundingBox())!;
    const track = (await row.locator(".wpGanttTrack").boundingBox())!;
    const step = track.width / await page.locator(".wpGanttScale small").count();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + step * offset, y, { steps: 8 });
    if (cancel) await page.keyboard.press("Escape");
    await page.mouse.up();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  };
  await drag("move", 2, true);
  await expect(dates).toHaveText(/-07 ~ .*?-12/);
  await expect(undo).toHaveCount(0);
  await drag("move", 2);
  await expect(dates).toHaveText(/-09 ~ .*?-14/);
  await expect(undo).toContainText("(1)");
  await drag("start", -1);
  await drag("end", 2);
  await expect(dates).toHaveText(/-08 ~ .*?-16/);
  await undo.click();
  await expect(dates).toHaveText(/-08 ~ .*?-14/);
  await page.locator(".wpRedo").click();
  await bar.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("Control+ArrowRight");
  await expect(dates).toHaveText(/-10 ~ .*?-16/);
  await page.keyboard.press("ArrowDown");
  await expect(page.locator(".wpSpan:focus")).toHaveAccessibleName(/모바일 레이아웃 조정/);
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("시작일", { exact: true })).toHaveValue(/-10$/);
  await page.keyboard.press("Escape");
  await page.reload();
  await page.getByRole("button", { name: "간트차트" }).click();
  await expect(dates).toHaveText(/-10 ~ .*?-16/);
});

test("빠른 검색에서 메뉴와 숨겨진 업무를 열고 입력 초점을 복원한다", async ({ page }) => {
  await page.route("**/api/openproject", route => route.fulfill({ json: {
    rows: [{ id: 7, title: "키보드 탐색 점검", owner: "소라", status: "Backlog", kind: "Task",
      start: "", end: "", effort: "", description: "", parent: null, version: 1, progress: 0 }],
    scopes: [],
  } }));
  await page.goto("/projects");
  await expect(page.locator(".wpTools strong")).toHaveText("전체 업무 · 1");
  const filter = page.getByLabel("업무 검색", { exact: true });
  await filter.fill("조건 밖");
  const origin = page.locator("aside nav").getByRole("button", { name: "대시보드" });
  await origin.focus();
  await page.keyboard.press("Control+k");
  const search = page.getByRole("dialog", { name: "메뉴 및 업무 찾기" });
  const query = search.getByRole("combobox");
  await expect(query).toBeFocused();
  await query.press("Shift+Tab");
  await expect(search.getByRole("button", { name: "닫기" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(query).toBeFocused();
  await query.fill("소라 키보드");
  await query.press("Enter");
  const title = page.getByLabel("업무명", { exact: true });
  await expect(title).toHaveValue("키보드 탐색 점검");
  await expect(title).toBeFocused();
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(origin).toBeFocused();
  await expect(filter).toHaveValue("조건 밖");
  await page.keyboard.press("Meta+k");
  await expect(query).toHaveValue("");
  await query.press("ArrowDown");
  await query.press("Enter");
  await expect(page.locator("aside nav").getByRole("button", { name: "내 업무" })).toBeFocused();
  const mine = page.locator(".wpMyWork");
  await mine.getByRole("combobox").selectOption("소라");
  await expect(mine).toContainText("키보드 탐색 점검");
  await mine.getByLabel("새 업무명").fill("확인 후 이어서 입력");
  await page.keyboard.press("Meta+k");
  await expect(search).not.toBeVisible();
  await page.getByRole("button", { name: "메뉴 및 업무 찾기" }).click();
  await query.fill("칸반 보드");
  await query.press("Enter");
  await expect(page.locator("aside nav").getByRole("button", { name: "칸반 보드" })).toBeFocused();
  await expect(page.locator("h1")).toHaveText("칸반 보드");
  await expect(filter).toHaveValue("조건 밖");
  await page.reload();
  await page.locator("aside nav").getByRole("button", { name: "내 업무" }).click();
  await expect(mine.getByLabel("새 업무명")).toHaveValue("확인 후 이어서 입력");
});

test("프로젝트 복원 미리보기에서 손상 파일을 거부하고 새 사본을 다시 연다", async ({ page }) => {
  const task = { id: 1, title: "설계", owner: "QA", status: "Review", kind: "Task",
    start: "", end: "", effort: "", description: "합성 예시", parent: null, version: 1, progress: 30 };
  await page.context().route("**/api/openproject", route => route.fulfill({ json: { name: "테스트", rows: [task], scopes: [] } }));
  await page.goto("/projects");
  await expect(page.locator(".wpTools strong")).toHaveText("전체 업무 · 1");
  await page.getByRole("button", { name: "WBS", exact: true }).click();
  await page.getByRole("button", { name: "기준 일정 저장" }).click();
  await page.getByLabel("업무 검색").fill("숨김");
  await page.getByRole("button", { name: "백업 및 복원" }).click();
  const dialog = page.getByRole("dialog", { name: "백업 및 복원" });
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "JSON 백업 다운로드" }).click();
  const buffer = await readFile(await (await download).path());
  const upload = (data: Buffer) => dialog.getByLabel("복원할 프로젝트 백업 선택").setInputFiles({
    name: "test.json", mimeType: "application/json", buffer: data,
  });
  const confirm = dialog.getByRole("button", { name: "새 프로젝트로 복원" });
  await upload(buffer);
  await expect(confirm).toBeEnabled();
  await upload(buffer.subarray(0, 80));
  await expect(dialog.getByRole("alert")).toContainText("JSON");
  await expect(confirm).toBeDisabled();
  await expect(page.locator(".wpProject")).toHaveCount(0);
  await upload(buffer);
  await expect(dialog.getByRole("region")).toContainText("기준 일정");
  await confirm.click();
  await expect(page.locator(".wpTable")).toContainText("설계");
  const other = await page.context().newPage();
  await other.goto("/projects");
  await expect(other.locator(".wpProject option:checked")).toHaveText("테스트 (2)");
  await other.locator(".wpProject select").selectOption("0");
  await expect(other.locator(".wpProject option:checked")).toHaveText("테스트");
  await other.close();
  await page.reload();
  await expect(page.locator(".wpProject option:checked")).toHaveText("테스트 (2)");
});

test("1,000건 복원 후 모바일 WBS·검색·간트의 마지막 업무와 너비 확인", async ({ page }) => {
  await page.route("**/api/openproject", route => route.fulfill({ json: { name: "QA", rows: [], scopes: [] } }));
  await page.goto("/projects");
  await expect(page.locator("header strong")).toHaveText("QA");
  await checkLargeProject(page);
});

test.describe("모바일 인수인계", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("표 붙여넣기 후 다른 담당자의 후속 일정까지 변경하고 일괄 취소·재실행한다", async ({ page }) => {
    await page.goto("/projects");
    await expect(page.locator(".piePlot strong")).toHaveText("10");
    const wbs = page.locator("aside nav").getByText("WBS", { exact: true });
    await wbs.tap();
    await page.locator(".wpPasteButton").evaluate(el => {
      const data = new DataTransfer();
      data.setData("text/plain", [
        "번호\t업무명\t선행 업무 번호\t담당자\t시작일\t종료일",
        "A\t설계 검토\t\t소라\t2026-12-18\t2026-12-20",
        "B\t후속 시험\tA\t준\t2026-12-21\t2026-12-22",
      ].join("\r\n"));
      el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    });
    await page.getByRole("button", { name: "2건 가져오기" }).tap();
    const table = page.locator(".wpTable");
    await page.locator(".wpWbsTools").getByText("선행 대기 · 1").tap();
    await expect(table).toContainText("후속 시험");
    await expect(table).not.toContainText("설계 검토");
    await page.locator(".wpWbsTools").getByText(/^전체 ·/).tap();
    await table.getByRole("button", { name: /설계 검토/ }).tap();
    await page.getByLabel("종료일", { exact: true }).fill("2026-12-22");
    await page.getByRole("button", { name: "변경사항 저장", exact: true }).tap();
    const preview = page.getByRole("dialog", { name: "후속 일정 미리보기" });
    await expect(preview).toContainText("후속 시험");
    await expect(preview).toContainText("2026-12-23 ~ 2026-12-24");
    expect(await preview.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await preview.getByRole("button", { name: "모두 적용 (2건)" }).tap();
    const successor = table.locator("[data-selected]").filter({ hasText: "후속 시험" });
    await expect(successor).toContainText("2026-12-24");
    await page.locator(".wpUndo").tap();
    await expect(successor).toContainText("2026-12-21");
    await page.locator(".wpRedo").tap();
    await expect(successor).toContainText("2026-12-24");
    await page.reload();
    await wbs.tap();
    await expect(successor).toContainText("준");
    await expect(successor).toContainText("2026-12-24");
  });
});

test("휴대폰에서 첫 업무를 바로 열고 보기 범위를 유지한 채 필터만 해제한다", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/projects");
  await expect(page.locator(".piePlot strong")).toHaveText("10");
  await page.locator("aside nav").getByText("WBS", { exact: true }).click();
  const first = page.locator(".wpWbsTitle button[id]").first();
  await expect(first).toBeInViewport({ ratio: 1 });
  await page.getByLabel("저장된 보기").selectOption("0");
  const toggle = page.getByRole("button", { name: "필터 및 도구" });
  await toggle.click();
  await expect(page.locator(".wpPasteButton")).toBeVisible();
  await expect(page.getByRole("button", { name: "기준 일정 저장" })).toBeVisible();
  await page.getByLabel("업무 검색", { exact: true }).fill("#7");
  await toggle.click();
  await expect(page.locator(".wpTools strong")).toHaveText("출시 점검 · 1");
  await page.getByRole("button", { name: /#7.*필터 해제/ }).click();
  await expect(page.locator(".wpTools strong")).toHaveText("출시 점검 · 3");
  await expect(page.getByLabel("저장된 보기")).toHaveValue("0");
  await page.setViewportSize({ width: 1200, height: 800 });
  await expect(page.locator(".wpPasteButton")).toBeVisible();
  await expect(toggle).toBeHidden();
});

test("연속 편집 시 후속 일정 확인 후 이동하고 실제로 바뀐 날짜를 불러온다", async ({page}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const rows = ["기획 검토", "화면 시연", "결과 공유"].map((title, i) => ({
    id: i + 1, title, status: "Backlog", owner: "", kind: "Task", parent: null,
    start: "2027-01-" + (10 + i), end: "2027-01-" + (10 + i),
    description: "", effort: "", version: 1, progress: 0, predecessorIds: i ? [i] : [],
  }));
  await page.route("**/api/openproject", route => route.fulfill({ json: { rows, scopes: [], name: "QA" } }));
  await page.goto("/projects");
  await page.locator("aside nav").getByText("WBS", { exact: true }).click();
  await page.locator("#wp-task-1").click();
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const title = page.getByLabel("업무명", { exact: true });
  await button("+7일").click();
  await button("저장 후 다음").click();
  await button("취소").click();
  await expect(title).toHaveValue("기획 검토");
  await expect(page.getByLabel("시작일", { exact: true })).toHaveValue("2027-01-17");
  await button("저장 후 다음").click();
  await button("모두 적용 (3건)").click();
  await expect(title).toHaveValue("화면 시연");
  await expect(title).toBeFocused();
  await expect(page.getByLabel("시작일", { exact: true })).toHaveValue("2027-01-18");
  await title.press("Control+Shift+Enter");
  await expect(title).toHaveValue("결과 공유");
  await expect(button("저장 후 다음")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator("#wp-task-3")).toBeFocused();
  await page.locator(".wpUndo").click();
  await expect(page.locator(".wpTable")).toContainText("2027-01-10");
  await expect(page.locator(".wpTable")).not.toContainText("2027-01-19");
});

test("연속 편집 시 칸반은 같은 열에서 이동하고 간트는 월별 행 순서를 따른다", async ({page}) => {
  await page.goto("/projects");
  await expect(page.locator(".piePlot strong")).toHaveText("10");
  const nav = page.locator("aside nav");
  const title = page.getByLabel("업무명", { exact: true });
  await nav.getByText("칸반 보드").click();
  await page.locator('.wpBoard [data-task-origin="7"]').click();
  await page.getByRole("dialog").getByRole("combobox", { name: "상태", exact: true }).selectOption("Review");
  await page.getByLabel("업무 담당자").selectOption("owner:소라");
  await title.press("Control+Shift+Enter");
  await expect(title).toHaveValue("출시 준비");
  await page.keyboard.press("Escape");
  await expect(page.locator('.wpBoard [data-task-origin="7"]')).toContainText("소라");
  await nav.getByText("간트차트").click();
  await page.locator('.wpGanttTitle[data-task-origin="1"]').click();
  await page.getByRole("button", { name: "저장 후 다음" }).click();
  await expect(title).toHaveValue("인터뷰 결과 정리");
  await title.fill("인터뷰 확인 완료");
  await title.press("Control+Enter");
  await expect(page.locator('.wpGanttTitle[data-task-origin="2"]')).toContainText("인터뷰 확인 완료");
  await page.locator(".wpUndo").click();
  await expect(page.locator('.wpGanttTitle[data-task-origin="2"]')).toContainText("인터뷰 결과 정리");
});

test("연속 편집에서 미배정 목록만 순회하고 저장 충돌 시 현재 입력을 유지한다", async ({ page, context }) => {
  await page.goto("/projects");
  await expect(page.locator(".piePlot strong")).toHaveText("10");
  await page.getByRole("button", { name: "Switch to English" }).click();
  await page.locator("aside nav").getByText("WBS", { exact: true }).click();
  await page.locator(".wpWbsTools").getByRole("button", { name: /Unassigned/ }).click();
  await page.locator("#wp-task-7").click();
  const advance = page.getByRole("button", { name: "Save and next", exact: true });
  await expect(advance).toContainText("guide", { ignoreCase: true });
  await page.getByRole("button", { name: "Schedule for today" }).click();
  const dates = page.locator(".wpEditor input[type=date]");
  await expect(dates.first()).not.toHaveValue("");
  await expect(dates.last()).toHaveValue(await dates.first().inputValue());
  const other = await context.newPage();
  await other.goto("/projects");
  await expect(other.locator(".piePlot strong")).toHaveText("10");
  await other.locator("aside nav").getByRole("button", { name: "WBS", exact: true }).click();
  await other.locator("#wp-task-7").click();
  await other.locator(".wpEditor input").first().fill("다른 탭의 새 제목");
  await other.locator(".wpSaveTask").click();
  await expect(other.locator("#wp-task-7")).toContainText("다른 탭의 새 제목");
  await advance.click();
  await expect(page.locator(".wpEditor [role=alert]")).toBeVisible();
  await expect(page.getByLabel("Task name", { exact: true })).toHaveValue("Check keyboard navigation");
  await expect(dates.first()).not.toHaveValue("");
});

test("프로젝트 영향은 필터 밖 업무도 포함하고 취소하거나 전체 적용 후 되돌릴 수 있다", async ({page}) => {
  const rows = ["설계 검토", "구축 시험", "사용자 교육"].map((title, i) => ({
    id: i + 1, title, status: "In Progress", owner: "준", kind: "Task", parent: null,
    start: ["2028-02-27", "2028-02-28", "2028-03-01"][i],
    end: ["2028-02-27", "2028-02-29", "2028-03-01"][i],
    description: "", effort: "", version: 1, progress: 0, predecessorIds: i === 1 ? [1] : [],
  }));
  await page.route("**/api/openproject", r => r.fulfill({ json: {rows, scopes: [], name: "QA"} }));
  await page.goto("/projects");
  await page.locator("aside nav").getByText("WBS", {exact:true}).click();
  const query = page.getByLabel("업무 검색", { exact:true });
  await query.fill("설계");
  await page.locator("#wp-task-1").click();
  const end = page.getByLabel("종료일", {exact:true});
  await end.fill("2028-02-29");
  await page.getByRole("button", {name:"프로젝트 영향 보기"}).click();
  const dialog = page.locator(".wpImpact");
  await expect(dialog).toContainText("1일 늦어짐");
  await expect(dialog.locator("time")).toHaveText(["2028-03-01", "2028-03-01", "2028-03-02"]);
  await expect(dialog.getByRole("row", { name:/준/ }).locator("td")).toHaveText(["0일", "2일", "1일"]);
  await dialog.locator("summary").click();
  await expect(dialog.locator("details")).toContainText("구축 시험 · 사용자 교육");
  await page.setViewportSize({width:320,height:568});
  expect(await dialog.locator(".wpImpactBody").evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(end).toHaveValue("2028-02-29");
  await expect(page.locator(".wpUndo")).toHaveCount(0);
  await page.locator(".wpSaveTask").click();
  await dialog.getByRole("button", {name:"모두 적용 (2건)"}).click();
  await page.locator(".wpActiveFilters").click();
  const row = page.locator(".wpTable [data-selected]").filter({hasText:"구축 시험"});
  await expect(row).toContainText("2028-03-01 ~ 2028-03-02");
  await page.locator(".wpUndo").click();
  await expect(row).toContainText("2028-02-28 ~ 2028-02-29");
  await page.locator("#wp-task-3").click();
  await end.fill("2028-03-05");
  await page.locator(".wpInspect").click();
  await expect(dialog.locator("time")).toHaveText(["2028-03-01", "2028-03-05"]);
  await dialog.getByRole("button", {name:"변경사항 저장"}).click();
  await expect(page.locator(".wpTable")).toContainText("2028-03-05");
});

test("결정 이력은 저장 후 검색하고 간트에서 다시 열며 백업한 사본에도 남는다", async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto("/projects");
  await expect(page.locator(".piePlot strong")).toHaveText("10");
  await page.locator("aside nav").getByText("WBS", {exact:true}).click();
  await page.locator("#wp-task-5").click();
  await page.getByRole("button", {name:"+1일",exact:true}).click();
  await page.getByLabel("변경 사유·결정 사항 (선택)").fill("검수일 합의");
  await page.locator(".wpSaveTask").click();
  await page.locator(".wpDecisionLog summary").click();
  const log = page.locator(".wpDecisionLog");
  await expect(log).toContainText("검수일 합의");
  await page.getByLabel("결정 이력 검색").fill("없는 기록");
  await expect(log.getByRole("status")).toContainText("0건");
  await page.getByLabel("결정 이력 검색").fill("검수");
  await log.getByRole("button", {name:/검색 화면 구현/}).click();
  await page.locator(".wpEditor .wpDecisions summary").click();
  await expect(page.locator(".wpEditor .wpDecisions")).toContainText("검수일 합의");
  await page.keyboard.press("Escape");
  await page.reload();
  await page.locator("aside nav").getByText("간트차트").click();
  await log.locator("summary").click();
  await expect(log).toContainText("검수일 합의");
  await page.getByRole("button", { name: /백업 및 복원|Backup and restore/ }).click();
  const save = page.waitForEvent("download");
  await page.getByRole("button", { name: "JSON 백업 다운로드" }).click();
  const buffer = await readFile(await (await save).path());
  await page.getByLabel("복원할 프로젝트 백업 선택").setInputFiles({
    name: "notes.json", mimeType: "application/json", buffer,
  });
  await page.getByRole("button", {name:"새 프로젝트로 복원"}).click();
  await log.locator("summary").click();
  await expect(log).toContainText("검수일 합의");
});

test("WBS 완료와 취소, 진행률 직접 입력, 상위 집계 및 저장", async ({page}) => {
  await page.setViewportSize({width:1440, height:900});
  await page.goto("/projects");
  await expect(page.locator(".piePlot strong")).toHaveText("10");
  const wbs = page.locator("aside nav").getByText("WBS", {exact:true});
  await wbs.click();
  const button = (name:string) => page.getByRole("button", {name, exact:true});
  const parent = page.locator(".wpTable > div").filter({hasText:"제품 개발"});
  await expect(parent.locator(".wpPercent")).toHaveText("63%");
  await button("2.2 완료 처리").click();
  await expect(parent.locator(".wpPercent")).toHaveText("82%");
  await expect(page.locator(".wpRollup")).toContainText("완료 3 / 7");
  await page.reload();
  await wbs.click();
  await button("2.2 완료 취소").click();
  await button("2.2 진행률 수정 40%").click();
  const input = page.locator(".wpPercent input");
  await input.fill("65");
  await input.press("Enter");
  await expect(parent.locator(".wpPercent")).toHaveText("71%");
  await page.setViewportSize({width:390, height:844});
  await page.locator(".wpWbsTitle button[id]").filter({hasText:"모바일 레이아웃 조정"}).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox", {name:"상태", exact:true}).selectOption("Done");
  await expect(dialog.getByLabel("진행률 (%)")).toHaveValue("100");
  await dialog.getByLabel(/완료 처리자/).fill("소라");
  await dialog.getByLabel(/완료 메모/).fill("모바일 화면 검수 완료");
  await button("변경사항 저장").click();
  await expect(dialog).not.toBeVisible();
  await expect(button("2.2 완료 취소")).toBeVisible();
  await page.locator(".wpWbsTitle button[id]").filter({hasText:"모바일 레이아웃 조정"}).click();
  await expect(dialog).toContainText("완료 기록");
  await expect(dialog.getByLabel(/완료 처리자/)).toHaveValue("소라");
  await expect(dialog).toContainText("완료 취소 이력");
  await expect(dialog.getByLabel(/완료 메모/)).toHaveValue("모바일 화면 검수 완료");
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
});
