#!/usr/bin/env bash
# 一键启动：确保星历存在 → 后台起本地服务器 → 自动打开浏览器
# 用法: ./start.sh [端口]   （默认 8123；对应停止脚本 ./stop.sh）
set -euo pipefail
cd "$(dirname "$0")"
PORT="${1:-8123}"
PIDFILE=".server.pid"

if [ -f "$PIDFILE" ] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
  echo "已在运行 (PID $(cat "$PIDFILE")) → http://localhost:${PORT}"
  command -v open >/dev/null && open "http://localhost:${PORT}"
  exit 0
fi

[ -f data/ephemeris.json ] || ./cpp/build.sh

python3 -m http.server "$PORT" >/dev/null 2>&1 &
echo $! > "$PIDFILE"
sleep 1
if ! kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
  rm -f "$PIDFILE"
  echo "启动失败：端口 ${PORT} 可能被占用（试试 ./start.sh 8124）" >&2
  exit 1
fi
echo "已启动: http://localhost:${PORT}  (PID $(cat "$PIDFILE")，停止请运行 ./stop.sh)"
command -v open >/dev/null && open "http://localhost:${PORT}"
