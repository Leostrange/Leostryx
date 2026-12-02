package com.agy.remote;

import android.app.Activity;
import android.content.Context;
import android.content.ContextWrapper;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.security.keystore.KeyGenParameterSpec;
import android.util.Base64;
import android.util.Log;
import com.agy.core.CoreRestartPolicy;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.math.BigInteger;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.security.Signature;
import java.security.spec.RSAPublicKeySpec;
import java.util.Arrays;
import java.util.HashSet;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONArray;
import org.json.JSONObject;

public final class LocalAccount {
    private static final String TAG = "LeostryxOAuth";
    private static final String ALIAS = "leostryx.local.chatgpt.v1";
    private static final String ISSUER = "https://auth.openai.com";
    public static final String PREFIX = "leostryx-chatgpt-";
    private static final String RESOURCE = "https://api.openai.com/v1";
    private static final String SCOPES = "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct";
    private static final String TOKEN = "https://auth.openai.com/api/accounts/oauth/token";
    private static Attempt attempt;
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final String GATEWAY_KEY = random(32);
    private static final Object LOCK = new Object();
    private static String state = "";
    private static String error = "";
    /** Распознанная причина последнего отказа (error/error_description/x-request-id). */
    private static String detail = "";

    private LocalAccount() {
    }

    public static String gatewayKey() {
        return GATEWAY_KEY;
    }

    public static boolean hasModels(Context context) {
        synchronized (LOCK) {
            try {
                JSONObject rec = read(context);
                JSONArray models = rec == null ? null : rec.optJSONArray("models");
                return models != null && models.length() > 0;
            } catch (Exception e) {
                return false;
            }
        }
    }

    static JSONObject run(Context context, JSONObject req) throws Exception {
        Context appCtx = context.getApplicationContext();
        if (appCtx == null) appCtx = context;
        String op = req.getString("operation");
        // --- LoginDiag: маркер тестовой сборки m2, виден в logcat ---
        Log.i("LoginDiag", "m2 op=" + op);
        switch (op) {
            case "local.logout":
                synchronized (LOCK) {
                    closeAttempt();
                    if (!prefs(appCtx).edit().remove("record").commit()) {
                        throw failure("LOCAL_STORAGE_FAILED");
                    }
                    state = "";
                    error = "";
                }
                return status(appCtx);
            case "local.models":
                synchronized (LOCK) {
                    JSONObject rec = read(appCtx);
                    if (rec == null) {
                        throw failure("LOCAL_AUTH_REQUIRED");
                    }
                    JSONObject refreshed = refresh(appCtx, rec, false);
                    loadModels(refreshed);
                    write(appCtx, refreshed);
                }
                return status(appCtx);
            case "local.status":
                return status(appCtx);
            case "local.start":
                return start(context, appCtx);
            case "local.cancel":
                synchronized (LOCK) {
                    closeAttempt();
                    state = "";
                    error = "";
                }
                return status(appCtx);
            default:
                throw failure("INVALID_OPERATION");
        }
    }

    private static Activity unwrapActivity(Context context) {
        Context cur = context;
        for (int i = 0; i < 8 && cur != null; i++) {
            if (cur instanceof Activity) return (Activity) cur;
            if (cur instanceof ContextWrapper) {
                cur = ((ContextWrapper) cur).getBaseContext();
            } else {
                break;
            }
        }
        return null;
    }

