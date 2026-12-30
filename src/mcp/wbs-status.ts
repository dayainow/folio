import { homedir } from 'node:os'
import { connectionStatus } from './wbs-profile'

connectionStatus(process.argv.slice(2), homedir()).then(({ ok, lines }) => {
  console.log(lines.join('\n'))
  if (!ok) process.exitCode = 1
}).catch(() => {
  console.error('Folio 연결 폴더를 읽지 못했습니다. 이 PC의 파일 접근 권한을 확인하세요.')
  process.exitCode = 1
})
