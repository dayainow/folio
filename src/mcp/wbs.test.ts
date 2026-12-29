// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { connection, createWbsServer, pair, ticket, type Connection } from './wbs'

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

it.each([['read',false,3],['read',true,4],['plan',true,8],['progress',true,9]] as const)(
  'exposes only scoped tools for %s with notes %s',async(scope,canReadNotes,count)=>{
    const client=await open({...config,scope,canReadNotes})
    try{
      const {tools}=await client.listTools()
      expect(tools).toHaveLength(count)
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
