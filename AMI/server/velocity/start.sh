#!/bin/bash
# Velocity Proxy Startup Script
# 512MB RAM Budget, G1GC tuning for proxy

/opt/java/21/bin/java -Xms512M -Xmx512M \
  -XX:+UseG1GC \
  -XX:MaxGCPauseMillis=50 \
  -XX:+ParallelRefProcEnabled \
  -XX:+UnlockExperimentalVMOptions \
  -XX:+DisableExplicitGC \
  -XX:+AlwaysPreTouch \
  -XX:+PerfDisableSharedMem \
  -XX:G1NewSizePercent=20 \
  -XX:G1MaxNewSizePercent=40 \
  -Dterminal.jline=false \
  -Dterminal.ansi=true \
  -jar velocity.jar
