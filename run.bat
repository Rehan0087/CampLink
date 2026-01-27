@echo off
echo Starting CampLink Application...

echo Starting Server...
pushd server
start "CampLink Server" cmd /k "npm.cmd run dev"
popd

echo Starting Client...
pushd client
start "CampLink Client" cmd /k "npm.cmd run dev"
popd

echo Application started!
