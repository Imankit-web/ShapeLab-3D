@echo off
cd /d "%~dp0"
start "" "http://localhost:5181"
python -m http.server 5181
