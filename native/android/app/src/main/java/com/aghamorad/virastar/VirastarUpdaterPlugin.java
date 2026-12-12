package com.aghamorad.virastar;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/**
 * Native 1-click in-app APK updater for Virastar Android (75-Year-Old Rule).
 * Downloads the release APK inside the app, optionally verifies SHA-256 against
 * SHA256SUMS.txt, and launches Android's native Package Installer via FileProvider.
 */
@CapacitorPlugin(name = "VirastarUpdater")
public class VirastarUpdaterPlugin extends Plugin {

    private static boolean isAllowedReleaseUrl(String raw) {
        if (raw == null || raw.isEmpty()) return false;
        try {
            URL u = new URL(raw);
            if (!"https".equalsIgnoreCase(u.getProtocol())) return false;
            String host = u.getHost() == null ? "" : u.getHost().toLowerCase();
            if ("github.com".equals(host)) {
                return u.getPath() != null && u.getPath().startsWith("/aghamorad/virastar/releases/");
            }
            return host.equals("objects.githubusercontent.com")
                || host.equals("release-assets.githubusercontent.com");
        } catch (Exception e) {
            return false;
        }
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        final String apkUrl = call.getString("apkUrl", "");
        final String checksumsUrl = call.getString("checksumsUrl", "");
        final String assetName = call.getString("assetName", "virastar.apk");

        if (!isAllowedReleaseUrl(apkUrl)) {
            call.reject("آدرس فایل نصبی معتبر نیست (فقط انتشارهای رسمی ویراستار مجاز هستند).");
            return;
        }
        if (checksumsUrl != null && !checksumsUrl.isEmpty() && !isAllowedReleaseUrl(checksumsUrl)) {
            call.reject("آدرس فایل بررسی امنیتی معتبر نیست.");
            return;
        }

        new Thread(() -> {
            try {
                File updatesDir = new File(getContext().getCacheDir(), "updates");
                if (!updatesDir.exists()) {
                    updatesDir.mkdirs();
                }
                File apkFile = new File(updatesDir, "virastar-update.apk");
                downloadFile(apkUrl, apkFile);

                if (checksumsUrl != null && !checksumsUrl.isEmpty()) {
                    String sumsText = downloadText(checksumsUrl);
                    String expected = parseExpectedSha256(sumsText, assetName);
                    if (expected == null || expected.isEmpty()) {
                        apkFile.delete();
                        call.reject("فایل بررسی امنیتی SHA-256 دریافت نشد؛ نصب متوقف شد.");
                        return;
                    }
                    String actual = sha256Hex(apkFile);
                    if (!expected.equalsIgnoreCase(actual)) {
                        apkFile.delete();
                        call.reject("فایل دریافتی در بررسی امنیتی SHA-256 تأیید نشد و حذف شد.");
                        return;
                    }
                }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                        && !getContext().getPackageManager().canRequestPackageInstalls()) {
                    Intent permIntent = new Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getContext().getPackageName())
                    ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    try {
                        getContext().startActivity(permIntent);
                    } catch (ActivityNotFoundException ignored) {}
                    JSObject res = new JSObject();
                    res.put("ok", false);
                    res.put("needsPermission", true);
                    res.put("message", "لطفاً اجازهٔ «نصب از منابع ناشناس» را برای ویراستار روشن کنید و دوباره دکمهٔ به‌روزرسانی را بزنید.");
                    call.resolve(res);
                    return;
                }

                Uri contentUri = FileProvider.getUriForFile(
                    getContext(),
                    getContext().getPackageName() + ".fileprovider",
                    apkFile
                );
                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(contentUri, "application/vnd.android.package-archive");
                installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(installIntent);

                JSObject res = new JSObject();
                res.put("ok", true);
                res.put("message", "پنجرهٔ نصب نسخهٔ جدید ویراستار باز شد؛ برای تکمیل، «نصب / Update» را بزنید.");
                call.resolve(res);
            } catch (Exception e) {
                call.reject("دریافت یا نصب نسخهٔ جدید انجام نشد: " + (e.getMessage() != null ? e.getMessage() : "خطای شبکه"));
            }
        }).start();
    }

    private static void downloadFile(String urlStr, File dest) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
        conn.setInstanceFollowRedirects(true);
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(60000);
        conn.setRequestProperty("User-Agent", "Virastar-Android");
        int code = conn.getResponseCode();
        if (code < 200 || code >= 300) {
            throw new Exception("HTTP " + code);
        }
        try (InputStream in = conn.getInputStream(); FileOutputStream out = new FileOutputStream(dest)) {
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) != -1) {
                out.write(buf, 0, n);
            }
        } finally {
            conn.disconnect();
        }
    }

    private static String downloadText(String urlStr) {
        try {
            HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
            conn.setInstanceFollowRedirects(true);
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(15000);
            conn.setRequestProperty("User-Agent", "Virastar-Android");
            if (conn.getResponseCode() != 200) return "";
            try (InputStream in = conn.getInputStream()) {
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) != -1) bos.write(buf, 0, n);
                return new String(bos.toByteArray(), StandardCharsets.UTF_8);
            } finally {
                conn.disconnect();
            }
        } catch (Exception ignored) {
            return "";
        }
    }

    private static String parseExpectedSha256(String sumsText, String assetName) {
        if (sumsText == null || sumsText.isEmpty()) return null;
        for (String raw : sumsText.split("\\r?\\n")) {
            String[] parts = raw.trim().split("\\s+");
            if (parts.length < 2) continue;
            String hash = parts[0].trim().toLowerCase();
            String file = parts[parts.length - 1].trim().replace("*", "");
            if (hash.length() == 64 && (file.equalsIgnoreCase(assetName) || file.toLowerCase().endsWith("/" + assetName.toLowerCase()))) {
                return hash;
            }
        }
        return null;
    }

    private static String sha256Hex(File file) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (FileInputStream fis = new FileInputStream(file)) {
            byte[] buf = new byte[65536];
            int n;
            while ((n = fis.read(buf)) != -1) md.update(buf, 0, n);
        }
        StringBuilder sb = new StringBuilder();
        for (byte b : md.digest()) sb.append(String.format("%02x", b));
        return sb.toString();
    }
}
