# Leostryx Bridge for Windows — Документ разработки (ТЗ)

> **Назначение:** самодостаточная спецификация для агента в Antigravity Desktop на Windows.
> На её основе можно сразу реализовать настольное приложение **`LeostryxBridge.exe`**, которое соединяет **Antigravity Desktop** на ПК с мобильным приложением **Leostryx (Android)** по Wi-Fi/LAN и (опционально) через интернет.

---

## 1. Цель и общая архитектура

Заменить консольный скрипт `start_windows.bat` + `leostryx_pc_bridge.py` на удобное **Windows-приложение в системном трее**, которое:
- не требует установленного Python у пользователя (один `.exe`);
- автоматически находит запущенный **Antigravity Desktop**;
- показывает чёткий **PNG QR-код** и ссылку сопряжения `leostryx://pair?...`;
- управляет доступом (Только Wi-Fi / Tailscale / Интернет через `cloudflared` HTTPS);
- показывает живой статус, подключённые запросы, лог ошибок и кнопку добавления правила Брандмауэра Windows;
- **на 100% сохраняет совместимость** с текущим API-протоколом Android-клиента Leostryx (`agy_remote_control.js`).

```text
┌─────────────────────────┐          Wi-Fi / Tailscale / HTTPS          ┌──────────────────────────────┐
│   Leostryx (Android)    │ ◄────────────────────────────────────────► │    LeostryxBridge.exe (Win)  │
│  agy_remote_control.js  │    HTTP/HTTPS + Bearer / X-Leostryx-Token  │   0.0.0.0:48220 (or 127.0.0.1│
│  Нативный чат, фото,    │                                             │   for cloudflared tunnel)    │
│  документы, вопросы     │                                             │   Трей · QR · Автозапуск     │
└─────────────────────────┘                                             └──────────────┬───────────────┘
                                                                                       │ 127.0.0.1:<port>
                                                                                       │ Connect-RPC (JSON)
                                                                                       │ X-Codeium-Csrf-Token
                                                                                       ▼
                                                                        ┌──────────────────────────────┐
                                                                        │     Antigravity Desktop      │
                                                                        │   language_server.exe (hub)  │
                                                                        │   ~/.gemini/antigravity/     │
                                                                        │       daemon/hub_*.json      │
                                                                        └──────────────────────────────┘
```

---

## 2. Рекомендуемый стек (MVP v1)

**Переиспользовать готовый `leostryx_pc_bridge.py` (~100% логики моста уже отлажено):**
- **Язык:** Python 3.11+ (Windows x64)
- **GUI:** `customtkinter` (тёмная тема в стиле Leostryx: фон `#111827` / `#181d2a`, акцент `#3b82f6`, зелёный `#22c55e`, жёлтый `#f59e0b`, красный `#ef4444`)
- **Трей Windows:** `pystray` + `Pillow` (иконка с цветной точкой статуса)
- **QR-код:** `qrcode[pil]` (чёткое изображение 260×260 px прямо в окне)
- **Упаковка:** `PyInstaller` (`--onefile --noconsole --name LeostryxBridge`)
- **Исходная база:** `tools/pc_bridge/leostryx_pc_bridge.py` (скопировать/вынести в модуль `bridge_core.py` без изменения контракта `/api/*`)

*(Опционально для v2: можно переписать клиент на Go + Wails или Rust + Tauri для бинарника ~10 МБ и <20 МБ ОЗУ.)*

---

## 3. Обнаружение Antigravity Desktop

1. **Основной способ (надёжный на Desktop 2.43+):** читать `~/.gemini/antigravity/daemon/hub_*.json`.
   - Поля: `pid`, `httpsPort`, `httpPort`, `lsVersion`, `csrfToken`.
   - Проверить живость порта пробным RPC `GetAllCascadeTrajectories` с заголовком `X-Codeium-Csrf-Token: <csrfToken>`.
   - Если `httpsPort` работает — использовать HTTPS с отключённой проверкой self-signed сертификата **только на `127.0.0.1`**.
2. **Fallback:** скан процессов Windows (`language_server*.exe`) и локальных listening-портов.
3. **Периодическая проверка:** каждые 5–10 секунд обновлять статус Desktop (не блокируя GUI-поток).
4. **Префикс Connect-RPC:** вызовы к Desktop идут на `POST /exa.language_server_pb.LanguageServerService/<Method>` с `Content-Type: application/json` и `X-Codeium-Csrf-Token`.

