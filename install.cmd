@echo off
setlocal

set CODEX_CMD=%APPDATA%\npm\codex.cmd
set PROXY_DIR=%~dp0
set PROXY_PORT=9090

echo === Codex Chat Proxy Installer ===
echo.

REM Check node
where node >nul 2>&1
IF ERRORLEVEL 1 (
  echo Error: Node.js not found. Please install Node.js first.
  pause
  exit /b 1
)

REM Backup original codex.cmd
IF EXIST "%CODEX_CMD%" (
  copy /Y "%CODEX_CMD%" "%CODEX_CMD%.orig" >nul
  echo [OK] Backed up codex.cmd to codex.cmd.orig
)

REM Patch codex.cmd - insert proxy auto-start after :start block
(
echo @ECHO off
echo GOTO start
echo :find_dp0
echo SET dp0=%%~dp0
echo EXIT /b
echo :start
echo SETLOCAL
echo CALL :find_dp0
echo.
echo REM Start MiMo proxy if not already running
echo netstat -ano ^| findstr "LISTENING" ^| findstr ":%PROXY_PORT%" ^>nul 2^>^&1
echo IF ERRORLEVEL 1 ^(
echo   start "" /MIN "%PROXY_DIR%start.cmd"
echo   timeout /t 2 /nobreak ^>nul
echo ^)
echo.
echo IF EXIST "%%dp0%%\node.exe" ^(
echo   SET "_prog=%%dp0%%\node.exe"
echo ^) ELSE ^(
echo   SET "_prog=node"
echo   SET PATHEXT=%%PATHEXT%%:.JS;=;%%
echo ^)
echo.
echo endLocal ^& goto #_undefined_# 2^>NUL ^|^| title %%COMSPEC%% ^& "%%_prog%%"  "%%dp0%%\node_modules\@openai\codex\bin\codex.js" %%*
) > "%CODEX_CMD%"

echo [OK] Patched codex.cmd
echo.
echo Done! Usage: codex "your prompt"
echo.
pause
