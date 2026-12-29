import { homedir } from 'node:os'
import { runSheetCommand } from './wbs-sheet-command'
import { SheetError } from './wbs-sheet'

runSheetCommand(process.argv.slice(2),homedir()).catch(error=>{
  console.error(error instanceof SheetError?error.message:'연결 이름, 제안 권한과 연결 파일을 확인하세요.')
  process.exitCode=1
})
