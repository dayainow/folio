import { readFile, stat } from 'node:fs/promises'
import { z } from 'zod'

export const binding = z.object({
  spreadsheet:z.string().regex(/^[A-Za-z0-9_-]{10,200}$/),
  gid:z.number().int().nonnegative(), keyFile:z.string().min(1), publish:z.boolean(),
})
export type Binding = z.infer<typeof binding>
export type Cell = {
  userEnteredValue?: {stringValue?:string; numberValue?:number; formulaValue?:string; boolValue?:boolean}
  formattedValue?:string
  effectiveFormat?:{numberFormat?:{type?:string}}
  dataValidation?:unknown
  chipRuns?:unknown[]
  textFormatRuns?:unknown[]
}
export type Sheet = {title:string; rows:Cell[][]}
export type Update = {row:number; column:number; id:number; field:string; before:string; after:string; value:string|number}
export type SheetPort = {read:()=>Promise<Sheet>; publish?:(updates:Update[])=>Promise<void>}

export class SheetError extends Error {}

export function sheetBinding(link:string,keyFile:string,publish=false):Binding {
  const invalid=new SheetError('연결할 탭을 선택하고 gid가 포함된 Google Sheets 주소를 복사하세요.')
  if(!URL.canParse(link))throw invalid
  const url=new URL(link)
  const match=url.pathname.match(/^\/spreadsheets\/(?:u\/\d+\/)?d\/([\w-]+)(?:\/|$)/)
  const ids=[...url.searchParams.getAll('gid'),...new URLSearchParams(url.hash.slice(1)).getAll('gid')]
  if(url.origin!=='https://docs.google.com' || url.username || url.password || !match ||
    !ids.length || new Set(ids).size!==1 || !/^\d+$/.test(ids[0]))throw invalid
  const result=binding.safeParse({spreadsheet:match[1],gid:Number(ids[0]),keyFile,publish})
  if(!result.success)throw invalid
  return result.data
}

// A missing Sheets key should not stop unrelated WBS tools from starting.
// Retry setup after a failed load so repairing the local key does not require a restart.
export function connectedSheet(config:Binding):SheetPort {
  let pending:Promise<SheetPort> | undefined
  const load=()=>pending??=googleSheet(config).catch(error=>{
    pending=undefined
    throw error
  })
  const read=async()=>(await load()).read()
  if(!config.publish)return {read}
  return {read,publish:async updates=>(await load()).publish!(updates)}
}

const key = z.object({type:z.literal('service_account'),client_email:z.string().email(),private_key:z.string().min(1)})
export async function googleSheet(config:Binding):Promise<SheetPort> {
  const {JWT}=await import('google-auth-library')
  const info=await stat(config.keyFile).catch(()=>null)
  if(!info?.isFile())throw new SheetError('서비스 계정 JSON 파일을 찾을 수 없습니다. 키 파일 경로를 확인하세요.')
  if(process.platform!=='win32' && (info.mode & 0o077))
    throw new SheetError('서비스 계정 키는 소유자만 읽도록 설정하세요.')
  let account:z.infer<typeof key>
  try{
    account=key.parse(JSON.parse(await readFile(config.keyFile,'utf8')))
  }catch{
    throw new SheetError('서비스 계정 JSON 형식과 읽기 권한을 확인하세요.')
  }
  // Even on a publishing connection, reading a tab only needs a read-only token.
  const authorize=(write:boolean)=>new JWT({email:account.client_email,key:account.private_key,
    scopes:['https://www.googleapis.com/auth/spreadsheets'+(write?'':'.readonly')]})
  const reader=authorize(false)
  let writer:InstanceType<typeof JWT> | undefined
  const root='https://sheets.googleapis.com/v4/spreadsheets/'+config.spreadsheet
  async function send(suffix:string,body:unknown) {
    try {
      const auth=suffix===':batchUpdate' ? (writer??=authorize(true)) : reader
      const token=(await auth.getAccessToken()).token
      if(!token)throw Error()
      const response=await fetch(root+suffix,{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)})
      if(!response.ok && suffix.startsWith(':getByDataFilter')){
        if(response.status===429 || response.status>=500)
          throw new SheetError('Google Sheets에 잠시 후 다시 연결해 보세요.')
        if(response.status===403 || response.status===404)
          throw new SheetError('스프레드시트 주소, 서비스 계정의 파일 공유 권한과 Sheets API 사용 설정을 확인하세요.')
        if(response.status===400)throw new SheetError('선택한 탭의 gid와 조회 범위를 확인하세요.')
      }
      if(!response.ok)throw Error()
      return await response.json()
    }catch(error){
      if(error instanceof SheetError)throw error
      if(suffix.startsWith(':getByDataFilter'))throw new SheetError('Google Sheets 조회에 실패했습니다. 서비스 계정 인증과 네트워크를 확인하세요.')
      throw new SheetError('Google Sheets 연결과 공유 권한을 확인하세요. 저장 요청 뒤에는 재시도 전에 다시 비교하세요.')
    }
  }
  const read=async()=>{
    const fields='sheets(properties(sheetId,title),data(rowData(values(userEnteredValue,formattedValue,effectiveFormat(numberFormat(type)),dataValidation,chipRuns,textFormatRuns))))'
    const data=await send(':getByDataFilter?fields='+encodeURIComponent(fields),{
      dataFilters:[{gridRange:{sheetId:config.gid,startRowIndex:0,endRowIndex:1001,startColumnIndex:0,endColumnIndex:26}}],
    })
    const tab=data.sheets?.[0]
    if(tab?.properties?.sheetId!==config.gid || !tab.data?.[0]?.rowData)throw new SheetError('연결한 WBS 탭과 헤더를 확인하세요.')
    const rows:Cell[][]=tab.data[0].rowData.map((row:{values?:Cell[]})=>row.values??[])
    return {title:tab.properties.title as string,rows}
  }
  if(!config.publish)return {read}
  return {read,publish:async updates=>{
    await send(':batchUpdate',{requests:updates.map(u=>({updateCells:{
      start:{sheetId:config.gid,rowIndex:u.row-1,columnIndex:u.column},
      rows:[{values:[{userEnteredValue:typeof u.value==='number'?{numberValue:u.value}:{stringValue:u.value}}]}],
      fields:'userEnteredValue',
    }}))})
  }}
}

