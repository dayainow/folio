import { test, expect } from "@playwright/test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import JSZip from "jszip";

test("offline ZIP opens six views without network or browser storage", async ({
  page,
  context,
}) => {
  const dir = await mkdtemp(join(tmpdir(), "folio-preview-"));
  try {
    const archive = await JSZip.loadAsync(await readFile("demo/Folio.zip"));
    const path = join(dir, "Folio.html");
    await writeFile(
      path,
      await archive.file("Folio.html")!.async("nodebuffer"),
    );
    const failures: string[] = [];
    page.on("pageerror", (e) => failures.push(e.message));
    page.on("request", (r) => {
      if (/^https?:/.test(r.url())) failures.push(r.url());
    });
    await context.setOffline(true);
    await page.addInitScript(() => {
      for (const key of ["localStorage", "sessionStorage"])
        Object.defineProperty(window, key, {
          get() {
            throw Error("storage denied");
          },
        });
    });
    await page.goto(pathToFileURL(path).href);
    await expect(page.locator(".piePlot strong")).toHaveText("10");
    await page.getByRole("button", { name: /WBS에서 일정 미정/ }).click();
    await expect(page.locator(".wpTable")).toContainText("키보드 탐색 점검");
    const result = page.waitForEvent("download");
    await page.getByRole("button", { name: "CSV 다운로드" }).click();
    const csv = await readFile(await (await result).path(), "utf8");
    expect(csv).toContain("키보드 탐색 점검");
    expect(csv).not.toContain("모바일 레이아웃 조정");
    await page
      .locator(".wpTable button")
      .filter({ hasText: "키보드 탐색 점검" })
      .click();
    await page.getByLabel("업무명", { exact: true }).fill("오프라인 변경");
    await page.getByRole("button", { name: "초안 저장", exact: true }).click();
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 850 });
      for (const name of [
        "칸반 보드",
        "WBS",
        "간트차트",
        "캘린더",
        "로드맵",
        "대시보드",
      ]) {
        await page
          .locator("aside nav")
          .getByRole("button", { name, exact: true })
          .click();
        await expect(page.locator("h1")).toHaveText(name);
        if (name === "칸반 보드")
          await expect(page.locator(".wpBoard")).toContainText("오프라인 변경");
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          name + " " + width,
        ).toBe(true);
      }
    }
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "예시 초기화" }).click();
    await expect(page.locator(".wpUndo")).toHaveCount(0);
    await expect(page.locator(".piePlot strong")).toHaveText("10");
    expect(failures).toEqual([]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
