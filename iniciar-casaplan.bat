@echo off
chcp 65001 >nul
title CasaPlan — Gestor Familiar (Local: 8085 / API: 8086)
cd /d "%~dp0"

echo ========================================================================
echo   CASAPLAN — GESTOR FAMILIAR
echo   Frontend: http://localhost:8085  ^|  API: http://localhost:8086
echo   Banco MySQL dedicado: gestao_familiar (isolado do Enf+)
echo ========================================================================
echo.

:: 1. Verifica se o MySQL (porta 3306) esta ativo; se nao estiver, tenta iniciar via XAMPP
netstat -ano | findstr ":3306 " | findstr "LISTENING" >nul
if %errorlevel% neq 0 (
    echo [1/4] MySQL nao detectado na porta 3306. Tentando iniciar XAMPP MySQL...
    if exist "C:\xampp\mysql\bin\mysqld.exe" (
        powershell -NoProfile -WindowStyle Hidden -Command "Start-Process -FilePath 'C:\xampp\mysql\bin\mysqld.exe' -ArgumentList '--defaults-file=C:\xampp\mysql\bin\my.ini' -WindowStyle Hidden"
        timeout /t 4 /nobreak >nul
    ) else (
        echo [AVISO] XAMPP nao encontrado em C:\xampp. Certifique-se de que seu MySQL local esta rodando!
    )
) else (
    echo [1/4] MySQL ativo na porta 3306.
)

:: 2. Verifica dependencias
if not exist "node_modules" (
    echo [2/4] Instalando dependencias...
    call npm.cmd install
) else (
    echo [2/4] Dependencias prontas.
)

:: 3. Descobre o IP local da rede Wi-Fi para acesso via Celular e Tablet
set "LOCAL_IP=localhost"
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do (
    for /f "tokens=1" %%b in ("%%a") do (
        if not "%%b"=="127.0.0.1" set "LOCAL_IP=%%b"
    )
)

echo [3/4] Enderecos de acesso na sua rede Wi-Fi:
echo       - Desktop : http://localhost:8085
echo       - Celular : http://%LOCAL_IP%:8085
echo       - Tablet  : http://%LOCAL_IP%:8085/?tablet=1
echo.

:: 4. Abre o navegador apos 3 segundos em paralelo e inicia Frontend + Backend
echo [4/4] Iniciando Servidor API (8086) e Frontend Vite (8085)...
echo       Pressione Ctrl+C nesta janela para encerrar o CasaPlan.
echo.

start "" /b cmd /c "timeout /t 4 /nobreak >nul && start http://localhost:8085"
call npm.cmd run dev

pause
