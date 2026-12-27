#!/usr/bin/env python3
"""Leostryx PC Bridge for Windows + Antigravity Desktop (Wi-Fi / LAN).

Zero external dependencies (Python 3.9+ stdlib only).
Optional: `pip install qrcode` to print an ASCII QR code right in the terminal.

Usage on Windows:
    python leostryx_pc_bridge.py
    python leostryx_pc_bridge.py --port 48220
    python leostryx_pc_bridge.py --ls-url https://127.0.0.1:PORT --csrf TOKEN
"""

from __future__ import annotations

import argparse
import hmac
import http.server
import json
import os
import re
import secrets
import socket
import ssl
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Optional

SVC_PREFIX = "/exa.language_server_pb.LanguageServerService/"
TOKEN_FILE = Path(__file__).resolve().parent / ".bridge_token"


def _is_virtual_ip(ip: str) -> bool:
    return (
        ip.startswith("127.")
        or ip.startswith("169.254.")
        or ip.startswith("172.19.")  # sing-box / Clash / VPN TUN default
        or ip.startswith("172.18.")  # common Docker / VPN bridge
        or ip.startswith("198.18.")  # Clash fake-ip
    )


def get_lan_ips() -> list[str]:
    """Return candidate LAN IPv4 addresses, preferring Wi-Fi/Ethernet over VPN TUN."""
    found: list[str] = []
    # 1. On Windows, query physical/active IPv4 addresses via PowerShell.
    if os.name == "nt":
        data = _ps_json(
            "Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | "
            "Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } | "
            "Select-Object InterfaceAlias,IPAddress | ConvertTo-Json -Compress"
        )
        if isinstance(data, dict):
            data = [data]
        if isinstance(data, list):
            preferred: list[str] = []
            secondary: list[str] = []
            for row in data:
                if not isinstance(row, dict):
                    continue
                ip = str(row.get("IPAddress") or "").strip()
                alias = str(row.get("InterfaceAlias") or "").lower()
                if not ip:
                    continue
                is_virt = (
                    _is_virtual_ip(ip)
                    or any(k in alias for k in ("tun", "tap", "wsl", "vethernet", "docker", "virtual", "loopback", "vpn", "sing", "clash", "vmware", "vbox"))
                )
                if not is_virt and (ip.startswith("192.168.") or ip.startswith("10.") or "wi-fi" in alias or "wifi" in alias or "wireless" in alias or "беспровод" in alias or "ethernet" in alias):
                    if ip not in preferred:
                        preferred.append(ip)
                elif ip not in preferred and ip not in secondary:
                    secondary.append(ip)
            found.extend(preferred)
            found.extend(secondary)

    # 2. Fallback socket probe
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            ip = s.getsockname()[0]
            if ip and not ip.startswith("127.") and ip not in found:
                found.append(ip)
    except OSError:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if ip and not ip.startswith("127.") and ip not in found:
                found.append(ip)
    except OSError:
        pass

    # Final sort: non-virtual 192.168.* first
    found.sort(key=lambda ip: (
        1 if _is_virtual_ip(ip) else 0,
        0 if ip.startswith("192.168.") else (1 if ip.startswith("10.") else 2),
    ))
    return found or ["127.0.0.1"]


def get_lan_ip() -> str:
    return get_lan_ips()[0]


def load_or_create_token(explicit: Optional[str]) -> str:
    if explicit:
        return explicit.strip()
    try:
        if TOKEN_FILE.is_file():
            tok = TOKEN_FILE.read_text(encoding="utf-8").strip()
            if len(tok) >= 16:
                return tok
    except OSError:
        pass
    tok = secrets.token_urlsafe(24)
    try:
        TOKEN_FILE.write_text(tok + "\n", encoding="utf-8")
    except OSError:
        pass
    return tok


def _ps_json(script: str) -> Any:
    """Run a PowerShell snippet and parse JSON output on Windows."""
    if os.name != "nt":
        return None
    try:
        proc = subprocess.run(
            ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script],
            capture_output=True,
            text=True,
            timeout=10,
            encoding="utf-8",
            errors="replace",
        )
        out = (proc.stdout or "").strip()
        if not out:
            return None
        return json.loads(out)
    except Exception:
        return None


def _fetch_port_info(base_url: str, timeout: float = 1.0) -> tuple[int, str, str]:
    """GET / to detect server status and try extracting csrfToken from HTML/cookie."""
    ctx = None
    if base_url.startswith("https://"):
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
    req = urllib.request.Request(base_url.rstrip("/") + "/", method="GET")
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
            cookie = resp.headers.get("Set-Cookie") or ""
            body = resp.read(65536).decode("utf-8", errors="ignore")
            tok = ""
            for pat in (
                r'csrfToken["\']?\s*[:=]\s*["\']([^"\']+)["\']',
                r'csrf_token["\']?\s*[:=]\s*["\']([^"\']+)["\']',
                r'name=["\']csrf-?token["\']\s+content=["\']([^"\']+)["\']',
                r'csrfToken=([^;\s]+)',
            ):
                m = re.search(pat, body + "\n" + cookie, re.I)
                if m and m.group(1):
                    tok = m.group(1).strip()
                    break
            return resp.status, tok, ""
    except urllib.error.HTTPError as e:
        return e.code, "", ""
    except Exception as e:
        return 0, "", type(e).__name__


