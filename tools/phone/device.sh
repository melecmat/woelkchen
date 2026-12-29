#!/bin/bash
# Runs inside the Android emulator job.
pip install -q websocket-client
adb install -r -g app/build/outputs/apk/debug/app-debug.apk && timeout 900 python3 tools/phone/try.py 2>&1 | tee shots/phone.txt
adb logcat -d -v brief | grep -E "AndroidRuntime|WoelkMapy|chromium.*(ERROR|CONSOLE)|de.melec.woelkchen.*(Exception|Error)" | cut -c1-400 | tail -90 > shots/logcat.txt
echo done
