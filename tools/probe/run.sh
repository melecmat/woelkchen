#!/bin/bash
M=$(cat tools/probe/mode.txt); [ "$M" = none ] && exit 0
if [ "$M" = clouds ]; then python3 tools/probe/clouds.py "$1"; exit; fi
if [ "$M" = icons ]; then python3 tools/probe/icons.py "$1"; exit; fi
pip install -q playwright pillow
if [ "$M" = web ]; then playwright install --with-deps webkit > /dev/null 2>&1; python3 tools/web.py /tmp/dist && python3 tools/test/web.py /tmp/dist "$1" webkit live; exit; fi
playwright install --with-deps chromium > /dev/null 2>&1
if [ "$M" = both ]; then (python3 tools/probe/record.py "$1"); python3 -m playwright install --with-deps webkit > /dev/null 2>&1; python3 tools/web.py /tmp/dist && python3 tools/test/web.py /tmp/dist "$1" webkit live; exit; fi
if [ "$M" = record ]; then python3 tools/probe/record.py "$1"; exit; fi
python3 tools/test/tour.py "$1" $M
