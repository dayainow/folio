'use client'

/**
 * P65 — 테마 / 접근성 설정 패널
 */
import { createPortal } from 'react-dom'
import { useI18n } from '@/components/i18n-provider'
import { useEffect, useLayoutEffect, useId, useRef, useState, type ReactNode } from 'react'
import {
  Copy,
  Download,
  Monitor,
  Moon,
  Palette,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  getHighContrast,
  getStoredThemePreference,
  loadAppearance,
  saveAppearance,
  setHighContrast,
  setStoredThemePreference,
  type AppearancePrefs,
  type FontScale,
  type ReduceMotionPref,
  type ThemePreference,
} from '@/lib/theme'
import {
  applyThemePreset,
  createThemePreset,
  deleteThemePreset,
  exportPresetJson,
  importPresetJson,
  listThemePresets,
  type ThemePreset,
} from '@/lib/theme-presets'
import { cn } from '@/lib/utils'

function PrefButton({
  active,
  onClick,
  children,
  label,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
  label: string
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant={active ? 'default' : 'outline'}
      className="h-9 gap-1.5 text-xs"
      aria-pressed={active}
      aria-label={label}
      onClick={onClick}
    >
      {children}
    </Button>
  )
}

export function ThemeSettingsPanel({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  return open ? createPortal(<ThemeDialog onClose={onClose} />, document.body) : null
}

function ThemeDialog({ onClose }: { onClose: () => void }) {
  const { t } = useI18n()
  const titleId = useId()
  const panel = useRef<HTMLDialogElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [pref, setPref] = useState<ThemePreference>(getStoredThemePreference)
  const [contrast, setContrast] = useState(getHighContrast)
  const [appearance, setAppearance] = useState<AppearancePrefs>(loadAppearance)
  const [presets, setPresets] = useState<ThemePreset[]>(listThemePresets)
  const [name, setName] = useState(t('appearance.defaultName'))
  const [primary, setPrimary] = useState('#0f766e')
  const [accent, setAccent] = useState('#14b8a6')
  const [msg, setMsg] = useState<string | null>(null)

  useLayoutEffect(() => {
    const dialog = panel.current!
    const origin = document.activeElement
    dialog.showModal()
    dialog.querySelector('button')?.focus()
    return () => {
      dialog.close()
      if (origin instanceof HTMLElement && origin.isConnected) origin.focus()
    }
  }, [])

  const updateAppearance = (patch: Partial<AppearancePrefs>) => {
    const next = { ...appearance, ...patch }
    setAppearance(next)
    saveAppearance(next)
  }

  return (
    <dialog
      ref={panel}
      className="m-auto w-full max-w-lg rounded-2xl border bg-background p-0 text-foreground shadow-xl backdrop:bg-black/40"
      aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); onClose() }}
      onClick={event => { if (event.target === event.currentTarget) onClose() }}
    >
      <div className="flex max-h-[92dvh] flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <h2 id={titleId} className="text-sm font-semibold">
              {t('appearance.heading')}
            </h2>
          </div>
          <Button type="button" size="icon" variant="ghost" className="h-8 w-8" onClick={onClose} aria-label={t('common.close')}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="space-y-4 overflow-y-auto px-4 py-3 text-sm">
          <section className="space-y-2" aria-labelledby="theme-mode-label">
            <p id="theme-mode-label" className="text-[11px] font-medium text-muted-foreground">
              {t('appearance.mode')}
            </p>
            <div className="flex flex-wrap gap-1.5">
              <PrefButton
                active={pref === 'light'}
                label={t('settings.themeLight')}
                onClick={() => {
                  setStoredThemePreference('light')
                  setPref('light')
                  setMsg(t('settings.themeLight'))
                }}
              >
                <Sun className="h-3.5 w-3.5" /> {t('settings.themeLight')}
              </PrefButton>
              <PrefButton
                active={pref === 'dark'}
                label={t('settings.themeDark')}
                onClick={() => {
                  setStoredThemePreference('dark')
                  setPref('dark')
                  setMsg(t('settings.themeDark'))
                }}
              >
                <Moon className="h-3.5 w-3.5" /> {t('settings.themeDark')}
              </PrefButton>
              <PrefButton
                active={pref === 'system'}
                label={t('appearance.system')}
                onClick={() => {
                  setStoredThemePreference('system')
                  setPref('system')
                  setMsg(t('appearance.system'))
                }}
              >
                <Monitor className="h-3.5 w-3.5" /> {t('appearance.system')}
              </PrefButton>
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={contrast}
                onChange={(e) => {
                  setHighContrast(e.target.checked)
                  setContrast(e.target.checked)
                  setMsg(t(e.target.checked ? 'appearance.contrastOn' : 'appearance.contrastOff'))
                }}
              />
              {t('appearance.contrast')}
            </label>
          </section>

          <section className="space-y-2 rounded-xl border p-3" aria-labelledby="a11y-label">
            <p id="a11y-label" className="text-[11px] font-medium">
              {t('appearance.accessibility')}
            </p>
            <label className="flex flex-col gap-1 text-[11px]">
              {t('appearance.font')}
              <select
                className="h-8 rounded-md border bg-background px-2 text-xs"
                value={appearance.fontScale}
                onChange={(e) => updateAppearance({ fontScale: e.target.value as FontScale })}
              >
                <option value="sm">{t('appearance.small')}</option>
                <option value="md">{t('appearance.normal')}</option>
                <option value="lg">{t('appearance.large')}</option>
                <option value="xl">{t('appearance.larger')}</option>
              </select>
            </label>
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={appearance.boldText}
                onChange={(e) => updateAppearance({ boldText: e.target.checked })}
              />
              {t('appearance.bold')}
            </label>
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={appearance.strongFocus}
                onChange={(e) => updateAppearance({ strongFocus: e.target.checked })}
              />
              {t('appearance.focus')}
            </label>
            <label className="flex flex-col gap-1 text-[11px]">
              {t('appearance.motion')}
              <select
                className="h-8 rounded-md border bg-background px-2 text-xs"
                value={appearance.reduceMotion}
                onChange={(e) =>
                  updateAppearance({ reduceMotion: e.target.value as ReduceMotionPref })
                }
              >
                <option value="system">{t('appearance.auto')}</option>
                <option value="reduce">{t('appearance.reduce')}</option>
                <option value="no-preference">{t('appearance.allow')}</option>
              </select>
            </label>
          </section>

          <section className="space-y-2 rounded-xl border p-3" aria-labelledby="preset-label">
            <p id="preset-label" className="text-[11px] font-medium">
              {t('appearance.presets')}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1 text-[11px]">
                {t('appearance.name')}
                <Input className="h-8 text-xs" value={name} onChange={(e) => setName(e.target.value)} />
              </label>
              <label className="flex flex-col gap-1 text-[11px]">
                {t('appearance.primary')}
                <Input type="color" className="h-8 p-1" value={primary} onChange={(e) => setPrimary(e.target.value)} />
              </label>
              <label className="flex flex-col gap-1 text-[11px]">
                {t('appearance.accent')}
                <Input type="color" className="h-8 p-1" value={accent} onChange={(e) => setAccent(e.target.value)} />
              </label>
            </div>
            <Button
              type="button"
              size="sm"
              className="h-8 gap-1 text-xs"
              onClick={() => {
                const p = createThemePreset({
                  name: name.trim() || t('appearance.defaultName'),
                  primary,
                  accent,
                  fontScale: appearance.fontScale,
                })
                applyThemePreset(p)
                setPresets(listThemePresets())
                setAppearance(loadAppearance())
                setMsg(t('appearance.saved', { name: p.name }))
              }}
            >
              <Palette className="h-3.5 w-3.5" />
              {t('appearance.save')}
            </Button>
            <ul className="max-h-40 space-y-1 overflow-y-auto">
              {presets.map((p) => (
                <li
                  key={p.id}
                  className={cn(
                    'flex items-center gap-2 rounded-lg border px-2 py-1.5 text-[11px]',
                    appearance.activePresetId === p.id && 'ring-2 ring-ring',
                  )}
                >
                  <span
                    className="h-4 w-4 shrink-0 rounded-full border"
                    style={{ background: p.primary }}
                    aria-hidden
                  />
                  <button
                    type="button"
                    className="min-w-0 flex-1 truncate text-left font-medium"
                    onClick={() => {
                      applyThemePreset(p)
                      setAppearance(loadAppearance())
                      setMsg(t('appearance.applied', { name: p.name }))
                    }}
                  >
                    {p.name}
                  </button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7"
                    aria-label={t('appearance.copy', { name: p.name })}
                    onClick={async () => {
                      const json = exportPresetJson(p)
                      try {
                        await navigator.clipboard.writeText(json)
                        setMsg(t('appearance.copied'))
                      } catch {
                        const blob = new Blob([json], { type: 'application/json' })
                        const url = URL.createObjectURL(blob)
                        const a = document.createElement('a')
                        a.href = url
                        a.download = `folio-theme-${p.name}.json`
                        a.click()
                        URL.revokeObjectURL(url)
                        setMsg(t('appearance.downloaded'))
                      }
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7"
                    aria-label={t('appearance.download', { name: p.name })}
                    onClick={() => {
                      const json = exportPresetJson(p)
                      const blob = new Blob([json], { type: 'application/json' })
                      const url = URL.createObjectURL(blob)
                      const a = document.createElement('a')
                      a.href = url
                      a.download = `folio-theme-${p.name}.json`
                      a.click()
                      URL.revokeObjectURL(url)
                    }}
                  >
                    <Download className="h-3.5 w-3.5" />
                  </Button>
                  {!p.id.startsWith('builtin-') && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-destructive"
                      aria-label={t('appearance.delete', { name: p.name })}
                      onClick={() => {
                        setPresets(deleteThemePreset(p.id))
                        setAppearance(loadAppearance())
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 gap-1 text-xs"
                onClick={() => fileRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" />
                {t('appearance.import')}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-8 text-xs"
                onClick={() => {
                  applyThemePreset(null)
                  setAppearance(loadAppearance())
                  setMsg(t('appearance.cleared'))
                }}
              >
                {t('appearance.clear')}
              </Button>
              <input
                ref={fileRef}
                type="file"
                aria-label={t('appearance.import')}
                accept="application/json,.json"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  if (!file) return
                  try {
                    const text = await file.text()
                    const p = importPresetJson(text)
                    applyThemePreset(p)
                    setPresets(listThemePresets())
                    setAppearance(loadAppearance())
                    setMsg(t('appearance.imported', { name: p.name }))
                  } catch {
                    setMsg(t('appearance.failed'))
                  }
                  e.target.value = ''
                }}
              />
            </div>
          </section>

          <p role="status" className="text-xs text-muted-foreground">{msg}</p>
        </div>
      </div>
    </dialog>
  )
}

export function ThemeSettingsButton({ className }: { className?: string }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const onOpen = () => setOpen(true)
    window.addEventListener('folio:open-theme-settings', onOpen)
    return () => window.removeEventListener('folio:open-theme-settings', onOpen)
  }, [])
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className={cn('h-7 gap-1 px-2 text-[11px]', className)}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Palette className="size-3.5" aria-hidden />
        {t('appearance.mode')}
      </Button>
      <ThemeSettingsPanel open={open} onClose={() => setOpen(false)} />
    </>
  )
}
