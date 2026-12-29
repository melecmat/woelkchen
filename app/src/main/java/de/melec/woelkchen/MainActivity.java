package de.melec.woelkchen;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Bundle;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.webkit.WebViewAssetLoader;

import java.util.Locale;

/** Shows the app's page (assets/app) full screen and connects it to the phone. */
public class MainActivity extends Activity {
    interface Answer {
        void got(boolean granted);
    }

    private static final String START = "https://appassets.androidplatform.net/assets/app/index.html";
    private WebView web;
    private Answer waiting;
    private boolean ready;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().setDecorFitsSystemWindows(false);
        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.sky));
        web.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(Math.min(130, s.getTextZoom()));
        WebViewAssetLoader loader = new WebViewAssetLoader.Builder().addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return loader.shouldInterceptRequest(r.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl(); // links (map and data credits) open in the browser, never inside the app
                if ("https".equals(u.getScheme())) open(new Intent(Intent.ACTION_VIEW, u));
                return true;
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                ready = true;
                insets(getWindow().getDecorView().getRootWindowInsets());
            }
        });
        web.addJavascriptInterface(new Bridge(this), "Native");
        FrameLayout f = new FrameLayout(this);
        f.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        f.setOnApplyWindowInsetsListener((v, i) -> {
            insets(i);
            // keep the keyboard from covering the search results
            int kb = i.getInsets(WindowInsets.Type.ime()).bottom;
            ((FrameLayout.LayoutParams) web.getLayoutParams()).bottomMargin = kb;
            web.requestLayout();
            return WindowInsets.CONSUMED;
        });
        setContentView(f);
        web.loadUrl(START);
        Alerts.sync(getApplicationContext());
    }

    private void insets(WindowInsets i) {
        if (i == null || !ready) return;
        Insets n = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
        float d = getResources().getDisplayMetrics().density;
        boolean kb = i.isVisible(WindowInsets.Type.ime());
        js(String.format(Locale.ROOT, "onNative('insets',{top:%.1f,bottom:%.1f})", n.top / d, kb ? 0 : n.bottom / d));
    }

    void bars(boolean dark) {
        WindowInsetsController c = getWindow().getInsetsController();
        int m = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS;
        if (c != null) c.setSystemBarsAppearance(dark ? m : 0, m);
    }

    void js(String code) {
        runOnUiThread(() -> {
            if (web != null) web.evaluateJavascript("window.onNative&&" + code, null);
        });
    }

    boolean open(Intent i) {
        try {
            startActivity(i);
            return true;
        } catch (ActivityNotFoundException | SecurityException e) {
            return false;
        }
    }

    void withPermission(String[] p, Answer then) {
        boolean all = true;
        for (String x : p) all &= checkSelfPermission(x) == PackageManager.PERMISSION_GRANTED;
        if (all) {
            then.got(true);
            return;
        }
        waiting = then;
        requestPermissions(p, 5);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] p, int[] r) {
        Answer w = waiting;
        waiting = null;
        boolean any = false;
        for (int x : r) any |= x == PackageManager.PERMISSION_GRANTED;
        if (w != null) w.got(any);
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        js("onNative('resume')");
    }

    @Override
    protected void onPause() {
        js("onNative('pause')");
        web.onPause();
        super.onPause();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("window.onBack?onBack():false", v -> {
            if (!"true".equals(v)) moveTaskToBack(true);
        });
    }

    @Override
    protected void onDestroy() {
        WebView w = web;
        web = null;
        if (w != null) w.destroy();
        super.onDestroy();
    }
}
