package com.syuii.chanyiju;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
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

import androidx.core.content.FileProvider;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;

public class MainActivity extends Activity {
    private static final String HOME_URL = "https://jcc.syuii.com/";
    private static final String SITE_HOST = "jcc.syuii.com";
    private static final String APP_UA_SUFFIX = " ChanyijuApp/1.0.1";
    private static final String UPDATE_MANIFEST_URL = "https://jcc.syuii.com/downloads/android-update.json";
    private static final String UPDATE_HOST = "jcc.syuii.com";
    private static final long UPDATE_CHECK_INTERVAL_MS = 10 * 60 * 1000L;
    private static final String PREFS_NAME = "chanyiju_app";
    private static final String PREF_LAST_UPDATE_CHECK = "last_update_check";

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
    private volatile boolean updateCheckInFlight = false;
    private volatile UpdateInfo currentUpdate;
    private volatile long activeDownloadId = -1L;
    private File pendingInstallFile;
    private boolean updateDialogShowing = false;

    private static class UpdateInfo {
        long versionCode;
        String versionName = "";
        String apkUrl = "";
        String sha256 = "";
        String notes = "";
        boolean force = false;
    }

    private final BroadcastReceiver downloadReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            long id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L);
            if (id < 0 || id != activeDownloadId) return;
            UpdateInfo info = currentUpdate;
            activeDownloadId = -1L;
            if (info == null) return;

            DownloadManager manager = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            boolean successful = false;
            Cursor cursor = manager.query(new DownloadManager.Query().setFilterById(id));
            if (cursor != null) {
                try {
                    if (cursor.moveToFirst()) {
                        int status = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                        successful = status == DownloadManager.STATUS_SUCCESSFUL;
                    }
                } finally {
                    cursor.close();
                }
            }
            if (!successful) {
                Toast.makeText(MainActivity.this, R.string.update_download_failed, Toast.LENGTH_SHORT).show();
                return;
            }
            File file = updateFileFor(info);
            if (!file.isFile() || !verifySha256(file, info.sha256)) {
                if (file.exists()) file.delete();
                Toast.makeText(MainActivity.this, R.string.update_verify_failed, Toast.LENGTH_SHORT).show();
                return;
            }
            pendingInstallFile = file;
            tryInstallPendingUpdate();
        }
    };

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

        IntentFilter downloadFilter = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(downloadReceiver, downloadFilter, Context.RECEIVER_EXPORTED);
        } else {
            registerReceiver(downloadReceiver, downloadFilter);
        }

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

    private void checkForUpdatesThrottled() {
        if (updateCheckInFlight || activeDownloadId >= 0 || updateDialogShowing) {
            return;
        }
        long now = System.currentTimeMillis();
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        long last = prefs.getLong(PREF_LAST_UPDATE_CHECK, 0L);
        if (now - last < UPDATE_CHECK_INTERVAL_MS) return;
        prefs.edit().putLong(PREF_LAST_UPDATE_CHECK, now).apply();
        updateCheckInFlight = true;
        new Thread(() -> {
            UpdateInfo info = fetchUpdateInfo();
            updateCheckInFlight = false;
            if (info == null) return;
            if (info.versionCode <= getInstalledVersionCode()) return;
            currentUpdate = info;
            runOnUiThread(() -> showUpdateDialog(info));
        }, "chanyiju-update-check").start();
    }

    private UpdateInfo fetchUpdateInfo() {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(UPDATE_MANIFEST_URL).openConnection();
            connection.setConnectTimeout(6000);
            connection.setReadTimeout(6000);
            connection.setRequestMethod("GET");
            connection.setRequestProperty("Accept", "application/json");
            connection.setRequestProperty("Cache-Control", "no-cache");
            connection.setRequestProperty("User-Agent", "ChanyijuAndroid/" + getInstalledVersionName());
            if (connection.getResponseCode() != HttpURLConnection.HTTP_OK) return null;
            StringBuilder builder = new StringBuilder();
            try (BufferedReader reader = new BufferedReader(
                    new InputStreamReader(connection.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    builder.append(line);
                    if (builder.length() > 65536) return null;
                }
            }
            JSONObject json = new JSONObject(builder.toString());
            UpdateInfo info = new UpdateInfo();
            info.versionCode = json.optLong("versionCode", 0L);
            info.versionName = json.optString("versionName", "");
            info.apkUrl = json.optString("apkUrl", "");
            info.sha256 = json.optString("sha256", "");
            info.notes = json.optString("notes", "");
            info.force = json.optBoolean("force", false);
            if (info.versionCode <= 0 || info.versionName.isEmpty() || info.sha256.isEmpty()) return null;
            Uri apkUri = Uri.parse(info.apkUrl);
            if (!"https".equalsIgnoreCase(apkUri.getScheme())
                    || !UPDATE_HOST.equalsIgnoreCase(apkUri.getHost())) {
                return null;
            }
            return info;
        } catch (Exception error) {
            return null;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private void showUpdateDialog(UpdateInfo info) {
        if (isFinishing() || updateDialogShowing) return;
        updateDialogShowing = true;
        String notes = info.notes == null ? "" : info.notes.trim();
        if (notes.length() > 800) notes = notes.substring(0, 800) + "…";
        StringBuilder message = new StringBuilder();
        message.append("当前版本：").append(getInstalledVersionName()).append("\n");
        message.append("新版本：").append(info.versionName).append("\n");
        if (!notes.isEmpty()) message.append("\n").append(notes).append("\n");
        message.append("\n是否现在下载并安装？");

        AlertDialog.Builder builder = new AlertDialog.Builder(this)
                .setTitle(R.string.update_available_title)
                .setMessage(message.toString())
                .setPositiveButton(R.string.update_now, (dialog, which) -> {
                    updateDialogShowing = false;
                    startUpdate(info);
                })
                .setOnDismissListener(dialog -> updateDialogShowing = false);
        if (!info.force) {
            builder.setNegativeButton(R.string.update_later, (dialog, which) -> updateDialogShowing = false);
        }
        AlertDialog dialog = builder.create();
        dialog.setCancelable(!info.force);
        dialog.setCanceledOnTouchOutside(!info.force);
        dialog.show();
    }

    private void startUpdate(UpdateInfo info) {
        if (activeDownloadId >= 0) {
            Toast.makeText(this, R.string.update_downloading, Toast.LENGTH_SHORT).show();
            return;
        }
        File existing = updateFileFor(info);
        if (existing.isFile() && verifySha256(existing, info.sha256)) {
            pendingInstallFile = existing;
            tryInstallPendingUpdate();
            return;
        }
        if (existing.exists()) existing.delete();
        try {
            DownloadManager.Request request = new DownloadManager.Request(Uri.parse(info.apkUrl));
            request.setTitle(getString(R.string.update_download_title, info.versionName));
            request.setDescription(getString(R.string.update_downloading));
            request.setMimeType("application/vnd.android.package-archive");
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            request.setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, existing.getName());
            DownloadManager manager = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            currentUpdate = info;
            activeDownloadId = manager.enqueue(request);
            Toast.makeText(this, R.string.update_download_started, Toast.LENGTH_SHORT).show();
        } catch (Exception error) {
            Toast.makeText(this, R.string.update_download_failed, Toast.LENGTH_SHORT).show();
        }
    }

    private File updateFileFor(UpdateInfo info) {
        File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (dir == null) dir = new File(getFilesDir(), "updates");
        if (!dir.exists()) dir.mkdirs();
        return new File(dir, "chanyiju-update-" + info.versionCode + ".apk");
    }

    private boolean verifySha256(File file, String expected) {
        if (file == null || !file.isFile() || expected == null || expected.trim().isEmpty()) return false;
        try (InputStream in = new FileInputStream(file)) {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] buffer = new byte[8192];
            int count;
            while ((count = in.read(buffer)) > 0) digest.update(buffer, 0, count);
            StringBuilder hex = new StringBuilder();
            for (byte b : digest.digest()) hex.append(String.format(Locale.US, "%02x", b & 0xff));
            return hex.toString().equalsIgnoreCase(expected.trim());
        } catch (Exception error) {
            return false;
        }
    }

    private boolean canRequestPackageInstalls() {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.O
                || getPackageManager().canRequestPackageInstalls();
    }

    private void tryInstallPendingUpdate() {
        File file = pendingInstallFile;
        if (file == null) return;
        if (!canRequestPackageInstalls()) {
            new AlertDialog.Builder(this)
                    .setTitle(R.string.update_permission_title)
                    .setMessage(R.string.update_permission_message)
                    .setPositiveButton(R.string.go_to_settings, (dialog, which) -> {
                        try {
                            Intent intent = new Intent(
                                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                    Uri.parse("package:" + getPackageName()));
                            startActivity(intent);
                        } catch (Exception error) {
                            Toast.makeText(
                                    MainActivity.this,
                                    R.string.update_permission_failed,
                                    Toast.LENGTH_SHORT).show();
                        }
                    })
                    .setNegativeButton(R.string.update_later, (dialog, which) -> pendingInstallFile = null)
                    .show();
            return;
        }
        if (installApk(file)) pendingInstallFile = null;
    }

    private boolean installApk(File file) {
        try {
            Uri apkUri = FileProvider.getUriForFile(
                    this, getPackageName() + ".fileprovider", file);
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(apkUri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(intent);
            return true;
        } catch (Exception error) {
            Toast.makeText(this, R.string.update_install_failed, Toast.LENGTH_SHORT).show();
            return false;
        }
    }

    @SuppressWarnings("deprecation")
    private long getInstalledVersionCode() {
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
            return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
        } catch (PackageManager.NameNotFoundException error) {
            return 0L;
        }
    }

    private String getInstalledVersionName() {
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
            return info.versionName == null ? "" : info.versionName;
        } catch (PackageManager.NameNotFoundException error) {
            return "";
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
        if (pendingInstallFile != null && canRequestPackageInstalls()) {
            File file = pendingInstallFile;
            pendingInstallFile = null;
            installApk(file);
        }
        checkForUpdatesThrottled();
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
        try {
            unregisterReceiver(downloadReceiver);
        } catch (Exception ignored) {
        }
        if (webView != null) {
            webView.loadUrl("about:blank");
            webView.removeJavascriptInterface("ChanyijuAndroid");
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
