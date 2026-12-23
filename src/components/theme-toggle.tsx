'use client'

import { useEffect, useState } from 'react'
import { Contrast, Monitor, Moon, Palette, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useI18n } from '@/components/i18n-provider'
import { announceToScreenReader } from '@/lib/a11y'
import {
  cycleThemePreference,
  getHighContrast,
  getStoredThemePreference,
  toggleHighContrast,
  type ThemePreference,
} from '@/lib/theme'
import { ThemeSettingsPanel } from '@/components/theme-panel'

/** P55/P65 — 테마 순환(Light/Dark/System) + 고대비 + 설정 */
export function ThemeToggle() {
  const { t } = useI18n()
  const [pref, setPref] = useState<ThemePreference>('light')
  const [contrast, setContrast] = useState(false)
  const [panelOpen, setPanelOpen] = useState(false)

  useEffect(() => {
    const sync = () => {
      setPref(getStoredThemePreference())
      setContrast(getHighContrast())
    }
    const initial = window.setTimeout(sync, 0)
    const openPanel = () => setPanelOpen(true)
    window.addEventListener('storage', sync)
    window.addEventListener('folio:open-theme-settings', openPanel)
    return () => {
      window.clearTimeout(initial)
      window.removeEventListener('storage', sync)
      window.removeEventListener('folio:open-theme-settings', openPanel)
    }
  }, [])

  const mode = (value: ThemePreference) => value === 'system' ? t('appearance.system')
    : t(value === 'dark' ? 'settings.themeDark' : 'settings.themeLight')
  const onCycleTheme = () => {
    const next = cycleThemePreference()
    setPref(next)
    announceToScreenReader(mode(next))
  }

  const onToggleContrast = () => {
    const next = toggleHighContrast()
    setContrast(next)
    announceToScreenReader(t(next ? 'appearance.contrastOn' : 'appearance.contrastOff'))
  }
  const themeLabel = t('appearance.switch', { mode: mode(pref) })
  const contrastLabel = t('appearance.contrast')

  return (
    <div className="flex items-center gap-1">
      <Button
        type="button"
        size="icon"
        variant="outline"
        className="min-h-11 min-w-11"
        onClick={onCycleTheme}
        aria-label={themeLabel}
        title={themeLabel}
      >
        {pref === 'dark' ? (
          <Moon className="h-4 w-4" />
        ) : pref === 'system' ? (
          <Monitor className="h-4 w-4" />
        ) : (
          <Sun className="h-4 w-4" />
        )}
      </Button>
      <Button
        type="button"
        size="icon"
        variant={contrast ? 'default' : 'outline'}
        className="min-h-11 min-w-11"
        onClick={onToggleContrast}
        aria-label={contrastLabel}
        aria-pressed={contrast}
        title={contrastLabel}
      >
        <Contrast className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        size="icon"
        variant="outline"
        className="min-h-11 min-w-11"
        onClick={() => setPanelOpen(true)}
        aria-haspopup="dialog"
        aria-label={t('appearance.settings')}
        title={t('appearance.settings')}
      >
        <Palette className="h-4 w-4" />
      </Button>
      <ThemeSettingsPanel open={panelOpen} onClose={() => {
        setPref(getStoredThemePreference())
        setContrast(getHighContrast())
        setPanelOpen(false)
      }} />
    </div>
  )
}
