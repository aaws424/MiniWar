@echo off
REM MiniWar - start a local web server and open the game in the browser.
REM No build step is needed (plain JavaScript modules). Phones on the same
REM Wi-Fi can open http://<this-pc-ip>:%PORT%
setlocal
cd /d "%~dp0"
set PORT=8000

echo.
echo  MiniWar - http://localhost:%PORT%
echo  Your local IP addresses (use one of these on your phone):
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do echo    %%a  (port %PORT%)
echo  Press Ctrl+C to stop the server.
echo.

REM Node runs the full server (game + online multiplayer rooms).
where node >nul 2>nul
if %errorlevel%==0 (
  start "" "http://localhost:%PORT%"
  node server.js
  goto :eof
)

echo  (Node.js not found - starting offline-only server. Install Node for online play.)
where python >nul 2>nul
if %errorlevel%==0 (
  start "" "http://localhost:%PORT%"
  python -m http.server %PORT% --bind 0.0.0.0
  goto :eof
)

where py >nul 2>nul
if %errorlevel%==0 (
  start "" "http://localhost:%PORT%"
  py -m http.server %PORT% --bind 0.0.0.0
  goto :eof
)

where npx >nul 2>nul
if %errorlevel%==0 (
  start "" "http://localhost:%PORT%"
  npx --yes http-server -p %PORT% -c-1
  goto :eof
)

echo ERROR: Need Python or Node.js installed to run the local server.
pause
