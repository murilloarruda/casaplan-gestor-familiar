@echo off
chcp 65001 >nul
echo ============================================================
echo   REPARO AUTOMATICO DO MYSQL / MARIADB NO XAMPP (ENF+)
echo ============================================================
echo.
echo [1/4] Parando processo mysqld.exe atual...
taskkill /F /IM mysqld.exe >nul 2>&1
ping 127.0.0.1 -n 3 >nul

echo [2/4] Reparando tabelas de privilegios Aria com --safe-recover (-o -f)...
pushd "C:\xampp\mysql\data"
if exist "C:\xampp\mysql\bin\aria_chk.exe" (
    "C:\xampp\mysql\bin\aria_chk.exe" -o -f "C:\xampp\mysql\data\mysql\*.MAI"
)
popd

echo [3/4] Iniciando MariaDB temporariamente com --skip-grant-tables para reparar tabelas mysql.*...
start "" /B "C:\xampp\mysql\bin\mysqld.exe" --defaults-file="C:\xampp\mysql\bin\my.ini" --skip-grant-tables
ping 127.0.0.1 -n 5 >nul

"C:\xampp\mysql\bin\mysql.exe" -u root -e "USE mysql; REPAIR TABLE global_priv, db, proxies_priv, roles_mapping, columns_priv, tables_priv, procs_priv, help_topic EXTENDED; FLUSH PRIVILEGES; GRANT ALL PRIVILEGES ON *.* TO 'root'@'localhost' IDENTIFIED BY '' WITH GRANT OPTION; GRANT ALL PRIVILEGES ON *.* TO 'root'@'127.0.0.1' IDENTIFIED BY '' WITH GRANT OPTION; GRANT ALL PRIVILEGES ON *.* TO 'root'@'::1' IDENTIFIED BY '' WITH GRANT OPTION; FLUSH PRIVILEGES;"

echo [4/4] Reiniciando MariaDB em modo normal...
taskkill /F /IM mysqld.exe >nul 2>&1
ping 127.0.0.1 -n 3 >nul
start "" /B "C:\xampp\mysql\bin\mysqld.exe" --defaults-file="C:\xampp\mysql\bin\my.ini" --standalone
ping 127.0.0.1 -n 4 >nul

echo.
echo ============================================================
echo   CONCLUIDO! O MySQL do XAMPP foi reparado e reiniciado.
echo ============================================================
