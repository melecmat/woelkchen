#!/bin/bash
# Runs inside the Android emulator job.
pip install -q websocket-client
adb install -r -g app/build/outputs/apk/debug/app-debug.apk && python3 tools/test/phone.py 2>&1 | tee shots/phone.txt
adb logcat -d -v brief | grep -E "AndroidRuntime|WIDGETTEST|chromium.*(ERROR|CONSOLE)|RemoteViews|de.melec.woelkchen.*(Exception|Error)" | tail -90 > shots/logcat.txt
echo done
