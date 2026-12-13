@echo off
setlocal
cd /d "%~dp0"
set /p MSG="Short update note (or press Enter for auto-timestamp): "
if "%MSG%"=="" (
  python publish.py
) else (
  python publish.py "%MSG%"
)
echo.
pause
