package de.melec.woelkchen;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.location.Address;
import android.location.Geocoder;
import android.location.Location;
import android.location.LocationManager;
import android.os.Build;
import android.os.CancellationSignal;
import android.util.Log;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/** Finds the phone's position without Google Play services. Call from a background thread. */
final class Locator {
    private static final String TAG = "Woelkchen";

    static boolean allowed(Context c) {
        return c.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    static boolean backgroundAllowed(Context c) {
        return c.checkSelfPermission(Manifest.permission.ACCESS_BACKGROUND_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    static boolean on(Context c) {
        return c.getSystemService(LocationManager.class).isLocationEnabled();
    }

    private static List<String> providers(LocationManager lm) {
        List<String> ps = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= 31 && lm.hasProvider(LocationManager.FUSED_PROVIDER)) ps.add(LocationManager.FUSED_PROVIDER);
        if (lm.hasProvider(LocationManager.NETWORK_PROVIDER)) ps.add(LocationManager.NETWORK_PROVIDER);
        if (lm.hasProvider(LocationManager.GPS_PROVIDER)) ps.add(LocationManager.GPS_PROVIDER);
        return ps;
    }

    /** The newest position the phone remembers, or null. */
    static Location last(Context c) {
        if (!allowed(c)) return null;
        LocationManager lm = c.getSystemService(LocationManager.class);
        Location best = null;
        for (String p : providers(lm))
            try {
                Location l = lm.getLastKnownLocation(p);
                if (l != null && (best == null || l.getTime() > best.getTime())) best = l;
            } catch (RuntimeException e) {
                Log.w(TAG, "last " + p, e); // the next one may know
            }
        return best;
    }

    /** A new position from whichever source is quickest, or null after {@code waitMs}. */
    static Location fresh(Context c, long waitMs) {
        LocationManager lm = c.getSystemService(LocationManager.class);
        if (!allowed(c) || !lm.isLocationEnabled()) return null;
        Location[] got = new Location[1];
        CountDownLatch done = new CountDownLatch(1);
        CancellationSignal cs = new CancellationSignal();
        for (String p : providers(lm))
            try {
                if (lm.isProviderEnabled(p)) lm.getCurrentLocation(p, cs, Runnable::run, l -> {
                    if (l != null && System.currentTimeMillis() - l.getTime() < 60_000 && got[0] == null) {
                        got[0] = l;
                        done.countDown();
                    }
                });
            } catch (RuntimeException e) {
                Log.w(TAG, "fresh " + p, e);
            }
        try {
            done.await(waitMs, TimeUnit.MILLISECONDS);
        } catch (InterruptedException e) {
            // then without
        }
        cs.cancel();
        return got[0];
    }

    /** A position that is at most {@code maxAgeMs} old, or else the best there is. */
    static Location find(Context c, long maxAgeMs, long waitMs) {
        Location old = last(c);
        if (old != null && System.currentTimeMillis() - old.getTime() < maxAgeMs) return old;
        Location l = fresh(c, waitMs);
        return l == null ? old : l;
    }

    /** Town name for a position, or null when the phone has no geocoder. */
    @SuppressWarnings("deprecation")
    static Address name(Context c, double lat, double lon, Words w) {
        if (!Geocoder.isPresent()) return null;
        try {
            List<Address> l = new Geocoder(c, w.locale()).getFromLocation(lat, lon, 1);
            return l == null || l.isEmpty() ? null : l.get(0);
        } catch (Exception e) {
            return null;
        }
    }

    static String town(Address a) {
        if (a == null) return null;
        String s = a.getLocality();
        if (s == null) s = a.getSubAdminArea();
        if (s == null) s = a.getAdminArea();
        return s == null ? null : s.replace("Hlavní město ", ""); // Prague has no "locality", only its region
    }
}
