import { join, resolve } from 'node:path'
import { readFile, rename, writeFile } from 'node:fs/promises'
import { connection } from './wbs'
import { googleSheet, inspectSheet, sheetBinding, SheetError, type Binding } from './wbs-sheet'

async function check(config:Binding){
  const port=await googleSheet(config)
  const tab=await port.read()
  const {headerRow,count,hasProgressColumns,warnings}=inspectSheet(tab)
  console.log('탭',JSON.stringify(tab.title),'· 제목 행',headerRow,'· 업무명 있는 행',count)
  if(!count)console.log('비교할 업무명이 없습니다. 한 행에 업무 하나가 있는 상세 탭인지 확인하세요.')
  for(const issue of warnings){
    const more=issue.count-issue.rows.length
    console.log(issue.rows.join(', ')+'행'+(more?' 외 '+more+'건':''),issue.reason)
  }
  if(!hasProgressColumns){
    const message='진행 현황 반영에는 Folio ID와 진행률 또는 상태 열이 필요합니다.'
    if(config.publish)throw new SheetError(message)
    console.log(message)
  }
}

export async function runSheetCommand(args:string[],home:string){
  const [name,link,file,flag,...extra]=args
  const defaultFile=join(home,'.folio','sheets-key.json')
  if(name==='--check'){
    if(!link || flag!==undefined || file?.startsWith('--') || file==='')throw new SheetError('사용법  npm run mcp:sheet -- --check "시트 주소" [키 파일 경로]')
    await check(sheetBinding(link,resolve(file??defaultFile)))
    console.log('읽기 전용 검사를 마쳤습니다. 설정은 변경하지 않았습니다.')
    return
  }
  const key=name?.match(/^folio-wbs-([a-f0-9]{12})$/)?.[1]
  if(!key || !link || extra.length || (flag!==undefined && flag!=='--publish') ||
    file==='' || (file?.startsWith('--') && (file!=='--publish' || flag!==undefined)) ||
    (link==='--off' && file!==undefined))
    throw new SheetError('연결 이름과 탭 주소를 확인하세요. 읽기 점검은 --check 뒤에 주소만 입력하세요.')
  const path=join(home,'.folio','connections',key+'.json')
  const profile=connection.parse(JSON.parse(await readFile(path,'utf8')))
  if(link==='--off'){
    delete profile.sheet
  }else{
    if(profile.expires*1000<=Date.now())throw new SheetError('Folio 계정 메뉴의 AI 연결에서 새 연결 파일을 받으세요.')
    if(profile.scope==='read')throw new SheetError('팀 메모·변경 제안 권한이 있는 Folio 연결을 선택하세요.')
    const keyFile=file && file!=='--publish'?resolve(file):defaultFile
    profile.sheet=sheetBinding(link,keyFile,file==='--publish'||flag==='--publish')
    await check(profile.sheet)
    console.log(profile.sheet.publish?'진행 현황 쓰기 허용 설정':'읽기 전용')
  }
  const temp=path+'.'+process.pid
  await writeFile(temp,JSON.stringify(profile),{flag:'wx',mode:0o600})
  await rename(temp,path)
  console.log('설정이 저장됐습니다. 실행 중인 MCP 서버를 다시 시작하세요.')
}
