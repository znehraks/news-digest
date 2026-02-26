#!/bin/bash
set -e

cd "$(dirname "$0")"

# Load .env if present
if [ -f .env ]; then
  export $(grep -v '^#' .env | xargs)
fi

echo "Starting video render server..."
npx tsx server.ts &
SERVER_PID=$!
echo "Server started (PID: $SERVER_PID)"

# Wait for server to be ready
sleep 2

echo "Starting cloudflared tunnel..."
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "  Copy the tunnel URL and update n8n workflow"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
cloudflared tunnel --url http://localhost:${PORT:-3100}

# Clean up server when cloudflared exits
kill $SERVER_PID 2>/dev/null
echo "Server stopped."
