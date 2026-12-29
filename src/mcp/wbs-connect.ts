import { createHash } from 'node:crypto'
import { chmod, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { pair } from './wbs'

async function main() {
  if (process.argv.length !== 3) throw Error()
  const dir = join(homedir(),'.folio','connections')
  await mkdir(dir,{recursive:true,mode:0o700})
  await chmod(dir,0o700)
  const profile = await pair(JSON.parse(await readFile(process.argv[2],'utf8')))
  const key = createHash('sha256').update(JSON.stringify([profile.endpoint,profile.account,profile.client])).digest('hex').slice(0,12)
  const file = join(dir,key+'.json')
  const temp = file+'.'+process.pid
  await writeFile(temp,JSON.stringify(profile),{flag:'wx',mode:0o600})
  await rename(temp,file)
  const quote = (value:string) => "'"+value.replaceAll("'", "'\\''")+"'"
  const runner = [process.execPath,resolve('node_modules/tsx/dist/cli.mjs'),resolve('src/mcp/wbs-stdio.ts'),file].map(quote).join(' ')
  const name = 'folio-wbs-'+key
  const commands = {
    Codex:'codex mcp add '+name+' -- ',
    'Claude Code':'claude mcp add --scope user '+name+' -- ',
    'Gemini CLI':'gemini mcp add --scope user '+name+' ',
  }
  console.log('연결 파일을 저장했습니다. 다음 명령을 터미널에서 실행한 뒤 AI 도구를 다시 여세요.')
  console.log(commands[profile.client]+runner)
}
main().catch(() => {
  console.error('연결에 실패했습니다. Folio 계정 메뉴에서 새 연결 파일을 받고 10분 안에 npm run mcp:connect -- <파일>을 실행하세요.')
  process.exitCode = 1
})