---

## 4. Обязательный HTTP API-контракт (совместимость с Leostryx Android)

### 4.1. Авторизация и CORS
- **Порт по умолчанию:** `48220` (`0.0.0.0:48220` для LAN/Tailscale; опционально `127.0.0.1:48220` в режиме «только `cloudflared`»).
- **Токен:** случайный URL-safe секрет (≥ 32 байт), хранится в `.bridge_token` (или `%APPDATA%\LeostryxBridge\bridge_token`).
- **Проверка на всех `/api/*`:**
  - `Authorization: Bearer <token>` **или** `X-Leostryx-Token: <token>`.
  - Сравнение через `hmac.compare_digest`.
  - При несовпадении — `401 {"ok": false, "error": "Unauthorized"}`.
- **CORS на всех ответах (включая `OPTIONS`):**
  - `Access-Control-Allow-Origin: *`
  - `Access-Control-Allow-Headers: Authorization, X-Leostryx-Token, Content-Type`
  - `Access-Control-Allow-Methods: GET, POST, OPTIONS`

### 4.2. Эндпоинты (все 10)

| Метод | Путь | Вход (JSON) | Выход (JSON) | Примечание / RPC к Desktop |
|---|---|---|---|---|
| `GET` | `/api/health` | — | `{"ok": true, "desktopFound": bool, "name": "...", "version": "..."}` | Отвечать мгновенно из кэша |
| `GET` | `/api/models` | — | `{"ok": true, "models": [{"id": "MODEL_...", "label": "Gemini Neon (High)"}], "defaultModel": "MODEL_..."}` | `GetUserStatus` → `cascadeModelConfigData.clientModelConfigs` |
| `GET` | `/api/cascades` | — | `{"ok": true, "cascades": [{"id", "title", "status", "updatedAt", "stepCount"}]}` | `GetAllCascadeTrajectories`; **сначала** читать `info.annotations.title`, затем `summary` / `title` |
| `POST` | `/api/cascades/new` | `{}` | `{"ok": true, "cascadeId": "..."}` | `StartCascade` (`source: "CORTEX_TRAJECTORY_SOURCE_CASCADE_CLIENT"`) |
| `POST` | `/api/cascades/send` | `{"cascadeId", "text", "model?", "thinking?", "access?", "media?"}` | `{"ok": true, "cascadeId": "..."}` | `SendUserCascadeMessage`. Важно: `media` (массив до 10 эл.): `{"mimeType", "inlineData": "<base64>"}`. Не дублировать в `images`. Если `text` пуст, но есть `media` — разрешить отправку. Если `model` не передана — вызвать `resolve_default_model()` (`GetUserStatus` → конфиги → последний чат); если не найдена — вернуть `400`. `access`: `ask` → `OFF`, `auto` → `AUTO`, `turbo` → `EAGER` (`plannerConfig.toolConfig.runCommand.autoCommandConfig.autoExecutionPolicy`) |
| `POST` | `/api/cascades/steps` | `{"cascadeId", "rev?"}` | `{"ok": true, "cascadeId", "rev", "running", "messages": [...]}` **или** `{"ok": true, "cascadeId", "unchanged": true, "rev", "running"}` | `GetCascadeTrajectorySteps`. **Важно:** `rev = sha1(messages+running)[:16]`. Не отдавать `inlineData > 12 KB` в `steps` — ставить `stepIndex`, `mediaIndex`, `size`, `omitted: true`, `hasUri: bool`. Из `plannerResponse` извлекать `rawThinking \|\| thinking` и `thinkingDuration`. Из `requestedInteraction` извлекать `confirm` (permissions) и `question` (`askQuestion`) |
| `POST` | `/api/cascades/media` | `{"cascadeId", "stepIndex", "mediaIndex"}` | `{"ok": true, "mimeType", "inlineData": "<base64>", "name?"}` | Ленивая загрузка фото/документов из `inlineData` или `uri` (`file:///`), лимит 6 МБ |
| `POST` | `/api/cascades/cancel` | `{"cascadeId"}` | `{"ok": true}` | `CancelCascadeInvocation` |
| `POST` | `/api/cascades/rename` | `{"cascadeId", "title"}` | `{"ok": true}` | **`UpdateConversationAnnotations` с `{"cascadeIds": [cid], "annotations": {"title": title}, "mergeAnnotations": true}`** (обязательно массив `cascadeIds`!) |
| `POST` | `/api/cascades/delete` | `{"cascadeId"}` | `{"ok": true}` | `DeleteCascadeTrajectory` (`{"cascadeId": cid}`) |
| `POST` | `/api/cascades/interact` | `{"cascadeId", "stepIndex", "kind", "allow", "responses?"}` | `{"ok": true}` | `HandleCascadeUserInteraction`. Для `askQuestion`: `{"responses": [{"selectedOptionIds": [...], "writeIn": "..."}], "cancelled": not allow}`. Для `permission`/`filePermission`: `{"allow": allow, "scope": "PERMISSION_SCOPE_ONCE"}` (+ `absolutePathUri` для `filePermission`) |

