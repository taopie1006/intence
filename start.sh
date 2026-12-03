#!/usr/bin/env bash
# Intence 启动脚本（主机 Linux）。读取同目录 .env，然后启动服务。
set -a
[ -f "$(dirname "$0")/.env" ] && source "$(dirname "$0")/.env"
set +a
exec node "$(dirname "$0")/server.mjs" "$@"
