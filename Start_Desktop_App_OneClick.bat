@echo off
setlocal EnableExtensions

cd /d "%~dp0"
call "%~dp0Start_OneClick.bat" desktop
exit /b %ERRORLEVEL%
