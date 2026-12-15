@echo off
title Unlockt - Instagram Saved Vault Server
color 0B
cls
echo ================================================================
echo           UNLOCKT - INSTAGRAM SAVED VAULT & MEDIA STUDIO
echo       Developed by Mahmoud Madi | VOXO Labs (@voxolabs.ai)
echo ================================================================
echo.

:: Check Node.js installation
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not installed or not in PATH!
    echo Please download and install Node.js 18+ from: https://nodejs.org
    echo.
    pause
    exit /b 1
)

:: Check if node_modules exists, install if missing
if not exist "node_modules" (
    echo [INFO] First time setup detected! Installing dependencies...
    call npm install
    if %errorlevel% neq 0 (
        echo [ERROR] npm install failed. Please check your internet connection.
        pause
        exit /b 1
    )
    echo [SUCCESS] Dependencies installed successfully!
    echo.
)

echo [INFO] Starting local vault server at http://localhost:3000 ...
echo [NOTE] Keep this terminal window open while using Unlockt.
echo.

:: Open browser after 2 seconds
start "" "http://localhost:3000"

:: Start the Express Server
node server.js

pause