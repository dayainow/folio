// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { chmod, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Connection } from './wbs'
import { connectionStatus, profileKey, registration } from './wbs-profile'

const base: Connection = {
  endpoint: 'https://example.invalid/api/wbs-agent?project=7', project: 7, client: 'Codex',
  token: 'x'.repeat(43), scope: 'read', canReadNotes: false, account: 'private-account',
  expires: Math.floor(Date.now()/1000)+7200,
  sheet: { spreadsheet: 'private-sheet', gid: 0, keyFile: 'private-key', publish: true },
}
const fetchMock = vi.fn()
let home: string
let dir: string
beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "folio test's "))
  dir = join(home, '.folio', 'connections')
  vi.stubGlobal('fetch', fetchMock.mockReset())
})
afterEach(async () => {
  vi.unstubAllGlobals()
  await rm(home, { recursive: true, force: true })
})
async function save(profile: Connection) {
  await mkdir(dir, { recursive: true })
  const path = join(dir, profileKey(profile)+'.json')
  await writeFile(path, JSON.stringify(profile), { mode: 0o600 })
  return path
}
async function status(...args: string[]) {
  const { ok, lines } = await connectionStatus(args, home)
  const text = lines.join('\n')
  for (const secret of [base.token, base.account, base.endpoint, 'private-sheet', 'private-key', 'server-error']) {
    expect(text).not.toContain(secret)
  }
  return { ok, text }
}
it('shows first steps without contacting a server or creating a connection', async () => {
  expect((await status()).text).toContain('mcp:connect')
  expect((await status('--check')).ok).toBe(false)
  expect(fetchMock).not.toHaveBeenCalled()
})
it.each([['Codex','codex mcp add'],['Claude Code','claude mcp add --scope user'],
  ['Gemini CLI','gemini mcp add --scope user']] as const)('recovers the %s command after a read-only check', async (client, prefix) => {
  const profile = { ...base, client }
  const file = await save(profile)
  const saved = await status()
  expect(saved.text).toContain('조회만')
  expect(saved.text).not.toContain(prefix)
  expect(fetchMock).not.toHaveBeenCalled()
  fetchMock.mockResolvedValue(Response.json(profile))
  const result = await status('--check')
  expect(result.ok).toBe(true)
  expect(result.text).toContain(prefix+' folio-wbs-'+profileKey(profile))
  expect(result.text).toContain(registration(profile, file))
  expect(result.text).toContain(process.platform === 'win32' ? "test''s" : "test'\\''s")
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(fetchMock).toHaveBeenCalledWith(base.endpoint, expect.objectContaining({
    redirect:'error', body: JSON.stringify({tool:'wbs_project',args:{}}),
  }))
  expect(await readFile(file,'utf8')).toBe(JSON.stringify(profile))
})
it('requires a selection and contacts only the selected server', async () => {
  await save(base)
  const other = { ...base, endpoint:'https://other.invalid/api/wbs-agent' }
  await save(other)
  expect((await status('--check')).text).toContain('선택')
  expect((await status('--check','../other')).ok).toBe(false)
  expect((await status('--check','folio-wbs-aaaaaaaaaaaa')).ok).toBe(false)
  expect(fetchMock).not.toHaveBeenCalled()
  fetchMock.mockResolvedValue(Response.json(other))
  expect((await status('--check','folio-wbs-'+profileKey(other))).ok).toBe(true)
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(fetchMock.mock.calls[0][0]).toBe(other.endpoint)
})
it('skips expired, malformed, renamed and insecure files', async () => {
  const file = await save({...base, expires:1})
  expect((await status('--check')).text).toContain('만료됨')
  await writeFile(file, '{')
  expect((await status('--check')).ok).toBe(false)
  await writeFile(file, JSON.stringify({...base, account:'other'}))
  expect((await status('--check')).ok).toBe(false)
  if (process.platform !== 'win32') {
    await save(base)
    await chmod(file,0o644)
    expect((await status('--check')).text).toContain('본인만')
    await rm(file)
    await symlink('missing', file)
    expect((await status('--check')).text).toContain('일반 파일')
  }
  expect(fetchMock).not.toHaveBeenCalled()
})
it.each([[403,'해제'],[503,'네트워크'],[200,'달라졌습니다']] as const)('withholds commands on %i errors or mismatches', async (code, hint) => {
  await save(base)
  fetchMock.mockResolvedValue(Response.json({...base, scope:'plan',error:'server-error'}, {status:code}))
  const result = await status('--check')
  expect(result.ok).toBe(false)
  expect(result.text).toContain(hint)
  expect(result.text).not.toContain('mcp add')
})
