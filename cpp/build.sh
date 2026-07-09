#!/usr/bin/env bash
# 编译并运行 C++ 星历工具，生成 data/ephemeris.json
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p ../data
clang++ -O2 -std=c++17 -Wall ephemeris.cpp -o ephemeris
./ephemeris ../data/ephemeris.json
