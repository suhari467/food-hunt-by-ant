package com.suhari467.semutwarna;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Locale;

/** Menampilkan game web yang tersimpan di dalam aplikasi (assets/web) tanpa internet. */
public class MainActivity extends Activity {
    // Alamat semu: semua permintaan ke sini dijawab dari aset, tidak pernah keluar dari perangkat.
    private static final String HOST = "appassets.androidplatform.net";

    private WebView web;
    private String insetsScript = "";

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.grass));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setLongClickable(false);
        web.setHapticFeedbackEnabled(false);
        web.setOnLongClickListener(v -> true);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true); // progres pemain
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        s.setMediaPlaybackRequiresUserGesture(false);

        web.setWebViewClient(new Client());
        web.setOnApplyWindowInsetsListener((v, insets) -> {
            sendInsets(insets);
            return insets;
        });
        setContentView(web);
        drawBehindBars();
        web.loadUrl("https://" + HOST + "/index.html");
    }

    @SuppressWarnings("deprecation")
    private void drawBehindBars() {
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        else web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        if (Build.VERSION.SDK_INT < 35) {
            getWindow().setStatusBarColor(Color.TRANSPARENT);
            getWindow().setNavigationBarColor(Color.TRANSPARENT);
        }
    }

    /** Beri tahu halaman berapa ruang yang tertutup bilah sistem dan poni layar. */
    @SuppressWarnings("deprecation")
    private void sendInsets(WindowInsets w) {
        int top, bottom;
        if (Build.VERSION.SDK_INT >= 30) {
            Insets i = w.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            top = i.top;
            bottom = i.bottom;
        } else {
            top = w.getSystemWindowInsetTop();
            bottom = w.getSystemWindowInsetBottom();
        }
        float d = getResources().getDisplayMetrics().density;
        insetsScript = String.format(Locale.US,
                "(s=>{s.setProperty('--top','%.1fpx');s.setProperty('--bottom','%.1fpx');dispatchEvent(new Event('resize'))})(document.documentElement.style)",
                top / d, bottom / d);
        web.evaluateJavascript(insetsScript, null);
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onPause() {
        web.onPause(); // hentikan animasi dan suara saat aplikasi di latar belakang
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    /** Tombol kembali menutup jendela yang terbuka di game; kalau tidak ada, aplikasi diperkecil. */
    @SuppressWarnings("deprecation")
    @SuppressLint("GestureBackNavigation")
    @Override
    public void onBackPressed() {
        web.evaluateJavascript("!!(window.appBack && window.appBack())", handled -> {
            if (!"true".equals(handled)) moveTaskToBack(true);
        });
    }

    private class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (HOST.equals(u.getHost()) && u.getPath() != null) {
                try {
                    String type = mime(u.getPath());
                    return new WebResourceResponse(type, type.startsWith("text/") ? "utf-8" : null,
                            getAssets().open("web" + u.getPath()));
                } catch (IOException e) {
                    // jatuh ke 404 di bawah
                }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null,
                    new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            return !HOST.equals(r.getUrl().getHost());
        }

        @Override
        public void onPageFinished(WebView v, String url) {
            v.evaluateJavascript(insetsScript, null);
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            recreate(); // progres aman di penyimpanan, jadi cukup muat ulang
            return true;
        }
    }

    private static String mime(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".js")) return "text/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }
}
