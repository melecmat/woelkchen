package de.melec.woelkchen;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;
import java.util.zip.GZIPInputStream;

/** The small forecast that the widget and the rain alerts need. Same sources and rules as the app's page. */
final class Weather {
    static final class Hour {
        long t;
        String kind;
        boolean night;
        double temp, mm;
        int prob;
    }

    static final class Day {
        long t;
        String kind;
        double hi, lo;
        int prob;
    }

    /** What happens with rain in the next two hours. */
    static final class Rain {
        String state = "none"; // dry, soon, wet, stops, none
        long at, until;        // start of the rain (soon) or its end (stops); 0 when unknown
        double peak;
    }

    String place, kind;
    TimeZone tz;
    double temp, feels, wind, snowDepth;
    boolean night, golden;
    long at;
    final List<Hour> hours = new ArrayList<>();
    final List<Day> days = new ArrayList<>();
    Rain rain = new Rain();

    private static final String HOURLY = "temperature_2m,precipitation_probability,precipitation,weather_code,cloud_cover,is_day,snow_depth";
    private static final String DAILY = "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max";
    static String apiModel(String id) {
        switch (id) {
            case "aifs": return "ecmwf_aifs025_single";
            case "ifs": return "ecmwf_ifs";
            case "icon": return "icon_seamless";
            case "ch": return "meteoswiss_icon_seamless";
            case "gfs": return "gfs_seamless";
            case "ukmo": return "ukmo_seamless";
            case "mf": return "meteofrance_seamless";
            case "cz": return "chmi_aladin_central_europe_2km";
            case "gem": return "gem_seamless";
            default: return null;
        }
    }

    /* ---------- loading ---------- */

    static String get(String url) throws IOException {
        try {
            return once(url);
        } catch (IOException e) { // one lost connection is no reason to give up
            if (e.getMessage() != null && e.getMessage().startsWith("HTTP 4")) throw e;
            return once(url);
        }
    }

