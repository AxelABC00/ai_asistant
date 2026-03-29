@echo off
setlocal EnableExtensions EnableDelayedExpansion

cd /d "%~dp0"
echo [INFO] Workspace: %CD%

rem Optional overrides for a new PC.
if "%LLAMA_SERVER_EXE%"=="" set "LLAMA_SERVER_EXE="
if "%GGUF_MODEL_PATH%"=="" set "GGUF_MODEL_PATH="

set "PYTHON_BOOTSTRAP="
where py >nul 2>&1
if not errorlevel 1 (
  py -3.11 -c "import sys" >nul 2>&1
  if not errorlevel 1 set "PYTHON_BOOTSTRAP=py -3.11"
)
if not defined PYTHON_BOOTSTRAP (
  where py >nul 2>&1
  if not errorlevel 1 (
    py -3 -c "import sys" >nul 2>&1
    if not errorlevel 1 set "PYTHON_BOOTSTRAP=py -3"
  )
)
if not defined PYTHON_BOOTSTRAP (
  where python >nul 2>&1
  if not errorlevel 1 set "PYTHON_BOOTSTRAP=python"
)
if not defined PYTHON_BOOTSTRAP (
  echo [ERROR] Python is not installed or not on PATH.
  echo [ERROR] Install Python 3.11+ first, then re-run this script.
  exit /b 1
)

if not exist ".venv\Scripts\python.exe" (
  echo [INFO] Creating virtual environment...
  %PYTHON_BOOTSTRAP% -m venv .venv
  if errorlevel 1 (
    echo [ERROR] Failed to create .venv
    exit /b 1
  )
)

echo [INFO] Upgrading pip...
".\.venv\Scripts\python.exe" -m pip install --upgrade pip
if errorlevel 1 exit /b 1

echo [INFO] Installing Python requirements...
".\.venv\Scripts\python.exe" -m pip install -r requirements.txt
if errorlevel 1 exit /b 1

echo [INFO] Installing vision/segmentation requirements...
".\.venv\Scripts\python.exe" -m pip install -r requirements-vision.txt
if errorlevel 1 exit /b 1

echo [INFO] Verifying core imports...
".\.venv\Scripts\python.exe" -c "import fastapi, uvicorn, pydantic, rapidfuzz, spellchecker, numpy, nibabel, SimpleITK, pydicom; print('python_ok')"
if errorlevel 1 exit /b 1

echo [INFO] Checking llama-server availability...
set "FOUND_LLAMA="
if not "%LLAMA_SERVER_EXE%"=="" if exist "%LLAMA_SERVER_EXE%" set "FOUND_LLAMA=%LLAMA_SERVER_EXE%"
if "%FOUND_LLAMA%"=="" (
  for %%P in (
    "%CD%\tools\llama.cpp\llama-server.exe"
    "%CD%\tools\llama-server.exe"
    "C:\tools\llama.cpp\llama-server.exe"
    "C:\Users\%USERNAME%\.ai-navigator\micromamba\envs\cuda\Library\bin\llama-server.exe"
  ) do (
    if "!FOUND_LLAMA!"=="" if exist %%~P set "FOUND_LLAMA=%%~P"
  )
)
if "%FOUND_LLAMA%"=="" (
  for /f "delims=" %%P in ('where.exe llama-server.exe 2^>nul') do (
    if "!FOUND_LLAMA!"=="" set "FOUND_LLAMA=%%P"
  )
)

if "%FOUND_LLAMA%"=="" (
  echo [WARN] llama-server.exe was not found.
  echo [WARN] Put llama-server.exe under tools\llama.cpp\ or set LLAMA_SERVER_EXE before running Start_OneClick.bat.
) else (
  echo [INFO] llama-server: %FOUND_LLAMA%
)

set "FOUND_MODEL="
if not "%GGUF_MODEL_PATH%"=="" if exist "%GGUF_MODEL_PATH%" set "FOUND_MODEL=%GGUF_MODEL_PATH%"
if "%FOUND_MODEL%"=="" (
  for %%P in (
    "%CD%\models\*.gguf"
    "%CD%\models\*\*.gguf"
    "%CD%\*.gguf"
    "C:\models\Qwen2.5-7B-Instruct-GGUF\*.gguf"
  ) do (
    for %%F in (%%~P) do (
      if "!FOUND_MODEL!"=="" if exist "%%~fF" set "FOUND_MODEL=%%~fF"
    )
  )
)

if not "%FOUND_MODEL%"=="" (
  echo [INFO] GGUF model found: %FOUND_MODEL%
) else (
  echo [WARN] GGUF model was not found.
  echo [WARN] Put a .gguf file under models\ or set GGUF_MODEL_PATH before running Start_OneClick.bat.
)

echo [INFO] Running lightweight test suite...
".\.venv\Scripts\python.exe" -m pytest tests\test_report_generator.py tests\test_qa_engine.py -q
if errorlevel 1 (
  echo [ERROR] Verification tests failed.
  exit /b 1
)

echo [DONE] Installation completed.
echo [DONE] Next step: run Start_OneClick.bat
exit /b 0
