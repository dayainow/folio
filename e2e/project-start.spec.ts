import { test, expect } from "@playwright/test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import JSZip from "jszip";

test.use({ locale: "ko-KR" });

test("체험판에서 일정을 지정한 뒤 JSON으로 전체 앱에 이어서 작업한다", async ({ page }) => {
  const dir = await mkdtemp(join(tmpdir(), "folio-start-"));
  try {
    const archive = await JSZip.loadAsync(await readFile("demo/Folio.zip"));
    const file = join(dir, "Folio.html");
    await writeFile(file, await archive.file("Folio.html")!.async("nodebuffer"));
    await page.goto(pathToFileURL(file).href);
    await page.getByRole("button", { name: /WBS에서 일정 미정/ }).click();
    await page.locator(".wpTable button").filter({ hasText: "키보드 탐색 점검" }).click();
    const editor = page.getByRole("dialog");
    await editor.getByLabel("시작일").fill("2028-02-17");
    await editor.getByLabel("종료일").fill("2028-02-19");
    await editor.getByRole("button", { name: "변경사항 저장" }).click();
    await page.getByRole("button", { name: "간트차트에서 새 일정 보기" }).click();
    await expect(page.locator(".wpContent")).toContainText("2028년 2월");
    await page.getByRole("button", { name: "백업 및 복원" }).click();
    const save = page.waitForEvent("download");
    await page.getByRole("button", { name: "JSON 백업 다운로드" }).click();
    const path = join(dir, "demo.json");
    await (await save).saveAs(path);
    await page.goto("/projects");
    await expect(page.locator(".piePlot strong")).toHaveText("10");
    await page.getByRole("button", { name: "백업 및 복원" }).click();
    await page.getByLabel("복원할 프로젝트 백업 선택").setInputFiles(path);
    await page.getByRole("button", { name: "새 프로젝트로 복원" }).click();
    await expect(page.locator(".wpTable")).toContainText("2028-02-19");
    await page.reload();
    await page.locator("aside nav").getByText("WBS", { exact: true }).click();
    await expect(page.locator(".wpTable [data-selected]").filter({ hasText: "키보드 탐색 점검" }))
      .toContainText("2028-02-17 ~ 2028-02-19");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
