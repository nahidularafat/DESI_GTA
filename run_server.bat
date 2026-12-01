@echo off
REM DESI GTA 6 — Araf's Tech: start the Django backend (game + admin panel)
cd /d "%~dp0backend"
if not exist ".venv\Scripts\python.exe" (
    echo Creating Python environment...
    python -m venv .venv || goto :error
)
".venv\Scripts\python.exe" -m pip install -q -r requirements.txt || goto :error
".venv\Scripts\python.exe" manage.py migrate --noinput || goto :error
echo.
echo  Game:   http://127.0.0.1:8000/
echo  Admin:  http://127.0.0.1:8000/admin/   (first time: run  create_admin.bat)
echo.
".venv\Scripts\python.exe" manage.py runserver 0.0.0.0:8000
goto :eof
:error
echo Something went wrong. Is Python installed?
pause
