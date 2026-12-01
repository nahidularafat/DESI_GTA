@echo off
REM Create the admin account (admin URL path is in backenddmin_path.txt)
cd /d "%~dp0backend"
".venv\Scripts\python.exe" manage.py migrate --noinput
".venv\Scripts\python.exe" manage.py createsuperuser
pause
