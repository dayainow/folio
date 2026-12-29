import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { createDemoServer } from '../src/mcp/agent-demo'

async function main() {
  const args = process.argv.slice(2)
  const mode = args[0]
  if (args.length > 1 || (mode && !['--ko', '--json', '--stdio'].includes(mode))) {
    throw Error('Usage: npm run --silent mcp:demo -- [--ko | --json | --stdio]')
  }

  const server = createDemoServer()
  if (mode === '--stdio') return server.connect(new StdioServerTransport())

  const client = new Client({ name: 'folio-walkthrough', version: '1.0.0' })
  const [input, output] = InMemoryTransport.createLinkedPair()
  try {
    await Promise.all([server.connect(input), client.connect(output)])
    const result = await client.callTool({ name: 'wbs_schedule_options', arguments: { id: 7 } })
    const first = Array.isArray(result.content) && result.content[0]
    if (result.isError || first?.type !== 'text' || typeof first.text !== 'string') throw Error('Could not compare sample schedules')
    if (mode === '--json') return console.log(first.text)

    const { current, keepOwner, earliestSlot, handoff } = JSON.parse(first.text)
    const ko = mode === '--ko'
    console.log(ko ? 'Folio · 읽기 전용 예시  /  검수와 교육이 겹치는데 1월 14일 출시를 지킬 수 있을까?'
      : 'Folio · Read-only sample  /  QA overlaps with training. Can we still launch on January 14?')
    console.log('MCP → wbs_schedule_options({ "id": 7 })\n')
    for (const [owner, slot] of [[current.owner, keepOwner], [handoff.candidates[0].owner, earliestSlot]]) {
      const impact = ko ? `추가 지연 ${slot.furtherDelays}건` : `Downstream delays: ${slot.furtherDelays}`
      console.log(`${owner.padEnd(6)} ${slot.start} → ${slot.end}   ${impact}`)
    }
    console.log(ko ? '\nJun에게 가능한지 확인하세요. 담당자와 일정은 그대로입니다.'
      : '\nCheck with Jun before handing off QA. No assignments or dates changed.')
  } finally {
    await Promise.all([client.close(), server.close()])
  }
}

main().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
