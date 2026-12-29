// @vitest-environment node
import { expect, it, vi } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { createDemoServer } from './agent-demo'

it('replays the README example through a single offline, read-only MCP tool', async () => {
  const fetch = vi.fn(() => { throw Error('Unexpected network request') })
  vi.stubGlobal('fetch', fetch)
  const server = createDemoServer()
  const client = new Client({ name: 'agent-demo-test', version: '1' })
  const [input, output] = InMemoryTransport.createLinkedPair()
  try {
    await Promise.all([server.connect(input), client.connect(output)])
    const { tools } = await client.listTools()
    expect(tools).toMatchObject([{ name: 'wbs_schedule_options', annotations: { readOnlyHint: true } }])
    const compare = async (args: Record<string, unknown>) => {
      const result = await client.callTool({ name: tools[0].name, arguments: args })
      if (result.isError) return null
      return JSON.parse((result.content as { text: string }[])[0].text)
    }
    const original = await compare({ id: 7 })
    expect(original).toMatchObject({
      current: { owner: 'Sora', overlaps: 1 },
      keepOwner: { start: '2027-01-18', end: '2027-01-19', furtherDelays: 1 },
      handoff: { start: '2027-01-12', end: '2027-01-13', candidates: [{ owner: 'Jun' }] },
      earliestSlot: { furtherDelays: 0 },
    })
    expect(await compare({ id: 7, start: '2027-01-13' })).toMatchObject({
      earliestSlot: { start: '2027-01-13', furtherDelays: 1 },
    })
    expect(await compare({ id: 7, rows: [3] })).toBeNull()
    expect(await compare({ id: 7 })).toEqual(original)
    expect(fetch).not.toHaveBeenCalled()
  } finally {
    vi.unstubAllGlobals()
    await Promise.all([client.close(), server.close()])
  }
})
