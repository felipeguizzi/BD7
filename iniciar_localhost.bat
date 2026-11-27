@echo off
chcp 65001 >nul
set "PY=C:\Users\felip\AppData\Local\Programs\Python\Python312\python.exe"
cd /d "%~dp0"
echo.
echo  O endereco exato sera mostrado abaixo (normalmente http://127.0.0.1:8080/).
echo  Pressione Ctrl+C para encerrar.
echo.
"%PY%" "%~dp0serve.py"
pause
