@echo off
setlocal enabledelayedexpansion

echo ================================================================
echo   Video Studio Local Backend Setup (Windows)
echo ================================================================

where py >nul 2>nul
if %errorlevel%==0 (
  set "PY_CMD=py -3"
) else (
  where python >nul 2>nul
  if %errorlevel%==0 (
    set "PY_CMD=python"
  ) else (
    echo [ERROR] Python 3.10+ not found. Install from https://www.python.org/downloads/
    exit /b 1
  )
)

%PY_CMD% install.py %*
if %errorlevel% neq 0 (
  echo [ERROR] Setup failed with exit code %errorlevel%.
  exit /b %errorlevel%
)

endlocal
