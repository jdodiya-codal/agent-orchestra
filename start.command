#!/bin/bash
# ==============================================================================
# Agent Orchestra - macOS Double-Click Launcher
# Double-click this file from macOS Finder or Desktop to launch Agent Orchestra.
# It will immediately open a native Finder dialog to select your project folder.
# ==============================================================================

cd "$(dirname "$0")"
clear
echo "=========================================================="
echo "🤖 Agent Orchestra - AI Coding Assistant (macOS Launcher)"
echo "=========================================================="
echo ""

# Launch CLI with native Finder folder picker enabled
node bin/cli.js --browse

echo ""
read -p "Press [Enter] to exit..."
