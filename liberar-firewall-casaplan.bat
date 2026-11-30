@echo off
chcp 65001 >nul
title Liberar Firewall Windows — CasaPlan (Portas 8085 e 8086)

echo ========================================================================
echo   Liberando portas 8085 (Frontend) e 8086 (API) no Firewall do Windows
echo   Necessario apenas 1 vez para acessar do Celular/Tablet no Wi-Fi!
echo ========================================================================
echo.

net session >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERRO] Execute este arquivo clicando com o botao direito ^> "Executar como administrador".
    pause
    exit /b 1
)

netsh advfirewall firewall delete rule name="CasaPlan Frontend 8085" >nul 2>&1
netsh advfirewall firewall delete rule name="CasaPlan API 8086" >nul 2>&1

netsh advfirewall firewall add rule name="CasaPlan Frontend 8085" dir=in action=allow protocol=TCP localport=8085
netsh advfirewall firewall add rule name="CasaPlan API 8086" dir=in action=allow protocol=TCP localport=8086

echo.
echo [OK] Portas 8085 e 8086 liberadas com sucesso!
echo      Agora voce pode abrir o CasaPlan no celular e tablet pelo IP do Wi-Fi.
pause
