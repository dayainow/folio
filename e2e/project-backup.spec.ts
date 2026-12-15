import { test, expect } from "@playwright/test";

test("새 프로필에서 초안을 미리 보고 취소한 뒤 복원한다", async ({
  page,
  browser,
}) => {
  await page.goto("/projects");
  await page.getByText("제품 출시 예시", { exact: true }).waitFor();
  await page.getByRole("button", { name: "업무 추가", exact: true }).click();
  await page.getByLabel("업무명").fill("이관 점검");
  await page.getByRole("button", { name: "초안 저장", exact: true }).click();
  await page.locator(".draftTools summary").click();
  const download = page.waitForEvent("download");
  await page.getByText("초안 1건 다운로드").click();
  const file = await (await download).path();
  const fresh = await browser.newPage();
  try {
    await fresh.goto(page.url());
    await fresh.locator(".draftTools summary").click();
    const input = fresh.locator(".draftTools input");
    await input.setInputFiles(file);
    await fresh.getByRole("button", { name: "취소", exact: true }).click();
    await expect(fresh.getByText("이관 점검")).toHaveCount(0);
    await input.setInputFiles(file);
    await fresh.getByRole("button", { name: "이 브라우저에 복원" }).click();
    await expect(fresh.locator(".wpTable")).toContainText("이관 점검");
    await expect(input).toHaveCount(0);
    await fresh.reload();
    await expect(fresh.locator(".draftTools button")).toContainText(
      "초안 1건 다운로드",
    );
  } finally {
    await fresh.close();
  }
});
