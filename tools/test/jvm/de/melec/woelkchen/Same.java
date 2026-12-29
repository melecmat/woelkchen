package de.melec.woelkchen;

import org.json.JSONObject;

import java.nio.file.*;
import java.util.*;

/** What the widget makes of a recorded answer, line by line like tools/test/same.py prints it for the page. usage: Same FILE.json */
public class Same {
    public static void main(String[] a) throws Exception {
        JSONObject j = new JSONObject(new String(Files.readAllBytes(Paths.get(a[0])), "UTF-8"));
        long now = j.getLong("now");
        Weather w = Weather.parse(j.getJSONObject("main"), now, j.isNull("learned") ? null : Mix.read(j.getJSONObject("learned").toString(), now), j.getDouble("lat"), j.getDouble("lon"));
        for (Weather.Day d : w.days) System.out.println(String.format(Locale.ROOT, "day %.1f %.1f %s %d", d.hi, d.lo, d.kind, d.prob));
        for (Weather.Hour h : w.hours) System.out.println(String.format(Locale.ROOT, "hour %.1f %.2f %s %d", h.temp, h.mm, h.kind, h.prob));
        System.out.println(String.format(Locale.ROOT, "now %.1f %s", w.temp, w.kind));
    }
}
