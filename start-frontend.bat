@echo off
title VayuBhoomi Frontend (Next.js)
cd /d "%~dp0apps\web"
if not exist "node_modules" (
    echo Installing frontend packages (first run only)...
    call npm install
)
echo Starting VayuBhoomi Web App at http://localhost:3000 ...
call npm run dev
pause
