package com.syuii.chanyiju;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.Dialog;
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
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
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
import android.view.Window;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.CompoundButton;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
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
    private static final String APP_UA_SUFFIX = " ChanyijuApp/1.0.4";
    private static final String UPDATE_MANIFEST_URL = "https://jcc.syuii.com/downloads/android-update.json";
    private static final String UPDATE_HOST = "jcc.syuii.com";
    private static final long UPDATE_CHECK_INTERVAL_MS = 10 * 60 * 1000L;
    private static final String PREFS_NAME = "chanyiju_app";
    private static final String PREF_LAST_UPDATE_CHECK = "last_update_check";
    private static final String PREF_SPLASH_ENABLED = "splash_enabled";
    private static final String PREF_BACK_TO_TOP_ENABLED = "back_to_top_enabled";
    private static final int COLOR_INK = Color.rgb(14, 27, 42);
    private static final int COLOR_INK_2 = Color.rgb(52, 70, 91);
    private static final int COLOR_MUTED = Color.rgb(107, 124, 144);
    private static final int COLOR_LINE = Color.rgb(228, 236, 243);
    private static final int COLOR_ACCENT = Color.rgb(15, 166, 151);
    private static final int COLOR_ACCENT_DARK = Color.rgb(8, 122, 114);
    private static final int COLOR_ACCENT_SOFT = Color.rgb(226, 248, 244);
    private static final int COLOR_SURFACE = Color.rgb(255, 255, 255);
    private static final int COLOR_SURFACE_2 = Color.rgb(246, 250, 252);

    private WebView webView;
    private ProgressBar progressBar;
    private String appUiJs;
    private String appThemeCss;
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
        root.setBackgroundColor(Color.rgb(243, 247, 250));

        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setBackgroundColor(Color.rgb(243, 247, 250));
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
        webView.setBackgroundColor(Color.rgb(243, 247, 250));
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
        String css = getAppThemeCss();
        if (!css.isEmpty()) {
            String cssJs = "(function(){var id='chanyiju-app-theme';"
                    + "var s=document.getElementById(id);"
                    + "if(!s){s=document.createElement('style');s.id=id;"
                    + "(document.head||document.documentElement).appendChild(s);}"
                    + "s.textContent=" + JSONObject.quote(css) + ";})();";
            view.evaluateJavascript(cssJs, null);
        }
        String js = getAppUiJs();
        if (js.isEmpty()) return;
        boolean backToTopEnabled = getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
                .getBoolean(PREF_BACK_TO_TOP_ENABLED, true);
        js = js.replace("__BACK_TO_TOP_ENABLED__", backToTopEnabled ? "true" : "false");
        view.evaluateJavascript(js, null);
    }

    private String getAppThemeCss() {
        if (appThemeCss == null) appThemeCss = readRawText(R.raw.app_theme);
        return appThemeCss;
    }

    private String getAppUiJs() {
        if (appUiJs == null) appUiJs = readRawText(R.raw.app_ui);
        return appUiJs;
    }

    private String readRawText(int resId) {
        try (InputStream in = getResources().openRawResource(resId);
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[4096];
            int count;
            while ((count = in.read(buffer)) > 0) out.write(buffer, 0, count);
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        } catch (Exception error) {
            return "";
        }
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

        Dialog dialog = showModernMessageDialog(
                getString(R.string.update_available_title),
                message.toString(),
                getString(R.string.update_now),
                () -> startUpdate(info),
                info.force ? null : getString(R.string.update_later),
                null,
                !info.force,
                () -> updateDialogShowing = false);
        if (dialog == null) updateDialogShowing = false;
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
            showModernMessageDialog(
                    getString(R.string.update_permission_title),
                    getString(R.string.update_permission_message),
                    getString(R.string.go_to_settings),
                    () -> {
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
                    },
                    getString(R.string.update_later),
                    () -> pendingInstallFile = null,
                    true,
                    null);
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
        final Dialog dialog = new Dialog(this);
        dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);

        FrameLayout outer = new FrameLayout(this);
        outer.setPadding(dp(12), dp(8), dp(12), dp(14));

        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(false);
        scroll.setVerticalScrollBarEnabled(false);
        outer.addView(scroll, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        LinearLayout sheet = new LinearLayout(this);
        sheet.setOrientation(LinearLayout.VERTICAL);
        sheet.setBackground(roundedBackground(COLOR_SURFACE, 28, COLOR_LINE));
        sheet.setPadding(dp(20), dp(10), dp(20), dp(18));
        sheet.setElevation(dp(20));
        scroll.addView(sheet, new ScrollView.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        View handle = new View(this);
        handle.setBackground(roundedBackground(Color.rgb(216, 227, 236), 3, 0));
        LinearLayout.LayoutParams handleParams = new LinearLayout.LayoutParams(dp(38), dp(4));
        handleParams.gravity = Gravity.CENTER_HORIZONTAL;
        handleParams.bottomMargin = dp(14);
        sheet.addView(handle, handleParams);

        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout titleColumn = new LinearLayout(this);
        titleColumn.setOrientation(LinearLayout.VERTICAL);
        titleColumn.addView(dialogText(getString(R.string.settings_title), 22f, COLOR_INK, true));
        TextView subtitle = dialogText(getString(R.string.settings_subtitle), 12f, COLOR_MUTED, false);
        LinearLayout.LayoutParams subtitleParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        subtitleParams.topMargin = dp(2);
        titleColumn.addView(subtitle, subtitleParams);
        header.addView(titleColumn, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        TextView closeButton = dialogText("×", 22f, COLOR_MUTED, false);
        closeButton.setGravity(Gravity.CENTER);
        closeButton.setContentDescription(getString(R.string.close));
        closeButton.setBackground(roundedBackground(Color.rgb(241, 245, 248), 18, 0));
        closeButton.setOnClickListener(v -> dialog.dismiss());
        header.addView(closeButton, new LinearLayout.LayoutParams(dp(36), dp(36)));
        LinearLayout.LayoutParams headerParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        headerParams.bottomMargin = dp(6);
        sheet.addView(header, headerParams);

        TextView prefsLabel = dialogText(getString(R.string.settings_preferences), 12f, COLOR_MUTED, true);
        prefsLabel.setLetterSpacing(0.06f);
        LinearLayout.LayoutParams sectionLabelParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        sectionLabelParams.topMargin = dp(14);
        sectionLabelParams.bottomMargin = dp(8);
        sheet.addView(prefsLabel, sectionLabelParams);

        LinearLayout prefCard = new LinearLayout(this);
        prefCard.setOrientation(LinearLayout.VERTICAL);
        prefCard.setBackground(roundedBackground(COLOR_SURFACE_2, 20, 0));
        prefCard.setPadding(dp(14), dp(2), dp(14), dp(2));

        CheckBox splashBox = createModernCheckBox(
                prefs.getBoolean(PREF_SPLASH_ENABLED, true),
                (buttonView, isChecked) -> prefs.edit().putBoolean(PREF_SPLASH_ENABLED, isChecked).apply());
        prefCard.addView(createToggleRow(
                        getString(R.string.setting_splash),
                        getString(R.string.setting_splash_desc),
                        splashBox),
                new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        addDialogDivider(prefCard);

        CheckBox topBox = createModernCheckBox(
                prefs.getBoolean(PREF_BACK_TO_TOP_ENABLED, true),
                (buttonView, isChecked) -> {
                    prefs.edit().putBoolean(PREF_BACK_TO_TOP_ENABLED, isChecked).apply();
                    applyBackToTopSetting(isChecked);
                });
        prefCard.addView(createToggleRow(
                        getString(R.string.setting_back_to_top),
                        getString(R.string.setting_back_to_top_desc),
                        topBox),
                new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        sheet.addView(prefCard, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        TextView versionLabel = dialogText(getString(R.string.settings_version_section), 12f, COLOR_MUTED, true);
        versionLabel.setLetterSpacing(0.06f);
        LinearLayout.LayoutParams versionLabelParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        versionLabelParams.topMargin = dp(16);
        versionLabelParams.bottomMargin = dp(8);
        sheet.addView(versionLabel, versionLabelParams);

        LinearLayout versionCard = new LinearLayout(this);
        versionCard.setOrientation(LinearLayout.VERTICAL);
        versionCard.setBackground(roundedBackground(COLOR_SURFACE_2, 20, 0));
        versionCard.setPadding(dp(16), dp(14), dp(16), dp(14));

        LinearLayout versionRow = new LinearLayout(this);
        versionRow.setOrientation(LinearLayout.HORIZONTAL);
        versionRow.setGravity(Gravity.CENTER_VERTICAL);
        versionRow.addView(dialogText(getString(R.string.setting_current_version), 14f, COLOR_INK_2, false),
                new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        TextView versionBadge = dialogText("v" + getInstalledVersionName(), 13f, COLOR_ACCENT_DARK, true);
        versionBadge.setBackground(roundedBackground(COLOR_ACCENT_SOFT, 999, 0));
        versionBadge.setPadding(dp(12), dp(5), dp(12), dp(5));
        versionRow.addView(versionBadge);
        versionCard.addView(versionRow, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        TextView statusView = dialogText(getString(R.string.update_checking), 13f, COLOR_MUTED, false);
        LinearLayout.LayoutParams statusParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        statusParams.topMargin = dp(10);
        versionCard.addView(statusView, statusParams);

        Button checkButton = new Button(this);
        checkButton.setText(R.string.update_check_button);
        checkButton.setAllCaps(false);
        checkButton.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        checkButton.setTextColor(COLOR_ACCENT_DARK);
        checkButton.setTypeface(Typeface.DEFAULT_BOLD);
        checkButton.setBackground(roundedBackground(COLOR_SURFACE, 14, Color.rgb(216, 230, 239)));
        checkButton.setStateListAnimator(null);
        checkButton.setOnClickListener(v -> checkForUpdatesFromSettings(statusView, true));
        LinearLayout.LayoutParams checkParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(44));
        checkParams.topMargin = dp(12);
        versionCard.addView(checkButton, checkParams);
        sheet.addView(versionCard, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        Button doneButton = new Button(this);
        doneButton.setText(R.string.done);
        doneButton.setAllCaps(false);
        doneButton.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        doneButton.setTextColor(Color.WHITE);
        doneButton.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable doneBackground = new GradientDrawable(
                GradientDrawable.Orientation.LEFT_RIGHT,
                new int[] { Color.rgb(18, 184, 166), Color.rgb(8, 124, 118) });
        doneBackground.setCornerRadius(dp(18));
        doneButton.setBackground(doneBackground);
        doneButton.setStateListAnimator(null);
        doneButton.setOnClickListener(v -> dialog.dismiss());
        LinearLayout.LayoutParams doneParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(52));
        doneParams.topMargin = dp(18);
        sheet.addView(doneButton, doneParams);

        dialog.setContentView(outer);
        dialog.setCanceledOnTouchOutside(true);
        dialog.setOnDismissListener(d -> settingsDialogShowing = false);
        Window window = dialog.getWindow();
        if (window != null) {
            window.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
            window.setGravity(Gravity.BOTTOM);
            WindowManager.LayoutParams windowParams = window.getAttributes();
            windowParams.width = ViewGroup.LayoutParams.MATCH_PARENT;
            windowParams.height = ViewGroup.LayoutParams.WRAP_CONTENT;
            windowParams.dimAmount = 0.48f;
            window.setAttributes(windowParams);
            window.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
        }
        dialog.show();
        if (window != null) {
            window.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        }
        checkForUpdatesFromSettings(statusView, false);
    }

    private Dialog showModernMessageDialog(
            String title,
            String message,
            String positiveText,
            Runnable positiveAction,
            String negativeText,
            Runnable negativeAction,
            boolean cancellable,
            Runnable onDismiss) {
        if (isFinishing()) return null;
        final Dialog dialog = new Dialog(this);
        dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);

        FrameLayout outer = new FrameLayout(this);
        outer.setPadding(dp(22), dp(22), dp(22), dp(22));
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setBackground(roundedBackground(COLOR_SURFACE, 28, COLOR_LINE));
        card.setPadding(dp(22), dp(22), dp(22), dp(20));
        card.setElevation(dp(20));
        outer.addView(card, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        card.addView(dialogText(title, 20f, COLOR_INK, true),
                new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        TextView messageView = dialogText(message, 14f, COLOR_INK_2, false);
        messageView.setLineSpacing(0, 1.25f);
        LinearLayout.LayoutParams messageParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        messageParams.topMargin = dp(10);
        card.addView(messageView, messageParams);

        LinearLayout buttons = new LinearLayout(this);
        buttons.setOrientation(LinearLayout.HORIZONTAL);
        buttons.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams buttonsParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        buttonsParams.topMargin = dp(18);
        card.addView(buttons, buttonsParams);

        if (negativeText != null && !negativeText.isEmpty()) {
            Button negativeButton = dialogButton(negativeText, false);
            LinearLayout.LayoutParams negativeParams = new LinearLayout.LayoutParams(0, dp(46), 1f);
            negativeParams.rightMargin = dp(10);
            buttons.addView(negativeButton, negativeParams);
            negativeButton.setOnClickListener(v -> {
                dialog.dismiss();
                if (negativeAction != null) negativeAction.run();
            });
        }

        Button positiveButton = dialogButton(positiveText, true);
        buttons.addView(positiveButton, new LinearLayout.LayoutParams(
                0, dp(46), 1f));
        positiveButton.setOnClickListener(v -> {
            dialog.dismiss();
            if (positiveAction != null) positiveAction.run();
        });

        dialog.setContentView(outer);
        dialog.setCancelable(cancellable);
        dialog.setCanceledOnTouchOutside(cancellable);
        if (onDismiss != null) dialog.setOnDismissListener(d -> onDismiss.run());
        Window window = dialog.getWindow();
        if (window != null) {
            window.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
            window.setGravity(Gravity.CENTER);
            WindowManager.LayoutParams params = window.getAttributes();
            params.width = ViewGroup.LayoutParams.MATCH_PARENT;
            params.height = ViewGroup.LayoutParams.WRAP_CONTENT;
            params.dimAmount = 0.48f;
            window.setAttributes(params);
            window.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
        }
        dialog.show();
        if (window != null) {
            window.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        }
        return dialog;
    }

    private Button dialogButton(String text, boolean primary) {
        Button button = new Button(this);
        button.setText(text);
        button.setAllCaps(false);
        button.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        button.setTypeface(Typeface.DEFAULT_BOLD);
        button.setGravity(Gravity.CENTER);
        button.setPadding(0, 0, 0, 0);
        button.setStateListAnimator(null);
        if (primary) {
            GradientDrawable background = new GradientDrawable(
                    GradientDrawable.Orientation.LEFT_RIGHT,
                    new int[] { Color.rgb(18, 184, 166), Color.rgb(8, 124, 118) });
            background.setCornerRadius(dp(23));
            button.setBackground(background);
            button.setTextColor(Color.WHITE);
        } else {
            button.setBackground(roundedBackground(COLOR_SURFACE, 23, Color.rgb(216, 230, 239)));
            button.setTextColor(COLOR_INK_2);
        }
        return button;
    }

    private TextView dialogText(String text, float sizeSp, int color, boolean bold) {
        TextView view = new TextView(this);
        view.setText(text);
        view.setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp);
        view.setTextColor(color);
        if (bold) view.setTypeface(Typeface.DEFAULT_BOLD);
        return view;
    }

    private GradientDrawable roundedBackground(int color, int radiusDp, int strokeColor) {
        GradientDrawable background = new GradientDrawable();
        background.setColor(color);
        background.setCornerRadius(dp(radiusDp));
        if (strokeColor != 0) background.setStroke(Math.max(1, dp(1)), strokeColor);
        return background;
    }

    private CheckBox createModernCheckBox(boolean checked, CompoundButton.OnCheckedChangeListener listener) {
        CheckBox box = new CheckBox(this);
        box.setButtonDrawable(getDrawable(R.drawable.app_toggle));
        box.setBackground(null);
        box.setText("");
        box.setPadding(0, 0, 0, 0);
        box.setMinWidth(0);
        box.setMinHeight(0);
        box.setGravity(Gravity.CENTER);
        box.setChecked(checked);
        box.setOnCheckedChangeListener(listener);
        box.setLayoutParams(new LinearLayout.LayoutParams(dp(46), dp(28)));
        return box;
    }

    private LinearLayout createToggleRow(String title, String description, CheckBox toggle) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setMinimumHeight(dp(66));
        row.setPadding(0, dp(12), 0, dp(12));

        LinearLayout texts = new LinearLayout(this);
        texts.setOrientation(LinearLayout.VERTICAL);
        texts.addView(dialogText(title, 15f, COLOR_INK, true));
        TextView descriptionView = dialogText(description, 12f, COLOR_MUTED, false);
        LinearLayout.LayoutParams descriptionParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        descriptionParams.topMargin = dp(2);
        texts.addView(descriptionView, descriptionParams);
        row.addView(texts, new LinearLayout.LayoutParams(
                0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        row.addView(toggle);
        row.setOnClickListener(v -> toggle.toggle());
        return row;
    }

    private void addDialogDivider(LinearLayout parent) {
        View divider = new View(this);
        divider.setBackgroundColor(COLOR_LINE);
        parent.addView(divider, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, dp(1))));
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
        getWindow().setStatusBarColor(Color.rgb(243, 247, 250));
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
