import { googleSheet } from './wbs-sheet'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { readFile, stat } from 'node:fs/promises'
import { connection, createWbsServer } from './wbs'

async function main() {
  const file = process.argv[2]
  const info = await stat(file)
  if (!info.isFile() || (process.platform !== 'win32' && (info.mode & 0o077))) throw Error()
  const profile = connection.parse(JSON.parse(await readFile(file,'utf8')))
  const sheet=profile.sheet && profile.scope!=='read' ? await googleSheet(profile.sheet) : undefined
  await createWbsServer(profile,sheet).connect(new StdioServerTransport())
}
main().catch(() => {
  console.error('Folio WBS 연결 파일과 읽기 권한을 확인하세요.')
  process.exitCode = 1
})
