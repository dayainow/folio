import { test, expect } from "@playwright/test";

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
  await page.getByRole("button", { name: "초안 저장" }).click();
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
  await page.getByRole("button", { name: "초안 저장" }).click();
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
    for (let i = 0; i < 6; i++) {
      await nav.nth(i).click();
      expect(
        await page.evaluate(() => document.body.scrollWidth),
      ).toBeLessThanOrEqual(width);
    }
  }
  await page.setViewportSize({ width: 390, height: 850 });
  await page.getByLabel("저장된 보기").selectOption("0");
  await nav.nth(2).click();
  await page.getByText("모두 접기").click();
  await expect(page.locator(".wpTable")).not.toContainText("긴 제목");
  await page.getByText("모두 펼치기").click();
  await expect(page.locator(".wpTable")).toContainText("긴 제목");
  await nav.nth(4).click();
  await page.locator(".wpDates button").nth(5).click();
  await page.getByLabel("미정 업무 배치").selectOption("2");
  await expect(page.getByLabel("시작일")).toHaveValue(/-06$/);
  await page.getByText("초안 저장").click();
  await nav.nth(3).click();
  await expect(page.locator(".wpTimeline button")).toHaveCount(1);
  await page.locator(".wpUndo").click();
  await expect(page.locator(".wpTimeline button")).toHaveCount(0);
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
