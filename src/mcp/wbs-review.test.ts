// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { addReviewTools } from './wbs-review'
import { compare, type Cell, type Sheet, type Task, type Update } from './wbs-sheet'

const text=(stringValue:string):Cell=>({userEnteredValue:{stringValue}})
const number=(numberValue:number):Cell=>({userEnteredValue:{numberValue}})
const task:Task={id:11,title:'검수',version:3,owner:'Lee',start:'',end:'',progress:45,status:'In Progress'}
function example():Sheet {
  return {title:'개발 WBS',rows:[
    ['Folio ID','업무명','담당자','종료일','진행률','상태','Folio 버전'].map(text),
    [number(11),text('검수'),text('Kim'),text('2027-01-02'),number(20),text('대기'),number(3)],
    [text('+'),text('자료 취합')],
  ]}
}
describe('sheet mapping',()=>{
  it('reads a 할 일 detail tab below the summary and protects dropdowns',()=>{
    const sheet={title:'상세 WBS',rows:[
      [text('할 일')],[],
      ['','업무 분야','할 일','담당','시작일','종료일','상태','비고'].map(text),
      [text(''),text('검수팀'),text('검수'),text('Kim'),text(''),text('2027-01-02'),{...text('할 일'),dataValidation:{}}],
    ]}
    expect(compare(sheet,[task],'plan').changes).toEqual([{id:11,version:3,owner:'Kim',end:'2027-01-02'}])
    expect(()=>compare(sheet,[task],'progress')).toThrow(/Folio ID/)
    sheet.rows[2][0]=text('Folio ID')
    sheet.rows[3][0]=number(11)
    expect(compare(sheet,[task],'progress').updates).toEqual([])
  })
  it('matches a moved row by ID, protects dates and leaves omitted fields unchanged',()=>{
    const sheet=example()
    sheet.rows.splice(1,0,[])
    const result=compare(sheet,[task],'plan')
    expect(result.sourceRows).toEqual([3,4])
    expect(result.changes).toEqual([{id:11,version:3,owner:'Kim',end:'2027-01-02'},{title:'자료 취합'}])
  })
  it('never resolves ambiguous, stale, duplicate or missing identities as new tasks',()=>{
    const data=example()
    data.rows[1][6]=number(2)
    data.rows[2][0]=text('')
    expect(compare(data,[task],'plan').changes).toEqual([])
    data.rows[2]=[number(11),text('검수')]
    expect(compare(data,[task],'plan',[3]).conflicts).toHaveLength(1)
    expect(compare(data,[task],'progress').updates).toHaveLength(0)
  })
  it('skips formulas and validated cells, and handles percent formatting',()=>{
    const sheet=example()
    sheet.rows[1][4]={userEnteredValue:{formulaValue:'=A1'}}
    sheet.rows[1][5].dataValidation={}
    expect(compare(sheet,[task],'progress').updates).toEqual([])
    sheet.rows[1][4]={...number(.2),effectiveFormat:{numberFormat:{type:'PERCENT'}}}
    expect(compare(sheet,[task],'progress').updates).toEqual([expect.objectContaining({value:.45,column:4,row:2})])
  })
})

async function setup(){
  const sheet=example()
  const publish=vi.fn(async(updates:Update[])=>{
    for(const u of updates)sheet.rows[u.row-1][u.column]=typeof u.value==='number'?number(u.value):text(u.value)
  })
  const invoke=vi.fn(async(name:string,args:unknown)=>{
    if(name==='wbs_search')return {tasks:[task],nextOffset:null,total:1}
    if(name==='wbs_preview')return {result:{basis:'checked',plan:args}}
    if(name==='wbs_batch')return {result:{status:'pending'}}
    return {}
  })
  const [a,b]=InMemoryTransport.createLinkedPair()
  const client=new Client({name:'test',version:'1'})
  const server=new McpServer({name:'test',version:'1'})
  addReviewTools(server,invoke,{read:async()=>structuredClone(sheet),publish})
  await Promise.all([server.connect(a),client.connect(b)])
  async function call(name:string,args:Record<string,unknown>,error=false){
    const res=await client.callTool({name,arguments:args})
    const body=(res.content as {text:string}[])[0].text
    expect(!!res.isError,body).toBe(error)
    return error?body:JSON.parse(body)
  }
  const submit=(previewId:string,fail=false)=>call('wbs_submit_preview',{previewId,confirmed:true},fail)
  return {call,submit,client,sheet,publish,invoke}
}
it('groups decisions and questions, submits once and never includes the raw meeting in the write',async()=>{
  const {client,invoke,call,submit}=await setup()
  try{
    const text='자료 취합 추가. 발송은 미정'
    const prompt=await client.getPrompt({name:'folio_minutes',arguments:{minutes:text}})
    expect(prompt.messages).toHaveLength(2)
    const input={reason:'검수 범위',changes:[{title:'자료 취합'}],notes:['발송 여부']}
    const preview=await call('wbs_meeting_preview',input)
    expect(invoke).toHaveBeenCalledTimes(1)
    expect((await submit(preview.previewId)).result.status).toBe('pending')
    expect(invoke).toHaveBeenLastCalledWith('wbs_batch',{...input,source:'회의록',basis:'checked'})
    await submit(preview.previewId,true)
    expect(invoke).toHaveBeenCalledTimes(2)
  }finally{await client.close()}
})
it('aborts both directions when a cell changes between preview and submission',async()=>{
  const {client,sheet,publish,invoke,call,submit}=await setup()
  try{
    for(const direction of ['plan','progress']){
      const preview=await call('wbs_sheet_preview',{direction,rows:[2]})
      sheet.rows[1][2]=text(direction)
      expect(await submit(preview.previewId,true)).toContain('다시 비교')
    }
    expect(publish).not.toHaveBeenCalled()
    expect(invoke.mock.calls.some(([name])=>name==='wbs_batch')).toBe(false)
  }finally{await client.close()}
})
it('limits writes to previewed progress and status cells and verifies the results',async()=>{
  const {client,call,submit,publish}=await setup()
  try{
    const preview=await call('wbs_sheet_preview',{direction:'progress',rows:[2]})
    expect(preview.updates.map((u:Update)=>u.field)).toEqual(['progress','status'])
    expect(publish).not.toHaveBeenCalled()
    expect((await submit(preview.previewId)).verifiedCells).toEqual(2)
    expect(publish).toHaveBeenCalledTimes(1)
  }finally{await client.close()}
})