*(Итого 11 маршрутов вместе с `/api/cascades/media`.)*

---

## 5. Формат сопряжения (QR / ссылка)

```text
leostryx://pair?url=<URL-encoded base URL>&token=<TOKEN>&name=<URL-encoded PC name>
```
Примеры:
- Wi-Fi / LAN: `leostryx://pair?url=http%3A%2F%2F192.168.1.133%3A48220&token=XXXX&name=Leostrange`
- Tailscale: `leostryx://pair?url=http%3A%2F%2F100.88.12.34%3A48220&token=XXXX&name=Leostrange-Tailscale`
- Cloudflare Tunnel: `leostryx://pair?url=https%3A%2F%2Fabc-def.trycloudflare.com&token=XXXX&name=Leostrange-Web`

> **Важно:** при выборе LAN IP пропускать виртуальные интерфейсы (TUN/VPN, Hyper-V, WSL, Docker, VMware, `172.16–31.*`, `169.254.*`). Tailscale IP (`100.64.0.0/10`) показывать **отдельной вкладкой/переключателем**, не подменяя им домашний Wi-Fi IP.

---

## 6. Режимы доступа (включая мобильную сеть 4G/5G)

Приложение должно поддерживать 3 режима в UI (переключатель или вкладки QR):

1. **Локальная сеть (Wi-Fi / LAN)** — работает сразу, `http://<LAN-IP>:48220`.
2. **Tailscale (приватная сеть)** — автоопределение интерфейса `100.64.0.0/10`. Если Tailscale не установлен, показать подсказку и ссылку.
3. **Интернет (Cloudflare Tunnel, `cloudflared`)** — **главный режим для 4G/5G и быстрой отправки файлов**:
   - Если `cloudflared.exe` найден рядом с `.exe` или в `PATH` (либо скачивается по кнопке с официального GitHub Cloudflare Releases), запускать:
     `cloudflared tunnel --url http://127.0.0.1:48220 --no-autoupdate`
   - Парсить из stdout/stderr строку `https://[a-z0-9-]+\.trycloudflare\.com`.
   - Мгновенно обновить QR-код и ссылку сопряжения на этот **`https://`** адрес.
   - При закрытии приложения / выключении переключателя корректно завершать процесс `cloudflared`.
   - **Плюс для Leostryx:** по `https://` WebView пропускает прямой `fetch()` без mixed-content и без медленного `termrun` — фото и документы загружаются мгновенно.
   - Поддержать также **Named Tunnel** (токен Cloudflare из настроек, для постоянного домена).

*(На будущее, v2: опциональный свой WebSocket-relay с E2EE, если понадобится полностью уйти от сторонних утилит.)*

---

## 7. Требования к интерфейсу и поведению на Windows

1. **Один экземпляр (Single Instance):** Windows Named Mutex (`Local\LeostryxBridgeSingleton`). Повторный запуск `.exe` активирует уже открытое окно.
2. **Системный трей:**
   - Иконка с точкой статуса: 🟢 Desktop найден + мост запущен, 🟡 ожидание Antigravity Desktop, 🔴 ошибка порта / моста.
   - Меню: «Показать окно», «Скопировать ссылку сопряжения», «Открыть папку конфигов», «Выход».
   - Кнопка `X` окна по умолчанию сворачивает в трей (настраивается).
