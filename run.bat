@echo off
REM One-click start for Windows: installs packages (first time) and runs API + React app
cd /d "%~dp0"
if not exist server\.env (
  copy server\.env.example server\.env >nul
  echo.
  echo  Created server\.env  -  open it and set DB_PASSWORD to your MySQL password, then run this again.
  notepad server\.env
  exit /b
)
findstr /c:"DB_PASSWORD=your_mysql_password" server\.env >nul && (
  echo.
  echo  Please set DB_PASSWORD in server\.env to your MySQL password, save, then run this again.
  notepad server\.env
  exit /b
)
if not exist node_modules call npm install
if not exist server\node_modules call npm install --prefix server
if not exist client\node_modules call npm install --prefix client
echo.
echo  Starting EduTrack:  API http://localhost:5000   Web http://localhost:5173
echo.
call npm run dev
