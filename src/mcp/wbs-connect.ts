import { spawnSync } from 'node:child_process'
import { chmod, mkdir, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { profileKey, registration, registrationArgs, scopes } from './wbs-profile'
import { AccessDenied, pair } from './wbs'
import { nativePicker, readTicket, selectTicket } from './wbs-picker'

async function save(input: unknown) {
  const dir = join(homedir(), '.folio', 'connections')
  await mkdir(dir, {recursive:true,mode:0o700})
  await chmod(dir, 0o700)
  const profile = await pair(input)
  const key = profileKey(profile)
  const file = join(dir, key+'.json')
  const temp = file+'.'+process.pid
  await writeFile(temp, JSON.stringify(profile), {flag:'wx',mode:0o600})
  await rename(temp, file)
  return {profile, file, key}
}

function manual({profile, file, key}: Awaited<ReturnType<typeof save>>) {
  console.log('PC에 연결 정보를 저장했습니다. 아래 명령을 확인하고 실행한 뒤 AI 도구를 다시 여세요.')
  if (process.platform === 'win32') console.log('PowerShell에서 실행하세요.')
  console.log(registration(profile,file))
  console.log('등록 명령을 다시 보려면 이 폴더에서 npm run mcp:status -- --check folio-wbs-'+key)
}

async function guided() {
  console.log('설치 완료 · 이 폴더는 연결 후에도 옮기거나 삭제하지 마세요.')
  console.log('Folio → 계정 메뉴 → AI 연결에서 연결 파일을 받으세요. 이미 연결했다면 q로 마치세요.')
  const terminal = createInterface({input:process.stdin, output:process.stdout, crlfDelay:Infinity})
  const lines = terminal[Symbol.asyncIterator]()
  async function ask(prompt: string) {
    process.stdout.write(prompt+' ')
    const line = await lines.next()
    return line.done ? undefined : line.value.trim()
  }
  const confirm = async (prompt: string) => /^(y|yes|예|네)$/i.test(await ask(prompt+' [y/N]') ?? '')
  try {
    let saved
    while (!saved) {
      const setup = await selectTicket(ask, process.stdin.isTTY ? nativePicker(process.platform) : undefined)
      if (!setup) return
      console.log(new URL(setup.endpoint).origin+' · 프로젝트 #'+setup.project+' · '+setup.client)
      const reply = await ask('위 서버에 연결하고 PC에 저장할까요? 같은 계정과 도구의 기존 연결 정보는 교체됩니다. [y 저장 / r 다시 선택 / Enter 취소]')
      if (reply?.toLowerCase() === 'r') continue
      if (!/^(y|yes|예|네)$/i.test(reply ?? '')) {
        console.log('취소했습니다. 연결 파일은 발급 후 10분 안에 다시 사용할 수 있습니다.')
        return
      }
      try {
        saved = await save(setup)
      } catch (error) {
        if (!(error instanceof AccessDenied)) throw error
        console.log('만료되거나 이미 사용된 파일일 수 있습니다. Folio에서 권한을 확인하고 방금 받은 파일을 다시 선택하세요.')
      }
    }
    const {profile,file} = saved
    console.log('PC에 저장했습니다. 허용 범위 · '+scopes[profile.scope])
    if (!await confirm(profile.client+' 사용자 설정에 Folio를 등록할까요? 이미 등록했다면 Enter를 누르세요.')) {
      console.log('AI 도구 설정은 변경하지 않았습니다. 나중에 등록하려면 이 폴더에서 npm run mcp:status를 실행하세요.')
      return
    }
    const {command:[program,...args], paths} = registrationArgs(profile,file)
    const result = spawnSync(program, [...args, ...paths], {stdio:'ignore',timeout:30000,shell:false})
    if (result.status !== 0) {
      console.log('자동 등록을 확인하지 못했습니다. 도구 설치와 기존 등록 여부를 먼저 확인하세요.')
      manual(saved)
      return
    }
    console.log('등록 명령이 완료됐습니다. '+profile.client+'를 다시 열고 “Folio에서 연결된 프로젝트와 내 이름을 알려줘”라고 물어보세요.')
  } finally {
    terminal.close()
  }
}

async function main() {
  if (process.argv.length !== 3) throw Error()
  if (process.argv[2] === '--guided') return guided()
  manual(await save(await readTicket(process.argv[2])))
}
main().catch(() => {
  console.error('연결에 실패했습니다. 네트워크와 PC의 저장 권한을 확인하세요. 연결 파일은 한 번만 사용할 수 있고 10분 후 만료됩니다.')
  process.exitCode = 1
})
