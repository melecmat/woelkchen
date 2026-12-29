package de.melec.woelkchen;

import java.io.*;
import java.net.*;
import java.nio.file.*;
import java.util.*;

/** The radar of Europe as the phone reads it, from recorded files f0..f2.tiff; compare with tools/test/opera_test.js. usage: TryOpera DIR lat lon now */
public class TryOpera {
    static long loaded = 0; static int asked = 0;
    public static void main(String[] a) throws Exception {
        URL.setURLStreamHandlerFactory(p -> p.equals("https") ? new URLStreamHandler() { protected URLConnection openConnection(URL u) { return new HttpURLConnection(u) {
            int from = 0, to = -1; public void connect() { } public void disconnect() { } public boolean usingProxy() { return false; }
            public void setRequestProperty(String k, String v) { if (k.equals("Range")) { String[] r = v.substring(6).split("-"); from = Integer.parseInt(r[0]); to = Integer.parseInt(r[1]); } }
            public int getResponseCode() { return u.getHost().contains("rainviewer") ? 503 : to >= 0 ? 206 : 200; } public String getContentEncoding() { return null; }
            public InputStream getInputStream() throws IOException { asked++; if (to < 0) { long now = Long.parseLong(a[3]); StringBuilder b = new StringBuilder(); for (int i = 0; i < 3; i++) b.append("<Key>").append(name(now, i)).append("</Key>"); return new ByteArrayInputStream(b.toString().getBytes()); }
                for (int i = 0; i < 3; i++) if (u.toString().endsWith(name(Long.parseLong(a[3]), i))) { byte[] f = Files.readAllBytes(Paths.get(a[0], "f" + i + ".tiff")); loaded += to + 1 - from; return new ByteArrayInputStream(f, from, to + 1 - from); } throw new FileNotFoundException(u.toString()); } }; } } : null);
        android.content.Context c = new android.content.Context(); long ms = System.nanoTime();
        WorldRadar.Line q = WorldRadar.at(c, Double.parseDouble(a[1]), Double.parseDouble(a[2]), Long.parseLong(a[3])); StringBuilder b = new StringBuilder(); if (q != null) for (double v : q.mm) b.append(String.format(Locale.ROOT, "%.2f ", v));
        System.out.println("phone " + (q == null ? "null" : b + new Date(q.t.get(0)[0]).toInstant().toString()) + "  " + asked + " requests " + loaded / 1024 + " KB " + (System.nanoTime() - ms) / 1_000_000 + " ms");
    }
    static String name(long now, int i) { java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("yyyy/MM/dd/'OPERA/COMP/OPERA@'yyyyMMdd'T'HHmm'@0@DBZH.tiff'"); f.setTimeZone(TimeZone.getTimeZone("UTC")); return f.format(new Date(now / 600_000 * 600_000 - (3 - i) * 600_000L)); }
}
