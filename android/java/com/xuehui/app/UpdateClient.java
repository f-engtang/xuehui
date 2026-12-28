package com.xuehui.app;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.util.Log;

import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;

/**
 * 应用内一键更新：拉取更新清单 -> 下载 APK -> SHA-256 校验 -> 拉起系统安装器。
 * 所有方法都在后台线程被调用，不阻塞界面。
 */
final class UpdateClient {
    private static final String TAG = "XueHuiUpdate";
    private static final String PLATFORM = "android";
    private static final String APK_MIME = "application/vnd.android.package-archive";
    private static final int CONNECT_TIMEOUT = 8000;
    private static final int CHECK_READ_TIMEOUT = 10000;
    private static final int DOWNLOAD_READ_TIMEOUT = 30000;
    private static final int MAX_REDIRECTS = 5;

    interface Callback {
        void onEvent(JSONObject event);
        void onFinished();
    }

    /** 带用户可读文案的更新异常。 */
    private static final class UpdateException extends Exception {
        UpdateException(String message) {
            super(message);
        }
    }

    private UpdateClient() {}

    // ---------------------------------------------------------------- 检查更新

    static String checkForUpdate(Context ctx) {
        String current = ApkStore.appVersion(ctx);
        JSONObject out = new JSONObject();
        try {
            out.put("ok", false);
            out.put("currentVersion", current);
            out.put("hasUpdate", false);

            String feedUrl = ApkStore.feedUrl(ctx);
            if (feedUrl == null || feedUrl.isEmpty()) {
                out.put("error", "未配置更新源地址");
                return out.toString();
            }
            String sep = feedUrl.contains("?") ? "&" : "?";
            HttpURLConnection conn = openFollowing(feedUrl + sep + "t=" + System.currentTimeMillis(), CHECK_READ_TIMEOUT);
            String body;
            try {
                int code = conn.getResponseCode();
                if (code != 200) {
                    out.put("error", code == 404 ? "更新源尚未发布（未找到 latest.json）" : "更新源返回 " + code);
                    return out.toString();
                }
                body = readAll(conn.getInputStream(), 512 * 1024);
            } finally {
                conn.disconnect();
            }

            JSONObject feed;
            try {
                feed = new JSONObject(body);
            } catch (Exception e) {
                out.put("error", "更新清单格式不正确");
                return out.toString();
            }
            if (feed.optString("version", "").isEmpty() && feed.optJSONObject("platforms") == null) {
                out.put("error", "更新清单格式不正确");
                return out.toString();
            }

            JSONObject platforms = feed.optJSONObject("platforms");
            JSONObject p = platforms != null ? platforms.optJSONObject(PLATFORM) : null;
            if (p == null) p = new JSONObject();

            String version = pick(p, feed, "version");
            String url = pick(p, feed, "url");
            String sha = pick(p, feed, "sha256").toLowerCase(Locale.ROOT);
            String notes = pick(p, feed, "notes");
            String releaseDate = pick(p, feed, "releaseDate");
            long size = p.optLong("size", feed.optLong("size", 0));

            if (version.isEmpty() || url.isEmpty() || !sha.matches("[a-f0-9]{64}")) {
                out.put("error", "更新清单缺少安卓版本信息或校验值");
                return out.toString();
            }
            JSONObject info = new JSONObject();
            info.put("version", version);
            info.put("notes", notes);
            info.put("releaseDate", releaseDate);
            info.put("url", url);
            info.put("sha256", sha);
            info.put("size", size);

            out.put("ok", true);
            out.put("hasUpdate", compareVersions(version, current) > 0);
            out.put("info", info);
            return out.toString();
        } catch (Exception e) {
            try {
                out.put("error", describeNetworkError(e));
            } catch (Exception ignored) {
                // ignore
            }
            return out.toString();
        }
    }

    // ---------------------------------------------------------------- 下载并安装

