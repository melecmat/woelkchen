package de.melec.woelkchen;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Locale;

/** Settings written by the app's page, read by the widget and the rain alerts. */
final class Prefs {
    static final class Place {
        String name = "";
        double lat, lon;
        boolean gps;
    }

    private final SharedPreferences sp;
    private final JSONObject j;

    Prefs(Context c) {
        sp = c.getSharedPreferences("p", Context.MODE_PRIVATE);
        JSONObject o;
        try {
            o = new JSONObject(sp.getString("prefs", "{}"));
        } catch (Exception e) {
            o = new JSONObject();
        }
        j = o;
    }

    SharedPreferences raw() {
        return sp;
    }

    Words words() {
        String l = j.optString("lang", "auto");
        return new Words("auto".equals(l) ? Locale.getDefault().getLanguage() : l);
    }

    /** Rounded exactly like toFixed(2) in the page, because both sides use it as a key. */
    private static String two(double x) {
        return new java.math.BigDecimal(x).setScale(2, java.math.RoundingMode.HALF_UP).toPlainString();
    }

    /** What the page has learned about the models at this place (Mix), or null. */
    static String learned(Context c, Place p) {
        return c.getSharedPreferences("mix", Context.MODE_PRIVATE).getString(two(p.lat) + "," + two(p.lon), null);
    }

    String model() {
        return j.optString("model", "mix");
    }

    JSONObject alerts() {
        JSONObject a = j.optJSONObject("alerts");
        return a == null ? new JSONObject() : a;
    }

    /** "gps", "sel" or the id of a saved place. null while no place was chosen. */
    Place place(String id) {
        if ("sel".equals(id)) id = j.optString("sel", "");
        if ("gps".equals(id)) {
            Place p = fromJson(j.optJSONObject("gps"));
            if (p != null) {
                p.gps = true;
                // A newer position picked up in the background wins.
                if (sp.getLong("bgAt", 0) > j.optJSONObject("gps").optLong("at", 0)) {
                    p.lat = Double.longBitsToDouble(sp.getLong("bgLat", 0));
                    p.lon = Double.longBitsToDouble(sp.getLong("bgLon", 0));
                    p.name = sp.getString("bgName", p.name);
                }
                return p;
            }
            id = j.optString("sel", "");
        }
        JSONArray a = j.optJSONArray("places");
        Place first = null;
        for (int i = 0; a != null && i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            Place p = fromJson(o);
            if (p == null) continue;
            if (first == null) first = p;
            if (id.equals(o.optString("id"))) return p;
        }
        return first == null && !"gps".equals(id) && j.optJSONObject("gps") != null ? place("gps") : first;
    }

    String widgetPlace() {
        return j.optString("widgetPlace", "sel");
    }

    private static Place fromJson(JSONObject o) {
        if (o == null || !o.has("lat")) return null;
        Place p = new Place();
        p.name = o.optString("name", "");
        p.lat = o.optDouble("lat");
        p.lon = o.optDouble("lon");
        return p;
    }
}