    private static String once(String url) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        try {
            c.setConnectTimeout(6000);
            c.setReadTimeout(url.contains("previous-runs") ? 40_000 : 10_000);
            c.setRequestProperty("Accept-Encoding", "gzip");
            c.setRequestProperty("User-Agent", "Woelkchen/2.2 (Android; github.com/melecmat/woelkchen)");
            int code = c.getResponseCode();
            if (code != 200) throw new IOException("HTTP " + code);
            InputStream in = c.getInputStream();
            if ("gzip".equalsIgnoreCase(c.getContentEncoding())) in = new GZIPInputStream(in);
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[16384];
            for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
            return o.toString("UTF-8");
        } finally {
            c.disconnect();
        }
    }

    private static String ll(Prefs.Place p) {
        return String.format(Locale.ROOT, "latitude=%.4f&longitude=%.4f&timezone=auto", p.lat, p.lon);
    }

    /** Loads the forecast; with {@code maxAge} > 0 a younger stored answer is used. Never throws: null when nothing is known. */
    static Weather load(Context c, Prefs.Place p, String model, long maxAge) {
        File f = new File(c.getCacheDir(), String.format(Locale.ROOT, "v3_%.2f_%.2f_%s.json", p.lat, p.lon, model));
        String s = null;
        long at = f.lastModified();
        if (f.exists() && System.currentTimeMillis() - at < maxAge) s = read(f);
        if (s == null) {
            String m = apiModel(model);
            String url = "https://api.open-meteo.com/v1/forecast?" + ll(p)
                    + "&current=temperature_2m,apparent_temperature,is_day,weather_code,cloud_cover,wind_speed_10m,precipitation"
                    + "&hourly=" + HOURLY + "&daily=" + DAILY + "&minutely_15=precipitation&forecast_minutely_15=16&forecast_days=7";
            try {
                JSONObject main = new JSONObject(get(url));
                if ("mix".equals(model) || m != null) {
                    try { // the chosen model only replaces what it knows; everything else stays "best match"
                        StringBuilder all = new StringBuilder();
                        for (String id : Mix.POOL) all.append(all.length() > 0 ? "," : "").append(apiModel(id));
                        String ms = m != null ? m : all.toString();
                        main.put("alt", new JSONObject(get("https://api.open-meteo.com/v1/forecast?" + ll(p)
                                + "&hourly=temperature_2m,precipitation,weather_code,cloud_cover&daily=weather_code,precipitation_sum,temperature_2m_max,temperature_2m_min&forecast_days=7&models=" + ms)));
                        main.put("altModels", ms);
                    } catch (Exception e) {
                        // best match alone is fine
                    }
                }
                s = main.toString();
                Files.write(f.toPath(), s.getBytes(StandardCharsets.UTF_8));
                at = System.currentTimeMillis();
            } catch (Exception e) {
                if (f.exists()) s = read(f);
            }
        }
        if (s == null) return null;
        try {
            Weather w = parse(new JSONObject(s), System.currentTimeMillis(), Mix.read(Prefs.learned(c, p), System.currentTimeMillis()), p.lat, p.lon);
            w.place = p.name;
            w.at = at;
            return w;
        } catch (Exception e) {
            f.delete();
            return null;
        }
    }

    private static String read(File f) {
        try {
            return new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8);
        } catch (IOException e) {
            return null;
        }
    }

    /* ---------- reading the answer ---------- */

    private static long ms(String iso, int off) throws Exception {
        SimpleDateFormat f = new SimpleDateFormat(iso.length() == 10 ? "yyyy-MM-dd" : "yyyy-MM-dd'T'HH:mm", Locale.ROOT);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.parse(iso).getTime() - off * 1000L;
    }

    private static double d(JSONArray a, int i) {
        return a == null || i >= a.length() || a.isNull(i) ? Double.NaN : a.optDouble(i);
    }

    static Weather parse(JSONObject j, long now, Mix learned, double lat, double lon) throws Exception {
        Weather w = new Weather();
        int off = j.getInt("utc_offset_seconds");
        w.tz = TimeZone.getTimeZone(j.optString("timezone", "UTC"));
        JSONObject h = j.getJSONObject("hourly"), dy = j.getJSONObject("daily"), cur = j.getJSONObject("current");
        JSONObject alt = j.optJSONObject("alt");
        boolean mix = j.optString("altModels", "").contains(",");

        JSONArray ht = h.getJSONArray("time"), dt = dy.getJSONArray("time");
        int nh = ht.length(), nd = dt.length(), start = 0;
        long[] t = new long[nh];
        double[] temp = new double[nh], mm = new double[nh], code = new double[nh], shift = new double[nh], cloud = new double[nh], prob = new double[nh], most = new double[nd], hi = new double[nd], lo = new double[nd], dcode = new double[nd];
        for (int i = 0; i < nh; i++) {
            t[i] = ms(ht.getString(i), off);
            if (t[i] <= now) start = i;
            temp[i] = d(h.getJSONArray("temperature_2m"), i);
            mm[i] = d(h.getJSONArray("precipitation"), i);
            code[i] = d(h.getJSONArray("weather_code"), i);
            cloud[i] = d(h.optJSONArray("cloud_cover"), i);
            prob[i] = d(h.optJSONArray("precipitation_probability"), i);
        }
        for (int i = 0; i < nd; i++) {
            most[i] = d(dy.optJSONArray("precipitation_probability_max"), i);
            hi[i] = d(dy.getJSONArray("temperature_2m_max"), i);
            lo[i] = d(dy.getJSONArray("temperature_2m_min"), i);
            dcode[i] = d(dy.getJSONArray("weather_code"), i);
        }
        if (alt != null && !mix) { // one model chosen in the app: it replaces what it knows
            JSONObject ah = alt.getJSONObject("hourly"), ad = alt.getJSONObject("daily");
            for (int i = 0; i < nh; i++) {
                temp[i] = or(d(ah.optJSONArray("temperature_2m"), i), temp[i]);
                code[i] = or(d(ah.optJSONArray("weather_code"), i), code[i]);
                mm[i] = or(d(ah.optJSONArray("precipitation"), i), mm[i]);
                cloud[i] = or(d(ah.optJSONArray("cloud_cover"), i), cloud[i]);
            }
            for (int i = 0; i < nd; i++) {
                double a = d(ad.optJSONArray("temperature_2m_max"), i), b = d(ad.optJSONArray("temperature_2m_min"), i);
                if (!Double.isNaN(a) && !Double.isNaN(b)) {
                    hi[i] = a;
                    lo[i] = b;
                }
                dcode[i] = or(d(ad.optJSONArray("weather_code"), i), dcode[i]);
            }
        } else if (alt != null) {
            for (int i = 0; i < nd; i++) blend(alt, i, dt.getString(i), ht, t, now, learned, Mix.local(lat, lon), temp, mm, code, hi, lo, dcode, shift);
            sky(alt, dt, ht, cloud, prob, most);
        }

        for (int i = start; i < nh && w.hours.size() < 25; i++) {
            Hour x = new Hour();
            x.t = t[i];
            x.temp = temp[i];
            x.mm = mm[i];
            x.kind = kind(code[i], mm[i], cloud[i]);
            if (wet(x.kind) && !Double.isNaN(cloud[i])) {
                String date = ht.getString(i).substring(0, 10);
                int day = -1;
                for (int q = 0; q < nd; q++) if (dt.getString(q).equals(date)) day = q;
                double top = 0;
                for (int q = 0; q < nh; q++) if (ht.getString(q).startsWith(date)) top = Math.max(top, nz(prob[q]));
                if (!Mix.drops(prob[i], top, day >= 0 && wet(kind(dcode[day])))) x.kind = Mix.sky(cloud[i]);
            }
            x.night = d(h.getJSONArray("is_day"), i) < 0.5;
            x.prob = (int) Math.round(nz(prob[i]));
            w.hours.add(x);
        }
        if (w.hours.isEmpty()) throw new JSONException("no hours");
        w.snowDepth = nz(d(h.optJSONArray("snow_depth"), start));

        long today = startOfDay(now, w.tz);
        long rise = 0, set = 0;
        for (int i = 0; i < nd; i++) {
            long m = ms(dt.getString(i), off);
            if (m < today - 3600_000L * 3) continue;
            Day x = new Day();
            x.t = m + 12 * 3600_000L;
            x.hi = hi[i];
            x.lo = lo[i];
            List<double[]> hs = new ArrayList<>();
            List<String> ks = new ArrayList<>();
            for (int q = 0; q < nh; q++) {
                String s = ht.getString(q);
                if (!s.startsWith(dt.getString(i))) continue;
                hs.add(new double[]{Integer.parseInt(s.substring(11, 13)), mm[q], cloud[q], d(h.getJSONArray("is_day"), q) < 0.5 ? 1 : 0});
                ks.add(kind(code[q], mm[q], cloud[q]));
            }
            x.kind = Mix.day(hs.toArray(new double[0][]), ks.toArray(new String[0]), kind(dcode[i]), i);
            x.prob = (int) Math.round(nz(most[i]));
            if (w.days.isEmpty() && !dy.getJSONArray("sunrise").isNull(i)) {
                rise = ms(dy.getJSONArray("sunrise").getString(i), off);
                set = ms(dy.getJSONArray("sunset").getString(i), off);
            }
            w.days.add(x);
        }

        // "current" is at most a few hours old in the store; after that the hourly values take over.
        boolean fresh = now - ms(cur.getString("time"), off) < 50 * 60_000L;
        Hour first = w.hours.get(0);
        double k = Math.min(1, Math.max(0, (now - t[start]) / 3_600_000.0)), sh = shift[start] + (shift[Math.min(nh - 1, start + 1)] - shift[start]) * k; // what the mix knows better
        w.temp = fresh && (alt == null || mix) ? cur.getDouble("temperature_2m") + sh : first.temp;
        w.feels = fresh ? cur.optDouble("apparent_temperature", w.temp - sh) + sh : w.temp;
        double over = cloud[start] + (cloud[Math.min(nh - 1, start + 1)] - cloud[start]) * k;
        w.kind = fresh ? kind(cur.optDouble("weather_code", 3), 0.3, over) : first.kind;
        w.wind = cur.optDouble("wind_speed_10m", 0);
        w.night = rise > 0 ? now < rise - 25 * 60_000L || now > set + 25 * 60_000L : first.night;
        w.golden = rise > 0 && !w.night && (now < rise + 45 * 60_000L || now > set - 45 * 60_000L);
        return w;
    }

    /** One day of the Wölkchen mix. Same rules as blend() in assets/app/js/ui.js: temperature as learned (or the plain mean),
     *  rain from the middle of all models. Where the default has a fine local model, it keeps the temperature until tomorrow when
     *  nothing was learned. */
    private static void blend(JSONObject alt, int day, String date, JSONArray ht, long[] t, long now, Mix learned, boolean fine,
                              double[] temp, double[] mm, double[] code, double[] hi, double[] lo, double[] dcode, double[] shift) throws Exception {
        JSONObject ah = alt.getJSONObject("hourly"), ad = alt.getJSONObject("daily");
        int n = Mix.POOL.length;
        List<Integer> at = new ArrayList<>();
        for (int i = 0; i < ht.length(); i++) if (ht.getString(i).startsWith(date)) at.add(i);
        List<double[]> ps = new ArrayList<>(); // amount, code, model
        for (int m = 0; m < n; m++) {
            String api = apiModel(Mix.POOL[m]);
            double p = d(ad.optJSONArray("precipitation_sum_" + api), day), c = d(ad.optJSONArray("weather_code_" + api), day);
            if (!Double.isNaN(p) && !Double.isNaN(c)) ps.add(new double[]{p, c, m});
        }
        if (ps.size() > 2 && !at.isEmpty()) {
            double[] a = new double[ps.size()], c = new double[ps.size()];
            double[][] hp = new double[a.length][at.size()], hc = new double[a.length][at.size()];
            for (int i = 0; i < a.length; i++) {
                a[i] = ps.get(i)[0];
                c[i] = ps.get(i)[1];
                String api = apiModel(Mix.POOL[(int) ps.get(i)[2]]);
                for (int k = 0; k < at.size(); k++) {
                    hp[i][k] = d(ah.optJSONArray("precipitation_" + api), at.get(k));
                    hc[i][k] = d(ah.optJSONArray("weather_code_" + api), at.get(k));
                }
            }
            java.util.Arrays.sort(c);
            dcode[day] = c[(c.length - 1) / 2];
            double[][] r = Mix.rain(hp, hc, Mix.median(a), wet(kind(dcode[day])));
            for (int k = 0; k < at.size(); k++) {
                if (Double.isNaN(r[1][k])) continue;
                mm[at.get(k)] = r[0][k];
                code[at.get(k)] = r[1][k];
            }
        }
        double[] out = new double[at.size()];
        boolean all = out.length > 20;
        double max = -999, min = 999;
        for (int k = 0; k < out.length; k++) {
            int i = at.get(k);
            double[] v = new double[n];
            double s = 0;
            int c = 0;
            for (int m = 0; m < n; m++) {
                v[m] = d(ah.optJSONArray("temperature_2m_" + apiModel(Mix.POOL[m])), i);
                if (m < Mix.SIMPLE && !Double.isNaN(v[m])) {
                    s += v[m];
                    c++;
                }
            }
            if (learned != null) out[k] = learned.temp(v, (int) (Math.floorMod(t[i], 86_400_000L) / 3_600_000L), (t[i] - now) / 86_400_000.0);
            else out[k] = (day > 1 || !fine) && c > 1 ? s / c : Double.NaN;
            if (Double.isNaN(out[k])) all = false;
            max = Math.max(max, out[k]);
            min = Math.min(min, out[k]);
        }
        if (!all) return;
        for (int k = 0; k < out.length; k++) {
            shift[at.get(k)] = out[k] - temp[at.get(k)];
            temp[at.get(k)] = out[k];
        }
        hi[day] = max;
        lo[day] = min;
    }

    /** Clouds and the chance of rain in the mix: the mean of all models, and how many of them see rain. */
    private static void sky(JSONObject alt, JSONArray dt, JSONArray ht, double[] cloud, double[] prob, double[] most) throws Exception {
        JSONObject ah = alt.getJSONObject("hourly"), ad = alt.getJSONObject("daily");
        int n = Mix.POOL.length, nh = cloud.length;
        double[][] p = new double[n][nh];
        double[] s = new double[nh];
        int[] c = new int[nh];
        for (int m = 0; m < n; m++) {
            JSONArray cc = ah.optJSONArray("cloud_cover_" + apiModel(Mix.POOL[m])), r = ah.optJSONArray("precipitation_" + apiModel(Mix.POOL[m]));
            for (int i = 0; i < nh; i++) {
                double x = d(cc, i);
                p[m][i] = d(r, i);
                if (Double.isNaN(x)) continue;
                s[i] += x;
                c[i]++;
            }
        }
        for (int i = 0; i < nh; i++) if (c[i] > 1) cloud[i] = s[i] / c[i];
        System.arraycopy(Mix.chance(p, prob), 0, prob, 0, nh);
        for (int i = 0; i < most.length; i++) {
            double top = Double.NaN;
            for (int q = 0; q < nh; q++) if (ht.getString(q).startsWith(dt.getString(i)) && !Double.isNaN(prob[q])) top = Double.isNaN(top) ? prob[q] : Math.max(top, prob[q]);
            double[] sums = new double[n];
            for (int m = 0; m < n; m++) sums[m] = d(ad.optJSONArray("precipitation_sum_" + apiModel(Mix.POOL[m])), i);
            most[i] = Mix.dayChance(sums, or(top, most[i]), i);
        }
    }

    private static double or(double a, double b) {
        return Double.isNaN(a) ? b : a;
    }

    private static double nz(double x) {
        return Double.isNaN(x) ? 0 : x;
    }

    static long startOfDay(long t, TimeZone tz) {
        Calendar c = Calendar.getInstance(tz);
        c.setTimeInMillis(t);
        c.set(Calendar.HOUR_OF_DAY, 0);
        c.set(Calendar.MINUTE, 0);
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        return c.getTimeInMillis();
    }

    /** The symbol of an hour: rain only with an amount, fog only with clouds, and without rain the cloud cover decides (Mix.sky). */
    static String kind(double code, double mm, double cloud) {
        String k = kind(code);
        if (!Double.isNaN(cloud) && (Double.isNaN(code) || code <= 3 || (code == 45 || code == 48) && cloud < 50
                || code >= 51 && code < 95 && !(mm >= 0.05))) return Mix.sky(cloud);
        return "drizzle".equals(k) && mm >= 0.6 ? "rain" : k;
    }

    static String kind(double code) {
        if (Double.isNaN(code)) return "partly";
        int c = (int) code;
        if (c <= 1) return "clear";
        if (c == 2) return "partly";
        if (c == 3) return "cloudy";
        if (c == 45 || c == 48) return "fog";
        if (c <= 55) return "drizzle";
        if (c == 56 || c == 57 || c == 66 || c == 67) return "sleet";
        if (c == 65 || c == 82) return "heavy";
        if (c <= 63 || c == 80 || c == 81) return "rain";
        if (c <= 77 || c == 85 || c == 86) return "snow";
        return "thunder";
    }

    static boolean wet(String k) {
        return "drizzle".equals(k) || "rain".equals(k) || "heavy".equals(k) || "thunder".equals(k) || "snow".equals(k) || "sleet".equals(k);
    }

    /* ---------- the next two hours ---------- */

    private static final double[][] SITES = {{54.004, 10.047}, {51.125, 13.769}, {49.541, 12.403}, {53.564, 6.748}, {51.406, 6.967}, {47.874, 8.004},
            {51.311, 8.802}, {52.46, 9.695}, {50.5, 11.135}, {50.11, 6.548}, {49.985, 8.713}, {52.649, 13.858}, {48.042, 10.219}, {54.176, 12.058},
            {48.175, 12.102}, {48.585, 9.783}, {52.16, 11.176}};

    static boolean inRadar(double lat, double lon) {
        for (double[] s : SITES) {
            double x = Math.toRadians(lon - s[1]) * Math.cos(Math.toRadians((lat + s[0]) / 2)), y = Math.toRadians(lat - s[0]);
            if (Math.sqrt(x * x + y * y) * 6371 < 172) return true;
        }
        return false;
    }

    /** Radar forecast (5-minute steps) where the German network sees the place, otherwise the 15-minute model forecast. */
    static Rain nowcast(Context c, Prefs.Place p, String model) {
        long now = System.currentTimeMillis();
        if (inRadar(p.lat, p.lon)) {
            try {
                SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm'Z'", Locale.ROOT);
                f.setTimeZone(TimeZone.getTimeZone("UTC"));
                long t0 = now / 300_000L * 300_000L - 600_000L;
                String url = String.format(Locale.ROOT, "https://api.brightsky.dev/radar?lat=%.4f&lon=%.4f&distance=1500&format=plain&date=%s&last_date=%s",
                        p.lat, p.lon, f.format(new Date(t0)), f.format(new Date(t0 + 135 * 60_000L)));
                Rain r = radar(new JSONObject(get(url)), now);
                if (r != null) return r;
            } catch (Exception e) {
                // fall through to the model
            }
        } else {
            try { // everywhere else our own forecast from the last radar pictures
                WorldRadar.Line l = WorldRadar.at(c, p.lat, p.lon, now);
                if (l != null && l.t.size() >= 12) return judge(l.t, l.mm, 2);
            } catch (Exception e) {
                // fall through to the model
            }
        }
        File f = new File(c.getCacheDir(), String.format(Locale.ROOT, "v3_%.2f_%.2f_%s.json", p.lat, p.lon, model));
        load(c, p, model, 14 * 60_000L);
        try {
            JSONObject j = new JSONObject(read(f));
            JSONObject m = j.getJSONObject("minutely_15");
            JSONArray t = m.getJSONArray("time"), v = m.getJSONArray("precipitation");
            List<long[]> ts = new ArrayList<>();
            List<Double> mm = new ArrayList<>();
            for (int i = 0; i < t.length(); i++) {
                long x = ms(t.getString(i), j.getInt("utc_offset_seconds"));
                if (x >= now - 15 * 60_000L && ts.size() < 9) {
                    ts.add(new long[]{x});
                    mm.add(nz(d(v, i)) * 4);
                }
            }
            return judge(ts, mm, 1);
        } catch (Exception e) {
            return new Rain();
        }
    }

    static Rain radar(JSONObject j, long now) throws Exception {
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.ROOT);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        JSONArray a = j.getJSONArray("radar");
        List<long[]> ts = new ArrayList<>();
        List<Double> mm = new ArrayList<>();
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.getJSONObject(i);
            long t = f.parse(o.getString("timestamp").substring(0, 19)).getTime();
            if (t < now - 5 * 60_000L || ts.size() >= 25) continue;
            JSONArray g = o.getJSONArray("precipitation_5");
            double s = 0;
            int n = 0;
            for (int y = 0; y < g.length(); y++)
                for (int x = 0; x < g.getJSONArray(y).length(); x++) {
                    s += g.getJSONArray(y).optDouble(x, 0);
                    n++;
                }
            double mid = g.getJSONArray(g.length() / 2).optDouble(g.getJSONArray(0).length() / 2, 0);
            ts.add(new long[]{t});
            mm.add(n == 0 ? 0 : (s / n * 0.5 + mid * 0.5) * 0.12);
        }
        return ts.size() < 12 ? null : judge(ts, mm, 2);
    }

    private static final double WET = 0.18; // mm per hour

    static Rain judge(List<long[]> t, List<Double> mm, int hold) {
        Rain r = new Rain();
        int n = t.size();
        if (n == 0) return r;
        for (double v : mm) r.peak = Math.max(r.peak, v);
        boolean nowWet = mm.get(0) >= WET;
        int first = -1;
        for (int i = 0; i < n && first < 0; i++)
            if (mm.get(i) >= WET && (hold == 1 || i + 1 >= n || mm.get(i + 1) >= WET)) first = i;
        if (first < 0 && !nowWet) {
            r.state = "dry";
            return r;
        }
        int from = nowWet ? 1 : first + 1, end = -1;
        for (int i = from; i < n; i++)
            if (mm.get(i) < WET && mm.get(Math.min(i + 1, n - 1)) < WET) {
                end = i;
                break;
            }
        long e = end < 0 ? 0 : t.get(end)[0];
        if (nowWet) {
            r.state = end < 0 ? "wet" : "stops";
            r.at = e;
        } else {
            r.state = "soon";
            r.at = t.get(first)[0];
            r.until = e;
        }
        return r;
    }

    /* ---------- wording, shared by widget and alerts ---------- */

    static String wetName(boolean snow, double peak, Words l) {
        if (snow) return l.t("Snow", "Schnee", "Sníh");
        if (peak >= 10) return l.t("Heavy rain", "Starker Regen", "Silný déšť");
        return l.t("Rain", "Regen", "Déšť");
    }

    static String kindName(String k, boolean night, Words l) {
        switch (k) {
            case "clear": return night ? l.t("Clear", "Klar", "Jasno") : l.t("Sunny", "Sonnig", "Slunečno");
            case "partly": return l.t("Partly cloudy", "Teils bewölkt", "Polojasno");
            case "fog": return l.t("Fog", "Nebel", "Mlha");
            case "drizzle": return l.t("Drizzle", "Nieselregen", "Mrholení");
            case "rain": return l.t("Rain", "Regen", "Déšť");
            case "heavy": return l.t("Heavy rain", "Starker Regen", "Silný déšť");
            case "thunder": return l.t("Thunderstorm", "Gewitter", "Bouřka");
            case "snow": return l.t("Snow", "Schnee", "Sníh");
            case "sleet": return l.t("Sleet", "Schneeregen", "Déšť se sněhem");
            default: return l.t("Cloudy", "Bewölkt", "Zataženo");
        }
    }

    static String hm(long t, TimeZone tz) {
        SimpleDateFormat f = new SimpleDateFormat("HH:mm", Locale.ROOT);
        f.setTimeZone(tz);
        return f.format(new Date(t));
    }

    /** One short line such as "Rain at 14:20" or "Dry until 18:00". Clock times, because a widget may be half an hour old. */
    String rainLine(Words l) {
        boolean snow = temp <= 1;
        String what = wetName(snow, rain.peak, l);
        switch (rain.state) {
            case "soon": return what + l.t(" from ", " ab ", " od ") + hm(rain.at, tz);
            case "stops": return what + l.t(" until ", " bis ", " do ") + hm(rain.at, tz);
            case "wet": return what + l.t(", goes on", ", hält an", ", vytrvá");
            default:
        }
        for (Hour h : hours)
            if (h.t > System.currentTimeMillis() && wet(h.kind) && h.mm >= 0.1 && h.prob >= 30)
                return wetName("snow".equals(h.kind), 0, l) + l.t(" from about ", " ab ca. ", " asi od ") + hm(h.t, tz);
        return l.t("No rain for 24 h", "24 h kein Regen", "24 h bez deště");
    }

    /** The radar knows better than any model whether it rains right now. */
    void setRain(Rain r) {
        rain = r;
        boolean falling = "wet".equals(r.state) || "stops".equals(r.state);
        if (falling && !wet(kind)) kind = temp <= 1 ? "snow" : "rain";
        else if (("dry".equals(r.state) || "soon".equals(r.state)) && wet(kind) && !"thunder".equals(kind)) kind = "cloudy";
    }

    /** Which landscape the widget shows. */
    String scene(double lat) {
        String k = "drizzle".equals(kind) || "sleet".equals(kind) ? "rain" : kind;
        String phase = night ? "night" : golden && ("clear".equals(k) || "partly".equals(k)) ? "golden" : "day";
        Calendar c = Calendar.getInstance(tz);
        int m = c.get(Calendar.MONTH);
        if (lat < 0) m = (m + 6) % 12;
        String season = snowDepth >= 0.01 ? "snowy" : m < 2 || m == 11 ? "winter" : m < 5 ? "spring" : m < 8 ? "summer" : "autumn";
        return k + "_" + phase + "_" + season;
    }
}
