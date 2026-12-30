import { spawnSync } from 'node:child_process'
import { lstat, readFile } from 'node:fs/promises'
import { win32 } from 'node:path'
import { ticket } from './wbs'

// Both programs are constant. No paths or ticket contents are inserted into a script.
const mac = [
  'try',
  'set selectedFile to choose file with prompt "Folio에서 방금 받은 연결 파일을 선택하세요" of type {"public.json"} default location (path to downloads folder)',
  'return POSIX path of selectedFile',
  'on error number -128',
  'return ""',
  'end try',
].join('\n')

const windows = [
  "$ErrorActionPreference = 'Stop'",
  'Add-Type -AssemblyName System.Windows.Forms',
  '$dialog = New-Object System.Windows.Forms.OpenFileDialog',
  'try {',
  "  $dialog.Title = 'Folio - Select the downloaded connection file'",
  "  $dialog.Filter = 'Folio JSON (*.json)|*.json'",
  "  $dialog.InitialDirectory = Join-Path $HOME 'Downloads'",
  '  if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {',
  '    [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)',
  '    [Console]::WriteLine($dialog.FileName)',
  '  }',
  '} finally { $dialog.Dispose() }',
].join('\n')

export function nativePicker(platform: NodeJS.Platform) {
  if (platform !== 'darwin' && platform !== 'win32') return
  return () => {
    const onMac = platform === 'darwin'
    const program = onMac ? '/usr/bin/osascript'
      : win32.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
    const args = onMac ? ['-e',mac] : ['-NoProfile','-NonInteractive','-STA','-Command',windows]
    const result = spawnSync(program, args, {
      shell:false, encoding:'utf8', stdio:['ignore','pipe','ignore'], timeout:600000,
    })
    if (result.status !== 0) throw Error()
    return result.stdout.replace(/\r?\n$/, '')
  }
}

export async function readTicket(path: string) {
  const info = await lstat(path)
  if (!info.isFile() || info.size > 16384) throw Error()
  return ticket.parse(JSON.parse(await readFile(path,'utf8')))
}

type Ask = (prompt: string) => Promise<string | undefined>
export async function selectTicket(ask: Ask, pick: (() => string) | undefined, log = console.log) {
  for (;;) {
    const raw = await ask(pick ? 'Enter로 연결 파일 선택 · 파일 끌어놓기 · q로 종료'
      : '연결 파일을 끌어놓고 Enter를 누르세요. 파일 없이 Enter를 누르면 종료합니다.')
    if (raw === undefined || /^q$/i.test(raw) || (!raw && !pick)) return
    let path = raw.replace(/^(['"])(.*)\1$/, '$2')
    if (!raw && pick) {
      try {
        path = pick()
      } catch {
        log('파일 선택 창을 열 수 없습니다. 연결 파일을 이 창에 직접 끌어놓으세요.')
        pick = undefined
        continue
      }
      if (!path) {
        log('선택을 취소했습니다. 다시 선택하거나 q로 종료하세요.')
        continue
      }
    }
    try {
      return await readTicket(path)
    } catch {
      // Only terminal drops may contain shell escaping. The picker returns an exact path.
      if (raw && process.platform !== 'win32' && path.includes('\\')) {
        const setup = await readTicket(path.replace(/\\(.)/g, '$1')).catch(() => undefined)
        if (setup) return setup
      }
      log('연결 파일을 읽을 수 없습니다. Folio에서 받은 JSON 파일을 다시 선택하세요.')
    }
  }
}
