package de.melec.woelkchen;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.location.Location;
import android.os.Build;

import org.json.JSONObject;

import java.util.Calendar;

/** Optional "rain is coming" notifications, and the clockwork that keeps widget and alerts going. */
final class Alerts {
    private static final String CHANNEL = "rain";
    private static final int JOB = 7, NOTE = 1;

    static boolean on(Prefs p) {
        return p.alerts().optBoolean("on", false);
    }

    /** Starts or stops the background work to match the settings. Cheap, may be called any time. */
    static void sync(Context c) {
        Prefs p = new Prefs(c);
        boolean alerts = on(p), widget = WeatherWidget.ids(c).length > 0;
        JobScheduler js = c.getSystemService(JobScheduler.class);
        if (alerts || widget) {
            if (js.getPendingJob(JOB) == null)
                js.schedule(new JobInfo.Builder(JOB, new ComponentName(c, RefreshJob.class))
                        .setPeriodic(30 * 60_000L, 10 * 60_000L)
                        .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                        .setPersisted(true).build());
        } else js.cancel(JOB);
        if (alerts) next(c, p);
        else c.getSystemService(AlarmManager.class).cancel(pending(c));
    }

    private static PendingIntent pending(Context c) {
        return PendingIntent.getBroadcast(c, 2, new Intent(c, AlertReceiver.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Next look at the radar: every 10 minutes (15 for long lead times), or when the quiet hours end. */
    static void next(Context c, Prefs p) {
        long now = System.currentTimeMillis(), at = now + (p.alerts().optInt("lead", 30) <= 30 ? 10 : 15) * 60_000L;
        long q = quietUntil(p.alerts(), now);
        if (q > 0) at = q;
        AlarmManager am = c.getSystemService(AlarmManager.class);
        try {
            if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending(c));
            else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending(c));
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending(c));
        }
    }

    /** 0 outside the quiet hours, otherwise the moment they end. Uses the phone's clock. */
    static long quietUntil(JSONObject a, long now) {
        if (!a.optBoolean("quiet", true)) return 0;
        int from = a.optInt("from", 22), to = a.optInt("to", 7);
        if (from == to) return 0;
        Calendar k = Calendar.getInstance();
        k.setTimeInMillis(now);
        int h = k.get(Calendar.HOUR_OF_DAY);
        boolean quiet = from < to ? h >= from && h < to : h >= from || h < to;
        if (!quiet) return 0;
        if (h >= to) k.add(Calendar.DAY_OF_MONTH, 1);
        k.set(Calendar.HOUR_OF_DAY, to);
        k.set(Calendar.MINUTE, 0);
        k.set(Calendar.SECOND, 0);
        return k.getTimeInMillis();
    }

    /** Looks at the next two hours and notifies once per rain event. Background thread only. */
    static void check(Context c) {
        Prefs p = new Prefs(c);
        if (!on(p)) return;
        SharedPreferences sp = p.raw();
        long now = System.currentTimeMillis();
        sp.edit().putLong("checkedAt", now).apply();
        JSONObject a = p.alerts();
        if (quietUntil(a, now) > 0) return;
        String id = a.optString("place", "gps");
        if ("gps".equals(id) && a.optBoolean("bg") && Locator.backgroundAllowed(c)) follow(c, p);
        Prefs.Place at = p.place(id);
        if (at == null) return;
        Weather.Rain r = Weather.nowcast(c, at, p.model());
        if (!due(r, a.optInt("lead", 30), "mod".equals(a.optString("min")), sp.getLong("toldAt", 0), now)) return;
        Weather w = Weather.load(c, at, p.model(), 60 * 60_000L);
        if (show(c, p, at, r, w, false)) sp.edit().putLong("toldAt", now).apply();
    }

