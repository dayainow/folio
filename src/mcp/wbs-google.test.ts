// @vitest-environment node
import { expect, it, vi } from 'vitest'
import { chmod, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runSheetCommand } from './wbs-sheet-command'
import { connectedSheet, googleSheet, inspectSheet, sheetBinding } from './wbs-sheet'

const scopes=vi.hoisted(()=>vi.fn())
vi.mock('google-auth-library',()=>({JWT:class {
  constructor(options:{scopes:string[]}){scopes(options.scopes)}
  async getAccessToken(){return {token:'temporary-test-token'}}
}}))

it('limits the Sheets API to the configured gid and writes only typed cell values with opt-in',async()=>{
  const tmp=await mkdtemp(join(tmpdir(),'folio-mock-'))
  try{
    const keyFile=join(tmp,'fixture.json')
    await writeFile(keyFile,JSON.stringify({type:'service_account',client_email:'test@example.com',private_key:'fixture'}),{mode:0o600})
    const sheet={properties:{sheetId:42,title:'WBS'},data:[{rowData:[{values:[{formattedValue:'업무명'}]}]}]}
    const fetchMock=vi.fn().mockResolvedValueOnce(Response.json({sheets:[sheet]}))
      .mockResolvedValueOnce(Response.json({replies:[{}]}))
      .mockResolvedValueOnce(Response.json({sheets:[{...sheet,properties:{sheetId:7}}]}))
    vi.stubGlobal('fetch',fetchMock)
    const config={spreadsheet:'test-spreadsheet',gid:42,keyFile,publish:false}
    const port=await googleSheet(config)
    expect(port.publish).toBeUndefined()
    expect((await port.read()).title).toBe('WBS')
    const [path,request]=fetchMock.mock.calls[0]
    expect(path).toContain('https://sheets.googleapis.com/v4/spreadsheets/test-spreadsheet:getByDataFilter')
    expect(request.redirect).toBe('error')
    expect(JSON.parse(request.body)).toMatchObject({dataFilters:[{gridRange:{sheetId:42,endColumnIndex:26,endRowIndex:1001}}]})
    const editor=await googleSheet({...config,publish:true})
    await editor.publish!([{id:11,field:'progress',row:3,column:4,before:'0',after:'45',value:45}])
    const [url,post]=fetchMock.mock.calls[1]
    expect(url).toBe('https://sheets.googleapis.com/v4/spreadsheets/test-spreadsheet:batchUpdate')
    expect(JSON.parse(post.body)).toEqual({requests:[{updateCells:{
      start:{sheetId:42,rowIndex:2,columnIndex:4},fields:'userEnteredValue',
      rows:[{values:[{userEnteredValue:{numberValue:45}}]}],
    }}]})
    await expect(port.read()).rejects.toThrow('탭')
    fetchMock.mockResolvedValueOnce(new Response('secret response',{status:403}))
    await expect(port.read()).rejects.toThrow('파일 공유 권한')
    fetchMock.mockRejectedValueOnce(Error('private data'))
    await expect(port.read()).rejects.toThrow('인증과 네트워크')
    if(process.platform!=='win32'){
      await chmod(keyFile,0o644)
      await expect(googleSheet(config)).rejects.toThrow('소유자')
    }
  }finally{
    vi.unstubAllGlobals()
    await rm(tmp,{recursive:true,force:true})
  }
})

it('takes exactly one tab identity and defaults to read-only',()=>{
  const url='https://docs.google.com/spreadsheets/u/1/d/test-spreadsheet/edit'
  expect(sheetBinding(url+'?gid=0#gid=0','key')).toEqual({
    spreadsheet:'test-spreadsheet',gid:0,keyFile:'key',publish:false,
  })
  for(const target of [url,url+'#gid=-1',url+'?gid=5#gid=6',url.replace('docs.google.com','example.org')+'#gid=1'])
    expect(()=>sheetBinding(target,'key')).toThrow('gid')
})

it('reports only layout and row count, ignoring formulas and empty titles',()=>{
  const row=(...values:string[])=>values.map(formattedValue=>({formattedValue}))
  const tab={title:'test',rows:[[],row('할 일','담당'),row('private','test'),row('','test'),
    [{userEnteredValue:{formulaValue:'=A1'},formattedValue:'formula'}]]}
  expect(inspectSheet(tab)).toEqual({headerRow:2,count:1,hasProgressColumns:false,
    warnings:[{reason:expect.stringContaining('수식'),count:1,rows:[5]}]})
  expect(inspectSheet({title:'test',rows:[row('업무명','Folio ID','상태')]}).hasProgressColumns).toBe(true)
  expect(()=>inspectSheet({title:'test',rows:[row('업무명','할 일')]})).toThrow('중복')
  expect(()=>inspectSheet({title:'test',rows:[row('할 일')]})).toThrow('첫 10행')
})

