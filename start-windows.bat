@echo off
setlocal
cd /d "%~dp0"
echo.
echo  REPLI CM SMP-01 startet (nur lokal auf diesem PC erreichbar).
echo  Fenster offen lassen, solange du arbeitest. Beenden mit Strg+C.
echo.
where py >nul 2>nul
if %errorlevel%==0 (
  py -3 serve.py
  goto :eof
)
where python >nul 2>nul
if %errorlevel%==0 (
  python serve.py
  goto :eof
)
echo Python 3 wurde nicht gefunden. Bitte von https://www.python.org installieren
echo (Option "Add python.exe to PATH" aktivieren) und erneut starten.
pause