def _ls_probe(base_url: str, csrf: str, timeout: float = 1.2) -> tuple[bool, int]:
    """Verify a candidate LanguageServerService endpoint responds."""
    url = base_url.rstrip("/") + SVC_PREFIX + "GetAllCascadeTrajectories"
    data = b"{}"
    headers = {"Content-Type": "application/json"}
    if csrf:
        headers["x-codeium-csrf-token"] = csrf
    req = urllib.request.Request(url, data=data, method="POST", headers=headers)
    ctx = None
    if url.startswith("https://"):
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
            return (200 <= resp.status < 300), resp.status
    except urllib.error.HTTPError as e:
        return (e.code not in (401, 403, 404, 405)), e.code
    except Exception:
        return False, 0


class DesktopTarget:
    """Auto-discovers and caches the local Antigravity Desktop language_server."""

    def __init__(self, explicit_url: Optional[str] = None, explicit_csrf: Optional[str] = None):
        self.explicit_url = explicit_url.rstrip("/") if explicit_url else None
        self.explicit_csrf = explicit_csrf
        self._lock = threading.Lock()
        self._url: Optional[str] = self.explicit_url
        self._csrf: Optional[str] = self.explicit_csrf
        self._last_probe = 0.0
        self._ctx = ssl.create_default_context()
        self._ctx.check_hostname = False
        self._ctx.verify_mode = ssl.CERT_NONE

    def _scan_daemon_files(self) -> tuple[Optional[str], Optional[str]]:
        """Read Antigravity Desktop discovery files (~/.gemini/antigravity/daemon/hub_*.json)."""
        roots = [
            Path.home() / ".gemini" / "antigravity" / "daemon",
            Path.home() / ".gemini" / "antigravity-app" / "daemon",
        ]
        cands: list[Path] = []
        for r in roots:
            if r.is_dir():
                cands.extend(r.glob("hub_*.json"))
                cands.extend(r.glob("ls_*.json"))
        # Newest first
        cands.sort(key=lambda p: p.stat().st_mtime if p.exists() else 0.0, reverse=True)
        for p in cands[:20]:
            try:
                d = json.loads(p.read_text(encoding="utf-8", errors="ignore"))
            except Exception:
                continue
            csrf = str(d.get("csrfToken") or "").strip()
            https_port = d.get("httpsPort")
            http_port = d.get("httpPort")
            for scheme, port in (("http", http_port), ("https", https_port)):
                if not port:
                    continue
                cand = f"{scheme}://127.0.0.1:{int(port)}"
                ok, pcode = _ls_probe(cand, csrf)
                if ok:
                    return cand, csrf
        return None, None

    def discover(self, force: bool = False) -> tuple[Optional[str], Optional[str]]:
        with self._lock:
            now = time.monotonic()
            if self.explicit_url:
                return self.explicit_url, self.explicit_csrf or ""
            if not force and self._url and self._csrf and (now - self._last_probe < 15.0):
                return self._url, self._csrf
            self._last_probe = now

        # Fast path: official daemon discovery JSON (has exact port + csrfToken)
        url, csrf = self._scan_daemon_files()
        if not url:
            url, csrf = self._scan_windows_processes()
        with self._lock:
            if url:
                self._url, self._csrf = url, csrf or ""
            return self._url, self._csrf

    def _scan_windows_processes(self) -> tuple[Optional[str], Optional[str]]:
        procs = _ps_json(
            "Get-CimInstance Win32_Process | "
            "Where-Object { $_.CommandLine -and ($_.Name -like '*language_server*' -or $_.Name -like '*antigravity*' -or $_.Name -like '*cortex*' -or $_.CommandLine -like '*csrf_token*') } | "
            "Select-Object ProcessId,Name,CommandLine | ConvertTo-Json -Compress"
        )
        self.last_diag: list[str] = []
        if not procs:
            self.last_diag.append("no matching processes found")
            return None, None
        if isinstance(procs, dict):
            procs = [procs]

        for p in procs:
            pid = p.get("ProcessId")
            name = str(p.get("Name") or "")
            cmd = str(p.get("CommandLine") or "")
            if not pid or not cmd:
                continue
            m = re.search(r"--csrf[-_]token[=\s]+\"?([A-Za-z0-9._-]+)\"?", cmd)
            csrf = m.group(1) if m else ""
            is_ls = "language_server" in name.lower()
            if not csrf and not is_ls:
                self.last_diag.append(f"pid={pid} ({name}): no --csrf_token in CommandLine")
                continue

            ports_data = _ps_json(
                f"Get-NetTCPConnection -State Listen -OwningProcess {int(pid)} -ErrorAction SilentlyContinue | "
                "Select-Object -ExpandProperty LocalPort | Sort-Object -Unique | ConvertTo-Json -Compress"
            )
            ports: list[int] = []
            if isinstance(ports_data, int):
                ports = [ports_data]
            elif isinstance(ports_data, list):
                ports = [int(x) for x in ports_data if isinstance(x, (int, str)) and str(x).isdigit()]

            # Also check explicit port flags if present
            for pm in re.finditer(r"--(?:extension_server_port|server_port|http_port|https_port|port)[=\s]+(\d+)", cmd):
                ep = int(pm.group(1))
                if ep not in ports:
                    ports.insert(0, ep)

            safe_cmd = re.sub(r"(--csrf[-_]token[=\s]+)\"?[A-Za-z0-9._-]+\"?", r"\1[REDACTED]", cmd)
            self.last_diag.append(f"pid={pid} ({name}): csrf={'ok' if csrf else 'empty'}, ports={ports}")
            if is_ls and not csrf:
                self.last_diag.append(f"  cmd: {safe_cmd}")
            for port in ports:
                for scheme in ("https", "http"):
                    cand = f"{scheme}://127.0.0.1:{port}"
                    code_get, html_tok, err_get = _fetch_port_info(cand)
                    tokens_to_try = [t for t in [csrf, html_tok, "", "agy-standalone-token"] if t is not None]
                    # deduplicate preserving order
                    seen_t: set[str] = set()
                    uniq_tokens = []
                    for t in tokens_to_try:
                        if t not in seen_t:
                            seen_t.add(t)
                            uniq_tokens.append(t)
                    best_code = 0
                    for tok in uniq_tokens:
                        ok, pcode = _ls_probe(cand, tok)
                        if pcode:
                            best_code = pcode
                        if ok:
                            return cand, tok
                    if code_get or best_code:
                        self.last_diag.append(f"  probe {cand}: GET={code_get or err_get} POST={best_code}")
        return None, None

    def call_rpc(self, method: str, payload: dict[str, Any], timeout: float = 25.0) -> dict[str, Any]:
        url, csrf = self.discover(force=False)
        if not url:
            url, csrf = self.discover(force=True)
        if not url:
            raise RuntimeError("Antigravity Desktop language_server not found. Make sure Antigravity Desktop is running.")

        def _do(base_url: str, tok: str) -> dict[str, Any]:
            full = base_url.rstrip("/") + SVC_PREFIX + method
            body = json.dumps(payload).encode("utf-8")
            req = urllib.request.Request(
                full,
                data=body,
                method="POST",
                headers={
                    "Content-Type": "application/json",
                    "x-codeium-csrf-token": tok or "",
                },
            )
            ctx = self._ctx if full.startswith("https://") else None
            with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
                raw = resp.read().decode("utf-8", errors="replace")
                return json.loads(raw) if raw.strip() else {}

        try:
            return _do(url, csrf or "")
        except urllib.error.HTTPError as http_err:
            # HTTP 4xx/5xx means the server IS reachable — never stall re-scanning all ports.
            detail = ""
            try:
                detail = http_err.read().decode("utf-8", errors="replace").strip()
            except Exception:
                pass
            raise RuntimeError(f"HTTP {http_err.code}: {detail or http_err.reason}") from http_err
        except Exception as first_err:
            if not self.explicit_url:
                url2, csrf2 = self.discover(force=True)
                if url2 and (url2 != url or csrf2 != csrf):
                    return _do(url2, csrf2 or "")
            raise first_err


