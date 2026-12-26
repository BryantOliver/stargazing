@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Nightwatch needs Node.js 22 or newer: https://nodejs.org & pause & exit /b 1)
if not exist node_modules\.package-lock.json call npm ci || (pause & exit /b 1)
call npm start
pause
