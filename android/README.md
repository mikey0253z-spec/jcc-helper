# 铲奕局 Android App

一个轻量的 Android WebView 客户端，直接加载 `https://jcc.syuii.com/`。App 不内置页面代码，站内更新即时生效。

- 应用名：铲奕局
- 包名：`com.syuii.chanyiju`
- 当前版本：1.0.0（versionCode 1）
- 最低系统：Android 8.0（API 26）
- 目标系统：Android 14（API 34）

## 行为

- 返回键优先网页后退；无历史时退出 App。
- `jcc.syuii.com` 及其子域名在 App 内打开，其余链接（官网资料、公告原文等）交给系统浏览器。
- 支持网页登录、Cookie、收藏、推荐、图鉴等全部站点功能。
- 分享图等 blob 下载通过 JS Bridge 保存：Android 10+ 保存到「下载/Chanyiju」，较旧系统保存到应用下载目录。
- 未接入推送、原生分享与文件选择；WebView 不支持的系统能力由页面自行提示。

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

## 发布站内下载

1. 修改 `app/build.gradle` 的 `versionCode` / `versionName`；
2. 构建后把 APK 复制到 `public/downloads/chanyiju-android-<version>.apk`；
3. 更新 `src/components/app-shell.tsx`、`src/components/me-extras.tsx` 中的下载链接；
4. 提交并部署。

当前站内直链：`/downloads/chanyiju-android-1.0.0.apk`。