def _cascade_title(info: dict[str, Any], cid: str) -> str:
    ann = info.get("annotations")
    if isinstance(ann, dict) and str(ann.get("title") or "").strip():
        return str(ann["title"]).strip()
    return str(info.get("summary") or info.get("title") or cid[:8])


def normalize_cascades(raw: dict[str, Any]) -> list[dict[str, Any]]:
    summaries = raw.get("trajectorySummaries") or raw.get("summaries") or {}
    out: list[dict[str, Any]] = []
    if isinstance(summaries, dict):
        for cid, info in summaries.items():
            if not isinstance(info, dict):
                continue
            out.append({
                "id": cid,
                "title": _cascade_title(info, cid),
                "status": str(info.get("status") or ""),
                "updatedAt": str(info.get("lastModifiedTime") or info.get("updatedAt") or ""),
                "stepCount": int(info.get("stepCount") or 0),
            })
    elif isinstance(summaries, list):
        for info in summaries:
            if not isinstance(info, dict):
                continue
            cid = str(info.get("cascadeId") or info.get("id") or "")
            if not cid:
                continue
            out.append({
                "id": cid,
                "title": _cascade_title(info, cid),
                "status": str(info.get("status") or ""),
                "updatedAt": str(info.get("lastModifiedTime") or info.get("updatedAt") or ""),
                "stepCount": int(info.get("stepCount") or 0),
            })
    out.sort(key=lambda x: x["updatedAt"], reverse=True)
    return out[:40]


def _find_key(obj: Any, keys: tuple) -> str:
    """Первый непустой строковый ключ из keys в произвольной вложенности."""
    if isinstance(obj, dict):
        for k in keys:
            v = obj.get(k)
            if isinstance(v, str) and v.strip():
                return v.strip()
        for v in obj.values():
            r = _find_key(v, keys)
            if r:
                return r
    elif isinstance(obj, list):
        for v in obj:
            r = _find_key(v, keys)
            if r:
                return r
    return ""


def _find_list(obj: Any, key: str) -> list:
    if isinstance(obj, dict):
        v = obj.get(key)
        if isinstance(v, list) and v:
            return v
        for x in obj.values():
            r = _find_list(x, key)
            if r:
                return r
    elif isinstance(obj, list):
        for x in obj:
            r = _find_list(x, key)
            if r:
                return r
    return []


