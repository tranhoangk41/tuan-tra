@echo off
chcp 65001 >nul
title May AI tuan tra
cd /d "%~dp0"
where node >nul 2>nul || (echo Chua cai Node.js. Tai ban LTS o https://nodejs.org roi chay lai. & pause & exit /b)
node may-ai.mjs
pause
