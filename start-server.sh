#!/bin/bash
echo "================================================================"
echo "          UNLOCKT - INSTAGRAM SAVED VAULT & MEDIA STUDIO"
echo "      Developed by Mahmoud Madi | VOXO Labs (@voxolabs.ai)"
echo "================================================================"
echo ""

if ! command -v node &> /dev/null; then
    echo "[ERROR] Node.js is not installed!"
    echo "Please install Node.js 18+ from https://nodejs.org"
    exit 1
fi

if [ ! -d "node_modules" ]; then
    echo "[INFO] First time setup detected! Installing dependencies..."
    npm install
fi

echo "[INFO] Starting local vault server at http://localhost:3000 ..."
echo "[NOTE] Keep this terminal open while using Unlockt."
echo ""

# Open browser depending on OS
if [[ "$OSTYPE" == "darwin"* ]]; then
    open "http://localhost:3000" &
elif [[ "$OSTYPE" == "linux-gnu"* ]]; then
    xdg-open "http://localhost:3000" &> /dev/null &
fi

node server.js