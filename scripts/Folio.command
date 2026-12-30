#!/bin/sh
cd "$(dirname "$0")" || exit 1
PATH="$PATH:$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin"
export PATH
if ! command -v node >/dev/null || ! command -v npm >/dev/null; then
  echo "Node.js 22.22.2 이상(22.x)과 npm을 설치한 뒤 다시 여세요."
  exit 1
fi
exec npm run --silent mcp:setup
