#!/bin/bash
pip install -q playwright && playwright install --with-deps chromium > /dev/null 2>&1
python3 tools/test/tour.py "$1" $(cat tools/probe/mode.txt)
