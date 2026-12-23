import { expect, test, type Page } from "@playwright/test";

// Only run against a disposable team directory and synthetic credentials.
test.use({ locale: "ko-KR", trace: "off" });
test("두 팀원이 같은 업무를 편집해도 먼저 공유한 버전과 내 초안이 모두 남는다", async ({ browser, baseURL }) => {
  test.skip(!process.env.FOLIO_QA_KEYS || !baseURL?.startsWith("http://127.0.0.1:"));
  test.setTimeout(60000);
  const keys = JSON.parse(process.env.FOLIO_QA_KEYS!);
  const a = await browser.newPage({ baseURL, locale: "ko-KR" });
  const b = await browser.newPage({ baseURL, locale: "ko-KR", viewport: { width: 390, height: 844 } });
  const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
  const connect = async (page: Page, key: string) => {
    await button(page, "팀 공유").click();
    await page.getByLabel("개인 키").fill(key);
    await button(page, "최신본 확인").click();
    await expect(page.locator(".teamDialog")).toContainText("접속자", { timeout: 10000 });
  };
  const edit = async (page: Page, title: string) => {
    await page.locator("aside nav").getByText("WBS", { exact: true }).click();
    await page.locator(".wpWbsTitle button[id]").first().click();
    await page.getByLabel("업무명", { exact: true }).fill(title);
    await button(page, "변경사항 저장").click();
    await expect(page.locator(".wpTable")).toContainText(title);
  };
  try {
    await Promise.all([a.goto("/projects"), b.goto("/projects")]);
    await expect(a.locator(".piePlot strong")).toHaveText("10");
    await connect(a, keys.Sora);
    await expect(a.locator(".wpRestorePreview")).toHaveCount(0);
    await button(a, "전체 업무 공유").click();
    await expect(a.locator(".teamDialog")).toContainText("공유했습니다");
    await a.keyboard.press("Escape");
    await connect(b, keys.Jun);
    await button(b, "최신본을 사본으로 열기").click();
    await Promise.all([edit(a, "소라의 변경"), edit(b, "준의 변경")]);
    await Promise.all([connect(a, keys.Sora), connect(b, keys.Jun)]);
    await a.getByLabel("공유 메모 (선택)").fill("설계 명칭 확정");
    await button(a, "전체 업무 공유").click();
    await expect(a.locator(".teamDialog")).toContainText("v2");
    await button(b, "전체 업무 공유").click();
    await expect(b.locator(".teamDialog")).toContainText("먼저 공유");
    await expect(b.locator(".wpTable")).toContainText("준의 변경");
    expect(await b.locator(".teamDialog").evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await button(b, "최신본을 사본으로 열기").click();
    await expect(b.locator(".wpTable")).toContainText("소라의 변경");
    await b.locator(".wpWbsTitle button[id]").first().click();
    await b.getByLabel("변경 사유·결정 사항 (선택)").fill("검수일 합의");
    await button(b, "+1일").click();
    await b.locator(".wpSaveTask").click();
    await connect(b, keys.Jun);
    await b.getByLabel("공유 메모 (선택)").fill("검수 일정 반영");
    await button(b, "전체 업무 공유").click();
    await expect(b.locator(".teamDialog")).toContainText("v3");
    await button(b, "공유 이력 보기").click();
    const history = b.locator(".wpHistory");
    await expect(history).toContainText("공유자 · Jun");
    await expect(history).toContainText("검수 일정 반영");
    await expect(history.locator(".wpHistoryItem")).toHaveCount(1);
    await expect(history).toContainText("검수일 합의");
    await history.getByRole("combobox").selectOption("first");
    await expect(history).toContainText("v1 → v3");
    await expect(history).toContainText("제품 설계 → 소라의 변경");
    await button(b, "날짜 변경만").click();
    await expect(history.locator(".wpHistoryItem")).toHaveCount(1);
    expect(await b.locator(".teamDialog").evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await button(b, "이전 버전").click();
    await expect(history).toContainText("공유자 · Sora");
    await expect(history).toContainText("설계 명칭 확정");
    await b.keyboard.press("Escape");
    await button(b, "2.2 완료 처리").click();
    await connect(b, keys.Jun);
    await button(b, "전체 업무 공유").click();
    await expect(b.locator(".teamDialog")).toContainText("v4");
    await a.keyboard.press("Escape");
    await connect(a, keys.Sora);
    await button(a, "최신본을 사본으로 열기").click();
    await expect(button(a, "2.2 완료 취소")).toBeVisible();
    await expect(a.locator(".wpRollup")).toContainText("완료 3 / 7");
    await expect(a.locator(".wpTable > div").filter({hasText:"제품 개발"}).locator(".wpPercent")).toHaveText("82%");
    await b.reload();
    await b.locator("aside nav").getByText("WBS", { exact: true }).click();
    await b.locator(".wpProject select").selectOption({ index: 1 });
    await expect(b.locator(".wpTable")).toContainText("준의 변경");
  } finally {
    await Promise.all([a.close(), b.close()]);
  }
});