it('checks without a Folio profile, refuses a write flag and retains the previous binding on failure',async()=>{
  const home=await mkdtemp(join(tmpdir(),'folio-cli-'))
  const dir=join(home,'.folio')
  const key=join(dir,'sheets-key.json')
  const profile=join(dir,'connections','0123456789ab.json')
  const name='folio-wbs-0123456789ab'
  const url='https://docs.google.com/spreadsheets/d/test-spreadsheet/edit#gid=0'
  const log=vi.spyOn(console,'log').mockImplementation(()=>{})
  const values=(...cells:string[])=>({values:cells.map(formattedValue=>({formattedValue}))})
  const reply=()=>Response.json({sheets:[{properties:{sheetId:0,title:'상세'},data:[{
    rowData:[values('업무명','종료일'),values('private title','2026-02-30')],
  }]}]})
  const request=vi.fn().mockImplementation(reply)
  vi.stubGlobal('fetch',request)
  scopes.mockClear()
  try{
    await mkdir(dir)
    await writeFile(key,JSON.stringify({type:'service_account',client_email:'test@example.com',private_key:'fixture'}),{mode:0o600})
    await expect(runSheetCommand(['--check',url,'--publish'],home)).rejects.toThrow('사용법')
    expect(request).not.toHaveBeenCalled()
    await runSheetCommand(['--check',url],home)
    expect(await readdir(dir)).toEqual(['sheets-key.json'])
    expect(request).toHaveBeenCalledTimes(1)
    expect(request.mock.calls[0][0]).toContain(':getByDataFilter')
    expect(scopes).toHaveBeenCalledWith(['https://www.googleapis.com/auth/spreadsheets.readonly'])
    const output=JSON.stringify(log.mock.calls)
    expect(output).toContain('2행')
    expect(output).not.toMatch(/private title|fixture|test@example|temporary-test-token|2026-02-30/)
    await mkdir(join(dir,'connections'))
    await writeFile(profile,JSON.stringify({endpoint:'https://example.org/api/wbs-agent',client:'Codex',project:1,
      account:'qa',token:'x'.repeat(43),scope:'plan',canReadNotes:false,expires:Math.floor(Date.now()/1000)+600}),{mode:0o600})
    await runSheetCommand([name,url],home)
    const saved=await readFile(profile,'utf8')
    expect(JSON.parse(saved).sheet).toEqual({spreadsheet:'test-spreadsheet',gid:0,keyFile:key,publish:false})
    await expect(runSheetCommand([name,url,'--publish'],home)).rejects.toThrow('Folio ID')
    request.mockResolvedValueOnce(new Response('private',{status:403}))
    await expect(runSheetCommand([name,url],home)).rejects.toThrow('공유 권한')
    expect(await readFile(profile,'utf8')).toBe(saved)
    expect(request.mock.calls.every(([path])=>path.includes(':getByDataFilter'))).toBe(true)
    expect(scopes.mock.calls.every(([scope])=>scope[0].endsWith('.readonly'))).toBe(true)
  }finally{
    log.mockRestore()
    vi.unstubAllGlobals()
    await rm(home,{recursive:true,force:true})
  }
})

it('lists bounded row hints without disclosing values or flagging new tasks as duplicate IDs',()=>{
  const row=(...values:string[])=>values.map(formattedValue=>({formattedValue}))
  const sheet={title:'test',rows:[row('Folio ID','업무명','시작일'),row('11','private'),row('#11','private'),
    row('+','new A'),row('+','new B'),row('42',''),row('abc','test'),
    ...Array.from({length:7},()=>row('','private','not a date'))]}
  const {warnings}=inspectSheet(sheet)
  expect(warnings).toEqual(expect.arrayContaining([
    {reason:expect.stringContaining('여러 행'),rows:[2,3],count:2},
    {reason:expect.stringContaining('업무명'),rows:[6],count:1},
    {reason:expect.stringContaining('새 업무'),rows:[7],count:1},
    {reason:expect.stringContaining('날짜'),rows:[8,9,10,11,12],count:7},
  ]))
  expect(JSON.stringify(warnings)).not.toMatch(/private|new A|abc|not a date/)
})

it('lets WBS start without a sheet key and retries when the missing file is supplied',async()=>{
  const home=await mkdtemp(join(tmpdir(),'folio-restore-'))
  const keyFile=join(home,'key.json')
  const sheet=connectedSheet({spreadsheet:'test-spreadsheet',gid:0,keyFile,publish:false})
  const request=vi.fn().mockResolvedValueOnce(Response.json({sheets:[{
    properties:{sheetId:0,title:'상세'},data:[{rowData:[{values:[{formattedValue:'업무명'}]}]}],
  }]}))
  vi.stubGlobal('fetch',request)
  try{
    expect(sheet.publish).toBeUndefined()
    await expect(sheet.read()).rejects.toThrow('경로')
    expect(request).not.toHaveBeenCalled()
    await writeFile(keyFile,JSON.stringify({type:'service_account',client_email:'test@example.com',private_key:'fixture'}),{mode:0o600})
    expect((await sheet.read()).title).toBe('상세')
    expect(request).toHaveBeenCalledTimes(1)
  }finally{
    vi.unstubAllGlobals()
    await rm(home,{recursive:true,force:true})
  }
})
