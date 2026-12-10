@echo off
cd /d "%~dp0"
py -3.12 "%~dp0install.py"
if errorlevel 1 (
  echo Comprueba Python 3.12 y el mensaje anterior.
  pause
  exit /b 1
)
