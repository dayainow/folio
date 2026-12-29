import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { readFile, rename, stat, writeFile } from 'node:fs/promises'
import { connection } from './wbs'
import { binding, googleSheet } from './wbs-sheet'

async function main(){
  const [name,link,file,flag,...extra]=process.argv.slice(2)
  const key=name?.match(/^folio-wbs-([a-f0-9]{12})$/)?.[1]
  if(!key || !link || extra.length || (flag && flag!=='--publish')) throw Error()
  const path=join(homedir(),'.folio','connections',key+'.json')
  const profile=connection.parse(JSON.parse(await readFile(path,'utf8')))
  if(link==='--off'){
    delete profile.sheet
  }else{
    if(profile.scope==='read' || !file || profile.expires*1000<=Date.now())throw Error()
    const url=new URL(link)
    if(url.origin!=='https://docs.google.com')throw Error()
    const gid=new URLSearchParams(url.hash.slice(1)).get('gid')??url.searchParams.get('gid')
    if(!gid || !/^\d+$/.test(gid))throw Error()
    const keyFile=resolve(file)
    if(process.platform!=='win32' && (await stat(keyFile)).mode & 0o077){
      console.error('서비스 계정 키는 소유자만 읽도록 설정하세요.')
      throw Error()
    }
    profile.sheet=binding.parse({spreadsheet:url.pathname.match(/^\/spreadsheets\/d\/([\w-]+)/)?.[1],
      gid:Number(gid),keyFile,publish:flag==='--publish'})
    const port=await googleSheet(profile.sheet)
    const tab=await port.read()
    console.log('연결 탭',JSON.stringify(tab.title),profile.sheet.publish?'진행 현황 쓰기 허용':'읽기 전용')
  }
  const temp=path+'.'+process.pid
  await writeFile(temp,JSON.stringify(profile),{flag:'wx',mode:0o600})
  await rename(temp,path)
  console.log('설정이 저장됐습니다. 실행 중인 MCP 서버를 다시 시작하세요.')
}
main().catch(()=>{
  console.error('연결 이름, 제안 권한, gid가 있는 시트 주소, 서비스 계정 파일과 시트 공유 권한을 확인하세요.')
  process.exitCode=1
})
