#!/usr/bin/env bash
# 一键停止：按 PID 干净退出；PID 丢失时按端口兜底清理（仅限 http.server 进程）
# 用法: ./stop.sh [端口]   （默认 8123，与 start.sh 对应）
set -euo pipefail
cd "$(dirname "$0")"
PORT="${1:-8123}"
PIDFILE=".server.pid"

if [ -f "$PIDFILE" ] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
  kill "$(cat "$PIDFILE")"
  rm -f "$PIDFILE"
  echo "已停止"
  exit 0
fi

rm -f "$PIDFILE"
STOPPED=0
for pid in $(lsof -t -i ":${PORT}" 2>/dev/null || true); do
  if ps -o command= -p "$pid" 2>/dev/null | grep -q "http.server"; then
    kill "$pid" && STOPPED=1
  fi
done
[ "$STOPPED" = 1 ] && echo "已停止（按端口 ${PORT} 兜底清理）" || echo "没有在运行"
