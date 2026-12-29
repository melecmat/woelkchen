package de.melec.woelkchen;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TreeMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.InflaterInputStream;

/** The official radar picture of Europe (EUMETNET OPERA, CC BY 4.0), for widget and alerts when RainViewer does not answer. The files hold
 *  the whole continent, so only the squares around the place are read. Same as assets/app/js/opera.js. */
final class Opera {
    private static final String BASE = "https://s3.r1.cloud.eumetsat.int/openradar-24h/";
    private static final int S = 512, PAGE = 2, KM = 4; // squares of 512 pixels, third size: 4 km
    static final int N = 200;

    /* ---------- Lambert azimuthal equal-area around 55 N, 10 E, in km from the top left corner ---------- */
    private static final double E2 = 0.00669437999014, E = Math.sqrt(E2), A = 6378.137;
    private static final double QP = q(Math.PI / 2), RQ = A * Math.sqrt(QP / 2), P0 = Math.toRadians(55), B1 = Math.asin(q(P0) / QP);
    private static final double DD = A * Math.cos(P0) / Math.sqrt(1 - E2 * Math.sin(P0) * Math.sin(P0)) / (RQ * Math.cos(B1));

    private static double q(double p) {
        double s = Math.sin(p);
        return (1 - E2) * (s / (1 - E2 * s * s) - Math.log((1 - E * s) / (1 + E * s)) / (2 * E));
    }

    static double[] xy(double lat, double lon) {
        double b = Math.asin(Math.min(1, q(Math.toRadians(lat)) / QP)), l = Math.toRadians(lon - 10), s = Math.sin(b), c = Math.cos(b);
        double k = RQ * Math.sqrt(2 / (1 + Math.sin(B1) * s + Math.cos(B1) * c * Math.cos(l)));
        return new double[]{1950 + k * DD * c * Math.sin(l), 2100 - k / DD * (Math.cos(B1) * s - Math.sin(B1) * c * Math.cos(l))};
    }

    static boolean inside(double lat, double lon) {
        if (!(lat > 30 && lat < 74 && lon > -40 && lon < 60)) return false;
        double[] p = xy(lat, lon);
        return p[0] > 0 && p[1] > 0 && p[0] < 3800 && p[1] < 4400;
    }

    /* ---------- reading ---------- */

    private static final Pattern KEY = Pattern.compile("<Key>([^<]*OPERA@(\\d{8}T\\d{4})@0@DBZH\\.tiff)</Key>");

    private static String utc(String pattern, long t) {
        java.text.SimpleDateFormat f = new java.text.SimpleDateFormat(pattern, Locale.ROOT);
        f.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
        return f.format(new java.util.Date(t));
    }

    /** The pictures of the last 80 minutes: time and address. */
    static TreeMap<Long, String> list(long now) throws Exception {
        TreeMap<Long, String> o = new TreeMap<>();
        java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("yyyyMMdd'T'HHmm", Locale.ROOT);
        f.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
        long from = now - 80 * 60_000L;
        String a = utc("yyyy/MM/dd", from), b = utc("yyyy/MM/dd", now);
        for (String d : a.equals(b) ? new String[]{a} : new String[]{a, b}) {
            Matcher m = KEY.matcher(Weather.get(BASE + "?list-type=2&prefix=" + d + "/OPERA/COMP/&start-after=" + a + "/OPERA/COMP/OPERA@" + utc("yyyyMMdd'T'HHmm", from)));
            while (m.find()) o.put(f.parse(m.group(2)).getTime(), BASE + m.group(1));
        }
        return o;
    }

    private static final class Page {
        int w, h, n = 1;
        long[] off, len;
    }

