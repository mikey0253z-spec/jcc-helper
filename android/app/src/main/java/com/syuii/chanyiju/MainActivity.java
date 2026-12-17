package com.syuii.chanyiju;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

public class MainActivity extends Activity {
    private static final String HOME_URL = "https://jcc.syuii.com/";
    private static final String SITE_HOST = "jcc.syuii.com";
    private static final String APP_UA_SUFFIX = " ChanyijuApp/1.0.0";

    private static final String HOOKS_JS =
        "(function(){" +
        "if(window.__chanyijuAppHooks)return;window.__chanyijuAppHooks=true;" +
        "var origClick=HTMLAnchorElement.prototype.click;" +
        "HTMLAnchorElement.prototype.click=function(){" +
        "try{var href=this.href||'';" +
        "if(href.indexOf('blob:')===0&&window.ChanyijuAndroid&&window.ChanyijuAndroid.saveBase64){" +
        "var name=this.download||'chanyiju-download.png';" +
        "fetch(href).then(function(r){return r.blob();}).then(function(b){" +
        "var fr=new FileReader();fr.onloadend=function(){var s=String(fr.result||'');var i=s.indexOf(',');" +
        "window.ChanyijuAndroid.saveBase64(name,i>=0?s.substring(i+1):s);};fr.readAsDataURL(b);" +
        "}).catch(function(){});return;}}catch(e){}" +
        "return origClick.apply(this,arguments);};" +
        "document.addEventListener('click',function(e){var el=e.target;while(el&&el.tagName!=='A')el=el.parentElement;if(!el)return;" +
        "var href=el.href||'';if(!href)return;try{var u=new URL(href,location.href);" +
        "if(el.target==='_blank'){e.preventDefault();" +
        "if(u.hostname===location.hostname){location.href=u.href;}" +
        "else if(window.ChanyijuAndroid&&window.ChanyijuAndroid.openExternal){window.ChanyijuAndroid.openExternal(u.href);}" +
        "}}catch(err){}},true);" +
        "})();";

    private WebView webView;
    private ProgressBar progressBar;

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.rgb(246, 248, 251));
        root.setFitsSystemWindows(true);

        progressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setMax(100);
        progressBar.setProgressTintList(ColorStateList.valueOf(Color.rgb(0, 141, 119)));
        progressBar.setProgressBackgroundTintList(ColorStateList.valueOf(Color.rgb(227, 232, 239)));
        int barHeight = Math.max(2, Math.round(2 * getResources().getDisplayMetrics().density));
        root.addView(progressBar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, barHeight));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.rgb(246, 248, 251));
        root.addView(webView, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setUserAgentString(settings.getUserAgentString() + APP_UA_SUFFIX);

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(webView, false);

        webView.addJavascriptInterface(new DownloadBridge(), "ChanyijuAndroid");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return handleUrl(request.getUrl());
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                progressBar.setVisibility(View.GONE);
                view.evaluateJavascript(HOOKS_JS, null);
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                progressBar.setProgress(newProgress);
                progressBar.setVisibility(newProgress >= 100 ? View.GONE : View.VISIBLE);
            }
        });

        webView.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) -> {
            if (url == null) return;
            if (url.startsWith("http://") || url.startsWith("https://")) {
                startDownload(url, userAgent, contentDisposition, mimeType);
            }
        });

        if (savedInstanceState != null) {
            if (webView.restoreState(savedInstanceState) == null) {
                webView.loadUrl(HOME_URL);
            }
        } else {
            webView.loadUrl(HOME_URL);
        }
    }

    private boolean handleUrl(Uri uri) {
        if (uri == null) return false;
        String scheme = uri.getScheme();
        String host = uri.getHost();
        if ("about".equalsIgnoreCase(scheme)
                || "data".equalsIgnoreCase(scheme)
                || "blob".equalsIgnoreCase(scheme)
                || "javascript".equalsIgnoreCase(scheme)) {
            return false;
        }
        boolean siteHost = host != null
                && (SITE_HOST.equalsIgnoreCase(host) || host.toLowerCase().endsWith("." + SITE_HOST));
        if ("https".equalsIgnoreCase(scheme) && siteHost) return false;
        if ("http".equalsIgnoreCase(scheme) && siteHost) {
            webView.loadUrl(uri.buildUpon().scheme("https").build().toString());
            return true;
        }
        openExternal(uri);
        return true;
    }

    private void openExternal(Uri uri) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException error) {
            Toast.makeText(this, R.string.no_app_to_open, Toast.LENGTH_SHORT).show();
        } catch (Exception error) {
            Toast.makeText(this, R.string.no_app_to_open, Toast.LENGTH_SHORT).show();
        }
    }

    private void startDownload(String url, String userAgent, String contentDisposition, String mimeType) {
        if (Build.VERSION.SDK_INT < 29) {
            openExternal(Uri.parse(url));
            return;
        }
        try {
            String fileName = android.webkit.URLUtil.guessFileName(url, contentDisposition, mimeType);
            DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
            request.addRequestHeader("User-Agent", userAgent);
            if (mimeType != null) request.setMimeType(mimeType);
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName);
            DownloadManager manager = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            manager.enqueue(request);
            Toast.makeText(this, R.string.download_started, Toast.LENGTH_SHORT).show();
        } catch (Exception error) {
            openExternal(Uri.parse(url));
        }
    }

    private class DownloadBridge {
        @JavascriptInterface
        public void openExternal(final String url) {
            if (url == null) return;
            runOnUiThread(() -> {
                try {
                    MainActivity.this.openExternal(Uri.parse(url));
                } catch (Exception ignored) {
                }
            });
        }

        @JavascriptInterface
        public void saveBase64(String fileName, String base64) {
            String safeName = fileName == null
                    ? "chanyiju-image.png"
                    : fileName.replaceAll("[\\\\/:*?\"<>|]+", "_");
            if (!safeName.toLowerCase().endsWith(".png")) safeName = safeName + ".png";
            try {
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.MediaColumns.DISPLAY_NAME, safeName);
                    values.put(MediaStore.MediaColumns.MIME_TYPE, "image/png");
                    values.put(
                            MediaStore.MediaColumns.RELATIVE_PATH,
                            Environment.DIRECTORY_DOWNLOADS + "/Chanyiju");
                    Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) throw new IllegalStateException("insert failed");
                    try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                        if (out == null) throw new IllegalStateException("open stream failed");
                        out.write(bytes);
                    }
                    showToast(R.string.saved_image);
                } else {
                    File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    if (dir == null) dir = new File(getFilesDir(), "downloads");
                    if (!dir.exists()) dir.mkdirs();
                    File outFile = new File(dir, safeName);
                    try (FileOutputStream out = new FileOutputStream(outFile)) {
                        out.write(bytes);
                    }
                    showToast(R.string.saved_image_app_folder);
                }
            } catch (Exception error) {
                showToast(R.string.image_save_failed);
            }
        }
    }

    private void showToast(int resId) {
        runOnUiThread(() -> Toast.makeText(MainActivity.this, resId, Toast.LENGTH_SHORT).show());
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        if (webView != null) webView.saveState(outState);
        super.onSaveInstanceState(outState);
    }

    @Override
    protected void onPause() {
        if (webView != null) webView.onPause();
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.loadUrl("about:blank");
            webView.removeJavascriptInterface("ChanyijuAndroid");
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
