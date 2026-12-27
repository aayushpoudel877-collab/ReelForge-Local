@echo off
setlocal
powershell.exe -NoProfile -STA -ExecutionPolicy RemoteSigned -File "%~dp0install.ps1"
set "result=%errorlevel%"
pause
exit /b %result%