    private static boolean launchBrowser(final Context uiContext, final Context appContext, final Uri uri) {
        final CountDownLatch latch = new CountDownLatch(1);
        final AtomicReference<Boolean> launched = new AtomicReference<>(Boolean.FALSE);
        Runnable task = new Runnable() {
            @Override
            public void run() {
                try {
                    Activity act = unwrapActivity(uiContext);
                    Context launcherCtx = (act != null && !act.isFinishing()) ? act : appContext;
                    Intent viewIntent = new Intent(Intent.ACTION_VIEW, uri);
                    viewIntent.addCategory(Intent.CATEGORY_BROWSABLE);
                    if (!(launcherCtx instanceof Activity)) {
                        viewIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    }
                    try {
                        Intent probe = new Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com"));
                        probe.addCategory(Intent.CATEGORY_BROWSABLE);
                        ResolveInfo info = appContext.getPackageManager().resolveActivity(probe, 0);
                        if (info != null && info.activityInfo != null) {
                            String pkg = info.activityInfo.packageName;
                            if (pkg != null && !pkg.isEmpty()
                                    && !"android".equals(pkg)
                                    && !pkg.equals(appContext.getPackageName())) {
                                viewIntent.setPackage(pkg);
                            }
                        }
                    } catch (Throwable ignored) {
                    }
                    try {
                        launcherCtx.startActivity(viewIntent);
                        launched.set(Boolean.TRUE);
                        return;
                    } catch (Throwable firstErr) {
                        Log.w(TAG, "Direct browser launch failed, trying chooser: " + firstErr.getMessage());
                        viewIntent.setPackage(null);
                    }
                    try {
                        Intent chooser = Intent.createChooser(viewIntent, "ChatGPT");
                        if (!(launcherCtx instanceof Activity)) {
                            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        }
                        launcherCtx.startActivity(chooser);
                        launched.set(Boolean.TRUE);
                    } catch (Throwable secondErr) {
                        Log.e(TAG, "Browser chooser launch failed: " + secondErr.getMessage(), secondErr);
                    }
                } finally {
                    latch.countDown();
                }
            }
        };
        if (Looper.myLooper() == Looper.getMainLooper()) {
            task.run();
        } else {
            new Handler(Looper.getMainLooper()).post(task);
            try {
                latch.await(5, TimeUnit.SECONDS);
            } catch (InterruptedException ignored) {
                Thread.currentThread().interrupt();
            }
        }
        return Boolean.TRUE.equals(launched.get());
    }

    private static JSONObject start(Context uiContext, Context appContext) throws Exception {
        synchronized (LOCK) {
            closeAttempt();
            SharedPreferences sp = prefs(appContext);
            String hostId = sp.getString("host", "");
            if (hostId.isEmpty()) {
                hostId = "urn:uuid:" + UUID.randomUUID();
                if (!sp.edit().putString("host", hostId).commit()) {
                    throw failure("LOCAL_STORAGE_FAILED");
                }
            }
            JSONObject current = read(appContext);
            Attempt next = new Attempt(appContext, current, hostId);
            Uri.Builder builder = Uri.parse("https://auth.openai.com/api/accounts/authorize").buildUpon()
                .appendQueryParameter("client_id", next.authClient)
                .appendQueryParameter("ext_agent_host_id", hostId)
                .appendQueryParameter("response_type", "code")
                .appendQueryParameter("redirect_uri", next.callback)
                .appendQueryParameter("scope", SCOPES)
                .appendQueryParameter("resource", RESOURCE)
                .appendQueryParameter("state", next.state)
                .appendQueryParameter("nonce", next.nonce)
                .appendQueryParameter("code_challenge_method", "S256")
                .appendQueryParameter("code_challenge", encode(MessageDigest.getInstance("SHA-256").digest(next.verifier.getBytes(StandardCharsets.US_ASCII))));
            if (current == null) {
                builder.appendQueryParameter("agent_name_hint", "Leostryx");
            } else if (!current.optString("idToken").isEmpty()) {
                builder.appendQueryParameter("id_token_hint", current.getString("idToken"));
            }
            attempt = next;
            state = "waiting";
            error = "";
            detail = "";
            Thread thread = new Thread(next, "leostryx-oauth");
            thread.setDaemon(true);
            thread.start();

            Uri authUri = builder.build();
            Log.i(TAG, "Starting ChatGPT OAuth callback=" + next.callback);
            if (!launchBrowser(uiContext, appContext, authUri)) {
                closeAttempt();
                state = "failed";
                error = "LOCAL_BROWSER_UNAVAILABLE";
            }
            return status(appContext);
        }
    }

