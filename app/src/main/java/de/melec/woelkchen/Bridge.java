package de.melec.woelkchen;

import android.Manifest;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.location.Address;
import android.location.Location;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.os.SystemClock;
import android.provider.Settings;
import android.webkit.JavascriptInterface;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/** What the page may ask the phone to do. The page only ever comes from the app's own files. */
final class Bridge {
    private final MainActivity a;

    Bridge(MainActivity a) {
        this.a = a;
    }

    @JavascriptInterface
    public String loadPrefs() {
        return new Prefs(a).raw().getString("prefs", null);
    }

    @JavascriptInterface
    public void savePrefs(String s) {
        new Prefs(a).raw().edit().putString("prefs", s).commit();
        Alerts.sync(a.getApplicationContext());
        new Thread(() -> WeatherWidget.update(a.getApplicationContext(), 10 * 60_000L)).start();
    }

    /** A second way to the weather services, for when the page's own request gets lost. Answers with onNative('http', ...). */
    @JavascriptInterface
    public void http(String id, String url) {
        String h = url == null || !url.startsWith("https://") ? null : Uri.parse(url).getHost();
        boolean known = h != null && (h.endsWith(".open-meteo.com") || h.equals("api.brightsky.dev") || h.equals("mesonet.agron.iastate.edu") || h.equals("api.met.no") || h.equals("aviationweather.gov") || h.equals("hiking.waymarkedtrails.org") || h.equals("opendata.chmi.cz"));
        new Thread(() -> {
            boolean ok = false;
            String body;
            try {
                if (!known) throw new java.io.IOException("not allowed");
                body = Weather.get(url);
                ok = true;
            } catch (Exception e) {
                body = String.valueOf(e.getMessage());
            }
            a.js("onNative('http',{id:" + JSONObject.quote(id) + ",ok:" + ok + ",body:" + JSONObject.quote(body) + "})");
        }).start();
    }

    /** What was learned about the models at a place, for widget and alerts. */
    @JavascriptInterface
    public void saveMix(String place, String s) {
        a.getSharedPreferences("mix", android.content.Context.MODE_PRIVATE).edit().putString(place, s).apply();
        new Thread(() -> WeatherWidget.update(a.getApplicationContext(), 60 * 60_000L)).start();
    }

    @JavascriptInterface
    public String info() throws JSONException {
        AppWidgetManager m = AppWidgetManager.getInstance(a);
        return new JSONObject()
                .put("lang", Locale.getDefault().getLanguage())
                .put("notif", Build.VERSION.SDK_INT < 33 || a.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)
                .put("battery", a.getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(a.getPackageName()))
                .put("loc", Locator.allowed(a))
                .put("bg", Locator.backgroundAllowed(a))
                .put("widget", m.isRequestPinAppWidgetSupported())
                .put("xiaomi", "xiaomi".equalsIgnoreCase(Build.MANUFACTURER))
                .put("version", BuildVersion.name(a)).toString();
    }

    @JavascriptInterface
    public void locate() {
        locate(false);
    }

    /** Somebody pressed the button: a position from a few minutes ago is not good enough on a bus. */
    @JavascriptInterface
    public void locateNow() {
        locate(true);
    }

