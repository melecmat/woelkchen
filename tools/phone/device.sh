#!/bin/bash
# Runs inside the Android emulator job.
pip install -q websocket-client
adb logcat -c; adb logcat -v brief > /tmp/all.txt 2>&1 &
( while true; do date +%T; free -m | sed -n 2p; ps aux --sort=-rss | awk 'NR==2{print $6/1024" MB "$11}'; sleep 5; done ) > shots/memory.txt 2>&1 &
adb shell settings put global hide_error_dialogs 1 # the slow test device itself hangs now and then
adb install -r -g app/build/outputs/apk/debug/app-debug.apk && timeout 700 python3 tools/phone/try.py 2>&1 | tee shots/phone.txt
grep -E "AndroidRuntime|WoelkMapy|chromium|de.melec.woelkchen.*(Exception|Error)|libc|DEBUG|lowmemory|gralloc|EGL" /tmp/all.txt | cut -c1-300 | tail -120 > shots/logcat.txt; tail -40 /tmp/all.txt | cut -c1-240 > shots/last.txt
grep -E 'ANR in|Reason:|ActivityManager.*(Load|CPU)|InputDispatcher.*(not responding|dispatching)|Choreographer.*Skipped|Davey' /tmp/all.txt | cut -c1-260 | tail -60 > shots/anr.txt
timeout 10 adb get-state; kill %1 %2; timeout 20 adb -s emulator-5554 emu kill; pkill -9 -f qemu-system; echo done
