// @vitest-environment node
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdtemp, writeFile, readFile, rm, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { once } from 'node:events'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { nativePicker, selectTicket } from './wbs-picker'

let home: string
let endpoint: string
let file: string
let calls: string[]
const token = 'z'.repeat(43)
const ticket = 'b'.repeat(43)
const server = createServer(async (req, res) => {
  let data = ''
  for await (const chunk of req) data += chunk
  calls.push(data)
  if (req.headers.authorization === 'Bearer '+'e'.repeat(43)) {
    res.writeHead(403)
    res.end()
    return
  }
  res.end(JSON.stringify({token,client:'Codex',account:'tester',project:2,scope:'read',
    canReadNotes:false,expires:Math.floor(Date.now()/1000)+7200}))
})
beforeEach(async () => {
  calls = []
  home = await mkdtemp(join(tmpdir(), "Folio test's "))
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const addr = server.address()
  if (!addr || typeof addr === 'string') throw Error()
  endpoint = 'http://127.0.0.1:'+addr.port+'/folio/api/wbs-agent?project=2'
  file = join(home,'folio (1).json')
  await writeFile(file, JSON.stringify({ticket, endpoint, client:'Codex', project:2}))
})
afterEach(async () => {
  server.close()
  await once(server,'close')
  await rm(home,{recursive:true,force:true})
})

async function run(...lines:string[]) {
  // No real AI client or user settings are reachable via PATH in this fixture.
  const child = spawn(process.execPath,[resolve('node_modules/tsx/dist/cli.mjs'),'src/mcp/wbs-connect.ts','--guided'],
    {env:{...process.env, HOME:home, USERPROFILE:home, PATH:home}})
  let output=''
  child.stdout.on('data',chunk=>{output+=chunk})
  child.stderr.on('data',chunk=>{output+=chunk})
  const exit=once(child,'exit')
  child.stdin.end(lines.join('\n')+'\n')
  expect((await exit)[0]).toBe(0)
  expect(output).not.toContain(token)
  expect(output).not.toContain(ticket)
  return output
}
it('cancels before pairing on Enter, including after an invalid file',async()=>{
  expect(await run('bad-file','"'+file+'"','')).toContain('취소했습니다')
  expect(calls).toEqual([])
  expect(await readdir(home)).not.toContain('.folio')
})
it('can save without changing AI settings',async()=>{
  const result=await run(file,'y','')
  expect(result).toContain('AI 도구 설정은 변경하지 않았습니다')
  expect(calls).toEqual([JSON.stringify({tool:'connect',args:{}})])
  expect(await readdir(join(home,'.folio','connections'))).toHaveLength(1)
})
it.skipIf(process.platform==='win32')('uses separate arguments after explicit registration approval', async()=>{
  await writeFile(join(home,'codex'), '#!/bin/sh\nprintf "%s\\n" "$@" > "$HOME/args"\n',{mode:0o700})
  const result=await run(file.replace(/ /g,'\\ '),'예','y')
  expect(result).toContain('등록 명령이 완료')
  const args=(await readFile(join(home,'args'),'utf8')).trim().split('\n')
  expect(args.slice(0,4)).toEqual(['mcp','add',expect.stringMatching(/^folio-wbs-[a-f0-9]{12}$/),'--'])
  expect(args.slice(4)).toEqual([process.execPath,resolve('node_modules/tsx/dist/cli.mjs'),
    resolve('src/mcp/wbs-stdio.ts'), join(home,'.folio','connections',args[2].slice(10)+'.json')])
})
it('offers a recovery command when the client is missing',async()=>{
  const result=await run(file,'yes','yes')
  expect(result).toContain('자동 등록을 확인하지 못했습니다')
  expect(result).toContain('codex mcp add folio-wbs-')
  expect(result).toContain('mcp:status -- --check')
})
it('lets the user cancel a picker and retry a wrong JSON file without connecting',async()=>{
  const invalid = join(home,'이전 설정.json')
  await writeFile(invalid, JSON.stringify({token}))
  const ask = vi.fn().mockResolvedValueOnce('').mockResolvedValueOnce('').mockResolvedValueOnce('')
  const pick = vi.fn().mockReturnValueOnce('').mockReturnValueOnce(invalid).mockReturnValueOnce(file)
  const log = vi.fn()
  expect(await selectTicket(ask,pick,log)).toMatchObject({client:'Codex',project:2})
  expect(pick).toHaveBeenCalledTimes(3)
  expect(log.mock.calls.flat().join(' ')).not.toContain(token)
  expect(calls).toEqual([])
  expect(await readdir(home)).not.toContain('.folio')
})
it('quits on q or EOF without opening the picker',async()=>{
  const pick=vi.fn()
  for(const line of ['q','Q',undefined]) expect(await selectTicket(async()=>line,pick)).toBeUndefined()
  expect(pick).not.toHaveBeenCalled()
  expect(nativePicker('linux')).toBeUndefined()
})
it('falls back to dropping a file when the picker is unavailable',async()=>{
  const pick=vi.fn(()=>{throw Error()})
  const ask=vi.fn().mockResolvedValueOnce('').mockResolvedValueOnce('"'+file+'"')
  expect(await selectTicket(ask,pick,vi.fn())).toMatchObject({client:'Codex'})
  expect(pick).toHaveBeenCalledOnce()
})
it('can go back from server confirmation without sending a ticket',async()=>{
  const result=await run(file,'r','q')
  expect(result).toContain('프로젝트 #2')
  expect(calls).toEqual([])
  expect(await readdir(home)).not.toContain('.folio')
})
it('can retry with a fresh ticket in the same process after a rejected ticket',async()=>{
  const expired=join(home,'이전 연결.json')
  await writeFile(expired, JSON.stringify({ticket:'e'.repeat(43), endpoint, client:'Codex', project:2}))
  const result=await run(expired,'y',file,'y','n')
  expect(result).toContain('만료')
  expect(result).not.toContain('e'.repeat(43))
  expect(result).toContain('PC에 저장')
  expect(calls).toEqual(Array(2).fill(JSON.stringify({tool:'connect',args:{}})))
  expect(await readdir(join(home,'.folio','connections'))).toHaveLength(1)
})