    /** Pure rule, easy to test: rain starts within the lead time, is strong enough, and was not announced in the last 90 minutes. */
    static boolean due(Weather.Rain r, int lead, boolean moderateOnly, long toldAt, long now) {
        if (!"soon".equals(r.state)) return false;
        if (moderateOnly && r.peak < 2.5) return false;
        if (r.at - now > (lead + 3) * 60_000L) return false;
        return now - toldAt > 90 * 60_000L;
    }

    static synchronized void follow(Context c, Prefs p) {
        Location l = Locator.find(c, 10 * 60_000L, 6000);
        if (l == null) return;
        SharedPreferences sp = p.raw();
        if (l.getTime() <= sp.getLong("bgAt", 0)) return;
        double la = Double.longBitsToDouble(sp.getLong("bgLat", 0)), lo = Double.longBitsToDouble(sp.getLong("bgLon", 0));
        float[] m = new float[1];
        Location.distanceBetween(la, lo, l.getLatitude(), l.getLongitude(), m);
        SharedPreferences.Editor e = sp.edit().putLong("bgAt", l.getTime());
        if (m[0] > 1500 || sp.getString("bgName", null) == null) {
            String t = Locator.town(Locator.name(c, l.getLatitude(), l.getLongitude(), p.words()));
            e.putLong("bgLat", Double.doubleToLongBits(l.getLatitude())).putLong("bgLon", Double.doubleToLongBits(l.getLongitude()))
                    .putString("bgName", t == null ? p.words().t("Here", "Hier", "Tady") : t);
        }
        e.apply();
    }

    static boolean show(Context c, Prefs p, Prefs.Place at, Weather.Rain r, Weather w, boolean test) {
        if (Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false;
        Words l = p.words();
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        NotificationChannel ch = new NotificationChannel(CHANNEL, l.t("Rain alerts", "Regenwarnung", "Upozornění na déšť"), NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription(l.t("Tells you before it rains or snows", "Sagt Bescheid, bevor es regnet oder schneit", "Dá vědět, než začne pršet nebo sněžit"));
        nm.createNotificationChannel(ch);
        java.util.TimeZone tz = w == null ? java.util.TimeZone.getDefault() : w.tz;
        boolean snow = w != null && w.temp <= 1;
        String what = Weather.wetName(snow, r.peak, l);
        long min = Math.max(0, Math.round((r.at - System.currentTimeMillis()) / 60_000.0));
        String title = what + (min < 4 ? l.t(" is about to start", " fängt gleich an", " každou chvíli začne") : l.t(" in about ", " in etwa ", " asi za ") + min + " min");
        String level = r.peak < 2.5 ? l.t("light", "leicht", "slabý") : r.peak < 10 ? l.t("moderate", "mäßig", "mírný") : l.t("strong", "stark", "silný");
        String body = at.name + " · " + level + ", " + (r.until > 0 ? l.t("until about ", "bis etwa ", "asi do ") + Weather.hm(r.until, tz)
                : l.t("still going two hours from now", "länger als zwei Stunden ab jetzt", "ještě za dvě hodiny bude padat"));
        if (test) body = l.t("Test. ", "Test. ", "Zkouška. ") + body;
        PendingIntent open = PendingIntent.getActivity(c, 3, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        nm.notify(NOTE, new Notification.Builder(c, CHANNEL).setSmallIcon(R.drawable.ic_umbrella).setColor(0xFF2F8FE6).setContentTitle(title).setContentText(body)
                .setContentIntent(open).setAutoCancel(true).setCategory(Notification.CATEGORY_REMINDER).setTimeoutAfter(2 * 3600_000L).build());
        return true;
    }

    /** Sample with invented rain, so that the sound and the look can be tried on a dry day. */
    static boolean test(Context c) {
        Prefs p = new Prefs(c);
        Weather.Rain r = new Weather.Rain();
        r.state = "soon";
        r.at = System.currentTimeMillis() + 20 * 60_000L;
        r.until = r.at + 50 * 60_000L;
        r.peak = 1.4;
        Prefs.Place at = p.place(p.alerts().optString("place", "gps"));
        return show(c, p, at == null ? new Prefs.Place() : at, r, null, true);
    }
}
