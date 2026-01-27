@echo off
echo Starting CampLink (LAN Dev Mode)...

echo Starting Server...
pushd server
start "CampLink Server" cmd /k "npm.cmd run dev"
popd

echo Starting Client (LAN accessible)...
pushd client
start "CampLink Client" cmd /k "npm.cmd run dev:lan"
popd

echo LAN dev mode started!
echo Other devices can open: http://^<THIS-PC-IP^>:5173
