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
import android.graphics.SurfaceTexture;
import android.graphics.drawable.GradientDrawable;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.Surface;
import android.view.TextureView;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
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
    private static final String APP_UA_SUFFIX = " ChanyijuApp/1.0.3";
    private static final String UPDATE_MANIFEST_URL = "https://jcc.syuii.com/downloads/android-update.json";
    private static final String UPDATE_HOST = "jcc.syuii.com";
    private static final long UPDATE_CHECK_INTERVAL_MS = 10 * 60 * 1000L;
    private static final String PREFS_NAME = "chanyiju_app";
    private static final String PREF_LAST_UPDATE_CHECK = "last_update_check";
    private static final String PREF_SPLASH_ENABLED = "splash_enabled";
    private static final String PREF_BACK_TO_TOP_ENABLED = "back_to_top_enabled";

    private WebView webView;
    private ProgressBar progressBar;
    private String appUiJs;
    private volatile boolean updateCheckInFlight = false;
    private volatile UpdateInfo currentUpdate;
    private volatile long activeDownloadId = -1L;
    private File pendingInstallFile;
    private boolean updateDialogShowing = false;
    private boolean settingsDialogShowing = false;

    private FrameLayout splashOverlay;
    private TextureView splashTexture;
    private MediaPlayer splashPlayer;
    private Surface splashSurface;
    private boolean splashPaused = false;
    private boolean splashScheduled = false;
    private boolean coldStartCheckPending = true;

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

        FrameLayout root = new FrameLayout(this);
        root.setFitsSystemWindows(true);
        root.setBackgroundColor(Color.rgb(246, 248, 251));

        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setBackgroundColor(Color.rgb(246, 248, 251));
        root.addView(content, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        progressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setMax(100);
        progressBar.setProgressTintList(ColorStateList.valueOf(Color.rgb(0, 141, 119)));
        progressBar.setProgressBackgroundTintList(ColorStateList.valueOf(Color.rgb(227, 232, 239)));
        int barHeight = Math.max(2, Math.round(2 * getResources().getDisplayMetrics().density));
        content.addView(progressBar, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, barHeight));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.rgb(246, 248, 251));
        content.addView(webView, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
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
                injectAppUi(view);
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

        boolean splashEnabled = getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
                .getBoolean(PREF_SPLASH_ENABLED, true);
        if (splashEnabled) {
            splashScheduled = true;
            root.post(() -> {
                splashScheduled = false;
                maybeShowSplash(root);
            });
        }
    }

    private void injectAppUi(WebView view) {
        if (view == null) return;
        String js = getAppUiJs();
        if (js.isEmpty()) return;
        boolean backToTopEnabled = getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
                .getBoolean(PREF_BACK_TO_TOP_ENABLED, true);
        js = js.replace("__BACK_TO_TOP_ENABLED__", backToTopEnabled ? "true" : "false");
        view.evaluateJavascript(js, null);
    }

    private String getAppUiJs() {
        if (appUiJs != null) return appUiJs;
        try (InputStream in = getResources().openRawResource(R.raw.app_ui);
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[4096];
            int count;
            while ((count = in.read(buffer)) > 0) out.write(buffer, 0, count);
            appUiJs = new String(out.toByteArray(), StandardCharsets.UTF_8);
        } catch (Exception error) {
            appUiJs = "";
        }
        return appUiJs;
    }

    private void applyBackToTopSetting(boolean enabled) {
        if (webView == null) return;
        String js = "window.__chanyijuSetBackToTop && window.__chanyijuSetBackToTop("
                + (enabled ? "true" : "false") + ");";
        webView.evaluateJavascript(js, null);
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

    private void maybeCheckForUpdatesOnResume() {
        if (splashOverlay != null || splashScheduled) return;
        boolean bypassThrottle = coldStartCheckPending;
        if (startUpdateCheck(bypassThrottle) && bypassThrottle) {
            coldStartCheckPending = false;
        }
    }

    private boolean startUpdateCheck(boolean bypassThrottle) {
        if (updateCheckInFlight || activeDownloadId >= 0 || updateDialogShowing) {
            return false;
        }
        long now = System.currentTimeMillis();
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        long last = prefs.getLong(PREF_LAST_UPDATE_CHECK, 0L);
        if (!bypassThrottle && now - last < UPDATE_CHECK_INTERVAL_MS) return false;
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
        return true;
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

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private void openSettingsDialog() {
        if (splashOverlay != null || settingsDialogShowing || isFinishing()) return;
        settingsDialogShowing = true;
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setPadding(dp(20), dp(8), dp(20), dp(8));

        Switch splashSwitch = new Switch(this);
        splashSwitch.setText(R.string.setting_splash);
        splashSwitch.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        splashSwitch.setChecked(prefs.getBoolean(PREF_SPLASH_ENABLED, true));
        splashSwitch.setOnCheckedChangeListener((buttonView, isChecked) ->
                prefs.edit().putBoolean(PREF_SPLASH_ENABLED, isChecked).apply());
        panel.addView(splashSwitch, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        TextView splashHint = new TextView(this);
        splashHint.setText(R.string.setting_splash_hint);
        splashHint.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        splashHint.setTextColor(Color.rgb(107, 114, 128));
        splashHint.setPadding(dp(4), 0, 0, dp(8));
        panel.addView(splashHint, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        Switch topSwitch = new Switch(this);
        topSwitch.setText(R.string.setting_back_to_top);
        topSwitch.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        topSwitch.setChecked(prefs.getBoolean(PREF_BACK_TO_TOP_ENABLED, true));
        topSwitch.setOnCheckedChangeListener((buttonView, isChecked) -> {
            prefs.edit().putBoolean(PREF_BACK_TO_TOP_ENABLED, isChecked).apply();
            applyBackToTopSetting(isChecked);
        });
        panel.addView(topSwitch, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        TextView versionView = new TextView(this);
        versionView.setText(getString(R.string.setting_version, getInstalledVersionName()));
        versionView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        versionView.setPadding(0, dp(14), 0, dp(4));
        panel.addView(versionView, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        TextView statusView = new TextView(this);
        statusView.setText(R.string.update_checking);
        statusView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        statusView.setTextColor(Color.rgb(107, 114, 128));
        panel.addView(statusView, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        Button checkButton = new Button(this);
        checkButton.setText(R.string.update_check_button);
        checkButton.setAllCaps(false);
        checkButton.setOnClickListener(v -> checkForUpdatesFromSettings(statusView, true));
        panel.addView(checkButton, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle(R.string.settings_title)
                .setView(panel)
                .setPositiveButton(R.string.close, null)
                .setOnDismissListener(d -> settingsDialogShowing = false)
                .create();
        dialog.show();
        checkForUpdatesFromSettings(statusView, false);
    }

    private void checkForUpdatesFromSettings(TextView statusView, boolean showDialogWhenFound) {
        statusView.setText(R.string.update_checking);
        new Thread(() -> {
            UpdateInfo info = fetchUpdateInfo();
            runOnUiThread(() -> {
                if (info == null) {
                    statusView.setText(R.string.update_check_failed);
                    return;
                }
                if (info.versionCode > getInstalledVersionCode()) {
                    currentUpdate = info;
                    statusView.setText(getString(R.string.update_found, info.versionName));
                    if (showDialogWhenFound && !updateDialogShowing) showUpdateDialog(info);
                } else {
                    statusView.setText(R.string.update_latest);
                    if (showDialogWhenFound) {
                        Toast.makeText(MainActivity.this, R.string.update_latest, Toast.LENGTH_SHORT).show();
                    }
                }
            });
        }, "chanyiju-settings-update-check").start();
    }

    private void maybeShowSplash(FrameLayout root) {
        if (isFinishing()) return;
        getWindow().setStatusBarColor(Color.rgb(229, 252, 247));

        splashOverlay = new FrameLayout(this);
        splashOverlay.setBackground(new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                new int[] { Color.rgb(229, 252, 247), Color.rgb(245, 252, 249), Color.rgb(226, 252, 246) }));
        splashOverlay.setClickable(true);
        splashOverlay.setOnClickListener(v -> hideSplash());

        splashTexture = new TextureView(this);
        splashTexture.setSurfaceTextureListener(new TextureView.SurfaceTextureListener() {
            @Override
            public void onSurfaceTextureAvailable(SurfaceTexture surface, int width, int height) {
                startSplashPlayer(surface);
            }

            @Override
            public void onSurfaceTextureSizeChanged(SurfaceTexture surface, int width, int height) {
            }

            @Override
            public boolean onSurfaceTextureDestroyed(SurfaceTexture surface) {
                releaseSplashPlayer();
                return true;
            }

            @Override
            public void onSurfaceTextureUpdated(SurfaceTexture surface) {
            }
        });
        int initialWidth = root.getWidth() > 0
                ? root.getWidth()
                : getResources().getDisplayMetrics().widthPixels;
        int initialHeight = root.getHeight() > 0
                ? root.getHeight()
                : getResources().getDisplayMetrics().heightPixels;
        splashOverlay.addView(splashTexture, splashVideoParams(initialWidth, initialHeight));

        TextView skip = new TextView(this);
        skip.setText(R.string.splash_skip);
        skip.setTextColor(Color.WHITE);
        skip.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        skip.setGravity(Gravity.CENTER);
        skip.setPadding(dp(14), dp(7), dp(14), dp(7));
        GradientDrawable pill = new GradientDrawable();
        pill.setColor(0x66000000);
        pill.setCornerRadius(dp(16));
        skip.setBackground(pill);
        skip.setClickable(true);
        skip.setOnClickListener(v -> hideSplash());
        FrameLayout.LayoutParams skipParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.TOP | Gravity.END);
        skipParams.setMargins(0, dp(16), dp(16), 0);
        splashOverlay.addView(skip, skipParams);

        splashOverlay.addOnLayoutChangeListener((v, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom) ->
                layoutSplashTexture());
        root.addView(splashOverlay, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        splashOverlay.post(this::layoutSplashTexture);
    }

    private FrameLayout.LayoutParams splashVideoParams(int overlayWidth, int overlayHeight) {
        float videoAspect = 1920f / 1080f;
        int videoWidth;
        int videoHeight;
        if (overlayWidth > 0 && overlayHeight > 0 && (float) overlayWidth / overlayHeight > videoAspect) {
            videoHeight = overlayHeight;
            videoWidth = Math.round(overlayHeight * videoAspect);
        } else if (overlayWidth > 0 && overlayHeight > 0) {
            videoWidth = overlayWidth;
            videoHeight = Math.round(overlayWidth / videoAspect);
        } else {
            videoWidth = Math.max(1, overlayWidth);
            videoHeight = Math.max(1, overlayHeight);
        }
        return new FrameLayout.LayoutParams(videoWidth, videoHeight, Gravity.CENTER);
    }

    private void layoutSplashTexture() {
        if (splashOverlay == null || splashTexture == null) return;
        int width = splashOverlay.getWidth();
        int height = splashOverlay.getHeight();
        if (width <= 0 || height <= 0) return;
        splashTexture.setLayoutParams(splashVideoParams(width, height));
    }

    private void startSplashPlayer(SurfaceTexture surfaceTexture) {
        if (splashOverlay == null) return;
        releaseSplashPlayer();
        try {
            MediaPlayer player = MediaPlayer.create(this, R.raw.splash);
            if (player == null) {
                hideSplash();
                return;
            }
            splashSurface = new Surface(surfaceTexture);
            player.setSurface(splashSurface);
            player.setVolume(0f, 0f);
            player.setLooping(false);
            player.setOnCompletionListener(mp -> hideSplash());
            player.setOnErrorListener((mp, what, extra) -> {
                splashOverlay.post(this::hideSplash);
                return true;
            });
            splashPlayer = player;
            splashPaused = false;
            player.start();
        } catch (Exception error) {
            hideSplash();
        }
    }

    private void releaseSplashPlayer() {
        splashPaused = false;
        if (splashPlayer != null) {
            try {
                if (splashPlayer.isPlaying()) splashPlayer.stop();
            } catch (Exception ignored) {
            }
            try {
                splashPlayer.release();
            } catch (Exception ignored) {
            }
            splashPlayer = null;
        }
        if (splashSurface != null) {
            try {
                splashSurface.release();
            } catch (Exception ignored) {
            }
            splashSurface = null;
        }
    }

    private void hideSplash() {
        FrameLayout overlay = splashOverlay;
        if (overlay == null) return;
        if (splashTexture != null) splashTexture.setSurfaceTextureListener(null);
        releaseSplashPlayer();
        if (overlay.getParent() instanceof ViewGroup) {
            ((ViewGroup) overlay.getParent()).removeView(overlay);
        }
        splashOverlay = null;
        splashTexture = null;
        getWindow().setStatusBarColor(Color.rgb(246, 248, 251));
        if (!isFinishing() && webView != null) maybeCheckForUpdatesOnResume();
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
        public void openSettings() {
            runOnUiThread(MainActivity.this::openSettingsDialog);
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
        if (splashPlayer != null) {
            try {
                if (splashPlayer.isPlaying()) {
                    splashPlayer.pause();
                    splashPaused = true;
                }
            } catch (Exception ignored) {
            }
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
        if (splashPlayer != null && splashPaused) {
            try {
                splashPlayer.start();
                splashPaused = false;
            } catch (Exception ignored) {
            }
        }
        if (pendingInstallFile != null && canRequestPackageInstalls()) {
            File file = pendingInstallFile;
            pendingInstallFile = null;
            installApk(file);
        }
        maybeCheckForUpdatesOnResume();
    }

    @Override
    public void onBackPressed() {
        if (splashOverlay != null) {
            hideSplash();
            return;
        }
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
        if (splashTexture != null) splashTexture.setSurfaceTextureListener(null);
        releaseSplashPlayer();
        splashOverlay = null;
        splashTexture = null;
        if (webView != null) {
            webView.loadUrl("about:blank");
            webView.removeJavascriptInterface("ChanyijuAndroid");
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
