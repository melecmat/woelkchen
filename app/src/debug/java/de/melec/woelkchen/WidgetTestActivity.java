package de.melec.woelkchen;

import android.app.Activity;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;

/** Test only, not in the released app: inflates the real RemoteViews at launcher sizes. extras: kind, night, rain, temp */
public class WidgetTestActivity extends Activity {
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setBackgroundColor(0xFF6B7F99);
        col.setPadding(20, 90, 20, 20);
        ScrollView s = new ScrollView(this);
        s.addView(col);
        setContentView(s);
        String kind = getIntent().getStringExtra("kind"), rain = getIntent().getStringExtra("rain");
        boolean night = getIntent().getBooleanExtra("night", false);
        Words l = new Words(getIntent().hasExtra("lang") ? getIntent().getStringExtra("lang") : "de");
        float temp = getIntent().getFloatExtra("temp", 99);
        if (getIntent().getBooleanExtra("alert", false)) Log.i("WIDGETTEST", "test alert shown: " + Alerts.test(this));
        if (getIntent().getBooleanExtra("pin", false))
            android.appwidget.AppWidgetManager.getInstance(this).requestPinAppWidget(new android.content.ComponentName(this, WeatherWidget.class), null, null);
        new Thread(() -> {
            rules();
            Prefs.Place p = new Prefs.Place();
            p.name = getIntent().hasExtra("place") ? getIntent().getStringExtra("place") : "München";
            p.lat = getIntent().getFloatExtra("lat", 48.1374f);
            p.lon = getIntent().getFloatExtra("lon", 11.5755f);
            worldRadar();
            for (double[] q : new double[][]{{48.21, 16.37}, {52.23, 21.01}, {59.33, 18.07}, {41.9, 12.5}}) // the second source, live
                try {
                    java.io.File dir = new java.io.File(getCacheDir(), "radar");
                    dir.mkdirs();
                    long ms = System.currentTimeMillis();
                    WorldRadar.Line e = Opera.at(dir, "test" + q[0], new java.util.HashSet<>(), q[0], q[1], ms);
                    Log.i("WIDGETTEST", "WORLD Europe's radar " + q[0] + " " + q[1] + ": " + (e == null ? "no radar" : e.mm.size() + " steps, most " + java.util.Collections.max(e.mm) + ", " + (System.currentTimeMillis() - ms) + " ms"));
                } catch (Exception e) {
                    Log.i("WIDGETTEST", "WORLD Europe's radar " + q[0] + ": " + e);
                }
            Weather w = Weather.load(this, p, "mix", 3600_000L);
            if (w == null) {
                Log.e("WIDGETTEST", "no weather");
                return;
            }
            if (kind == null) w.setRain(Weather.nowcast(this, p, "mix"));
            Log.i("WIDGETTEST", "live " + w.temp + " " + w.kind + " hours " + w.hours.size() + " days " + w.days.size() + " rain " + w.rain.state + " scene " + w.scene(p.lat) + " line " + w.rainLine(l));
            StringBuilder ds = new StringBuilder();
            for (Weather.Day q : w.days) ds.append(String.format(java.util.Locale.ROOT, "%.2f %.2f %s | ", q.hi, q.lo, q.kind));
            Log.i("WIDGETTEST", "DAYS learned " + (Prefs.learned(this, p) != null) + " " + ds);
            if (kind != null) {
                w.kind = kind;
                w.night = night;
                w.golden = false;
                if (temp < 90) w.temp = temp;
                Weather.Rain r = new Weather.Rain();
                r.state = rain == null ? "dry" : rain;
                r.at = System.currentTimeMillis() + 25 * 60_000L;
                r.peak = 1.2;
                w.setRain(r);
            }
            sizes(w, l);
            float[][] sizes = {{280, 139}, {360, 160}, {170, 170}, {360, 76}, {170, 76}, {270, 110}, {340, 205}, {360, 350}};
            runOnUiThread(() -> {
                float d = getResources().getDisplayMetrics().density;
                LinearLayout row = null;
                for (float[] z : sizes) {
                    FrameLayout f = new FrameLayout(this);
                    View v = WeatherWidget.one(this, w, l, p.lat, z[0], z[1]).apply(this, f);
                    f.addView(v, new FrameLayout.LayoutParams((int) (z[0] * d), (int) (z[1] * d)));
                    LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams((int) (z[0] * d), (int) (z[1] * d));
                    lp.setMargins(0, 0, 16, 16);
                    if (z[0] < 200) {
                        if (row == null) {
                            row = new LinearLayout(this);
                            col.addView(row);
                        }
                        row.addView(f, lp);
                    } else col.addView(f, lp);
                }
            });
        }).start();
    }

    /** Words on top of each other at any size? Measured with the phone's own letters. */
    private void sizes(Weather w, Words l) {
        int n = 0, bad = 0;
        StringBuilder o = new StringBuilder();
        for (int wd = 110; wd <= 400; wd += 18)
            for (int hd = 50; hd <= 400; hd += 13) {
                WidgetPainter p = new WidgetPainter(this);
                p.draw(w, l, wd, hd, 0.1f).recycle();
                String s = p.clashes();
                n++;
                if (!s.isEmpty() && bad++ < 6) o.append(' ').append(wd).append('x').append(hd).append(s);
            }
        Log.i("WIDGETTEST", "SIZES " + n + ", with words on top of each other: " + bad + o);
    }

    /** Our own rain forecast for places outside the German radar, with the live pictures. */
    private void worldRadar() {
        double[][] at = {{48.855, 16.049}, {50.088, 14.42}, {41.39, 2.17}, {51.5, -0.12}, {59.33, 18.06}, {45.46, 9.19}, {28.46, -16.25}, {-13.53, -71.97}};
        for (double[] q : at)
            try {
                long t = System.currentTimeMillis();
                WorldRadar.Line r = WorldRadar.at(this, q[0], q[1], t);
                StringBuilder o = new StringBuilder();
                if (r != null) for (double v : r.mm) o.append(String.format(java.util.Locale.ROOT, "%.1f ", v));
                Log.i("WIDGETTEST", "WORLD " + q[0] + "," + q[1] + " " + (System.currentTimeMillis() - t) + " ms " + (r == null ? "no radar" : Weather.judge(r.t, r.mm, 2).state + " " + o));
            } catch (Exception e) {
                Log.e("WIDGETTEST", "WORLD " + q[0], e);
            }
    }

    private static org.json.JSONObject radar(long now, java.util.function.IntUnaryOperator v) throws Exception {
        java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'+00:00'", java.util.Locale.ROOT);
        f.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
        org.json.JSONArray a = new org.json.JSONArray();
        for (int i = -2; i < 25; i++) {
            org.json.JSONArray g = new org.json.JSONArray();
            for (int y = 0; y < 3; y++) g.put(new org.json.JSONArray().put(v.applyAsInt(i * 5)).put(v.applyAsInt(i * 5)).put(v.applyAsInt(i * 5)));
            a.put(new org.json.JSONObject().put("timestamp", f.format(new java.util.Date(now + i * 300_000L))).put("precipitation_5", g));
        }
        return new org.json.JSONObject().put("radar", a);
    }

    /** The alert rules with invented radar pictures. */
    private static void rules() {
        try {
            long now = System.currentTimeMillis() / 300_000L * 300_000L, m = 60_000L;
            Weather.Rain dry = Weather.radar(radar(now, t -> 0), now), soon = Weather.radar(radar(now, t -> t >= 25 && t < 70 ? 12 : 0), now),
                    wet = Weather.radar(radar(now, t -> 9), now), stops = Weather.radar(radar(now, t -> t < 35 ? 9 : 0), now), blip = Weather.radar(radar(now, t -> t == 20 ? 9 : 0), now), late = Weather.radar(radar(now, t -> t >= 80 ? 40 : 0), now);
            StringBuilder o = new StringBuilder();
            o.append("dry=").append(dry.state).append(" soon=").append(soon.state).append('@').append((soon.at - now) / m).append("-").append((soon.until - now) / m).append(" peak ").append(soon.peak)
                    .append(" wet=").append(wet.state).append(" stops=").append(stops.state).append('@').append((stops.at - now) / m).append(" blip=").append(blip.state).append(" late=").append(late.state).append('@').append((late.at - now) / m);
            o.append(" | due: dry ").append(Alerts.due(dry, 30, false, 0, now)).append(" soon ").append(Alerts.due(soon, 30, false, 0, now)).append(" lead15 ").append(Alerts.due(soon, 15, false, 0, now))
                    .append(" onlyModerate ").append(Alerts.due(soon, 30, true, 0, now)).append(" again ").append(Alerts.due(soon, 30, false, now - 20 * m, now)).append(" wet ").append(Alerts.due(wet, 30, false, 0, now)).append(" late30 ").append(Alerts.due(late, 30, false, 0, now)).append(" late90mod ").append(Alerts.due(late, 90, true, 0, now));
            org.json.JSONObject q = new org.json.JSONObject().put("quiet", true).put("from", 22).put("to", 7);
            java.util.Calendar c = java.util.Calendar.getInstance();
            for (int h : new int[]{3, 6, 7, 12, 21, 22, 23}) {
                c.set(java.util.Calendar.HOUR_OF_DAY, h);
                c.set(java.util.Calendar.MINUTE, 30);
                long u = Alerts.quietUntil(q, c.getTimeInMillis());
                o.append(" | ").append(h).append(":30 quiet ").append(u == 0 ? "no" : "for " + Math.round((u - c.getTimeInMillis()) / 360_000.0) / 10.0 + " h");
            }
            Log.i("WIDGETTEST", "RULES " + o);
        } catch (Exception e) {
            Log.e("WIDGETTEST", "RULES failed", e);
        }
    }
}
