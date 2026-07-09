#!/usr/bin/env bash
# 启动太阳系模拟：先确保星历存在，再起本地服务器
set -euo pipefail
cd "$(dirname "$0")"
[ -f data/ephemeris.json ] || ./cpp/build.sh
PORT="${1:-8123}"
echo "打开 http://localhost:${PORT}"
python3 -m http.server "$PORT"
