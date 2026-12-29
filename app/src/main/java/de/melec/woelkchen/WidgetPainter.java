package de.melec.woelkchen;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;

/** Draws the words, numbers and icons of the widget on a transparent picture that lies over the landscape. */
final class WidgetPainter {
    /** Where words and panels ended up. The test looks here for overlaps. */
    static final class Spot {
        final String what;
        final RectF r;
        final boolean panel;

        Spot(String what, RectF r, boolean panel) {
            this.what = what;
            this.r = r;
            this.panel = panel;
        }
    }

    final List<Spot> spots = new ArrayList<>();
    private final Context c;
    private final Typeface round, text;
    private Canvas g;
    private float w, h;
    private boolean light; // bright sky: dark ink instead of white

    WidgetPainter(Context c) {
        this.c = c;
        round = Typeface.createFromAsset(c.getAssets(), "fonts/fredoka.ttf");
        text = Typeface.createFromAsset(c.getAssets(), "fonts/nunito.ttf");
    }

    private Paint paint(boolean display, float size, int weight, int color) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
        p.setTypeface(display ? round : text);
        if (!display) p.setFontVariationSettings("'wght' " + weight);
        p.setTextSize(size);
        p.setColor(color);
        return p;
    }

    private Paint onSky(boolean display, float size, int weight) {
        Paint p = paint(display, size, weight, light ? 0xFF20304F : 0xFFFFFFFF);
        if (!light) p.setShadowLayer(size * 0.14f, 0, size * 0.03f, 0x59101C3C);
        return p;
    }

    /** Smaller letters first, dots only when even those do not fit. */
    private static String fit(String s, Paint p, float max, float smallest) {
        while (p.measureText(s) > max && p.getTextSize() > smallest) p.setTextSize(p.getTextSize() - 0.5f);
        if (p.measureText(s) <= max) return s;
        while (s.length() > 1 && p.measureText(s + "…") > max) s = s.substring(0, s.length() - 1);
        return s.trim() + "…";
    }

    /** Width of the big number, made smaller until the line beside it fits. */
    private static float room(String number, Paint big, String line, Paint small, float smallest, float max) {
        float need = small.measureText(line) * smallest / small.getTextSize(), least = big.getTextSize() * 0.66f;
        while (big.measureText(number) + need > max && big.getTextSize() > least) big.setTextSize(big.getTextSize() - 2);
        return big.measureText(number);
    }

    /** Writes and remembers where. x is the left edge, the middle or the right edge, depending on the paint's alignment. */
    private void put(String s, float x, float y, Paint p) {
        g.drawText(s, x, y, p);
        float t = p.measureText(s), l = p.getTextAlign() == Paint.Align.CENTER ? x - t / 2 : p.getTextAlign() == Paint.Align.RIGHT ? x - t : x, z = p.getTextSize();
        boolean deep = false; // letters that reach below the line
        for (int i = 0; i < s.length(); i++) deep |= "gjpqyQý,".indexOf(s.charAt(i)) >= 0;
        spots.add(new Spot(s, new RectF(l, y - z * 0.74f, l + t, y + z * (deep ? 0.2f : 0.03f)), false));
    }

    static String deg(double t) {
        return Double.isNaN(t) ? "–" : String.valueOf(Math.round(t)).replace('-', '−') + "°";
    }

    private void icon(String kind, boolean night, float x, float y, float s) {
        String n = "clear".equals(kind) || "partly".equals(kind) ? kind + (night ? "_night" : "_day") : kind;
        int id = c.getResources().getIdentifier("ic_w_" + n, "drawable", c.getPackageName());
        if (id == 0) return;
        Bitmap b = BitmapFactory.decodeResource(c.getResources(), id);
        g.drawBitmap(b, null, new RectF(x, y, x + s, y + s), new Paint(Paint.FILTER_BITMAP_FLAG | Paint.ANTI_ALIAS_FLAG));
        b.recycle();
    }

    /** @param wd width in dp, @param hd height in dp */
    Bitmap draw(Weather x, Words words, float wd, float hd, float density) {
        // sharp on the phone's screen, but never more than about 1.2 million pixels: the home screen refuses bigger pictures
        float scale = (float) Math.min(Math.min(density, 2.75f), Math.sqrt(1_200_000.0 / Math.max(1, wd * hd)));
        Bitmap out = Bitmap.createBitmap(Math.max(1, Math.round(wd * scale)), Math.max(1, Math.round(hd * scale)), Bitmap.Config.ARGB_8888);
        g = new Canvas(out);
        g.scale(scale, scale);
        w = wd;
        h = hd;
        spots.clear();
        light = !x.night && !x.golden && ("snow".equals(x.kind) || "fog".equals(x.kind) || "cloudy".equals(x.kind));

        if (!light) { // quiet shade on the left so that white text reads on every sky
            Paint p = new Paint();
            p.setShader(new LinearGradient(0, 0, w * 0.75f, 0, 0x3D0F1E46, 0x000F1E46, Shader.TileMode.CLAMP));
            g.drawRect(0, 0, w, h, p);
        }

        if (w < 210) small(x, words);
        else if (h < 106) strip(x, words);
        else card(x, words);
        return out;
    }

    /** One row high: temperature left, the next hours right. */
    private void strip(Weather x, Words l) {
        String s = deg(x.temp);
        Paint t = onSky(true, Math.min(h * 0.52f, 42), 500), q = onSky(false, 11.5f, 800);
        float panelX = Math.max(14 + t.measureText(s) + 14, w * 0.42f);
        float base = h - 12; // the rain line at the bottom, the number in what is left above it
        put(s, 14, (base - 12) / 2 + t.getTextSize() * 0.36f, t);
        plate(fit(x.rainLine(l), q, panelX - 14 - 13, 9.5f), 14, base, q);
        panel(panelX, 8, w - 8, h - 8, x.night);
        hours(x, panelX + 4, 8, w - 12, h - 8, Math.max(2, Math.min(6, (int) ((w - panelX - 16) / 38))));
    }

    /** Small text over the landscape gets a soft plate, so trees and roofs do not run through the letters. */
    private void plate(String s, float x, float y, Paint t) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(light ? 0xB8FFFFFF : 0x80142148);
        g.drawRoundRect(new RectF(x - 7, y - 13, x + t.measureText(s) + 7, y + 5), 9, 9, p);
        put(s, x, y, t);
    }

    /** Up to two or three cells wide: place, temperature, rain line. The little cloud on the right does the rest. */
    private void small(Weather x, Words l) {
        float pad = w < 130 ? 11 : 15;
        String s = deg(x.temp);
        if (h < 92) {
            Paint r = onSky(false, 11.5f, 800), t = onSky(true, Math.min(h * 0.46f, 36), 500);
            put(s, pad, (h - 25) / 2 + t.getTextSize() * 0.36f + 1, t);
            plate(fit(x.rainLine(l), r, w - pad * 2, 9), pad, h - 12, r);
            return;
        }
        boolean both = h >= 122 && !x.days.isEmpty();
        float bh = both ? 46 : 28, top = h - bh - 8;
        Paint n = onSky(true, 14.5f, 500);
        put(fit(x.place, n, w - pad * 2, 12), pad, 25, n);
        Paint t = onSky(true, Math.min((top - 34) / 0.8f, 54), 500);
        fit(s, t, w - pad * 2, 12);
        put(s, pad - 1, 31 + (top - 31) / 2 + t.getTextSize() * 0.36f, t);
        Paint r = paint(true, 13.5f, 500, 0xFFFFFFFF), p = new Paint(Paint.ANTI_ALIAS_FLAG);
        RectF box = new RectF(8, top, w - 8, h - 8);
        p.setColor(0xA8142148);
        g.drawRoundRect(box, 15, 15, p);
        spots.add(new Spot("plate", box, true));
        put(fit(x.rainLine(l), r, w - 34, 10), 17, top + 18.5f, r);
        if (both) put("↑ " + deg(x.days.get(0).hi) + "   ↓ " + deg(x.days.get(0).lo), 17, top + 36.5f, paint(false, 12.5f, 800, 0xFFFFFFFF));
    }

    /** Wider and higher: a head with place, temperature and rain line, the next hours, and days when there is room. Everything is
     *  measured from the bottom up, so nothing can slide under the panel. */
    private void card(Weather x, Words l) {
        int n = Math.max(4, Math.min(8, (int) ((w - 28) / 44)));
        boolean rain = chance(x, n);
        float full = rain ? 80 : 68, least = rain ? 62 : 52, pad = 17;
        float panelH = Math.max(least, Math.min(full, h - 16 - 58)), days = 0;
        int rows = h >= 200 ? Math.min(6, (int) ((h - 10 - panelH - 7 - 84 - 12) / 27)) : 0;
        if (rows > 1) days = rows * 27 + 12;
        float bottom = h - 10;
        if (days > 0) {
            panel(10, bottom - days, w - 10, bottom, x.night);
            rows(x, l, 10, bottom - days + 6, w - 10, rows);
            bottom -= days + 7;
        }
        float head = bottom - panelH;
        panel(10, head, w - 10, bottom, x.night);
        hours(x, 14, head, w - 14, bottom, n);

        String s = deg(x.temp), kind = Weather.kindName(x.kind, x.night, l), hl = x.days.isEmpty() ? "" : "↑ " + deg(x.days.get(0).hi) + "  ↓ " + deg(x.days.get(0).lo), line = x.rainLine(l);
        if (head >= 80) { // place on top, below it the number with two lines beside it
            float big = Math.min((head - 37) / 0.82f, 62), right = w * 0.7f, mid = 31 + (head - 31 - 4) / 2;
            Paint p = onSky(true, 15.5f, 500), t = onSky(true, big, 500), a = onSky(true, 14, 500), b = onSky(false, 12.5f, 800);
            put(fit(x.place, p, right - pad, 12), pad, 25, p);
            float tx = pad + room(s, t, line, a, 11.5f, right - pad - 12) + 12;
            big = t.getTextSize();
            put(s, pad - 1, mid + big * 0.36f, t);
            put(fit(line, a, right - tx, 10.5f), tx, mid - 3, a);
            put(fit(b.measureText(kind + "   " + hl) * 0.84f > right - tx ? hl : kind + "   " + hl, b, right - tx, 10), tx, mid + 14.5f, b);
            return;
        }
        // little room: the number on the left, two or three short lines beside it
        boolean three = head >= 54;
        float big = Math.min(head * 0.74f, 48), right = w * (w < 260 ? 0.69f : 0.71f), step = three ? Math.min(17, (head - 6) / 3) : 16, y = (head + 4) / 2 - (three ? step : step / 2) + 4.5f;
        Paint t = onSky(true, big, 500), p = onSky(true, 14, 500), b = onSky(false, 12, 800), r = onSky(false, 12, 800);
        float tx = pad + room(s, t, line, r, 10, right - pad - 9) + 9;
        put(s, pad - 2, (head + 4) / 2 + t.getTextSize() * 0.36f, t);
        if (three) {
            put(fit(x.place, p, right - tx, 11), tx, y, p);
            String k = kind + "  " + hl;
            put(fit(b.measureText(k) * 0.84f > right - tx ? hl : k, b, right - tx, 10), tx, y + step, b);
            put(fit(line, r, right - tx, 9.5f), tx, y + 2 * step, r);
        } else {
            put(fit(p.measureText(x.place + "  " + hl) * 0.8f > right - tx ? x.place : x.place + "  " + hl, p, right - tx, 11), tx, y, p);
            put(fit(line, r, right - tx, 9.5f), tx, y + step, r);
        }
    }

    private void panel(float l, float t, float r, float b, boolean night) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(night ? 0xD9202A5C : 0xEBFFFFFF);
        RectF q = new RectF(l, t, r, b);
        g.drawRoundRect(q, 18, 18, p);
        spots.add(new Spot("panel", q, true));
    }

    private static int step(int n) {
        return n > 6 ? 2 : 1;
    }

    /** Will any of the next n columns show a chance of rain? */
    private static boolean chance(Weather x, int n) {
        for (int i = 0; i < n; i++) {
            int k = 1 + i * step(n);
            if (k < x.hours.size() && x.hours.get(k).prob >= 20) return true;
        }
        return false;
    }

    /** One column per hour: the hour on top (always), the picture, the chance of rain when there is one, the temperature. */
    private void hours(Weather x, float l, float t, float r, float b, int n) {
        boolean night = x.night;
        int ink = night ? 0xFFFFFFFF : 0xFF22325A, soft = night ? 0xFFB9C3F2 : 0xFF5B6B8C, blue = night ? 0xFF8FC6FF : 0xFF1F72C9;
        float step = (r - l) / n, hh = b - t;
        boolean low = hh < 62, rain = chance(x, n) && hh >= 56;
        float ls = low ? 10.5f : 11.5f, vs = low ? 13 : 14.5f, rs = low ? 10 : 11;
        float yl = t + 5 + ls * 0.78f, yv = b - 6, yr = yv - vs * 0.78f - 4.5f; // baselines
        float from = yl + 2, to = (rain ? yr - rs * 0.78f : yv - vs * 0.78f) - 1.5f, is = Math.min(to - from, 32);
        Paint lab = paint(false, ls, 800, soft), val = paint(true, vs, 500, ink), wet = paint(false, rs, 800, blue);
        lab.setTextAlign(Paint.Align.CENTER);
        val.setTextAlign(Paint.Align.CENTER);
        wet.setTextAlign(Paint.Align.CENTER);
        for (int i = 0; i < n; i++) {
            int k = 1 + i * step(n);
            if (k >= x.hours.size()) break;
            Weather.Hour q = x.hours.get(k);
            float cx = l + step * (i + 0.5f);
            put(Weather.hm(q.t, x.tz).substring(0, 2), cx, yl, lab);
            if (is >= 12) icon(q.kind, q.night, cx - is / 2, from + (to - from - is) / 2, is);
            if (rain && q.prob >= 20) put(q.prob + " %", cx, yr, wet);
            put(deg(q.temp), cx + 2, yv, val);
        }
    }

    private void rows(Weather x, Words w, float l, float t, float r, int n) {
        boolean night = x.night;
        int ink = night ? 0xFFFFFFFF : 0xFF22325A, soft = night ? 0xFFB9C3F2 : 0xFF5B6B8C, blue = night ? 0xFF8FC6FF : 0xFF1F72C9;
        Paint d = paint(true, 14, 500, ink), hi = paint(true, 14, 500, ink), lo = paint(true, 14, 500, soft), pr = paint(false, 11.5f, 800, blue);
        hi.setTextAlign(Paint.Align.RIGHT);
        lo.setTextAlign(Paint.Align.RIGHT);
        pr.setTextAlign(Paint.Align.RIGHT);
        double min = 99, max = -99;
        for (int i = 1; i <= n && i < x.days.size(); i++) {
            min = Math.min(min, x.days.get(i).lo);
            max = Math.max(max, x.days.get(i).hi);
        }
        SimpleDateFormat f = new SimpleDateFormat("EEE", w.locale());
        f.setTimeZone(x.tz);
        Paint bar = new Paint(Paint.ANTI_ALIAS_FLAG);
        for (int i = 1; i <= n && i < x.days.size(); i++) {
            Weather.Day q = x.days.get(i);
            float y = t + (i - 1) * 27 + 18;
            put(f.format(new Date(q.t)).replace(".", ""), l + 14, y, d);
            icon(q.kind, false, l + 48, y - 18, 25);
            if (q.prob >= 20) put(q.prob + " %", l + 110, y - 0.5f, pr);
            float bl = l + 154, br = r - 46, span = (float) Math.max(1, max - min);
            put(deg(q.lo), bl - 8, y, lo);
            put(deg(q.hi), r - 12, y, hi);
            bar.setColor(night ? 0x33FFFFFF : 0x1F22325A);
            g.drawRoundRect(new RectF(bl, y - 8, br, y - 2), 3, 3, bar);
            float a = bl + (br - bl) * (float) ((q.lo - min) / span), b = bl + (br - bl) * (float) ((q.hi - min) / span);
            bar.setColor(night ? 0xFFFFC65C : 0xFFF6A12B);
            g.drawRoundRect(new RectF(a, y - 8, Math.max(b, a + 6), y - 2), 3, 3, bar);
        }
    }

    /** Words over words, words cut by a panel's edge or by the widget's edge. Empty when all is well. Used by the tests. */
    String clashes() {
        StringBuilder o = new StringBuilder();
        for (int i = 0; i < spots.size(); i++) {
            Spot a = spots.get(i);
            if (a.r.left < 0 || a.r.top < 0 || a.r.right > w || a.r.bottom > h) o.append(" [outside: ").append(a.what).append(']');
            if (a.panel) continue;
            for (int j = 0; j < spots.size(); j++) {
                Spot b = spots.get(j);
                if (i == j || !b.panel && j < i || a.r.right <= b.r.left || b.r.right <= a.r.left || a.r.bottom <= b.r.top || b.r.bottom <= a.r.top) continue;
                if (b.panel && a.r.left >= b.r.left && a.r.right <= b.r.right && a.r.top >= b.r.top && a.r.bottom <= b.r.bottom) continue;
                o.append(" [").append(a.what).append(" x ").append(b.what).append(']');
            }
        }
        return o.toString();
    }
}
