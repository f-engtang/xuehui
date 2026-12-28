package com.xuehui.app;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.net.Uri;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.security.MessageDigest;

/**
 * 应用内更新所需的本地存储与元信息工具：版本号、下载目录、content:// 地址、SHA-256、更新源地址。
 */
final class ApkStore {
    static final String AUTHORITY = "com.xuehui.app.apkprovider";
    static final String DEFAULT_FEED_URL = "https://wbapp-vy9jisdqbxb8bh6nv4y8sl.app.workbuddy.cc/updates/latest.json?sharecode=CY6ELAJIZL";
    private static final String APK_SUBDIR = "apk";

    private ApkStore() {}

    static String appVersion(Context ctx) {
        try {
            PackageInfo info = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            return info.versionName == null ? "1.0.0" : info.versionName;
        } catch (Exception e) {
            return "1.0.0";
        }
    }

    /** 更新包下载目录：优先应用专属外部目录（无需存储权限），不可用时退回内部目录。 */
    static File dir(Context ctx) {
        File base = ctx.getExternalFilesDir(null);
        if (base == null) base = ctx.getFilesDir();
        File dir = new File(base, APK_SUBDIR);
        if (!dir.exists()) dir.mkdirs();
        return dir;
    }

    static Uri uriFor(File file) {
        return new Uri.Builder()
                .scheme("content")
                .authority(AUTHORITY)
                .appendPath(APK_SUBDIR)
                .appendPath(file.getName())
                .build();
    }

    /** 把 content:// 地址还原为下载目录内的 APK 文件，拒绝任何路径穿越。 */
    static File resolve(Context ctx, Uri uri) {
        if (uri == null) return null;
        String name = uri.getLastPathSegment();
        if (name == null || name.isEmpty()) return null;
        if (name.contains("/") || name.contains("\\") || name.contains("..")) return null;
        if (!name.endsWith(".apk")) return null;
        return new File(dir(ctx), name);
    }

    static String sha256(File file) {
        try (InputStream in = new FileInputStream(file)) {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] buf = new byte[64 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
            return hex(md.digest());
        } catch (Exception e) {
            return "";
        }
    }

    static String hex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(Character.forDigit((b >> 4) & 0xF, 16));
            sb.append(Character.forDigit(b & 0xF, 16));
        }
        return sb.toString();
    }

    /** 更新源地址来自随应用打包的 assets/www/update-config.json，可在发布前统一修改。 */
    static String feedUrl(Context ctx) {
        try (InputStream in = ctx.getAssets().open("www/update-config.json")) {
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
            JSONObject obj = new JSONObject(new String(bos.toByteArray(), "UTF-8"));
            String url = obj.optString("feedUrl", "").trim();
            if (!url.isEmpty()) return url;
        } catch (Exception ignored) {
            // 配置缺失时退回默认地址
        }
        return DEFAULT_FEED_URL;
    }
}