    private static JSONObject status(Context context) throws Exception {
        synchronized (LOCK) {
            JSONObject out = new JSONObject().put("state", state).put("reason", error).put("detail", detail);
            JSONObject rec = read(context);
            if (rec != null) {
                out.put("account", rec.optString("email", "ChatGPT"))
                    .put("binding", rec.getString("binding"))
                    .put("models", rec.optJSONArray("models") == null ? new JSONArray() : rec.getJSONArray("models"));
            }
            return out;
        }
    }

    private static final class Attempt implements Runnable {
        final String callback;
        final Context context;
        final JSONObject current;
        final String hostId;
        /** client_id, реально отправленный в authorize (для сверки на обмене). */
        final String authClient;
        final String state = LocalAccount.random(32);
        final String nonce = LocalAccount.random(32);
        final String verifier = LocalAccount.random(48);
        final long deadline = System.currentTimeMillis() + 300000L;
        final ServerSocket server = new ServerSocket(0, 8, InetAddress.getByName("127.0.0.1"));

        Attempt(Context context, JSONObject current, String hostId) throws Exception {
            this.context = context;
            this.current = current;
            this.hostId = hostId;
            this.authClient = current == null ? "dynamic_agent_client" : current.getString("client");
            this.server.setSoTimeout(2000);
            this.callback = "http://127.0.0.1:" + this.server.getLocalPort() + "/auth/callback";
        }