    static void downloadAndInstall(Context ctx, String rawUrl, String rawSha, String rawVersion, long expectedSize, Callback cb) {
        File part = null;
        try {
            String url = rawUrl == null ? "" : rawUrl.trim();
            String sha = rawSha == null ? "" : rawSha.trim().toLowerCase(Locale.ROOT);
            String version = rawVersion == null ? "" : rawVersion.trim();
            if (!(url.startsWith("https://") || url.startsWith("http://"))
                    || !sha.matches("[a-f0-9]{64}")
                    || !version.matches("[0-9A-Za-z.+-]{1,32}")) {
                cb.onEvent(errorEvent("更新信息不合法，已取消更新"));
                return;
            }

            File dir = ApkStore.dir(ctx);
            if (!dir.exists() && !dir.mkdirs()) {
                cb.onEvent(errorEvent("无法创建下载目录，请检查存储空间"));
                return;
            }
            File target = new File(dir, "XueHui-android-" + version + ".apk");
            part = new File(dir, target.getName() + ".part");

            // 已下载且校验通过的安装包直接复用（例如上次卡在“允许安装未知应用”）
            boolean ready = target.isFile() && sha.equalsIgnoreCase(ApkStore.sha256(target));
            if (!ready) {
                cb.onEvent(progressEvent(0, expectedSize, "正在连接更新源…"));
                HttpURLConnection conn = openFollowing(url, DOWNLOAD_READ_TIMEOUT);
                try {
                    String actual = downloadBody(conn, part, expectedSize, cb);
                    cb.onEvent(simpleEvent("verifying", "正在校验安装包完整性…"));
                    if (!actual.equalsIgnoreCase(sha)) {
                        part.delete();
                        cb.onEvent(errorEvent("安装包校验失败（SHA-256 不一致），已取消更新"));
                        return;
                    }
                } finally {
                    conn.disconnect();
                }
                if (target.exists() && !target.delete()) {
                    part.delete();
                    cb.onEvent(errorEvent("无法写入更新包，请检查存储空间"));
                    return;
                }
                if (!part.renameTo(target)) {
                    part.delete();
                    cb.onEvent(errorEvent("无法保存更新包，请检查存储空间"));
                    return;
                }
            }

            // Android 8.0+ 需要用户授予“安装未知来源应用”权限
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !ctx.getPackageManager().canRequestPackageInstalls()) {
                cb.onEvent(errorEvent("请在系统设置中允许「学汇」安装未知来源应用，授权后返回本页再次点击「一键下载并安装」"));
                openInstallPermissionSettings(ctx);
                return;
            }

            Uri uri = ApkStore.uriFor(target);
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, APK_MIME);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            // 部分 ROM 的安装器需要显式授权
            ctx.grantUriPermission("com.android.packageinstaller", uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
            ctx.grantUriPermission("com.google.android.packageinstaller", uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
            try {
                ctx.startActivity(intent);
                cb.onEvent(simpleEvent("installing", "校验通过，已打开系统安装界面，请点击「安装」完成更新"));
            } catch (ActivityNotFoundException e) {
                cb.onEvent(errorEvent("未找到系统安装程序，无法自动安装"));
            }
        } catch (UpdateException e) {
            if (part != null) part.delete();
            cb.onEvent(errorEvent(e.getMessage()));
        } catch (Exception e) {
            if (part != null) part.delete();
            Log.w(TAG, "update failed", e);
            cb.onEvent(errorEvent(describeNetworkError(e)));
        } finally {
            cb.onFinished();
        }
    }

    /** 下载响应体到 .part 文件，返回实际内容的 SHA-256（小写十六进制）。 */
    private static String downloadBody(HttpURLConnection conn, File part, long expectedSize, Callback cb) throws IOException, UpdateException {
        int code = conn.getResponseCode();
        if (code != 200) throw new UpdateException("下载更新包失败（HTTP " + code + "）");
        long total = conn.getContentLengthLong();
        if (total <= 0) total = expectedSize;
        if (part.exists()) part.delete();

        MessageDigest md;
        try {
            md = MessageDigest.getInstance("SHA-256");
        } catch (Exception e) {
            throw new IOException("SHA-256 不可用");
        }
        long received = 0;
        long lastEmit = 0;
        try (InputStream in = new BufferedInputStream(conn.getInputStream(), 64 * 1024);
             FileOutputStream out = new FileOutputStream(part)) {
            byte[] buf = new byte[64 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                md.update(buf, 0, n);
                received += n;
                long now = System.currentTimeMillis();
                if (now - lastEmit >= 120) {
                    lastEmit = now;
                    cb.onEvent(progressEvent(received, total, null));
                }
            }
            out.flush();
        }
        if (total > 0 && received != total) throw new UpdateException("下载中断，请检查网络后重试");
        return ApkStore.hex(md.digest());
    }

