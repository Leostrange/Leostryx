package com.agy.ru;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

public final class AgyResponses {
    private static final String XINGCHI_USER_AGENT = "deepseek-harness/0.2.2-rc.1 (Leostryx/43; Android; Responses compatibility)";

    private AgyResponses() {
    }

    static final class StreamState {
        String responseId = "chatcmpl-leostryx";
        String model;
        boolean done;
        boolean hasTools;
        boolean roleSent;
        int nextToolIndex;
        final StringBuilder text = new StringBuilder();
        final Map<Integer, ToolState> calls = new LinkedHashMap<>();

        StreamState(String model) {
            this.model = model == null ? "" : model;
        }
    }

    static final class ToolState {
        final int outputIndex;
        final int index;
        String id = "";
        String name = "";
        final StringBuilder arguments = new StringBuilder();
        boolean announced;

        ToolState(int outputIndex, int index) {
            this.outputIndex = outputIndex;
            this.index = index;
        }
    }

    static String providerUserAgent(URL url) {
        if ("https".equalsIgnoreCase(url.getProtocol()) && "api.xingchiapi.com".equalsIgnoreCase(url.getHost())) {
            if (url.getPort() == -1 || url.getPort() == 443) {
                return XINGCHI_USER_AGENT;
            }
            return null;
        }
        return null;
    }

    static JSONObject toResponsesRequest(JSONObject src) throws Exception {
        JSONObject out = new JSONObject();
        copyIfPresent(src, out, "model");
        out.put("stream", src.optBoolean("stream", false));

        JSONArray input = new JSONArray();
        JSONArray messages = src.optJSONArray("messages");
        StringBuilder instructions = new StringBuilder();

        if (messages != null) {
            for (int i = 0; i < messages.length(); i++) {
                JSONObject msg = messages.optJSONObject(i);
                if (msg == null) continue;
                String role = msg.optString("role", "user");
                Object content = msg.opt("content");
                if ("system".equals(role) || "developer".equals(role)) {
                    String txt = contentText(content);
                    if (!txt.isEmpty()) {
                        if (instructions.length() > 0) instructions.append('\n');
                        instructions.append(txt);
                    }
                } else if ("tool".equals(role) || "function".equals(role)) {
                    String callId = msg.optString("tool_call_id", "");
                    if (callId.isEmpty()) callId = msg.optString("name", "");
                    input.put(new JSONObject()
                        .put("type", "function_call_output")
                        .put("call_id", callId)
                        .put("output", contentText(content)));
                } else {
                    if (content != JSONObject.NULL && content != null
                            && (!(content instanceof String) || !((String) content).isEmpty())) {
                        input.put(new JSONObject()
                            .put("role", "assistant".equals(role) ? "assistant" : "user")
                            .put("content", toResponsesContent(content, role)));
                    }
                    if ("assistant".equals(role)) {
                        JSONArray toolCalls = msg.optJSONArray("tool_calls");
                        if (toolCalls != null) {
                            for (int j = 0; j < toolCalls.length(); j++) {
                                JSONObject tc = toolCalls.optJSONObject(j);
                                if (tc != null) {
                                    input.put(toFunctionCall(tc, "call_" + i + "_" + j));
                                }
                            }
                        }
                        JSONObject legacyFc = msg.optJSONObject("function_call");
                        if (legacyFc != null) {
                            input.put(toLegacyFunctionCall(legacyFc, "call_" + i));
                        }
                    }
                }
            }
        }

        out.put("input", input);
        if (instructions.length() > 0) {
            out.put("instructions", instructions.toString());
        }

        int maxOut = firstPositive(src, "max_output_tokens", "max_completion_tokens", "max_tokens");
        if (maxOut > 0) {
            out.put("max_output_tokens", maxOut);
        }

        copyIfPresent(src, out, "temperature");
        copyIfPresent(src, out, "top_p");
        copyIfPresent(src, out, "parallel_tool_calls");

        JSONObject reasoning = src.optJSONObject("reasoning");
        String effort = src.optString("reasoning_effort", "");
        if (reasoning != null || !effort.isEmpty()) {
            JSONObject r = reasoning == null ? new JSONObject() : new JSONObject(reasoning.toString());
            if (!effort.isEmpty()) {
                r.put("effort", effort);
            }
            out.put("reasoning", r);
        }

        JSONArray tools = toResponsesTools(src);
        if (tools.length() > 0) {
            out.put("tools", tools);
        }

        Object toolChoice = src.opt("tool_choice");
        if (toolChoice != null && toolChoice != JSONObject.NULL) {
            out.put("tool_choice", toResponsesToolChoice(toolChoice));
        }

        JSONObject fmt = toResponsesFormat(src.optJSONObject("response_format"));
        if (fmt != null) {
            out.put("text", new JSONObject().put("format", fmt));
        }

        return out;
    }

