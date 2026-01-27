@echo off
setlocal
echo Hosting CampLink from this PC...

echo Building Client...
pushd client
call npm.cmd run build
if errorlevel 1 (
  echo Client build failed.
  exit /b 1
)
popd

echo Starting Server (serves built client if present)...
pushd server
set NODE_ENV=production
start "CampLink Server (Hosted)" cmd /k "npm.cmd start"
popd

echo Hosted mode started!
echo Other devices can open: http://^<THIS-PC-IP^>:3000
