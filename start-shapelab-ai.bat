@echo off
title ShapeLab 3D — Local + AI Server
cd /d "%~dp0"
echo Starting ShapeLab 3D server on http://localhost:5183 ...
echo (Copy .env.example to .env and add an API key to enable live AI generation.)
start "" "http://localhost:5183"
node server/index.mjs
pause