    static JSONObject toResponsesResponse(JSONObject resp, String fallbackModel) throws Exception {
        JSONArray output = resp.optJSONArray("output");
        StringBuilder text = new StringBuilder();
        JSONArray toolCalls = new JSONArray();

        if (output != null) {
            for (int i = 0; i < output.length(); i++) {
                JSONObject item = output.optJSONObject(i);
                if (item == null) continue;
                String type = item.optString("type", "");
                if ("message".equals(type)) {
                    JSONArray content = item.optJSONArray("content");
                    if (content == null) continue;
                    for (int j = 0; j < content.length(); j++) {
                        JSONObject part = content.optJSONObject(j);
                        if (part == null) continue;
                        String ptype = part.optString("type", "");
                        if ("output_text".equals(ptype) || "text".equals(ptype)) {
                            text.append(part.optString("text", ""));
                        } else if ("refusal".equals(ptype)) {
                            text.append(part.optString("refusal", part.optString("text", "")));
                        }
                    }
                } else if ("function_call".equals(type)) {
                    toolCalls.put(new JSONObject()
                        .put("id", item.optString("call_id", item.optString("id", "")))
                        .put("type", "function")
                        .put("function", new JSONObject()
                            .put("name", item.optString("name", ""))
                            .put("arguments", item.optString("arguments", "{}"))));
                }
            }
        }

        if (text.length() == 0) {
            text.append(resp.optString("output_text", ""));
        }

        JSONObject msg = new JSONObject().put("role", "assistant");
        msg.put("content", (text.length() != 0 || toolCalls.length() <= 0) ? text.toString() : JSONObject.NULL);
        if (toolCalls.length() > 0) {
            msg.put("tool_calls", toolCalls);
        }

        JSONObject choice = new JSONObject()
            .put("index", 0)
            .put("message", msg)
            .put("finish_reason", toolCalls.length() <= 0 ? finishReason(resp) : "tool_calls");

        JSONObject result = new JSONObject()
            .put("id", resp.optString("id", "chatcmpl-leostryx"))
            .put("object", "chat.completion")
            .put("created", System.currentTimeMillis() / 1000)
            .put("model", resp.optString("model", fallbackModel))
            .put("choices", new JSONArray().put(choice));

        JSONObject usage = toChatUsage(resp.optJSONObject("usage"));
        if (usage != null) {
            result.put("usage", usage);
        }
        return result;
    }

