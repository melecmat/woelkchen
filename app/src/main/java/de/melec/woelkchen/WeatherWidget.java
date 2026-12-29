package de.melec.woelkchen;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.util.SizeF;
import android.widget.RemoteViews;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.Map;

/** The home-screen widget. The landscape is a picture from the app's resources, the words are drawn on top. */
public class WeatherWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        Alerts.sync(c);
        work(c, goAsync(), 12 * 60_000L);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) {
        work(c, goAsync(), 60 * 60_000L);
    }

    private static void work(Context c, PendingResult r, long maxAge) {
        Context a = c.getApplicationContext();
        new Thread(() -> {
            try {
                update(a, maxAge);
            } finally {
                r.finish();
            }
        }).start();
    }

    static int[] ids(Context c) {
        return AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, WeatherWidget.class));
    }

    /** Redraws all widgets. Runs on a background thread. */
    static void update(Context c, long maxAge) {
        int[] ids = ids(c);
        if (ids.length == 0) return;
        Prefs p = new Prefs(c);
        Prefs.Place at = p.place(p.widgetPlace());
        if (at == null) return; // no place chosen yet
        if (at.gps && Locator.backgroundAllowed(c)) { // travel along
            Alerts.follow(c, p);
            at = p.place(p.widgetPlace());
        }
        Weather w = Weather.load(c, at, p.model(), maxAge);
        if (w == null) return; // keep the last picture
        w.setRain(Weather.nowcast(c, at, p.model()));
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (int id : ids) {
            try {
                m.updateAppWidget(id, views(c, m.getAppWidgetOptions(id), w, p.words(), at.lat));
            } catch (RuntimeException e) {
                // one broken widget must not stop the others
            }
        }
    }

    static RemoteViews views(Context c, Bundle o, Weather w, Words l, double lat) {
        ArrayList<SizeF> sizes = null;
        if (Build.VERSION.SDK_INT >= 31) {
            sizes = Build.VERSION.SDK_INT >= 33
                    ? o.getParcelableArrayList(AppWidgetManager.OPTION_APPWIDGET_SIZES, SizeF.class)
                    : o.getParcelableArrayList(AppWidgetManager.OPTION_APPWIDGET_SIZES);
        }
        if (sizes != null && !sizes.isEmpty() && sizes.size() <= 4 && Build.VERSION.SDK_INT >= 31) {
            Map<SizeF, RemoteViews> map = new HashMap<>();
            for (SizeF s : sizes) if (s.getWidth() > 20 && s.getHeight() > 20) map.put(s, one(c, w, l, lat, s.getWidth(), s.getHeight()));
            if (!map.isEmpty()) return map.size() == 1 ? map.values().iterator().next() : new RemoteViews(map);
        }
        int wd = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0), hd = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        return one(c, w, l, lat, wd < 40 ? 320 : wd, hd < 40 ? 150 : hd);
    }

    static RemoteViews one(Context c, Weather w, Words l, double lat, float wd, float hd) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        String name = "w_" + w.scene(lat) + (wd / hd > 1.85f ? "_wide" : wd / hd > 1.25f ? "_mid" : "_tall");
        int id = c.getResources().getIdentifier(name, "drawable", c.getPackageName());
        if (id != 0) v.setImageViewResource(R.id.scene, id);
        v.setImageViewBitmap(R.id.info, new WidgetPainter(c).draw(w, l, wd, hd, c.getResources().getDisplayMetrics().density));
        v.setContentDescription(R.id.info, w.place + ", " + WidgetPainter.deg(w.temp) + ", " + Weather.kindName(w.kind, w.night, l) + ". " + w.rainLine(l));
        Intent i = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        v.setOnClickPendingIntent(android.R.id.background, PendingIntent.getActivity(c, 1, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return v;
    }
}