    private void locate(boolean now) {
        a.runOnUiThread(() -> a.withPermission(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION}, ok -> {
            if (!ok && !Locator.allowed(a)) {
                a.js("onNative('location',{error:'denied'})");
                return;
            }
            new Thread(() -> {
                // Somebody is waiting: the last known position shows at once, a fresh one follows as soon as the phone has it.
                Location old = Locator.last(a);
                long age = old == null ? Long.MAX_VALUE : System.currentTimeMillis() - old.getTime();
                boolean good = age < (now ? 45_000L : 5 * 60_000L);
                if (!good && now && age < 2 * 3600_000L) tell(old, null, true);
                Location l = good ? old : Locator.fresh(a, 25_000);
                if (l == null) l = old;
                if (l == null) { // say so when the phone's position is switched off altogether
                    a.js("onNative('location',{error:'" + (Locator.on(a) ? "fail" : "off") + "'})");
                    return;
                }
                name(l);
            }).start();
        }));
    }

    /** The name of the place comes from the net and can take long. The forecast does not wait for it. */
    private void name(Location l) {
        Address[] ad = new Address[1];
        CountDownLatch named = new CountDownLatch(1);
        new Thread(() -> {
            Words w = new Prefs(a).words();
            ad[0] = Locator.name(a, l.getLatitude(), l.getLongitude(), w);
            if (ad[0] == null) {
                SystemClock.sleep(1200);
                ad[0] = Locator.name(a, l.getLatitude(), l.getLongitude(), w);
            }
            named.countDown();
        }).start();
        try {
            boolean quick = named.await(2500, TimeUnit.MILLISECONDS);
            tell(l, quick ? ad[0] : null, false);
            if (!quick && named.await(2, TimeUnit.MINUTES) && ad[0] != null) tell(l, ad[0], false);
        } catch (InterruptedException e) {
            tell(l, null, false);
        }
    }

    /** @param more a better position is on its way */
    private void tell(Location l, Address ad, boolean more) {
        String town = Locator.town(ad);
        try {
            a.js("onNative('location'," + new JSONObject().put("lat", l.getLatitude()).put("lon", l.getLongitude()).put("at", more ? l.getTime() : System.currentTimeMillis())
                    .put("name", town == null ? new Prefs(a).words().t("Here", "Hier", "Tady") : town).put("more", more)
                    .put("cc", ad == null || ad.getCountryCode() == null ? "" : ad.getCountryCode())
                    .put("sub", ad == null || ad.getSubLocality() == null ? "" : ad.getSubLocality()) + ")");
        } catch (JSONException e) {
            a.js("onNative('location',{error:'fail'})");
        }
    }

    @JavascriptInterface
    public void askNotifications() {
        a.runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT < 33) {
                a.js("onNative('info')");
                return;
            }
            a.withPermission(new String[]{Manifest.permission.POST_NOTIFICATIONS}, ok -> {
                if (!ok && !a.shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS))
                    a.open(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, a.getPackageName()));
                a.js("onNative('info')");
            });
        });
    }

    @JavascriptInterface
    public void askBackground() {
        a.runOnUiThread(() -> a.withPermission(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION}, ok ->
                a.withPermission(new String[]{Manifest.permission.ACCESS_BACKGROUND_LOCATION}, ok2 -> a.js("onNative('info')"))));
    }

    @JavascriptInterface
    public void askBattery() {
        a.runOnUiThread(() -> a.open(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + a.getPackageName()))));
    }

    @JavascriptInterface
    public void openAutostart() {
        a.runOnUiThread(() -> {
            Intent i = new Intent().setComponent(new ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"));
            if (!a.open(i)) a.open(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + a.getPackageName())));
        });
    }

    @JavascriptInterface
    public void pinWidget() {
        AppWidgetManager m = AppWidgetManager.getInstance(a);
        if (m.isRequestPinAppWidgetSupported()) m.requestPinAppWidget(new ComponentName(a, WeatherWidget.class), null, null);
    }

    @JavascriptInterface
    public boolean testAlert() {
        return Alerts.test(a);
    }

    /** Tour: a route from a Mapy.cz link. The map site opens in view and its own export hands over the GPX. */
    @JavascriptInterface
    public void mapy(String url, String hint, String close) {
        String h = url == null || !url.startsWith("https://") ? "" : String.valueOf(Uri.parse(url).getHost());
        if (h.equals("mapy.com") || h.equals("mapy.cz") || h.endsWith(".mapy.com") || h.endsWith(".mapy.cz")) a.runOnUiThread(() -> new MapySheet(a, url, hint, close).show());
    }

    /** Text from the clipboard, only read when somebody presses "Paste link". */
    @JavascriptInterface
    public void paste() {
        a.runOnUiThread(() -> {
            String t = "";
            android.content.ClipboardManager m = a.getSystemService(android.content.ClipboardManager.class);
            android.content.ClipData d = m == null ? null : m.getPrimaryClip();
            if (d != null && d.getItemCount() > 0) t = String.valueOf(d.getItemAt(0).coerceToText(a));
            a.push("text", t.length() > 200000 ? "" : t);
        });
    }

    /** The page is up and takes shared routes. */
    @JavascriptInterface
    public void ready() {
        a.pageReady();
    }

    static byte[] all(java.io.InputStream in, int max) throws java.io.IOException {
        java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
        byte[] b = new byte[16384];
        for (int n; (n = in.read(b)) > 0; ) {
            o.write(b, 0, n);
            if (o.size() > max) throw new java.io.IOException("too big");
        }
        return o.toByteArray();
    }

    @JavascriptInterface
    public void openUrl(String u) {
        if (u != null && u.startsWith("https://")) a.runOnUiThread(() -> a.open(new Intent(Intent.ACTION_VIEW, Uri.parse(u))));
    }

    /** Dark icons in the status bar on bright skies. */
    @JavascriptInterface
    public void bars(boolean dark) {
        a.runOnUiThread(() -> a.bars(dark));
    }
}