    private static void openInstallPermissionSettings(Context ctx) {
        try {
            Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
            intent.setData(Uri.parse("package:" + ctx.getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        } catch (Exception e) {
            try {
                Intent fallback = new Intent(Settings.ACTION_SECURITY_SETTINGS);
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(fallback);
            } catch (Exception ignored) {
                // 无法打开设置页时只保留提示文案
            }
        }
    }

    // ---------------------------------------------------------------- HTTP 工具

    private static HttpURLConnection openFollowing(String url, int readTimeout) throws IOException {
        String current = url;
        for (int i = 0; i <= MAX_REDIRECTS; i++) {
            HttpURLConnection conn = (HttpURLConnection) new URL(current).openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(CONNECT_TIMEOUT);
            conn.setReadTimeout(readTimeout);
            conn.setRequestMethod("GET");
            conn.setRequestProperty("User-Agent", "XueHui-Android");
            conn.setRequestProperty("Accept", "*/*");
            conn.setRequestProperty("Cache-Control", "no-cache");
            int code = conn.getResponseCode();
            if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                String location = conn.getHeaderField("Location");
                conn.disconnect();
                if (location == null || location.isEmpty()) throw new IOException("重定向地址缺失");
                current = new URL(new URL(current), location).toString();
                continue;
            }
            return conn;
        }
        throw new IOException("重定向次数过多");
    }

    private static String readAll(InputStream in, int maxBytes) throws IOException {
        try (InputStream input = in) {
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = input.read(buf)) > 0) {
                bos.write(buf, 0, n);
                if (bos.size() > maxBytes) throw new IOException("响应内容过大");
            }
            return new String(bos.toByteArray(), "UTF-8");
        }
    }

    // ---------------------------------------------------------------- 杂项工具

    private static String pick(JSONObject platform, JSONObject feed, String key) {
        String v = platform.optString(key, "");
        if (v == null || v.isEmpty()) v = feed.optString(key, "");
        return v == null ? "" : v;
    }

    static int compareVersions(String a, String b) {
        int[] pa = parseVersion(a);
        int[] pb = parseVersion(b);
        int len = Math.max(pa.length, pb.length);
        for (int i = 0; i < len; i++) {
            int x = i < pa.length ? pa[i] : 0;
            int y = i < pb.length ? pb[i] : 0;
            if (x > y) return 1;
            if (x < y) return -1;
        }
        return 0;
    }

    private static int[] parseVersion(String v) {
        String s = v == null ? "" : v.replaceFirst("^[vV]", "");
        String[] parts = s.split("[.-]");
        int[] out = new int[parts.length];
        for (int i = 0; i < parts.length; i++) {
            try {
                out[i] = Integer.parseInt(parts[i].replaceAll("[^0-9]", ""));
            } catch (Exception e) {
                out[i] = 0;
            }
        }
        return out;
    }

    private static String describeNetworkError(Exception e) {
        String msg = e.getMessage() == null ? "" : e.getMessage();
        if (e instanceof java.net.SocketTimeoutException) return "连接更新源超时，请检查网络后重试";
        if (e instanceof java.net.UnknownHostException) return "无法连接更新源，请检查网络后重试";
        if (e instanceof java.net.MalformedURLException) return "更新源地址不合法";
        if (e instanceof javax.net.ssl.SSLException) return "安全连接失败，请检查系统时间或网络环境";
        if (e instanceof IOException) return "网络异常，更新已中断，请稍后重试";
        return "更新失败：" + (msg.isEmpty() ? e.getClass().getSimpleName() : msg);
    }

    private static JSONObject simpleEvent(String type, String message) {
        JSONObject o = new JSONObject();
        try {
            o.put("type", type);
            if (message != null) o.put("message", message);
        } catch (Exception ignored) {
            // ignore
        }
        return o;
    }

    private static JSONObject errorEvent(String message) {
        return simpleEvent("error", message);
    }

    private static JSONObject progressEvent(long received, long total, String message) {
        JSONObject o = new JSONObject();
        try {
            int percent = total > 0 ? (int) Math.min(100, Math.max(0, received * 100 / total)) : 0;
            o.put("type", "downloading");
            o.put("percent", percent);
            o.put("message", message != null ? message : ("正在下载更新包 " + percent + "%"));
        } catch (Exception ignored) {
            // ignore
        }
        return o;
    }
}
