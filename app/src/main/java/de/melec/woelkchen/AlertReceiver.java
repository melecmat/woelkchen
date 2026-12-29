package de.melec.woelkchen;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.PowerManager;

/** Wakes up every few minutes while rain alerts are on. */
public class AlertReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        Context a = c.getApplicationContext();
        Alerts.sync(a); // sets the next alarm first, so one failed look never ends the chain
        PowerManager.WakeLock wl = a.getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "woelkchen:rain");
        wl.acquire(45_000);
        PendingResult r = goAsync();
        new Thread(() -> {
            try {
                Alerts.check(a);
            } finally {
                r.finish();
                if (wl.isHeld()) wl.release();
            }
        }).start();
    }
}
