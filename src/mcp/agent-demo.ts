import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { addScheduleTool } from './wbs-review'
import type { Task } from './wbs-sheet'

// Keep this fixture separate from browser drafts, connection files and live team data.
const tasks: Task[] = [
  { id: 6, title: 'Build', owner: 'Jun', start: '2027-01-04', end: '2027-01-08',
    status: 'In Progress', progress: 50, version: 1 },
  { id: 7, title: 'Release QA', owner: 'Sora', reviewer: 'Mina', start: '2027-01-12', end: '2027-01-13',
    status: 'Backlog', progress: 0, version: 1, predecessors: [6], predecessorLagDays: { 6: 1 } },
  { id: 8, title: 'Training', owner: 'Sora', start: '2027-01-12', end: '2027-01-15',
    status: 'Backlog', progress: 0, version: 1 },
  { id: 9, title: 'Launch', owner: 'Mina', start: '2027-01-14', end: '2027-01-14',
    status: 'Backlog', progress: 0, version: 1, predecessors: [7], predecessorLagDays: { 7: 0 } },
]

export function createDemoServer() {
  const server = new McpServer({ name: 'folio-sample', version: '1.0.0' }, {
    instructions: 'Read-only fictional launch. Compare Release QA (id 7) with wbs_schedule_options. ' +
      'Sora has training Jan 12–15, 2027. Launch (id 9) depends on QA and is planned for Jan 14. ' +
      'The candidate is a possibility. Confirm availability with a person. No changes can be saved.',
  })
  addScheduleTool(server, async name => {
    if (name === 'wbs_project') return { today: '2027-01-04', assignees: ['Sora', 'Jun', 'Mina'] }
    if (name === 'wbs_search') return { tasks, total: tasks.length, nextOffset: null }
    throw Error('Sample data only')
  })
  return server
}
