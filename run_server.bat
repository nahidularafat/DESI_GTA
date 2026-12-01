@echo off
chcp 65001 >nul
title DESI GTA 6 - Araf's Tech Server
REM Double-click to play DESI GTA 6 locally (game + admin panel).
cd /d "%~dp0backend"

if not exist ".venv\Scripts\python.exe" (
    echo [1/3] Python environment banano hocche, prothom bar ektu shomoy lagbe...
    python -m venv .venv || goto :nopython
)
echo [2/3] Django check kora hocche...
".venv\Scripts\python.exe" -m pip install -q --disable-pip-version-check -r requirements.txt || goto :error
".venv\Scripts\python.exe" manage.py migrate --noinput >nul || goto :error

set LANIP=THIS-PC-IP
for /f "delims=" %%i in ('.venv\Scripts\python.exe lan_ip.py') do set LANIP=%%i
set ADMINPATH=admin
if exist admin_path.txt set /p ADMINPATH=<admin_path.txt
echo [3/3] Server chalu hocche...
echo.
echo  =====================================================
echo    GAME  :  http://127.0.0.1:8000/
echo    ADMIN :  http://127.0.0.1:8000/%ADMINPATH%/   (gopon, karo sathe share korben na)
echo    PHONE :  http://%LANIP%:8000/   (eki WiFi te)
echo    Bondho korte ei window bondho korun ba Ctrl+C chapun
echo  =====================================================
echo.

REM Open the game in the browser a few seconds after the server starts.
if not defined NO_BROWSER start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 3; Start-Process 'http://127.0.0.1:8000/'"

".venv\Scripts\python.exe" manage.py runserver 0.0.0.0:8000
goto :eof

:nopython
echo.
echo Python paowa jay ni. https://www.python.org/downloads/ theke Python install korun
echo (install er shomoy "Add python.exe to PATH" tik din), tarpor abar chalan.
pause
goto :eof

:error
echo.
echo Kichu ekta vul hoyeche. Upore error ta dekhun.
pause