    public static void forward(String baseUrl, String apiKey, JSONObject headers, String reqJson, boolean stream, OutputStream out) throws Exception {
        JSONObject req;
        try {
            req = toResponsesRequest(new JSONObject(reqJson));
        } catch (Throwable t) {
            writeJson(out, 400, errorJson("agy-responses: invalid request: " + t.getMessage(), 400));
            return;
        }

        HttpURLConnection conn = null;
        boolean sseStarted = false;
        Writer sseWriter = null;
        try {
            URL url = new URL(normalizeBase(baseUrl) + "/responses");
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setDoOutput(true);
            conn.setConnectTimeout(20000);
            conn.setReadTimeout(600000);
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setRequestProperty("Accept", stream ? "text/event-stream" : "application/json");
            conn.setRequestProperty("Authorization", "Bearer " + (apiKey == null ? "" : apiKey.trim()));

            String ua = providerUserAgent(url);
            if (ua != null) {
                conn.setRequestProperty("User-Agent", ua);
            }
            if (headers != null) {
                Iterator<String> keys = headers.keys();
                while (keys.hasNext()) {
                    String k = keys.next();
                    conn.setRequestProperty(k, headers.optString(k));
                }
            }

            byte[] payload = req.toString().getBytes(StandardCharsets.UTF_8);
            conn.getOutputStream().write(payload);
            int code = conn.getResponseCode();
            InputStream bodyStream = (code < 200 || code >= 400) ? conn.getErrorStream() : conn.getInputStream();
            if (code < 200 || code >= 400) {
                writeJson(out, code, bodyOrError(code, readAll(bodyStream)));
                return;
            }
            String model = req.optString("model", "");
            if (stream) {
                sseWriter = beginSse(out);
                sseStarted = true;
                pipeStream(bodyStream, sseWriter, model);
            } else {
                writeJson(out, 200, toResponsesResponse(new JSONObject(readAll(bodyStream)), model).toString());
            }
        } catch (Throwable t) {
            String msg = "agy-responses: " + (t.getMessage() != null ? t.getMessage() : t.getClass().getSimpleName());
            if (sseStarted && sseWriter != null) {
                try {
                    writeSse(sseWriter, errorJson(msg, 502));
                    writeSse(sseWriter, "[DONE]");
                } catch (Throwable ignored) {
                }
            } else {
                try {
                    writeJson(out, 502, errorJson(msg, 502));
                } catch (Throwable ignored) {
                }
            }
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private static void pipeStream(InputStream in, Writer writer, String model) throws Exception {
        StreamState state = new StreamState(model);
        BufferedReader reader = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8));
        StringBuilder dataBuf = new StringBuilder();
        String eventName = "";

        while (true) {
            String line = reader.readLine();
            if (line == null) break;
            if (line.isEmpty()) {
                if (dataBuf.length() > 0) {
                    processEvent(eventName, dataBuf.toString(), writer, state);
                }
                dataBuf.setLength(0);
                eventName = "";
            } else if (line.startsWith("event:")) {
                eventName = line.substring(6).trim();
            } else if (line.startsWith("data:")) {
                if (dataBuf.length() > 0) dataBuf.append('\n');
                dataBuf.append(line.substring(5).trim());
            }
        }
        if (dataBuf.length() > 0 && !state.done) {
            processEvent(eventName, dataBuf.toString(), writer, state);
        }
        if (!state.done) {
            finishStream(writer, state, state.hasTools ? "tool_calls" : "stop", null);
        }
        writer.flush();
    }

