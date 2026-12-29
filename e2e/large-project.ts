import { expect, type Page } from "@playwright/test";
import { encodeBackup } from "../src/app/projects/project-backup";

// Same synthetic backup and assertions for the standalone HTML and /projects.
export async function checkLargeProject(page: Page) {
  const tasks = Array.from({ length: 1000 }, (_, i) => ({
    id: i + 1, parent: i % 20 ? i - i % 20 + 1 : null,
    title: "QA 업무 " + String(i + 1).padStart(4, "0") + (i % 50 === 0 ? " LongTitle".repeat(12) : ""),
    owner: i % 50 ? "QA" : "아주긴담당자이름Assignee".repeat(6),
    kind: i % 20 ? "Task" : "Phase", status: "In Progress", version: 0, progress: i % 101,
    description: "", effort: "", start: "2026-12-05", end: "2026-12-09",
    predecessorIds: i % 20 > 1 ? [i] : [],
  }));
  const buffer = Buffer.from(encodeBackup({ name: "MobileQA".repeat(7), tasks, baseline: null }));
  await page.setViewportSize({ width: 320, height: 568 });
  await page.getByRole("button", { name: /백업 및 복원|Backup and restore/ }).click();
  await page.locator(".backupDialog input[type=file]").setInputFiles({
    name: "example-".repeat(12) + "1000.json", mimeType: "application/json", buffer,
  });
  const fits = async (selector: string) => {
    const el = page.locator(selector).first();
    await expect(el).toBeVisible();
    expect(await el.evaluate(node => node.scrollWidth <= node.clientWidth + 1), selector).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  };
  await expect(page.locator(".wpRestorePreview")).toContainText("1000");
  await fits(".backupDialog[open]");
  await page.locator(".backupDialog[open] footer .wpPrimary").click();
  const nav = page.locator("aside nav button");
  for (const [width, height] of [[320, 568], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await nav.filter({ hasText: /^WBS$/ }).click();
    await expect(page.locator(".wpTable .wpNumber")).toHaveCount(50);
    await fits(".wpWbs");
    await fits(".wpPages");
    await page.locator(".wpWbs .wpPages select").first().selectOption("19");
    await expect(page.locator(".wpTable .wpNumber").last()).toHaveText("50.19");
    await page.locator(".wpFind").click();
    const input = page.locator(".wpQuick input");
    await input.fill("QA 업무");
    await input.press("ArrowUp");
    const active = page.locator(".wpQuick [aria-selected=true]");
    await expect(active).toContainText("QA 업무 1000");
    await expect(active).toBeInViewport();
    await fits(".wpQuick");
    await input.press("Enter");
    await expect(page.locator("dialog[open] form input").first()).toHaveValue("QA 업무 1000");
    await fits("dialog[open]");
    await page.keyboard.press("Escape");
    await nav.filter({ hasText: /간트차트|Gantt/ }).click();
    await expect(page.locator(".wpSpan")).toHaveCount(50);
    await page.locator(".wpSpan").last().press("ArrowDown");
    await expect(page.locator(".wpSpan").first()).toBeFocused();
    await expect(page.locator(".wpSpan").first()).toBeInViewport();
    await page.locator(".wpGanttDate").first().click();
    await fits(".wpGantt");
    await fits(".wpGanttSteps");
    await page.locator(".wpLanguage").click();
  }
}
