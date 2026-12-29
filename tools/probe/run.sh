#!/bin/bash
pip install -q pillow; [ -f tools/probe/stations.on ] && python3 tools/probe/stations.py "$1"
M=$(cat tools/probe/mode.txt); [ "$M" = none ] && exit 0
pip install -q playwright && playwright install --with-deps chromium > /dev/null 2>&1
python3 tools/test/tour.py "$1" $M