    static void processEvent(String eventName, String data, Writer writer, StreamState state) throws Exception {
        if ("[DONE]".equals(data)) {
            finishStream(writer, state, state.hasTools ? "tool_calls" : "stop", null);
            return;
        }
        try {
            JSONObject obj = new JSONObject(data);
            if (eventName == null) eventName = "";
            String type = obj.optString("type", eventName);

            if ("response.created".equals(type) || "response.in_progress".equals(type)) {
                JSONObject resp = obj.optJSONObject("response");
                if (resp != null) {
                    state.responseId = resp.optString("id", state.responseId);
                    state.model = resp.optString("model", state.model);
                }
                ensureRole(writer, state);
                return;
            }
            if ("response.output_text.delta".equals(type) || "response.refusal.delta".equals(type)) {
                String delta = obj.optString("delta", "");
                if (!delta.isEmpty()) {
                    state.text.append(delta);
                    emitContent(writer, state, delta);
                }
                return;
            }
            if ("response.reasoning_summary_text.delta".equals(type)) {
                String delta = obj.optString("delta", "");
                if (!delta.isEmpty()) {
                    ensureRole(writer, state);
                    emitChunk(writer, state, new JSONObject().put("reasoning_content", delta), null, null);
                }
                return;
            }
            if ("response.output_item.added".equals(type) || "response.output_item.done".equals(type)) {
                JSONObject item = obj.optJSONObject("item");
                if (item != null && "function_call".equals(item.optString("type", ""))) {
                    completeOrStartTool(writer, state, obj.optInt("output_index", state.calls.size()), item);
                }
                return;
            }
            if ("response.function_call_arguments.delta".equals(type)) {
                ToolState tool = getTool(state, obj.optInt("output_index", state.calls.size()));
                String delta = obj.optString("delta", "");
                if (!tool.announced) {
                    emitToolStart(writer, state, tool);
                }
                if (!delta.isEmpty()) {
                    tool.arguments.append(delta);
                    emitToolArguments(writer, state, tool, delta);
                }
                return;
            }
            if ("response.function_call_arguments.done".equals(type)) {
                ToolState tool = getTool(state, obj.optInt("output_index", state.calls.size()));
                String fullArgs = obj.optString("arguments", "");
                if (!tool.announced) {
                    emitToolStart(writer, state, tool);
                }
                String cur = tool.arguments.toString();
                if (!fullArgs.isEmpty() && !cur.equals(fullArgs)) {
                    String rem = fullArgs.startsWith(cur) ? fullArgs.substring(cur.length()) : (cur.isEmpty() ? fullArgs : "");
                    if (!rem.isEmpty()) {
                        tool.arguments.append(rem);
                        emitToolArguments(writer, state, tool, rem);
                    }
                }
                return;
            }
            if ("response.completed".equals(type)) {
                JSONObject resp = obj.optJSONObject("response");
                if (resp != null) {
                    state.responseId = resp.optString("id", state.responseId);
                    state.model = resp.optString("model", state.model);
                    completeFromResponse(writer, state, resp);
                    finishStream(writer, state, state.hasTools ? "tool_calls" : finishReason(resp), toChatUsage(resp.optJSONObject("usage")));
                    return;
                }
                finishStream(writer, state, state.hasTools ? "tool_calls" : "stop", null);
                return;
            }
            if ("response.incomplete".equals(type)) {
                JSONObject resp = obj.optJSONObject("response");
                if (resp != null) {
                    completeFromResponse(writer, state, resp);
                }
                finishStream(writer, state, state.hasTools ? "tool_calls" : "length", null);
                return;
            }
            if ("response.failed".equals(type) || "error".equals(type)) {
                JSONObject errObj = obj.optJSONObject("error");
                if (errObj == null) {
                    JSONObject resp = obj.optJSONObject("response");
                    if (resp != null) errObj = resp.optJSONObject("error");
                }
                writeSse(writer, new JSONObject().put("error", errObj != null ? errObj : obj).toString());
                writeSse(writer, "[DONE]");
                state.done = true;
            }
        } catch (Exception ignored) {
        }
    }

    private static void ensureRole(Writer writer, StreamState state) throws Exception {
        if (!state.roleSent) {
            state.roleSent = true;
            emitChunk(writer, state, new JSONObject().put("role", "assistant"), null, null);
        }
    }

    private static ToolState getTool(StreamState state, int outputIndex) {
        ToolState tool = state.calls.get(outputIndex);
        if (tool == null) {
            int idx = state.nextToolIndex++;
            tool = new ToolState(outputIndex, idx);
            state.calls.put(outputIndex, tool);
        }
        return tool;
    }

    private static void completeOrStartTool(Writer writer, StreamState state, int outputIndex, JSONObject item) throws Exception {
        ToolState tool = getTool(state, outputIndex);
        tool.id = item.optString("call_id", item.optString("id", tool.id));
        tool.name = item.optString("name", tool.name);
        if (!tool.announced) {
            emitToolStart(writer, state, tool);
        }
        String fullArgs = item.optString("arguments", "");
        String cur = tool.arguments.toString();
        if (!fullArgs.isEmpty() && !cur.equals(fullArgs)) {
            String rem = "";
            if (fullArgs.startsWith(cur)) {
                rem = fullArgs.substring(cur.length());
            } else if (cur.isEmpty()) {
                rem = fullArgs;
            }
            if (!rem.isEmpty()) {
                tool.arguments.append(rem);
                emitToolArguments(writer, state, tool, rem);
            }
        }
    }

