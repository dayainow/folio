@echo off
setlocal
cd /d "%~dp0" || exit /b 1
where node >nul 2>&1 && where npm >nul 2>&1
if errorlevel 1 (
  echo Please install Node.js 22.22.2 or later in 22.x and npm.
  pause
  exit /b 1
)
call npm run --silent mcp:setup
set "result=%errorlevel%"
pause
exit /b %result%
