# Leostryx Bridge for Windows

![Leostryx Bridge](../../assets/screenshots/leostryx-bridge.jpg)

Настольное Windows-приложение в системном трее (**`LeostryxBridge.exe`**), которое соединяет **Antigravity Desktop** на ПК с мобильным приложением **Leostryx (Android)** — по локальному Wi-Fi, Tailscale или через мобильную сеть **4G/5G без VPS** (через Cloudflare Tunnel HTTPS).

Не требует установленного Python на ПК пользователя: всё упаковано в один `.exe`.

---

## Как это работает

```text
┌─────────────────────────┐       Wi-Fi / Tailscale / HTTPS (4G)       ┌──────────────────────────────┐
│   Leostryx (Android)    │ ◄────────────────────────────────────────► │    LeostryxBridge.exe (Win)  │
│  Нативный чат, фото,    │   HTTP/1.1 + gzip + Bearer / X-Leostryx-   │   0.0.0.0:48220 · Трей · QR  │
│  файлы, вопросы, права  │   Token · без VPS (cloudflared HTTP/2)     │   Автозапуск · Брандмауэр    │
└─────────────────────────┘                                            └──────────────┬───────────────┘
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

1. **Leostryx Bridge** автоматически находит локальный `language_server` запущенного **Antigravity Desktop** через `~/.gemini/antigravity/daemon/hub_*.json` (с резервным поиском по процессам Windows).
2. Поднимает локальный защищённый HTTP/1.1-мост (по умолчанию порт `48220`) с `gzip`-сжатием и keep-alive.
3. Генерирует QR-код и ссылку сопряжения `leostryx://pair?url=...&token=...&name=...`.
4. Телефон подключается к ПК напрямую по Wi-Fi/Tailscale либо через `https://*.trycloudflare.com` (4G/5G), и весь диалог выполняется в **Antigravity Desktop** на вашем ПК.

---

## Возможности

### Интерфейс и интеграция с Windows
- **Один исполняемый файл (`LeostryxBridge.exe`)** — не нужен Python или консольные `.bat`-скрипты.
- **Компактный двухколоночный интерфейс в тёмной теме без прокрутки** (`760×510`): слева QR-код и управление режимом подключения, справа статус, настройки и живой журнал.
- **Системный трей** с цветным индикатором состояния:
  - 🟢 **Зелёный** — Antigravity Desktop найден, сервер работает;
  - 🟡 **Жёлтый** — сервер запущен, ожидание запуска Antigravity Desktop;
  - 🔴 **Красный** — ошибка запуска сервера / занят порт.
- **Один экземпляр (Single Instance):** повторный запуск `.exe` активирует уже открытое (или свёрнутое в трей) окно.
- **Автозапуск вместе с Windows** (`HKCU\Software\Microsoft\Windows\CurrentVersion\Run`).
- **Кнопка Брандмауэра Windows** — в один клик (через UAC) добавляет входящее правило для выбранного TCP-порта.

### Режимы подключения (без VPS)
1. **Wi-Fi (LAN)** — прямое подключение по локальному адресу `http://<LAN-IP>:48220`. Автоматически отфильтровывает виртуальные интерфейсы (WSL, Hyper-V, Docker, VMware, VPN TUN, `172.16–31.*`, `169.254.*`).
2. **Tailscale** — автоматическое определение интерфейса `100.64.0.0/10` для постоянного приватного адреса в связке Wi-Fi ↔ 4G/5G (если Tailscale установлен на ПК и телефоне).
3. **HTTPS (4G / Интернет — Cloudflare Tunnel)** — основной режим для работы с мобильной сети **без VPS**:
   - **Скачивание `cloudflared.exe` по кнопке** из официальных релизов Cloudflare прямо в `%APPDATA%\LeostryxBridge\`.
   - **Quick Tunnel** — бесплатный `https://….trycloudflare.com` в один клик (без регистрации).
   - **Протокол HTTP/2 (TCP 443)** включён по умолчанию — работает стабильнее на сетях и операторах, где блокируется UDP/QUIC.
   - **Постоянный домен (Named Tunnel)** — отдельное модальное окно **«Домен…»** для бесплатного Cloudflare Zero Trust (постоянный `https://` адрес без смены QR после перезагрузки ПК).
   - Корректное завершение дочернего `cloudflared.exe` при остановке или выходе из приложения.

### Полная совместимость с Leostryx (Android)
- **Диалоги:** просмотр списка, создание, переименование (`UpdateConversationAnnotations` с `cascadeIds`), удаление и отмена генерации.
- **Модели, мышление и профиль безопасности:** живой список моделей (`GetUserStatus`), автоопределение модели по умолчанию, передача уровня мышления и политики автовыполнения команд (`OFF` / `AUTO` / `EAGER`).
- **Интерактивные запросы с телефона:**
  - вопросы агента с выбором вариантов (`askQuestion`, включая множественный выбор и свой ответ);
  - подтверждения локальных действий (`permission` / `filePermission`) с выбором области: **1 раз** (`PERMISSION_SCOPE_ONCE`), **для чата** (`PERMISSION_SCOPE_CONVERSATION`), **всегда** (`PERMISSION_SCOPE_GLOBAL` + `persistGrants`) или **отклонить**.
- **Фото и документы:** отправка вложений (включая сообщения без текста, до 10 файлов, лимит запроса 32 МБ) и ленивая подгрузка медиа через `/api/cascades/media` (до 6 МБ на файл).
- **Оптимизация под мобильный интернет и WebView:** `HTTP/1.1` keep-alive, `gzip`-сжатие, `Transfer-Encoding: chunked`, кэширование `trajectoryId`, ревизии `rev`/`unchanged` и сворачивание подряд идущих завершённых `tool`-чипов.

