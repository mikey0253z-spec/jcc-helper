# 铲奕局 Android App

一个轻量的 Android WebView 客户端，直接加载 `https://jcc.syuii.com/`。App 不内置页面代码，站内更新即时生效。

- 应用名：铲奕局
- 包名：`com.syuii.chanyiju`
- 当前版本：1.0.4（versionCode 5）
- 最低系统：Android 8.0（API 26）
- 目标系统：Android 14（API 34）

## 行为

- 返回键优先网页后退；无历史时退出 App。
- `jcc.syuii.com` 及其子域名在 App 内打开，其余链接（官网资料、公告原文等）交给系统浏览器。
- 支持网页登录、Cookie、收藏、推荐、图鉴等全部站点功能。
- 启动时播放开屏动画（`res/raw/splash.mp4`，静音，1.92 秒，16:9 居中显示在渐变背景上，可点击跳过）。
- WebView 内注入 App 专属悬浮按钮：右下角设置按钮；向下滚动超过 320px 后显示「顶部」按钮。
- App 专属现代主题：`res/raw/app_theme.css` 只注入 WebView，不修改公开网站；采用薄荷青配色、渐变圆角按钮、圆角卡片、玻璃底栏，支持浅色/深色主题。
- 设置弹窗：原生底部卡片样式，开屏动画开关（下次启动生效）、返回顶部按钮开关、当前版本与更新状态、检查更新；更新弹窗与安装权限弹窗也采用同一套现代样式。
- 分享图等 blob 下载通过 JS Bridge 保存：Android 10+ 保存到「下载/Chanyiju」，较旧系统保存到应用下载目录。
- App 内通过 User-Agent 后缀 `ChanyijuApp/` 识别；网页端 `TooltipLayer` 对 App 关闭 `hero:` 轻触提示，网页端行为不变。
- 未接入推送、原生分享与文件选择；WebView 不支持的系统能力由页面自行提示。

## 在线更新

- App 每次冷启动后（包括开屏动画结束或跳过后）立即读取 `https://jcc.syuii.com/downloads/android-update.json`，不受 10 分钟节流限制；后续从后台回到前台保持 10 分钟节流。
- 设置弹窗中的“检查更新”可随时手动触发，并显示当前版本与更新状态。
- 清单中的 `versionCode` 大于已安装版本时弹窗显示新版本说明；用户确认后通过 `DownloadManager` 下载 APK，校验 SHA-256 后调起系统安装器。
- 首次安装更新需要用户在系统设置中允许 App 安装未知应用（Android 8+）；安装确认无法静默跳过。
- 清单格式：

```json
{
  "versionCode": 2,
  "versionName": "1.0.1",
  "apkUrl": "https://jcc.syuii.com/downloads/chanyiju-android-latest.apk",
  "sha256": "更新包 SHA-256（小写十六进制）",
  "size": 0,
  "notes": "更新说明",
  "force": false
}
```

- `apkUrl` 必须是 `https://jcc.syuii.com/...`；否则 App 会忽略该清单。

## 构建

要求：

- JDK 17
- Android SDK：`platforms;android-34`、`build-tools;34.0.0`
- Gradle 8.9（首次构建会下载 Android Gradle Plugin 依赖）

在 `android/local.properties` 指定 SDK（该文件不提交）：

```properties
sdk.dir=C:/Android/Sdk
```

在 `android/keystore.properties` 指定发布签名（该文件不提交）：

```properties
storeFile=C:/path/to/chanyiju-release.jks
storePassword=...
keyAlias=chanyiju
keyPassword=...
```

生成签名（首次）：

```bash
keytool -genkeypair -keystore chanyiju-release.jks -alias chanyiju \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -dname "CN=Chanyiju, OU=Android, O=Chanyiju, L=Changsha, ST=Hunan, C=CN"
```

构建：

```bash
./gradlew assembleRelease
# Windows PowerShell:
.\gradlew.bat assembleRelease
```

产物：`app/build/outputs/apk/release/app-release.apk`。

Gradle wrapper 默认从腾讯云镜像下载 Gradle 8.9（`gradle/wrapper/gradle-wrapper.properties`），如镜像不可用可改回官方地址。

Windows 下项目路径带中文时，`gradle.properties` 已设置 `android.overridePathCheck=true`；若本机工具链仍报路径问题，把 `android/` 复制到纯英文路径再构建即可。

**签名密钥必须长期备份**，以后升级同一个 App 必须使用同一把 keystore，否则已安装用户无法覆盖安装。

## 发布站内下载与在线更新

1. 修改 `app/build.gradle` 的 `versionCode` / `versionName`；
2. 构建后把 APK 复制为 `public/downloads/chanyiju-android-<version>.apk`，同时覆盖 `public/downloads/chanyiju-android-latest.apk`；
3. 更新 `public/downloads/android-update.json` 的 `versionCode`、`versionName`、`apkUrl`、`sha256`、`size`、`notes`、`force`；
4. 提交并部署。站内入口固定指向 latest 地址，无需逐版本修改页面。

当前站内直链：`/downloads/chanyiju-android-latest.apk`。
