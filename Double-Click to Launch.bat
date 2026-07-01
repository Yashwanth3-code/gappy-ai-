@echo off
title DeptFlow AI Launcher
echo ==============================================
echo        DEPTFLOW AI - LAUNCHER
echo ==============================================
echo.
echo Starting FastAPI Backend Services...
start "DeptFlow Backend" /min cmd /c "cd /d "%~dp0backend" && "C:\Users\DELL\AppData\Local\Programs\Python\Python312\python.exe" run.py"

echo Starting Vite Frontend Services...
start "DeptFlow Frontend" /min cmd /c "cd /d "%~dp0frontend" && npm.cmd run dev"

echo Waiting for servers to initialize...
timeout /t 3 /nobreak >nul

echo Opening browser to http://localhost:5173/...
start http://localhost:5173/

echo.
echo DeptFlow AI is active! 
echo You can close this launcher window now.
exit
