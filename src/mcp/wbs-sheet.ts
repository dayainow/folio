import { readFile } from 'node:fs/promises'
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

const key = z.object({type:z.literal('service_account'),client_email:z.string().email(),private_key:z.string().min(1)})
export async function googleSheet(config:Binding):Promise<SheetPort> {
  const {JWT}=await import('google-auth-library')
  const account=key.parse(JSON.parse(await readFile(config.keyFile,'utf8')))
  const auth=new JWT({email:account.client_email,key:account.private_key,
    scopes:['https://www.googleapis.com/auth/spreadsheets'+(config.publish?'':'.readonly')]})
  const root='https://sheets.googleapis.com/v4/spreadsheets/'+config.spreadsheet
  async function send(suffix:string,body:unknown) {
    try {
      const token=(await auth.getAccessToken()).token
      if(!token)throw Error()
      const response=await fetch(root+suffix,{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)})
      if(!response.ok)throw Error()
      return await response.json()
    }catch{
      throw Error('Google Sheets 연결과 공유 권한을 확인하세요. 저장 요청 뒤에는 재시도 전에 다시 비교하세요.')
    }
  }
  const read=async()=>{
    const fields='sheets(properties(sheetId,title),data(rowData(values(userEnteredValue,formattedValue,effectiveFormat(numberFormat(type)),dataValidation,chipRuns,textFormatRuns))))'
    const data=await send(':getByDataFilter?fields='+encodeURIComponent(fields),{
      dataFilters:[{gridRange:{sheetId:config.gid,startRowIndex:0,endRowIndex:1001,startColumnIndex:0,endColumnIndex:26}}],
    })
    const tab=data.sheets?.[0]
    if(tab?.properties?.sheetId!==config.gid || !tab.data?.[0]?.rowData)throw Error('연결한 WBS 탭과 헤더를 확인하세요.')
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

export type Task = {id:number;version:number;title:string;owner:string;start:string;end:string;progress:number|null;status:string}
export function compare(sheet:Sheet,tasks:Task[],direction:'plan'|'progress',selected?:number[]){
  const header=sheet.rows.slice(0,10).findIndex(row=>{
    const cols=columns(row)
    // A lone 할 일 can also be a status or a section heading.
    return 'title' in cols && (value(row[cols.title]).replace(/\s/g,'')!=='할일' || Object.keys(cols).length>1)
  })
  if(header<0)throw Error('첫 10행 A~Z에서 업무명 또는 할 일 열을 찾지 못했습니다.')
  const cols=columns(sheet.rows[header])
  if(Object.values(cols).some(i=>i<0))throw Error('중복된 열 이름을 확인하세요.')
  if(direction==='progress' && (!('id' in cols)|| !('progress' in cols || 'status' in cols)))
    throw Error('진행 현황 반영에는 Folio ID와 진행률 또는 상태 열이 필요합니다.')
  const byId=new Map(tasks.map(t=>[t.id,t]))
  const input=sheet.rows.slice(header+1).map((cells,i)=>{
    const get=(k:string)=>value(cells[cols[k]])
    const ref=get('id').replace(/^#/,'')
    const title=get('title')
    const matches=ref?[]:tasks.filter(t=>t.title===title)
    const task=/^[1-9]\d*$/.test(ref)?byId.get(Number(ref)):matches.length===1?matches[0]:undefined
    return {row:header+2+i,cells,get,ref,title,task}
  })
  const counts=new Map<number,number>()
  for(const r of input)if(r.task)counts.set(r.task.id,(counts.get(r.task.id)??0)+1)
  const conflicts:{row:number;reason:string}[]=[]
  const changes:Record<string,unknown>[]=[]
  const updates:Update[]=[]
  const sourceRows:number[]=[]
  for(const {row,cells,get,ref,title,task} of input){
    if(selected && !selected.includes(row))continue
    if(!ref && !title && !cells[cols.title]?.userEnteredValue?.formulaValue)continue
    const skip=(reason:string)=>{conflicts.push({row,reason})}
    if(cells[cols.id]?.userEnteredValue?.formulaValue || !title){skip('업무 번호 수식 또는 업무명 확인');continue}
    if(task && counts.get(task.id)!==1){skip('같은 업무가 여러 행에 있습니다.');continue}
    if(!task && (ref!=='+' || direction==='progress')){skip('업무를 특정할 수 없습니다. 신규 업무는 Folio ID에 +를 입력하세요.');continue}
    if(cells[cols.version]?.userEnteredValue?.formulaValue){skip('버전 수식 확인');continue}
    if(task && get('version') && String(task.version)!==get('version')){skip('Folio에서 변경된 버전입니다.');continue}
    if(task && title!==task.title && !get('version')){skip('업무명 불일치. Folio 번호와 버전을 확인하세요.');continue}
    if(direction==='plan'){
      if(task && (task.progress===null || ['Review','Done'].includes(task.status))){skip('상위·검토·완료 업무 보호');continue}
      if(!task && (tasks.some(t=>t.title===title) || input.filter(t=>t.title===title).length>1)){skip('신규 업무명 중복');continue}
      const patch:Record<string,string>={}
      for(const field of ['title','owner','start','end'] as const){
        const v=get(field)
        if(v && v!==task?.[field])patch[field]=v
      }
      if([patch.start,patch.end].some(d=>d && !z.iso.date().safeParse(d).success)){skip('날짜 형식 확인');continue}
      if(Object.keys(patch).length){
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
