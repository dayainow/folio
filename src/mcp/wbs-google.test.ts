// @vitest-environment node
import { expect, it, vi } from 'vitest'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { googleSheet } from './wbs-sheet'

vi.mock('google-auth-library',()=>({JWT:class {
  async getAccessToken(){return {token:'temporary-test-token'}}
}}))

it('limits the Sheets API to the configured gid and writes only typed cell values with opt-in',async()=>{
  const tmp=await mkdtemp(join(tmpdir(),'folio-mock-'))
  try{
    const keyFile=join(tmp,'fixture.json')
    await writeFile(keyFile,JSON.stringify({type:'service_account',client_email:'test@example.com',private_key:'fixture'}))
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
  }finally{
    vi.unstubAllGlobals()
    await rm(tmp,{recursive:true,force:true})
  }
})
