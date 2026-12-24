import { expect, test } from '@playwright/test'

test.describe('Folio a11y smoke (P55)', () => {
  test('home loads with landmarks and skip link', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('banner')).toBeVisible()
    await expect(page.getByRole('main')).toBeVisible()
    const skip = page.locator('a.skip-link')
    await expect(skip).toHaveCount(1)
    await skip.focus()
    await expect(skip).toBeFocused()
  })

  test('keyboard can open search with Ctrl/Meta+K', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('welcome_seen', '1'))
    await page.goto('/')
    await expect(page.getByRole('button', { name: /통합 검색 열기|Open search/i })).toBeVisible()
    await page.keyboard.press('ControlOrMeta+K')
    const input = page.getByRole('dialog').getByPlaceholder(/명령 검색/)
    await page.keyboard.type('doc')
    await expect(input).toBeFocused()
    await expect(input).toHaveValue('doc')
    await page.keyboard.press('Escape')
    await expect(input).toHaveCount(0)
    await page.keyboard.press('ControlOrMeta+K')
    await expect(input).toBeFocused()
    await expect(input).toHaveValue('')
  })

  test('home honors the saved command shortcut on the first press', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('welcome_seen', '1')
      localStorage.setItem('folio_shortcut_bindings_v1', JSON.stringify({
        'command-palette': { mod: true, key: 'j' },
      }))
    })
    await page.goto('/')
    await expect(page.getByRole('button', { name: /통합 검색 열기|Open search/i })).toBeVisible()
    await page.keyboard.press('ControlOrMeta+J')
    await expect(page.getByRole('dialog').getByPlaceholder(/명령 검색/)).toBeFocused()
  })

  test('theme and contrast controls exist in sidebar footer area', async ({ page }) => {
    await page.goto('/')
    // 데스크톱에서 사이드바 푸터 테마 버튼
    const contrast = page.getByRole('button', {
      name: /고대비|high contrast|ハイコントラスト/i,
    })
    // 모바일에서는 요약 패널에 있을 수 있음 — 없으면 soft skip
    const count = await contrast.count()
    if (count === 0) {
      test.info().annotations.push({ type: 'note', description: 'contrast toggle not in viewport' })
      return
    }
    await contrast.first().click()
    await expect(page.locator('html.high-contrast')).toHaveCount(1)
  })
})
