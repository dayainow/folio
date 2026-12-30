// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { checkConnection, connection, createWbsServer, pair, ticket, type Connection } from './wbs'

const base = {endpoint:'https://example.org/folio/api/wbs-agent', project:1, client:'Codex' as const}
const config:Connection = {...base,account:'Editor',token:'x'.repeat(43),expires:123,scope:'read',canReadNotes:true}
afterEach(()=>vi.unstubAllGlobals())

async function open(profile: Connection) {
  const [a,b] = InMemoryTransport.createLinkedPair()
  const server = createWbsServer(profile)
  const client = new Client({name:'qa',version:'1.0'})
  await Promise.all([server.connect(a), client.connect(b)])
  return client
}

it('rejects credential-bearing and insecure endpoints, allowing only local HTTP',()=>{
  for (const endpoint of ['http://example.org/api/wbs-agent','https://a:b@example.org/api/wbs-agent',
    'https://example.org/api/task',base.endpoint+'?token=hidden']){
    expect(connection.safeParse({...config,endpoint}).success).toBe(false)
  }
  expect(ticket.safeParse({...base,ticket:'z'.repeat(43),endpoint:'http://127.0.0.1:8100/folio/api/wbs-agent?project=2'}).success).toBe(true)
})

it('pins the selected endpoint during pairing and checks the project',async()=>{
  const fetchMock=vi.fn().mockResolvedValueOnce(Response.json({...config,endpoint:'https://example.net/api/wbs-agent'}))
    .mockResolvedValueOnce(Response.json({...config,project:2}))
  vi.stubGlobal('fetch',fetchMock)
  const setup={...base,ticket:'z'.repeat(43)}
  expect(await pair(setup)).toEqual(config)
  expect(fetchMock).toHaveBeenCalledWith(base.endpoint,expect.objectContaining({redirect:'error'}))
  await expect(pair(setup)).rejects.toThrow()
})

it.each([['read',false,4],['read',true,5],['plan',true,10],['progress',true,11]] as const)(
  'exposes only scoped tools for %s with notes %s',async(scope,canReadNotes,count)=>{
    const client=await open({...config,scope,canReadNotes})
    try{
      const {tools}=await client.listTools()
      expect(tools).toHaveLength(count)
      expect(tools.find(t=>t.name==='wbs_schedule_options')?.annotations?.readOnlyHint).toBe(true)
      expect(tools.some(t=>t.name==='wbs_schedule_preview')).toBe(scope!=='read')
      expect(tools.some(t=>t.name==='wbs_progress')).toBe(scope==='progress')
      expect(tools.some(t=>t.name==='wbs_notes')).toBe(canReadNotes)
      expect(JSON.stringify(tools)).not.toContain(config.token)
      expect(tools.every(t=>t.name.startsWith('wbs_'))).toBe(true)
    }finally{await client.close()}
  })

it('does not retry a failed progress write or pass unknown arguments',async()=>{
  const fetchMock=vi.fn().mockResolvedValue(Response.json({error:'stale'},{status:409}))
  vi.stubGlobal('fetch',fetchMock)
  const client=await open({...config,scope:'progress'})
  try{
    const args={id:1,version:2,progress:50}
    const invalid=await client.callTool({name:'wbs_progress',arguments:{...args,admin:true}})
    expect(invalid.isError).toBe(true)
    expect(fetchMock).not.toHaveBeenCalled()
    const result=await client.callTool({name:'wbs_progress',arguments:args})
    expect(result).toMatchObject({isError:true,content:[{type:'text',text:'stale'}]})
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({tool:'wbs_progress',args})
  }finally{await client.close()}
})

it('compares dates with read scope using only the paired Folio endpoint and no AI credential',async()=>{
  const requests:string[]=[]
  const fetchMock=vi.fn(async(url:string,init:RequestInit)=>{
    expect(url).toBe(base.endpoint)
    const {tool}=JSON.parse(init.body as string)
    requests.push(tool)
    if(tool==='wbs_project')return Response.json({assignees:['Lee','Kim'],today:'2027-01-01'})
    if(tool==='wbs_search')return Response.json({tasks:[
      {id:1,title:'검수',owner:'Lee',start:'2027-01-04',end:'2027-01-05',progress:0,status:'Backlog'},
      {id:2,title:'내부 작업',owner:'Lee',start:'2027-01-04',end:'2027-01-06',progress:0,status:'In Progress'},
    ],total:2,nextOffset:null})
    throw Error('Unexpected request')
  })
  vi.stubGlobal('fetch',fetchMock)
  const client=await open(config)
  try{
    const response=await client.callTool({name:'wbs_schedule_options',arguments:{id:1}})
    const body=(response.content as {text:string}[])[0].text
    expect(JSON.parse(body)).toMatchObject({keepOwner:{start:'2027-01-07'},handoff:{candidates:[{owner:'Kim'}]}})
    expect(body).not.toContain('내부 작업')
    expect(body).not.toContain(config.token)
    expect(requests).toEqual(['wbs_project','wbs_search'])
    const bad=await client.callTool({name:'wbs_schedule_options',arguments:{id:1,rows:[3]}})
    expect(bad.isError).toBe(true)
    expect(requests).toHaveLength(2)
  }finally{await client.close()}
})

it('marks the first successful MCP request per process, excluding setup and local diagnostics',async()=>{
  const fetchMock=vi.fn()
    .mockResolvedValueOnce(Response.json(config))
    .mockResolvedValueOnce(Response.json(config))
    .mockResolvedValueOnce(Response.json({}, {status:403}))
    .mockResolvedValueOnce(Response.json(config))
    .mockResolvedValueOnce(Response.json(config))
  vi.stubGlobal('fetch',fetchMock)
  await pair({...base,ticket:'z'.repeat(43)})
  expect(await checkConnection(config)).toBe('ok')
  const client=await open(config)
  try {
    await client.listTools()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    for (const failed of [true,false,false]) {
      const r=await client.callTool({name:'wbs_project',arguments:{}})
      expect(Boolean(r.isError)).toBe(failed)
    }
    expect(fetchMock.mock.calls.map(([,init])=>init.headers['X-Folio-MCP'])).toEqual([
      undefined,undefined,'first-request','first-request',undefined,
    ])
  } finally {await client.close()}
})