def normalize_steps(raw: dict[str, Any]) -> tuple[list[dict[str, Any]], bool]:
    """Convert Antigravity trajectory steps into clean chat entries."""
    steps = raw.get("steps") or []
    messages: list[dict[str, Any]] = []
    running = False

    for idx, st in enumerate(steps):
        if not isinstance(st, dict):
            continue
        status = str(st.get("status") or "")
        if "RUNNING" in status or "IN_PROGRESS" in status or "PENDING" in status or "WAITING" in status:
            running = True

        step_type = str(st.get("type") or "")
        ri = st.get("requestedInteraction")
        if isinstance(ri, dict) and ri and ("WAIT" in status or "PENDING" in status or not status):
            inner = ri.get("interaction") if isinstance(ri.get("interaction"), dict) else ri
            kind = next((k for k in inner.keys() if k not in ("trajectoryId", "stepIndex")), "permission")
            detail = _find_key(st, ("commandLine", "proposedCommandLine", "absolutePathUri", "target", "url", "question"))
            if kind == "askQuestion":
                running = True
                qs = []
                for q in _find_list(st, "questions"):
                    if not isinstance(q, dict):
                        continue
                    opts = []
                    for oi, o in enumerate(q.get("options") or []):
                        if isinstance(o, dict):
                            opts.append({"id": str(o.get("id") if o.get("id") not in (None, "") else oi), "text": str(o.get("text") or o.get("label") or "")})
                        else:
                            opts.append({"id": str(oi), "text": str(o)})
                    qs.append({"question": str(q.get("question") or ""), "options": opts,
                               "multi": bool(q.get("multiSelect") or q.get("allowMultiple"))})
                if not qs:
                    qs = [{"question": detail or "?", "options": [], "multi": False}]
                messages.append({"id": f"q_{idx}", "role": "question", "stepIndex": idx, "kind": kind,
                                 "questions": qs, "status": status})
            else:
                running = True
                messages.append({
                    "id": f"c_{idx}", "role": "confirm", "stepIndex": idx, "kind": kind,
                    "text": detail or step_type.replace("CORTEX_STEP_TYPE_", "").lower() or "action",
                    "status": status,
                })
        # User input
        ui = st.get("userInput")
        if isinstance(ui, dict):
            parts = []
            for item in ui.get("items") or []:
                if isinstance(item, dict) and item.get("text"):
                    parts.append(str(item["text"]))
            text = "".join(parts).strip() or str(ui.get("userResponse") or "").strip()
            raw_media = ui.get("media") if isinstance(ui.get("media"), list) else (st.get("media") if isinstance(st.get("media"), list) else [])
            media_out = []
            for mi, m_item in enumerate(raw_media):
                if not isinstance(m_item, dict):
                    continue
                mime = str(m_item.get("mimeType") or "application/octet-stream")
                inline = str(m_item.get("inlineData") or "")
                uri = str(m_item.get("uri") or "")
                desc = str(m_item.get("description") or m_item.get("name") or "")
                if inline or uri or desc:
                    entry_m: dict[str, Any] = {"mimeType": mime, "stepIndex": idx, "mediaIndex": mi}
                    # Keep /api/cascades/steps compact so termrun never truncates; full images load via /api/cascades/media.
                    if inline:
                        entry_m["size"] = len(inline)
                        if len(inline) <= 12000:
                            entry_m["inlineData"] = inline
                        else:
                            entry_m["omitted"] = True
                    if uri:
                        entry_m["hasUri"] = True
                    if desc:
                        entry_m["name"] = desc
                    elif uri:
                        entry_m["name"] = uri.replace("\\", "/").rsplit("/", 1)[-1]
                    media_out.append(entry_m)
            if text or media_out:
                msg_obj: dict[str, Any] = {"id": f"u_{idx}", "role": "user", "text": text, "status": status}
                if media_out:
                    msg_obj["media"] = media_out
                messages.append(msg_obj)
            continue

        # Assistant response
        pr = st.get("plannerResponse")
        if isinstance(pr, dict):
            text = str(pr.get("modifiedResponse") or pr.get("response") or "").strip()
            thinking = str(pr.get("rawThinking") or pr.get("thinking") or "").strip()
            thinking_dur = str(pr.get("thinkingDuration") or "").strip()
            if text or thinking:
                msg_a: dict[str, Any] = {"id": f"a_{idx}", "role": "assistant", "text": text, "status": status}
                if thinking:
                    msg_a["thinking"] = thinking
                if thinking_dur:
                    msg_a["thinkingDuration"] = thinking_dur
                messages.append(msg_a)
            continue

        # Error message
        em = st.get("errorMessage")
        if isinstance(em, dict):
            err_obj = em.get("error") or {}
            if not isinstance(err_obj, dict):
                err_obj = {}
            user_msg = str(err_obj.get("userErrorMessage") or "").strip()
            short_error = str(err_obj.get("shortError") or "").strip()
            full_error = str(err_obj.get("fullError") or "").strip()
            error_code = str(err_obj.get("errorCode") or err_obj.get("code") or "").strip()
            msg = user_msg or short_error or str(em.get("message") or "").strip() or full_error
            if msg:
                messages.append({
                    "id": f"e_{idx}", "role": "error", "text": msg, "status": status,
                    "shortError": short_error, "fullError": full_error,
                    "userErrorMessage": user_msg, "errorCode": error_code,
                })
            continue

        # Tool / command steps (compact summary)
        meta = st.get("metadata") or {}
        tool_name = str(meta.get("toolCall", {}).get("name") or "") if isinstance(meta, dict) else ""
        if tool_name or ("RUN_COMMAND" in step_type or "VIEW_FILE" in step_type or "CODE_ACTION" in step_type):
            label = tool_name or step_type.replace("CORTEX_STEP_TYPE_", "").lower()
            messages.append({"id": f"t_{idx}", "role": "tool", "text": label, "status": status})

    return messages, running


