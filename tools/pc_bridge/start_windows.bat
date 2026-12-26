@echo off
chcp 65001 >nul
title Leostryx PC Bridge
cd /d "%~dp0"
where python >nul 2>nul
if errorlevel 1 (
    echo Python 3 is required. Install from https://www.python.org/downloads/
    pause
    exit /b 1
)
python -c "import qrcode" >nul 2>nul
if errorlevel 1 (
    echo Installing qrcode for terminal QR code...
    python -m pip install --quiet --disable-pip-version-check qrcode
)
set PYTHONUTF8=1
python leostryx_pc_bridge.py %*
pause