    /** The head of a file says where each square lies. */
    private static Page page(byte[] b) throws IOException {
        ByteBuffer v = ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN);
        if (v.getShort(0) != 0x4949 || v.getShort(2) != 42) throw new IOException("not a picture");
        int o = v.getInt(4);
        for (int k = 0; ; k++) {
            int n = v.getShort(o) & 0xFFFF;
            if (k == PAGE) {
                Page p = new Page();
                for (int i = 0; i < n; i++) {
                    int e = o + 2 + i * 12, tag = v.getShort(e) & 0xFFFF, c = v.getInt(e + 4), z = v.getShort(e + 2) == 3 ? 2 : 4;
                    if (tag != 256 && tag != 257 && tag != 259 && tag != 277 && tag != 322 && tag != 324 && tag != 325) continue;
                    int at = c * z > 4 ? v.getInt(e + 8) : e + 8;
                    long[] x = new long[c];
                    for (int j = 0; j < c; j++) x[j] = z == 2 ? v.getShort(at + j * 2) & 0xFFFF : v.getInt(at + j * 4) & 0xFFFFFFFFL;
                    if (tag == 256) p.w = (int) x[0];
                    else if (tag == 257) p.h = (int) x[0];
                    else if (tag == 277) p.n = (int) x[0];
                    else if (tag == 324) p.off = x;
                    else if (tag == 325) p.len = x;
                    else if (tag == 322 ? x[0] != S : x[0] != 8 && x[0] != 32946) throw new IOException("new format");
                }
                return p;
            }
            o = v.getInt(o + 2 + n * 12);
            if (o == 0) throw new IOException("too few sizes");
        }
    }

    /** N x N pixels from (x, y): sqrt(mm per hour) * 23, 255 = no radar here. */
    static byte[] window(String url, int x, int y) throws IOException {
        Page p = page(WorldRadar.bytes(url, 0, 16383));
        byte[] out = new byte[N * N];
        Arrays.fill(out, (byte) 255);
        int nx = (p.w + S - 1) / S;
        for (int j = Math.max(0, Math.floorDiv(y, S)); j * S < Math.min(p.h, y + N); j++)
            for (int i = Math.max(0, Math.floorDiv(x, S)); i * S < Math.min(p.w, x + N); i++) {
                int k = j * nx + i;
                if (p.len[k] == 0) continue;
                byte[] raw = new byte[S * S * p.n * 4];
                try (InputStream in = new InflaterInputStream(new ByteArrayInputStream(WorldRadar.bytes(url, p.off[k], p.off[k] + p.len[k] - 1)))) {
                    for (int at = 0, n; at < raw.length; at += n) if ((n = in.read(raw, at, raw.length - at)) < 0) throw new IOException("short");
                }
                ByteBuffer v = ByteBuffer.wrap(raw).order(ByteOrder.LITTLE_ENDIAN);
                for (int b = Math.max(j * S, y); b < Math.min(Math.min((j + 1) * S, y + N), p.h); b++)
                    for (int a = Math.max(i * S, x); a < Math.min(Math.min((i + 1) * S, x + N), p.w); a++) {
                        float z = v.getFloat(((b - j * S) * S + a - i * S) * p.n * 4);
                        out[(b - y) * N + a - x] = z >= 8 ? (byte) Math.min(254, Math.sqrt(Math.pow(Math.pow(10, z / 10) / 200, 1 / 1.6)) * 23 + 0.5) : z < -1e5 ? (byte) 255 : 0;
                    }
            }
        return out;
    }

    /** Rain at the place every 5 minutes, or null. Pictures are kept in dir, so each is loaded once. */
    static WorldRadar.Line at(File dir, String key, Set<String> keep, double lat, double lon, long now) throws Exception {
        File none = new File(dir, "enone_" + key); // no radar looks here: ask again in two weeks
        keep.add(none.getName());
        if (none.exists() && now - none.lastModified() > 14 * 86_400_000L) none.delete();
        if (!inside(lat, lon) || none.exists()) return null;
        TreeMap<Long, String> l = list(now);
        if (l.isEmpty() || now - l.lastKey() > 30 * 60_000L) return null;
        double[] c = xy(lat, lon);
        int x = (int) Math.floor(c[0] / KM + 0.5) - N / 2, y = (int) Math.floor(c[1] / KM + 0.5) - N / 2;
        long end = l.lastKey();
        List<float[]> f = new ArrayList<>();
        List<Long> t = new ArrayList<>();
        for (int i = 0; i < 4; i++) { // the newest first
            long q = end - i * 600_000L;
            for (long d : new long[]{0, -300_000L, 300_000L}) if (l.containsKey(q + d)) {
                q += d;
                break;
            }
            if (!l.containsKey(q) || t.contains(q)) continue;
            File p = new File(dir, "e_" + key + "_" + q / 1000);
            keep.add(p.getName());
            byte[] b;
            try {
                if (p.exists()) b = Files.readAllBytes(p.toPath());
                else Files.write(p.toPath(), b = window(l.get(q), x, y));
            } catch (IOException e) { // one older picture may be missing, the newest may not
                if (i == 0) throw e;
                continue;
            }
            float[] o = new float[N * N];
            for (int k = 0; k < o.length; k++) o[k] = b[k] == (byte) 255 ? 0 : (b[k] & 0xFF) / 23f;
            if (i == 0 && b[(int) Math.floor(c[1] / KM - y) * N + (int) Math.floor(c[0] / KM - x)] == (byte) 255) {
                Files.write(none.toPath(), new byte[0]);
                return null;
            }
            f.add(0, o);
            t.add(0, q);
        }
        if (f.size() < 3) return null;
        long[] ts = new long[t.size()];
        for (int i = 0; i < ts.length; i++) ts[i] = t.get(i);
        return WorldRadar.line(f.toArray(new float[0][]), ts, N, KM, c[0] - 0.5 * KM - x * KM, c[1] - 0.5 * KM - y * KM, now);
    }
}
