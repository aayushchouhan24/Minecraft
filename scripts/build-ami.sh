#!/bin/bash
# SheryCraft - AMI Builder Script
# Run this script on a fresh Ubuntu 24.04 EC2 instance to prepare it for the custom AMI.
# This AMI supports the Ephemeral Server Architecture:
#   /server-runtime  — immutable (mods, plugins, server.jar)
#   /server-data     — mutable  (worlds, configs, playerdata — backed up)
#   /server          — working  (merged runtime + data)

set -e

echo "Updating system packages..."
export DEBIAN_FRONTEND=noninteractive
export NEEDRESTART_MODE=a
if [ -f /etc/needrestart/needrestart.conf ]; then
  sudo sed -i 's/#$nrconf{restart} = '"'"'i'"'"';/$nrconf{restart} = '"'"'a'"'"';/g' /etc/needrestart/needrestart.conf || true
fi

sudo apt-get update
sudo apt-get upgrade -y

echo "Installing base dependencies..."
sudo apt-get install -y curl wget jq tar gzip zstd openjdk-21-jre-headless screen

echo "Installing Node.js 20.x..."
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

echo "Installing PM2 globally..."
sudo npm install -g pm2

echo "Setting up Agent Directory..."
# Using ubuntu user home
mkdir -p /home/ubuntu/agent
cd /home/ubuntu/agent

echo "Installing Socket.IO client..."
npm init -y
npm install socket.io-client

echo "Creating ephemeral server directories..."
mkdir -p /home/ubuntu/server-runtime
mkdir -p /home/ubuntu/server-data
mkdir -p /home/ubuntu/server

echo "Ensuring correct ownership..."
sudo chown -R ubuntu:ubuntu /home/ubuntu/agent
sudo chown -R ubuntu:ubuntu /home/ubuntu/server-runtime
sudo chown -R ubuntu:ubuntu /home/ubuntu/server-data
sudo chown -R ubuntu:ubuntu /home/ubuntu/server

echo ""
echo "=========================================================="
echo "✅ AMI Preparation Complete! (Ephemeral Server Architecture)"
echo ""
echo "Installed: Java 21, Node.js 20, PM2, zstd, jq, screen"
echo ""
echo "You can now go to the AWS Console, select this instance,"
echo "and choose Actions > Image and templates > Create image."
echo "Once the AMI is created, update the AMI ID in apps/backend/src/services/aws.ts."
echo "=========================================================="