3. **Главное окно (~460×680, тёмная тема, без лишнего):**
   - **Статус-карточка:** Antigravity Desktop (`Найден · v2.43.x` / `Не запущен`), локальный сервер (`0.0.0.0:48220`), режим доступа.
   - **Переключатель режима QR:** `Wi-Fi` | `Tailscale` | `Интернет (HTTPS)`.
   - **Крупный чёткий QR-код** (на белом фоне с quiet zone, чтобы камера телефона считывала за долю секунды) + кнопки «Копировать ссылку» и «Сбросить токен».
   - **Управление:**
     - Тумблер «Запускать вместе с Windows» (запись в `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`).
     - Кнопка «Разрешить порт 48220 в Брандмауэре Windows» (запускает `netsh advfirewall firewall add rule` с запросом UAC через `ShellExecuteW(..., "runas", ...)`).
     - Выбор порта (по умолчанию `48220`).
   - **Компактный лог** (последние ~100 строк: `[SEND]`, `[CHAT-OP]`, `[INTERACT]`, `GET/POST` коды). **Никогда не печатать в лог сам токен и содержимое `inlineData`!**

---

## 8. Предлагаемая структура проекта

```text
windows_bridge_app/
├── main.py                 # точка входа, single-instance mutex, запуск GUI + сервера + трея
├── bridge_core.py          # HTTP-сервер, DesktopTarget, RPC, normalize_cascades/steps (из leostryx_pc_bridge.py)
├── network_info.py         # поиск Wi-Fi IP, фильтрация виртуальных адаптеров, поиск Tailscale IP
├── tunnel_manager.py       # запуск/остановка cloudflared, парсинг https:// URL
├── win_integration.py      # автозапуск (реестр), правило брандмауэра (UAC), пути %APPDATA%
├── ui_app.py               # главное окно CustomTkinter + QR + лог + настройки
├── tray_icon.py            # pystray иконка и меню с обновлением цвета статуса
├── requirements.txt        # customtkinter, pystray, Pillow, qrcode[pil], pyinstaller
├── build_exe.bat           # сборка LeostryxBridge.exe
└── assets/
    └── icon.ico
```

Пример `build_exe.bat`:
```bat
@echo off
chcp 65001 >nul
pip install -r requirements.txt
pyinstaller --noconfirm --clean --onefile --noconsole ^
  --name LeostryxBridge ^
  --icon assets/icon.ico ^
  --add-data "assets;assets" ^
  main.py
echo Готово: dist\LeostryxBridge.exe
```

---

## 9. Безопасность

- Конфиг и `.bridge_token` хранить в `%APPDATA%\LeostryxBridge\` (с миграцией существующего `.bridge_token` из папки скрипта, чтобы не ломать текущее сопряжение).
- При сбросе токена требовать подтверждение.
- В логах маскировать токен (`abcd…wxyz`) и не выводить base64 вложений.
- Ограничить размер входящего HTTP-запроса (например, 32 МБ) и размер читаемого файла в `/api/cascades/media` (6 МБ).
- Проверять `path` в `/api/cascades/media`: не позволять читать системные файлы вне доступных пользователю путей при пустом/подозрительном `uri`.

---

## 10. Критерии готовности (чек-лист приёмки)

- [ ] `dist\LeostryxBridge.exe` запускается на Windows без установленного Python.
- [ ] Повторный запуск `.exe` не плодит второе окно / второй процесс на порту `48220`.
- [ ] Приложение находит запущенный Antigravity Desktop через `hub_*.json` и корректно меняет цвет индикатора в трее.
- [ ] QR-код в окне стабильно сканируется камерой Leostryx на Android; ссылка `leostryx://pair?...` копируется одной кнопкой.
- [ ] Работают все 11 маршрутов `/api/*` (включая `rev`/`unchanged`, `media` с `inlineData`, ленивый `/api/cascades/media`, `rename` с `cascadeIds`, `delete`, `interact` для `permission` и `askQuestion`, `thinking` / `thinkingDuration`).
- [ ] Работает отправка текста, фото и документов с телефона на ПК и отображение их в чате на обоих устройствах.
- [ ] В режиме **Интернет (`cloudflared`)** телефон подключается через мобильную сеть (4G/5G) по `https://`, и закрытие программы завершает дочерний `cloudflared.exe`.
- [ ] Кнопка правила Брандмауэра корректно добавляет правило для TCP `48220` через UAC.
- [ ] Автозапуск с Windows включается и выключается из интерфейса.