def _collect_models(obj: Any, out: list) -> None:
    """Рекурсивно собирает строки MODEL_* из любого ответа LS."""
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k in ("model", "chatModel", "requestedModel", "planModel") and isinstance(v, str) and v.startswith("MODEL_"):
                out.append(v)
            else:
                _collect_models(v, out)
    elif isinstance(obj, list):
        for v in obj:
            _collect_models(v, out)


def resolve_default_model(target: "DesktopTarget") -> str:
    """Определяет модель по умолчанию: GetUserStatus -> конфиги -> последний чат."""
    try:
        raw = target.call_rpc("GetUserStatus", {})
        us = raw.get("userStatus") or raw
        data = us.get("cascadeModelConfigData") or {}
        mo = (data.get("defaultOverrideModelConfig") or {}).get("modelOrAlias") or {}
        mid = str(mo.get("model") or mo.get("alias") or "").strip()
        if mid:
            return mid
        for item in data.get("clientModelConfigs") or []:
            if isinstance(item, dict) and not item.get("disabled"):
                mo = item.get("modelOrAlias") or {}
                mid = str(mo.get("model") or mo.get("alias") or "").strip()
                if mid:
                    return mid
        found: list = []
        _collect_models(us, found)
        if found:
            return found[0]
    except Exception as exc:
        sys.stdout.write(f"[MODEL] GetUserStatus failed: {exc}\n")
    for method in ("GetCascadeModelConfigs", "GetCommandModelConfigs"):
        try:
            found = []
            _collect_models(target.call_rpc(method, {}), found)
            if found:
                return found[0]
        except Exception:
            pass
    try:
        lst = normalize_cascades(target.call_rpc("GetAllCascadeTrajectories", {}))
        for item in lst[:3]:
            found = []
            _collect_models(target.call_rpc("GetCascadeTrajectory", {"cascadeId": item.get("id")}), found)
            if found:
                return found[-1]
    except Exception:
        pass
    return ""


