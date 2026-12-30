import { createHash } from 'node:crypto'
import { lstat, readFile, readdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { checkConnection, connection, type Connection } from './wbs'

export function profileKey(profile: Connection) {
  const { endpoint, account, client } = profile
  return createHash('sha256').update(JSON.stringify([endpoint, account, client])).digest('hex').slice(0, 12)
}

// Pairing and recovery must point at the same profile, including its optional sheet settings.
export function registrationArgs(profile: Connection, file: string) {
  const name = 'folio-wbs-' + profileKey(profile)
  const commands = {
    Codex: ['codex', 'mcp', 'add', name, '--'],
    'Claude Code': ['claude', 'mcp', 'add', '--scope', 'user', name, '--'],
    'Gemini CLI': ['gemini', 'mcp', 'add', '--scope', 'user', name],
  }
  const paths = [process.execPath, resolve('node_modules/tsx/dist/cli.mjs'), resolve('src/mcp/wbs-stdio.ts'), file]
  return { command: commands[profile.client], paths }
}

export function registration(profile: Connection, file: string) {
  const { command, paths } = registrationArgs(profile, file)
  const quote = (value: string) => "'" + value.replaceAll("'", process.platform === 'win32' ? "''" : "'\\''") + "'"
  return [...command, ...paths.map(quote)].join(' ')
}

export const scopes = { read: '조회만', plan: '팀 메모·변경 제안', progress: '변경 제안과 내 진행률·상태 저장' }
const newFile = 'Folio 계정 메뉴 → AI 연결에서 기존 권한을 확인한 뒤 연결 파일을 새로 받으세요.'
const usage = '사용법  npm run mcp:status 또는 npm run mcp:status -- --check [연결 이름]'

export async function connectionStatus(args: string[], home: string) {
  const [flag, selected] = args
  if (args.length > 2 || (args.length && flag !== '--check') ||
      (selected !== undefined && !/^folio-wbs-[a-f0-9]{12}$/.test(selected))) {
    return { ok: false, lines: [usage] }
  }
  const dir = join(home, '.folio', 'connections')
  let files: string[]
  try {
    files = (await readdir(dir)).filter(f => /^[a-f0-9]{12}\.json$/.test(f)).sort()
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    files = []
  }
  if (!files.length) return { ok: !flag, lines: [
    '이 PC에 저장된 Folio 연결이 없습니다.',
    '계정 메뉴 → AI 연결에서 파일을 받으세요. 아래 명령 뒤에 파일을 끌어놓고 10분 안에 실행하세요.',
    'npm run mcp:connect -- ',
    '팀 계정 없이 체험하려면 npm run mcp:demo -- --ko',
  ] }
  const lines: string[] = []
  const checkServer = flag === '--check' && (!!selected || files.length === 1)
  let ok = true
  for (const filename of files) {
    const name = 'folio-wbs-' + filename.slice(0, 12)
    if (selected && selected !== name) continue
    const file = join(dir, filename)
    let profile: Connection
    try {
      const info = await lstat(file)
      if (!info.isFile() || (process.platform !== 'win32' && (info.mode & 0o077))) {
        lines.push(name + ' · 본인만 읽을 수 있는 일반 파일인지 확인하세요.')
        ok = false
        continue
      }
      profile = connection.parse(JSON.parse(await readFile(file, 'utf8')))
      if (profileKey(profile) + '.json' !== filename) throw Error()
    } catch {
      lines.push(name + ' · 저장 정보를 확인할 수 없습니다. ' + newFile)
      ok = false
      continue
    }
    const expires = new Date(profile.expires * 1000)
    lines.push(name + ' · ' + profile.client + ' · 프로젝트 #' + profile.project + ' · ' + scopes[profile.scope])
    if (!(expires.getTime() > Date.now())) {
      lines.push('만료됨. ' + newFile)
      ok = false
      continue
    }
    if (!checkServer) {
      lines.push('저장된 만료일 ' + expires.toLocaleDateString('ko-KR') +
        ' · 서버 확인 및 등록 명령 보기\nnpm run mcp:status -- --check ' + name)
      continue
    }
    const status = await checkConnection(profile)
    if (status === 'ok') {
      lines.push('Folio 서버 연결을 확인했습니다. AI 도구에 아직 등록하지 않았다면 다음 명령을 실행하세요.',
        registration(profile, file),
        profile.client + '에서 “Folio에서 연결된 프로젝트와 내 이름을 알려줘”라고 물어 등록을 확인하세요.')
    } else {
      ok = false
      lines.push(status === 'denied' ? '연결이 해제됐거나 권한이 부족합니다. ' + newFile
        : status === 'mismatch' ? '계정, 프로젝트 또는 권한이 달라졌습니다. ' + newFile
          : '서버 응답을 확인할 수 없습니다. 네트워크와 Folio 접속을 확인한 뒤 다시 시도하세요.')
    }
  }
  if (!lines.length) return { ok: false, lines: ['해당 연결이 없습니다. npm run mcp:status로 이름을 확인하세요.'] }
  if (!checkServer) lines.unshift(flag ? '여러 연결 중 하나를 선택하세요. 서버에는 접속하지 않았습니다.'
    : '이 PC에 저장된 정보입니다. 서버 연결과 AI 도구 등록은 별도로 확인하세요.')
  return { ok: ok && !(flag && !checkServer), lines }
}
