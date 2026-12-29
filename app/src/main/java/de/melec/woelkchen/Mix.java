package de.melec.woelkchen;

import org.json.JSONArray;
import org.json.JSONObject;

/** Uses what the app's page has learned about each weather model at a place. Same rules as assets/app/js/mix.js. */
final class Mix {
    static final int[] LEADS = {0, 1, 2, 3, 5, 7}; // 0: the newest run
    static final String[] POOL = {"aifs", "ifs", "icon", "ukmo", "gfs", "mf", "gem"};
    static final int SIMPLE = 5; // the plain mean uses the first five

    private final double[][][] t = new double[LEADS.length][POOL.length][];
    final double part;

    private Mix(JSONObject j) {
        part = j.optDouble("part", 1);
        JSONObject ls = j.optJSONObject("leads");
        for (int l = 0; l < LEADS.length; l++) {
            JSONObject o = ls == null ? null : ls.optJSONObject(String.valueOf(LEADS[l]));
            for (int m = 0; o != null && m < POOL.length; m++) {
                JSONArray a = o.optJSONArray(POOL[m]);
                if (a == null || a.length() != 5) continue;
                t[l][m] = new double[5];
                for (int i = 0; i < 5; i++) t[l][m][i] = a.optDouble(i, 0);
            }
        }
    }

    /** null when nothing was learned in the last ten days. */
    static Mix read(String s, long now) {
        if (s == null) return null;
        try {
            JSONObject j = new JSONObject(s);
            return now - j.optLong("at", 0) > 10 * 86_400_000L ? null : new Mix(j);
        } catch (Exception e) {
            return null;
        }
    }

    /** Weight and offsets for a forecast this many days ahead, in between the leads that were checked. */
    double[] about(int m, double days) {
        int first = -1, last = -1, a = -1, b = -1;
        for (int l = 0; l < LEADS.length; l++) {
            if (t[l][m] == null) continue;
            if (first < 0) first = l;
            last = l;
            if (LEADS[l] <= days) a = l;
            if (b < 0 && LEADS[l] >= days) b = l;
        }
        if (first < 0) return null;
        if (days <= LEADS[first]) a = b = first;
        if (days >= LEADS[last]) a = b = last;
        double k = b > a ? (days - LEADS[a]) / (LEADS[b] - LEADS[a]) : 0;
        double[] o = new double[5];
        for (int i = 0; i < 5; i++) o[i] = t[a][m][i] + (t[b][m][i] - t[a][m][i]) * k;
        return o;
    }

    /** @param v temperature of each model (NaN: none), @param h hour of the day in UTC */
    double temp(double[] v, int h, double days) {
        double s = 0, w = 0;
        int n = 0;
        for (int m = 0; m < POOL.length; m++) {
            if (Double.isNaN(v[m])) continue;
            double[] r = about(m, days);
            if (r == null) continue;
            s += r[0] * (v[m] - part * r[1 + h / 6]);
            w += r[0];
            n++;
        }
        return n < 2 ? Double.NaN : s / w;
    }

    /** Where the default forecast for today already comes from a fine local model (ICON-D2, 2 km). */
    static boolean local(double lat, double lon) {
        return lat > 43.2 && lat < 58 && lon > -3.9 && lon < 20.3;
    }

    static double median(double[] a) {
        double[] s = known(a);
        int k = s.length / 2;
        return s.length == 0 ? Double.NaN : s.length % 2 == 1 ? s[k] : (s[k - 1] + s[k]) / 2;
    }

    private static double[] known(double[] a) {
        double[] s = java.util.Arrays.stream(a).filter(x -> !Double.isNaN(x)).toArray();
        java.util.Arrays.sort(s);
        return s;
    }

    private static double mean(double[] a, double cap) {
        double s = 0;
        int n = 0;
        for (double x : a) {
            if (Double.isNaN(x)) continue;
            s += Math.min(cap, x);
            n++;
        }
        return n == 0 ? 0 : s / n;
    }

    private static int wet(double[] a) {
        int n = 0;
        for (double x : a) if (x >= 0.1) n++;
        return n;
    }

    /** Rain and sky hour by hour for one day, from the middle of all models. p, c: amounts and codes as [model][hour], NaN: unknown.
     *  Returns {amounts, codes}. */
    static double[][] rain(double[][] p, double[][] c, double sum, boolean wetDay) {
        int n = p[0].length;
        double[] mm = new double[n], code = new double[n];
        double[][] col = new double[n][p.length];
        double q = 0;
        for (int i = 0; i < n; i++) {
            for (int m = 0; m < p.length; m++) col[i][m] = p[m][i];
            double x = median(col[i]);
            mm[i] = Double.isNaN(x) ? 0 : x;
            q += mm[i];
        }
        double f = q > 0 ? Math.min(4, sum / q) : 0;
        for (int i = 0; i < n; i++) mm[i] *= f;
        if (wetDay && sum >= 0.1 && wet(mm) == 0) { // a wet day without a wet hour: the rain goes where most models have it
            double[] hours = new double[p.length];
            for (int m = 0; m < p.length; m++) hours[m] = wet(p[m]);
            int k = Math.min(n, Math.max(1, (int) Math.floor(median(hours) + 0.5)));
            double[] votes = new double[n];
            Integer[] o = new Integer[n];
            for (int i = 0; i < n; i++) {
                votes[i] = wet(col[i]) + mean(col[i], 3) / 4;
                o[i] = i;
            }
            java.util.Arrays.sort(o, (a, b) -> votes[a] == votes[b] ? a - b : Double.compare(votes[b], votes[a]));
            double s = 0;
            for (int i = 0; i < k; i++) s += mean(col[o[i]], 8);
            java.util.Arrays.fill(mm, 0);
            for (int i = 0; i < k; i++) mm[o[i]] = Math.max(0.1, s > 0 ? mean(col[o[i]], 8) * sum / s : 0);
        }
        for (int i = 0; i < n; i++) {
            double[] a = new double[c.length];
            for (int m = 0; m < c.length; m++) a[m] = c[m][i];
            a = known(a);
            boolean w = mm[i] >= 0.1;
            double[] u = java.util.Arrays.stream(a).filter(x -> (x >= 51) == w).toArray();
            if (u.length == 0) u = a;
            code[i] = u.length == 0 ? Double.NaN : u[(u.length - 1) / 2];
        }
        return new double[][]{mm, code};
    }
}
