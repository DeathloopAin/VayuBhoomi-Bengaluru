@echo off
title VayuBhoomi Backend (FastAPI)
cd /d "%~dp0services\api"
if not exist ".venv\Scripts\python.exe" (
    echo Creating Python virtual environment...
    python -m venv .venv
)
echo Starting VayuBhoomi FastAPI Server at http://localhost:8000 ...
echo API Docs: http://localhost:8000/docs
".venv\Scripts\python.exe" -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
pause
