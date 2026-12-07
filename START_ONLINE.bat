@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Неоновый рой: Подземелье — сервер для игры по сети
set "PYEXE="
python -c "import sys" >nul 2>nul && set "PYEXE=python"
if not defined PYEXE for /d %%D in ("C:\Program Files\PostgreSQL\*") do if exist "%%~D\pgAdmin 4\python\python.exe" set "PYEXE=%%~D\pgAdmin 4\python\python.exe"
if not defined PYEXE if exist "C:\Program Files\pgAdmin 4\python\python.exe" set "PYEXE=C:\Program Files\pgAdmin 4\python\python.exe"
if not defined PYEXE if exist "%LOCALAPPDATA%\Programs\pgAdmin 4\python\python.exe" set "PYEXE=%LOCALAPPDATA%\Programs\pgAdmin 4\python\python.exe"
if not defined PYEXE (
  echo Не нашёл Python. Установите Python с python.org с галочкой "Add python.exe to PATH".
  pause
  exit /b
)
start "" http://localhost:8000
"%PYEXE%" server.py
pause
