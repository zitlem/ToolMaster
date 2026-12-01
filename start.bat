@echo off
rem Start Tool Master on Windows. Options are passed on.
cd /d "%~dp0"
node toolmaster.js %*
pause
