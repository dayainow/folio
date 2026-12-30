import { test, expect } from "@playwright/test";
import { checkLargeProject } from "./large-project";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import JSZip from "jszip";

test.use({ locale: "ko-KR" });

test("offline ZIP opens eight views without network or browser storage", async ({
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
    const find = page.getByRole("button", { name: "메뉴 및 업무 찾기" });
    await find.focus();
    await page.keyboard.press("Control+k");
    const query = page.getByRole("combobox", { name: "메뉴 및 업무 찾기" });
    await expect(query).toBeFocused();
    await query.fill("2.3");
    await query.press("Enter");
    await expect(page.getByLabel("업무명", { exact: true })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(find).toBeFocused();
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
    await page.getByRole("button", { name: "변경사항 저장", exact: true }).click();
    const table = page.locator(".wpTable");
    await table.getByText("오프라인 변경", { exact: false }).first().click();
    await page.getByLabel("업무명", { exact: true }).fill("두 번째 변경");
    await page.getByRole("button", { name: "변경사항 저장", exact: true }).click();
    await page.locator(".wpUndo").click();
    await expect(table).toContainText("오프라인 변경");
    await page.locator(".wpUndo").click();
    await expect(table).toContainText("키보드 탐색 점검");
    await page.locator(".wpRedo").click();
    await expect(table).toContainText("오프라인 변경");
    await table.getByText("오프라인 변경", { exact: false }).first().click();
    await page.getByRole("button", { name: "변경사항 저장", exact: true }).click();
    await expect(page.locator(".wpRedo")).toHaveCount(0);
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 850 });
      for (const name of [
        "칸반 보드",
        "WBS",
        "간트차트",
        "캘린더",
        "로드맵",
        "주간 배정",
        "내 업무",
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
    const mine = page.locator(".wpMyWork");
    await page.getByRole("button", { name: "내 업무", exact: true }).click();
    await mine.getByRole("combobox").selectOption("소라");
    await expect(mine).toContainText("모바일 레이아웃 조정");
    const finish = mine.getByRole("button", { name: "마무리 · 모바일 레이아웃 조정" });
    await finish.click();
    const finishDialog = mine.getByRole("dialog", { name: "업무 마무리" });
    await finishDialog.getByLabel("작업 결과 (선택)").fill("모바일 확인");
    await expect(finishDialog).toBeVisible();
    expect(await finishDialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await finishDialog.getByRole("button", { name: "완료로 저장" }).click();
    await expect(mine.getByText(/모바일 레이아웃 조정 · 100% 완료/)).toBeVisible();
    await mine.getByRole("button", { name: "주간 정리" }).click();
    const weekDraft = mine.getByLabel("주간 정리 내용");
    await expect(weekDraft).toHaveValue(/모바일 레이아웃 조정 — 모바일 확인/);
    await weekDraft.fill("임시 문구");
    await mine.getByRole("button", { name: "닫기", exact: true }).click();
    await page.locator(".wpUndo").click();
    await expect(finish).toBeVisible();
    await mine.getByRole("button", { name: "주간 정리" }).click();
    await expect(weekDraft).not.toHaveValue(/모바일 확인|임시 문구/);
    await mine.getByRole("button", { name: "닫기", exact: true }).click();
    await mine.getByLabel("새 업무명").fill("다음 회의 준비");
    await page.locator("aside nav").getByText("WBS", { exact: true }).click();
    await page.getByRole("button", { name: "내 업무", exact: true }).click();
    await expect(mine.getByLabel("새 업무명")).toHaveValue("다음 회의 준비");
    await mine.getByLabel("새 업무명").press("Enter");
    await expect(mine.getByRole("button", { name: /다음 회의 준비/ })).toBeVisible();
    await page.locator(".wpUndo").click();
    await expect(mine.getByRole("button", { name: /다음 회의 준비/ })).toHaveCount(0);
    await page.getByRole("button", { name: "주간 배정", exact: true }).click();
    await page.getByRole("button", { name: "일정 미정 · 1" }).click();
    await page.locator(".wpWeekTask").getByText("오프라인 변경", { exact: false }).click();
    const editor = page.getByRole("dialog", { name: "업무 상세" });
    const month = await page.evaluate(() => {
      const now = new Date();
      return now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0");
    });
    const day = month + "-17";
    await editor.getByLabel("시작일").fill(day);
    await editor.getByLabel("종료일").fill(month + "-19");
    await editor.getByLabel("업무 담당자").selectOption({ label: "소라" });
    await editor.getByRole("button", { name: "변경사항 저장" }).click();
    await page.getByLabel("날짜로 이동").fill(day);
    await page.getByRole("button", { name: "소라 · " + day + " · 2건 · 겹침" }).click();
    await expect(page.locator(".wpWeekTask")).toHaveCount(2);
    await page.getByRole("button", { name: "WBS에서 보기 · 2.3 오프라인 변경" }).click();
    await expect(table.getByRole("button", { name: /오프라인 변경/ })).toBeFocused();
    // Start a plan after editing a sample task. Neither that edit nor its
    // ancestors, owners and phases should appear in the new project.
    await page.getByRole("button", { name: "Switch to English" }).click();
    await page.getByRole("button", { name: "Find menus and tasks" }).click();
    const search = page.getByRole("dialog", { name: "Find menus and tasks" });
    await search.getByRole("combobox").fill("오프라인 변경");
    await expect(search.getByRole("option")).toHaveCount(1);
    expect(await search.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Find menus and tasks" })).toBeFocused();
    await page.getByRole("button", { name: "Filters & tools" }).click();
    await page.getByRole("button", { name: "Templates" }).click();
    const picker = page.locator(".templateDialog");
    await picker.getByRole("button", { name: "Customer implementation" }).click();
    await picker.getByLabel("Project name").fill("Pilot");
    await picker.getByLabel("Start date").fill("2027-02-01");
    await picker.getByRole("button", { name: "Create project" }).click();
    const chooser = page.getByRole("combobox", { name: "Project", exact: true });
    await expect(chooser.locator("option:checked")).toHaveText("Pilot");
    await expect(table.locator(".wpNumber")).toHaveCount(14);
    await expect(page.getByLabel("Assignee", { exact: true })).not.toContainText("Sora");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export CSV" }).click();
    const plan = await readFile(await (await download).path(), "utf8");
    expect(plan.trim().split("\r\n")).toHaveLength(15);
    expect(plan).toContain("Pilot · Kickoff");
    expect(plan).not.toContain("오프라인 변경");
    for (const name of ["Kanban", "Gantt", "Calendar", "Roadmap", "Weekly workload", "Dashboard", "WBS"]) {
      await page.locator("aside nav").getByRole("button", { name, exact: true }).click();
      await expect(page.locator(".wpTools strong")).toHaveText("All tasks · 14");
      await expect(page.locator(".wpContent")).not.toContainText("오프라인 변경");
      await expect(page.locator(".wpContent")).not.toContainText("Product design");
      if (name === "Dashboard") {
        await expect(page.locator(".wpBar")).toHaveCount(3);
        await expect(page.locator(".piePlot strong")).toHaveText("14");
        await expect(page.locator(".vizArea .vizPeriod")).toContainText("2027. 02/01");
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name).toBe(true);
    }
    await page.getByRole("button", { name: "Backup and restore" }).click();
    const backup = page.getByRole("dialog", { name: "Backup and restore" });
    const json = page.waitForEvent("download");
    await backup.getByRole("button", { name: "Download JSON backup" }).click();
    const buffer = await readFile(await (await json).path());
    await backup.getByLabel("Choose a project backup").setInputFiles({ name: "pilot.json", mimeType: "application/json", buffer });
    await expect(backup.getByRole("region", { name: "Restore preview" })).toContainText("14 tasks");
    await expect(page.locator(".wpProject option")).toHaveCount(2);
    expect(await backup.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await backup.getByRole("button", { name: "Restore as new project" }).click();
    await expect(chooser.locator("option:checked")).toHaveText("Pilot (2)");
    await page.locator(".wpUndo").click();
    await expect(chooser.locator("option:checked")).toHaveText("Pilot");
    await chooser.selectOption("0");
    await expect(table).toContainText("오프라인 변경");
    await expect(table).not.toContainText("Pilot · Kickoff");
    await chooser.selectOption({ label: "Pilot" });
    await page.getByRole("button", { name: "한국어로 전환" }).click();
    await expect(table).toContainText("Pilot · Kickoff");
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "예시 초기화" }).click();
    await expect(page.locator(".wpUndo")).toHaveCount(0);
    await expect(page.locator(".wpProject")).toHaveCount(0);
    await expect(page.locator(".piePlot strong")).toHaveText("10");
    expect(failures).toEqual([]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("offline ZIP pages a 1,000-task backup at phone widths in both languages", async ({ page, context }) => {
  const archive = await JSZip.loadAsync(await readFile("demo/Folio.zip"));
  await context.setOffline(true);
  await page.setContent(await archive.file("Folio.html")!.async("string"));
  await expect(page.locator(".piePlot strong")).toHaveText("10");
  await checkLargeProject(page);
});

test("last week's task moves to completed once and returns on undo", async ({ page, context }) => {
  const dir = await mkdtemp(join(tmpdir(), "folio-carry-"));
  try {
    const archive = await JSZip.loadAsync(await readFile("demo/Folio.zip"));
    const path = join(dir, "Folio.html");
    await writeFile(path, await archive.file("Folio.html")!.async("nodebuffer"));
    await context.setOffline(true);
    await page.clock.setFixedTime(new Date(2026, 11, 21, 12));
    await page.setViewportSize({ width: 320, height: 844 });
    await page.goto(pathToFileURL(path).href);
    await page.getByRole("button", { name: "내 업무", exact: true }).click();
    const mine = page.locator(".wpMyWork");
    await mine.getByRole("combobox").selectOption("소라");
    const summary = async (heading: string) => {
      await mine.getByRole("button", { name: "주간 정리" }).click();
      const draft = await mine.getByLabel("주간 정리 내용").inputValue();
      expect(draft).toContain(heading + "\n• 모바일 레이아웃 조정");
      expect(draft.match(/모바일 레이아웃 조정/g)).toHaveLength(1);
      await mine.getByRole("button", { name: "닫기", exact: true }).click();
    };
    await expect(mine).toContainText("지난주부터");
    await summary("지난주부터 이어진 일");
    await mine.getByRole("button", { name: "마무리 · 모바일 레이아웃 조정" }).click();
    await mine.getByRole("button", { name: "완료로 저장" }).click();
    await summary("이번 주 완료");
    await page.locator(".wpUndo").click();
    await summary("지난주부터 이어진 일");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
