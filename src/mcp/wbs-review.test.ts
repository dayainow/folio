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

async function setup(tasks:Task[]=[task],project?:{assignees:string[];today:string;scheduleBasis?:string}){
  const sheet=example()
  const publish=vi.fn(async(updates:Update[])=>{
    for(const u of updates)sheet.rows[u.row-1][u.column]=typeof u.value==='number'?number(u.value):text(u.value)
  })
  const invoke=vi.fn(async(name:string,args:unknown)=>{
    if(name==='wbs_project' && project)return project
    if(name==='wbs_search')return {tasks,nextOffset:null,total:tasks.length}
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

it('checks just the configured sheet without disclosing rows or preparing a write',async()=>{
  const {client,invoke,call,sheet,publish}=await setup()
  try{
    const check=(await client.listTools()).tools.find(t=>t.name==='wbs_sheet_check')
    expect(check?.annotations?.readOnlyHint).toBe(true)
    const info=await call('wbs_sheet_check',{})
    expect(info).toMatchObject({tab:'개발 WBS',count:2,headerRow:1,hasProgressColumns:true,warnings:[]})
    expect(JSON.stringify(info)).not.toMatch(/자료 취합|검수|Kim|previewId|2027-01-02/)
    expect(invoke.mock.calls).toEqual([['wbs_project',{}]])
    sheet.rows[0]=[text('일정 요약')]
    expect(await call('wbs_sheet_check',{},true)).toContain('첫 10행')
    invoke.mockRejectedValueOnce(Error('연결 만료'))
    expect(await call('wbs_sheet_check',{},true)).toBe('연결 만료')
    expect(publish).not.toHaveBeenCalled()
  }finally{await client.close()}
})

describe('read-only sheet changes',()=>{
  it('prioritizes later deadlines, counts each update once and shows only the changed fields',async()=>{
    const tasks=[{...task,end:'2026-12-31'},{...task,id:12,title:'발송',end:'2026-12-20'},
      {...task,id:13,title:'unchanged',status:'Done'}]
    const {call,client,sheet,publish,invoke}=await setup(tasks)
    try{
      sheet.rows.push([number(12),text('발송'),text('Lee'),text('2026-12-25')],
        [number(13),text('unchanged')],[number(15),text('private unmatched title')])
      const info=await call('wbs_sheet_changes',{})
      expect(info.totals).toEqual({updated:2,added:1,later:2,ownerChanged:1,issues:1})
      expect(info.matched).toBe(4)
      expect(info.items).toMatchObject([
        {row:4,id:12,kind:'update',laterByDays:5,before:{end:'2026-12-20'},after:{end:'2026-12-25'}},
        {row:2,id:11,laterByDays:2,before:{end:'2026-12-31',owner:'Lee'},after:{end:'2027-01-02',owner:'Kim'}},
        {row:3,kind:'new',title:'자료 취합',laterByDays:0},
        {row:6,kind:'issue'},
      ])
      expect(info.items[0].before).toEqual({end:'2026-12-20'})
      expect(JSON.stringify(info)).not.toMatch(/previewId|unchanged|private unmatched title/)
      for(const [filter,rows] of Object.entries({later:[4,2],new:[3],owner:[2],issues:[6]})){
        const result=await call('wbs_sheet_changes',{filter,comparisonId:info.comparisonId})
        expect(result.items.map((item:{row:number})=>item.row)).toEqual(rows)
      }
      expect(invoke.mock.calls.every(([tool])=>['wbs_project','wbs_search'].includes(tool))).toBe(true)
      expect(publish).not.toHaveBeenCalled()
    }finally{await client.close()}
  })

  it('keeps a new date distinct from a slipped deadline and prevents inverted schedules',async()=>{
    const {call,client,sheet}=await setup([{...task,start:'2026-12-31'}])
    try{
      expect((await call('wbs_sheet_changes',{filter:'later'})).matched).toBe(0)
      sheet.rows[1][3]=text('2026-12-30')
      const blocked=await call('wbs_sheet_changes',{filter:'issues'})
      expect(blocked.items).toEqual([{kind:'issue',row:2,reason:expect.stringContaining('시작일')}])
      expect((await call('wbs_sheet_preview',{direction:'plan',rows:[2]})).previewId).toBeUndefined()
    }finally{await client.close()}
  })

  it('displays 30 rows at a time and submits only the confirmed selection once',async()=>{
    const {client,sheet,call,submit,publish,invoke}=await setup()
    try{
      for(let i=0;i<35;i++)sheet.rows.push([text('+'),text('추가 '+i)])
      const first=await call('wbs_sheet_preview',{direction:'plan'})
      expect(first.previewId).toBeUndefined()
      expect(first.items).toHaveLength(30)
      expect(first.matched).toBe(37)
      expect(first.nextOffset).toBe(30)
      expect(await call('wbs_sheet_changes',{offset:30},true)).toContain('comparisonId')
      const {comparisonId}=first
      const next=await call('wbs_sheet_changes',{comparisonId,offset:first.nextOffset})
      expect(next.nextOffset).toBeNull()
      expect(next.items).toHaveLength(7)
      expect(next.items[0].row).toBe(32)
      expect(invoke.mock.calls.some(([tool])=>tool==='wbs_preview')).toBe(false)
      const selected=await call('wbs_sheet_preview',{direction:'plan',comparisonId,rows:[32,38]})
      expect(selected.sourceRows).toEqual([32,38])
      expect(selected.plan.changes).toEqual([{title:'추가 28'},{title:'추가 34'}])
      expect((await submit(selected.previewId)).result.status).toBe('pending')
      await submit(selected.previewId,true)
      expect(invoke.mock.calls.filter(([tool])=>tool==='wbs_batch')).toHaveLength(1)
      expect(publish).not.toHaveBeenCalled()
    }finally{await client.close()}
  })

  it('refuses stale selections after a team edit or a row move, even across pages',async()=>{
    const tasks=[{...task}]
    const {client,sheet,call,invoke}=await setup(tasks)
    try{
      const {comparisonId}=await call('wbs_sheet_changes',{})
      const input={comparisonId,direction:'plan'}
      expect(await call('wbs_sheet_preview',input,true)).toContain('선택')
      tasks[0].version++
      expect(await call('wbs_sheet_preview',{...input,rows:[2]},true)).toContain('다시 확인')
      tasks[0].version--
      sheet.rows.splice(1,0,[])
      expect(await call('wbs_sheet_changes',{comparisonId,offset:30},true)).toContain('다시 확인')
      expect(await call('wbs_sheet_preview',{...input,rows:[3]},true)).toContain('다시 확인')
      expect(invoke.mock.calls.some(([tool])=>tool==='wbs_preview'||tool==='wbs_batch')).toBe(false)
    }finally{await client.close()}
  })
})

it('keeps matching rows out of the change list even if the task is protected',async()=>{
  const {client,sheet,call,invoke}=await setup([{...task,status:'Done'}])
  try{
    sheet.rows=[sheet.rows[0],[number(11),text('검수'),text('Lee')]]
    expect(await call('wbs_sheet_changes',{})).toMatchObject({matched:0,items:[],nextOffset:null})
    sheet.rows[1][2]=text('Kim')
    const protectedRow=await call('wbs_sheet_changes',{})
    expect(protectedRow.items).toEqual([{kind:'issue',row:2,reason:expect.stringContaining('보호')}])
    expect(invoke.mock.calls.some(([tool])=>tool==='wbs_preview'||tool==='wbs_batch')).toBe(false)
  }finally{await client.close()}
})

it('reports downstream effects for the selected rows without adding any implicit move to approval',async()=>{
  const tasks=[{...task,end:'2026-12-30'},
    {...task,id:12,owner:'Park',title:'발송',start:'2026-12-31',end:'2027-01-01',
      predecessors:[11],predecessorLagDays:{11:1}}]
  const {client,call,submit,invoke,publish}=await setup(tasks)
  try{
    const list=await call('wbs_sheet_changes',{})
    expect(list.impact).toMatchObject({owners:1,delayed:1,items:[{
      id:12,owner:'Park',sourceRow:2,via:11,estimatedStart:'2027-01-05',estimatedEnd:'2027-01-06',
    }]})
    const {comparisonId}=list
    const none=await call('wbs_sheet_changes',{comparisonId,filter:'impact',rows:[3]})
    expect(none.items).toEqual([])
    expect(invoke.mock.calls.every(([name])=>['wbs_project','wbs_search'].includes(name))).toBe(true)
    const input={direction:'plan',comparisonId,rows:[2]}
    const preview=await call('wbs_sheet_preview',input)
    expect(preview.impact).toEqual(list.impact)
    expect(preview.plan.changes).toEqual([{id:11,version:3,owner:'Kim',end:'2027-01-02'}])
    tasks[1].predecessorLagDays={11:2}
    expect(await submit(preview.previewId,true)).toContain('다시 비교')
    expect(invoke.mock.calls.some(([name])=>name==='wbs_batch')).toBe(false)
    expect(publish).not.toHaveBeenCalled()
  }finally{await client.close()}
})

it('compares alternatives for selected sheet rows with no preview, write or model call',async()=>{
  const tasks=[{...task,end:'2026-12-30'},{...task,id:12,owner:'Park',title:'발송',start:'2026-12-31',
    end:'2027-01-01',predecessors:[11],predecessorLagDays:{11:1}},
    {...task,id:13,title:'기존 업무',owner:'Park',start:'2027-01-05',end:'2027-01-06'}]
  const {client,sheet,invoke,call,publish}=await setup(tasks,{assignees:['Park','Kim'],today:'2026-12-29',scheduleBasis:'team-v1'})
  try{
    const {comparisonId}=await call('wbs_sheet_changes',{})
    const args={id:12,comparisonId,rows:[2]}
    const options=await call('wbs_schedule_options',args)
    expect(options.keepOwner.start).toBe('2027-01-07')
    expect(options.handoff).toMatchObject({start:'2027-01-05',candidates:[{owner:'Kim'}]})
    expect(options.previewId).toBeUndefined()
    expect(JSON.stringify(options)).not.toContain('optionId')
    expect(options.previewNote).toContain('시트')
    sheet.rows[1][3]=text('2027-01-03')
    expect(await call('wbs_schedule_options',args,true)).toContain('다시 확인')
    expect(publish).not.toHaveBeenCalled()
    expect(invoke.mock.calls.every(([name])=>['wbs_project','wbs_search'].includes(name))).toBe(true)
  }finally{await client.close()}
})

const bookings=[
  {...task,start:'2027-01-12',end:'2027-01-13'},
  {...task,id:12,title:'Training',start:'2027-01-12',end:'2027-01-15'},
  {...task,id:13,title:'Launch',owner:'Kim',start:'2027-01-14',end:'2027-01-14',predecessors:[11],predecessorLagDays:{11:0}},
]
const schedule={assignees:['Lee','Kim'],today:'2027-01-11',scheduleBasis:'team-v1'}

it('previews the chosen schedule only and submits it once after confirmation',async()=>{
  const {client,invoke,call,submit}=await setup(bookings,schedule)
  try{
    const options=await call('wbs_schedule_options',{id:11})
    expect(invoke.mock.calls.map(([n])=>n)).toEqual(['wbs_project','wbs_search'])
    const later=await call('wbs_schedule_preview',{optionId:options.keepOwner.optionId})
    expect(later.impact.furtherDelays).toBe(1)
    expect(later.plan.changes).toEqual([{id:11,version:3,start:'2027-01-18',end:'2027-01-19'}])
    const optionId=options.handoff.candidates[0].optionId
    await call('wbs_schedule_preview',{optionId,owner:'Other'},true)
    const draft=await call('wbs_schedule_preview',{optionId})
    expect(draft.impact.furtherDelays).toBe(0)
    expect(draft.plan.changes).toEqual([{id:11,version:3,owner:'Kim'}])
    expect(draft.plan.source).toBe('일정 조정')
    expect(draft.plan.scheduleBasis).toBe('team-v1')
    await call('wbs_submit_preview',{previewId:draft.previewId,confirmed:false},true)
    expect(invoke.mock.calls.some(([n])=>n==='wbs_batch')).toBe(false)
    expect((await submit(draft.previewId)).result.status).toBe('pending')
    expect(await submit(draft.previewId,true)).toContain('이미 사용')
    expect(invoke.mock.calls.filter(([n])=>n==='wbs_batch')).toEqual([['wbs_batch',{...draft.plan,basis:'checked'}]])
  }finally{await client.close()}
})

it('skips unchanged dates and expires options in the issuing session only',async()=>{
  const a=await setup([bookings[0]],schedule)
  const b=await setup(bookings,schedule)
  const now=vi.spyOn(Date,'now')
  try{
    const choices=await a.call('wbs_schedule_options',{id:11})
    expect(choices.keepOwner.optionId).toBeUndefined()
    const optionId=choices.handoff.candidates[0].optionId
    expect(await b.call('wbs_schedule_preview',{optionId},true)).toContain('다시 비교')
    now.mockReturnValue(Date.now()+600001)
    expect(await a.call('wbs_schedule_preview',{optionId},true)).toContain('다시 비교')
    expect(a.invoke.mock.calls.some(([n])=>n==='wbs_preview')).toBe(false)
  }finally{now.mockRestore();await a.client.close();await b.client.close()}
})

it('preserves comparison on older team servers without issuing choices',async()=>{
  const {client,call}=await setup(bookings,{assignees:['Lee','Kim'],today:schedule.today})
  try{
    const result=await call('wbs_schedule_options',{id:11})
    expect(result.keepOwner.start).toBe('2027-01-18')
    expect(result.previewNote).toContain('서버')
    expect(JSON.stringify(result)).not.toContain('optionId')
  }finally{await client.close()}
})
