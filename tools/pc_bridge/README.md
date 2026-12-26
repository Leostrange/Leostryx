# Leostryx PC Bridge (Windows + Antigravity Desktop)

Лёгкий локальный мост без внешних зависимостей для **нативного чата Leostryx ↔ Antigravity Desktop** по одной Wi-Fi сети (без браузера Google и без `X-Frame-Options`).

## Запуск на Windows

1. Откройте **Antigravity Desktop** на ПК.
2. Запустите `start_windows.bat` (или `python leostryx_pc_bridge.py`).
   - При запуске через `start_windows.bat` автоматически устанавливается `qrcode`, чтобы в консоли печатался готовый ASCII QR-код.
3. Если телефон не видит ПК, один раз откройте PowerShell от администратора:
   ```powershell
   New-NetFirewallRule -DisplayName "Leostryx PC Bridge" -Direction Inbound -Protocol TCP -LocalPort 48220 -Action Allow
   ```
4. В Leostryx откройте **Удалённое управление → Antigravity на ПК → QR / Ссылка**, отсканируйте QR-код или вставьте строку `leostryx://pair?url=...&token=...&name=...`.
5. Подключится **нативный чат прямо внутри Leostryx**, а работа выполняется в Antigravity Desktop на ПК.

## Возможности (3.3.0)

- **Список «Диалоги»:** открытие, создание, переименование (`UpdateConversationAnnotations` с `cascadeIds`) и удаление (`DeleteCascadeTrajectory`) чатов на ПК.
- **Выбор модели и мышления:** загрузка живого списка моделей (`GetUserStatus`) и автоопределение модели по умолчанию (`resolve_default_model`), защита от пустого `planModel`.
- **Профиль безопасности:** передача политики автовыполнения команд (`OFF` / `AUTO` / `EAGER`).
- **Интерактив:** подтверждения команд и доступа к файлам, а также вопросы агента (`askQuestion`) прямо в чате.
- **Вложения:** отправка изображений (в том числе без текста) через `SendUserCascadeMessage`.

## Безопасность

- Токен сопряжения генерируется случайно и сохраняется в `.bridge_token`.
- Все эндпоинты `/api/*` требуют `Authorization: Bearer <token>` (или `X-Leostryx-Token`).
- Предназначено для доверенной локальной Wi-Fi сети или VPN (Tailscale/ZeroTier).

---

<!-- EN -->
# Leostryx PC Bridge (Windows + Antigravity Desktop)

Lightweight zero-dependency local bridge for **native Leostryx chat ↔ Antigravity Desktop** over the same Wi-Fi network (no Google web page, no `X-Frame-Options`).

## Windows Setup

1. Open **Antigravity Desktop** on your PC.
2. Run `start_windows.bat` (or `python leostryx_pc_bridge.py`).
   - `start_windows.bat` auto-installs `qrcode` to print an ASCII QR code directly in the terminal.
3. If your phone cannot reach the PC, allow port `48220` once in Admin PowerShell:
   ```powershell
   New-NetFirewallRule -DisplayName "Leostryx PC Bridge" -Direction Inbound -Protocol TCP -LocalPort 48220 -Action Allow
   ```
4. In Leostryx, open **Remote Control → Antigravity on PC → QR / Link**, scan the QR code or paste `leostryx://pair?url=...&token=...&name=...`.
5. A **native chat opens directly inside Leostryx**, executing on Antigravity Desktop on your PC.

## Features (3.3.0)

- **Conversations list:** open, create, rename (`UpdateConversationAnnotations` with `cascadeIds`), and delete (`DeleteCascadeTrajectory`) chats on PC.
- **Model & thinking selection:** live model list (`GetUserStatus`), automatic default model resolution (`resolve_default_model`), protection against empty `planModel`.
- **Security profile:** forwards command auto-execution policy (`OFF` / `AUTO` / `EAGER`).
- **Interactive prompts:** command/file permission confirmations and agent questions (`askQuestion`) directly in chat.
- **Attachments:** image sending (including image-only messages) via `SendUserCascadeMessage`.

## Security

- Pairing token is randomly generated and persisted in `.bridge_token`.
- All `/api/*` endpoints require `Authorization: Bearer <token>` (or `X-Leostryx-Token`).
- Intended for a trusted local Wi-Fi network or VPN (Tailscale/ZeroTier).
<!-- /EN -->
