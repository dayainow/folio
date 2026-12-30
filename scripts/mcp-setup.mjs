// The PC bundle must start before tsx or any other dependency is installed.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const [major, minor, patch] = process.versions.node.split('.').map(Number)
if (major !== 22 || minor < 22 || (minor === 22 && patch < 2)) {
  console.error('Node.js 22.22.2 이상(22.x)과 npm이 필요합니다.')
  process.exit(1)
}
const cli = 'node_modules/tsx/dist/cli.mjs'
if (!existsSync(cli)) {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
  if (pkg.name !== 'folio-wbs-mcp' || !process.env.npm_execpath || existsSync('node_modules')) {
    console.error('설치를 확인하세요. 새 폴더에 ZIP을 풀거나 README의 수동 설치 안내를 따라 주세요.')
    process.exit(1)
  }
  console.log('Folio 연결 도구를 설치합니다. 완료된 뒤에 개인 연결 파일을 받으세요.')
  const install = spawnSync(process.execPath, [
    process.env.npm_execpath, 'ci', '--ignore-scripts', '--no-audit', '--no-fund',
  ], { stdio: 'inherit' })
  if (install.status !== 0) {
    console.error('설치가 끝나지 않았습니다. 네트워크와 npm 설정을 확인한 뒤 새 폴더에 다시 풀어 주세요.')
    process.exit(1)
  }
}
const result = spawnSync(process.execPath, [cli, 'src/mcp/wbs-connect.ts', '--guided'], { stdio: 'inherit' })
process.exitCode = result.status ?? 1