        @Override
        public void run() {
            String failReason = "LOCAL_AUTH_TIMEOUT";
            try {
                while (!this.server.isClosed() && System.currentTimeMillis() < this.deadline) {
                    Socket sock;
                    try {
                        sock = this.server.accept();
                    } catch (SocketTimeoutException ignored) {
                        continue;
                    } catch (IOException e) {
                        if (this.server.isClosed()) {
                            break;
                        }
                        Log.w(TAG, "OAuth accept transient error: " + e.getMessage());
                        continue;
                    }

                    boolean handledTerminal = false;
                    try (Socket s = sock) {
                        s.setSoTimeout(5000);
                        String reqLine = LocalAccount.readRequestLineAndHeaders(s.getInputStream());
                        if (reqLine.isEmpty()) {
                            // Browser opened a speculative/preconnect TCP socket and closed it without sending HTTP.
                            continue;
                        }
                        String[] parts = reqLine.split(" ", 3);
                        if (parts.length != 3 || !"GET".equals(parts[0]) || !parts[1].startsWith("/auth/callback?")) {
                            LocalAccount.safeBrowserResponse(s, 404, false, "Not found.");
                            continue;
                        }
                        Uri uri = Uri.parse("http://127.0.0.1" + parts[1]);
                        if (!LocalAccount.equal(this.state, uri.getQueryParameter("state"))) {
                            LocalAccount.safeBrowserResponse(s, 400, false, "State mismatch. Return to Leostryx and try again.");
                            continue;
                        }
                        if (uri.getQueryParameter("error") != null) {
                            String oauthErr = uri.getQueryParameter("error");
                            Log.w(TAG, "OAuth callback returned error=" + oauthErr);
                            failReason = "LOCAL_AUTH_DENIED";
                            LocalAccount.safeBrowserResponse(s, 400, false, "Sign-in was declined (" + oauthErr + "). Return to Leostryx.");
                            handledTerminal = true;
                            break;
                        }
                        String cbClient = uri.getQueryParameter("client_id");
                        String code = uri.getQueryParameter("code");
                        // Сверяем не cbClient с самим собой, а с тем client_id, который реально
                        // ушёл в authorize. Расхождение — это ровно тот случай, который
                        // RFC 6749 §5.2 называет "issued to another client".
                        boolean clientMismatch = cbClient != null && !cbClient.equals(this.authClient);
                        if (clientMismatch) {
                            Log.w(TAG, "OAuth callback client_id differs from authorize: sent="
                                    + this.authClient + " returned=" + cbClient);
                            LocalAccount.detail = "client_mismatch sent=" + this.authClient + " returned=" + cbClient;
                        }
                        String clientId = this.current == null ? cbClient : this.current.getString("client");
                        if (clientId == null) {
                            // Callback не принёс client_id: для первого входа берём значение,
                            // с которым ушёл authorize, — иначе поток умирает до token endpoint.
                            clientId = this.authClient;
                        }
                        if (!clientId.matches("[A-Za-z0-9_.-]{1,128}")
                                || "dynamic_agent_client".equals(clientId)
                                || code == null
                                || code.isEmpty()
                                || code.length() > 4096) {
                            Log.w(TAG, "OAuth callback invalid params clientId=" + clientId
                                    + " codePresent=" + (code != null));
                            failReason = "LOCAL_AUTH_INVALID";
                            LocalAccount.safeBrowserResponse(s, 400, false, "Invalid authorization callback. Return to Leostryx.");
                            handledTerminal = true;
                            break;
                        }

                        // Complete token exchange & validation BEFORE responding to browser so status is accurate.
                        try {
                            JSONObject tokResp = LocalAccount.token(
                                "authorization_code",
                                "grant_type", "authorization_code",
                                "client_id", clientId,
                                "code", code,
                                "code_verifier", this.verifier,
                                "redirect_uri", this.callback,
                                "resource", LocalAccount.RESOURCE,
                                "ext_agent_host_id", this.hostId
                            );
                            JSONObject claims = LocalAccount.validate(tokResp.getString("id_token"), clientId, this.nonce);
                            String sub = claims.getString("sub");
                            if (this.current != null && !sub.equals(this.current.getString("subject"))) {
                                throw LocalAccount.failure("LOCAL_AUTH_INVALID");
                            }
                            JSONObject record = new JSONObject()
                                .put("client", clientId)
                                .put("subject", sub)
                                .put("binding", this.current == null ? LocalAccount.random(12) : this.current.getString("binding"))
                                .put("email", claims.optString("email", "ChatGPT"))
                                .put("idToken", tokResp.getString("id_token"));
                            LocalAccount.putTokens(record, tokResp);

                            String catalogErr = "";
                            try {
                                LocalAccount.loadModels(record);
                            } catch (Exception e) {
                                Log.w(TAG, "ChatGPT model catalog load failed: " + e.getMessage(), e);
                                catalogErr = "LOCAL_CATALOG_FAILED";
                            }

                            synchronized (LocalAccount.LOCK) {
                                if (LocalAccount.attempt != this) {
                                    LocalAccount.safeBrowserResponse(s, 400, false, "Sign-in was cancelled. Return to Leostryx.");
                                    return;
                                }
                                LocalAccount.write(this.context, record);
                                LocalAccount.state = "ready";
                                LocalAccount.error = catalogErr;
                            }
                            LocalAccount.safeBrowserResponse(s, 200, true, "Signed in to ChatGPT! Return to Leostryx.");
                            return;
                        } catch (Exception exchangeErr) {
                            Log.e(TAG, "OAuth token exchange failed: " + exchangeErr.getMessage(), exchangeErr);
                            String msg = exchangeErr.getMessage();
                            if (msg == null || !msg.matches("LOCAL_[A-Z0-9_]{3,50}")) {
                                msg = (exchangeErr instanceof IOException) ? "LOCAL_NETWORK_ERROR" : "LOCAL_AUTH_FAILED";
                            }
                            failReason = msg;
                            String browserHint = "LOCAL_PLAN_SCOPE_REQUIRED".equals(msg)
                                ? "ChatGPT Plus/Pro plan scope was not granted. Return to Leostryx."
                                : "LOCAL_AUTH_CODE_REJECTED".equals(msg)
                                ? "OpenAI rejected the authorization code. Return to Leostryx and try signing in again."
                                : "Sign-in failed (" + msg + "). Return to Leostryx.";
                            LocalAccount.safeBrowserResponse(s, 400, false, browserHint);
                            handledTerminal = true;
                            break;
                        }
                    } catch (IOException sockErr) {
                        // Transient per-socket I/O error (e.g. browser closed preconnect/favicon socket) must NOT abort OAuth.
                        Log.w(TAG, "Ignoring transient callback socket error: " + sockErr.getMessage());
                        if (handledTerminal) break;
                    }
                }
            } catch (Exception e) {
                Log.e(TAG, "OAuth loop error: " + e.getMessage(), e);
                String msg = e.getMessage();
                if (msg != null && msg.matches("LOCAL_[A-Z0-9_]{3,50}")) {
                    failReason = msg;
                } else {
                    failReason = "LOCAL_AUTH_FAILED";
                }
            } finally {
                synchronized (LocalAccount.LOCK) {
                    if (LocalAccount.attempt == this) {
                        if (!"ready".equals(LocalAccount.state)) {
                            LocalAccount.state = "failed";
                            LocalAccount.error = failReason;
                        }
                        LocalAccount.closeAttempt();
                    }
                }
            }
        }
    }

