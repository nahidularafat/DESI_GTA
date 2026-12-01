@echo off
REM Create the admin account (the secret admin URL path is in backend\admin_path.txt)
cd /d "%~dp0backend"
".venv\Scripts\python.exe" manage.py migrate --noinput
".venv\Scripts\python.exe" manage.py createsuperuser
pause