def make_handler(target: DesktopTarget, token: str):
    class BridgeHandler(http.server.BaseHTTPRequestHandler):
        def log_message(self, fmt: str, *args: Any) -> None:
            sys.stdout.write(f"[{time.strftime('%H:%M:%S')}] {self.address_string()} {fmt % args}\n")
            sys.stdout.flush()

        def _send_cors(self) -> None:
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Leostryx-Token")
            self.send_header("Cache-Control", "no-store")

        def _json(self, code: int, payload: dict[str, Any]) -> None:
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self._send_cors()
            self.end_headers()
            self.wfile.write(body)

        def _authorized(self) -> bool:
            auth = self.headers.get("Authorization", "")
            cand = ""
            if auth.lower().startswith("bearer "):
                cand = auth[7:].strip()
            if not cand:
                cand = self.headers.get("X-Leostryx-Token", "").strip()
            if not cand:
                return False
            return hmac.compare_digest(cand, token)

        def _read_body(self) -> dict[str, Any]:
            length = int(self.headers.get("Content-Length", "0") or 0)
            if length <= 0:
                return {}
            if length > 2 * 1024 * 1024:
                raise ValueError("Payload too large")
            raw = self.rfile.read(length).decode("utf-8", errors="replace")
            return json.loads(raw) if raw.strip() else {}

        def do_OPTIONS(self) -> None:
            self.send_response(204)
            self._send_cors()
            self.end_headers()

        def do_GET(self) -> None:
            path = urllib.parse.urlparse(self.path).path
            if path == "/api/health":
                if not self._authorized():
                    self._json(401, {"ok": False, "error": "Unauthorized"})
                    return
                with target._lock:
                    ls_url = target._url
                self._json(200, {
                    "ok": True,
                    "bridge": "leostryx-pc-bridge/1.1",
                    "hostname": socket.gethostname(),
                    "desktopFound": bool(ls_url),
                })
                return

            if not self._authorized():
                self._json(401, {"ok": False, "error": "Unauthorized"})
                return

            if path == "/api/models":
                try:
                    raw = target.call_rpc("GetUserStatus", {})
                    us = raw.get("userStatus") or raw
                    cc = us.get("cascadeModelConfigData") or {}
                    configs = cc.get("clientModelConfigs") or []
                    models: list[dict[str, str]] = []
                    seen: set[str] = set()
                    for item in configs:
                        if not isinstance(item, dict):
                            continue
                        label = str(item.get("label") or "").strip()
                        mo = item.get("modelOrAlias") or {}
                        mid = str(mo.get("model") or mo.get("alias") or label).strip()
                        if not mid or mid in seen:
                            continue
                        seen.add(mid)
                        models.append({"id": mid, "label": label or mid})
                    self._json(200, {"ok": True, "models": models})
                except Exception as e:
                    self._json(200, {"ok": True, "models": [], "warning": str(e)})
                return

            if path == "/api/cascades":
                try:
                    raw = target.call_rpc("GetAllCascadeTrajectories", {})
                    self._json(200, {"ok": True, "cascades": normalize_cascades(raw)})
                except Exception as e:
                    self._json(502, {"ok": False, "error": str(e)})
                return

            self._json(404, {"ok": False, "error": "Not found"})

        def do_POST(self) -> None:
            if not self._authorized():
                self._json(401, {"ok": False, "error": "Unauthorized"})
                return
            path = urllib.parse.urlparse(self.path).path
            try:
                body = self._read_body()
            except Exception as e:
                self._json(400, {"ok": False, "error": f"Invalid JSON: {e}"})
                return

            try:
                if path == "/api/cascades/new":
                    raw = target.call_rpc("StartCascade", {
                        "source": "CORTEX_TRAJECTORY_SOURCE_CASCADE_CLIENT",
                    })
                    cid = str(raw.get("cascadeId") or "")
                    if not cid:
                        raise RuntimeError(f"Unexpected StartCascade response: {raw}")
                    self._json(200, {"ok": True, "cascadeId": cid})
                    return

                if path == "/api/cascades/send":
                    cid = str(body.get("cascadeId") or "").strip()
                    text = str(body.get("text") or "").strip()
                    imgs = body.get("media") if isinstance(body.get("media"), list) else body.get("images")
                    clean_media = (
                        [{"mimeType": str(i.get("mimeType") or "application/octet-stream"),
                          "inlineData": str(i.get("inlineData") or i.get("base64Data") or "")}
                         for i in imgs[:10] if isinstance(i, dict) and (i.get("inlineData") or i.get("base64Data"))]
                        if isinstance(imgs, list) else []
                    )
                    if not text and not clean_media:
                        self._json(400, {"ok": False, "error": "Empty message"})
                        return
                    if not cid:
                        started = target.call_rpc("StartCascade", {
                            "source": "CORTEX_TRAJECTORY_SOURCE_CASCADE_CLIENT",
                        })
                        cid = str(started.get("cascadeId") or "")
                    payload = {
                        "cascadeId": cid,
                        "items": [{"text": text}] if text else [],
                    }
                    if clean_media:
                        payload["media"] = clean_media
                    cc = body.get("cascadeConfig")
                    if not isinstance(cc, dict):
                        cc = {}
                    model_id = str(body.get("model") or "").strip()
                    thinking = str(body.get("thinking") or "").strip()
                    if not model_id:
                        model_id = resolve_default_model(target)
                    if model_id or thinking:
                        pc = cc.setdefault("plannerConfig", {})
                        if model_id:
                            pc["planModel"] = model_id
                            pc["requestedModel"] = {"model": model_id}
                        if thinking and thinking != "auto":
                            pc["thinkingLevel"] = thinking.upper()
                    access = str(body.get("access") or "").strip().lower()
                    policy = {"ask": "CASCADE_COMMANDS_AUTO_EXECUTION_OFF", "auto": "CASCADE_COMMANDS_AUTO_EXECUTION_AUTO",
                              "turbo": "CASCADE_COMMANDS_AUTO_EXECUTION_EAGER"}.get(access)
                    if policy:
                        pc = cc.setdefault("plannerConfig", {})
                        tc = pc.setdefault("toolConfig", {})
                        tc.setdefault("runCommand", {})["autoCommandConfig"] = {"autoExecutionPolicy": policy}
                    if cc:
                        payload["cascadeConfig"] = cc
                    if not model_id:
                        self._json(400, {"ok": False, "error": "Не удалось определить модель на ПК. Выберите модель вручную в списке (✦ Авто → конкретная) и повторите."})
                        return
                    sys.stdout.write(f"[SEND] cid={cid[:8]} model={model_id or 'NONE'} thinking={thinking or 'auto'} media={len(clean_media)}\n")
                    sys.stdout.flush()
                    target.call_rpc("SendUserCascadeMessage", payload)
                    self._json(200, {"ok": True, "cascadeId": cid})
                    return

                if path == "/api/cascades/steps":
                    import hashlib as _hl
                    cid = str(body.get("cascadeId") or "").strip()
                    if not cid:
                        self._json(400, {"ok": False, "error": "Missing cascadeId"})
                        return
                    raw = target.call_rpc("GetCascadeTrajectorySteps", {"cascadeId": cid})
                    messages, running = normalize_steps(raw)
                    encoded = json.dumps({"messages": messages, "running": running}, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
                    rev = _hl.sha1(encoded).hexdigest()[:16]
                    if str(body.get("rev") or "") == rev:
                        self._json(200, {"ok": True, "cascadeId": cid, "unchanged": True, "rev": rev, "running": running})
                        return
                    self._json(200, {"ok": True, "cascadeId": cid, "rev": rev, "messages": messages, "running": running})
                    return

                if path == "/api/cascades/media":
                    import base64 as _b64
                    cid = str(body.get("cascadeId") or "").strip()
                    try:
                        step_idx = int(body.get("stepIndex"))
                        media_idx = int(body.get("mediaIndex") or 0)
                    except Exception:
                        self._json(400, {"ok": False, "error": "Invalid stepIndex/mediaIndex"})
                        return
                    if not cid or step_idx < 0 or media_idx < 0:
                        self._json(400, {"ok": False, "error": "Missing cascadeId/stepIndex"})
                        return
                    raw = target.call_rpc("GetCascadeTrajectorySteps", {"cascadeId": cid})
                    steps = raw.get("steps") or []
                    if step_idx >= len(steps) or not isinstance(steps[step_idx], dict):
                        self._json(404, {"ok": False, "error": "Step not found"})
                        return
                    st = steps[step_idx]
                    ui = st.get("userInput") if isinstance(st.get("userInput"), dict) else {}
                    raw_media = ui.get("media") if isinstance(ui.get("media"), list) else (st.get("media") if isinstance(st.get("media"), list) else [])
                    if media_idx >= len(raw_media) or not isinstance(raw_media[media_idx], dict):
                        self._json(404, {"ok": False, "error": "Media not found"})
                        return
                    m_item = raw_media[media_idx]
                    mime = str(m_item.get("mimeType") or "application/octet-stream")
                    inline = str(m_item.get("inlineData") or "")
                    if inline:
                        self._json(200, {"ok": True, "mimeType": mime, "inlineData": inline})
                        return
                    uri = str(m_item.get("uri") or "")
                    if not uri:
                        self._json(404, {"ok": False, "error": "No media data or uri"})
                        return
                    parsed_u = urllib.parse.urlparse(uri)
                    if parsed_u.scheme == "file":
                        fpath = urllib.parse.unquote(parsed_u.path or "")
                        if os.name == "nt" and len(fpath) >= 3 and fpath[0] == "/" and fpath[2] == ":":
                            fpath = fpath[1:]
                    else:
                        fpath = uri
                    if not os.path.isfile(fpath):
                        self._json(404, {"ok": False, "error": f"File not found on PC: {os.path.basename(fpath)}"})
                        return
                    if os.path.getsize(fpath) > 6 * 1024 * 1024:
                        self._json(413, {"ok": False, "error": "Media too large (>6 MB)"})
                        return
                    with open(fpath, "rb") as mf:
                        data_b64 = _b64.b64encode(mf.read()).decode("ascii")
                    self._json(200, {"ok": True, "mimeType": mime, "inlineData": data_b64, "name": os.path.basename(fpath)})
                    return

                if path == "/api/cascades/cancel":
                    cid = str(body.get("cascadeId") or "").strip()
                    if not cid:
                        self._json(400, {"ok": False, "error": "Missing cascadeId"})
                        return
                    target.call_rpc("CancelCascadeInvocation", {"cascadeId": cid})
                    self._json(200, {"ok": True})
                    return

                if path in ("/api/cascades/delete", "/api/cascades/rename"):
                    cid = str(body.get("cascadeId") or "").strip()
                    if not cid:
                        self._json(400, {"ok": False, "error": "Missing cascadeId"})
                        return
                    if path.endswith("delete"):
                        attempts = [("DeleteCascadeTrajectory", {"cascadeId": cid})]
                    else:
                        title = str(body.get("title") or "").strip()[:200]
                        if not title:
                            self._json(400, {"ok": False, "error": "Empty title"})
                            return
                        attempts = [
                            ("UpdateConversationAnnotations", {"cascadeIds": [cid], "annotations": {"title": title}, "mergeAnnotations": True}),
                            ("UpdateConversationAnnotations", {"cascadeId": cid, "annotations": {"title": title}, "mergeAnnotations": True}),
                            ("RenameCascade", {"cascadeId": cid, "title": title}),
                            ("SetCascadeTitle", {"cascadeId": cid, "title": title}),
                        ]
                    last = ""
                    for method, pl in attempts:
                        try:
                            target.call_rpc(method, pl)
                            self._json(200, {"ok": True})
                            return
                        except Exception as exc:
                            last = f"{method}: {exc}"
                            sys.stdout.write(f"[CHAT-OP] {last}\n")
                    self._json(502, {"ok": False, "error": last})
                    return

                if path == "/api/cascades/interact":
                    cid = str(body.get("cascadeId") or "").strip()
                    try:
                        step_index = int(body.get("stepIndex"))
                    except Exception:
                        step_index = -1
                    if not cid or step_index < 0:
                        self._json(400, {"ok": False, "error": "Missing cascadeId/stepIndex"})
                        return
                    allow = bool(body.get("allow"))
                    kind = str(body.get("kind") or "permission")
                    scope_raw = str(body.get("scope") or "once").strip().lower()
                    traj_cache = getattr(target, "_traj_cache", None)
                    if not isinstance(traj_cache, dict):
                        traj_cache = {}
                        setattr(target, "_traj_cache", traj_cache)
                    traj = traj_cache.get(cid)
                    if not traj:
                        traj = _find_key(target.call_rpc("GetCascadeTrajectory", {"cascadeId": cid}), ("trajectoryId",))
                        if traj:
                            traj_cache[cid] = traj
                    if kind == "askQuestion":
                        resp = []
                        for r in body.get("responses") or []:
                            r = r if isinstance(r, dict) else {}
                            write_in = str(r.get("writeInResponse") if r.get("writeInResponse") is not None else (r.get("writeIn") or ""))
                            sel_ids = [str(x) for x in (r.get("selectedOptionIds") or [])]
                            skipped = bool(r.get("skipped", False))
                            if not allow:
                                skipped = True
                            resp.append({
                                "selectedOptionIds": sel_ids,
                                "writeInResponse": write_in,
                                "skipped": skipped,
                            })
                        val = {"responses": resp, "cancelled": not allow}
                        payload = {"cascadeId": cid, "interaction": {"trajectoryId": traj, "stepIndex": step_index, kind: val}}
                        sys.stdout.write(f"[INTERACT] cid={cid[:8]} step={step_index} askQuestion cancelled={not allow}\n")
                        target.call_rpc("HandleCascadeUserInteraction", payload)
                        self._json(200, {"ok": True})
                        return
                    scope_map = {
                        "once": "PERMISSION_SCOPE_ONCE",
                        "conversation": "PERMISSION_SCOPE_CONVERSATION",
                        "always": "PERMISSION_SCOPE_ALWAYS",
                    }
                    val: dict[str, Any] = {"allow": allow, "scope": scope_map.get(scope_raw, "PERMISSION_SCOPE_ONCE")}
                    if kind == "filePermission":
                        steps_raw = target.call_rpc("GetCascadeTrajectorySteps", {"cascadeId": cid, "startIndex": step_index, "endIndex": step_index + 1})
                        steps_list = steps_raw.get("steps") or []
                        step = steps_list[0] if len(steps_list) == 1 else (steps_list[step_index] if step_index < len(steps_list) else {})
                        path_uri = _find_key(step, ("absolutePathUri",))
                        if path_uri:
                            val["absolutePathUri"] = path_uri
                    payload = {"cascadeId": cid, "interaction": {"trajectoryId": traj, "stepIndex": step_index, kind: val}}
                    sys.stdout.write(f"[INTERACT] cid={cid[:8]} step={step_index} kind={kind} allow={allow} scope={val['scope']}\n")
                    target.call_rpc("HandleCascadeUserInteraction", payload)
                    self._json(200, {"ok": True})
                    return

                self._json(404, {"ok": False, "error": "Not found"})
            except Exception as e:
                self._json(502, {"ok": False, "error": str(e)})

    return BridgeHandler


def print_qr_if_available(pair_url: str) -> None:
    try:
        import qrcode  # type: ignore
    except ImportError:
        return
    qr = qrcode.QRCode(border=1)
    qr.add_data(pair_url)
    qr.make(fit=True)
    qr.print_ascii(invert=True)


def main() -> int:
    parser = argparse.ArgumentParser(description="Leostryx PC Bridge for Windows + Antigravity Desktop")
    parser.add_argument("--host", default="0.0.0.0", help="Bind address (default: 0.0.0.0)")
    parser.add_argument("--port", type=int, default=48220, help="Listen port (default: 48220)")
    parser.add_argument("--token", default=None, help="Pairing token (default: auto-generated and saved)")
    parser.add_argument("--ls-url", default=None, help="Override Antigravity Desktop language_server URL")
    parser.add_argument("--csrf", default=None, help="Override x-codeium-csrf-token")
    args = parser.parse_args()

    token = load_or_create_token(args.token)
    lan_ips = get_lan_ips()
    lan_ip = lan_ips[0]
    hostname = socket.gethostname()
    base_url = f"http://{lan_ip}:{args.port}"
    pair_link = "leostryx://pair?" + urllib.parse.urlencode({
        "url": base_url,
        "token": token,
        "name": hostname,
    })

    target = DesktopTarget(explicit_url=args.ls_url, explicit_csrf=args.csrf)
    ls_url, _ = target.discover(force=True)

    print("=" * 64)
    print("Leostryx PC Bridge (Windows + Antigravity Desktop)")
    print("=" * 64)
    print(f"PC LAN URL : {base_url}")
    if len(lan_ips) > 1:
        print(f"Other IPs  : {', '.join(lan_ips[1:])}")
    print(f"PC Name    : {hostname}")
    print(f"Desktop LS : {ls_url or 'NOT FOUND (start Antigravity Desktop)'}")
    if not ls_url and getattr(target, "last_diag", None):
        for line in target.last_diag[:6]:
            print(f"  diag: {line}")
    print()
    print("Pairing link (paste in Leostryx -> Remote Control -> Antigravity on PC):")
    print(pair_link)
    print()
    print_qr_if_available(pair_link)
    print("Firewall (if phone cannot connect, run in Admin PowerShell once):")
    print(f'  New-NetFirewallRule -DisplayName "Leostryx PC Bridge" -Direction Inbound -Protocol TCP -LocalPort {args.port} -Action Allow')
    print("=" * 64)
    sys.stdout.flush()

    server = http.server.ThreadingHTTPServer((args.host, args.port), make_handler(target, token))
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