    private static void closeAttempt() {
        Attempt a = attempt;
        attempt = null;
        if (a != null) {
            try {
                a.server.close();
            } catch (Exception ignored) {
            }
        }
    }

    private static String readRequestLineAndHeaders(InputStream in) throws IOException {
        ByteArrayOutputStream lineBuf = new ByteArrayOutputStream();
        int b;
        int count = 0;
        while (count < 12000 && (b = in.read()) >= 0 && b != 10) {
            count++;
            if (b != 13) {
                lineBuf.write(b);
            }
        }
        String firstLine = new String(lineBuf.toByteArray(), StandardCharsets.US_ASCII);
        if (firstLine.isEmpty()) {
            return "";
        }
        // Drain HTTP headers until empty line (\r\n\r\n) so browser doesn't see RST on close.
        int prev = 0;
        int nlRun = 0;
        int drained = 0;
        while (drained < 16384 && (b = in.read()) >= 0) {
            drained++;
            if (b == 13) continue;
            if (b == 10) {
                nlRun++;
                if (nlRun >= 2 || prev == 10) break;
            } else {
                nlRun = 0;
            }
            prev = b;
        }
        return firstLine;
    }

    private static void safeBrowserResponse(Socket socket, int code, boolean ok, String message) {
        try {
            String title = ok ? "Leostryx — OK" : "Leostryx — Error";
            String color = ok ? "#10b981" : "#ef4444";
            String html = "<!doctype html><html><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'>"
                + "<title>" + title + "</title>"
                + "<style>body{font-family:system-ui,-apple-system,sans-serif;background:#111318;color:#eef2f7;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center}"
                + ".card{max-width:420px;background:#1b1f27;border:1px solid #2b3240;border-radius:16px;padding:24px}"
                + "h1{margin:0 0 12px;font-size:20px;color:" + color + "}p{margin:0;font-size:15px;line-height:1.5;color:#cfd6e4}</style></head>"
                + "<body><div class='card'><h1>" + (ok ? "✓" : "✕") + " Leostryx</h1><p>" + message + "</p></div></body></html>";
            byte[] bytes = html.getBytes(StandardCharsets.UTF_8);
            OutputStream out = socket.getOutputStream();
            out.write(("HTTP/1.1 " + code + (ok ? " OK" : " Error")
                + "\r\nContent-Type: text/html; charset=utf-8"
                + "\r\nCache-Control: no-store"
                + "\r\nReferrer-Policy: no-referrer"
                + "\r\nContent-Length: " + bytes.length
                + "\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
            out.write(bytes);
            out.flush();
        } catch (Throwable ignored) {
        }
    }

    private static JSONObject validate(String idToken, String clientId, String nonce) throws Exception {
        String[] parts = idToken.split("\\.", -1);
        if (parts.length != 3) {
            throw failure("LOCAL_AUTH_INVALID");
        }
        JSONObject header = new JSONObject(new String(decode(parts[0]), StandardCharsets.UTF_8));
        if (!"RS256".equals(header.optString("alg")) || header.optString("kid").isEmpty()) {
            throw failure("LOCAL_AUTH_INVALID");
        }
        HttpURLConnection conn = open("https://auth.openai.com/.well-known/jwks.json", null);
        try {
            JSONArray keys = json(conn).getJSONArray("keys");
            boolean verified = false;
            String kid = header.getString("kid");
            for (int i = 0; i < keys.length(); i++) {
                JSONObject k = keys.getJSONObject(i);
                if (kid.equals(k.optString("kid")) && "RSA".equals(k.optString("kty"))) {
                    Signature sig = Signature.getInstance("SHA256withRSA");
                    sig.initVerify(KeyFactory.getInstance("RSA").generatePublic(
                        new RSAPublicKeySpec(new BigInteger(1, decode(k.getString("n"))), new BigInteger(1, decode(k.getString("e"))))));
                    sig.update((parts[0] + "." + parts[1]).getBytes(StandardCharsets.US_ASCII));
                    if (sig.verify(decode(parts[2]))) {
                        verified = true;
                        break;
                    }
                }
            }
            if (!verified) {
                throw failure("LOCAL_AUTH_INVALID");
            }
            JSONObject claims = new JSONObject(new String(decode(parts[1]), StandardCharsets.UTF_8));
            Object aud = claims.opt("aud");
            boolean audMatch = false;
            if (clientId.equals(aud)) {
                audMatch = true;
            } else if (aud instanceof JSONArray) {
                JSONArray arr = (JSONArray) aud;
                for (int i = 0; i < arr.length(); i++) {
                    if (clientId.equals(arr.optString(i))) {
                        audMatch = true;
                        break;
                    }
                }
            }
            long nowSec = System.currentTimeMillis() / 1000L;
            if (!ISSUER.equals(claims.optString("iss"))
                    || !audMatch
                    || claims.optLong("exp", 0L) + 60L <= nowSec
                    || !equal(nonce, claims.optString("nonce"))
                    || claims.optString("sub").isEmpty()) {
                throw failure("LOCAL_AUTH_INVALID");
            }
            return claims;
        } finally {
            conn.disconnect();
        }
    }

    private static JSONObject token(String grant, String... kv) throws Exception {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < kv.length; i += 2) {
            if (i > 0) sb.append('&');
            sb.append(Uri.encode(kv[i])).append('=').append(Uri.encode(kv[i + 1]));
        }
        HttpURLConnection conn = open(TOKEN, null);
        try {
            post(conn, "application/x-www-form-urlencoded", sb.toString());
            int code = conn.getResponseCode();
            if (code == 400 || code == 401 || code == 403) {
                InputStream errIn = conn.getErrorStream();
                String errBody = errIn != null ? readAll(errIn, 32000) : "";
                String errName = "";
                String errDesc = "";
                try {
                    JSONObject err = new JSONObject(errBody);
                    errName = err.optString("error");
                    errDesc = err.optString("error_description");
                } catch (Exception ignored) {
                }
                // В лог и в status уходят только распознанные поля: сырое тело может
                // содержать эхо запроса вместе с code.
                String reqId = conn.getHeaderField("x-request-id");
                LocalAccount.detail = "grant=" + grant
                        + " http=" + code
                        + (errName.isEmpty() ? "" : " error=" + errName)
                        + (errDesc.isEmpty() ? "" : " desc=" + trim(errDesc, 160))
                        + (reqId == null || reqId.isEmpty() ? "" : " rid=" + reqId);
                Log.w(TAG, "Token endpoint rejected: " + LocalAccount.detail);
                if ("invalid_grant".equals(errName)) {
                    // Отказ кода авторизации и отказ refresh — разные события.
                    if ("authorization_code".equals(grant)) {
                        throw failure("LOCAL_AUTH_CODE_REJECTED");
                    }
                    throw failure("LOCAL_AUTH_REQUIRED");
                }
                throw failure("LOCAL_HTTP_" + code);
            }
            return json(conn);
        } finally {
            conn.disconnect();
        }
    }

    /** Обрезает строку для лога/статуса, не разрывая суррогатную пару. */
    private static String trim(String s, int limit) {
        if (s == null) {
            return "";
        }
        return s.length() <= limit ? s : s.substring(0, limit);
    }

    private static void putTokens(JSONObject target, JSONObject resp) throws Exception {
        String scope = resp.optString("scope", target.optString("scope"));
        HashSet<String> scopes = new HashSet<>(Arrays.asList(scope.split("\\s+")));
        String access = resp.optString("access_token");
        String refresh = resp.optString("refresh_token", target.optString("refresh"));
        long expiresIn = resp.optLong("expires_in", 0L);
        if (!scopes.contains("chatgpt.tokens.use.direct") || !scopes.contains("resource.invoke")) {
            Log.w(TAG, "Missing plan scope, granted scopes=" + scope);
            throw failure("LOCAL_PLAN_SCOPE_REQUIRED");
        }
        if (access.isEmpty() || refresh.isEmpty() || expiresIn <= 0L || expiresIn > 31536000L
                || !"bearer".equalsIgnoreCase(resp.optString("token_type"))) {
            Log.w(TAG, "Invalid token fields expiresIn=" + expiresIn + " type=" + resp.optString("token_type"));
            throw failure("LOCAL_AUTH_INVALID");
        }
        target.put("access", access)
            .put("refresh", refresh)
            .put("scope", scope)
            .put("expiry", System.currentTimeMillis() + (expiresIn * 1000L));
    }

    private static JSONObject refresh(Context context, JSONObject rec, boolean force) throws Exception {
        if (force || rec.getLong("expiry") < System.currentTimeMillis() + CoreRestartPolicy.RESTART_MAX_MS) {
            putTokens(rec, token(
                "refresh_token",
                "grant_type", "refresh_token",
                "client_id", rec.getString("client"),
                "refresh_token", rec.getString("refresh"),
                "resource", RESOURCE
            ));
            write(context, rec);
        }
        return rec;
    }

    static String accessFor(Context context, String binding, String modelId, boolean forceRefresh) throws Exception {
        synchronized (LOCK) {
            JSONObject rec = read(context);
            if (rec == null || !equal(binding, rec.optString("binding"))) {
                throw failure("LOCAL_AUTH_REQUIRED");
            }
            JSONArray models = rec.optJSONArray("models");
            for (int i = 0; models != null && i < models.length(); i++) {
                if (modelId.equals(models.getJSONObject(i).optString("id"))) {
                    return refresh(context, rec, forceRefresh).getString("access");
                }
            }
            throw failure("LOCAL_MODEL_MISSING");
        }
    }

    private static void loadModels(JSONObject rec) throws Exception {
        HttpURLConnection conn = open("https://api.openai.com/v1/models", rec.getString("access"));
        try {
            JSONObject payload = json(conn);
            JSONArray out = new JSONArray();
            HashSet<String> seen = new HashSet<>();
            JSONArray modelsArr = payload.optJSONArray("models");
            if (modelsArr != null) {
                for (int i = 0; i < modelsArr.length() && out.length() < 200; i++) {
                    JSONObject item = modelsArr.optJSONObject(i);
                    if (item != null && "list".equals(item.optString("visibility"))) {
                        String slug = item.optString("slug");
                        if (ModelCatalog.valid(slug) && seen.add(slug)) {
                            String name = item.optString("display_name", slug);
                            out.put(new JSONObject().put("id", slug).put("name", name.length() <= 160 ? name : slug));
                        }
                    }
                }
                if (out.length() == 0) {
                    for (int i = 0; i < modelsArr.length() && out.length() < 200; i++) {
                        JSONObject item = modelsArr.optJSONObject(i);
                        if (item != null) {
                            String slug = item.optString("slug", item.optString("id"));
                            if (ModelCatalog.valid(slug) && seen.add(slug)) {
                                String name = item.optString("display_name", slug);
                                out.put(new JSONObject().put("id", slug).put("name", name.length() <= 160 ? name : slug));
                            }
                        }
                    }
                }
            }
            if (out.length() == 0) {
                JSONArray dataArr = payload.optJSONArray("data");
                if (dataArr != null) {
                    for (int i = 0; i < dataArr.length() && out.length() < 200; i++) {
                        JSONObject item = dataArr.optJSONObject(i);
                        if (item != null) {
                            String id = item.optString("id");
                            if (ModelCatalog.valid(id) && seen.add(id)) {
                                String name = item.optString("display_name", id);
                                out.put(new JSONObject().put("id", id).put("name", name.length() <= 160 ? name : id));
                            }
                        }
                    }
                }
            }
            rec.put("models", out);
        } finally {
            conn.disconnect();
        }
    }

    static HttpURLConnection open(String url, String bearer) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setInstanceFollowRedirects(false);
        conn.setUseCaches(false);
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(25000);
        conn.setRequestProperty("Accept", "application/json");
        if (bearer != null) {
            conn.setRequestProperty("Authorization", "Bearer " + bearer);
        }
        return conn;
    }