const aliases:Record<string,string[]> = {
  id:['folioid','업무번호','업무id','taskid'],version:['folio버전','folioversion'],
  title:['업무명','업무','할일','과제명','작업명','title'],owner:['담당자','담당','owner'],
  start:['시작일','start'],end:['종료일','마감일','완료예정일','end'],
  progress:['진행률','진척률','progress'],status:['상태','진행상태','status'],
}
const status:Record<string,string> = {'Backlog':'대기','In Progress':'진행 중','Review':'검토','Blocked':'차단','Done':'완료'}
function value(c?:Cell) {
  const raw=c?.userEnteredValue
  if(raw?.formulaValue)return ''
  if(raw?.numberValue!==undefined && c?.effectiveFormat?.numberFormat?.type==='DATE'){
    const date=new Date(Date.UTC(1899,11,30)+Math.floor(raw.numberValue)*86400000)
    return Number.isFinite(date.getTime())?date.toISOString().slice(0,10):'invalid'
  }
  return String(raw?.stringValue??raw?.numberValue??c?.formattedValue??'').trim()
}
function columns(row:Cell[]) {
  const result:Record<string,number>={}
  row.forEach((cell,index)=>{
    const name=value(cell).replace(/\s/g,'').toLowerCase()
    for(const [k,names] of Object.entries(aliases)){
      if(names.includes(name))result[k]=k in result?-1:index
    }
  })
  return result
}

export type Task = {
  id:number;version:number;title:string;owner:string;start:string;end:string;progress:number|null;status:string
  reviewer?:string | null
  predecessors?:number[]
  predecessorLagDays?:Record<string,number>
}
function layout(sheet:Sheet){
  const header=sheet.rows.slice(0,10).findIndex(row=>{
    const cols=columns(row)
    // A lone 할 일 can also be a status or a section heading.
    return 'title' in cols && (value(row[cols.title]).replace(/\s/g,'')!=='할일' || Object.keys(cols).length>1)
  })
  if(header<0)throw new SheetError('첫 10행 A~Z에 업무명 열이 있는 상세 탭을 선택하세요. 할 일 열은 담당자나 날짜 등 다른 업무 열과 함께 사용하세요.')
  const cols=columns(sheet.rows[header])
  if(Object.values(cols).some(i=>i<0))throw new SheetError('중복된 열 이름을 확인하세요.')
  return {header,cols,hasProgressColumns:'id' in cols && ('progress' in cols || 'status' in cols)}
}

