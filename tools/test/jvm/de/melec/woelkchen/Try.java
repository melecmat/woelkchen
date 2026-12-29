package de.melec.woelkchen;

import org.json.JSONObject;

import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.nio.file.*;
import java.util.*;

/** Draws the widget at many sizes and looks for words on top of each other; compares mix and radar with the page. usage: Try OUTDIR [mix.json] */
public class Try {
    static Weather sample(String kind, boolean night, String rain, double temp, int prob, String place) {
        Weather w = new Weather();
        w.tz = TimeZone.getTimeZone("Europe/Berlin"); w.place = place; w.temp = temp; w.feels = temp - 2; w.kind = kind; w.night = night;
        long h0 = System.currentTimeMillis() / 3_600_000L * 3_600_000L;
        String[] ks = {"cloudy", "rain", "cloudy", "partly", "rain", "heavy", "snow", "clear"};
        for (int i = 0; i < 25; i++) { Weather.Hour h = new Weather.Hour(); h.t = h0 + i * 3_600_000L; h.kind = ks[i % 8]; h.temp = temp + Math.sin(i / 3.0) * 4; h.mm = Weather.wet(h.kind) ? 0.6 : 0; h.prob = prob < 0 ? 0 : (i * 37 + prob) % 101; h.night = i > 8; w.hours.add(h); }
        for (int i = 0; i < 7; i++) { Weather.Day d = new Weather.Day(); d.t = h0 + i * 86_400_000L; d.kind = ks[(i + 1) % 8]; d.hi = temp + 3 + i % 3; d.lo = temp - 4 - i % 4; d.prob = prob < 0 ? 0 : i * 15; w.days.add(d); }
        w.rain.state = rain; w.rain.at = System.currentTimeMillis() + 25 * 60_000L; w.rain.peak = rain.equals("wet") ? 12 : 1; return w;
    }

    public static void main(String[] a) throws Exception {
        android.content.Context c = new android.content.Context(); int bad = 0, n = 0;
        Object[][] ws = {{"cloudy", false, "dry", 6.0, 60, "Znojmo"}, {"rain", false, "soon", -12.0, 90, "Santa Cruz de Tenerife"}, {"clear", true, "dry", 24.0, -1, "München"}, {"snow", false, "wet", -3.0, 100, "Garmisch-Partenkirchen"}, {"sleet", true, "stops", 1.0, 30, "Žďár nad Sázavou"}};
        for (String l : new String[]{"de", "en", "cs"}) for (Object[] q : ws) { Weather w = sample((String) q[0], (Boolean) q[1], (String) q[2], (Double) q[3], (Integer) q[4], (String) q[5]);
            for (int wd = 108; wd <= 420; wd += 8) for (int hd = 48; hd <= 420; hd += 6) { WidgetPainter p = new WidgetPainter(c); p.draw(w, new Words(l), wd, hd, 0.2f); String s = p.clashes(); n++; if (!s.isEmpty() && bad++ < 25) System.out.println(l + " " + q[0] + " " + wd + "x" + hd + s); } }
        System.out.println(n + " sizes and languages, " + bad + " with words on top of each other");
        float[][] zs = {{280, 139}, {360, 160}, {170, 170}, {360, 76}, {340, 205}, {360, 350}, {270, 110}, {170, 76}, {130, 110}, {280, 190}, {220, 125}};
        int k = 0; for (Object[] q : ws) { Weather w = sample((String) q[0], (Boolean) q[1], (String) q[2], (Double) q[3], (Integer) q[4], (String) q[5]); Words l = new Words(new String[]{"de", "en", "de", "cs", "cs"}[k]);
            BufferedImage o = new BufferedImage(1500, 1400, BufferedImage.TYPE_INT_RGB); Graphics2D g = o.createGraphics(); int x = 10, y = 10, rowH = 0; g.setColor(new java.awt.Color(0x6B7F99)); g.fillRect(0, 0, 1500, 1400);
            for (float[] z : zs) { int W = (int) (z[0] * 1.6f), H = (int) (z[1] * 1.6f); if (x + W > 1490) { x = 10; y += rowH + 12; rowH = 0; } String nm = "w_" + w.scene(49) + (z[0] / z[1] > 1.85f ? "_wide" : z[0] / z[1] > 1.25f ? "_mid" : "_tall") + ".png"; Path p = Paths.get("/tmp/jt/scenes/" + nm); java.awt.Shape old = g.getClip(); g.setClip(new java.awt.geom.RoundRectangle2D.Float(x, y, W, H, 50, 50));
                if (Files.exists(p)) { BufferedImage b = javax.imageio.ImageIO.read(p.toFile()); double s = Math.max(W / (double) b.getWidth(), H / (double) b.getHeight()); int bw = (int) (b.getWidth() * s), bh = (int) (b.getHeight() * s); g.drawImage(b, x + (W - bw) / 2, y + (H - bh) / 2, bw, bh, null); } else System.out.println("no picture " + nm);
                g.drawImage(new WidgetPainter(c).draw(w, l, z[0], z[1], 1.6f).i, x, y, W, H, null); g.setClip(old); x += W + 12; rowH = Math.max(rowH, H); }
            javax.imageio.ImageIO.write(o, "png", new java.io.File(a[0] + "/widget" + k++ + ".png")); }
        if (a.length > 1) {
            JSONObject j = new JSONObject(new String(Files.readAllBytes(Paths.get(a[1])), "UTF-8")); long now = j.getLong("now"); Weather w = Weather.parse(j.getJSONObject("main"), now, Mix.read(j.getJSONObject("learned").toString(), now), j.getDouble("plat"), j.getDouble("plon")); StringBuilder b = new StringBuilder();
            for (Weather.Day d : w.days) b.append(String.format(Locale.ROOT, "%.2f %.2f %s | ", d.hi, d.lo, d.kind)); System.out.println("phone days  " + b); b.setLength(0); for (Weather.Hour h : w.hours) b.append(String.format(Locale.ROOT, "%.2f %.2f %s | ", h.temp, h.mm, h.kind)); System.out.println("phone hours " + b); System.out.println(String.format(Locale.ROOT, "phone now   %.2f %.2f", w.temp, w.feels));
            w = Weather.parse(j.getJSONObject("main"), now, null, j.getDouble("plat"), j.getDouble("plon")); b.setLength(0); for (Weather.Day d : w.days) b.append(String.format(Locale.ROOT, "%.2f %.2f %s | ", d.hi, d.lo, d.kind)); System.out.println("not learned " + b);
            org.json.JSONArray r = j.getJSONArray("radar"); float[][] f = new float[r.length()][]; long[] t = new long[f.length]; for (int i = 0; i < f.length; i++) { BufferedImage m = javax.imageio.ImageIO.read(new java.io.File(r.getJSONObject(i).getString("file"))); int[] px = new int[65536]; m.getRGB(0, 0, 256, 256, px, 0, 256); f[i] = WorldRadar.decode(px); t[i] = r.getJSONObject(i).getLong("t"); }
            long ms = System.nanoTime(); WorldRadar.Line q = WorldRadar.line(f, t, j.getDouble("lat"), j.getLong("rnow")); b.setLength(0); for (double v : q.mm) b.append(String.format(Locale.ROOT, "%.2f ", v)); System.out.println("phone radar " + b + " " + (System.nanoTime() - ms) / 1_000_000 + " ms " + Weather.judge(q.t, q.mm, 2).state);
        }
    }
}