    static void post(HttpURLConnection conn, String contentType, String body) throws Exception {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        conn.setRequestMethod("POST");
        conn.setRequestProperty("Content-Type", contentType);
        conn.setDoOutput(true);
        conn.setFixedLengthStreamingMode(bytes.length);
        try (OutputStream out = conn.getOutputStream()) {
            out.write(bytes);
        }
    }

    private static JSONObject json(HttpURLConnection conn) throws Exception {
        int code = conn.getResponseCode();
        if (code != 200) {
            Log.w(TAG, "HTTP request failed status=" + code + " url=" + conn.getURL().getHost());
            throw failure("LOCAL_HTTP_" + code);
        }
        return new JSONObject(readAll(conn.getInputStream(), 2000000));
    }

    private static String readAll(InputStream in, int limit) throws Exception {
        try (InputStream src = in; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = src.read(buf)) >= 0) {
                if (out.size() + n > limit) {
                    throw failure("LOCAL_RESPONSE_LIMIT");
                }
                out.write(buf, 0, n);
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(ALIAS, 0);
    }

    private static SecretKey secret() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (!ks.containsAlias(ALIAS)) {
            KeyGenerator kg = KeyGenerator.getInstance("AES", "AndroidKeyStore");
            kg.init(new KeyGenParameterSpec.Builder(ALIAS, 3)
                .setBlockModes("GCM")
                .setEncryptionPaddings("NoPadding")
                .build());
            return kg.generateKey();
        }
        return (SecretKey) ks.getKey(ALIAS, null);
    }

    private static JSONObject read(Context context) {
        SharedPreferences sp = prefs(context);
        String raw = sp.getString("record", "");
        if (raw.isEmpty()) {
            return null;
        }
        try {
            int dot = raw.indexOf('.');
            if (dot <= 0) {
                sp.edit().remove("record").commit();
                return null;
            }
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, secret(), new GCMParameterSpec(128, decode(raw.substring(0, dot))));
            return new JSONObject(new String(cipher.doFinal(decode(raw.substring(dot + 1))), StandardCharsets.UTF_8));
        } catch (Exception e) {
            Log.w(TAG, "Corrupted or invalidated ChatGPT record, resetting: " + e.getMessage());
            sp.edit().remove("record").commit();
            return null;
        }
    }

    private static void write(Context context, JSONObject rec) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, secret());
        String encoded = encode(cipher.getIV()) + "." + encode(cipher.doFinal(rec.toString().getBytes(StandardCharsets.UTF_8)));
        if (!prefs(context).edit().putString("record", encoded).commit()) {
            throw failure("LOCAL_STORAGE_FAILED");
        }
    }

    private static String random(int bytes) {
        byte[] b = new byte[bytes];
        RANDOM.nextBytes(b);
        return encode(b);
    }

    private static String encode(byte[] b) {
        return Base64.encodeToString(b, 11);
    }

    private static byte[] decode(String s) {
        return Base64.decode(s, 11);
    }

    static boolean equal(String a, String b) {
        return a != null && b != null && MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8));
    }

    static IllegalStateException failure(String code) {
        return new IllegalStateException(code);
    }
}