export function inspectSheet(sheet:Sheet){
  const {header,cols,hasProgressColumns}=layout(sheet)
  let count=0
  const ids=new Map<string,number[]>()
  const issues=new Map<string,number[]>()
  function flag(reason:string,row:number){
    if(!issues.has(reason))issues.set(reason,[])
    issues.get(reason)!.push(row)
  }
  sheet.rows.slice(header+1).forEach((cells,index)=>{
    const row=header+index+2
    const title=value(cells[cols.title])
    const id=value(cells[cols.id])
    if(title)count++
    if(cells[cols.title]?.userEnteredValue?.formulaValue || cells[cols.id]?.userEnteredValue?.formulaValue)
      flag('업무명 또는 번호가 수식입니다. 직접 입력한 값만 비교합니다.',row)
    else if(!title && id)flag('번호에 해당하는 업무명을 입력하세요.',row)
    if(!title && !id)return
    if(id && id!=='+'){
      const ref=id.replace(/^#/,'')
      if(!/^[1-9]\d*$/.test(ref))flag('기존 업무는 Folio 번호, 새 업무는 +를 사용하세요.',row)
      else{
        if(!ids.has(ref))ids.set(ref,[])
        ids.get(ref)!.push(row)
      }
    }
    if(['start','end'].some(field=>{
      const date=value(cells[cols[field]])
      return date && !z.iso.date().safeParse(date).success
    }))flag('날짜 셀이나 YYYY-MM-DD 형식을 사용하세요.',row)
  })
  for(const rows of ids.values()){
    if(rows.length>1)for(const row of rows)flag('같은 Folio 번호가 여러 행에 있습니다.',row)
  }
  const warnings=[...issues].map(([reason,rows])=>({
    reason,count:rows.length,rows:rows.sort((a,b)=>a-b).slice(0,5),
  }))
  return {headerRow:header+1,count,hasProgressColumns,warnings}
}

const planFields=['title','owner','start','end'] as const
type PlanValues=Partial<Pick<Task,typeof planFields[number]>>
type PlanChange=PlanValues & {id?:number;version?:number}

export function compare(sheet:Sheet,tasks:Task[],direction:'plan'|'progress',selected?:number[]){
  const {header,cols,hasProgressColumns}=layout(sheet)
  if(direction==='progress' && !hasProgressColumns)
    throw Error('진행 현황 반영에는 Folio ID와 진행률 또는 상태 열이 필요합니다.')
  const byId=new Map(tasks.map(t=>[t.id,t]))
  const input=sheet.rows.slice(header+1).map((cells,i)=>{
    const get=(k:string)=>value(cells[cols[k]])
    const ref=get('id').replace(/^#(?=[1-9]\d*$)/,'')
    const title=get('title')
    const matches=ref?[]:tasks.filter(t=>t.title===title)
    const task=/^[1-9]\d*$/.test(ref)?byId.get(Number(ref)):matches.length===1?matches[0]:undefined
    return {row:header+2+i,cells,get,ref,title,task}
  })
  const counts=new Map<number,number>()
  for(const r of input)if(r.task)counts.set(r.task.id,(counts.get(r.task.id)??0)+1)
  const conflicts:{row:number;reason:string}[]=[]
  const changes:PlanChange[]=[]
  const updates:Update[]=[]
  const sourceRows:number[]=[]
  for(const {row,cells,get,ref,title,task} of input){
    if(selected && !selected.includes(row))continue
    if(!ref && !title && !cells[cols.title]?.userEnteredValue?.formulaValue)continue
    const skip=(reason:string)=>{conflicts.push({row,reason})}
    if(cells[cols.id]?.userEnteredValue?.formulaValue || !title){skip('업무 번호 수식 또는 업무명 확인');continue}
    if(task && counts.get(task.id)!==1){skip('같은 업무가 여러 행에 있습니다.');continue}
    if(!task && (ref!=='+' || direction==='progress')){
      skip(!ref && direction==='plan'?'같은 이름의 업무를 특정할 수 없습니다. 기존 업무는 번호를, 새 업무는 +를 입력하세요.':
        'Folio 업무 번호를 확인하세요.')
      continue
    }
    if(cells[cols.version]?.userEnteredValue?.formulaValue){skip('버전 수식 확인');continue}
    if(task && get('version') && String(task.version)!==get('version')){skip('Folio에서 변경된 버전입니다.');continue}
    if(task && title!==task.title && !get('version')){skip('업무명 불일치. Folio 번호와 버전을 확인하세요.');continue}
    if(direction==='plan'){
      if(!task && (tasks.some(t=>t.title===title) || input.filter(t=>t.title===title).length>1)){skip('신규 업무명 중복');continue}
      const patch:PlanValues={}
      for(const field of planFields){
        const v=get(field)
        if(v && v!==task?.[field])patch[field]=v
      }
      if([patch.start,patch.end].some(d=>d && !z.iso.date().safeParse(d).success)){skip('날짜 형식 확인');continue}
      if(Object.keys(patch).length){
        if(task && (task.progress===null || ['Review','Done'].includes(task.status))){skip('상위·검토·완료 업무 보호');continue}
        const start=patch.start??task?.start
        const end=patch.end??task?.end
        if((patch.start || patch.end) && start && end && start>end){skip('시작일이 종료일보다 늦습니다.');continue}
        changes.push(task?{id:task.id,version:task.version,...patch}:patch)
        sourceRows.push(row)
      }
    }else if(task && ref && task.progress!==null && task.title===title){
      for(const field of ['progress','status'] as const){
        const column=cols[field]
        if(column===undefined)continue
        const c=cells[column]
        if(c?.userEnteredValue?.formulaValue || c?.userEnteredValue?.boolValue!==undefined || (c?.formattedValue && !c.userEnteredValue) || c?.dataValidation || c?.chipRuns || c?.textFormatRuns){
          skip(field+' 수식·서식 또는 유효성 검사 보호');continue
        }
        const before=get(field)
        const percent=c?.effectiveFormat?.numberFormat?.type==='PERCENT'
        if(field==='progress' && ['DATE','DATE_TIME','TIME','CURRENCY'].includes(c?.effectiveFormat?.numberFormat?.type??'')){
          skip('진행률 열 형식 확인');continue
        }
        const next=field==='progress'?(percent?task.progress/100:task.progress):
          (value(sheet.rows[header][column]).toLowerCase()==='status'?task.status:status[task.status])
        if(next===undefined || before===String(next))continue
        if(before && (field==='progress'? !/^\d+(\.\d+)?$/.test(before):
          ![...Object.keys(status),...Object.values(status)].includes(before))){skip(field+' 기존 값 확인');continue}
        updates.push({row,column,id:task.id,field,before,after:String(next),value:next})
      }
    }else{skip('번호·업무명 또는 상위 업무 확인')}
  }
  return {sourceRows,changes,updates,conflicts}
}

type Difference = {
  row:number
  kind:'update'|'new'
  id?:number
  title:string
  before:PlanValues
  after:PlanValues
  laterByDays:number
}
type Issue = {row:number;kind:'issue';reason:string}
type ChangeFilter='all'|'later'|'owner'|'new'|'issues'

// Show the same eligible rows as the approval preview. A single
// task may change owner and deadline but must only appear once in the queue.
export function planSummary(plan:ReturnType<typeof compare>,tasks:Task[],filter:ChangeFilter='all',offset=0){
  const byId=new Map(tasks.map(task=>[task.id,task]))
  const changes=plan.changes.map((change,index):Difference=>{
    const task=change.id===undefined?undefined:byId.get(change.id)
    const before:PlanValues={},after:PlanValues={}
    for(const field of planFields){
      if(change[field]===undefined)continue
      if(task)before[field]=task[field]
      after[field]=change[field]
    }
    const days=before.end && after.end ? (Date.parse(after.end)-Date.parse(before.end))/86400000 : 0
    return {row:plan.sourceRows[index],kind:task?'update':'new',id:task?.id,
      title:task?.title??after.title!,before,after,laterByDays:days>0?days:0}
  })
  const issues=plan.conflicts.map((item):Issue=>({...item,kind:'issue'}))
  changes.sort((a,b)=>b.laterByDays-a.laterByDays || a.row-b.row)
  const later=changes.filter(item=>item.laterByDays>0)
  const owner=changes.filter(item=>item.kind==='update' && item.after.owner!==undefined)
  const added=changes.filter(item=>item.kind==='new')
  const totals={updated:changes.length-added.length,added:added.length,issues:issues.length,
    later:later.length,ownerChanged:owner.length}
  const matches={all:[...changes,...issues],issues,later,owner,new:added}[filter]
  const items=matches.slice(offset,offset+30)
  const nextOffset=offset+items.length<matches.length?offset+items.length:null
  return {totals,filter,matched:matches.length,items,nextOffset}
}
