#!/bin/bash
# Load environment variables from the agent .env file
if [ -f /srv/sherycraft/agent/.env ]; then
  export $(grep -v '^#' /srv/sherycraft/agent/.env | xargs)
fi

# Ensure sqlite3 CLI is installed (required by agent sync loop)
if ! command -v sqlite3 &> /dev/null; then
  echo "📦 sqlite3 not found. Installing..."
  sudo apt-get update && sudo apt-get install -y sqlite3
fi


echo "🚀 Starting Velocity Proxy..."
pm2 start /srv/sherycraft/server/velocity/start.sh --name "sherycraft-velocity" --cwd "/srv/sherycraft/server/velocity"

echo "🚀 Starting Local Agent..."
pm2 start /srv/sherycraft/agent/dist/index.js --name "sherycraft-agent" --cwd "/srv/sherycraft/agent"

echo "💾 Saving PM2 process list..."
pm2 save

echo "✅ All services successfully launched under PM2!"
