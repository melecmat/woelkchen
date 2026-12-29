package de.melec.woelkchen;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** Radar outside Germany: small RainViewer pictures around the place (or, if they fail, the radar of Europe), and our own forecast from them
 *  (Flow). Same as assets/app/js/rain.js. */
final class WorldRadar {
    private static final int S = 256, Z = 5;
    private static final long LATE = 5 * 60_000L; // RainViewer's pictures are a little older than their time says
    // colours of the scheme "Universal Blue" for 15, 16, 17 ... dBZ
    private static final String HEX = "88ddee6cd1eb51c5e836bae51baee200a3e0009ad50091ca0088bf007fb40077aa0070a300699c006295005b8e005588005180004e78004a70004768ffee00ffe000ffd200ffc500ffb700ffaa00ff9f00ff9500ff8b00ff8100ff4400f23600e62800d91b00cd0d00c10000a800008f00007600005d0000ffaaffff9fffff95ffff8bffff81ffff77ffff6cffff62ffff58ffff4effffffff";
    private static Map<Integer, Float> lut;
    private static final float[] ALPHA = new float[256];

    private static float root(int dbz) {
        return (float) Math.sqrt(Math.pow(Math.pow(10, dbz / 10.0) / 200, 1 / 1.6));
    }

    private static synchronized void colours() {
        if (lut != null) return;
        Map<Integer, Float> m = new HashMap<>();
        for (int i = 0; i * 6 < HEX.length(); i++) m.putIfAbsent(Integer.parseInt(HEX.substring(i * 6, i * 6 + 6), 16), root(15 + i));
        for (int k = 0; k < 7; k++) ALPHA[130 + 10 * k] = root(8 + k);
        float last = 0;
        for (int a = 1; a < 255; a++) {
            if (ALPHA[a] > 0) last = ALPHA[a];
            else ALPHA[a] = last;
        }
        lut = m;
    }

    /** Argb pixels to sqrt(mm per hour). */
    static float[] decode(int[] px) {
        colours();
        float[] o = new float[px.length];
        for (int i = 0; i < px.length; i++) {
            int a = px[i] >>> 24;
            if (a == 0) continue;
            if (a < 250) o[i] = ALPHA[a];
            else {
                Float v = lut.get(px[i] & 0xFFFFFF);
                if (v != null) o[i] = v;
            }
        }
        return o;
    }

    private static byte[] bytes(String url) throws IOException {
        return bytes(url, -1, -1);
    }

    static byte[] bytes(String url, long from, long to) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        try {
            c.setConnectTimeout(8000);
            c.setReadTimeout(12000);
            c.setRequestProperty("User-Agent", "Woelkchen/1.2 (private weather app)");
            if (from >= 0) c.setRequestProperty("Range", "bytes=" + from + "-" + to);
            if (c.getResponseCode() != (from >= 0 ? 206 : 200)) throw new IOException("HTTP " + c.getResponseCode());
            InputStream in = c.getInputStream();
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[16384];
            for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
            return o.toByteArray();
        } finally {
            c.disconnect();
        }
    }

    /** Each picture is loaded once and kept for as long as it is needed, so a look every ten minutes costs about 15 KB. */
    private static int[] picture(File f, String url) throws IOException {
        byte[] b;
        if (f.exists()) b = Files.readAllBytes(f.toPath());
        else {
            b = bytes(url);
            Files.write(f.toPath(), b);
        }
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inScaled = false;
        o.inPremultiplied = false;
        Bitmap m = BitmapFactory.decodeByteArray(b, 0, b.length, o);
        if (m == null || m.getWidth() != S || m.getHeight() != S) {
            f.delete();
            throw new IOException("picture");
        }
        int[] px = new int[S * S];
        m.getPixels(px, 0, S, 0, 0, S, S);
        m.recycle();
        return px;
    }

    static final class Line {
        final List<long[]> t = new ArrayList<>();
        final List<Double> mm = new ArrayList<>();
    }

    /** Rain at the place every 5 minutes from now on, or null where no radar looks or nothing fresh is there. */
    static Line at(Context c, double lat, double lon, long now) throws Exception {
        File dir = new File(c.getCacheDir(), "radar");
        dir.mkdirs();
        String key = String.format(Locale.ROOT, "%.3f_%.3f", lat, lon);
        Set<String> keep = new HashSet<>();
        Exception oops = null;
        Line l = null;
        try {
            l = tiles(dir, key, keep, lat, lon, now);
        } catch (Exception e) {
            oops = e;
        }
        if (l == null) l = Opera.at(dir, key, keep, lat, lon, now);
        if (l == null && oops != null) throw oops;
        File[] old = dir.listFiles();
        if (old != null) for (File o : old) if (!keep.contains(o.getName()) && now - o.lastModified() > 60 * 60_000L) o.delete();
        return l;
    }

    private static Line tiles(File dir, String key, Set<String> keep, double lat, double lon, long now) throws Exception {
        JSONObject j = new JSONObject(Weather.get("https://api.rainviewer.com/public/weather-maps.json"));
        JSONArray past = j.getJSONObject("radar").getJSONArray("past");
        String host = j.getString("host"), at = String.format(Locale.ROOT, "%.4f/%.4f", lat, lon);
        int n = past.length(), from = Math.max(0, n - 4);
        if (n - from < 3 || now - past.getJSONObject(n - 1).getLong("time") * 1000 > 25 * 60_000L) return null;
        File cov = new File(dir, "cov_" + key);
        keep.add(cov.getName());
        if (cov.exists() && now - cov.lastModified() > 14 * 86_400_000L) cov.delete();
        if (picture(cov, host + "/v2/coverage/0/256/6/" + at + "/0/0_0.png")[S / 2 * S + S / 2] >>> 24 > 127) return null;
        List<float[]> f = new ArrayList<>();
        List<Long> t = new ArrayList<>();
        for (int i = from; i < n; i++) {
            JSONObject o = past.getJSONObject(i);
            File p = new File(dir, "p_" + key + "_" + o.getLong("time"));
            keep.add(p.getName());
            try {
                f.add(decode(picture(p, host + o.getString("path") + "/256/" + Z + "/" + at + "/2/0_0.png")));
                t.add(o.getLong("time") * 1000 - LATE);
            } catch (IOException e) { // one older picture may be missing, the newest may not
                if (i == n - 1) throw e;
            }
        }
        if (f.size() < 3) return null;
        long[] ts = new long[t.size()];
        for (int i = 0; i < ts.length; i++) ts[i] = t.get(i);
        return line(f.toArray(new float[0][]), ts, lat, now);
    }

    static Line line(float[][] f, long[] t, double lat, long now) {
        double km = 40075 * Math.cos(Math.toRadians(lat)) / (S << Z);
        return line(f, t, S, km, S / 2 * km, S / 2 * km, now);
    }

    /** @param n size of the pictures, @param x where the place is in them, in km */
    static Line line(float[][] f, long[] t, int n, double km, double x0, double y0, long now) {
        long t0 = t[t.length - 1];
        double[] v = new Flow(f, t, n, n, km).point(x0, y0, (int) Math.ceil((now - t0) / 300_000.0) * 5 + 125, 5);
        Line o = new Line();
        for (int i = 0; i < v.length; i++) {
            long x = t0 + i * 300_000L;
            if (x <= now - 300_000L || o.t.size() >= 25) continue;
            o.t.add(new long[]{x});
            o.mm.add(v[i]);
        }
        return o;
    }
}
