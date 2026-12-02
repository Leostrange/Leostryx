package com.agy.remote;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Build;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebView;
import java.lang.ref.WeakReference;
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