    private static void completeFromResponse(Writer writer, StreamState state, JSONObject resp) throws Exception {
        JSONArray output = resp.optJSONArray("output");
        if (output == null) return;
        for (int i = 0; i < output.length(); i++) {
            JSONObject item = output.optJSONObject(i);
            if (item == null) continue;
            String type = item.optString("type", "");
            if ("function_call".equals(type)) {
                completeOrStartTool(writer, state, i, item);
            }
            if ("message".equals(type)) {
                JSONArray content = item.optJSONArray("content");
                if (content == null) continue;
                for (int j = 0; j < content.length(); j++) {
                    JSONObject part = content.optJSONObject(j);
                    if (part == null) continue;
                    String ptype = part.optString("type", "");
                    if ("output_text".equals(ptype) || "text".equals(ptype)) {
                        String fullText = part.optString("text", "");
                        String cur = state.text.toString();
                        String rem;
                        if (fullText.startsWith(cur)) {
                            rem = fullText.substring(cur.length());
                        } else if (cur.isEmpty()) {
                            rem = fullText;
                        } else {
                            rem = "";
                        }
                        if (!rem.isEmpty()) {
                            state.text.append(rem);
                            emitContent(writer, state, rem);
                        }
                    }
                }
            }
        }
    }

    private static void emitContent(Writer writer, StreamState state, String text) throws Exception {
        ensureRole(writer, state);
        emitChunk(writer, state, new JSONObject().put("content", text), null, null);
    }

    private static void emitToolStart(Writer writer, StreamState state, ToolState tool) throws Exception {
        ensureRole(writer, state);
        JSONObject tc = new JSONObject()
            .put("index", tool.index)
            .put("type", "function")
            .put("function", new JSONObject().put("name", tool.name).put("arguments", ""));
        if (tool.id != null && !tool.id.isEmpty()) {
            tc.put("id", tool.id);
        }
        emitChunk(writer, state, new JSONObject().put("tool_calls", new JSONArray().put(tc)), null, null);
        tool.announced = true;
        state.hasTools = true;
    }

    private static void emitToolArguments(Writer writer, StreamState state, ToolState tool, String argsDelta) throws Exception {
        JSONObject tc = new JSONObject()
            .put("index", tool.index)
            .put("function", new JSONObject().put("arguments", argsDelta));
        emitChunk(writer, state, new JSONObject().put("tool_calls", new JSONArray().put(tc)), null, null);
    }

    private static void emitChunk(Writer writer, StreamState state, JSONObject delta, String finishReason, JSONObject usage) throws Exception {
        JSONObject choice = new JSONObject().put("index", 0).put("delta", delta);
        if (finishReason != null) {
            choice.put("finish_reason", finishReason);
        }
        JSONObject chunk = new JSONObject()
            .put("id", state.responseId)
            .put("object", "chat.completion.chunk")
            .put("created", System.currentTimeMillis() / 1000)
            .put("model", state.model)
            .put("choices", new JSONArray().put(choice));
        if (usage != null) {
            chunk.put("usage", usage);
        }
        writeSse(writer, chunk.toString());
    }

    private static void finishStream(Writer writer, StreamState state, String finishReason, JSONObject usage) throws Exception {
        if (state.done) return;
        emitChunk(writer, state, new JSONObject(), finishReason, usage);
        writeSse(writer, "[DONE]");
        state.done = true;
    }

    private static JSONObject toFunctionCall(JSONObject tc, String fallbackId) throws Exception {
        JSONObject fn = tc.optJSONObject("function");
        if (fn == null) fn = new JSONObject();
        return new JSONObject()
            .put("type", "function_call")
            .put("call_id", tc.optString("id", fallbackId))
            .put("name", fn.optString("name", ""))
            .put("arguments", argumentsString(fn.opt("arguments")));
    }

    private static JSONObject toLegacyFunctionCall(JSONObject fc, String fallbackId) throws Exception {
        return new JSONObject()
            .put("type", "function_call")
            .put("call_id", fallbackId)
            .put("name", fc.optString("name", ""))
            .put("arguments", argumentsString(fc.opt("arguments")));
    }

