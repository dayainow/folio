import { expect, test } from '@playwright/test'

/**
 * P66 — 시각 회귀 (Chromatic 대체 스냅샷 · Storybook 스토리와 병행)
 * 로컬: npx playwright test e2e/visual-regression.spec.ts --update-snapshots
 */
test.describe('visual regression (P66)', () => {
  test('home first paint snapshot', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-24T10:00:00'))
    await page.addInitScript(() => {
      localStorage.setItem('welcome_seen', '1')
      localStorage.setItem('folio_locale', 'ko')
    })
    await page.goto('/')
    await expect(page.getByRole('banner')).toBeVisible()
    await expect(page.getByRole('button', { name: /통합 검색 열기|Open search/i })).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    await expect(page).toHaveScreenshot('home-banner.png', {
      maxDiffPixelRatio: 0.08,
      fullPage: false,
      clip: { x: 0, y: 0, width: 1280, height: 120 },
    })
  })
})