---

## Быстрый старт

### Вариант A: Wi-Fi ↔ 4G/5G (без VPS, рекомендуется)
1. Запустите **Antigravity Desktop** на ПК.
2. Запустите **`LeostryxBridge.exe`** и переключитесь на вкладку **`HTTPS (4G)`**.
3. При первом запуске нажмите **«Скачать cloudflared»** (один раз, ~35 МБ).
4. Дождитесь появления QR-кода и адреса `https://….trycloudflare.com`.
5. В **Leostryx (Android)** откройте **Удалённое управление → Antigravity на ПК → Подключить по QR-коду** и отсканируйте QR-код (или нажмите **«Копировать ссылку»**).

> После сопряжения по `HTTPS (4G)` чат будет работать и дома на Wi-Fi, и на мобильной сети 4G/5G. У бесплатного Quick Tunnel ссылка обновляется при перезапуске программы — для постоянного адреса настройте бесплатный Cloudflare Zero Trust через кнопку **«Домен…»**.

### Вариант B: Только домашний Wi-Fi
1. Убедитесь, что ПК и телефон в одной Wi-Fi сети.
2. В **`LeostryxBridge.exe`** на вкладке **`Wi-Fi`** один раз нажмите **«Брандмауэр TCP 48220»** (подтвердите запрос UAC).
3. Отсканируйте QR-код в Leostryx на Android.

---

## Безопасность и хранение данных

- Конфигурация и токен сопряжения хранятся в **`%APPDATA%\LeostryxBridge\`**:
  - `bridge_token` — случайный URL-safe токен (≥ 32 байт энтропии, мигрируется из старого `.bridge_token` при наличии);
  - `config.json` — порт, режим доступа, настройки трея и Cloudflare Tunnel;
  - `cloudflared.exe` — скачивается при выборе режима `HTTPS (4G)`.
- Все маршруты `/api/*` требуют `Authorization: Bearer <token>` или `X-Leostryx-Token: <token>` (проверка через `hmac.compare_digest`).
- Токены и `inlineData` вложений никогда не попадают в журнал (токен в UI отображается в маскированном виде `abcd…wxyz`).
- В `/api/cascades/media` действует проверка пути и ограничение размера файла 6 МБ.

---

## HTTP API (11 эндпоинтов)

| Метод | Путь | Назначение |
|---|---|---|
| `GET` | `/api/health` | Статус моста, `desktopFound`, версия и имя ПК |
| `GET` | `/api/models` | Список доступных моделей и `defaultModel` |
| `GET` | `/api/cascades` | Список диалогов Antigravity Desktop |
| `POST` | `/api/cascades/new` | Создание нового диалога |
| `POST` | `/api/cascades/send` | Отправка текста/вложений, модели, мышления и профиля доступа |
| `POST` | `/api/cascades/steps` | Получение шагов диалога (с поддержкой `rev` / `unchanged`) |
| `POST` | `/api/cascades/media` | Ленивая загрузка фото/документов по `stepIndex` и `mediaIndex` |
| `POST` | `/api/cascades/cancel` | Остановка текущей генерации |
| `POST` | `/api/cascades/rename` | Переименование диалога |
| `POST` | `/api/cascades/delete` | Удаление диалога |
| `POST` | `/api/cascades/interact` | Ответ на `askQuestion` и подтверждения (`once` / `conversation` / `always`) |

---

## Сборка из исходников (Windows, Python 3.11+)

```bat
python -m pip install -r requirements.txt
build_exe.bat
```

Готовый файл появится в `dist\LeostryxBridge.exe`.

---

## Решение частых проблем

- **Жёлтый индикатор («Antigravity Desktop: Не запущен»):** откройте Antigravity Desktop на ПК — мост проверяет статус автоматически каждые 6 секунд.
- **Телефон не подключается по Wi-Fi:** нажмите **«Брандмауэр TCP 48220»** в окне программы и проверьте, что сеть в Windows помечена как «Частная» (или переключитесь на вкладку `HTTPS (4G)`).
- **Туннель `HTTPS (4G)` не получает ссылку:** убедитесь, что включён тумблер **`HTTP/2 (TCP 443)`**, и нажмите **«Перезапуск»**.
- **`401 Unauthorized` на телефоне:** токен был сброшен или открыт старый QR-код — отсканируйте актуальный QR из запущенного `LeostryxBridge.exe`.

---

<!-- EN -->
# Leostryx Bridge for Windows

Desktop Windows tray app (**`LeostryxBridge.exe`**) that connects **Antigravity Desktop** on your PC to **Leostryx (Android)** over Wi-Fi, Tailscale, or **4G/5G without a VPS** (via Cloudflare Tunnel HTTPS). No Python install required.

- **Modes:** `Wi-Fi` (LAN with virtual/VPN IP filtering), `Tailscale` (`100.64.0.0/10`), and `HTTPS (4G)` (`cloudflared` with HTTP/2 over TCP 443, one-click Quick Tunnel or Named Tunnel).
- **Full Leostryx compatibility:** 11 `/api/*` endpoints, `rev`/`unchanged` polling, `gzip` + keep-alive, `askQuestion`, permission scopes (`once` / `conversation` / `always`), model/thinking/access profile, lazy `/api/cascades/media` (6 MB limit), and up to 32 MB upload requests.
- **Windows integration:** single-instance mutex, tray status dot (green/yellow/red), autostart toggle (`HKCU\...\Run`), one-click Windows Firewall rule (UAC), masked tokens in UI/logs, config stored in `%APPDATA%\LeostryxBridge\`.
<!-- /EN -->
