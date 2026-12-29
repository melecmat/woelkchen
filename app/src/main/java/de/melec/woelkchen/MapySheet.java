package de.melec.woelkchen;

import android.annotation.SuppressLint;
import android.app.Dialog;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.Gravity;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONObject;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Set;

/** Opens a shared Mapy.cz link in view of the user and catches the GPX that the site's own Export button produces. */
class MapySheet extends Dialog {
    private static final Set<String> SITES = Set.of("https://mapy.com", "https://*.mapy.com", "https://mapy.cz", "https://*.mapy.cz");
    private static final String UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
    private final MainActivity a;
    private final String url;
    private WebView web;
    private boolean done;
    private String page = "";

    MapySheet(MainActivity a, String url, String hint, String close) {
        super(a, android.R.style.Theme_DeviceDefault_Light_NoActionBar);
        this.a = a;
        this.url = url;
        build(hint, close);
    }

    @SuppressLint({"SetJavaScriptEnabled", "RequiresFeature"})
    private void build(String hint, String close) {
        Window w = getWindow();
        w.setBackgroundDrawable(new ColorDrawable(0xFF1C6CC2));
        w.setDecorFitsSystemWindows(false);
        w.setStatusBarColor(Color.TRANSPARENT);
        w.setNavigationBarColor(Color.TRANSPARENT);
        LinearLayout all = new LinearLayout(a);
        all.setOrientation(LinearLayout.VERTICAL);
        all.setBackgroundColor(0xFF1C6CC2);
        float d = a.getResources().getDisplayMetrics().density;
        LinearLayout bar = new LinearLayout(a);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding((int) (16 * d), (int) (10 * d), (int) (8 * d), (int) (10 * d));
        TextView t = new TextView(a);
        t.setText(hint);
        t.setTextColor(Color.WHITE);
        t.setTextSize(15);
        bar.addView(t, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        Button x = new Button(a, null, android.R.attr.borderlessButtonStyle);
        x.setText(close);
        x.setTextColor(0xFFFFFFFF);
        x.setOnClickListener(v -> give());
        bar.addView(x);
        all.addView(bar);
        web = new WebView(a);
        all.addView(web, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        all.setOnApplyWindowInsetsListener((v, i) -> {
            Insets n = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            v.setPadding(0, n.top, 0, n.bottom);
            return i;
        });
        setContentView(all);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setUserAgentString(UA);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        String grab;
        try (InputStream in = a.getAssets().open("mapy-grab.js")) {
            grab = new String(Bridge.all(in, 100000), StandardCharsets.UTF_8);
        } catch (java.io.IOException e) {
            grab = "";
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER))
            WebViewCompat.addWebMessageListener(web, "WoelkGrab", SITES, (v, m, origin, main, reply) -> {
                String g = m.getData();
                if (g == null) return;
                if (g.startsWith("LOG ")) Log.i("WoelkMapy", g);
                else got(g);
            });
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) WebViewCompat.addDocumentStartJavaScript(web, grab, SITES);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                String h = String.valueOf(r.getUrl().getHost()); // stay on the map site
                return !(h.equals("mapy.com") || h.equals("mapy.cz") || h.endsWith(".mapy.com") || h.endsWith(".mapy.cz"));
            }

            @Override
            public void doUpdateVisitedHistory(WebView v, String u, boolean again) {
                if (u.contains("rc=") || u.contains("rwp=")) page = u;
                Log.i("WoelkMapy", "page " + u);
            }
        });
        web.setDownloadListener((u, ua, cd, mime, len) -> {
            Log.i("WoelkMapy", "download " + u.substring(0, Math.min(300, u.length())) + " " + mime);
            if (u.startsWith("https://")) fetch(u);
        });
        web.loadUrl(url);
        setOnCancelListener(q -> give());
        setOnDismissListener(q -> {
            web.stopLoading();
            web.destroy();
        });
    }

    private void fetch(String u) {
        String host = String.valueOf(Uri.parse(u).getHost());
        if (!(host.equals("mapy.com") || host.equals("mapy.cz") || host.endsWith(".mapy.com") || host.endsWith(".mapy.cz"))) return;
        String cookies = CookieManager.getInstance().getCookie(u);
        new Thread(() -> {
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection();
                c.setRequestProperty("User-Agent", UA);
                if (cookies != null) c.setRequestProperty("Cookie", cookies);
                c.setRequestProperty("Referer", "https://mapy.com/");
                c.setConnectTimeout(15000);
                c.setReadTimeout(30000);
                String s;
                try (InputStream in = c.getInputStream()) {
                    s = new String(Bridge.all(in, 25_000_000), StandardCharsets.UTF_8);
                }
                new Handler(Looper.getMainLooper()).post(() -> got(s));
            } catch (Exception e) {
                Log.w("WoelkMapy", "download failed " + e);
            }
        }).start();
    }

    private void got(String gpx) {
        if (done || !gpx.contains("<gpx")) return;
        done = true;
        try {
            a.push("gpx", new JSONObject().put("name", "").put("text", gpx).put("src", "mapy"));
        } catch (org.json.JSONException ignored) {
        }
        dismiss();
    }

    /** Closed without a file: the link itself still holds the points the route goes through. */
    private void give() {
        if (!done) {
            done = true;
            a.push("mapylink", page.isEmpty() ? url : page);
        }
        dismiss();
    }
}
