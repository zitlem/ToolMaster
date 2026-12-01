@echo off
rem Get the newest version, test it, and restart the server.
cd /d "%~dp0"
node scripts\update.js %*
pause
