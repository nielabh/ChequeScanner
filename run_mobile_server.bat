@echo off
echo Starting Cheque Scanner Server...
echo.
echo 1. Make sure your Phone is on the same WiFi as this PC.
echo 2. Allow access if Windows Firewall pops up.
echo 3. On your phone, open Chrome and type:
echo.
echo    http://192.168.29.13:8000
echo.
echo (Press Ctrl+C to stop the server)
echo.
python -m http.server 8000
pause
