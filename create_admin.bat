@echo off
REM Create the admin account used at http://127.0.0.1:8000/admin/
cd /d "%~dp0backend"
".venv\Scripts\python.exe" manage.py migrate --noinput
".venv\Scripts\python.exe" manage.py createsuperuser
pause
