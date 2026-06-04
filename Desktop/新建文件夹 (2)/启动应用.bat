@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 🌲 晨雾轻语 — 正在启动...
start "" /B npx electron .