    private static JSONArray toResponsesTools(JSONObject src) throws Exception {
        JSONArray tools = src.optJSONArray("tools");
        if (tools == null) {
            JSONArray functions = src.optJSONArray("functions");
            if (functions == null) return new JSONArray();
            tools = new JSONArray();
            for (int i = 0; i < functions.length(); i++) {
                JSONObject fn = functions.optJSONObject(i);
                if (fn != null) {
                    tools.put(new JSONObject().put("type", "function").put("function", fn));
                }
            }
        }
        JSONArray out = new JSONArray();
        for (int i = 0; i < tools.length(); i++) {
            JSONObject t = tools.optJSONObject(i);
            if (t == null) continue;
            if (!"function".equals(t.optString("type", ""))) {
                out.put(new JSONObject(t.toString()));
            } else {
                JSONObject fn = t.optJSONObject("function");
                JSONObject srcFn = fn != null ? fn : t;
                JSONObject dst = new JSONObject().put("type", "function");
                copyIfPresent(srcFn, dst, "name");
                copyIfPresent(srcFn, dst, "description");
                copyIfPresent(srcFn, dst, "parameters");
                copyIfPresent(srcFn, dst, "strict");
                out.put(dst);
            }
        }
        return out;
    }

    private static Object toResponsesToolChoice(Object choice) throws Exception {
        if (!(choice instanceof JSONObject)) return choice;
        JSONObject obj = (JSONObject) choice;
        if (!"function".equals(obj.optString("type", ""))) {
            return new JSONObject(obj.toString());
        }
        JSONObject fn = obj.optJSONObject("function");
        return new JSONObject()
            .put("type", "function")
            .put("name", fn == null ? obj.optString("name", "") : fn.optString("name", ""));
    }

    private static JSONObject toResponsesFormat(JSONObject fmt) throws Exception {
        if (fmt == null) return null;
        String type = fmt.optString("type", "");
        if ("json_object".equals(type)) {
            return new JSONObject().put("type", "json_object");
        }
        if (!"json_schema".equals(type)) return null;
        JSONObject js = fmt.optJSONObject("json_schema");
        if (js == null) return null;
        JSONObject out = new JSONObject().put("type", "json_schema");
        copyIfPresent(js, out, "name");
        copyIfPresent(js, out, "schema");
        copyIfPresent(js, out, "strict");
        return out;
    }

    private static Object toResponsesContent(Object content, String role) throws Exception {
        if (!(content instanceof JSONArray)) return content;
        JSONArray arr = (JSONArray) content;
        JSONArray out = new JSONArray();
        for (int i = 0; i < arr.length(); i++) {
            JSONObject part = arr.optJSONObject(i);
            if (part == null) {
                Object item = arr.opt(i);
                if (item != null && item != JSONObject.NULL) out.put(item);
                continue;
            }
            String type = part.optString("type", "");
            if ("text".equals(type)) {
                out.put(new JSONObject()
                    .put("type", "assistant".equals(role) ? "output_text" : "input_text")
                    .put("text", part.optString("text", "")));
            } else if ("image_url".equals(type)) {
                Object img = part.opt("image_url");
                boolean isObj = img instanceof JSONObject;
                String url = isObj ? ((JSONObject) img).optString("url", "") : String.valueOf(img != null ? img : "");
                JSONObject dst = new JSONObject().put("type", "input_image").put("image_url", url);
                if (isObj) copyIfPresent((JSONObject) img, dst, "detail");
                out.put(dst);
            } else {
                out.put(new JSONObject(part.toString()));
            }
        }
        return out;
    }

    private static String contentText(Object content) {
        if (content == null || content == JSONObject.NULL) return "";
        if (content instanceof String) return (String) content;
        if (content instanceof JSONArray) {
            StringBuilder sb = new StringBuilder();
            JSONArray arr = (JSONArray) content;
            for (int i = 0; i < arr.length(); i++) {
                JSONObject part = arr.optJSONObject(i);
                if (part != null) {
                    String type = part.optString("type", "");
                    if ("text".equals(type) || "input_text".equals(type)) {
                        if (sb.length() > 0) sb.append('\n');
                        sb.append(part.optString("text", ""));
                    }
                }
            }
            return sb.toString();
        }
        return String.valueOf(content);
    }

