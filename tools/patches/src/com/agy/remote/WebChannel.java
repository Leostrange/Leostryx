package com.agy.remote;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.util.Base64;
import android.webkit.MimeTypeMap;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebView;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.lang.ref.WeakReference;
import java.net.URLDecoder;
import java.util.Locale;
import java.util.Map;
import java.util.WeakHashMap;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import org.json.JSONObject;

public final class WebChannel {
    private static final Map<WebView, WebMessagePort> PORTS = new WeakHashMap<>();
    private static final ThreadPoolExecutor EXECUTOR = new ThreadPoolExecutor(2, 2, 20, TimeUnit.SECONDS, new ArrayBlockingQueue<>(4));
    private static volatile WeakReference<WebView> ACTIVE_VIEW;
    private static volatile boolean NET_CALLBACK_REGISTERED;

    private WebChannel() {
    }

    public static void ready(final WebView webView, String url) {
        if (webView == null || url == null) {
            return;
        }
        Uri uri = Uri.parse(url);
        String scheme = uri.getScheme();
        if ((!"https".equals(scheme) && !"http".equals(scheme))
                || !"127.0.0.1".equals(uri.getHost())
                || uri.getPort() < 1
                || uri.getUserInfo() != null) {
            return;
        }
        ACTIVE_VIEW = new WeakReference<>(webView);
        registerNetworkCallback(webView.getContext());
        syncNetwork(webView);
        WebMessagePort old = PORTS.remove(webView);
        if (old != null) {
            try {
                old.close();
            } catch (Throwable ignored) {
            }
        }
        WebMessagePort[] pair = webView.createWebMessageChannel();
        final WebMessagePort localPort = pair[0];
        PORTS.put(webView, localPort);
        localPort.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            @Override
            public void onMessage(WebMessagePort port, WebMessage message) {
                String data = message.getData();
                if (data == null || data.length() > 64000) {
                    return;
                }
                try {
                    final JSONObject req = new JSONObject(data);
                    final String id = req.getString("id");
                    if (!id.matches("[a-f0-9]{32}")) {
                        return;
                    }
                    try {
                        EXECUTOR.execute(new Runnable() {
                            @Override
                            public void run() {
                                JSONObject resp;
                                try {
                                    String op = req.getString("operation");
                                    if ("net.status".equals(op)) {
                                        boolean online = isNetworkConnected(webView.getContext());
                                        syncNetwork(webView);
                                        resp = new JSONObject().put("id", id).put("online", online);
                                    } else if ("notice.post".equals(op)) {
                                        boolean posted = postNotice(webView.getContext(), req);
                                        resp = new JSONObject().put("id", id).put("ok", posted).put("posted", posted);
                                    } else if ("file.open".equals(op)) {
                                        resp = openFileNative(webView.getContext(), req).put("id", id);
                                    } else if ("file.read".equals(op)) {
                                        resp = readFileNative(webView.getContext(), req).put("id", id);
                                    } else if ("file.readBase64".equals(op)) {
                                        resp = readFileBase64Native(webView.getContext(), req).put("id", id);
                                    } else {
                                        resp = (op.startsWith("local.")
                                            ? LocalAccount.run(webView.getContext(), req)
                                            : SshJobs.run(req)).put("id", id);
                                    }
                                } catch (Exception e) {
                                    String msg = ((e instanceof IllegalArgumentException) || (e instanceof IllegalStateException))
                                        ? e.getMessage() : null;
                                    if (msg == null || !msg.matches("[A-Z0-9_]{3,50}")) {
                                        msg = "SSH_REQUEST_FAILED";
                                    }
                                    try {
                                        resp = new JSONObject().put("id", id).put("error", msg);
                                    } catch (Exception ignored) {
                                        return;
                                    }
                                }
                                reply(webView, localPort, resp.toString());
                            }
                        });
                    } catch (RejectedExecutionException e) {
                        reply(webView, localPort, new JSONObject().put("id", id).put("error", "SSH_BUSY").toString());
                    }
                } catch (Exception ignored) {
                }
            }
        });
        webView.postWebMessage(
            new WebMessage("leostryx-ssh-v1", new WebMessagePort[]{pair[1]}),
            Uri.parse(scheme + "://127.0.0.1:" + uri.getPort())
        );
    }

    private static boolean isNetworkConnected(Context ctx) {
        if (ctx == null) {
            return true;
        }
        try {
            ConnectivityManager cm = (ConnectivityManager) ctx.getApplicationContext()
                    .getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) {
                return true;
            }
            if (Build.VERSION.SDK_INT >= 23) {
                Network active = cm.getActiveNetwork();
                if (active != null) {
                    NetworkCapabilities caps = cm.getNetworkCapabilities(active);
                    if (caps != null && (caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                            || caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)
                            || caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                            || caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)
                            || caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET))) {
                        return true;
                    }
                }
            }
            NetworkInfo info = cm.getActiveNetworkInfo();
            return info != null && info.isConnected();
        } catch (Throwable ignored) {
            return true;
        }
    }

    private static synchronized void registerNetworkCallback(Context ctx) {
        if (NET_CALLBACK_REGISTERED || ctx == null || Build.VERSION.SDK_INT < 24) {
            return;
        }
        try {
            ConnectivityManager cm = (ConnectivityManager) ctx.getApplicationContext()
                    .getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) {
                return;
            }
            cm.registerDefaultNetworkCallback(new ConnectivityManager.NetworkCallback() {
                @Override
                public void onAvailable(Network network) {
                    syncActiveNetwork();
                }

                @Override
                public void onCapabilitiesChanged(Network network, NetworkCapabilities caps) {
                    syncActiveNetwork();
                }

                @Override
                public void onLost(Network network) {
                    syncActiveNetwork();
                }
            });
            NET_CALLBACK_REGISTERED = true;
        } catch (Throwable ignored) {
        }
    }

    private static void syncActiveNetwork() {
        WeakReference<WebView> ref = ACTIVE_VIEW;
        WebView view = ref != null ? ref.get() : null;
        if (view != null) {
            syncNetwork(view);
        }
    }

    private static void syncNetwork(final WebView webView) {
        if (webView == null) {
            return;
        }
        final Context ctx = webView.getContext();
        webView.post(new Runnable() {
            @Override
            public void run() {
                boolean online = isNetworkConnected(ctx);
                try {
                    webView.setNetworkAvailable(online);
                } catch (Throwable ignored) {
                }
                try {
                    webView.evaluateJavascript(
                        "(function(){window.__agyNativeOnline=" + online
                            + ";try{window.dispatchEvent(new CustomEvent('agy:net-state',{detail:{online:"
                            + online + "}}));}catch(e){}})();",
                        null
                    );
                } catch (Throwable ignored) {
                }
            }
        });
    }

    private static boolean postNotice(Context context, JSONObject req) {
        if (context == null || req == null) {
            return false;
        }
        try {
            Context appCtx = context.getApplicationContext() != null ? context.getApplicationContext() : context;
            NotificationManager nm = (NotificationManager) appCtx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) {
                return false;
            }
            if (Build.VERSION.SDK_INT >= 24 && !nm.areNotificationsEnabled()) {
                return false;
            }
            String title = req.optString("title", "Leostryx");
            String body = req.optString("body", "");
            String tag = req.optString("tag", "agy_dev_notice");
            String url = req.optString("url", "");
            String level = req.optString("level", "info");
            if (title.length() > 140) title = title.substring(0, 140);
            if (body.length() > 1000) body = body.substring(0, 1000);
            if (tag.length() > 80) tag = tag.substring(0, 80);

            String channelId = "critical".equals(level) ? "leostryx_dev_notice_critical" : "leostryx_dev_notice";
            if (Build.VERSION.SDK_INT >= 26) {
                int importance = "critical".equals(level)
                    ? NotificationManager.IMPORTANCE_HIGH
                    : NotificationManager.IMPORTANCE_DEFAULT;
                NotificationChannel ch = new NotificationChannel(
                    channelId,
                    "critical".equals(level) ? "Leostryx Critical Notices" : "Leostryx Notices",
                    importance
                );
                ch.setDescription("Developer announcements and critical bug alerts");
                nm.createNotificationChannel(ch);
            }

            Intent intent = null;
            if (url != null && (url.startsWith("https://") || url.startsWith("http://"))) {
                intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            } else {
                intent = appCtx.getPackageManager().getLaunchIntentForPackage(appCtx.getPackageName());
                if (intent != null) {
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                }
            }
            PendingIntent pi = null;
            if (intent != null) {
                int flags = PendingIntent.FLAG_UPDATE_CURRENT;
                if (Build.VERSION.SDK_INT >= 23) {
                    flags |= PendingIntent.FLAG_IMMUTABLE;
                }
                pi = PendingIntent.getActivity(appCtx, tag.hashCode(), intent, flags);
            }

            int smallIcon = appCtx.getApplicationInfo().icon;
            if (smallIcon == 0) {
                smallIcon = android.R.drawable.ic_dialog_info;
            }
            Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(appCtx, channelId)
                : new Notification.Builder(appCtx);
            b.setSmallIcon(smallIcon)
             .setContentTitle(title)
             .setContentText(body)
             .setAutoCancel(true);
            if (!body.isEmpty()) {
                b.setStyle(new Notification.BigTextStyle().bigText(body));
            }
            if (pi != null) {
                b.setContentIntent(pi);
            }
            if ("critical".equals(level) && Build.VERSION.SDK_INT >= 16) {
                b.setPriority(Notification.PRIORITY_HIGH);
            }
            nm.notify(tag, 0, b.build());
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }

    private static File resolveLocalFile(Context context, String rawPath, String projectHint) {
        if (context == null || rawPath == null) {
            return null;
        }
        String p = rawPath.trim();
        if (p.isEmpty()) {
            return null;
        }
        if (p.regionMatches(true, 0, "file://", 0, 7)) {
            p = p.substring(7);
            if (p.regionMatches(true, 0, "localhost/", 0, 10)) {
                p = p.substring(9);
            }
            int q = p.indexOf('?');
            if (q >= 0) p = p.substring(0, q);
            int h = p.indexOf('#');
            if (h >= 0) p = p.substring(0, h);
            try {
                p = URLDecoder.decode(p.replace("+", "%2B"), "UTF-8");
            } catch (Throwable ignored) {
            }
            if (!p.startsWith("/")) {
                p = "/" + p;
            }
        } else if (p.indexOf('%') >= 0) {
            try {
                p = URLDecoder.decode(p.replace("+", "%2B"), "UTF-8");
            } catch (Throwable ignored) {
            }
        }
        if (p.startsWith("/sdcard/")) {
            p = "/storage/emulated/0/" + p.substring(8);
        } else if ("/sdcard".equals(p)) {
            p = "/storage/emulated/0";
        }

        File candidate = null;
        if (p.startsWith("/")) {
            File direct = new File(p);
            if (direct.exists()) {
                candidate = direct;
            }
        }
        if (candidate == null) {
            String rel = p;
            while (rel.startsWith("/") || rel.startsWith("./")) {
                rel = rel.startsWith("./") ? rel.substring(2) : rel.substring(1);
            }
            String baseName = new File(rel).getName();
            Context appCtx = context.getApplicationContext() != null ? context.getApplicationContext() : context;
            File filesDir = appCtx.getFilesDir();
            String extRoot = Environment.getExternalStorageDirectory() != null
                ? Environment.getExternalStorageDirectory().getAbsolutePath()
                : "/storage/emulated/0";
            String[] roots = new String[] {
                projectHint != null ? projectHint.trim() : "",
                (projectHint != null && !projectHint.trim().isEmpty()) ? new File(projectHint.trim()).getParent() : "",
                extRoot + "/Leostryx Projects/Leostryx-repo",
                extRoot + "/Leostryx Projects",
                extRoot + "/Documents",
                extRoot + "/Download",
                extRoot,
                filesDir != null ? filesDir.getAbsolutePath() : "",
                filesDir != null ? new File(filesDir, "brain").getAbsolutePath() : ""
            };
            for (int i = 0; i < roots.length && candidate == null; i++) {
                String r = roots[i];
                if (r == null || r.isEmpty()) continue;
                File rDir = new File(r);
                if (!rDir.isDirectory()) continue;
                File c1 = new File(rDir, rel);
                if (c1.exists()) {
                    candidate = c1;
                    break;
                }
                if (baseName != null && !baseName.isEmpty() && !baseName.equals(rel)) {
                    File c2 = new File(rDir, baseName);
                    if (c2.exists()) {
                        candidate = c2;
                        break;
                    }
                }
            }
        }
        if (candidate == null || !candidate.exists()) {
            return null;
        }
        try {
            File canon = candidate.getCanonicalFile();
            Context appCtx = context.getApplicationContext() != null ? context.getApplicationContext() : context;
            File[] allowed = new File[] {
                appCtx.getFilesDir(),
                appCtx.getCacheDir(),
                (appCtx.getApplicationInfo() != null && appCtx.getApplicationInfo().dataDir != null)
                    ? new File(appCtx.getApplicationInfo().dataDir) : null,
                Environment.getExternalStorageDirectory(),
                appCtx.getExternalFilesDir(null),
                appCtx.getExternalCacheDir()
            };
            String canonPath = canon.getPath();
            for (int i = 0; i < allowed.length; i++) {
                if (allowed[i] == null) continue;
                String rootPath = allowed[i].getCanonicalPath();
                if (canonPath.equals(rootPath) || canonPath.startsWith(rootPath + File.separator)) {
                    return canon;
                }
            }
        } catch (Throwable ignored) {
        }
        return null;
    }

    private static String guessMimeType(File file) {
        if (file == null) return "*/*";
        if (file.isDirectory()) return "vnd.android.document/directory";
        String name = file.getName();
        int dot = name.lastIndexOf('.');
        String ext = dot >= 0 ? name.substring(dot + 1).toLowerCase(Locale.US) : "";
        if ("apk".equals(ext)) return "application/vnd.android.package-archive";
        if ("pdf".equals(ext)) return "application/pdf";
        if ("doc".equals(ext)) return "application/msword";
        if ("docx".equals(ext)) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        if ("xls".equals(ext)) return "application/vnd.ms-excel";
        if ("xlsx".equals(ext)) return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        if ("ppt".equals(ext)) return "application/vnd.ms-powerpoint";
        if ("pptx".equals(ext)) return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
        if ("odt".equals(ext)) return "application/vnd.oasis.opendocument.text";
        if ("rtf".equals(ext)) return "application/rtf";
        if ("epub".equals(ext)) return "application/epub+zip";
        if ("fb2".equals(ext)) return "application/x-fictionbook+xml";
        if ("zip".equals(ext)) return "application/zip";
        if ("7z".equals(ext)) return "application/x-7z-compressed";
        if ("rar".equals(ext)) return "application/vnd.rar";
        if ("tar".equals(ext)) return "application/x-tar";
        if ("gz".equals(ext) || "tgz".equals(ext)) return "application/gzip";
        if ("png".equals(ext)) return "image/png";
        if ("jpg".equals(ext) || "jpeg".equals(ext)) return "image/jpeg";
        if ("webp".equals(ext)) return "image/webp";
        if ("gif".equals(ext)) return "image/gif";
        if ("svg".equals(ext)) return "image/svg+xml";
        if ("bmp".equals(ext)) return "image/bmp";
        if ("mp4".equals(ext) || "m4v".equals(ext)) return "video/mp4";
        if ("mkv".equals(ext)) return "video/x-matroska";
        if ("webm".equals(ext)) return "video/webm";
        if ("mov".equals(ext)) return "video/quicktime";
        if ("avi".equals(ext)) return "video/x-msvideo";
        if ("3gp".equals(ext)) return "video/3gpp";
        if ("mp3".equals(ext)) return "audio/mpeg";
        if ("wav".equals(ext)) return "audio/wav";
        if ("ogg".equals(ext)) return "audio/ogg";
        if ("m4a".equals(ext)) return "audio/mp4";
        if ("flac".equals(ext)) return "audio/flac";
        if ("html".equals(ext) || "htm".equals(ext)) return "text/html";
        if ("csv".equals(ext)) return "text/csv";
        if ("txt".equals(ext) || "md".equals(ext) || "log".equals(ext) || "json".equals(ext)
                || "xml".equals(ext) || "yaml".equals(ext) || "yml".equals(ext) || "toml".equals(ext)
                || "ini".equals(ext) || "js".equals(ext) || "mjs".equals(ext) || "cjs".equals(ext)
                || "ts".equals(ext) || "tsx".equals(ext) || "jsx".equals(ext) || "css".equals(ext)
                || "py".equals(ext) || "sh".equals(ext) || "kt".equals(ext) || "kts".equals(ext)
                || "java".equals(ext) || "gradle".equals(ext) || "rs".equals(ext) || "go".equals(ext)
                || "dart".equals(ext) || "c".equals(ext) || "cc".equals(ext) || "cpp".equals(ext)
                || "h".equals(ext) || "hpp".equals(ext) || "sql".equals(ext) || "smali".equals(ext)) {
            return "text/plain";
        }
        if (!ext.isEmpty()) {
            String mapped = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
            if (mapped != null && !mapped.isEmpty()) {
                return mapped;
            }
        }
        return "*/*";
    }

    private static byte[] readFileBytes(File file, int maxBytes) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream((int) Math.min(file.length(), maxBytes));
        FileInputStream in = new FileInputStream(file);
        try {
            byte[] buf = new byte[16384];
            int total = 0;
            int n;
            while ((n = in.read(buf)) > 0) {
                total += n;
                if (total > maxBytes) {
                    throw new IllegalStateException("FILE_TOO_LARGE");
                }
                out.write(buf, 0, n);
            }
            return out.toByteArray();
        } finally {
            try { in.close(); } catch (Throwable ignored) {}
        }
    }

    private static JSONObject openFileNative(Context context, JSONObject req) throws Exception {
        JSONObject out = new JSONObject();
        if (context == null || req == null) {
            return out.put("ok", false).put("error", "INVALID_REQUEST");
        }
        File file = resolveLocalFile(context, req.optString("path", ""), req.optString("projectHint", ""));
        if (file == null || !file.exists()) {
            return out.put("ok", false).put("error", "FILE_NOT_FOUND");
        }
        Context appCtx = context.getApplicationContext() != null ? context.getApplicationContext() : context;
        String mime = guessMimeType(file);
        Uri uri = new Uri.Builder()
            .scheme("content")
            .authority(appCtx.getPackageName() + ".fileprovider")
            .path(file.getAbsolutePath())
            .build();
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(uri, mime);
        intent.setClipData(ClipData.newRawUri(null, uri));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
        if ("application/vnd.android.package-archive".equals(mime)) {
            intent.putExtra("android.intent.extra.NOT_UNKNOWN_SOURCE", true);
        }
        try {
            appCtx.startActivity(intent);
            return out.put("ok", true).put("path", file.getAbsolutePath()).put("mime", mime);
        } catch (ActivityNotFoundException e) {
            try {
                Intent fallback = new Intent(Intent.ACTION_VIEW);
                fallback.setDataAndType(uri, "*/*");
                fallback.setClipData(ClipData.newRawUri(null, uri));
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                Intent chooser = Intent.createChooser(fallback, file.getName());
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                appCtx.startActivity(chooser);
                return out.put("ok", true).put("path", file.getAbsolutePath()).put("mime", "*/*");
            } catch (Throwable e2) {
                return out.put("ok", false).put("error", "NO_APP_FOUND");
            }
        } catch (Throwable e) {
            return out.put("ok", false).put("error", "OPEN_FAILED");
        }
    }

    private static JSONObject readFileNative(Context context, JSONObject req) throws Exception {
        JSONObject out = new JSONObject();
        if (context == null || req == null) {
            return out.put("ok", false).put("error", "INVALID_REQUEST");
        }
        File file = resolveLocalFile(context, req.optString("path", ""), req.optString("projectHint", ""));
        if (file == null || !file.exists()) {
            return out.put("ok", false).put("error", "FILE_NOT_FOUND");
        }
        if (file.isDirectory()) {
            return out.put("ok", false).put("error", "IS_DIRECTORY");
        }
        int maxBytes = req.optInt("maxBytes", 524288);
        if (maxBytes < 4096) maxBytes = 4096;
        if (maxBytes > 1048576) maxBytes = 1048576;
        long len = file.length();
        if (len > maxBytes) {
            return out.put("ok", false).put("error", "FILE_TOO_LARGE").put("size", len).put("path", file.getAbsolutePath());
        }
        byte[] bytes = readFileBytes(file, maxBytes);
        int checkLen = Math.min(bytes.length, 4096);
        for (int i = 0; i < checkLen; i++) {
            if (bytes[i] == 0) {
                return out.put("ok", false).put("error", "BINARY_FILE").put("path", file.getAbsolutePath());
            }
        }
        return out.put("ok", true)
            .put("path", file.getAbsolutePath())
            .put("size", bytes.length)
            .put("content", new String(bytes, "UTF-8"));
    }

    private static JSONObject readFileBase64Native(Context context, JSONObject req) throws Exception {
        JSONObject out = new JSONObject();
        if (context == null || req == null) {
            return out.put("ok", false).put("error", "INVALID_REQUEST");
        }
        File file = resolveLocalFile(context, req.optString("path", ""), req.optString("projectHint", ""));
        if (file == null || !file.exists()) {
            return out.put("ok", false).put("error", "FILE_NOT_FOUND");
        }
        if (file.isDirectory()) {
            return out.put("ok", false).put("error", "IS_DIRECTORY");
        }
        int maxBytes = req.optInt("maxBytes", 8 * 1024 * 1024);
        if (maxBytes < 4096) maxBytes = 4096;
        if (maxBytes > 12 * 1024 * 1024) maxBytes = 12 * 1024 * 1024;
        long len = file.length();
        if (len > maxBytes) {
            return out.put("ok", false).put("error", "FILE_TOO_LARGE").put("size", len).put("path", file.getAbsolutePath());
        }
        byte[] bytes = readFileBytes(file, maxBytes);
        String mime = guessMimeType(file);
        return out.put("ok", true)
            .put("path", file.getAbsolutePath())
            .put("mime", mime)
            .put("size", bytes.length)
            .put("data", Base64.encodeToString(bytes, Base64.NO_WRAP));
    }

    private static void reply(final WebView webView, final WebMessagePort port, final String payload) {
        webView.post(new Runnable() {
            @Override
            public void run() {
                if (PORTS.get(webView) == port) {
                    try {
                        port.postMessage(new WebMessage(payload));
                    } catch (Throwable ignored) {
                    }
                }
            }
        });
    }
}