    private static String argumentsString(Object args) {
        if (args == null || args == JSONObject.NULL) return "{}";
        return args instanceof String ? (String) args : String.valueOf(args);
    }

    private static JSONObject toChatUsage(JSONObject usage) throws Exception {
        if (usage == null) return null;
        int inTok = usage.optInt("input_tokens", 0);
        int outTok = usage.optInt("output_tokens", 0);
        JSONObject out = new JSONObject()
            .put("prompt_tokens", inTok)
            .put("completion_tokens", outTok)
            .put("total_tokens", usage.optInt("total_tokens", inTok + outTok));
        JSONObject inDet = usage.optJSONObject("input_tokens_details");
        if (inDet != null && inDet.has("cached_tokens")) {
            out.put("prompt_tokens_details", new JSONObject().put("cached_tokens", inDet.optInt("cached_tokens", 0)));
        }
        JSONObject outDet = usage.optJSONObject("output_tokens_details");
        if (outDet != null && outDet.has("reasoning_tokens")) {
            out.put("completion_tokens_details", new JSONObject().put("reasoning_tokens", outDet.optInt("reasoning_tokens", 0)));
        }
        return out;
    }

    private static String finishReason(JSONObject resp) {
        JSONObject inc = resp.optJSONObject("incomplete_details");
        return (inc != null && "max_output_tokens".equals(inc.optString("reason", ""))) ? "length" : "stop";
    }

    private static int firstPositive(JSONObject obj, String... keys) {
        for (String k : keys) {
            int v = obj.optInt(k, 0);
            if (v > 0) return v;
        }
        return 0;
    }

    private static void copyIfPresent(JSONObject src, JSONObject dst, String key) throws Exception {
        if (!src.has(key) || src.opt(key) == JSONObject.NULL) return;
        dst.put(key, src.opt(key));
    }

    private static String normalizeBase(String base) {
        String s = base == null ? "" : base.trim();
        while (s.endsWith("/")) s = s.substring(0, s.length() - 1);
        if (s.endsWith("/responses")) s = s.substring(0, s.length() - "/responses".length());
        if (s.endsWith("/chat/completions")) s = s.substring(0, s.length() - "/chat/completions".length());
        return s.isEmpty() ? "https://api.openai.com/v1" : s;
    }

    private static String readAll(InputStream in) throws Exception {
        if (in == null) return "";
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) {
            out.write(buf, 0, n);
        }
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }

    private static String errorJson(String message, int code) {
        try {
            return new JSONObject()
                .put("error", new JSONObject().put("message", message).put("code", code))
                .toString();
        } catch (Exception e) {
            return "{\"error\":{\"message\":\"agy-responses error\"}}";
        }
    }

    private static String bodyOrError(int code, String body) throws Exception {
        if (body == null) body = "";
        return body.trim().startsWith("{") ? body : errorJson("provider " + code + ": " + body, code);
    }

    private static void writeJson(OutputStream out, int code, String body) throws Exception {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        OutputStreamWriter w = new OutputStreamWriter(out, StandardCharsets.UTF_8);
        w.write("HTTP/1.1 " + code + " " + ((code < 200 || code >= 300) ? "Error" : "OK") + "\r\n");
        w.write("Content-Type: application/json\r\nContent-Length: " + bytes.length + "\r\nConnection: close\r\n\r\n");
        w.flush();
        out.write(bytes);
        out.flush();
    }

    private static Writer beginSse(OutputStream out) throws Exception {
        OutputStreamWriter w = new OutputStreamWriter(out, StandardCharsets.UTF_8);
        w.write("HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n");
        w.flush();
        return w;
    }

    private static void writeSse(Writer writer, String data) throws Exception {
        writer.write("data: " + data + "\n\n");
        writer.flush();
    }
}
