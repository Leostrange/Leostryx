# Список изменений — Leostryx (3.3.3)
# Changelog — Leostryx (3.3.3)

Полный список всех внесённых изменений и добавленного функционала.

The complete list of every change and feature that was added.

Каждая секция продублирована на английском между маркерами `<!-- EN -->` и `<!-- /EN -->`.
Every section is duplicated in English between the `<!-- EN -->` and `<!-- /EN -->` markers.

## v3.3.3 — 2026-12-28 (build 3303: встроенные локальные MCP-серверы — офлайн-память `leostryx-memory` на SQLite FTS5 с русским стеммингом и офлайн-ридер документов `leostryx-docs` на движке `anymd 8.6.0` WASM)

<!-- RU -->
### Добавлено
- **Локальная память проекта `leostryx-memory` (`app/assets/web/mcp/leostryx_memory/`):**
  - встроенный офлайн MCP-сервер поверх `node:sqlite` + FTS5 с русским стеммингом Snowball, хранением заметок и решений (`decision`, история замен `supersedes`, двусторонние синонимы, точный поиск по меткам `exact_name` с сохранением `ё` и `C++`);
  - эвристический фильтр секретов (отклоняет случайную запись API-ключей, `Bearer`-токенов, паролей и приватных ключей в незашифрованную базу);
  - приватное хранилище `$HOME/leostryx-data/memory/<project>.sqlite` (`0700`/`0600`, лимит 64 МиБ);
  - подключение в один клик из **Настройки → MCP → «Локальная память (SQLite FTS5)»** с выбором ID проекта и переключателем **«Разрешить запись агенту (`--enable-writes`)»** (по умолчанию только чтение).
- **Локальные документы `leostryx-docs` на движке `anymd 8.6.0` WASM (`app/assets/web/mcp/local-docs/`):**
  - офлайн-чтение PDF, DOCX, PPTX, XLSX, HTML, CSV, TSV, MD и TXT в Markdown с цитатами страниц (`#page=N` / `#unit=N`) и опциональной поддержкой оглавлений `PageIndex` в изолированной WASM worker-песочнице (защита от zip-бомб, макросов, DTD и симлинков, без отправки файлов наружу);
  - инструмент `anymd_import_local` позволяет агенту напрямую импортировать локальный документ (≤ 2 МиБ) из разрешённых каталогов (`/storage/emulated/0`, `$HOME`) без ручного копирования в `inbox`, включая корректную работу с Android FUSE;
  - установка, сверка SHA-256 (`engine.lock.json`) и удаление движка `anymd 8.6.0` (~3.4 МБ) в 1 клик из **Настройки → Инструменты → Данные и форматы → anymd WASM (PDF / Office)** и из карточки **Настройки → MCP → «Локальные документы (anymd WASM)»** (при включении свитча без движка скачивается автоматически и сохраняется в `$HOME/leostryx-data/anymd-engine/` между обновлениями APK).
- **Тесты для Android (`tests/leostryx_memory/`):** добавлены модульные и E2E-тесты памяти и локальных документов (`memory.test.cjs`, `local-docs.test.cjs`, `snowball.cjs`, `bench.cjs`), адаптированные под Android bionic (`LD_LIBRARY_PATH`, `OPENSSL_CONF`, SELinux).

### Изменено
- **Версия и кэш-бастинг:** `versionName = 3.3.3`, `versionCode = 3303`, обновлены хэши в `app/assets/web/agy_lazy.js` и `app/assets/web/index.html`, документация в `app/assets/web/README.md`.

### Контрольные суммы сборки (SHA-256)
- `Leostryx-3.3.3-standard.apk`: `2b00f2515745bd087f913aaea03cb086313e6d0badd97a891b4df8dad7b96a71`
- `Leostryx-3.3.3-bypass.apk`: `ca0194ec59e76e3656fecbb00d51adb5ec4c9202ec7c93e92414a1aa1cf51fcb`
- `LeostryxBridge.exe`: `4fb5203665b4c293298689ab315db79e3d03f271867107424d753b0741b011a0`
- Полный список (включая `Leostryx-3.3.3-source.zip`) — в `SHA256SUMS-3.3.3.txt`.
<!-- /RU -->

<!-- EN -->
### Added
- **Local project memory `leostryx-memory` (`app/assets/web/mcp/leostryx_memory/`):**
  - built-in offline MCP server on `node:sqlite` + FTS5 with Russian Snowball stemming, notes and decision history (`decision`, `supersedes`), bidirectional synonyms, and exact label matching (`exact_name`, preserving `ё` and `C++`);
  - heuristic credential filter that blocks accidental storage of API keys, `Bearer` tokens, passwords, and private keys in the unencrypted SQLite file;
  - private storage at `$HOME/leostryx-data/memory/<project>.sqlite` (`0700`/`0600`, 64 MiB limit);
  - 1-tap activation in **Settings → MCP → Local Memory (SQLite FTS5)** with project ID input and **Allow agent writes (`--enable-writes`)** toggle (read-only by default).
- **Local documents `leostryx-docs` powered by `anymd 8.6.0` WASM (`app/assets/web/mcp/local-docs/`):**
  - offline conversion of PDF, DOCX, PPTX, XLSX, HTML, CSV, TSV, MD, and TXT into Markdown with page citations (`#page=N` / `#unit=N`) and optional `PageIndex` outline navigation inside a WASM worker sandbox (zip-bomb, macro, DTD, and symlink guards; zero cloud upload);
  - `anymd_import_local` tool lets the agent import local documents (≤ 2 MiB) directly from allowed workspace roots (`/storage/emulated/0`, `$HOME`) without manual `inbox` copying, including Android FUSE support;
  - 1-tap download, SHA-256 verification (`engine.lock.json`), and removal of the `anymd 8.6.0` engine (~3.4 MB) from **Settings → Tools → Data and formats → anymd WASM (PDF / Office)** or the **Settings → MCP → Local Docs (anymd WASM)** card (persisted in `$HOME/leostryx-data/anymd-engine/` across APK updates).
- **Android-ready test suite (`tests/leostryx_memory/`):** added unit and E2E tests (`memory.test.cjs`, `local-docs.test.cjs`, `snowball.cjs`, `bench.cjs`) adapted for Android bionic (`LD_LIBRARY_PATH`, `OPENSSL_CONF`, SELinux).

### Changed
- **Version & cache-busting:** `versionName = 3.3.3`, `versionCode = 3303`, refreshed hashes in `app/assets/web/agy_lazy.js` and `app/assets/web/index.html`, updated `app/assets/web/README.md`.

### Build checksums (SHA-256)
- `Leostryx-3.3.3-standard.apk`: `2b00f2515745bd087f913aaea03cb086313e6d0badd97a891b4df8dad7b96a71`
- `Leostryx-3.3.3-bypass.apk`: `ca0194ec59e76e3656fecbb00d51adb5ec4c9202ec7c93e92414a1aa1cf51fcb`
- `LeostryxBridge.exe`: `4fb5203665b4c293298689ab315db79e3d03f271867107424d753b0741b011a0`
- Full checksum list (including `Leostryx-3.3.3-source.zip`) is in `SHA256SUMS-3.3.3.txt`.
<!-- /EN -->

## v3.3.2 — 2026-12-27 (build 3302: новый диалог создания проекта, нативное открытие файлов в чате без Shizuku, исправление `askQuestion`/502 и скролла экрана «Устройства», обновлённый `LeostryxBridge.exe` и уведомления разработчика)

<!-- RU -->
### Добавлено
- **Новый компактный диалог создания проекта (`agy_project_picker.js`, `generated/main.js`, `tests/unit/test_project_picker.test.mjs`):** отдельный нативный `<dialog>` в Shadow DOM с адаптацией к активной теме приложения (`96%` непрозрачности), плавным скроллом списка папок, фиксированной компактной высотой (`max-height: 368px`), быстрой кнопкой «Внутреннее» и корректным созданием папок (включая кириллицу и пробелы).
- **Нативное открытие файлов в чате без Shizuku (`WebChannel.java`, `classes6.dex`, `agy_ssh.js`, `agy_paths.js`, `agy_code_editor.js`, `agy_media.js`):** операции `file.open` (`AppFileProvider` + `Intent.ACTION_VIEW`), `file.read` (до 1 МиБ UTF-8 без обрезки 24 КБ, с кириллицей и пробелами) и `file.readBase64` — код и текст открываются в адаптированном под тему редакторе, фото в Lightbox, видео и документы в системном плеере/приложении.
- **Уведомления разработчика (`agy_notice.js`, `notice.json`, `agy_2412_popups.js`, `agy_tools.js`):** фоновая проверка `notice.json` с переключателем в настройках уведомлений (токен в APK не хранится).

### Исправлено
- **Создание проекта:** устранено зависание/сброс при вводе названия, вылет при тапе в поле ввода, появление старого FastPick поверх нового окна и серое затемнение фона.
- **Открытие файлов в чате:** исправлен перехват кликов внутри `.agy-path-sheet` (долгое нажатие больше не блокирует обычный тап по кнопке «Открыть» и файлам).
- **Удалённый чат (ПК-мост) — зависание карточек `askQuestion`/`confirm` и `HTTP 502` (`agy_remote_control.js`, `tools/pc_bridge/leostryx_pc_bridge.py`, `LeostryxBridge.exe`):**
  - в `drawInteractDock()` сброс `lastDockSig` изменён с `""` на `null` во всех 5 местах (устранено сравнение `"" === ""`, из-за которого карточка вопроса/подтверждения не исчезала после ответа), добавлена очистка дока при смене/создании/удалении чата;
  - исправлен формат ответа `askQuestion` (`writeInResponse` + `skipped`), кэширование `trajectoryId`, отказ от повторного сканирования портов при `HTTPError` и маппинг `scope` разрешений; обновлён `LeostryxBridge.exe`.
- **Внешний вид удалённого чата (`agy_remote_control.css`, `agy_remote_control.js`):** убрана бирюзовая прямоугольная обводка поля ввода (`no-focus-ring`), шапка, панель ввода, иконки действий и интерактивный док приведены к стилю основного чата Leostryx.
- **Экран «Устройства / Удалённое управление» (`agy_remote_control.js`, `agy_remote_control.css`, `index.html`):**
  - `render()` теперь снимает класс `agy-pc-active` при выходе из чата ПК — восстановлен плавный вертикальный скролл без обрезки нижней части окна;
  - переработана компоновка: «Antigravity на ПК» и сохранённые ПК вынесены наверх, добавлена кнопка возврата «← В чат», карточки устройств и блок подключения уплотнены, «SSH / VPS» свёрнут в одну строку (убран дубль QR), «Безопасность устройства» стала сворачиваемой (`<details>`).
- **Версия и кэш-бастинг:** `versionName = 3.3.2`, `versionCode = 3302`, обновлены `?v=<sha8>` в `app/assets/web/index.html` и `app/assets/web/agy_lazy.js`.

### Контрольные суммы сборки (SHA-256)
- `Leostryx-3.3.2-standard.apk`: `7749f61a84797ef93874f10a8398cb7286e30d3493d9bc232ac9c3173c521e81`
- `Leostryx-3.3.2-bypass.apk`: `41753688785e393dda5a2cf918a6657bc8fd50bd6b18f53bdf012affd67ed616`
- `LeostryxBridge.exe`: `4fb5203665b4c293298689ab315db79e3d03f271867107424d753b0741b011a0`
- Полный список (включая `Leostryx-3.3.2-source.zip`) — в `SHA256SUMS-3.3.2.txt`.
<!-- /RU -->

<!-- EN -->
### Added
- **Compact Android project picker dialog (`agy_project_picker.js`, `generated/main.js`, `tests/unit/test_project_picker.test.mjs`):** standalone native `<dialog>` in Shadow DOM matching the active app theme (`96%` opacity), smooth folder scrolling, fixed compact height (`max-height: 368px`), quick "Internal" shortcut, and reliable directory creation (including Cyrillic and spaces).
- **Native in-chat file opening without Shizuku (`WebChannel.java`, `classes6.dex`, `agy_ssh.js`, `agy_paths.js`, `agy_code_editor.js`, `agy_media.js`):** added `file.open` (`AppFileProvider` + `Intent.ACTION_VIEW`), `file.read` (up to 1 MiB UTF-8 without 24 KiB truncation, supporting Cyrillic/spaces), and `file.readBase64` — code/text opens in the theme-aware editor, photos in Lightbox, videos and documents in the system player/viewer.
- **Developer broadcast notices (`agy_notice.js`, `notice.json`, `agy_2412_popups.js`, `agy_tools.js`):** periodic `notice.json` check with a toggle in notification settings (no token bundled in the APK).

### Fixed
- **Project creation:** fixed reset/freeze while typing a project name, crash on tapping the input field, old FastPick overlay appearing above the dialog, and grey backdrop dimming.
- **Opening files in chat:** fixed long-press click guard inside `.agy-path-sheet` that swallowed regular taps on Open and file cards.
- **Remote PC chat — stuck `askQuestion`/`confirm` cards & `HTTP 502` (`agy_remote_control.js`, `tools/pc_bridge/leostryx_pc_bridge.py`, `LeostryxBridge.exe`):**
  - changed `lastDockSig` resets from `""` to `null` across all 5 sites in `drawInteractDock()` (fixing `"" === ""` early return that left answered cards stuck in the DOM) and cleared the dock on chat switch/create/delete;
  - fixed `askQuestion` response payload (`writeInResponse` + `skipped`), cached `trajectoryId`, stopped port re-scanning on `HTTPError`, mapped permission `scope`, and updated `LeostryxBridge.exe`.
- **Remote chat styling (`agy_remote_control.css`, `agy_remote_control.js`):** removed the harsh cyan rectangular focus outline on the composer (`no-focus-ring`) and aligned the header, composer, message action icons, and interactive dock with the main Leostryx chat.
- **Devices / Remote Control screen (`agy_remote_control.js`, `agy_remote_control.css`, `index.html`):**
  - `render()` now removes `agy-pc-active` when leaving PC chat, restoring smooth vertical scrolling with bottom safe-area inset instead of clipping;
  - compacted layout: "Antigravity on PC" and saved PCs moved to the top, added a quick "← Back to chat" pill, tightened device cards and pairing controls, collapsed "SSH / VPS" to a single compact row (removing duplicate QR button), and made "Device security" a collapsible `<details>` block.
- **Version & cache-busting:** `versionName = 3.3.2`, `versionCode = 3302`, refreshed `?v=<sha8>` hashes in `app/assets/web/index.html` and `app/assets/web/agy_lazy.js`.

### Build checksums (SHA-256)
- `Leostryx-3.3.2-standard.apk`: `7749f61a84797ef93874f10a8398cb7286e30d3493d9bc232ac9c3173c521e81`
- `Leostryx-3.3.2-bypass.apk`: `41753688785e393dda5a2cf918a6657bc8fd50bd6b18f53bdf012affd67ed616`
- `LeostryxBridge.exe`: `4fb5203665b4c293298689ab315db79e3d03f271867107424d753b0741b011a0`
- Full checksum list (including `Leostryx-3.3.2-source.zip`) is in `SHA256SUMS-3.3.2.txt`.
<!-- /EN -->

## v3.3.1 — 2026-12-26 (build 3301: `LeostryxBridge.exe` для Windows, ускорение чата и клавиатуры WebView, фото/документы/размышления, модели/мышление, локальные разрешения и фикс `AgyResponses`)

<!-- RU -->
### Добавлено
- **Настольное приложение `LeostryxBridge.exe` для Windows** (заменяет консольный zip-архив моста в релизе): единый исполняемый файл без установки Python, системный трей с индикатором статуса, компактное тёмное окно `760×510` с чётким QR-кодом, single-instance mutex, автозапуск с Windows, кнопка правила Брандмауэра (UAC) и 3 режима подключения (`Wi-Fi`, `Tailscale`, `HTTPS (4G)` через Cloudflare Tunnel с HTTP/2 и поддержкой Named Tunnel). Скриншот (`assets/screenshots/leostryx-bridge.jpg`) и полное описание добавлены в `tools/pc_bridge/README.md` и `README.md`.
- **Полноценная работа с фото и документами в удалённом чате (`agy_remote_control.js`, `agy_remote_control.css`, `leostryx_pc_bridge.py`):**
  - квадратные плитки вложений `68×68 px` с кнопкой открепления `✕` по нижнему краю;
  - сжатие крупных фото с камеры на устройстве (`1280 px`, JPEG `0.78`) с живым прогрессом отправки;
  - ленивая загрузка фотографий из истории через `POST /api/cascades/media` и полноэкранный Lightbox;
  - встроенный просмотрщик текстовых документов/кода (кнопка «Копировать» и «✕») прямо в чате;
  - оптимистичный мгновенный вывод текста и вложений в пузырьке пользователя при отправке.
- **Размышления агента и интерактивная панель вопросов:**
  - разворачиваемый блок **«Размышления»** (`rawThinking` / `thinking` + `thinkingDuration`) с сохранением открытого состояния (`pcOpenThinking`);
  - закреплённая над композером панель `interactDock` для `askQuestion` (нумерованные варианты, множественный выбор, пагинация `‹ 1 / N ›`, поле «Свой ответ…», сохранение черновика `pcInteractDrafts`).
- **Модели, мышление и локальные разрешения (`agy_remote_control.js`, `agy_remote_control.css`):**
  - отображение `defaultModel` в режиме «Авто (ПК)» на кнопке модели и в списке;
  - компактные кнопки уровней (`Low / Med / High / XH`) прямо в строках сгруппированных моделей и отдельная полоса **«Мышление»** (`Авто | Low | Medium | High`) внизу поповера;
  - наглядное состояние профиля безопасности на кнопке щита (`Спрашивать` / `Авто` / `Турбо`) и 4 кнопки области разрешения в карточке `confirm`: **Отклонить** (`once`), **Разрешить 1 раз** (`once`), **Для чата** (`conversation`), **Всегда** (`always`).

### Исправлено
- **Задержка сети и отклика в `agy_remote_control.js`:**
  - прямой `fetch()` теперь используется для всех эндпоинтов по `https://` или после успешной проверки `pcDirectFetchState === "ok"` (с сохранением fallback на `termrun` и проброса `e.pcHttp`); сброс `pcDirectFetchState = "unknown"` при открытии чата;
  - ревизии `rev`/`unchanged` на `POST /api/cascades/steps`;
  - мгновенное оптимистичное скрытие карточек `question`/`confirm` (`pcDismissedInteracts`) с откатом при ошибке сети.
- **Лаги клавиатуры и печати в Android WebView (`agy_remote_control.js`, `agy_remote_control.css`):**
  - `autoResize` больше не сбрасывает `height = "auto"` при росте текста (`scrollHeight > lastInputH + 2`), сжатие с debounce `120 мс`, игнор `ev.isComposing`;
  - `updateAc()` вызывается только если в тексте есть `/` или `@` (не трогает `selectionStart` при обычном наборе);
  - `updateSendReady()` с кэшем `lastSendDisabled`, мемоизация `updateStatus()`, кэш `lastKbInset` в `syncKeyboard()`, пауза поллинга на `1200 мс` во время печати и интервал `4.5 с` в простое;
  - инкрементальный рендер ленты `drawMessages()` (`feedNodeCache`, `feedItemSig`);
  - CSS-изоляция: `contain: layout style paint` на `.agy-pc-feed`, `content-visibility: auto; contain-intrinsic-size: 72px` на `.agy-pc-row`, `backdrop-filter: none !important` на `.agy-pc-composer`.
- **Передача файлов через `termrun`:** устранены `ERR:arg` (лимит `op_termrun` 4000 символов), гонка перезаписи `agy-tools.sh` (очередь `pcTermQueue` + пауза `pollSteps` во время загрузки), обрезка больших ответов (`@@PCFILE` / `@@PCPART` чанками по `12 КБ`), а также отправка медиа в верном формате `payload["media"]` с `inlineData` (до 10 файлов, включая отправку без текста).
- **Кнопка отправки:** явное снятие `disabled` и `type="button"` с прямым вызовом `doSend()` при прикреплённых файлах.
- **`AgyResponses.java` (`classes7.dex`):** обновлён `XINGCHI_USER_AGENT` для `api.xingchiapi.com` на `"codex_cli_rs/0.177.3"`; пересобраны `classes6.dex` и `classes7.dex`.
- **Кнопка «Отправить отзыв» на экране сбоя ErrorBoundary (`agy_lazy.js`):** перехват клика в фазе capture при упавшем дереве React (`Что-то пошло не так` / `Something went wrong`); текст ошибки копируется в буфер обмена и отправляется через `mailto:xmetalcore@outlook.com` (с резервным `am start -a android.intent.action.SENDTO` через `rish`).
- **Пустая вкладка «Инструменты» и `RangeError: Maximum call stack size exceeded` (`agy_tools.js`):** устранена бесконечная рекурсия в `installed(it)` (строка бейджа для `kind === "op"` / `CMake 3.22.1` ошибочно находилась внутри `installed(it)` и вызывала саму себя) — перенесена в `badge(it)`; `render()` больше не выходит раньше времени до присоединения к DOM.
- **Мигание нижних блоков и прыжки страницы в «Инструментах» (`agy_ru.css`, `agy_tools.js`):** убрано `content-visibility: auto; contain-intrinsic-size: auto 72px;` с `.agy-t-group` / `.agy-t-card` (экран рисуется сразу целиком) и добавлена компенсация `scroller.scrollTop` по смещению нажатой кнопки `data-version-toggle` (`AGP`, `Gradle`, `NDK`, `Node`, `Java` и др.).
- **`CMake 3.22.1` (`agy_tools.sh`, `agy_tools.js`):** `op_cmake3221()` теперь указывает `ld-linux-aarch64.so.1` на реальный ELF (`cmake.bin` / `cpack.bin` / `ctest.bin`, если `.bin` существует, а не на shell-обёртку), проверяет код возврата `--version` и пишет видимые `step`-строки вместо `(пока пусто)`; в `op_status()` и `parse()` добавлен вывод и разбор `@@cmake3221 3.22.1` (статус сохраняется после скролла и перезахода). Проверено реальной сборкой и запуском C++17 проекта (`CMake 3.22.1` + `Ninja` + `Clang 21.1.8`).
- **Версия и кэш-бастинг:** `versionName = 3.3.1`, `versionCode = 3301`, обновлены `?v=<sha8>` в `app/assets/web/agy_lazy.js` (`e267265d`) и `app/assets/web/index.html` (`agy_ru.css`: `a268ac99`, `agy_lazy.js`: `cf425d1c`).

### Контрольные суммы сборки (SHA-256)
- `Leostryx-3.3.1-standard.apk`: `8af6350236763a8f5e3a287c2d0ae62b984e5d5bf9f7a21628625acfbaa28da3`
- `Leostryx-3.3.1-bypass.apk`: `81139e15fff0af6f2954142ebd4fc595eca4b6c59fd4132e0a1ea361e163392b`
- `Leostryx-3.3.1-source.zip`: `7fb10f8b4f18bcf9ea90e1cfe673659ca19c999f1497e32a2adf476973618d24`
- `LeostryxBridge.exe`: `78141ee5d2fc3fa45da624b9f4e25cd136ef12a68ff519b91097bff6010def0f`
- Полный список — в `SHA256SUMS-3.3.1.txt`.
<!-- /RU -->

<!-- EN -->
### Added
- **Standalone `LeostryxBridge.exe` for Windows** (replaces the bridge zip archive in the release): single executable without Python, system tray with status dot, compact dark `760×510` window with crisp QR code, single-instance mutex, Windows autostart toggle, one-click Firewall rule (UAC), and 3 modes (`Wi-Fi`, `Tailscale`, `HTTPS (4G)` via Cloudflare Tunnel HTTP/2 with Named Tunnel support). Screenshot (`assets/screenshots/leostryx-bridge.jpg`) and full documentation added to `tools/pc_bridge/README.md` and `README.md`.
- **Full photo & document experience in remote chat (`agy_remote_control.js`, `agy_remote_control.css`, `leostryx_pc_bridge.py`):**
  - `68×68 px` square attachment tiles with bottom `✕` remove button;
  - on-device camera photo compression (`1280 px`, JPEG `0.78`) with live upload progress;
  - lazy photo loading from history via `POST /api/cascades/media` and fullscreen Lightbox;
  - built-in inline viewer for text/code documents with Copy and Close buttons;
  - optimistic instant display of text and attachments inside the user bubble on send.
- **Agent thoughts & docked interactive questions:**
  - collapsible **Thoughts** block (`rawThinking` / `thinking` + `thinkingDuration`) preserving open state across polls (`pcOpenThinking`);
  - sticky `interactDock` above the composer for `askQuestion` (numbered options, multi-select, `‹ 1 / N ›` pager, write-in field, draft persistence `pcInteractDrafts`).
- **Models, thinking & local permissions (`agy_remote_control.js`, `agy_remote_control.css`):**
  - displays `defaultModel` under Auto (PC) on the model button and list row;
  - inline level buttons (`Low / Med / High / XH`) on grouped model rows plus an explicit **Thinking** strip (`Auto | Low | Medium | High`);
  - visual security mode indicator on the shield button (`Ask` / `Auto` / `Turbo`) and 4 permission scope buttons on `confirm` cards: **Deny** (`once`), **Allow once** (`once`), **This chat** (`conversation`), **Always** (`always`).

### Fixed
- **Network latency & click responsiveness (`agy_remote_control.js`):**
  - direct `fetch()` enabled for all endpoints over `https://` or when `pcDirectFetchState === "ok"` (keeps `termrun` fallback and `e.pcHttp` propagation); resets `pcDirectFetchState = "unknown"` on chat open;
  - `rev`/`unchanged` support on `POST /api/cascades/steps`;
  - instant optimistic dismissal for `question`/`confirm` cards (`pcDismissedInteracts`) with rollback on network error.
- **Android WebView keyboard typing lag (`agy_remote_control.js`, `agy_remote_control.css`):**
  - `autoResize` no longer resets `height = "auto"` when growing (`scrollHeight > lastInputH + 2`), debounced shrink (`120 ms`), skips `ev.isComposing`;
  - `updateAc()` only runs when `/` or `@` is present (avoids `selectionStart` interference during IME typing);
  - cached `updateSendReady()`, memoized `updateStatus()`, cached `lastKbInset` in `syncKeyboard()`, polling paused for `1200 ms` while typing and slowed to `4.5 s` when idle;
  - incremental `drawMessages()` feed rendering (`feedNodeCache`, `feedItemSig`);
  - CSS isolation: `contain: layout style paint` on `.agy-pc-feed`, `content-visibility: auto; contain-intrinsic-size: 72px` on `.agy-pc-row`, `backdrop-filter: none !important` on `.agy-pc-composer`.
- **`termrun` file transport:** fixed `ERR:arg` (4000-char `op_termrun` limit), `agy-tools.sh` rewrite race (`pcTermQueue` + paused polling), large response truncation (`@@PCFILE` / `@@PCPART` 12 KB chunks), and proper `payload["media"]` (`inlineData`) format (up to 10 files, including media-only sends).
- **Send button:** explicit `disabled` attribute removal and `type="button"` direct `doSend()` binding when files are attached.
- **`AgyResponses.java` (`classes7.dex`):** updated `XINGCHI_USER_AGENT` for `api.xingchiapi.com` to `"codex_cli_rs/0.177.3"`; rebuilt `classes6.dex` and `classes7.dex`.
- **ErrorBoundary "Send feedback" button (`agy_lazy.js`):** capture-phase click interceptor when the React tree has crashed (`Something went wrong` / `Что-то пошло не так`); copies the crash report to the clipboard and opens `mailto:xmetalcore@outlook.com` (with `rish` `am start -a android.intent.action.SENDTO` fallback).
- **Empty "Tools" tab & `RangeError: Maximum call stack size exceeded` (`agy_tools.js`):** fixed infinite recursion in `installed(it)` (a `badge()` line for `kind === "op"` / `CMake 3.22.1` was accidentally inside `installed(it)` calling itself) by moving it to `badge(it)`; `render()` also guards initial mount before DOM attachment.
- **Blank lower-block flash & scroll jumps in Tools (`agy_ru.css`, `agy_tools.js`):** removed `content-visibility: auto; contain-intrinsic-size: auto 72px;` from `.agy-t-group` / `.agy-t-card` (full immediate paint) and compensated `scroller.scrollTop` by the clicked `data-version-toggle` button's Y delta (`AGP`, `Gradle`, `NDK`, `Node`, `Java`, etc.).
- **`CMake 3.22.1` (`agy_tools.sh`, `agy_tools.js`):** `op_cmake3221()` now points `ld-linux-aarch64.so.1` at the real ELF (`cmake.bin` / `cpack.bin` / `ctest.bin` when present instead of a shell wrapper), checks the exit code of `--version`, and emits visible `step` lines; `op_status()` and `parse()` now emit and parse `@@cmake3221 3.22.1` so the installed state persists. Verified with a real C++17 `CMake 3.22.1` + `Ninja` + `Clang 21.1.8` build & run.
- **Version & cache-busting:** `versionName = 3.3.1`, `versionCode = 3301`, refreshed `?v=<sha8>` hashes in `app/assets/web/agy_lazy.js` (`e267265d`) and `app/assets/web/index.html` (`agy_ru.css`: `a268ac99`, `agy_lazy.js`: `cf425d1c`).

### Build checksums (SHA-256)
- `Leostryx-3.3.1-standard.apk`: `8af6350236763a8f5e3a287c2d0ae62b984e5d5bf9f7a21628625acfbaa28da3`
- `Leostryx-3.3.1-bypass.apk`: `81139e15fff0af6f2954142ebd4fc595eca4b6c59fd4132e0a1ea361e163392b`
- `Leostryx-3.3.1-source.zip`: `7fb10f8b4f18bcf9ea90e1cfe673659ca19c999f1497e32a2adf476973618d24`
- `LeostryxBridge.exe`: `78141ee5d2fc3fa45da624b9f4e25cd136ef12a68ff519b91097bff6010def0f`
- Full checksum list is in `SHA256SUMS-3.3.1.txt`.
<!-- /EN -->

## v3.3.0 — 2026-12-26 (build 3300: нативное удалённое управление ПК, список «Диалоги», окно ввода как в основном чате, подтверждения/вопросы агента и мост `leostryx-pc-bridge-3.3.0.zip`)

<!-- RU -->
### Добавлено
- **Нативное удалённое управление ПК (`agy_remote_control.js`, `agy_remote_control.css`, `tools/pc_bridge/`):**
  - полнофункциональный чат Leostryx ↔ Antigravity Desktop по локальной Wi-Fi сети без браузера Google и `X-Frame-Options` (запросы через `termrun` + Python `urllib`, обход CSP/mixed-content WebView);
  - локальный мост `leostryx_pc_bridge.py` + `start_windows.bat` + `tools/pc_bridge/README.md` (упакован в `leostryx-pc-bridge-3.3.0.zip`);
  - обнаружение `language_server` через `~/.gemini/antigravity/daemon/hub_*.json`, автоустановка `qrcode` для ASCII QR в консоли Windows, выбор реального Wi-Fi IP (пропуск TUN/VPN/Docker), Bearer-токен в `.bridge_token`.
- **Список чатов «Диалоги» вместо выпадающего `<select>`:** открытие, создание (`+`), переименование (`✎`) и удаление (`🗑`) чатов на ПК с видимыми кнопками на каждой строке и в верхней строке активного чата.
- **Панель ввода в стиле основного чата:**
  - монохромные SVG-иконки (`+`, `✦`, робот, кольцо контекста, щит, микрофон/волна, отправка/стоп);
  - карточка **«Модель»** с группировкой моделей ПК по семейству, кнопкой `↻` и выбором уровня мышления (`Low / Medium / High / XHigh`) прямо в строке;
  - карточка **«Профиль безопасности»** (3 режима: «Запрашивать подтверждение», «С помощью агента», «Турборежим») с передачей `autoExecutionPolicy` (`OFF` / `AUTO` / `EAGER`) на ПК;
  - меню **`+` («Добавить контекст»)**, список **«Субагенты»** (`@self`, `@research`, `@android-debugger` и др.), карточка **«Контекст и статус»** (ориентировочный подсчёт токенов по длине диалога);
  - подсказки `/` и `@`, вставка изображений из буфера (`paste`), превью-миниатюры вложений, отправка фото без текста, живой голосовой ввод (`onPartial` в `window.AgyDictation`).
- **Интерактивные карточки агента:** подтверждения команд/доступа к файлам («Разрешить» / «Отклонить») и вопросы агента (`askQuestion` с вариантами ответа и полем «Свой ответ…») через `HandleCascadeUserInteraction`.
- **QR-сканер и сессии (`agy_ssh.js`, `agy_player.js`, `agy_remote_control.js`):** редизайн видоискателя (исключение из `agy_player.js`), автоподключение по `leostryx://pair?...`, сохранение сессии в `leostryx.pcBridge.last.v1`, автоматический показ подключённого ПК-чата по кнопке удалённого управления в шапке.
- **Документация:** гайд по удалённому управлению добавлен на главную `README.md` (RU и EN).

### Исправлено
- **Переименование и удаление чатов:** исправлен формат `UpdateConversationAnnotations` (передача `cascadeIds: [cid]` массивом вместо `cascadeId: cid`), добавлено чтение `annotations.title` в `normalize_cascades`; убрана старая обёртка `__agyThemeSelect`, скрывавшая кнопки действий.
- **Узкие выпадающие меню:** заменены на собственные полноширинные карточки над полем ввода (устранено вертикальное сворачивание по одной букве).
- **Определение модели по умолчанию:** добавлен `resolve_default_model()` (`GetUserStatus` → конфиги → последний чат) и явная ошибка вместо отправки пустого `planModel`.
- **Вложения и «Повторить»:** при ошибке отправки картинки не теряются, после успеха чипы очищаются, кнопка «Повторить» не затрагивает черновые вложения.
- **Интерфейс:** прокрутка экрана «Устройства», корректная работа вкладки `ПК · Antigravity`, сброс сессии только по кнопке `✕`, поднятие композера через `visualViewport`, защита от двойной рамки поля ввода, обработка `Unauthorized` с кнопкой «Сканировать новый QR».
- **Версия и кэш-бастинг:** `versionName = 3.3.0`, `versionCode = 3300`, обновлены `?v=<sha8>` в `app/assets/web/index.html`.

### Контрольные суммы сборки (SHA-256)
- `Leostryx-3.3.0-standard.apk`: `7a2d3c25bab2f5f6ce7452fbd2d059b23636138190e2c7c470a48b10716aaa63`
- `Leostryx-3.3.0-bypass.apk`: `c5039581b1a0eaf8077fde0e494433800f320d4582bcab93345d064d8e4e0da4`
- `Leostryx-3.3.0-source.zip`: `68caec978058704a874c845a8fdd182904d0a5b616b8c78ea68fe5558bffbec8`
- `leostryx-pc-bridge-3.3.0.zip`: `938d57d520bb3d15472ff5a2a3d0c02532bc72963f099e464b9f9cff97fb1b30`
- Полный список — в `SHA256SUMS-3.3.0.txt`.
<!-- /RU -->

<!-- EN -->
### Added
- **Native PC Remote Control (`agy_remote_control.js`, `agy_remote_control.css`, `tools/pc_bridge/`):**
  - native Leostryx ↔ Antigravity Desktop chat over local Wi-Fi without the Google web page or `X-Frame-Options` (requests routed via `termrun` + Python `urllib` to bypass WebView CSP/mixed content);
  - local bridge `leostryx_pc_bridge.py` + `start_windows.bat` + `tools/pc_bridge/README.md` (packaged as `leostryx-pc-bridge-3.3.0.zip`);
  - `language_server` discovery via `~/.gemini/antigravity/daemon/hub_*.json`, automatic `qrcode` install for console ASCII QR on Windows, real Wi-Fi IP selection (skips TUN/VPN/Docker), Bearer token persisted in `.bridge_token`.
- **Full Conversations list instead of `<select>` dropdown:** open, create (`+`), rename (`✎`), and delete (`🗑`) PC chats with visible action buttons on each row and in the active chat bar.
- **Composer matching the main chat:**
  - monochrome SVG icons (`+`, `✦`, robot, context ring, shield, mic/waveform, send/stop);
  - **Model** sheet grouping PC models by family with `↻` refresh and inline thinking level selection (`Low / Medium / High / XHigh`);
  - **Security profile** sheet (3 modes: Request review / Agent-assisted / Turbo mode) forwarding `autoExecutionPolicy` (`OFF` / `AUTO` / `EAGER`) to PC;
  - **`+` Add context** menu, **Subagents** list (`@self`, `@research`, `@android-debugger`, etc.), **Context & status** sheet (approximate token estimate);
  - `/` and `@` autocomplete, clipboard image paste, attachment thumbnails, image-only send, live voice dictation (`onPartial` via `window.AgyDictation`).
- **Interactive agent cards:** command/file permission confirmations (Allow / Deny) and `askQuestion` cards (options + write-in input) via `HandleCascadeUserInteraction`.
- **QR scanner & session persistence (`agy_ssh.js`, `agy_player.js`, `agy_remote_control.js`):** redesigned viewfinder (excluded from `agy_player.js`), auto-connect on `leostryx://pair?...`, session persistence in `leostryx.pcBridge.last.v1`, top-bar remote button opens the active connected PC chat directly.
- **Documentation:** Remote Control setup guide added to the main `README.md` (RU and EN).

### Fixed
- **Chat rename & delete:** fixed `UpdateConversationAnnotations` payload (`cascadeIds: [cid]` array instead of singular `cascadeId`), read `annotations.title` first in `normalize_cascades`, removed the old `__agyThemeSelect` wrapper that hid action buttons.
- **Narrow dropdown menus:** replaced with full-width custom popover sheets above the composer (fixes single-letter vertical wrapping).
- **Default model resolution:** added `resolve_default_model()` (`GetUserStatus` → model configs → latest chat) and explicit error instead of sending an empty `planModel`.
- **Attachments & Retry:** images are preserved on send failure, chips clear on success, Retry no longer touches queued composer attachments.
- **UI/UX:** scrollable Devices panel, `PC · Antigravity` tab routing, session ends only on `✕`, `visualViewport` keyboard lift, single textarea border, `Unauthorized` banner with "Scan new QR" button.
- **Version & cache-busting:** `versionName = 3.3.0`, `versionCode = 3300`, refreshed `?v=<sha8>` hashes in `app/assets/web/index.html`.

### Build checksums (SHA-256)
- `Leostryx-3.3.0-standard.apk`: `7a2d3c25bab2f5f6ce7452fbd2d059b23636138190e2c7c470a48b10716aaa63`
- `Leostryx-3.3.0-bypass.apk`: `c5039581b1a0eaf8077fde0e494433800f320d4582bcab93345d064d8e4e0da4`
- `Leostryx-3.3.0-source.zip`: `68caec978058704a874c845a8fdd182904d0a5b616b8c78ea68fe5558bffbec8`
- `leostryx-pc-bridge-3.3.0.zip`: `938d57d520bb3d15472ff5a2a3d0c02532bc72963f099e464b9f9cff97fb1b30`
- Full checksum list is in `SHA256SUMS-3.3.0.txt`.
<!-- /EN -->

## v3.2.9 — 2026-12-24 (build 3209: вызов `agy-browser` / `exa` через `call_mcp_tool` для всех моделей и фикс обёртки Ninja для CMake 3.22.1)

<!-- RU -->
### Исправлено
- **Доступ к `agy-browser` и `exa` для пользовательских моделей и провайдеров** (`agy_web_action.js`): обновлён `buildPrompt()` для быстрого действия `/web` — теперь промпт явно указывает вызывать lazy MCP-инструменты через `call_mcp_tool` (`ServerName: "agy-browser"`, `ToolName: "browser_open"` / `"browser_read"`, и `ServerName: "exa"`, `ToolName: "web_search_exa"` / `"web_fetch_exa"`), чтобы сторонние модели (DeepSeek и др.) не пытались звать их напрямую с ошибкой `unknown tool`.
- **Совместимость `CMake 3.22.1` (glibc) и `Ninja` (bionic)** (`agy_tools.sh`):
  - вместо симлинка на `$PREFIX/bin/ninja` создаётся обёртка `#!/system/bin/sh` (`unset LD_PRELOAD` и восстановление `LD_LIBRARY_PATH="$PREFIX/lib..."`), чтобы glibc-сборка Kitware CMake корректно запускала bionic `ninja`;
  - в `op_verify()` проверка `$SDK/cmake/$ver/bin/cmake` (включая `3.22.1`) принимает как симлинк (`-L`), так и исполняемую обёртку (`-x`), а `ninja --version` проверяется с `env -u LD_LIBRARY_PATH`.
- **Обновлена версия и кэш-бастинг WebView**: `versionName = 3.2.9`, `versionCode = 3209`, обновлены `?v=<sha8>` в `agy_lazy.js` и `index.html`.

### Контрольные суммы сборки (SHA-256)
- `Leostryx-3.2.9-standard.apk`: `7bfd13756d329f3bb84e2f14ddb054b429d8abad9b2f537b98f4453dc9dcc94d`
- `Leostryx-3.2.9-bypass.apk`: `7d85eea6eaca96d13960c1998c3ad13dcd56c01b37a4abcf5ad622d71d30bccc`
- Полный список (включая `Leostryx-3.2.9-source.zip`) — в `SHA256SUMS-3.2.9.txt`.
<!-- /RU -->

<!-- EN -->
### Fixed
- **`agy-browser` & `exa` access for custom models and providers** (`agy_web_action.js`): updated `buildPrompt()` for `/web` to explicitly instruct models to invoke lazy MCP tools via `call_mcp_tool` (`ServerName: "agy-browser"`, `ToolName: "browser_open"` / `"browser_read"`, and `ServerName: "exa"`, `ToolName: "web_search_exa"` / `"web_fetch_exa"`), preventing custom models from calling them as top-level tools and failing with `unknown tool`.
- **`CMake 3.22.1` (glibc) and `Ninja` (bionic) compatibility** (`agy_tools.sh`):
  - replaced the `$PREFIX/bin/ninja` symlink inside the CMake SDK bin directory with a `#!/system/bin/sh` wrapper (`unset LD_PRELOAD`, restores `LD_LIBRARY_PATH="$PREFIX/lib..."`) so glibc Kitware CMake cleanly launches bionic `ninja`;
  - updated `op_verify()` to accept either a symlink (`-L`) or an executable wrapper (`-x`) for `$SDK/cmake/$ver/bin/cmake` (including `3.22.1`) and run `ninja --version` with `env -u LD_LIBRARY_PATH`.
- **Version bump & WebView cache-busting**: `versionName = 3.2.9`, `versionCode = 3209`, refreshed `?v=<sha8>` hashes in `agy_lazy.js` and `index.html`.

### Build checksums (SHA-256)
- `Leostryx-3.2.9-standard.apk`: `7bfd13756d329f3bb84e2f14ddb054b429d8abad9b2f537b98f4453dc9dcc94d`
- `Leostryx-3.2.9-bypass.apk`: `7d85eea6eaca96d13960c1998c3ad13dcd56c01b37a4abcf5ad622d71d30bccc`
- Full checksum list (including `Leostryx-3.2.9-source.zip`) is in `SHA256SUMS-3.2.9.txt`.
<!-- /EN -->

## v3.2.8 — 2026-12-23 (встроенный браузер агента, быстрый селектор моделей, холодный старт окружения, CMake 3.22.1, фикс `npx`/PATH, гифки/звуки ошибок и русские метки времени)

<!-- RU -->
### Добавлено
- **Встроенный агентский браузер (`agy-browser`) и веб-действия** (`AgentBrowserActivity`, `AgentBrowserServer`, `agy-browser-mcp.js`, `agy_web_action.js`): MCP-инструменты `browser_open`, `browser_read`, `browser_click`, `browser_type`, `browser_eval_js`, `browser_screenshot`, `browser_back`, `browser_reload`, `browser_close` и быстрое действие `/web` в чате. `bin/agy-browser-mcp.js` включён в `assets/runtime/manifest.json`.
- **Голосовая запись сообщений** (`agy_voice_recorder.js`): запись голосовых заметок прямо из поля ввода чата.
- **Настоящий CMake 3.22.1 (ARM64)** (`agy_tools.sh`, `agy_tools.js`): добавлена установка официального Kitware `CMake 3.22.1` ARM64 (через `ld-linux-aarch64.so.1`), карточка и кнопка установки с зелёным бейджем статуса `Установлено 3.22.1` в разделе «Инструменты», поддержка пина `cmake=<ver>` в `.agy-toolchain` и явная пометка моста при замене.
- **Видимые карточки диагностики ошибок (`agy_fix18.js`)**: информативные карточки с действиями («Повторить», «Сменить модель» и др.) для `empty_model_output`, `search_web` 404, остановки субагентов при рестарте сервера, конфликтов расписания и бинарных вложений.

### Исправлено
- **Гифка и звук при ошибке вместо уведомления о завершении** (`generated/main.js`, `agy_fun_notify.js`):
  - добавлены авторитативные события ядра UI `agy:turn-finished` (из перехода `RUNNING → IDLE` в `wEd` с учётом `ExecutorTerminationReason.ERROR` / `USER_CANCELED` и последнего шага `errorMessage`) и `agy:cascade-finished` (из `Bmb` для фона и других чатов);
  - отключён встроенный звук завершения `antigravityCascadeDone.mp3` в `Bmb`, когда каскад завершился с `ExecutorTerminationReason.ERROR`;
  - на карточку ошибки над композером (`input-box-notification-card`) добавлена явная метка `data-agy-error-card="1"`, а `detectTurnError()` расширен на `.text-error` (bubble-режим `TCd`), `agy:empty-model-output`, видимый `#agy-empty-output-banner` и реальные RU/EN тексты ошибок ядра (`Agent execution terminated due to error`, «Выполнение агента завершилось с ошибкой», «Что-то пошло не так», квоты, `Error ID` / «Идентификатор ошибки»);
  - добавлен снимок предсуществующих ошибок при отправке сообщения (старый баннер не отравляет следующий успешный ход), корректный сброс триггера при отмене пользователем (`USER_CANCELED`) и срабатывание при мгновенной ошибке без индикатора занятости.
- **Настройки гифок и звука возвращены в «Оформление»** (`agy_fix14_settings.js`): после переезда системных уведомлений в «Общие» блок выбора гифок и звуков снова доступен в разделе «Оформление».
- **Полный русский перевод относительных меток времени сообщений** (`generated/main.js`): под отправленным и завершённым сообщением вместо английских `just now` / `2 minutes ago` выводятся русские формы со склонениями («только что», «1 минуту назад», «2 минуты назад», «5 минут назад», часы/дни/недели/месяцы/годы); для английской локали сохранён оригинальный формат.
- **Холодный старт окружения Android** (`assets/env/overlay/bin/bash`, `assets/env/overlay/etc/profile.d/60-agy-android.sh`, `assets/env/overlay/lib/daemon/executor.py`, `classes.dex`): все 10 переменных (`ANDROID_HOME`, `ANDROID_SDK_ROOT`, `ANDROID_NDK_HOME`, `ANDROID_NDK_ROOT`, `ANDROID_CMAKE_HOME`, `JAVA_HOME`, `GRADLE_USER_HOME`, `LD_LIBRARY_PATH`, `BASH_ENV`, `ENV`) доступны с первого вызова `run_command` и в фоновых задачах `agy-daemon` без ручного `source`.
- **Потеря `PATH` в дочернем `bash` (фикс `npx` / `modern-web-guidance` / `npm run` / `.venv`)** (`assets/env/overlay/bin/bash`, `assets/env/overlay/bin/agy-fix-paths`): обёртка `$PREFIX/bin/bash` больше не затирает унаследованный `PATH`, сохраняя добавленные родителем каталоги (`~/.npm/_npx/.../node_modules/.bin`, `.venv/bin`) перед базовыми `runtime/bin → usr/bin → /system/bin`; `agy-fix-paths` также прописывает `script-shell=$PREFIX/bin/bash` в `~/.npmrc`.
- **Задержка открытия селектора моделей и выбора мышления** (`agy_providers.js`, `generated/patches/provider_model_groups.js`): введён единый кэш по ревизии (чтения моста `310 → 1`, `JSON.parse` `310 → 1`, `JSON.stringify` `187 → 0`) и защита `tick()` от лишних сканов DOM.
- **Диагностика Shizuku** (`agy_tools.sh`): корректная классификация состояний (`OK` / `INACTIVE` / `PERMISSION_REQUIRED` / `UNAVAILABLE` / `TIMEOUT` / `FAIL`) и исправление маскирования кода возврата `timeout` (`124`), чтобы выключенный необязательный Shizuku не считался поломкой среды.
- **Стабильность `empty_model_output` и ложные плашки над полем ввода** (`agy_fix18.js`): добавлен ограниченный автоповтор (`MAX_AUTO_RETRIES = 2`), а `scan()` теперь проверяет только реальные элементы ошибок/алертов/тостов, не реагируя на упоминания терминов в обычном тексте чата.
- **Верстка и скролл в «Инструментах»** (`agy_tools.js`, `agy_ru.css`): компактные кнопки «Удалить» в OpenJDK и NDK всегда прижаты к низу карточки (над ними появляется «Выбрать»), нижняя панель действий переведена из `sticky` в обычный поток без перекрывающей рамки, для плавной прокрутки добавлены `content-visibility: auto` и `contain: layout style`.
- **Чистый `bypass`-патч ядра `liblanguage_server.so`**: убраны 2 побочных байтовых патча из ранних тестовых сборок (отличие от `standard` — строго 15 байт проверки авторизации).

### Контрольные суммы сборки (SHA-256)
- `Leostryx-3.2.8-standard.apk`: `a607eefd1d928df5b96023b6fecbb167c3a99d30f463f93aadc5a26ec5523373`
- `Leostryx-3.2.8-bypass.apk`: `aee36f00cf0a3928f1ca338915a04b105dafbe150316f58f3f831142e6378553`
- Полный список (включая `Leostryx-3.2.8-source.zip`) — в `SHA256SUMS-3.2.8.txt`.
<!-- /RU -->

<!-- EN -->
### Added
- **Built-in agent browser (`agy-browser`) and `/web` quick action** (`AgentBrowserActivity`, `AgentBrowserServer`, `agy-browser-mcp.js`, `agy_web_action.js`): MCP tools `browser_open`, `browser_read`, `browser_click`, `browser_type`, `browser_eval_js`, `browser_screenshot`, `browser_back`, `browser_reload`, `browser_close` plus `/web` composer action. `bin/agy-browser-mcp.js` is tracked in `assets/runtime/manifest.json`.
- **Voice message recording** (`agy_voice_recorder.js`): record voice notes directly from the chat composer.
- **Real CMake 3.22.1 (ARM64)** (`agy_tools.sh`, `agy_tools.js`): official Kitware `CMake 3.22.1` ARM64 installation (via `ld-linux-aarch64.so.1`), dedicated UI card and green status badge (`Установлено 3.22.1` / `Installed 3.22.1`) in Tools, `.agy-toolchain` `cmake=<ver>` pinning, and explicit bridge labeling.
- **Actionable error diagnostic cards (`agy_fix18.js`)**: visible cards with quick actions (Retry, Switch model, etc.) for `empty_model_output`, `search_web` 404, server-restart subagent stops, schedule early-termination conflicts, and unsupported binary attachments.

### Fixed
- **Error GIF & sound playing completion media instead** (`generated/main.js`, `agy_fun_notify.js`):
  - added authoritative UI-engine events `agy:turn-finished` (from `wEd` `RUNNING → IDLE` transition with `ExecutorTerminationReason.ERROR` / `USER_CANCELED` and trailing `errorMessage` inspection) and `agy:cascade-finished` (from `Bmb` for background/other-chat cascades);
  - muted built-in `antigravityCascadeDone.mp3` playback in `Bmb` when a cascade ends with `ExecutorTerminationReason.ERROR`;
  - tagged `input-box-notification-card` with `data-agy-error-card="1"` when displaying errors and expanded `detectTurnError()` to cover `.text-error` (`TCd` chat bubbles), `agy:empty-model-output`, visible `#agy-empty-output-banner`, and real RU/EN core error strings (`Agent execution terminated due to error`, `Something went wrong`, quota messages, `Error ID`, etc.);
  - snapshotted pre-existing errors on send so stale error banners never poison a subsequent successful turn, disarmed on `USER_CANCELED`, and handled instant errors before busy indicators appear.
- **GIF & sound settings restored to Appearance** (`agy_fix14_settings.js`): after general notifications moved to General, the GIF/sound configuration panel is back inside Appearance.
- **Full Russian localization of relative message timestamps** (`generated/main.js`): localized `just now` and all relative intervals (minutes, hours, days, weeks, months, years) with proper Russian plural forms while keeping English untouched for EN locale.
- **Android environment cold start** (`assets/env/overlay/bin/bash`, `assets/env/overlay/etc/profile.d/60-agy-android.sh`, `assets/env/overlay/lib/daemon/executor.py`, `classes.dex`): all 10 Android/Java/Gradle/NDK/CMake environment variables are present on the very first `run_command` call after restart and in `agy-daemon` background tasks.
- **Child `bash` wiping inherited `PATH` (`npx` / `modern-web-guidance` / `npm run` / `.venv`)** (`assets/env/overlay/bin/bash`, `assets/env/overlay/bin/agy-fix-paths`): `$PREFIX/bin/bash` now preserves extra caller `PATH` segments (`~/.npm/_npx/.../node_modules/.bin`, `.venv/bin`) ahead of `runtime/bin → usr/bin → /system/bin`; `agy-fix-paths` also configures `script-shell=$PREFIX/bin/bash` in `~/.npmrc`.
- **Model selector & thinking-effort picker lag** (`agy_providers.js`, `generated/patches/provider_model_groups.js`): unified revision-based cache (`310 → 1` bridge reads, `310 → 1` `JSON.parse`, `187 → 0` `JSON.stringify`) and guarded `tick()` against redundant DOM scans.
- **Shizuku diagnostics** (`agy_tools.sh`): proper status classification (`OK` / `INACTIVE` / `PERMISSION_REQUIRED` / `UNAVAILABLE` / `TIMEOUT` / `FAIL`) and fixed exit-code `124` timeout masking so disabled optional Shizuku is not treated as a broken environment.
- **`empty_model_output` stability & false error cards over the composer** (`agy_fix18.js`): bounded auto-retry (`MAX_AUTO_RETRIES = 2`) and restricted `scan()` to actual error/alert/toast elements instead of chat prose.
- **Tools screen layout & scroll smoothness** (`agy_tools.js`, `agy_ru.css`): compact bottom-aligned Delete buttons in OpenJDK/NDK cards (with Select stacked above), removed `position: sticky` and floating border/background from the bottom action bar so it no longer overlaps content, and added `content-visibility: auto` + `contain: layout style` for smoother scrolling.
- **Clean `bypass` core patch (`liblanguage_server.so`)**: removed 2 unintended byte patches from early test builds (diff vs `standard` is strictly the 15-byte auth check patch).

### Build checksums (SHA-256)
- `Leostryx-3.2.8-standard.apk`: `a607eefd1d928df5b96023b6fecbb167c3a99d30f463f93aadc5a26ec5523373`
- `Leostryx-3.2.8-bypass.apk`: `aee36f00cf0a3928f1ca338915a04b105dafbe150316f58f3f831142e6378553`
- Full checksum list (including `Leostryx-3.2.8-source.zip`) is in `SHA256SUMS-3.2.8.txt`.
<!-- /EN -->

## v3.2.7 — 2026-12-22 (ядро 2.41.2, Swarm, Remote Control, безопасность, превью localhost и уменьшение APK)

<!-- RU -->
### Обновлено ядро
- **Обновлено ядро `liblanguage_server.so` и база веб-клиента до `2.41.2`** (сборка ядра от `2026-12-19`, `main.js` 9,9 → 15,0 МБ, `compiled_tailwind.css` 236 → 442 КБ, новые переводы `i18n/*`, `prism/components/*`, иконки, голоса и адаптация `agy_2412_adapt.css` / `agy_2412_popups.js`). В обоих вариантах снята проверка `enable-developer-mode` в `SetMendelFlagOverrides` для работы Swarm.

### Добавлено
- **Поддержка Swarm**: Mendel overrides (`enable-native-swarm`, `enable-sidecars`, `enable-swarm-overview`, `enable-swarm-graph-tab`, `enable-swarm-monitor`, `enable-remote-swarm-pill`, `enable-swarm-raw-tab`).
- **Изолированное превью localhost**: `LoopbackPreviewProxy`, `SandboxPreviewActivity`, `PreviewBridge` (`window.AgyPreview`), `agy_preview.js`.
- **Плоский селектор «модель + усилие»**, главный экран и доставка Queue/Steer (`agy_home_ux.js`), Remote Control (`RemoteAuthBridge` с EC P-256 в Keystore, биометрия/PIN, QR-сканер), меню `+` / `hub` / полноэкранный режим в Артефактах, отладочная сводка `op_debuginfo`, фильтр 152 рабочих плагинов.

### Исправлено и усилено
- Задвоение кнопки в Артефактах, CSP для вкладки `🐝 Swarm` (`AppHtmlInjector`), выбор мышления в селекторе, название приложения `Leostryx` без версии, правки `agy_paths.js` / `agy_code_editor.js` / `agy_customizations.js` / `agy_plugins_ru.js`.
- **Безопасность**: пиннинг сертификата ядра (`CoreReadyProbe`, `CorePinnedTrustManager`), блок служебных портов для iframe, усиление `SystemGatewayServer`, `AgyGateway`, `AgyShade`, `LocalAssetServer`, `agy-clean-shizuku`, `agy-daemon`, `agy-upgrade`.
- **Размер APK**: уменьшен с 382 МБ до 192 МБ (`liblanguage_server.so` в DEFLATE, удалены `armeabi-v7a` и лишние ресурсы).

### Контрольные суммы сборки (SHA-256)
- `Leostryx-3.2.7-standard.apk`: `0c59e0454e186e8fa81325f53ab74a535b1ba754111d78dd5b372e7599935c7b`
- `Leostryx-3.2.7-bypass.apk`: `44591ef3a8ca7664ed36299552e74e8eaba66a200e0f668b3d8abf0cb26bf1d3`
- Полный список (включая `Leostryx-3.2.7-source.zip`) — в `SHA256SUMS-3.2.7.txt`.
<!-- /RU -->

<!-- EN -->
### Core update
- **Updated `liblanguage_server.so` and web client base to `2.41.2`** (`2026-12-19` core build, `main.js` 9.9 → 15.0 MB, `compiled_tailwind.css` 236 → 442 KB, new `i18n/*`, `prism/components/*`, icons, voices, and `agy_2412_adapt.css` / `agy_2412_popups.js`). Both variants bypass `enable-developer-mode` in `SetMendelFlagOverrides` for Swarm.

### Added
- **Swarm support**: Mendel overrides (`enable-native-swarm`, `enable-sidecars`, `enable-swarm-overview`, `enable-swarm-graph-tab`, `enable-swarm-monitor`, `enable-remote-swarm-pill`, `enable-swarm-raw-tab`).
- **Isolated localhost preview**: `LoopbackPreviewProxy`, `SandboxPreviewActivity`, `PreviewBridge` (`window.AgyPreview`), `agy_preview.js`.
- **Flat model + thinking selector**, Home "Waiting for your reply" & Queue/Steer delivery (`agy_home_ux.js`), Remote Control (`RemoteAuthBridge` EC P-256 Keystore, biometric/PIN, QR scanner), Artifacts `+` / `hub` / fullscreen, `op_debuginfo`, and 152 mobile-ready plugins.

### Fixed & Hardened
- Duplicate Artifacts button, Swarm tab CSP (`AppHtmlInjector`), model-selector thinking-effort clicks, version-free `Leostryx` app label, and `agy_paths.js` / `agy_code_editor.js` / `agy_customizations.js` / `agy_plugins_ru.js` fixes.
- **Security**: core cert SHA-256 pinning (`CoreReadyProbe`, `CorePinnedTrustManager`), loopback iframe service-port blocking, `SystemGatewayServer`/`AgyGateway`/`AgyShade`/`LocalAssetServer` and CLI hardening (`agy-clean-shizuku`, `agy-daemon`, `agy-upgrade`).
- **APK size**: reduced from 382 MB to 192 MB (DEFLATE `liblanguage_server.so`, dropped `armeabi-v7a` and unused assets).

### Build checksums (SHA-256)
- `Leostryx-3.2.7-standard.apk`: `0c59e0454e186e8fa81325f53ab74a535b1ba754111d78dd5b372e7599935c7b`
- `Leostryx-3.2.7-bypass.apk`: `44591ef3a8ca7664ed36299552e74e8eaba66a200e0f668b3d8abf0cb26bf1d3`
- Full checksum list (including `Leostryx-3.2.7-source.zip`) is in `SHA256SUMS-3.2.7.txt`.
<!-- /EN -->

## v3.2.6 — 2026-12-14 (build 106: сохранение AGENTS.md при смене ядра, быстрый редактор в Артефактах, загрузка из документа и фикс ленивых экранов настроек)

<!-- RU -->
### Добавлено
- **Кнопка быстрого редактирования `AGENTS.md` в Артефактах** (`agy_agents_ui.js`, `agy_paths.js`): слева от кнопки CodeMirror (`</>`) в верхней панели Артефактов появилась кнопка открытия полноэкранного редактора глобальных инструкций (`window.__agyAgentsEditor`) — с быстрыми правилами, счётчиком символов/строк, индикатором несохранённых изменений `●` и поддержкой Android Back / `Escape`. Все правки мгновенно синхронизируются с разделом «Настройки пользователя → Инструкции (`AGENTS.md`)» через событие `agy:agents-updated`.
- **Загрузка инструкций из документа** (`agy_agents_ui.js`, `agy_customizations.js`, `agy_tools.sh`): кнопка «Загрузить документ» добавлена и в быстрый редактор из Артефактов, и в Настройки пользователя. Поддерживаются `.md`, `.txt` и любые текстовые файлы, а также Word **`.docx`** (`read-docx` / `read-docx-chunk`); если в поле уже есть текст, предлагается выбор «Заменить» или «В конец».

### Исправлено
- **Вечная «Загрузка…» в пунктах настроек при открытии из чата** (`agy_lazy.js`, `agy_brand.js`, `agy_ru.js`): ленивые модули (`Настройки пользователя`, `Инструменты`, `MCP`, `Резервное копирование`, `О программе`, `Обратная связь`, `Экспорт сессии`) грузились по относительному пути `./agy_*.js`, поэтому на глубоком маршруте чата (`/c/<uuid>/...`) ядро возвращало `index.html` вместо JS и экран навсегда зависал на «Загрузка…». Теперь скрипты и ассеты на HTTP(S) всегда резолвятся от корня (`/agy_*.js`, `/brand/...`), после `onload` проверяется фактическая регистрация mount-функции, а при сбое показывается кнопка «Повторить».
- **Сброс инструкций `AGENTS.md` при смене ядра (Gemini ↔ пользовательские модели)** (`agy_agents_ui.js`, `agy_customizations.js`, `agy_tools.sh`):
  - чтение и сохранение `~/.gemini/config/AGENTS.md` переведены на единое чанковое хранилище `window.__agyAgentsStore` (`read-instructions-chunk` по 12 КБ, `save-instructions-begin/chunk/commit` по 24 КБ) с честной проверкой `rc === "0"` и `@@instr-saved` — устранены обрезка ответа на 24 КБ лимите `AgyTools.read()`, скрытый отказ `ERR:arg` на 64 КБ лимите `AgyTools.start()` и ложное уведомление об успешном сохранении;
  - пустой файл сохраняется как `\n` (1 байт), чтобы `OnboardingSeeder` не откатывал его к стандартному `seed/AGENTS.md` при перезапуске/смене ядра;
  - при сохранении пользовательских инструкций выставляется маркер `.agents-user-custom` (и локальный бэкап `.agents-user-backup.md`), благодаря чему `op_selfheal` и `gradle_write_agents_note` больше не дописывают удалённые шаблонные блоки обратно поверх пользовательского файла;
  - кнопка «Синхронизировать» в Настройках пользователя теперь также сохраняет несохранённые правки `AGENTS.md`.

### Контрольные суммы сборки (SHA-256)
- `Leostryx-3.2.6-standard.apk`: `7faf928a50557df2466c784ab1e362ea5d1f1fd3ccec2b67d999a75f8c303aee`
- `Leostryx-3.2.6-bypass.apk`: `2c330ec34a115282960f1615f37f9112e38ab0e62ec8a74e13ba976791f540dd`
- Полный список (включая `Leostryx-repo.zip`) — в `SHA256SUMS-3.2.6.txt`.
<!-- /RU -->

<!-- EN -->
### Added
- **Quick `AGENTS.md` editor button in Artifacts** (`agy_agents_ui.js`, `agy_paths.js`): added a button to the left of the CodeMirror (`</>`) button in the Artifacts toolbar opening a full-screen global instructions editor (`window.__agyAgentsEditor`) with quick rule pills, char/line counter, unsaved indicator `●`, and Android Back / `Escape` support. Changes stay in sync with Settings → User Customizations → Instructions (`AGENTS.md`) via the `agy:agents-updated` event.
- **Load instructions from a document** (`agy_agents_ui.js`, `agy_customizations.js`, `agy_tools.sh`): added a "Load Document" button to both the Artifacts quick editor and User Settings, supporting `.md`, `.txt`, plain text files, and Word **`.docx`** (`read-docx` / `read-docx-chunk`), with a Replace / Append choice when the editor already contains text.

### Fixed
- **Stuck "Loading…" state in lazy Settings sections opened from a chat route** (`agy_lazy.js`, `agy_brand.js`, `agy_ru.js`): on-demand modules (User Customizations, Tools, MCP, Backup, About, Feedback, Session Export) were fetched via relative `./agy_*.js` URLs, so on deep chat routes (`/c/<uuid>/...`) the core served `index.html` instead of JS and the screen stayed stuck on "Loading…". Scripts and assets over HTTP(S) now always resolve from the root (`/agy_*.js`, `/brand/...`), `onload` verifies actual handler registration, and failures show a "Retry" button.
- **`AGENTS.md` instructions resetting when switching cores (Gemini ↔ custom providers)** (`agy_agents_ui.js`, `agy_customizations.js`, `agy_tools.sh`):
  - reading and saving `~/.gemini/config/AGENTS.md` now use the shared chunked store `window.__agyAgentsStore` (`read-instructions-chunk` 12 KiB, `save-instructions-begin/chunk/commit` 24 KiB) with strict `rc === "0"` and `@@instr-saved` verification — eliminating the 24 KiB `AgyTools.read()` tail truncation, silent `ERR:arg` failures above the 64 KiB `AgyTools.start()` cap, and false "saved successfully" alerts;
  - empty saves write `\n` (1 byte) so `OnboardingSeeder` never overwrites the file with default `seed/AGENTS.md` on core restart;
  - user edits mark `.agents-user-custom` (plus a local `.agents-user-backup.md`), preventing `op_selfheal` and `gradle_write_agents_note` from re-appending removed template blocks on top of custom rules;
  - "Sync All" in User Settings now also persists any unsaved `AGENTS.md` edits.

### Build checksums (SHA-256)
- `Leostryx-3.2.6-standard.apk`: `7faf928a50557df2466c784ab1e362ea5d1f1fd3ccec2b67d999a75f8c303aee`
- `Leostryx-3.2.6-bypass.apk`: `2c330ec34a115282960f1615f37f9112e38ab0e62ec8a74e13ba976791f540dd`
- Full checksum list (including `Leostryx-repo.zip`) is in `SHA256SUMS-3.2.6.txt`.
<!-- /EN -->

## v3.2.5 — 2026-12-13 (build 105: возврат в чат при смене ядра, логотип загрузки, бейдж субагентов, действия файлов, Lightbox и тяжёлые вложения)

<!-- RU -->
### Добавлено
- **Бейдж фактической модели субагента** (`agy_subagent_badge.js`): показывает реальную модель генерации рядом с заголовком карточки и вкладки субагента по `GetCascadeTrajectoryGeneratorMetadata` (без патчинга `main.js`), с индикаторами `≠` (семейство отличается от родительского чата) и `↻` (модель менялась между шагами). Во время экрана загрузки или смены ядра сканирование приостанавливается.
- **Быстрые действия для файлов в чате** (`agy_paths.js`, `agy_tools.sh`): долгое нажатие (350 мс) или ПКМ на любой локальный путь или ссылку `file://` (включая относительные пути внутри `<code>`) открывает карточку действий: «В редактор», «Открыть в приложении» (операция `openfile` — `ACTION_VIEW` с MIME-типом самого файла через DocumentsProvider/Shizuku), «Открыть папку», «Копировать путь» и «Копировать отн. путь».
- **Полноэкранный Lightbox для изображений** (`agy_media.js`): тап по картинке в сообщениях чата, артефактах и превью прикреплённых фото в поле ввода (`[data-testid="input-attachment-open"]`) открывает полноразмерный оригинал (через React Fiber `kP`/`media` вместо сжатого 320px thumbnail) с чётким pinch-to-zoom (`1x–5x` с перерисовкой в CSS-пикселях), double-tap (`1x ↔ 2.5x`), быстрым панорамированием, свайп-закрытием и поддержкой Android Back.
- **Защита от тяжёлых вложений в чате** (`agy_paths.js`, `agy_tools.sh`): выбор через скрепку чата файлов сверх лимита (>10 МБ для PDF/документов/текста, ≥20 МБ для остальных файлов) перехватывается до React, путь находится на диске операцией `fileresolve` (по имени и размеру), и в поле ввода вставляется локальная ссылка `[имя · размер](file:///...)` без ошибки лимита и OOM.

### Исправлено
- **Переключение ядра Antigravity (Gemini) → пользовательские модели не возвращало в чат** (`agy_loading.js`, `startup_ready.js`, `agy_providers.js`): в режиме провайдеров ядро греется дольше (шлюз + discovery моделей), а экран загрузки безусловно уходил через 15 с («100% Готово» без UI), оставляя пустой тёмный экран, и `startup_ready` перезагружал страницу каждые 12 с, не давая буту React завершиться. Теперь экран возврата держится до реальной готовности UI (до 90 с), дедлайн `startup_ready` при рестарте ядра — 45 с с ожиданием ответа ядра перед перезагрузкой, флаг рестарта не воскресает после удаления («зомби-флаг» `{pct:98}` без `ts`) и не протухает между перезагрузками. Если натив не перезагрузил страницу после ответа ядра, JS сам перезагружается на сохранённый маршрут чата.
- **Маршрут чата при переключении из настроек**: `__agyNavRestore` теперь сохраняется в `applyRestart()` для всех точек входа (чекбокс в настройках, сохранение/удаление провайдера), а не только быстрым переключателем из шапки чата.
- **Битый конфиг провайдеров мог ронять рендер**: `__agyProviderSpecs`/`buildSpecs` больше не бросают исключение на не-массивах `connections`/`selected` — пустой список моделей вместо пустого экрана.
- **Артефакт части чата вместо логотипа на загрузочном экране** (`agy_loading.js`, `brand/loading_01_owl.json`, `brand/loading_02_lynx.json`): у совы и рыси mono-контуры были обёрнуты во вложенный `<ns0:svg>` и не рисовались; контуры грузились относительным `./brand/...` до вставки `<base>`, поэтому при перезагрузке на глубоком маршруте чата ядро отдавало HTML SPA вместо SVG и он попадал в кэш логотипа; стеклянные темы отдавали фон экрана загрузки с альфой, и сквозь него просвечивал чат. Теперь пути абсолютные (`/brand/...`), содержимое логотипа валидируется, кэш контуров — v2 (битый v1 не читается), фон и карточка экрана загрузки всегда непрозрачные, сцена логотипа обрезается `overflow:hidden`/`contain:paint`.
- **Автозакрытие всплывающей карточки «Настройки уведомлений»** (`agy_ru.js`): диалог запроса системных уведомлений больше не мешает работе поверх чата (при этом `#agy-loading` и экраны настроек не затрагиваются).
- **Пути с кириллицей в `agy_paths.js`**: `runTerm` переведён с `btoa` на UTF-8 (`utf8ToB64`), а `resolveAbsolutePath` использует текущий `agyProjectPath`.

### Контрольные суммы сборки (SHA-256)
- `Leostryx-3.2.5-standard.apk`: `374b1535b365f8ef008c51a3227d20de0cef2eec6c6cf8edfa48c1b37e2f6906`
- `Leostryx-3.2.5-bypass.apk`: `b9342967e195ddbd82aa3386457264fad039411600a4d09ef3aaf7813eb9b18b`
- Полный список (включая `Leostryx-repo.zip`) — в `SHA256SUMS-3.2.5.txt`.
<!-- /RU -->

<!-- EN -->
### Added
- **Actual subagent model badge** (`agy_subagent_badge.js`): displays the real generation model next to subagent card/tab headers via `GetCascadeTrajectoryGeneratorMetadata` (without patching `main.js`), with `≠` (family differs from parent chat) and `↻` (model changed across steps) indicators. Scanning pauses while `#agy-loading` or a core restart is active.
- **Quick file actions in chat** (`agy_paths.js`, `agy_tools.sh`): long-press (350 ms) or right-click on any local path or `file://` link (including relative paths inside `<code>`) opens an action card: "Open in editor", "Open in app" (`openfile` op — `ACTION_VIEW` with the file's MIME type via DocumentsProvider/Shizuku), "Open folder", "Copy path", and "Copy relative".
- **Full-screen image Lightbox** (`agy_media.js`): tapping images in chat messages, artifacts, and composer attachment previews (`[data-testid="input-attachment-open"]`) opens the full-resolution original (resolved via React Fiber `kP`/`media` instead of the 320px thumbnail) with crisp pinch-to-zoom (`1x–5x` re-rendered in CSS pixels), double-tap (`1x ↔ 2.5x`), fast panning, swipe-down dismiss, and Android Back support.
- **Large chat attachment protection** (`agy_paths.js`, `agy_tools.sh`): picking oversized files via the chat paperclip (>10 MB for PDF/documents/text, ≥20 MB for other files) is intercepted before React, resolved on disk via `fileresolve` (by basename and size), and inserted into the composer as a local `[name · size](file:///...)` link without hitting the size-limit error or OOM.

### Fixed
- **Switching the core from Antigravity (Gemini) to custom providers did not return to the chat** (`agy_loading.js`, `startup_ready.js`, `agy_providers.js`): in providers mode the core warms up longer (gateway + model discovery), while the loading screen unconditionally left after 15s ("100% Done" with no UI), leaving a blank dark screen, and `startup_ready` reloaded the page every 12s, never letting the React boot finish. The return screen now stays until the UI is actually ready (up to 90s), the `startup_ready` deadline after a core restart is 45s and waits for the core to answer before reloading, the restart flag no longer resurrects after deletion (the `{pct:98}` zombie flag without `ts`) and does not expire between reloads. If the native side does not reload the page after the core answers, JS reloads itself to the saved chat route.
- **Chat route when switching from Settings**: `__agyNavRestore` is now saved in `applyRestart()` for every entry point (the Settings checkbox, saving/deleting a provider), not only by the quick toggle in the chat header.
- **A broken provider config could crash rendering**: `__agyProviderSpecs`/`buildSpecs` no longer throw on non-array `connections`/`selected` — an empty model list instead of a blank screen.
- **A clipped piece of the chat instead of the logo on the loading screen** (`agy_loading.js`, `brand/loading_01_owl.json`, `brand/loading_02_lynx.json`): the owl and lynx mono contours were wrapped in a nested `<ns0:svg>` and never rendered; contours were fetched via relative `./brand/...` before `<base>` was inserted, so on a reload at a deep chat route the core served the SPA HTML instead of the SVG and it landed in the logo cache; glass themes gave the loading screen a translucent background, letting the chat show through. Paths are now absolute (`/brand/...`), logo markup is validated, the contour cache is v2 (the broken v1 is ignored), the loading screen background and card are always opaque, and the logo stage is clipped with `overflow:hidden`/`contain:paint`.
- **Auto-dismiss of the "Notification preferences" popup card** (`agy_ru.js`): the system notification prompt no longer blocks the chat view (while leaving `#agy-loading` and Settings screens untouched).
- **Non-ASCII paths in `agy_paths.js`**: `runTerm` now uses UTF-8 base64 (`utf8ToB64`) instead of `btoa`, and `resolveAbsolutePath` respects the active `agyProjectPath`.

### Build checksums (SHA-256)
- `Leostryx-3.2.5-standard.apk`: `374b1535b365f8ef008c51a3227d20de0cef2eec6c6cf8edfa48c1b37e2f6906`
- `Leostryx-3.2.5-bypass.apk`: `b9342967e195ddbd82aa3386457264fad039411600a4d09ef3aaf7813eb9b18b`
- Full checksum list (including `Leostryx-repo.zip`) is in `SHA256SUMS-3.2.5.txt`.
<!-- /EN -->

## v3.2.4 — 2026-12-12 (build 104: ускорение старта на ~700 КБ, единый DOM-диспетчер, масштаб интерфейса, скролл/GPU и фикс уведомлений об ошибках)

<!-- RU -->
### Добавлено
- **Ползунок «Масштаб интерфейса» (`75%–130%`) в «Настройки → Оформление»** (`agy_scale.js`): быстрые пресеты `85 / 95 / 100 / 110 / 120%`, сохранение в `localStorage` (`agyInterfaceScale`), мгновенное применение без перезапуска.
- **Лёгкий ленивый загрузчик тяжёлых экранов (`agy_lazy.js`, ~3 КБ)**: `agy_tools.js` (208 КБ), `agy_customizations.js` (92 КБ), `agy_mcp.js` (54 КБ) и `agy_export_session.js` (45 КБ) больше не парсятся при старте и подгружаются только при первом открытии соответствующей вкладки или экспорта сессии.
- **Автоматический кэш-бастинг WebView в `rebuild.py`**: перед упаковкой автоматически обновляются `?v=<sha8>` в `index.html` и `agy_lazy.js` для всех локальных JS/CSS, чтобы WebView не отдавал устаревшие скрипты из кэша после обновления APK.
- **Автоподчистка журналов `agy-tools/job-*` и `brain/tempmediaStorage`**: в `cleanws` добавлена очистка `brain/tempmediaStorage`, а `agy_tools.sh` автоматически удаляет завершённые `job-*` старше 1 часа при накоплении более 40 каталогов (сохраняются 20 последних).

### Изменено
- **Ускорение холодного старта (`agy_loading.js`: 342 КБ → 42 КБ, -88%)**: 308 КБ SVG-контуров паков вынесены из синхронного `<head>`-скрипта в отдельные `brand/loading_<pack>.json`; активный пак кэшируется в `localStorage` (`agyBrandSvgCache`) для мгновенной отрисовки в первом кадре без мигания.
- **Единый rAF-диспетчер DOM-мутаций (`window.__agyDomBus`)**: 12 отдельных `subtree`-наблюдателей `MutationObserver` в `agy_ru.js`, а также наблюдатели из `agy_media.js`, `agy_paths.js`, `agy_player.js`, `agy_shield.js` и `agy_fun_notify.js` объединены в один общий наблюдатель с отсечением пересчётов на `characterData` при стриминге и паузой при `document.hidden`.
- **Мобильные GPU- и скролл-оптимизации (`web_optimizations.js`)**: добавлены `contain: layout style` на ходах диалога, `overscroll-behavior-y: contain` и `touch-action: pan-y pinch-zoom` на контейнерах чата, отключены полноэкранные `mask-image` на `autoscroll-viewport` и тяжёлый мобильный `backdrop-filter` на `.home-greeting-frosted`.
- **Убраны дублирующие вечные `setInterval`-поллеры**: удалены `400 мс` для кнопки субагентов, `800 мс` в `agy_media.js` и `1000 мс` в `agy_term_keys.js`; `translateAnnouncements` в `agy_ru.js` переведён с синхронного `TreeWalker` на батчинг через `requestAnimationFrame`.

### Исправлено
- **Уведомления об ошибках агента (`agy_fun_notify.js`)**:
  - при мгновенных `HTTP 400`, `loop detected` / `request_loop_detected` и сбоях вне `fetch` срабатывают гифка и звук ошибки, выбранные в «Оформлении», а не успеха;
  - детектор ошибок теперь проверяет **только последний ход** и игнорирует текст и код внутри обычного ответа агента (`[data-markdown-root]`, `.prose`, `pre`, `code`), исключая ложные срабатывания;
  - под гифкой ошибки в чате теперь отображается подпись «Ошибка выполнения ❌» вместо «Задача выполнена 🎉».
- **Ошибки правил в `core.log`**: при генерации `~/.gemini/config/rules/custom_subagents.md` добавлен YAML frontmatter `trigger: always_on`, устраняющий повторяющиеся ошибки `CORTEX_MEMORY_TRIGGER_UNSPECIFIED`.

### Контрольные суммы сборки (SHA-256)
- `Leostryx-3.2.4-standard.apk`: `dac397964da83e675fe3398ebf0e54d78f6b96db155a7a20bd816b8f72d2a723`
- `Leostryx-3.2.4-bypass.apk`: `37faeaec4bd5a76d07211c32e83fe819cceace76a1e13b21e6c2e7d511bd2af7`
- `Leostryx-repo.zip`: `c6d1e10a3f85fc4e1fee13b0e23dfda15b2f7a6fba66c04f4f543c01d323734f`
<!-- /RU -->

<!-- EN -->
### Added
- **Interface scale slider (`75%–130%`) in Settings → Appearance** (`agy_scale.js`): quick presets `85 / 95 / 100 / 110 / 120%`, persisted in `localStorage` (`agyInterfaceScale`), applies immediately without restarting.
- **Lightweight lazy loader for heavy screens (`agy_lazy.js`, ~3 KB)**: `agy_tools.js` (208 KB), `agy_customizations.js` (92 KB), `agy_mcp.js` (54 KB), and `agy_export_session.js` (45 KB) are no longer parsed at startup and load on first access.
- **Automatic WebView cache-busting in `rebuild.py`**: refreshes `?v=<sha8>` hashes in `index.html` and `agy_lazy.js` for all local JS/CSS assets before packing so WebView never serves stale cached scripts after an APK update.
- **Automatic pruning of `agy-tools/job-*` logs & `brain/tempmediaStorage`**: `cleanws` now cleans `brain/tempmediaStorage`, and `agy_tools.sh` automatically removes finished `job-*` directories older than 1 hour once more than 40 accumulate (keeping the 20 newest).

### Changed
- **Faster cold start (`agy_loading.js`: 342 KB → 42 KB, -88%)**: extracted 308 KB of inline brand SVG paths from the synchronous `<head>` script into per-pack `brand/loading_<pack>.json` files; the active pack is cached in `localStorage` (`agyBrandSvgCache`) for instant first-frame rendering without flicker.
- **Unified rAF DOM dispatcher (`window.__agyDomBus`)**: consolidated 12 separate subtree `MutationObserver` instances in `agy_ru.js` plus observers from `agy_media.js`, `agy_paths.js`, `agy_player.js`, `agy_shield.js`, and `agy_fun_notify.js` into a single observer that skips layout callbacks on `characterData` text streaming and pauses while `document.hidden`.
- **Mobile GPU & scroll optimizations (`web_optimizations.js`)**: added `contain: layout style` on conversation turns, `overscroll-behavior-y: contain` and `touch-action: pan-y pinch-zoom` on chat scroll containers, and disabled full-viewport `mask-image` on `autoscroll-viewport` plus mobile `backdrop-filter` on `.home-greeting-frosted`.
- **Removed redundant permanent `setInterval` pollers**: removed `400 ms` subagents polling, `800 ms` in `agy_media.js`, and `1000 ms` in `agy_term_keys.js`; switched `translateAnnouncements` in `agy_ru.js` from synchronous `TreeWalker` scans to `requestAnimationFrame` batching.

### Fixed
- **Agent error notifications (`agy_fun_notify.js`)**:
  - instant `HTTP 400`, `loop detected` / `request_loop_detected`, and non-`fetch` failures now play the configured error GIF and sound instead of success;
  - error detection now inspects **only the latest turn** and ignores agent markdown prose and code blocks (`[data-markdown-root]`, `.prose`, `pre`, `code`), eliminating false positives;
  - inline error cards in chat now display `Task failed ❌` instead of `Task done 🎉`.
- **Rule trigger errors in `core.log`**: added `trigger: always_on` YAML frontmatter when generating `~/.gemini/config/rules/custom_subagents.md`, eliminating repeated `CORTEX_MEMORY_TRIGGER_UNSPECIFIED` errors.

### Build checksums (SHA-256)
- `Leostryx-3.2.4-standard.apk`: `dac397964da83e675fe3398ebf0e54d78f6b96db155a7a20bd816b8f72d2a723`
- `Leostryx-3.2.4-bypass.apk`: `37faeaec4bd5a76d07211c32e83fe819cceace76a1e13b21e6c2e7d511bd2af7`
- `Leostryx-repo.zip`: `c6d1e10a3f85fc4e1fee13b0e23dfda15b2f7a6fba66c04f4f543c01d323734f`
<!-- /EN -->

## v3.2.3 — 2026-12-05 (build 103)

<!-- RU -->
### Добавлено
- **Полноэкранный встроенный IDE-редактор кода (CodeMirror 6)** (`agy_code_editor.js`, `agy_codemirror.js`, `agy_paths.js`, `agy_tools.sh`):
  - кнопка **`</>`** в верхней панели окна Артефактов открывает полноценный редактор на весь экран: шапка с кнопкой выхода `←`, проводником, путём файла, индикатором несохранённых изменений `●` и кнопкой сохранения; вкладки открытых файлов; выезжающий слева проводник (папки, фильтр, недавние файлы, создание нового файла `+`); нижняя панель инструментов (Undo/Redo, поиск и замена, переход к строке `:N`, перенос строк, размер шрифта `A−`/`A+`, статус-бар `Стр, Кол` и язык);
  - клик по `file.ext:line[:col]` или Python traceback в чате и логе `.agy-t-log` разрешает путь (включая короткие имена вроде `MainActivity.kt:42`), показывает контекст вокруг строки и открывает файл в редакторе прямо на нужной строке и колонке с подсветкой синтаксиса (JS/TS, Java/Kotlin/Gradle, Python, JSON, XML/HTML, CSS, C/C++, Markdown, Rust), нумерацией строк, подсветкой строки ошибки, `Ctrl+S` и атомарным сохранением.
- **Раздельные гифки и звуки «✅ При успехе» и «❌ При ошибке» в «Настройки → Оформление»** (`agy_fun_notify.js`):
  - все 9 встроенных гифок (5 успеха + 4 ошибки: `Facepalm`, `Gosling`, `Миша`, `Dunk`) приведены к единому прямоугольному формату **240×150** без текста и водяных знаков;
  - добавлен звук успеха **`🏆 Excellent`** и 4 звука ошибки (**`🤖 Terminated`**, **`🪟 WinXP`**, **`❗ MGS`**, **`🎺 SpongeBob`**);
  - для обоих режимов добавлены кнопки выбора собственной гифки и звука с устройства (хранение в IndexedDB `agyFunMedia`, бейдж имени файла, сброс и отдельные кнопки превью);
  - при сетевом сбое, ошибке RPC/HTTP, лимите или появлении баннера ошибки в чате автоматически воспроизводятся гифка и звук ошибки.
- **Компактная диагностика и утилиты в меню `☰` («Настройки → Инструменты»)** — каждый пункт открывается в отдельном компактном окне:
  - **Здоровье окружения**: кнопка «Проверить всё» запускает `status`, затем `verify all`; показывает счётчики, ошибки первыми и копируемый отчёт без вывода команд;
  - **Профили проектов (`project`)**: определяет Android-, Node.js-, Python-, Flutter-, Rust-, Go- и CMake-проекты, ищет проекты в стандартных папках, показывает недостающие инструменты, читает пины Gradle/AGP из `.agy-toolchain` (с приоритетом над `gradle-wrapper.properties`) и предупреждает о `noexec` на общей памяти; переключение Gradle и доустановка выполняются только после подтверждения;
  - **Проверка бинарника (`bincheck`)**: выбор файла через системный проводник, чипы из «Загрузок» или путь вручную; читает только заголовки (ELF32/64, `PT_INTERP`, shebang, PE/ZIP/DEX) без запуска файла — показывает архитектуру, загрузчик (`bionic`/`glibc`/`static`), права `+x` и ограничение `noexec`;
  - **Очистка рабочей области (`cleanws`)**: подсчитывает и безопасно удаляет только кэш и временные файлы (`~/.npm`, `~/.cache/pip|jadx`, `tmp`/`cache`, старые журналы `agy-tools/job-*`, скачанные `.deb`-архивы) с подтверждением; установленные пакеты, SDK/NDK, кэш Gradle/AGP, проекты и настройки не затрагиваются.

### Изменено
- **Полноценное окно «Артефакты» вместо выдвижной шторки**:
  - выдвижная шторка заменена отдельным полноэкранным окном с заголовком «Артефакты» и кнопкой возврата в чат (тем же значком, что открывает Артефакты);
  - высота заголовка выровнена по заголовку чата, чтобы интерфейс не смещался при переключении;
  - сохранены прозрачность, темы терминала и кнопка редактора кода `</>`.
- **Выпадающее меню кнопки `+` (Файлы / Проверка / Терминал)**:
  - у пунктов «Открыть файл» и «Новый терминал» убраны подписи сочетаний клавиш, список стал компактнее;
  - правая граница меню выровнена по правому краю значка `+` во всех трёх вкладках;
  - из строки терминала возле кнопки-гамбургера убран дублирующий `+` (создание нового терминала доступно через верхний `+` рядом с кнопкой редактора);
  - при активном терминале всплывающие меню (фон, рамка, текст и пункты) окрашиваются в цвета выбранной темы терминала.
- **Системная кнопка «Назад» и `Escape`**: сначала закрывают открытое меню `+`, затем окно «Артефакты», и только потом переходят к настройкам и чату.

### Исправлено
- **Отзывчивость панели артефактов и фон чата за «О приложении» (сборка 103, требуется проверка на устройстве)**: создание кнопки редактора больше не ждёт периодического опроса; сокращены периодические обходы текста вкладок и проверки терминала; при открытом разделе «О приложении» и истории изменений отключены лишние принудительные пересчёты фоновых блоков размышления. Изменения направлены на уменьшение задержки нажатий и мерцания чата; их результат пока не подтверждён тестом на Android.

- **Дёргание и подпрыгивание окна Артефактов при нажатии `+` и верхних кнопок**: изменено позиционирование выпадающего меню (немодальный фиксированный режим без захвата фокуса и фиксация высоты на время открытия), устраняющее скачки интерфейса.
- **Окно «Открыть файл» (`Поиск файлов...`)**: поднято поверх окна Артефактов (`z-index`), больше не открывается позади него в чате.
- **Боковая панель артефактов / файлов / проверки / терминалов**: задан плотный фон (~10% прозрачности в тёмной, светлой и OLED-темах) и `z-index` выше `sticky`-заголовков диффов; в терминале панель наследует цвета и акцент выбранной темы терминала.
- **Установка APK из карточки/артефакта**: реальный путь к APK разрешается на диске перед вызовом системного Android-инсталлятора (`AgyTools.installApk()`), при отсутствии файла выводится понятное сообщение.
- **Экран «Инструменты»**: отключена автоперепроверка кэшированных ошибок при открытии (блокировавшая установку); выровнены отступы шапки и стили кнопок в окнах диагностики.
- **Проверка `verify jvm`**: нативная копия `agy-tools.sh` находит `AgyTruststore.java` в `$HOME/web`, запускает каждую JDK с `LD_LIBRARY_PATH="$PREFIX/lib"` без `JAVA_TOOL_OPTIONS`/`JDK_JAVA_OPTIONS`/`_JAVA_OPTIONS` и выводит реальную причину сбоя вместо нулей `0 anchors`.
- **Копирование отчёта «Здоровье окружения»**: добавлено подтверждение копирования и резервное выделяемое поле при отказе буфера обмена WebView.
- **Упаковка и сборка APK**: финальная версия релиза берётся из `app/AndroidManifest.xml`; исправлено выравнивание несжатых `.so`-файлов (включая `assets`), проверены целостность ZIP и подписи v2/v3.
- **При ошибке агента играли гифка и звук успеха / ложные срабатывания ошибки** (`agy_fun_notify.js`): ошибка распознаётся независимо от того, успел ли агент «поработать» — баннер ищется в DOM на каждом тике, включая мгновенные `HTTP 400` и сбои, приходящие не через `fetch`; в шаблоны добавлены `Loop detected` / `request_loop_detected`; детектор смотрит **только последний ход** и игнорирует текст и код самого ответа агента (`[data-markdown-root]`, `.prose`, `pre`, `code`), чтобы упоминания кодов ошибок в обычном ответе не вызывали гифку ошибки; при вставке в чат под гифкой ошибки теперь выводится подпись «Ошибка выполнения ❌» вместо «Задача выполнена 🎉».
- **Оптимизация фоновой нагрузки WebView, старта, скролла, кэша и правил (`agy_loading.js`, `agy_lazy.js`, `agy_scale.js`, `web_optimizations.js`, `agy_ru.js`, `agy_media.js`, `agy_paths.js`, `agy_player.js`, `agy_shield.js`, `agy_fun_notify.js`, `agy_term_keys.js`, `agy_tools.sh`, `rebuild.py`)**:
  - из синхронного `<head>`-скрипта `agy_loading.js` вынесены 308 КБ SVG-контуров в отдельные файлы `brand/loading_<pack>.json` (размер скрипта снижен с 342 КБ до 42 КБ); активный пак кэшируется в `localStorage` (`agyBrandSvgCache`) для мгновенной отрисовки в первом кадре без мигания;
  - добавлен лёгкий ленивый загрузчик `agy_lazy.js` (~3 КБ): тяжёлые экраны настроек и экспорта (`agy_tools.js` 208 КБ, `agy_customizations.js` 92 КБ, `agy_mcp.js` 54 КБ, `agy_export_session.js` 45 КБ — суммарно ~400 КБ) больше не парсятся при старте и подгружаются только при первом открытии;
  - добавлен ползунок **«Масштаб интерфейса»** (`75%–130%` + пресеты) в «Настройки → Оформление» (`agy_scale.js`) и мобильные GPU/скролл-оптимизации в `web_optimizations.js` (`contain: layout style` на ходах, отключение `mask-image` на `autoscroll-viewport` и мобильного `backdrop-filter` на `.home-greeting-frosted`);
  - 12 отдельных `subtree`-наблюдателей `MutationObserver` в `agy_ru.js`, а также наблюдатели из `agy_media.js`, `agy_paths.js`, `agy_player.js`, `agy_shield.js` и `agy_fun_notify.js` объединены в единый rAF-диспетчер `window.__agyDomBus` с отсечением пересчётов на `characterData` при стриминге и паузой при `document.hidden`;
  - убраны дублирующие вечные `setInterval` (`400 мс` для кнопки субагентов, `800 мс` в `agy_media.js`, `1000 мс` в `agy_term_keys.js` — оставлены `MutationObserver` + `visibilitychange` и fallback только при ошибке наблюдателя);
  - `translateAnnouncements` в `agy_ru.js` переведён с синхронного `TreeWalker` на каждом `characterData` на батчинг через `requestAnimationFrame`;
  - добавлен YAML frontmatter `trigger: always_on` в генерацию `~/.gemini/config/rules/custom_subagents.md` (устраняет ошибки `CORTEX_MEMORY_TRIGGER_UNSPECIFIED` в `core.log`);
  - в `cleanws` добавлена очистка `brain/tempmediaStorage`, а в `agy_tools.sh` — автоподчистка старых журналов `agy-tools/job-*` старше 1 часа при накоплении более 40 каталогов (сохраняются 20 последних);
  - `rebuild.py` автоматически обновляет `?v=<sha8>` в `agy_lazy.js` и `index.html` для всех локальных JS/CSS, чтобы WebView не отдавал устаревшие скрипты из кэша после обновления APK.

### Контрольные суммы сборки (SHA-256)
- `Leostryx-3.2.3-standard.apk`: `8d8bc7f6140d8ae9ba2a8dd93801d9c0b96fedc4b30c4cf57da2ed1a70ea93c6`
- `Leostryx-3.2.3-bypass.apk`: `600508105cd2fbca48b3173c130b5307571adb29d47fde118af6dbb94922a9dd`
- `Leostryx-repo.zip`: `a2a0cb91c87135080d5be8a24709c106c27fd224e08a450e319399ef6da9e7f7`
<!-- /RU -->

<!-- EN -->
### Added
- **Full-screen built-in CodeMirror 6 IDE editor** (`agy_code_editor.js`, `agy_codemirror.js`, `agy_paths.js`, `agy_tools.sh`):
  - added a **`</>`** button in the Artifacts top toolbar opening a full-screen editor with a top header (Exit `←`, Explorer toggle, file path, unsaved dot `●`, Save), open file tabs, slide-out file explorer (folders, filter, recent files, `+` new file), and bottom toolbar (Undo/Redo, Find & Replace, Go to line `:N`, Word wrap, `A−`/`A+` font size, live `Ln, Col` + language status bar);
  - clicking `file.ext:line[:col]` or a Python traceback in chat or `.agy-t-log` resolves the path (including short names like `MainActivity.kt:42`), previews surrounding lines, and opens the file at that line and column with syntax highlighting (JS/TS, Java/Kotlin/Gradle, Python, JSON, XML/HTML, CSS, C/C++, Markdown, Rust), line numbers, error-line highlighting, `Ctrl+S`, and atomic save.
- **Separate "On success" and "On error" GIFs & sounds in Settings → Appearance** (`agy_fun_notify.js`):
  - all 9 bundled GIFs (5 success + 4 error: `Facepalm`, `Gosling`, `Misha`, `Dunk`) normalized to a clean rectangular **240×150** format with all text and watermarks removed;
  - added **`🏆 Excellent`** success sound and 4 error sounds (**`🤖 Terminated`**, **`🪟 WinXP`**, **`❗ MGS`**, **`🎺 SpongeBob`**);
  - both modes support picking custom GIF and audio files from the device (stored in IndexedDB `agyFunMedia`, filename badge, reset, separate preview buttons);
  - automatically plays the error GIF and sound on network failures, RPC/HTTP errors, rate limits, or error banners in chat.
- **Compact diagnostics and utilities in the `☰` menu (Settings → Tools)** — each tool opens in its own compact modal window:
  - **Environment health**: Check all runs `status` followed by `verify all`; shows pass/fail counts, failures first, and a copyable report without command output;
  - **Project profiles (`project`)**: detects Android, Node.js, Python, Flutter, Rust, Go, and CMake projects, discovers projects in default folders, lists missing tools, reads Gradle/AGP pins from `.agy-toolchain` (taking priority over `gradle-wrapper.properties`), and warns about `noexec` on shared storage; Gradle switches and installs require confirmation;
  - **Binary compatibility check (`bincheck`)**: pick via system file picker, Download chips, or manual path; inspects headers only (ELF32/64, `PT_INTERP`, shebang, PE/ZIP/DEX) without executing the file — reports architecture, loader (`bionic`/`glibc`/`static`), `+x`, and `noexec`;
  - **Clean workspace cache (`cleanws`)**: scans and safely removes only caches and temporary files (`~/.npm`, `~/.cache/pip|jadx`, `tmp`/`cache`, old `agy-tools/job-*` logs, downloaded `.deb` archives) after confirmation; installed packages, SDK/NDK, Gradle/AGP caches, projects, and settings are never touched.

### Changed
- **Full-screen "Artifacts" window instead of a bottom sheet**:
  - replaced the slide-up drawer with a dedicated full-screen window featuring an "Artifacts" header and a return-to-chat button using the same icon;
  - matched header height to the chat header so the layout stays aligned when switching;
  - preserved translucency, terminal themes, and the `</>` code editor button.
- **`+` dropdown menu (Files / Review / Terminal)**:
  - removed keyboard shortcut labels from "Open File" and "New Terminal" and narrowed the menu;
  - aligned the menu's right edge with the `+` icon across all three tabs;
  - removed the duplicate `+` next to the hamburger icon in the terminal row (new terminals remain available via the top `+` menu);
  - applied the active terminal theme's colors (background, border, text, items) to popup menus while the terminal is active.
- **System Back button and `Escape`**: closes an open `+` menu first, then the Artifacts window, before settings or chat history.

### Fixed
- **Artifacts responsiveness and the chat behind About (build 103; device testing pending)**: mount the editor button without waiting for polling, reduce periodic tab-text and terminal scans, and avoid unnecessary forced layout of background thinking blocks while About or changelog is open. These changes target tap latency and chat flickering; their effect has not yet been verified on Android.

- **Artifacts window jiggle when tapping `+` and top buttons**: switched the dropdown to non-modal fixed positioning without stealing focus and pinned layout height while opening, eliminating UI jumps.
- **"Open File" picker (`Search files...`)**: raised `z-index` above the Artifacts window so it no longer opens behind it in chat.
- **Artifacts / files / review / terminal sidebar**: uses a ~90–92% opaque background (~8–10% transparency in dark, light, and OLED themes) above sticky diff/file headers; inside the terminal tab, inherits the active terminal theme's background, border, text, and accent colors.
- **APK installation from popup/artifact**: resolves the real APK path on disk before calling the native `AgyTools.installApk()` bridge, with a clear message if missing.
- **Tools screen**: disabled automatic re-verification of cached failures on mount (which blocked installs); refined header spacing and modal button styling.
- **`verify jvm`**: native `agy-tools.sh` locates `AgyTruststore.java` in `$HOME/web`, runs each JDK with `LD_LIBRARY_PATH="$PREFIX/lib"` without `JAVA_TOOL_OPTIONS`/`JDK_JAVA_OPTIONS`/`_JAVA_OPTIONS`, and reports the real failure reason instead of `0 anchors`.
- **Environment health report copy**: confirms successful copies and reveals a selectable field when Android WebView rejects clipboard writes.
- **APK packaging & build**: derives the release version from `app/AndroidManifest.xml`; fixed alignment of uncompressed `.so` files (including `assets`) and verified ZIP integrity and v2/v3 signatures.
- **Agent errors played the success GIF and sound / false-positive error detection** (`agy_fun_notify.js`): errors are detected regardless of whether the agent ever showed as busy — the banner is polled in the DOM on every tick, covering instant `HTTP 400` responses and failures delivered outside `fetch`; `Loop detected` / `request_loop_detected` were added to the patterns; the detector now inspects **only the latest turn** and ignores agent markdown prose and code blocks (`[data-markdown-root]`, `.prose`, `pre`, `code`) so mentioning error codes in normal replies never triggers the error GIF; inline error cards in chat now display `Task failed ❌` instead of `Task done 🎉`.
- **WebView startup, scroll, background load, cache, and rule optimizations (`agy_loading.js`, `agy_lazy.js`, `agy_scale.js`, `web_optimizations.js`, `agy_ru.js`, `agy_media.js`, `agy_paths.js`, `agy_player.js`, `agy_shield.js`, `agy_fun_notify.js`, `agy_term_keys.js`, `agy_tools.sh`, `rebuild.py`)**:
  - extracted 308 KB of inline SVG paths from the synchronous `<head>` script `agy_loading.js` into per-pack `brand/loading_<pack>.json` files (shrinking `agy_loading.js` from 342 KB to 42 KB); the active pack is cached in `localStorage` (`agyBrandSvgCache`) for instant first-frame rendering without flicker;
  - added a lightweight lazy loader `agy_lazy.js` (~3 KB): heavy settings and export modules (`agy_tools.js` 208 KB, `agy_customizations.js` 92 KB, `agy_mcp.js` 54 KB, `agy_export_session.js` 45 KB — ~400 KB total) are no longer parsed at startup and load on first access;
  - added an **Interface scale** slider (`75%–130%` + presets) in Settings → Appearance (`agy_scale.js`) and mobile GPU/scroll optimizations in `web_optimizations.js` (`contain: layout style` on turns, disabling `mask-image` on `autoscroll-viewport` and mobile `backdrop-filter` on `.home-greeting-frosted`);
  - consolidated 12 separate subtree `MutationObserver` instances in `agy_ru.js` plus observers from `agy_media.js`, `agy_paths.js`, `agy_player.js`, `agy_shield.js`, and `agy_fun_notify.js` into a single rAF-batched `window.__agyDomBus` dispatcher that skips layout callbacks on `characterData` text streaming and pauses while `document.hidden`;
  - removed redundant permanent `setInterval` pollers (`400 ms` for the subagents button, `800 ms` in `agy_media.js`, `1000 ms` in `agy_term_keys.js` — relying on `MutationObserver` + `visibilitychange` with a timer fallback only if observer creation fails);
  - switched `translateAnnouncements` in `agy_ru.js` from synchronous `TreeWalker` scans on every `characterData` mutation to `requestAnimationFrame` batching;
  - added `trigger: always_on` YAML frontmatter when generating `~/.gemini/config/rules/custom_subagents.md` (eliminates `CORTEX_MEMORY_TRIGGER_UNSPECIFIED` errors in `core.log`);
  - added `brain/tempmediaStorage` to `cleanws` and automatic pruning in `agy_tools.sh` for finished `agy-tools/job-*` directories older than 1 hour once more than 40 accumulate (keeping the 20 newest);
  - `rebuild.py` now automatically refreshes `?v=<sha8>` hashes in `agy_lazy.js` and `index.html` for all local JS/CSS assets so WebView never serves stale cached scripts after an APK update.

### Build checksums (SHA-256)
- `Leostryx-3.2.3-standard.apk`: `8d8bc7f6140d8ae9ba2a8dd93801d9c0b96fedc4b30c4cf57da2ed1a70ea93c6`
- `Leostryx-3.2.3-bypass.apk`: `600508105cd2fbca48b3173c130b5307571adb29d47fde118af6dbb94922a9dd`
- `Leostryx-repo.zip`: `a2a0cb91c87135080d5be8a24709c106c27fd224e08a450e319399ef6da9e7f7`
<!-- /EN -->

## v3.2.2 — 2026-12-05 (Stable Release, build 96: каталог «Инструменты», мобильная панель и темы терминала, пакеты pip и честный verify)

<!-- RU -->
### Добавлено
**Инструменты**
- **Пять новых групп в каталоге «Настройки → Инструменты»:** «Реверс-инжиниринг» (radare2, binwalk, capstone, dex2jar), «Терминал и редакторы» (tmux, neovim, micro, fzf, bat, eza), «Данные и форматы» (sqlite, litecli, yq, dasel, duckdb), «Сеть и удалённое управление» (mosh, autossh, rclone, cloudflared), «Качество кода и git» (shellcheck, shfmt, ruff, gitleaks, lazygit, git-delta).
- **Пресет «Реверс-инжиниринг»:** radare2, binwalk, capstone и dex2jar одной кнопкой.
- **Новый тип пакетов `pip`** — установка пакетов PyPI прямо из каталога (ropper, ropgadget, pwntools): операции `pip`/`pipremove` в бэкенде, статус `@@pip` определяется по `*.dist-info` без запуска интерпретатора, защитные проверки (нет `python3`, нет `pip`, пустой список пакетов) возвращают понятную ошибку вместо сбоя.
- **Реальные проверки `verify` для новых инструментов:** shellcheck/shfmt/ruff прогоняют настоящий код, sqlite3 выполняет запрос, capstone и rasm2 дизассемблируют инструкцию, binwalk сканирует файл, dex2jar запускается, pip-пакеты импортируются. `verify all` учитывает инструменты, чьи бинарники называются иначе (`r2`, `nvim`, `sqlite3`, `delta`, `ROPgadget`).

**Встроенный терминал**
- **Мобильная панель спецклавиш (`agy_term_keys.js`):** `⌨` (вызов/скрытие клавиатуры), `ESC`, `TAB`, липкие `CTRL`/`ALT`, стрелки `↑↓←→` с автоповтором, `^C`/`^D`/`^Z`, `- / ~ | :`, `HOME`/`END`/`PGUP`/`PGDN` — полноценная работа с `nvim`, `micro`, `tmux`, `lazygit`, `fzf` с телефона.
- **Подменю команд (`⌘`):** 6 категорий (терминал/редакторы, реверс-инжиниринг, данные, git/качество кода, сеть, система) с поиском, копированием и мгновенной вставкой (`↵`) в терминал.
- **Темы и кастомизация терминала (`🎨`):** Матрица, Янтарный CRT, Киберпанк, Dracula, Nord, Gruvbox, адаптивная Светлая (активна при светлой теме приложения), свои цвета фона/текста, размер шрифта, прозрачность фона (`50%–100%` в один стеклянный слой), свечение, CRT-линии и монохром (без ANSI-цветов).

### Исправлено
- **Установка и работа `pip`-инструментов (`pwntools`, `ropper`, `ropgadget`) на Android (Python 3.14):** `op_pip` заранее подтягивает нативные зависимости из `pkg` (`python-psutil`, `python-cryptography`, `python-bcrypt`, `python-pynacl`, `capstone`, `unicorn`, `zstd`, `clang`), собирает `capstone`/`unicorn` через `LIBCAPSTONE_PATH`/`LIBUNICORN_PATH` с симлинками `.so` в `site-packages`, линкует `zstandard` против системной `libzstd` (`--system-zstd`), патчит `ast.Str` → `ast.Constant` в `filebytes` (`ropper`) и отключает `multiprocessing` в `ropper/options.py` на Android (обход запрета SELinux на `/dev/shm` `SemLock`).
- **Запуск `tmux` в не-login оболочках:** после установки ставится лёгкая обёртка `tmux` → `tmux.bin`, задающая `TMUX_TMPDIR="$PREFIX/var/run"` — устранён сбой `no suitable socket path` во встроенном терминале.
- **Ускорение установки в каталоге «Инструменты»:** множественные `pkg`-пакеты ставятся одним пакетным вызовом вместо N отдельных процессов; `pkg_retry` больше не повторяет детерминированные ошибки сборки `pip` по 3 раза; `refresh_bridges` заменён на один вызов `find` вместо 1200+ вызовов `readlink`, а `agy-fix-paths` в `op_pip` проверяет только свежие скрипты.
- **Зависимости `litecli`:** после `pkg install litecli` автоматически доустанавливаются его pure-python зависимости (`cli-helpers`, `click`, `configobj`, `prompt-toolkit`, `pygments`, `sqlparse`).
- **Проверки `verify`:** починен запуск shell-функций (`aidl`, `jvm`, `agp`) без внешней утилиты `timeout`, вызов `pnpm` через бридж, быстрый `ffmpeg` (`-nostdin`), фильтрация `Picked up` у `dex2jar`, запрос `dasel` v3, код возврата 255 у `mosh --version`, а также проверка `pwntools` через `pwnlib.__version__` с `PWNLIB_NOTERM=1`.

### Контрольные суммы сборки (SHA-256)
- `Leostryx-3.2.2-standard.apk`: `ac5a613ed7a92f8993942f4a7e3241bc6d08e16531e53fdb48440f363dc3bf77`
- `Leostryx-3.2.2-bypass.apk`: `8aa67f65fa3a10450c52d29a8009f1dee5ffc62b1eb0310e93fa816efcb366be`
- `Leostryx-repo.zip`: `214373d4851d1a5923c35c8cbe25f6d6da141076a3068931d36a926fef13e011`
<!-- /RU -->

<!-- EN -->
### Added
**Tools**
- **Five new groups in the "Settings → Tools" catalogue:** "Reverse engineering" (radare2, binwalk, capstone, dex2jar), "Terminal and editors" (tmux, neovim, micro, fzf, bat, eza), "Data and formats" (sqlite, litecli, yq, dasel, duckdb), "Network and remote access" (mosh, autossh, rclone, cloudflared), "Code quality and git" (shellcheck, shfmt, ruff, gitleaks, lazygit, git-delta).
- **The "Reverse engineering" preset:** radare2, binwalk, capstone and dex2jar in one tap.
- **A new `pip` package type** — PyPI packages installed straight from the catalogue (ropper, ropgadget, pwntools): `pip`/`pipremove` operations in the backend, the `@@pip` status is detected from `*.dist-info` without starting an interpreter, and guard checks (missing `python3`, missing `pip`, empty package list) return a clear error instead of failing.
- **Real `verify` checks for the new tools:** shellcheck/shfmt/ruff run actual code, sqlite3 executes a query, capstone and rasm2 disassemble an instruction, binwalk scans a file, dex2jar runs, pip packages are imported. `verify all` accounts for tools whose binaries are named differently (`r2`, `nvim`, `sqlite3`, `delta`, `ROPgadget`).

**Built-in terminal**
- **Mobile extra-keys bar (`agy_term_keys.js`):** `⌨` (soft keyboard toggle), `ESC`, `TAB`, sticky `CTRL`/`ALT`, arrows `↑↓←→` with auto-repeat, `^C`/`^D`/`^Z`, `- / ~ | :`, `HOME`/`END`/`PGUP`/`PGDN` — full touch control for `nvim`, `micro`, `tmux`, `lazygit`, `fzf`.
- **Commands submenu (`⌘`):** 6 categories (terminal/editors, reverse engineering, data, git/code quality, network, system) with search, copy, and direct insert (`↵`) into the terminal.
- **Terminal themes & customization (`🎨`):** Matrix, Amber CRT, Cyberpunk, Dracula, Nord, Gruvbox, adaptive Light (active when the app uses a light theme), custom bg/fg colors, font size, single-layer glass opacity (`50%–100%`), glow, CRT scanlines, and monochrome (strip ANSI colors).

### Fixed
- **Installing and running `pip` tools (`pwntools`, `ropper`, `ropgadget`) on Android (Python 3.14):** `op_pip` pre-installs native dependencies via `pkg` (`python-psutil`, `python-cryptography`, `python-bcrypt`, `python-pynacl`, `capstone`, `unicorn`, `zstd`, `clang`), builds `capstone`/`unicorn` with `LIBCAPSTONE_PATH`/`LIBUNICORN_PATH` and links the `.so` libraries into `site-packages`, links `zstandard` against system `libzstd` (`--system-zstd`), patches `ast.Str` → `ast.Constant` in `filebytes` (`ropper`), and disables `multiprocessing` in `ropper/options.py` on Android (avoiding SELinux `/dev/shm` `SemLock` `PermissionError`).
- **`tmux` in non-login shells:** wraps `tmux` → `tmux.bin` on install to default `TMUX_TMPDIR="$PREFIX/var/run"`, fixing `no suitable socket path` in the built-in terminal.
- **Faster installations in the Tools catalogue:** multiple `pkg` packages are installed in a single batch call instead of N separate processes; `pkg_retry` no longer retries deterministic `pip` build errors 3 times; `refresh_bridges` uses a single `find` call instead of 1200+ `readlink` forks, and `agy-fix-paths` in `op_pip` scans only fresh scripts.
- **`litecli` dependencies:** after `pkg install litecli`, its pure-python dependencies (`cli-helpers`, `click`, `configobj`, `prompt-toolkit`, `pygments`, `sqlparse`) are installed automatically.
- **`verify` checks:** fixed running shell functions (`aidl`, `jvm`, `agp`) without external `timeout`, calling `pnpm` via its bridge, fast `ffmpeg` (`-nostdin`), filtering `Picked up` lines in `dex2jar`, `dasel` v3 query check, exit code 255 in `mosh --version`, and `pwntools` verification using `pwnlib.__version__` with `PWNLIB_NOTERM=1`.

### Build checksums (SHA-256)
- `Leostryx-3.2.2-standard.apk`: `ac5a613ed7a92f8993942f4a7e3241bc6d08e16531e53fdb48440f363dc3bf77`
- `Leostryx-3.2.2-bypass.apk`: `8aa67f65fa3a10450c52d29a8009f1dee5ffc62b1eb0310e93fa816efcb366be`
- `Leostryx-repo.zip`: `214373d4851d1a5923c35c8cbe25f6d6da141076a3068931d36a926fef13e011`
<!-- /EN -->

## v3.2.1 — 2026-12-02 (Stable Release, build 95: вход в ChatGPT через браузер, Responses API, голосовой ввод Sherpa-ONNX, инструменты и стабильность)

<!-- RU -->
### Добавлено
**Аккаунты и провайдеры**
- **Вход в ChatGPT через браузер с локальным OAuth-сервером:** стабильная работа сервера, запуск браузера из контекста приложения с fallback на chooser, автовосстановление ключа AndroidKeyStore, ответ после реального обмена токена, точные коды ошибок (`LOCAL_HTTP_*`, `LOCAL_PLAN_SCOPE_REQUIRED`, `LOCAL_NETWORK_ERROR`, `LOCAL_BROWSER_UNAVAILABLE`).
- **Кнопка «Обновить модели»** в заголовке «Добавленных моделей».
- **Полная поддержка OpenAI Responses API** со сквозным стримингом reasoning-сводок.

**Голосовой ввод**
- **Распознавание речи на Sherpa-ONNX** (модели GigaAM/Parakeet) вместо Vosk: голосовые команды пунктуации и регистра, автоматическая капитализация.

**Стабильность и сеть**
- **Плашка «Нет интернета»** на нативном канале `net.status` — пропадает сразу после восстановления сети.

**Инструменты**
- **Каталог «Настройки → Инструменты»:** новые пакеты `smali` (вместе с `baksmali`) и `potrace` — установка из приложения через `pkg install`, работает офлайн (`.deb` и индекс пакета входят в состав APK).

### Исправлено
- **Инструменты:** `verify` показывает реальные версии `smali`, `baksmali` и `potrace` вместо пути к файлу и проверяет их в `verify all`; служебные строки JVM (`Picked up JAVA_TOOL_OPTIONS`) больше не заслоняют вывод; `pkg remove` теперь действительно удаляет файлы пакета; локальный пакет подключён отдельным слотом индекса `repo.90` — `pkg update` больше не затирает индекс Termux.
- **Инструменты чата:** команды «Действия» и «Браузер» в меню «+ → Добавить контекст» сохраняются при переключении на пользовательского провайдера.
- **Гифка и звук по окончании задачи** с переключателем в настройках — функция существовала, но была сломана (в тестах); починена.
- **Старый флаг звука задачи** мигрируется автоматически: звук по завершении больше не «залипает».
- **Шлюз локального API:** ошибки `400 agy-gateway: bad request json` на `/chat/completions` из-за конфликта `reasoning_effort`/`reasoning.effort` (модели `gpt-6.1-terra` и др.); честные `413` при превышении лимита размера и `411` на chunked-запросах с указанием реальной причины ошибки.
- **Стриминг Responses API:** устранён `NoClassDefFoundError`, корректный стартовый `role: "assistant"` в SSE, поддержка `reasoning_summary_text.delta`.
- **Сборка патченных классов в dex:** правки `LocalAccount.java` и `AgyResponses.java` теперь реально попадают в APK — конвейер `javac` + `d8` → `baksmali`/`smali` переносит патченные классы в dex и проверяет, что изменились только они.
- **Круг контекста** больше не «прыгает» между расчётом по сообщениям и ответом API.
- **Поле ввода** больше не выдавливается за экран фоновыми задачами.
- **Интерактивное удаление чипов «/».**
- **Экран MCP и палитра цветов:** убрано размытие экрана MCP и промежуточная «узкая полоска» палитры; заливка и ширина выпадающих списков соответствуют активной теме.
- **Пункт «Xiaomi MiMo»** убран из списка «Типа API» — существующие настройки продолжают работать.

### Удалённое управление
Модуль подключения по SSH для работы с VPS: профили серверов удалённого управления, сессии агентов (Claude Code / Codex / OpenCode), SSH-мост.

⚠️ Функционал ещё сырой — находится в разработке, возможны сбои и изменения.

### Контрольные суммы сборки (SHA-256)
- `Leostryx-3.2.1-standard.apk`: `76cdcf57eae50af9ca53c13eeaaf1810321fa621703f93f30da5acac74daca9f`
- `Leostryx-3.2.1-bypass.apk`: `cd7f18c34b7d2d4f223d55b32513a1b4cce29b846c87d5bd8732c7771d2671f8`
- `Leostryx-repo-part1.zip`: `d23166a1475e8f1a3ea345652adf4999c7a65e98b0c7dfc7869a12e7fd393b97`
- `Leostryx-repo-part2.zip`: `de6b34eb24debd30e750c5b25a3fbd6f127aef61b981ad03b49e3cb74744cec0`
- `Leostryx-repo-part3.zip`: `585ef706e1eebfcec99e26b8c33e51e660e4a473daa297ef9a9f16afef9b5dac`
<!-- /RU -->

<!-- EN -->
### Added
**Accounts and providers**
- **ChatGPT sign-in through the browser with a local OAuth server:** stable server operation, the browser launches from the app context with a chooser fallback, automatic recovery of the AndroidKeyStore key, the response is delivered after the token exchange actually completes, precise error codes (`LOCAL_HTTP_*`, `LOCAL_PLAN_SCOPE_REQUIRED`, `LOCAL_NETWORK_ERROR`, `LOCAL_BROWSER_UNAVAILABLE`).
- **A "Refresh models" button** in the header of the "Added models" row.
- **Full OpenAI Responses API support** with end-to-end streaming of reasoning summaries.

**Voice input**
- **Speech recognition on Sherpa-ONNX** (GigaAM/Parakeet models) instead of Vosk: voice commands for punctuation and capitalisation, automatic capitalisation.

**Stability and networking**
- **The "No internet" banner** on the native `net.status` channel — disappears as soon as the network is back.

**Tools**
- **The "Settings → Tools" catalogue:** new packages `smali` (together with `baksmali`) and `potrace` — installed from the app via `pkg install`, works offline (`.deb` files and the package index ship inside the APK).

### Fixed
- **Tools:** `verify` shows the real versions of `smali`, `baksmali` and `potrace` instead of a file path and checks them in `verify all`; JVM service lines (`Picked up JAVA_TOOL_OPTIONS`) no longer obscure the output; `pkg remove` now actually deletes the package files; the local package is wired through a separate index slot `repo.90` — `pkg update` no longer wipes the Termux index.
- **Chat tools:** the "Actions" and "Browser" commands in the "+ → Add context" menu are preserved when switching to a custom provider.
- **The GIF and sound on task completion** with a settings toggle — the feature existed but was broken (in tests); it has been fixed.
- **The old task sound flag** migrates automatically: the completion sound no longer gets stuck.
- **Local API gateway:** `400 agy-gateway: bad request json` errors on `/chat/completions` caused by the `reasoning_effort`/`reasoning.effort` conflict (`gpt-6.1-terra` and others); honest `413` when the size limit is exceeded and `411` on chunked requests, with the real cause stated.
- **Responses API streaming:** `NoClassDefFoundError` eliminated, correct initial `role: "assistant"` in SSE, support for `reasoning_summary_text.delta`.
- **Building patched classes into dex:** edits to `LocalAccount.java` and `AgyResponses.java` now actually make it into the APK — the `javac` + `d8` → `baksmali`/`smali` pipeline moves the patched classes into the dex and verifies that only they changed.
- **The context round** no longer "jumps" between the message-based estimate and the API response.
- **The input field** is no longer pushed off the screen by background tasks.
- **Interactive removal of "/" chips.**
- **The MCP screen and the colour palette:** the MCP screen blur and the intermediate "thin strip" of the palette are gone; dropdown fill and width match the active theme.
- **The "Xiaomi MiMo" item** removed from the "API type" list — existing settings keep working.

### Remote control
An SSH connection module for working with a VPS: remote management server profiles, agent sessions (Claude Code / Codex / OpenCode), an SSH bridge.

⚠️ The feature is still rough — it is under development; breakage and changes are possible.

### Build checksums (SHA-256)
- `Leostryx-3.2.1-standard.apk`: `76cdcf57eae50af9ca53c13eeaaf1810321fa621703f93f30da5acac74daca9f`
- `Leostryx-3.2.1-bypass.apk`: `cd7f18c34b7d2d4f223d55b32513a1b4cce29b846c87d5bd8732c7771d2671f8`
- `Leostryx-repo-part1.zip`: `d23166a1475e8f1a3ea345652adf4999c7a65e98b0c7dfc7869a12e7fd393b97`
- `Leostryx-repo-part2.zip`: `de6b34eb24debd30e750c5b25a3fbd6f127aef61b981ad03b49e3cb74744cec0`
- `Leostryx-repo-part3.zip`: `585ef706e1eebfcec99e26b8c33e51e660e4a473daa297ef9a9f16afef9b5dac`
<!-- /EN -->

## v3.2 — 2026-11-22 (Stable Release, build 47: интерактивный HTML, ветвление и проекты, MCP Everything RU, типографика, плотные меню и стабильность)

<!-- RU -->
### Добавлено
- **Блок поддержки проекта в «О приложении» (`assets/about_template.html`):** кнопка «Поддержать проект на GitHub» (Sponsors), реквизиты карты Сбера/Озона и получателя; блок хостинга убран, так как хостинга нет.
- **Интерактивный HTML-предпросмотр для пользовательских провайдеров (`main.js`, `index.html`):**
  - Встроенный предпросмотр HTML-сцен в сообщениях чата и открытие HTML-карточек файлов теперь работают для всех пользовательских провайдеров (OpenAI, Claude, DeepSeek, MiMo и др.) без блокировки флагом Gemini `jetski-generative-ui`.
- **Обновление ответов и ветвление диалогов в проекты (`main.js`, `agy_ru.js`):**
  - На завершённых ответах на месте оценок добавлены действия **«Обновить»** и меню **«Новая ветка»** (при сохранении кнопки копирования).
  - **Обновление ответа** находит исходный вопрос, сохраняет копию прежнего ответа и повторно отправляет текст и вложения (для последнего ответа — в текущем чате, для более раннего — в отдельной копии, сохраняя последующие сообщения).
  - **Новая ветка** переносит контекст до выбранного ответа (начало, промежуточные обмены, последние шесть и метаданные вложений) и формирует структурированную сводку цели, решений, выполненной работы и открытых вопросов без вызова инструментов.
  - **Проекты и ветки:** при ветвлении самостоятельного чата автоматически создаётся проект с названием исходного диалога; существующий именованный проект переиспользуется, пользовательские переименования сохраняются.
- **Локализация команд MCP Everything в окне `/`:**
  - Добавлен русский перевод описаний команд сервера Everything (`mcp:everything:simple-prompt`, `args-prompt`, `completable-prompt`, `resource-prompt`) для русской и системной локализации (в английском интерфейсе сохраняются оригинальные описания сервера).
- **Расширенные настройки типографики и шрифтов (`agy_brand.js`, `agy_ru.css`):**
  - В `Настройки → Оформление → Шрифты` добавлены регулировки яркости текста (70% / 85% / 100% / 115%), размера (85% / 100% / 115% / 130%), начертания (400 / 500 / 600), межстрочного интервала (1.3 / 1.5 / 1.7), лигатур в коде и сглаживания.
- **Автоматическое восстановление при обрыве связи (`agy_resilient.js`):**
  - Отказоустойчивый мост переподключения с экспоненциальным backoff (до 12 попыток), статусным баннером в интерфейсе и контрольными точками инструментов (`tool checkpointing`).
- **Умная диктовка голосом (`agy_dictation.js`, `agy_ru.js`, `main.js`):**
  - Прямая вставка распознанного текста в AST редактора Lexical (`__agyInsertIntoLexical`), распознавание устных команд пунктуации и регистра, автоматическая капитализация.
- **Детальный круг контекста и локализация субагентов (`agy_shield.js`, `agy_i18n.js`, `agy_customizations.js`):**
  - Монотонный расчёт токенов активного диалога без скачков назад, разделение Prompt / Output, кнопка «⚡ Сжать контекст сейчас», чипы возможностей модели и полный перевод субагентов и плагинов.

### Исправлено и улучшено
- **«Добавить контекст» при смене провайдера:** при переключении со стандартного Gemini на пользовательского провайдера в меню «+ → Добавить контекст» сохраняются все команды, включая «Действия» и «Браузер».
- **Яркость текста и палитра цветов оформления:** исправлена работа регулировки яркости текста выбранной темы; палитра цветов для кнопок `Фон`, `Основной цвет` и `Акцентный цвет` открывается слева с зазором и центрируется по группе без промежуточной «узкой полоски».
- **Плотность и ширина выпадающих списков:**
  - Заливка выпадающих списков смешивает 96% фона активной темы (светлая, тёмная и пользовательская палитры) для языка, профиля безопасности, проверки плана, вложенных разрешений (чтение/запись файлов, MCP, сеть, терминал), уровня мышления модели и предустановок темы.
  - Ширина списков `Мышление` (в настройках модели провайдера) и `Предустановка` (в оформлении) точно совпадает с шириной кнопки-триггера, добавлены внутренние отступы и перенос длинных подписей.
- **Экран MCP-серверов и диалоги:** убрано размытие экрана MCP-серверов; терминал установки перенесён наверх под кнопку добавления; системные `alert()`/`confirm()` заменены на стилизованные окна под тему приложения.
- **Запуск приложения и смена ядра:** версия на экране загрузки читается из установленного Android-приложения через `installedVersionName()`, улучшено согласование системных панелей со светлой темой.
- **Удаление чипов «/» и компоновка поля ввода:** интерактивное удаление чипов и защита от выдавливания поля ввода при появлении фоновых задач.
- **Упаковка и сборка (build 47):** 16 КБ выравнивание нативных библиотек `.so` (`apk-layout.json`, `rebuild.py`), полный состав исходников (`app/`, `variants/bypass/`, `android/`, `java-view/`), проверка подписей v2/v3 и целостности runtime для Standard и Bypass.
- **Версия 3.2** (`versionCode` 47) — единая стабильная основа для последующих релизов.
- **Контрольные суммы сборки (SHA-256):**
  - `Leostryx-3.2-standard.apk`: `2e3617042cd33c0b574d68021c3ad517f1f6abee56c71041c9628fa39c9c647a`
  - `Leostryx-3.2-bypass.apk`: `3681bb74c8fe7e980b07f74e144bc2826e9025f719deb6c277852a9d6967dec3`
  - `Leostryx-repo.zip`: `8cf6d762f0c8dbd92405fbdad7109fd74d356d35428e769ecfdb809538d46e3f`
<!-- /RU -->

<!-- EN -->
### Added
- **Support block in “About” (`assets/about_template.html`):** “Support the project on GitHub” (Sponsors) button, Sber/Ozon card and recipient details; the hosting section was removed (there is no hosting).
- **Interactive HTML preview for custom providers (`main.js`, `index.html`):**
  - Both in-chat interactive HTML previews and file card HTML viewers now work seamlessly in Custom Providers mode (OpenAI, Claude, DeepSeek, MiMo, etc.), removing the Gemini-only `jetski-generative-ui` flag dependency.
- **Response regeneration & conversation branching into projects (`main.js`, `agy_ru.js`):**
  - Replaced response rating controls with **Regenerate** and **New Branch** actions (while keeping Copy).
  - **Regenerate** replays the source prompt and attachments in-place for the latest response, or in a cloned conversation for earlier responses to preserve subsequent turns.
  - **New Branch** summarizes the conversation up to the selected response (opening, middle exchanges, last 6 turns, and attachment metadata) with tool calls disabled, launching a fresh chat with clean context.
  - **Projects & branches:** branching a standalone chat automatically creates a project named after the conversation, reuses existing named projects, and preserves user renames.
- **Russian localization for MCP Everything `/` commands:**
  - Added localized Russian descriptions for `mcp:everything:simple-prompt`, `args-prompt`, `completable-prompt`, and `resource-prompt` under Russian and System (RU) UI languages, while preserving original server descriptions in English UI.
- **Advanced typography & font customization (`agy_brand.js`, `agy_ru.css`):**
  - Added controls for text brightness (70% / 85% / 100% / 115%), size (85% / 100% / 115% / 130%), weight (400 / 500 / 600), line-height (1.3 / 1.5 / 1.7), code ligatures, and font smoothing.
- **Resilient auto-reconnect (`agy_resilient.js`), direct voice dictation (`agy_dictation.js`), monotonic context token tracker (`agy_shield.js`), and full subagent/plugin localization (`agy_i18n.js`, `agy_customizations.js`).**

### Fixed & Improved
- **Unified "+ → Add Context" menu across providers:** Switching from standard Gemini to a custom provider keeps all actions (including Actions and Browser) available and runnable in both modes.
- **Theme text brightness & color pickers:** Fixed text brightness scaling for the active theme; aligned color pickers (`Background`, `Primary`, `Accent`) to open cleanly to the left centered on the button group.
- **Dense themed dropdowns & accurate widths:**
  - Applied dense 96% active-theme fill across language, security profile, plan review, nested permissions (file read/write, MCP tools, network, terminal commands), model thinking effort, and theme preset dropdowns.
  - Matched trigger button widths for Thinking effort and Theme presets with proper padding and wrapping.
- **MCP servers screen & dialogs:** Removed disruptive blur on the MCP servers screen; moved installation terminal to the top; replaced native `alert()`/`confirm()` with themed in-app dialogs.
- **Startup & core switch polish:** Loading screen reads the installed APK version via `installedVersionName()`, with improved light-theme system bar synchronization.
- **Packaging & source base (build 47):** 16KB alignment for native `.so` libraries (`apk-layout.json`, `rebuild.py`), complete recoverable source tree (`app/`, `variants/bypass/`, `android/`, `java-view/`), verified v2/v3 APK signatures and runtime manifests for Standard and Bypass.
- **Version 3.2** (`versionCode` 47) — Stable Release baseline for subsequent releases.
- **Build checksums (SHA-256):**
  - `Leostryx-3.2-standard.apk`: `2e3617042cd33c0b574d68021c3ad517f1f6abee56c71041c9628fa39c9c647a`
  - `Leostryx-3.2-bypass.apk`: `3681bb74c8fe7e980b07f74e144bc2826e9025f719deb6c277852a9d6967dec3`
  - `Leostryx-repo.zip`: `8cf6d762f0c8dbd92405fbdad7109fd74d356d35428e769ecfdb809538d46e3f`
<!-- /EN -->

### Ранние изменения ветки 3.2 · 20 ноября


<!-- RU -->
- **Расширенные настройки типографики и шрифтов (`agy_brand.js`, `agy_ru.css`):**
  - В Настройки › Оформление › Шрифты добавлен расширенный блок тонкой настройки текста:
    - **Яркость текста**: 70% / 85% / 100% / 115% — регулировка контраста и яркости шрифта для снижения нагрузки на глаза.
    - **Размер шрифта**: 85% / 100% / 115% / 130% — масштабирование интерфейса и сообщений.
    - **Начертание (толщина)**: Regular 400 / Medium 500 / Bold 600.
    - **Межстрочный интервал (line-height)**: 1.3 / 1.5 / 1.7 для удобного чтения длинного кода и текста.
    - **Лигатуры в блоках кода**: включение/отключение лигатур шрифтов (`Fira Code`, `JetBrains Mono`).
    - **Сглаживание шрифтов**: аппаратное субпиксельное сглаживание Antialiasing.
  - Настройки мгновенно применяются к интерфейсу и сохраняются в `localStorage`.
- **Исправление прозрачности выпадающих списков и меню (`agy_ru.css`):**
  - Устранена проблема прозрачности выпадающих списков (шрифтов, моделей, контекстных меню), из-за которой фоновый текст страницы просвечивал и сливался со списком.
  - Меню получили 100% непрозрачный фон `var(--card, #1c1c1e)` в тёмной теме и чистый `#ffffff` в светлой теме с чёткой границей и мягкой тенью.
- **Стабилизация расчёта токенов и детальная карточка контекста (`agy_shield.js`, `agy_ru.css`):**
  - Устранены скачки счётчика токенов (74 → 140 → 100 → 81): внедрён монотонный кеш токенов с привязкой к активному чату (`tokenCacheByChat` по `cascadeId`), исключающий скачки назад при получении промежуточных асинхронных чанков.
  - Раздельный учёт токенов ввода и вывода (Prompt / Output) с отображением точных значений и запаса контекста.
  - Интеграция с компактором: кнопка «⚡ Сжать контекст сейчас» прямо в попапе круга контекста с отображением сэкономленных токенов и статуса сжатия.
  - Чипы возможностей активной модели в попапе: поддержка изображений, аудио, видео, reasoning, вызова инструментов и уровня усилий рассуждений.
- **Автоматическое восстановление агента при обрыве связи (`agy_resilient.js`):**
  - Новый модуль отказоустойчивости сетевого взаимодействия с экспоненциальным backoff (до 12 попыток).
  - Информационный плавающий баннер в интерфейсе: при обрыве связи выводится жёлтый индикатор авто-переподключения с обратным отсчётом, а при восстановлении соединения — зелёный баннер подтверждения без необходимости перезагружать приложение или повторять запрос вручную.
  - Идемпотентный механизм контрольных точек выполнения инструментов (`tool checkpointing`), предотвращающий дублирование действий при переподключении.
- **Локализация субагентов, статуса выполнения и описаний плагинов (`agy_i18n.js`, `agy_customizations.js`):**
  - Переведён статус выполнения активных субагентов и задач над панелью ввода («1 субагент работает», «2 субагента работают», «5 субагентов работают», «X задач выполняются»).
  - Добавлен полный русский перевод для всех запускаемых субагентов (Оркестратор Teamwork, Независимый аудитор победы, Страж Sentinel, Исполнители, Оппоненты, Исследователь и др.).
  - Добавлена локализация описаний установленных и каталожных плагинов и навыков в Настройках пользователя (`agy_customizations.js`).
- **Очистка слэш-меню «/» и гарантированная непрозрачность (`agy_ru.css`):**
  - Убран избыточный правый столбец с источником плагина, устранив скученность из 3 длинных строк на узких мобильных экранах — названия и описания теперь выводятся чисто и в полную ширину.
  - Меню `[data-mention-menu]` получило 100% непрозрачный фон, устранив просвечивание фонового текста диалога.
- **Архитектурная интеграция Aether и полное тестовое покрытие (`tests/`):**
  - Успешно пройдены 200 сквозных E2E-тестов и 514 модульных тестов на устойчивость к сбоям, потоковый экспорт сессий, фильтрацию секретов и обработку медиа.
- **Версия 3.2** (`versionCode` 42) в манифесте и скриптах сборки (`AndroidManifest.xml`, `rebuild.py`, `tools/github_release.py`).
- **Контрольные суммы сборки (SHA-256):**
  - `Leostryx-3.2-standard.apk`: `1305618f07723e4748476dd7f57bc4a5187787f18d583a43753fa47857dc5c2f`
  - `Leostryx-3.2-bypass.apk`: `39b94d487b4bd32eb6dabb3fe8c22bbaea87509fbed1a4f73de2e6aa282763b4`
  - `Leostryx-repo.zip`: `f1075867f0884a1f59d848c60a913c5dbb28531e91acbffe560052aac5bb30c4`
<!-- /RU -->

<!-- EN -->
- **Advanced typography & font customization (`agy_brand.js`, `agy_ru.css`):**
  - Added rich typography controls to Settings › Appearance › Fonts:
    - **Font brightness**: 70% / 85% / 100% / 115% — adjusts text luminance to reduce eye strain.
    - **Font size**: 85% / 100% / 115% / 130% — smooth UI and chat text scaling.
    - **Font weight**: Regular 400 / Medium 500 / Bold 600.
    - **Line height**: 1.3 / 1.5 / 1.7 for optimal code and narrative readability.
    - **Code font ligatures**: toggle ligatures for developer monospace fonts (`Fira Code`, `JetBrains Mono`).
    - **Font smoothing**: subpixel antialiasing toggle.
  - Settings are applied dynamically to the active DOM and persisted across sessions in `localStorage`.
- **Dropdown menu transparency fix & slash menu cleanup (`agy_ru.css`):**
  - Resolved transparent backgrounds on dropdown select popups (fonts, models, context actions) and slash mention menus (`[data-mention-menu]`). All popups now feature 100% opaque solid backgrounds (`var(--card, #1c1c1e)` in dark theme, `#ffffff` in light theme).
  - Eliminated redundant trailing source labels in the slash command ("/") popup on mobile, providing full width for command names and translated descriptions without three-string crowding.
- **Token calculation stabilization & detailed context card (`agy_shield.js`, `agy_ru.css`):**
  - Resolved token jumping anomalies (74 → 140 → 100 → 81) with a per-conversation monotonic token cache (`tokenCacheByChat` keyed by `cascadeId`), preventing backwards jumps during streaming chunks.
  - Dedicated Prompt (in) vs Output breakdown with remaining capacity and Russian declensions.
  - Live compactor integration: instant "⚡ Compact context now" action directly from the context circle popup with live saved token metrics.
  - Model capability chips in context popup: image, audio, video, reasoning, tool calling flags, and reasoning effort levels.
- **Automatic reconnection & session resilience (`agy_resilient.js`):**
  - Resilient network bridge with exponential backoff and jitter across transient disconnections (up to 12 retries).
  - Non-intrusive status bar indicator alerting user during connection drops and notifying on automatic recovery without needing to resend prompts.
  - Idempotent tool checkpointing ensuring intermediate actions are preserved and never re-executed duplicate times.
- **Subagents & plugin localization (`agy_i18n.js`, `agy_customizations.js`):**
  - Added full Russian localization for subagent status lines ("1 subagent running", "2 subagents running", "X tasks running").
  - Complete Russian translation of all invoked subagent names (Teamwork Orchestrator, Independent Victory Auditor, Sentinel, Workers, Challengers, Researchers, etc.).
  - Added localized descriptions for all installed and marketplace plugins and skills in Customizations.
- **Aether architecture integration & test coverage (`tests/`):**
  - Validated with 200 comprehensive E2E tests and 514 unit tests covering edge-case adversarial inputs, streaming ZIP export, credential redaction, and multimodal handling.
- **Version 3.2** (`versionCode` 42) in manifest and build scripts (`AndroidManifest.xml`, `rebuild.py`, `tools/github_release.py`).
- **Build checksums (SHA-256):**
  - `Leostryx-3.2-standard.apk`: `1305618f07723e4748476dd7f57bc4a5187787f18d583a43753fa47857dc5c2f`
  - `Leostryx-3.2-bypass.apk`: `39b94d487b4bd32eb6dabb3fe8c22bbaea87509fbed1a4f73de2e6aa282763b4`
  - `Leostryx-repo.zip`: `f1075867f0884a1f59d848c60a913c5dbb28531e91acbffe560052aac5bb30c4`
<!-- /EN -->

## v3.1.15 — 2026-11-19 (Автоопределение характеристик моделей, круг контекста в чате, исправление отправки standard)

<!-- RU -->
- **Интеллектуальное автоопределение характеристик моделей (`agy_providers.js`):**
  - Реализован обширный встроенный справочник спецификаций и возможностей моделей (`window.AgyModelCatalog`), устраняющий пробелы («неизвестно» / «нет данных») в Настройки › Провайдеры › «Добавленные модели».
  - Поддержка семейств моделей ведущих провайдеров:
    - **Anthropic Claude:** `claude-sonnet-5-5`, `claude-3-5-*`, `claude-3-7-*`, `claude-3-opus` — контекст 200k (1M для 1m-версий), текст/изображения, reasoning (medium), вызов инструментов, спецификация Anthropic Claude.
    - **Moonshot Kimi:** `kimi-k3.1-pro`, `kimi-k2.5`, `kimi-k2`, `moonshot-v1-*` — контекст 256k (128k/32k/8k), текст/изображения, reasoning (medium), вызов инструментов, спецификация Moonshot Kimi.
    - **Google Gemini:** `gemini-4-hydrogen`, `gemini-2.5-pro`, `gemini-2.0-flash`, `gemini-1.5-*` — контекст 1M/2M, нативная полная мультимодальность (текст, изображения, аудио, видео), reasoning, вызов инструментов, спецификация Google Gemini.
    - **OpenAI:** `o1`, `o3-mini`, `o4`, `gpt-4o`, `gpt-4.5`, `chatgpt-4o` — контекст 128k/200k, рассуждения (reasoning), зрение, вызов инструментов.
    - **DeepSeek:** `deepseek-chat` (V3), `deepseek-reasoner` (R1) — контекст 64k/128k, рассуждения для R1, вызов инструментов.
    - **Alibaba Qwen:** `qwen-2.5`, `qwq-32b`, `qwen-vl` — контекст 128k/1M, мультимодальность для VL, reasoning для QwQ.
    - **Zhipu GLM, Meta Llama, Mistral, xAI Grok, MiniMax, Xiaomi MiMo** и эвристическое распознавание суффиксов (`-128k`, `-256k`, `-1m`, `-vl`, `-thinking`, `-reasoner`).
  - Интеллектуальный парсер моделей (`parseModels`) для OpenAI-совместимых провайдеров: извлечение `context_length`, `architecture.input_modalities`, `supported_parameters`, `capabilities`.
  - Бесшовное обогащение существующих моделей (`effectiveInfo`) без затирания ручных настроек пользователя.
  - Отображение полной спецификации в «Добавленные модели»: входные модальности, максимальный вывод, возможности, рассуждения, источник и ручные оверрайды.
- **Устранение прыжков скролла и компактный список моделей (`agy_providers.js`, `agy_ru.css`):**
  - Полностью устранён сброс скролла наверх при клике на параметры модели (чипы `[✓ картинки]`, `[✓ reasoning]`, селектор усилий рассуждений, выбор чекбокса модели).
  - Интерактивные изменения применяются прямо в DOM без деструктивной перерисовки контейнера, а для глобальных действий добавлено сохранение и плавное восстановление позиции прокрутки (`saveScroll`, `restoreScroll`).
  - Компактный дизайн карточек моделей (`.agy-pv-model-card`, `.agy-pv-eff-row`): уменьшена высота строк, элементы управления рассуждениями и модальностями объединены в компактные строки без загромождения экрана.
- **Круг контекста слева от щита и трекер расхода токенов (`agy_shield.js`, `agy_ru.css`):**
  - Кнопка-индикатор контекста (`.agy-ctx-circle-btn`) расположена строго **слева от щита безопасности** в панели ввода диалога.
  - Динамический круговой индикатор (SVG progress ring) и процентный бейдж расхода контекста прямо на кнопке (зелёный/жёлтый/красный акцент в зависимости от заполненности).
  - Подсчёт фактического расхода контекста (`getContextUsage`): сбор точных данных об использованных токенах из Redux store модели (`modelUsage.totalTokens`) с умной эвристической оценкой при отсутствии прямых метаданных.
  - Всплывающее окно контекста отображает детальную карточку расхода: потрачено токенов, процент окна, прогресс-бар, свободный запас, число реплик и полные параметры активной модели.
- **Исправление неработающей кнопки отправки в Standard-версии (`generated/main.js`):**
  - Устранена критическая проблема в `DYb`, из-за которой кнопка отправки сообщения (`data-testid="send-button"`) и клавиша Enter на клавиатуре оказывались заблокированными (`disabled: true`, `cursor-not-allowed`) в стандартной версии APK без авторизации в Google или при отсутствии квоты Language Server (`hasQuotaOrCredits === false`, `isSignedIn === false`, `cascadeModelConfigData === undefined`).
  - Условие разблокировки кнопки отправки и обработчика Enter приведено к безотказной логике: кнопка активна всегда при наличии введённого текста сообщения (`!r && !k && b;`), обеспечивая стабильную работу сторонних провайдеров в Standard-версии без региональных привязок.
- **Версия 3.1.15** (`versionCode` 41) в манифесте и скриптах сборки (`AndroidManifest.xml`, `rebuild.py`, `tools/github_release.py`).
- **Контрольные суммы сборки (SHA-256):**
  - `Leostryx-3.1.15-standard.apk`: `792309b9e459e37bf541295fd90f44434fd5d42642ae1ee5414c2fab51713153`
  - `Leostryx-3.1.15-bypass.apk`: `8976b37e17b84e5ad06a1cdfdc86a571019b4ac984a48b0f052ff0809262c353`
  - `Leostryx-repo.zip`: `e03e70869feb1dba7f6cc33156bfdb94c86beee5b96c22db219329cb7b8e50ae`
<!-- /RU -->

<!-- EN -->
- **Intelligent model capabilities autodetection (`agy_providers.js`):**
  - Implemented an extensive built-in catalog of model specifications and capabilities (`window.AgyModelCatalog`), eliminating empty/unknown metadata fields in Settings › Providers › "Added models".
  - Out-of-the-box support for industry-leading model families:
    - **Anthropic Claude:** `claude-sonnet-5-5`, `claude-3-5-*`, `claude-3-7-*`, `claude-3-opus` — 200k context (1M for 1m variants), text/image, reasoning (medium), tool calling, Anthropic Claude specifications.
    - **Moonshot Kimi:** `kimi-k3.1-pro`, `kimi-k2.5`, `kimi-k2`, `moonshot-v1-*` — 256k context (128k/32k/8k), text/image, reasoning (medium), tool calling, Moonshot Kimi specifications.
    - **Google Gemini:** `gemini-4-hydrogen`, `gemini-2.5-pro`, `gemini-2.0-flash`, `gemini-1.5-*` — 1M/2M context, native multimodal (text, images, audio, video), reasoning, tool calling, Google Gemini specifications.
    - **OpenAI:** `o1`, `o3-mini`, `o4`, `gpt-4o`, `gpt-4.5`, `chatgpt-4o` — 128k/200k context, reasoning, vision, tool calling.
    - **DeepSeek:** `deepseek-chat` (V3), `deepseek-reasoner` (R1) — 64k/128k context, reasoning for R1, tool calling.
    - **Alibaba Qwen:** `qwen-2.5`, `qwq-32b`, `qwen-vl` — 128k/1M context, multimodal for VL, reasoning for QwQ.
    - **Zhipu GLM, Meta Llama, Mistral, xAI Grok, MiniMax, Xiaomi MiMo** and heuristic detection for context/capability suffixes (`-128k`, `-256k`, `-1m`, `-vl`, `-thinking`, `-reasoner`).
  - Enhanced model parser (`parseModels`) for OpenAI-compatible providers: extracts `context_length`, `architecture.input_modalities`, `supported_parameters`, `capabilities`.
  - Non-destructive dynamic enrichment of active models (`effectiveInfo`) preserving user chip overrides.
  - Comprehensive specification breakdown in "Added models": input modalities, max output, capabilities, reasoning effort, specification source, and live overrides.
- **Eliminated scroll jumping & compact model list (`agy_providers.js`, `agy_ru.css`):**
  - Fully fixed scroll resets throwing user to top when toggling model capabilities (`[✓ images]`, `[✓ reasoning]`), changing effort levels, or checking model checkboxes.
  - In-place DOM updates without destructive container re-rendering, plus persistent scroll preservation and restoration (`saveScroll`, `restoreScroll`).
  - Compact model cards (`.agy-pv-model-card`, `.agy-pv-eff-row`): reduced row heights, unified reasoning and capability rows, eliminating screen clutter.
- **Context Circle button to the left of the shield & token usage tracking (`agy_shield.js`, `agy_ru.css`):**
  - Dedicated circular context indicator button (`.agy-ctx-circle-btn`) positioned strictly to the **LEFT of the security shield** in the chat input footer.
  - Dynamic SVG circular progress ring and percentage badge directly on the button (green/amber/red based on capacity).
  - Exact token usage extraction (`getContextUsage`): captures actual consumed tokens from Redux store (`modelUsage.totalTokens`) with intelligent heuristic fallback.
  - Rich diagnostics card showing spent tokens, context percentage, progress bar, free tokens remaining, message turns, and active model specifications.
- **Fixed permanently disabled Send button in Standard variant (`generated/main.js`):**
  - Resolved a critical lockup in `DYb` where `data-testid="send-button"` and keyboard Enter were locked (`disabled: true`, `cursor-not-allowed`) in the standard APK when unauthenticated or lacking Google Language Server quota (`hasQuotaOrCredits === false`, `isSignedIn === false`, `cascadeModelConfigData === undefined`).
  - Switched send button enablement to dependable logic: sends whenever user input is non-empty (`!r && !k && b;`), enabling custom third-party providers in the standard build without regional or account dependencies.
- **Version 3.1.15** (`versionCode` 41) in manifest and build scripts (`AndroidManifest.xml`, `rebuild.py`, `tools/github_release.py`).
- **Build checksums (SHA-256):**
  - `Leostryx-3.1.15-standard.apk`: `792309b9e459e37bf541295fd90f44434fd5d42642ae1ee5414c2fab51713153`
  - `Leostryx-3.1.15-bypass.apk`: `8976b37e17b84e5ad06a1cdfdc86a571019b4ac984a48b0f052ff0809262c353`
  - `Leostryx-repo.zip`: `e03e70869feb1dba7f6cc33156bfdb94c86beee5b96c22db219329cb7b8e50ae`
<!-- /EN -->

## v3.1.14 — 2026-11-19 (Авто-сжатие контекста длинных диалогов, оптимизация токенов и защита от переполнения)

<!-- RU -->
- **Авто-сжатие контекста длинных диалогов (`AgyGateway`, `AgyCompactor`):**
  - Реализован интеллектуальный алгоритм скользящего окна для истории сообщений в шлюзе `AgyGateway`.
  - При росте диалога свыше настраиваемого порога (по умолчанию от 16 сообщений или при превышении 80 000 символов) предшествующие реплики и громоздкие дампы инструментов (`view_file`, логи `run_command`, дампы `grep`) автоматически сворачиваются в структурированное резюме с сохранением исходного системного промпта.
  - Последние $K$ сообщений актуального контекста (по умолчанию 8 сообщений) сохраняются в полном объёме с точными связками вызовов инструментов и результатов, гарантируя непрерывность и высокую точность работы модели.
- **Экономия до 90–95% входящих токенов:**
  - Предотвращено лавинообразное раздувание запросов до 100k–180k токенов на каждом шаге. Дневные квоты и балансы токенов больше не сгорают от одного короткого запроса в длинном чате.
  - Существенно снижена задержка генерации первого токена (TTFT) в больших проектах.
- **Защита от сбоев и переполнения контекстного окна:**
  - Устранены критические ошибки `400 Context length exceeded` и `429 Rate limit / TPM exceeded`, ломавшие сессии при длительной работе над задачей.
  - Добавлен встроенный санитайзер для отсечения случайных аномально длинных выводов инструментов (>8000 символов).
- **Интерфейс управления в Настройки › Провайдеры (`agy_providers.js`, `agy_ru.css`):**
  - Добавлен блок «Оптимизация контекста чата» в едином стиле настроек: заголовок блока сверху, переключатель вкл/выкл справа, описание диалогом по всей ширине.
  - Нативные теги `<select>`, приводившие к открытию системных окон `AlertDialog` на весь экран, заменены на встроенные выпадающие списки (дропдаун-кнопки «Порог: 16 ▾» и «Окно: 8 ▾»).
  - Стилизованные всплывающие списки с эффектом матового стекла (glass surface), галочками выбранных значений (`✓`) и закрытием по внешнему клику.
  - Настройка порога сжатия истории (12, 16, 24, 32 сообщения).
  - Настройка окна свежих реплик (4, 6, 8, 10, 12 сообщений).
  - Полная двуязычная локализация (русский и английский языки).
- **Авторазрешение путей APK и починка действий модального окна (`agy_paths.js`):**
  - Реализовано авторазрешение относительных путей файлов (`resolveAbsolutePath()`) для ссылок в чате относительно корня проекта `/storage/emulated/0/Leostryx Projects/Leostryx-repo` с нормализацией путей `/sdcard/`.
  - Починено действие «Открыть папку»: корректный вызов `AgyTools.openPath` с абсолютным путём директории и параллельный запуск через Shizuku (`rish -c "am start -a android.intent.action.VIEW -d 'content://com.android.externalstorage.documents/document/...'"`), обходящий ограничения прав Android 11+.
  - Починено действие «Установить APK»: корректная инициализация системного установщика через `AppFileProvider` и параллельная прямая установка через Shizuku (`rish -c "pm install -r <apk>"`).
- **Компактная локализация и вёрстка списка действий и команд (`agy_i18n.js`, `agy_ru.css`):**
  - Меню вызова команд по кнопке `+` › «Действия» (слеш-команды): добавлены недостающие переводы промптов MCP Exa (`mcp:exa:web_search_help` — «Поиск в вебе через Exa», `mcp:exa:agent_research_help` — «Исследование в вебе через Exa»).
  - Описания всех действий и встроенных навыков (`agy-customizations`, `android-cli`, `antigravity-guide`, `chrome-extensions`, `generative_ui`, `modern-web-guidance`, `automation`, `migrate-workflows`, `permissioned-github`, `plugin`, `ui-plugin-navigation`, `schedule`, `teamwork-preview`, `learn`, `goal`, `browser`, `grill-me`, `btw` и др.) сокращены до предельно ёмких формулировок (15–25 символов), что полностью исключило их обрезку многоточиями (`...`) на экранах смартфонов.
  - Скрыты избыточные правые метки категорий (`[data-testid="menu-option-trailing-label"]`), отнимавшие до 30% ширины строки в меню команд.
  - Приоритет ультракомпактных переводов перенесён в самое начало функции локализации `translateExact`, исключая подстановку устаревших длинных строк из словаря.
  - Адаптивные стили `#typeahead-menu`, `[data-testid="menu-option-label"]` и `[data-testid="menu-option-description"]` с эффектом матового стекла и автоматической подгонкой ширины под экран мобильного устройства.
- **Непрозрачные выпадающие списки по ширине кнопок в Настройки › Провайдеры (`agy_providers.js`, `agy_ru.css`):**
  - Устранена прозрачность выпадающих меню «Порог сжатия» и «Окно свежих»: списки получили сплошной 100% непрозрачный фон (`#18181b` в тёмной теме, `#f4f4f5` в светлой теме) — нижележащий текст настроек больше не просвечивает.
  - Ширина выпадающих списков строго привязана к ширине кнопок (`width: 100% !important; min-width: 100% !important; max-width: 100% !important; left: 0; right: 0;`), устранив вылезание меню влево поверх поясняющего текста.
  - Пояснение `(рекомендуется)` вынесено в компактную подстрочную плашку `.agy-pv-opt-sub`.
- **Версия 3.1.14** (`versionCode` 40) в манифесте и скриптах сборки (`AndroidManifest.xml`, `rebuild.py`, `tools/github_release.py`).
- **Контрольные суммы сборки (SHA-256):**
  - `Leostryx-3.1.14-standard.apk`: `0445d366d36faaa0e256ad0bf586026bb3ff7439509fab7c9627902a22cdfeac`
  - `Leostryx-3.1.14-bypass.apk`: `e25350e22f9d3302b0f814f2f86e6c31d6b03156571e2e08c2292384140a03bc`
  - `Leostryx-repo.zip`: `f50146ac6098b5ef35a2a3b3df0c6dd4b65a5ba6685bca2056affe228665a768`
<!-- /RU -->

<!-- EN -->
- **Long chat context auto-compaction (`AgyGateway`, `AgyCompactor`):**
  - Implemented an intelligent sliding-window compaction algorithm in `AgyGateway`.
  - When chat history exceeds the configured threshold (default >= 16 messages or 80,000 characters), earlier turns and massive raw tool execution logs (`view_file`, `run_command` output, search dumps) are automatically rolled into a structured summary checkpoint while preserving the initial system prompt.
  - The most recent $K$ turns (default 8 messages) are retained with 100% fidelity, maintaining tool call/result pairing and context precision.
- **Up to 90–95% Token Savings:**
  - Outbound payloads no longer balloon to 100k–180k tokens per prompt, dramatically conserving daily token quotas and reducing inference latency.
- **Context overflow prevention & session stability:**
  - Prevents chats from breaking due to `400 Context length exceeded` or `429 Rate limit / TPM exceeded` errors in long development tasks.
  - Added tool output sanitizer protecting against unexpectedly huge command outputs (>8000 characters).
- **User controls in Settings › Providers (`agy_providers.js`, `agy_ru.css`):**
  - Redesigned "Chat Context Optimization" settings block: top header, inline toggle, and full-width description text.
  - Replaced native HTML `<select>` elements (which spawned full-screen system `AlertDialog` popups) with custom inline dropdown buttons ("Threshold: 16 ▾" and "Window: 8 ▾").
  - Frosted glass dropdown popovers with checkmarks (`✓`) and outside click dismissal, adhering to the Leostryx UI design.
  - Configurable compaction threshold (12, 16, 24, 32 messages).
  - Configurable recent messages window (4, 6, 8, 10, 12 messages).
  - Full bilingual localization (Russian and English).
- **APK path auto-resolution and modal actions fix (`agy_paths.js`):**
  - Added relative path auto-resolution (`resolveAbsolutePath()`) for chat links against project root `/storage/emulated/0/Leostryx Projects/Leostryx-repo` with `/sdcard/` normalization.
  - Fixed "Open folder": resolves absolute directory path with dual-layer launch via `AgyTools.openPath` and Shizuku (`rish -c "am start -a android.intent.action.VIEW -d 'content://com.android.externalstorage.documents/document/...'"`), bypassing Android 11+ storage restrictions.
  - Fixed "Install APK": reliable system package installer trigger via `AppFileProvider` and direct elevated install via Shizuku (`rish -c "pm install -r <apk>"`).
- **Compact localization and layout for actions and slash commands (`agy_i18n.js`, `agy_ru.css`):**
  - Actions menu triggered by `+` › "Actions" (slash commands): localized missing Exa MCP prompts (`mcp:exa:web_search_help` -> "Поиск в вебе через Exa", `mcp:exa:agent_research_help` -> "Исследование в вебе через Exa").
  - Formatted all action descriptions and built-in skill entries (`agy-customizations`, `android-cli`, `antigravity-guide`, `chrome-extensions`, `generative_ui`, `modern-web-guidance`, `automation`, `plugin`, `schedule`, `teamwork-preview`, `learn`, `goal`, `browser`, `grill-me`, `btw`) into concise single-line phrases (15–25 characters), preventing truncation with ellipses (`...`) on mobile displays.
  - Hidden secondary trailing category labels (`[data-testid="menu-option-trailing-label"]`) that previously consumed up to 30% of the typeahead row width.
  - Relocated compact localization rules to the top of `translateExact` to guarantee instant precedence over dictionary lookups.
  - Responsive styling for `#typeahead-menu`, `[data-testid="menu-option-label"]`, and `[data-testid="menu-option-description"]` bounded to mobile screen width.
- **Opaque dropdown menus matched to button width in Settings › Providers (`agy_providers.js`, `agy_ru.css`):**
  - Removed transparency from "Compaction Threshold" and "Recent Window" dropdown menus: menus now render with a 100% solid background (`#18181b` dark / `#f4f4f5` light), preventing underlying settings text from showing through.
  - Locked dropdown width strictly to the trigger button width (`width: 100% !important; min-width: 100% !important; max-width: 100% !important; left: 0; right: 0;`), preventing menus from overflowing awkwardly over explanatory text.
  - Restructured `(recommended)` hints into clean subtitle badges (`.agy-pv-opt-sub`).
- **Version 3.1.14** (`versionCode` 40) in manifest and build scripts (`AndroidManifest.xml`, `rebuild.py`, `tools/github_release.py`).
- **Build checksums (SHA-256):**
  - `Leostryx-3.1.14-standard.apk`: `0445d366d36faaa0e256ad0bf586026bb3ff7439509fab7c9627902a22cdfeac`
  - `Leostryx-3.1.14-bypass.apk`: `e25350e22f9d3302b0f814f2f86e6c31d6b03156571e2e08c2292384140a03bc`
  - `Leostryx-repo.zip`: `f50146ac6098b5ef35a2a3b3df0c6dd4b65a5ba6685bca2056affe228665a768`
<!-- /EN -->

## v3.1.13 — 2026-11-19 (Восстановление просмотра файлов в чате, карточка действий только для APK, локализация контекстного меню проектов)

<!-- RU -->
- **Восстановление встроенного просмотра файлов в чате (`agy_paths.js`):**
  - Устранена регрессия, из-за которой при клике на любые файлы, просматриваемые агентом (исходный код, скрипты, markdown, JSON, логи), перехватывался клик и вызывалось модальное окно открытия папки вместо встроенного просмотрщика файлов чата/IDE.
  - Всплывающее окно действий с кнопками «Открыть папку» и «Установить APK» теперь строго ограничено файлами пакетов Android (`.apk`).
  - Все остальные типы файлов (`.py`, `.ts`, `.js`, `.json`, `.md`, `.txt`, `.java`, `.xml` и др.) беспрепятственно открываются для просмотра во встроенном просмотрщике файлов Leostryx.
- **Изоляция всплывающего окна действий и запрет открытия APK в артефактах (`agy_paths.js`, `main.js`):**
  - Всплывающее окно карточки действий с APK теперь открывается строго при клике внутри сообщений чата (`conversation-view`). Любые клики по вкладкам, заголовкам панелей и крестикам закрытия `[X]` полностью исключены из перехвата.
  - Устранена блокировка закрытия вкладок: пользователь может свободно закрывать вкладки крестиком `[X]` без вызова модального окна.
  - В `generated/main.js` (`iY`) заблокировано создание вкладок артефактов и файлов (`fileView`/`artifactView`) для `.apk`-файлов, а при запуске добавлен авто-клинер случайно открытых вкладок APK.
- **Полная русская локализация контекстного меню проектов и диалога удаления (`agy_i18n.js`):**
  - В контекстном меню проекта (кнопка трёх точек): «Copy Project Name» переведено как «Копировать название проекта», «Delete Project» — как «Удалить проект».
  - В контекстном меню рабочего пространства: «Copy Workspace Name» переведено как «Копировать название рабочего пространства», «Delete Workspace» — как «Удалить рабочее пространство».
  - В модальном окне подтверждения удаления проекта переведены заголовок («Удалить проект»), текст подтверждения («Вы уверены, что хотите удалить проект <имя>?»), описание последствий («Это навсегда удалит проект и все диалоги в нём.»), а также реализовано корректное склонение числительных для активных и архивированных диалогов («1 активный диалог», «2 активных диалога», «5 активных диалогов»).
- **Локализация и очистка подписи завершения задачи (`agy_fun_notify.js`):**
  - Локализован `alt`-текст для праздничных GIF-анимаций завершения задач («Задача выполнена!» / «Task done!»).
  - Устранено дублирование текста, обеспечено строгое разделение по языку интерфейса.
- **Версия 3.1.13** (`versionCode` 39) в манифесте и веб-интерфейсе (`AndroidManifest.xml`, `rebuild.py`, `agy_tools.js`, `agy_loading.js`, `index.html`).
<!-- /RU -->

<!-- EN -->
- **Restoration of in-chat file viewer (`agy_paths.js`):**
  - Fixed a regression where clicking any file inspected by the agent in chat (source code, scripts, markdown, JSON, logs) erroneously triggered the folder opening modal instead of the built-in IDE/chat file viewer.
  - The path action sheet ("Open folder" and "Install APK") is now strictly limited to Android package files (`.apk`).
  - All other file types (`.py`, `.ts`, `.js`, `.json`, `.md`, `.txt`, `.java`, `.xml`, etc.) pass directly to the standard Leostryx file viewer and editor.
- **Action sheet isolation and blocking APK opening in artifacts (`agy_paths.js`, `main.js`):**
  - Path action sheets are strictly scoped to the chat messages area (`conversation-view`). Tabs, aux panes, headers, and close buttons (`[X]`) are completely excluded from interception.
  - Fixed tab close obstruction: users can seamlessly click the `[X]` cross to close tabs without modal sheet interruptions.
  - Blocked opening `.apk` files in aux tabs (`iY`), and added automatic cleanup for stuck APK tabs on launch.
- **Full Russian localization for project context menu and delete confirmation (`agy_i18n.js`):**
  - Project kebab menu: "Copy Project Name" is translated to "Копировать название проекта", "Delete Project" to "Удалить проект".
  - Workspace kebab menu: "Copy Workspace Name" is translated to "Копировать название рабочего пространства", "Delete Workspace" to "Удалить рабочее пространство".
  - Delete project confirmation dialog: translated the header ("Удалить проект"), confirmation prompt ("Вы уверены, что хотите удалить проект <name>?"), description, and added proper Russian plural forms for active and archived conversation counts.
- **Task completion captions and gif alt text localization (`agy_fun_notify.js`):**
  - Localized `alt` text for celebration completion gifs using bilingual `T("Задача выполнена!", "Task done!")`.
  - Guaranteed single-language rendering without duplicated text.
- **Version bump (`AndroidManifest.xml`, `rebuild.py`, `agy_tools.js`, `agy_loading.js`, `index.html`):**
  - `versionCode 39`, `versionName 3.1.13`.
  - Cache-busters bumped to 3.1.13 across all web scripts and stylesheets.
<!-- /EN -->

## v3.1.12 — 2026-11-16 (Переключение ядра без потери чата, стабильная клавиатура, короткий тултип, обрезка имени модели, логотип на сплэше, квадратные вложения)

<!-- RU -->
- **Новые паки логотипов: «Волк» (03_lsx) и «Медведь» (04_angular_x).** Полностью заменены монограмма LSX и угловой X на авторские геометрические векторные головы Волка и Медведя:
  - Векторизация в чистые SVG (`03_lsx.svg`, `04_angular_x.svg`) и силуэтные моно-версии (`03_lsx-mono.svg`, `04_angular_x-mono.svg`) для корректного окрашивания в акцентный цвет.
  - Полный комплект PNG-ресурсов для всех плотностей экранов Android (`icon_512.png`, `preview.png`, `splash_logo.png`, `ic_launcher_logo.png`, `ic_notification.png` и `source_res/` mipmaps от `mdpi` до `xxxhdpi`).
  - Раздел «Кастомизация» в Настройках › Внешний вид обновлён: паки переименованы в «Волк» / «Медведь», живой интерактивный предпросмотр SVG адаптируется под выбранный цвет.
  - Экран входа в Google аккаунт (`main.js`, `brand_logo.js`): анимированный логотип и фоновое свечение поддерживают все 4 пака с плавной адаптацией к цветам темы и акцента.
  - Меню перезапуска ядра (`agy_loading.js`): поддержаны все 4 пака. При выключенном акцентном цвете логотип отображается в оригинальных авторских цветах (многоцветный вектор), а экран адаптируется под текущую тему (светлая/тёмная) без навязывания акцента. При включённом акцентном цвете логотип изящно тонируется в выбранный цвет.
  - Нативный холодный сплэшскрин (`SplashLoadingHtml` в `classes.dex`): обновлены методы `vb_3lsx()`, `in_3lsx()`, `vb_4angularx()`, `in_4angularx()`, обеспечивая мгновенный рендеринг всех 4 вариантов при холодном старте приложения.
- **При переключении ядра приложение уходило на экран проектов.** Интерфейс отдаёт само ядро (`https://127.0.0.1:48155/`), а нативный `watchCore()` в MainActivity после `restartCore()` делает полный `webView.loadDataWithBaseURL()`. То есть перезапуск ядра убивает страницу, и роутер (TanStack) инициализируется на корневом маршруте `/` — на экране проектов. Прежний восстановитель маршрута стоял в `agy_ru.js`, а тот грузится с `defer` уже после бандла, когда роутер location прочитал, поэтому `history.replaceState` ни на что не влиял. Теперь путь возвращается инлайн-скриптом в `<head>` `index.html`, до загрузки бандла. Срок записи поднят с 30 до 180 секунд: нативное ожидание смерти порта занимает до 12 секунд плюс перезагрузка страницы.
- **При переключении ядра исчезал набранный текст.** Та же причина — полный reload WebView. `__agyToggleProviders()` сохраняет черновик в `localStorage["__agyDraftRestore"]`, а `restoreDraftAfterRestart()` в `agy_ru.js` ждёт появления редактора и вставляет текст обратно. Срок хранения поднят с 60 до 180 секунд (рестарт ядра и загрузка страницы не всегда укладывались в минуту), а вставка теперь проверяет результат и повторяется, если приложение затёрло окно ввода, пока поднимало сессию.
- **Пункт «переключить ядро» в меню трёх точек делал список слишком широким.** Метки `"Ядро: Сторонние провайдеры (нажмите для Google Gemini)"` и `"Ядро: Google Gemini (нажмите для сторонних провайдеров)"` (45–55 символов) растягивали список, а на узком экране он занимал половину ширины. `__agyProviderTooltip()` теперь возвращает короткие метки `"Пользовательские"` / `"Google Gemini"`.
- **Имя кастомного провайдера в поле ввода занимало всю ширину и скрывало кнопку субагентов.** Строки вида `deepseek/deepseek-v4.1-flash-1017` растягивали кнопку выбора модели. Добавлено CSS-правило `[data-testid="model-selector-trigger"] > span:first-child { max-width: 130px }` — длинные имена обрезаются с `…`.
- **При переключении ядра пропадали прикреплённые файлы.** `File`-объекты живут только в памяти вкладки и пережить reload не могут в принципе. Теперь выбранные в окне ввода файлы сразу складываются в IndexedDB (`agyComposerRestore`): после возврата ядра `agy_ru.js` отдаёт их обратно в штатный `<input type="file">` окна ввода, и приложение само загружает их как обычные вложения. Копия удаляется, когда вложения уходят из окна (отправка или удаление), чтобы следующее переключение не воскресило уже отправленный файл.
- **Кнопка субагентов не появлялась вообще — регрессия 3.1.9.** В 3.1.9 строки четвёртого блока `agy_ru.js` перевели на локализатор `T(...)`, но `T` определён только в первом блоке файла: у каждого блока свой scope. При инициализации падал `ReferenceError: T is not defined`, и всё, что ниже в этом блоке, не выполнялось — `attachSubagentButton()`, `setInterval`, `MutationObserver`, удержание работы в фоне и восстановление черновика. Кнопки не было в DOM вовсе, поэтому тап в пустое место уходил в редактор и открывал клавиатуру. Добавлен локальный `T`, берущий общий локализатор из `window.__agyT`.
- **В меню трёх точек пункт назывался «dns Провайдеры».** Имени `dns` нет в бандленном наборе Material Symbols (234 глифа), а компонент иконки при промахе выводит само имя текстом. Иконка заменена на `hub`, подпись — на «Пользовательские» / «Custom».
- **Приложение не запускалось: `runtime integrity check failed: hash mismatch for seed/AGENTS.md`.** `assets/runtime/manifest.json` — таблица sha256, по которой ядро сверяет `files/runtime` перед стартом, — осталась от 22 октября: `seed/AGENTS.md` переписали 15 ноября (блоки `AGY-LANG` и `AGY-BUILD-VERSION`), а хеш в таблице не пересчитали, поэтому старт падал на `expected=c93c8342… actual=8dd3f990…`. Добавлен генератор `tools/gen_runtime_manifest.py`: пересчитывает таблицу по реальным файлам (для bypass учитывает пропатченный `bin/liblanguage_server.so`), `--check` только проверяет; `rebuild.py` вызывает его перед упаковкой каждого варианта, так что правка любого файла runtime больше не оставляет таблицу устаревшей. Заодно в таблицу добавлен ранее не учтённый `bin/rish_shizuku.dex`, а в `assets/env/manifest.json` пересчитан `overlaySha256` — после правки `etc/antigravity/AGENTS.md` токен остался прежним, и устройство не перекопировало бы обновлённые правила в `$PREFIX`.
- **Клавиатура открывалась и закрывалась сама, стоило тапнуть по полю ввода.** Регрессия этой же сборки: кнопка субагентов вставлялась в футер окна ввода — React-контейнер — по таймеру 400 мс и на каждую мутацию DOM, причём без предохранителя «редактор в фокусе» (в предыдущем коммите он был, и вместе с ним пропал `preventDefault` на самой кнопке). Вставка заставляла React пересобрать строку ввода, `contenteditable` пересоздавался, фокус терялся, Android закрывал клавиатуру — и цикл повторялся. Теперь футер не трогается, пока редактор в фокусе (`agy_ru.js` и `agy_shield.js`), кнопки возвращаются сразу по `focusout`, `preventDefault` восстановлен. Заодно убран `guard = {...}` в `removeChip` и в обработчике `visibilitychange`: переменная нигде не объявлена, в `"use strict"` это `ReferenceError`, из-за которого не срабатывало удаление чипа-упоминания.
- **После переключения ядра появлялся экран «Leostryx failed to start» с обязательным Retry, а черновик уезжал в композер «Проектов».** `restartCore()` перезагружает WebView целиком (`MainActivity.watchCore()` → `AppLoader.load()` → `loadDataWithBaseURL`), а скрипты страницы тянутся с самого ядра. Любой отсутствующий путь ядро отдаёт не 404, а `200 text/html` с `index.html`, поэтому скрипт, которого в этот момент ещё нет, падает с `Uncaught SyntaxError: Unexpected token '<'`; `startup_ready.js` через 8 секунд зовёт `Android.onUiError(...)`. Теперь при startup-ошибке страница сама перезагружается (до двух попыток, счётчик сбрасывается при успехе), фатальный экран остаётся только если и это не помогло. Запись `__agyNavRestore` больше не удаляется на первой же загрузке — она живёт 5 минут и снимается, когда маршрут действительно отрисован, поэтому и после авто-перезагрузки, и после ручного Retry пользователь возвращается в свой чат; черновик и вложения восстанавливаются только на своём маршруте (на «Проектах» — никогда).
- **«О приложении» и проверка обновлений показывали 3.1.11.** В 3.1.12 подняли манифест и кэш-бастеры, а строки в `agy_tools.js` (`appVer` и `CURRENT_VERSION`) остались от 3.1.11: приложение считало себя предыдущей версией и могло предлагать обновление на неё же. Обе строки приведены к 3.1.12.
- **Переключение ядра могло оставить пустое (чёрное) окно.** Натив перезагружает WebView (`MainActivity.watchCore()` → `AppLoader.load()`), и если страница поднялась, но React ничего не отрисовал, `startup_ready.js` через 8 секунд всё равно слал «UI готов» — натив снимал сплэш по watchdog'у, и оставалось пустое окно без единой ошибки в логе. Теперь `agy_providers.js` помечает такую перезагрузку флагом `__agyCoreRestart`, а `startup_ready.js` при этом флаге ждёт 12 секунд и до трёх раз перезагружает страницу, прежде чем показать экран ошибки. На сам экран ошибки выводится диагностика `BOOT_DIAG` (состояние документа, наличие `#root`, URL страницы, первый неудавшийся ресурс, первая ошибка) в виде, который редактор натива не вырезает, — по ней видно, какой именно файл отдался как HTML. Ошибки загрузки `<script>`/`<link>` теперь тоже перехватываются (capture-фаза), раньше они не попадали в список вообще.
- **Настоящая причина пустого экрана после переключения ядра — относительные пути страницы.** Логи WebView показали: `Unexpected token '<'` приходит от `https://127.0.0.1:48155/c/generated/boot/custom-elements-guard.js?v=3.1.0`. Инлайн-скрипт возврата маршрута перед монтированием роутера делает `history.replaceState` на сохранённый путь `/c/<uuid>/section/outside-of-project/tab/artifact?file=…`, и после этого относительные `./generated/…` начинают резолвиться от этого пути. Ядро на неизвестный путь отдаёт не 404, а `200 text/html` с `index.html`, поэтому падал каждый скрипт страницы и оставался пустой (чёрный) экран. Теперь перед подменой URL в `<head>` добавляется `<base href="/">`, так что скрипты и остальные ресурсы всегда грузятся с корня ядра, а маршрут восстанавливается как раньше. Это же объясняло, почему после перезапуска приложения экран снова был чёрным: запись маршрута жила 5 минут и каждый запуск снова уходил на глубокий путь.
- **Вместо тостов при переключении ядра — полноэкранный экран загрузки.** Новый модуль `agy_loading.js`: тёмный «терминальный» экран в стилистике приложения (моношрифт, сканлайны, фиолетово-циановое свечение, уголки-рамки), анимированное ядро (гексагон, два вращающихся кольца, пульс), печатающийся статус «Останавливаю ядро → Перечитываю конфигурацию → Поднимаю службу → Проверяю 127.0.0.1:48155 → Возвращаю чат», полоса прогресса с бегущими полосками и процентом, строка цели («Переключаю на ваши модели» / «Переключаю на встроенные модели Google Gemini») и ротация советов в духе загрузочных экранов Fallout. После перезагрузки WebView экран возвращается с «Возвращаю чат» и плавно уходит, когда поле ввода отрисовано; есть страховка от залипания (25 с) и поддержка `prefers-reduced-motion`. Тосты «Ядро перезапускается…» убраны, а `applyRestart()` теперь сначала показывает экран, затем (через 360 мс) останавливает ядро, чтобы анимация успела отрисоваться. Оформление обоих новых элементов (экрана и карточки пути) берётся не из фиксированной палитры, а из токенов темы приложения (`--background`, `--foreground`, `--primary`, `--card`, `--border`, `--muted-foreground`, `--font-family`), которые приложение меняет на `documentElement` при смене светлой, тёмной и кастомной темы. Фон экрана равен `var(--background)` — ровно как у нативного сплэша, поэтому между перезагрузками WebView нет «чёрной вспышки»: экран, сплэш и следующий экран используют один и тот же фон. Сам нативный сплэш тоже приведён к этому виду: `SplashLoadingHtml` теперь рисует тот же глиф (гексагон, два вращающихся кольца, пульсирующая точка и три точки загрузки) в цветах темы, а WebView сплэша перестал быть прозрачным — его фон берётся из `ThemeManager.getBackgroundHex()` (с fallback). Итог: на всём пути «экран → сплэш → экран» меняется только анимация, а не фон.
- **Пути к файлам в чате стали кликабельными — можно сразу открыть папку или поставить APK.** Клик по пути вида `/sdcard/…` (в тексте или в `code`) открывает карточку с путём и действиями «Открыть папку», «Установить APK» (для `.apk`) и «Копировать». DOM React не трогается: путь определяется по координате клика через `caretRangeFromPoint`, поэтому никакие узлы не оборачиваются и не перерисовываются. «Открыть папку» вызывает новый нативный мост `AgyTools.openPath(String)` — он поднимается к существующему каталогу и открывает DocumentsUI сразу на нём (`content://com.android.externalstorage.documents/document/primary%3A…`, тип `vnd.android.document/directory`); «Установить APK» использует уже существующий `AgyTools.installApk(String)`. Системный Back закрывает карточку первым.
- **Экран перезапуска показывает настоящий логотип приложения, а анимаций теперь шесть.** Логотип берётся из активного пакета брендинга: `agy_loading.js` читает `brand/config.json`, загружает mono-версию этого пакета (`01_owl`, `02_lynx`, `03_lsx`, `04_angular_x`) и вставляет её в экран. Mono-логотип нарисован через `fill="currentColor"`, поэтому он автоматически красится токенами темы: в части вариантов — цветом текста, в части — выбранным акцентом (`--primary`), так что светлая, тёмная и кастомная темы с любым акцентным цветом выглядят согласованно. Каждый следующий перезапуск ядра берёт следующий вариант по кругу — `pulse` (дыхание и свечение), `orbit` (вращающиеся пунктирные кольца), `rise` (подъём с растворением), `scan` (световая полоса по логотипу), `rings` (расходящиеся кольца) и `glow` (пульсирующее свечение в акценте). Пока логотип не загрузился, показывается гексагон-заглушка, чтобы экран не мигал пустотой; `prefers-reduced-motion` по-прежнему отключает анимации.
- **Нативный сплэш на холодном старте тоже показывает логотип приложения.** Раньше при запуске был виден гексагон-заглушка (сплэш — отдельный WebView со статичным HTML), из-за чего холодный старт и экран перезапуска выглядели по-разному. В `SplashLoadingHtml` вшит mono-логотип активного пакета брендинга (тот же, что берёт `agy_loading.js`): лого в цвете темы, вокруг два вращающихся кольца, ниже три точки загрузки, `prefers-reduced-motion` учитывается. Цвета по-прежнему приходят из `ThemeManager` (фон/текст), поэтому сплэш совпадает с темой.
- **В конце переключения ядра мелькал пустой (чёрный) экран.** Экран загрузки уходил по факту появления поля ввода в DOM, а чат к этому моменту ещё не был нарисован — между снятием экрана и первой отрисовкой оставался пустой фон. Теперь `startup_ready.js` вместе с нативным сигналом готовности выставляет `window.__agyUiReady` и бросает событие `agy-ui-ready` (с причиной: `messages-rendered`, `chat-input-ready` и т.д.), а экран уходит только по нему, с паузой ~360 мс и двумя кадрами на отрисовку. Запасной путь по появлению поля ввода остался, но с той же паузой.
- **Логотип на сплэше рисовался чёрным на почти чёрном фоне.** WebView применял алгоритмическое затемнение к странице сплэша, потому что она не объявляла поддержку тёмной темы: фон `#101010` оставался, а белый логотип «инвертировался» в чёрный, и экран выглядел пустым. В HTML добавлены `<meta name="color-scheme" content="dark light">` и `color-scheme: light dark` — затемнение больше не применяется. Цвета темы продублированы ещё и инлайном в `<body style="background: …; color: …">`, так что даже при сбое CSS-переменных фон и цвет логотипа остаются верными. Проверено покадрово на холодном старте: фон `#101010`, логотип `#ffffff`.
- **Между двумя показами экрана перезапуска оставалась пустая пауза ~5 секунд.** По кадрам записи видно: наш экран исчезает, а сплэш в это время пустой. Причины две. Первая — `SplashController.dismiss()` запускает анимацию прозрачности на 280 мс; если `showLoading()` вызывался, пока она ещё шла, старый аниматор возвращал alpha к нулю уже после `setAlpha(1)`, и сплэш оставался невидимым. Теперь `setVisible()` сначала отменяет незавершённую анимацию (`animate().cancel()`), и только потом выставляет alpha. Вторая — HTML сплэша перезагружался только при `mode != 0`; теперь он перезаливается на каждый показ, так что содержимое не может «потеряться». Плюс наш экран перезапуска перенесён в самое начало `<head>` и показывается сразу при выполнении скрипта, не дожидаясь `DOMContentLoaded` (его откладывает огромный defer-бандл `main.js`): раньше экран на новой странице появлялся на ~2,8 с позже, чем мог.
- **При переключении ядра больше не выскакивает нативный сплэш.** Сплэш — только для запуска приложения; раньше он всплывал и при смене ядра (`watchCore()` вызывал `showLoading()` при каждой новой генерации) и висел 7–8 секунд до сигнала готовности UI, перекрывая наш экран. Теперь `watchCore()` по-прежнему перезагружает страницу (это нужно, чтобы интерфейс пересобрал список моделей под новый режим), но сплэш при смене не показывает: остаётся наш экран, затем короткая пауза на перезагрузку страницы и наш экран уже на новой странице. Сплэш при запуске приложения остаётся простым: логотип активного пакета, два кольца и три точки.
- **Приложение вылетало на рабочий стол при переключении ядра.** Это была ошибка в предыдущем патче сплэша: `ViewPropertyAnimator.cancel()` объявлен как `void`, а вызывался как метод, возвращающий объект, — `NoSuchMethodError` в `SplashController.setVisible()` валил процесс из `watchCore()`. Исправлено на `cancel()V`, падение воспроизведено по `logcat` и устранено.
- **Список моделей после переключения ядра должен пересобираться.** Промежуточный вариант «вообще без перезагрузки WebView» оставлял в меню стандартные модели вместе с пользовательскими и старую подпись режима в трёх точках. Перезагрузка сохранена — она и пересобирает состояние, а сглаживает переход наш экран.
- **Полоса прогресса теперь доезжает до 100%.** Добавлен `__agyLoading.complete()`: перед уходом (и перед перезагрузкой) полоса заполняется до конца, экран держится ещё ~300 мс и только потом растворяется. На новой странице прогресс продолжается с 88%, а не с нуля, поэтому не выглядит так, будто загрузка началась заново.
- **В конце загрузки в строке статуса оставался обрывок слова — одна буква «Г».** Это печатная машинка: при завершении мы останавливали её на середине последней фразы. Теперь `complete()`/`hide()` ставят законченный текст («Готово»), и обрывков больше нет.
- **Экран загрузки: пять доработок по разбору записи.** (1) Вариант анимации сохраняется в `__agyCoreRestart` и переиспользуется после перезагрузки — оформление больше не меняется посреди рестарта. (2) В вариантах `orbit` и `glow` логотип больше не перекрашивается в акцент: он остаётся светлым, акцентом красятся только свечение и орбиты. (3) Шаги останавливаются на последнем, а не перепечатываются по кругу — пропал обрывок «Г» на первой букве, когда главный поток занят гидратацией React. (4) Полоса прогресса после перезагрузки продолжается с 92% и доходит до 100%, а не откатывается назад. (5) Экран читает выбор пользователя из `localStorage["agyBrandConfig"]`: активный пак логотипа (Сова, Рысь, LSX, Угловой X) и акцентный цвет, подставляет `viewBox` из самого SVG (у паков он разный — 1026×879, 760×765, 1022×545, 852×672) и красит акцентом свечение, полосу, сканлайны, уголки рамки и курсор.
- **Советы на экране загрузки: новая подборка из 20 штук без повторов.** Вместо семи общих фраз — короткие подсказки по провайдерам, рассуждениям, `@`/`/`, кликабельным путям, субагентам, щиту, Shizuku, `pkg`, бренду и самовосстановлению. Указатель хранится в `localStorage["__agyTipIndex"]`, порядок перемешивается по Фишеру–Йетсу раз в цикл (`__agyTipOrder`), поэтому совет не повторяется, пока не пройдут все, и не идёт дважды подряд; во время одного переключения ядра совет сохраняется и после перезагрузки показывается тот же.
- **Логотип на экране загрузки появляется в первом кадре.** Контуры всех четырёх паков (Сова, Рысь, LSX, Угловой X) вшиты прямо в `agy_loading.js`, поэтому больше нет `fetch` при показе и логотип не «хлопает» в середину экрана с задержкой; сеть осталась только резервом для пака, которого в сборке нет.
- **Карточка экрана больше не «дышит».** Строка статуса и плашка совета получили фиксированную высоту (`height:22px` и `height:60px`, текст центрируется, длинный статус обрезается многоточием), поэтому смена советов и длинные названия моделей не дёргают окно каждые 2–3 секунды.
- **Совет про Ollama убран** (он вводил в заблуждение: Ollama на телефоне не запущена) — вместо него подсказка про режим планирования «/plan».
- **Иконка видео в поле ввода (`agy_media.js`):** Android WebView отдавал для локального видео битый blob (`naturalWidth === 0`), из-за чего браузер рисовал значок битой картинки, а React при перерисовках сбрасывал добавленные элементы. Теперь `agy_media.js` скрывает битый `<img>` через CSS и внедряет аккуратный бейдж `.agy-media-badge` (иконка видеокамеры + расширение `MP4`, `MOV` и др.), а `MutationObserver` непрерывно проверяет чипы и мгновенно возвращает бейдж при любых перерисовках DOM.
- **Моментальное воспроизведение видео и перемотка (`main.js`, `agy_player.js`):** Ранее открытие видео в модальном окне замирало на ~7 секунд из-за тяжеловесной сериализации в base64 data-URL. В `generated/main.js` кодирование заменено на прямой `URL.createObjectURL(new Blob([Y.content], { type: ea }))`, сократив задержку старта до <50 мс. В `agy_player.js` реализован мобильный плеер: двойной тап по левой/правой половине видео для быстрой перемотки на ±5 секунд со всплывающим бейджем, постоянная нижняя панель с кнопками −5 с и +5 с, аппаратное ускорение `fastSeek(t)` с fallback на `currentTime` и спиннер буферизации.
- **Адаптивный нативный сплэш-скрин и единый контраст (`classes.dex`, `ThemeController`):** Нативный сплэш `SplashLoadingHtml` теперь динамически адаптируется под активный пакет брендинга (Сова, Рысь, LSX, Угловой X) и акцентный цвет из «Настройки › Внешний вид» (`agyBrandConfig` в `localStorage`). Базовый URL загрузки сплэша изменён с `null` на `https://127.0.0.1:48155/`, что открыло доступ к общему хранилищу `localStorage` приложения. Фон в `ThemeController` выровнен с `-0xefeff0` (`#101010`) на `-0xf4f1e9` (`#0b0e17`), точно соответствуя CSS-токену `--bg-main` и устраняя скачок контраста между нативным сплэшем и веб-интерфейсом.
- **Кликабельные пути: гарантированное открытие папки в DocumentsUI и установка APK (`agy_paths.js`, `main.js`, `AgyTools`):** Карточка по тапу на путь к файлу полностью исправлена:
  1. *Перехват ссылок и кнопок-пилюль в чате:* Ссылки на файлы в чате рендерятся React-компонентом как кнопки `<button data-uri="..." class="inline-pill">`, а не ссылки `<a>`. В `agy_paths.js` добавлен глубокий поиск по `data-uri`, `data-file-uri`, `data-path`, `.inline-pill` и `.context-scope-mention`, очистка URL-фрагментов (`#L1-L10`) и ранний перехват событий в фазе capture (`pointerdown`, `touchstart`, `click`, `pointerup`), предотвращающий срабатывание встроенного просмотрщика IDE.
  2. *Защита от всплытия окна артефактов в ядре:* В `generated/main.js` (функции `mY`, `Fcc`, `Gcc`) интегрирован прямой хук `window.__agyPaths.handleFileUri`. При попытке открытия любого файла на накопителе (`/storage/`, `/sdcard/`) или APK-файла вызов мгновенно перехватывается и направляется в системную карточку Leostryx, гарантируя, что внутреннее окно артефактов/файлов не откроется.
  3. *Нативные действия:* Кнопка «Открыть папку» открывает DocumentsUI сразу в нужном каталоге (устранён `SecurityException` из-за `FLAG_GRANT_READ_URI_PERMISSION`, флаг заменён на чистый `0x10000000` / `FLAG_ACTIVITY_NEW_TASK` с прямой поддержкой `am start`). Кнопка «Установить APK» снабжена `ClipData` и открытием папки с файлом. Полная поддержка путей с пробелами, ссылок `file://` и симлинков (`/sdcard/`).
- **Поле выбора оттенка в «Настройки › Оформление» было пустым и прозрачным (`main.js`, `agy_ru.css`):** Всплывающее окно выбора цвета темы отображалось без 2D-градиента насыщенности и яркости, а само окно было полупрозрачным и накладывалось на текст под ним. Причина: дочерние слои градиента в `Arc` использовали неподдерживаемый синтаксис Tailwind v4 `--tw-gradient-stops: var(...)` с 4 аргументами, который Chromium считает невалидным и отбрасывает, а глобальное правило для карточек в `agy_ru.css` затирало фон попапа прозрачным. Градиенты в `main.js` переведены на чистые инлайн-стили `linear-gradient(to right, #ffffff, rgba(255,255,255,0))` и `linear-gradient(to bottom, transparent, #000000)`, а в `agy_ru.css` и контейнер `i_` добавлен непрозрачный фон `var(--card, #1e1e20)` с тенями и скруглением.
- **Устранено просачивание акцентного цвета при выключенной опции «Перекрашивать логотипы и значки» (`agy_loading.js`, `SplashLoadingHtml`, `BrandHelper`):** При снятой галочке перекрашивания (`recolorLogo: false`) выбранный в палитре цвет (`#a3e635`) ошибочно просачивался на сплэш-скрин и экран загрузки. Исправлено на двух уровнях:
  1. *Нативный сплэш-скрин (`SplashLoadingHtml`, `BrandHelper`):* в Java метод `active_accent()` теперь возвращает `var(--fg)` вместо цвета палитры при `recolorLogo == false`, а `active_logo_markup()` отображает оригинальный авторский логотип в полноцветном PNG (через Base64: Волк, Медведь, Рысь, Сова). В инлайн-скрипте сплэша устранено безусловное выставление `--accent` и подмена разметки монохромным SVG. Вращающиеся кольца и точки окрашиваются в нейтральный цвет текста темы (`var(--fg)`), а логотип сохраняет аутентичные цвета автора без посторонних оттенков.
  2. *Экран перезапуска ядра (`agy_loading.js`):* в `applyAccent()` устранена ошибка `(themeAccent || color)`, приводившая к подстановке неактивного цвета бренда при пустом акценте темы. Полоса прогресса (`.loading-bar`), рамка блока советов и проценты теперь строго следуют первичному цвету темы оформления (`--primary`).
- **Замена иконки пятилистника в меню трёх точек (`agy_providers.js`):** Рядом со строкой переключения ядра «Пользовательские» отображалась иконка `hub` (неуместный пятилистник/граф, выбивавшийся из общего дизайна). Иконка заменена на геометрический символ `tune` (ползунки/настройки), идеально гармонирующий с остальными иконками контекстного меню (`edit`, `download`, `keep`, `archive`).
- **Устранено дублирование текста и потеря вложений при смене ядра (`agy_ru.js`, `agy_providers.js`):** При смене ядра провайдера в поле ввода добавлялся дубликат уже набранного текста, а прикреплённые файлы могли слетать из-за преждевременной очистки хранилища таймером `watchConsumed()`. В `agy_ru.js` добавлена строгая проверка текущего содержимого редактора перед вставкой (если текст уже присутствует, повторная вставка отменяется), таймер очистки `watchConsumed()` блокируется во время активного рестарта ядра, а `__agyToggleProviders` гарантированно сохраняет все находящиеся в очереди файлы перед перезагрузкой.
- **Квадратная форма всех вложений в поле ввода (`agy_media.js`, `agy_ru.css`):** Фотографии прикреплялись аккуратными квадратами (96×96 px), тогда как видеофайлы (MP4, MOV и др.) и документы отображались в виде сплюснутых горизонтальных прямоугольников высотой 56 px с мелкой иконкой. Для селектора `[data-testid="input-attachment"]` и его содержимого принудительно зафиксированы квадратные пропорции `width: 96px; height: 96px; aspect-ratio: 1 / 1`. Верхняя часть плитки (превью фото, бейдж видео `.agy-media-badge` или иконка документа) выровнена точно на 72 px, а нижняя полоса удаления — на 24 px (72 + 24 = 96 px). Иконка камеры в медиа-бейдже увеличена с 15×15 до 24×24 px с жирным бейджем формата, а текстовые иконки документов отцентрированы вертикально. Теперь абсолютно любые вложения прикрепляются эстетичными одинаковыми квадратами.
- **Иконка уведомлений в статус-баре Android адаптируется под выбранный бренд (`BrandHelper`, `ForegroundNotification`, `AgyShade`, `NotificationHandler`):** Ранее при переключении бренда (Сова, Рысь, Волк, Медведь) значок в системных уведомлениях оставался Совой, так как код статически запрашивал один и тот же drawable `ic_notification`. Создан нативный класс `BrandHelper`, считывающий активный пак из `config.json` и устанавливающий соответствующий значок (`web/brand/<pack>/ic_notification.png`, масштабируемый с билинейной фильтрацией до безопасных 96×96 px через `Icon.createWithBitmap`, предотвращая переполнение буфера Binder) для службы переднего плана `ForegroundNotification`, чат-уведомлений `AgyShade` и пушей `NotificationHandler`. В `agy_tools.sh` добавлено автоматическое копирование `current_notification.png` при переключении пака.
- **Динамический сплэш-скрин на холодном старте (`SplashLoadingHtml` в `classes.dex`):** Ранее на холодном запуске всегда отображалась Рысь (`02_lynx`), а переключение логотипов блокировалось синтаксической ошибкой кавычек в JS (внутри словаря `SVGS` двойные кавычки атрибутов SVG ломали строку). Ошибка в разделителях JS исправлена с использованием одинарных кавычек `'...'`. Кроме того, в `SplashLoadingHtml` добавлено прямое считывание активного пака, акцентного цвета и параметра `recolorLogo` из `config.json` в Java перед генерацией HTML (`active_vb()`, `active_in()`, `active_accent()`, `active_logo_color()`): выбранный логотип (Сова, Рысь, Волк, Медведь) и корректные цвета темы отображаются мгновенно в первом же кадре без задержек и захардкоженных значений.
- **Приложение падало на запуске: `NoSuchMethodError: active_accent` в сплэше.** Промежуточный dex ссылался на хелперы `active_accent()/active_logo_color()/active_vb()/active_in()`, но сами методы не были вшиты — падение происходило в `SplashController.loadInitial → SplashLoadingHtml.getLoadingHtml` при каждом старте. Методы добавлены: они выбирают `viewBox`/контуры активного пака (`01_owl/02_lynx/03_lsx/04_angular_x`), акцент и цвет логотипа из `BrandHelper` (который читает `web/brand/config.json`, в т.ч. из распакованного `/data/user/0/.../files/web/brand/`). Сверил все `invoke-static` по этому классу — пропусков больше нет; проверено холодным стартом: приложение живо, новых `FATAL` в `logcat` нет, сплэш рисует логотип выбранного пака.
- **Исправлена чрезмерная прозрачность у двух выпадающих списков в Настройки › Общие (`agy_ru.css`, `agy_ru.js`):** Выпадающие списки «Профиль безопасности» и «Политика выполнения JavaScript в браузере» имели полностью прозрачный фон — текст страницы под ними сливался с пунктами меню и был нечитаем. Добавлены CSS `:has()` правила с плотным стеклом `--agy-glass-surface-dense` (альфа 0.96 тёмная / 0.95 светлая) и JS-детекция по наличию субтитров у пунктов (`described`), не зависящая от `aria-labelledby` триггера (который терялся при React-ререндерах). Фирменная прозрачность «жидкого стекла» Leostryx сохранена, но текст под списком больше не просвечивает.
- **Экран перезапуска ядра: полноэкранный режим по ширине и высоте, читаемость подсказок и стабильный цвет (`agy_loading.js`):**
  1. *Ширина и высота карточки:* Карточка расширена на весь экран смартфона по ширине и по высоте (`width: calc(100vw - 8px); height: calc(100dvh - 12px)` на мобильных экранах, `min(840px, calc(100dvh - 16px))` на больших дисплеях), устранены пустые чёрные полосы сверху и снизу. Сцена логотипа плавно масштабируется (`flex: 1 1 auto`), а блок советов расширен до 180px со свободным многострочным текстом без обрезки.
  2. *Выравнивание строки прогресса:* Проценты зафиксированы слева (`flex: 0 0 auto`), а текст цели переключения переведён на свободный перенос строк (`word-break: break-word`, `line-height: 1.35`) вместо обрезки многоточием, устранив пустоту слева.
  3. *Устранение скачков цвета полосы:* Добавлена синхронная предзагрузка параметров бренда `initBrandSync()`, контуры логотипа подставляются в кадре 0, а в `captureTheme()` зафиксирован цвет темы (`--primary` / `--accent`), предотвращая сброс полосы прогресса на дефолтный синий при перезагрузке WebView.
- **Полная локализация системного баннера ошибки агента в чате (`main.js`, `agy_i18n.js`):** Ранее блок «Агент остановлен из-за ошибки» содержал непереведённый английский текст («You can prompt the model to try again or start a new conversation if the error persists. See our troubleshooting guide for more help.»). Сообщение полностью переведено на русский язык на уровне бандла и словаря i18n («Вы можете попросить модель повторить попытку или начать новый диалог, если ошибка сохраняется. Руководство по устранению неполадок для решения проблемы.»).
- **Автоматический сторож от утечек памяти Shizuku (`agy-clean-shizuku`):** В системный overlay окружения (`$PREFIX/bin/agy-clean-shizuku`) добавлен автоматический клинер зависших процессов `dsh.android.client:shizuku`. Скрипт анализирует время жизни процессов и принудительно зачищает старые orphaned-процессы Shizuku от неактивных приложений, предотвращая переполнение оперативной памяти и zRAM (swap). Задача интегрирована в фоновый планировщик `agy-daemon` с ежечасным запуском.
- **Иконка видео в истории сообщений чата (`agy_media.js`, `agy_ru.css`):** Исправлено исчезновение иконки видео после отправки сообщения в чат. Ранее `agy_media.js` декорировал только поле ввода (`[data-testid="input-attachment"]`), а в истории сообщений чата Android WebView пытался отобразить медиа-URL видео через тег `<img>`, вызывая ошибку декодирования и отображая битую картинку с текстом «User uploaded media». В `agy_media.js` и `agy_ru.css` добавлено гарантированное скрытие невалидного `<img>` и отрисовка аккуратного брендированного медиа-бейджа 64×64 с иконкой видеокамеры и форматом (MP4, MOV, WEBM и др.). Клик по бейджу в сообщении бесшовно открывает полноэкранный видеоплеер Leostryx.
- **Брендинг в системных уведомлениях (`executor.py`, `agy-notify`, `agy-daemon`):** В системных уведомлениях фонового демона заголовок изменён с «Демон Antigravity» на «Демон Leostryx» (в том числе при выполнении задач «Выполняется задача: ...»). В `agy-notify` значение заголовка по умолчанию переведено на `Leostryx`, а в `agy-daemon` обновлены текстовые заголовки и справка параметров CLI.
- **Версия 3.1.12** (`versionCode` 38) в манифесте.
<!-- /RU -->

<!-- EN -->
- **New Brand Logo Packs: "Wolf" (03_lsx) and "Bear" (04_angular_x).** Completely replaced the previous LSX monogram and Angular X with geometric polygonal animal heads:
  - Vectorized into crisp multi-color SVGs (`03_lsx.svg`, `04_angular_x.svg`) and monochrome silhouettes (`03_lsx-mono.svg`, `04_angular_x-mono.svg`) for accent tinting.
  - Full suite of Android PNG drawables and launcher mipmaps generated across all display densities (`mdpi` through `xxxhdpi`).
  - Settings › Appearance › Customization screen updated: packs renamed to "Wolf" and "Bear", with real-time SVG previews adapting to the active accent color.
  - Google Account Sign-In screen (`main.js`, `brand_logo.js`): animated logo and glow seamlessly adapt across all 4 packs with theme colors.
  - Core Restart Loading Menu (`agy_loading.js`): all 4 packs supported in both multi-color and monochrome modes. When logo recoloring is disabled, the logo displays its original multi-color artwork and adapts cleanly to light/dark themes; when enabled, it tints gracefully in the chosen accent.
- **Clickable paths: reliable DocumentsUI directory launch and APK installation (`agy_paths.js`, `main.js`, `AgyTools`):** The path sheet action buttons and tap detection have been completely reworked:
  1. *Pill button and link interception in chat:* Markdown file links in chat are rendered by React components as `<button data-uri="..." class="inline-pill">`, not `<a>` tags. In `agy_paths.js`, comprehensive extraction was added for `data-uri`, `data-file-uri`, `data-path`, `.inline-pill`, and `.context-scope-mention`, stripping URL fragments (`#L1-L10`) and capturing events early (`pointerdown`, `touchstart`, `click`, `pointerup`) to prevent the built-in IDE previewer from triggering.
  2. *Artifact window suppression hook:* In `generated/main.js` (`mY`, `Fcc`, `Gcc`), a direct hook `window.__agyPaths.handleFileUri` was introduced. When opening any storage file (`/storage/`, `/sdcard/`) or APK, navigation is intercepted and routed to the Leostryx card, guaranteeing the internal artifact/file viewer panel never opens.
  3. *Native actions:* "Open folder" launches DocumentsUI directly at the target directory (resolved `SecurityException` by replacing `FLAG_GRANT_READ_URI_PERMISSION` with pure `0x10000000` / `FLAG_ACTIVITY_NEW_TASK` with direct `am start` dispatch). "Install APK" adds proper `ClipData` forwarding and folder display. Full support for spaces, `file://` URIs, and symlinks (`/sdcard/).`
- **Typed text disappeared when switching the core.** Same root cause — a full WebView reload. `__agyToggleProviders()` saves the draft to `localStorage["__agyDraftRestore"]`; `restoreDraftAfterRestart()` in `agy_ru.js` polls for the editor and re-inserts the text. The lifetime was raised from 60 to 180 seconds (the core restart plus page load did not always fit into a minute), and the insertion now verifies the result and retries if the app wiped the composer while hydrating the session.
- **The "switch core" item in the three-dot menu made the dropdown too wide.** Labels `"Ядро: Сторонние провайдеры (нажмите для Google Gemini)"` and `"Ядро: Google Gemini (нажмите для сторонних провайдеров)"` (45–55 characters) stretched the list. `__agyProviderTooltip()` now returns short strings `"Провайдеры"` / `"Google Gemini"`.
- **A custom provider's model name consumed the full footer width and hid the subagents button.** Strings like `deepseek/deepseek-v4.1-flash-1017` expanded the model-selector button. A CSS rule `[data-testid="model-selector-trigger"] > span:first-child { max-width: 130px }` clips long names with `…`.
- **Attached files disappeared when switching the core.** `File` objects live only in the tab's memory and cannot survive a reload at all. Files picked in the composer are now stored in IndexedDB (`agyComposerRestore`) right away: after the core returns, `agy_ru.js` feeds them back into the composer's regular `<input type="file">`, and the app uploads them as normal attachments. The copy is dropped once the attachments leave the composer (sent or removed), so the next switch does not resurrect an already sent file.
- **The subagents button never appeared — a 3.1.9 regression.** In 3.1.9 the strings of the fourth block in `agy_ru.js` were switched to the `T(...)` localiser, but `T` is defined only in the file's first block: each block has its own scope. Initialisation threw `ReferenceError: T is not defined`, so everything below it in that block never ran — `attachSubagentButton()`, the `setInterval`, the `MutationObserver`, background work keeping and draft restore. The button was never in the DOM at all, which is why a tap on the empty spot fell through to the editor and opened the keyboard. A local `T` now takes the shared localiser from `window.__agyT`.
- **The three-dot menu item read "dns Провайдеры".** The name `dns` is not in the bundled Material Symbols set (234 glyphs), and the icon component renders the raw name as text on a miss. The icon is now `hub`, the label "Пользовательские" / "Custom".
- **The app would not start: `runtime integrity check failed: hash mismatch for seed/AGENTS.md`.** `assets/runtime/manifest.json` — the sha256 table the core checks `files/runtime` against before starting — was still the one generated on 22 October: `seed/AGENTS.md` was rewritten on 15 November (the `AGY-LANG` and `AGY-BUILD-VERSION` blocks) but the hash in the table was never recomputed, so startup failed on `expected=c93c8342… actual=8dd3f990…`. A generator, `tools/gen_runtime_manifest.py`, now recomputes the table from the real files (for bypass it accounts for the patched `bin/liblanguage_server.so`), with `--check` for verification only, and `rebuild.py` runs it before packing each variant, so editing any runtime file can no longer leave the table stale. The previously unlisted `bin/rish_shizuku.dex` is covered now too, and `overlaySha256` in `assets/env/manifest.json` was recomputed: after the `etc/antigravity/AGENTS.md` edit the token stayed the same, so the device would not have re-copied the updated rules into `$PREFIX`.
- **The keyboard opened and closed on its own as soon as you tapped the input box.** A regression from this same build: the subagents button was inserted into the composer footer — a React container — on a 400 ms timer and on every DOM mutation, without the "editor is focused" guard (the previous commit had it, and with it went `preventDefault` on the button itself). Each insertion made React rebuild the input row, the `contenteditable` was re-created, focus dropped, Android closed the keyboard — and the cycle repeated. The footer is now left alone while the editor is focused (`agy_ru.js` and `agy_shield.js`), the buttons come back right on `focusout`, and `preventDefault` is restored. The stray `guard = {...}` in `removeChip` and in the `visibilitychange` handler is gone as well: the variable was never declared, so under `"use strict"` it threw `ReferenceError`, which broke mention-chip removal.
- **Switching the core showed "Leostryx failed to start" with a mandatory Retry, and the draft landed in the Projects composer.** `restartCore()` reloads the whole WebView (`MainActivity.watchCore()` → `AppLoader.load()` → `loadDataWithBaseURL`), and the page pulls its scripts from the core itself. Any missing path is answered by the core not with 404 but with `200 text/html` carrying `index.html`, so a script that is not on disk at that moment dies with `Uncaught SyntaxError: Unexpected token '<'`; eight seconds later `startup_ready.js` calls `Android.onUiError(...)`. Now a startup error makes the page reload itself (up to two attempts, the counter resets on success), and the fatal screen stays only for the case where that did not help. The `__agyNavRestore` record is no longer deleted on the first load — it lives for 5 minutes and is cleared once the route has really rendered, so both after the automatic reload and after a manual Retry the user returns to the same chat; the draft and attachments are restored only on their own route (never on the Projects screen).
- **"About" and the update check reported 3.1.11.** The 3.1.12 build bumped the manifest and the cache-busters, but the strings in `agy_tools.js` (`appVer` and `CURRENT_VERSION`) stayed at 3.1.11: the app considered itself the previous version and could offer an update to itself. Both now say 3.1.12.
- **Switching the core could leave an empty (black) window.** The native side reloads the WebView (`MainActivity.watchCore()` → `AppLoader.load()`), and if the page came up but React rendered nothing, `startup_ready.js` still signalled "UI ready" after 8 seconds — the splash was dismissed by the watchdog and the window stayed empty with not a single error logged. `agy_providers.js` now marks such a reload with the `__agyCoreRestart` flag, and on that flag `startup_ready.js` waits 12 seconds and reloads the page up to three times before showing the error screen. The error screen now carries `BOOT_DIAG` (document state, whether `#root` exists, page URL, the first failed resource, the first error) in a form the native redactor does not strip, so the exact file that came back as HTML is visible. `<script>`/`<link>` load failures are captured too (capture phase); previously they never reached the list at all.
- **The real cause of the empty screen after a core switch was relative page paths.** The WebView log showed `Unexpected token '<'` coming from `https://127.0.0.1:48155/c/generated/boot/custom-elements-guard.js?v=3.1.0`. The inline route-restore script runs `history.replaceState` to the saved path `/c/<uuid>/section/outside-of-project/tab/artifact?file=…` before the router mounts, and from then on relative `./generated/…` URLs resolve against that path. The core answers an unknown path not with 404 but with `200 text/html` carrying `index.html`, so every script on the page failed and the window stayed empty (black). A `<base href="/">` is now inserted into `<head>` before the URL is replaced, so scripts and other resources always load from the core root while the route is still restored. This also explains why the screen was black again after a relaunch: the route record lived for 5 minutes and every launch went back to the deep path.
- **Toasts during a core switch are replaced by a full-screen loading screen.** The new `agy_loading.js` module: a dark “terminal” screen in the app's style (monospace, scanlines, purple-cyan glow, corner brackets), an animated core (hexagon, two rotating rings, pulse), a typing status line ("Stopping the core → Re-reading configuration → Starting the service → Checking 127.0.0.1:48155 → Restoring the chat"), a striped progress bar with a percentage, a target line ("Switching to your models" / "Switching to built-in Google Gemini models") and rotating tips in the spirit of Fallout loading screens. After the WebView reloads the screen comes back as "Restoring the chat" and fades out once the composer is rendered; a 25 s stuck-guard and `prefers-reduced-motion` are handled. The "core is restarting…" toasts are gone, and `applyRestart()` now shows the screen first and stops the core 360 ms later so the animation has time to paint. Both new elements (the screen and the path card) are styled from the app's theme tokens (`--background`, `--foreground`, `--primary`, `--card`, `--border`, `--muted-foreground`, `--font-family`), which the app swaps on `documentElement` for light, dark and custom themes. The screen background equals `var(--background)` — the same colour the native splash uses — so the WebView reloads no longer flash a black frame: the screen, the splash and the next screen share one background. The native splash itself now matches: `SplashLoadingHtml` draws the same glyph (hexagon, two rotating rings, a pulsing dot and three loading dots) in theme colours, and the splash WebView is no longer transparent — its background comes from `ThemeManager.getBackgroundHex()` with a fallback. The whole path "screen → splash → screen" now changes only the animation, not the background.
- **File paths in chat are clickable — open the folder or install the APK right away.** Clicking a path such as `/sdcard/…` (in plain text or inside `code`) opens a card with the path and the actions "Open folder", "Install APK" (for `.apk`) and "Copy". The React DOM is not touched: the path is found by click coordinates via `caretRangeFromPoint`, so no nodes are wrapped or re-rendered. "Open folder" calls the new native `AgyTools.openPath(String)` bridge, which walks up to an existing directory and opens DocumentsUI right there (`content://com.android.externalstorage.documents/document/primary%3A…`, type `vnd.android.document/directory`); "Install APK" reuses the existing `AgyTools.installApk(String)`. The system Back closes the card first.
- **The restart screen now shows the app's real logo, and there are six animations.** The logo comes from the active branding pack: `agy_loading.js` reads `brand/config.json`, loads that pack's mono version (`01_owl`, `02_lynx`, `03_lsx`, `04_angular_x`) and injects it into the screen. The mono logo is drawn with `fill="currentColor"`, so it is tinted by theme tokens automatically: some variants use the text colour, others use the selected accent (`--primary`), which keeps light, dark and custom themes consistent with any accent colour. Every next core restart picks the next variant in a loop — `pulse` (breathing and glow), `orbit` (rotating dashed rings), `rise` (rise and fade in), `scan` (a light band sweeping the logo), `rings` (expanding rings) and `glow` (accent-coloured pulsing glow). Until the logo is fetched, a hexagon placeholder is shown so the screen never flashes empty; `prefers-reduced-motion` still disables the animations.
- **The native cold-start splash now shows the app logo too.** Previously launch showed the hexagon placeholder (the splash is a separate WebView with static HTML), so a cold start and the restart screen looked different. `SplashLoadingHtml` now embeds the mono logo of the active branding pack (the same one `agy_loading.js` uses): the logo in the theme colour, two rotating rings around it, three loading dots below, and `prefers-reduced-motion` is honoured. Colours still come from `ThemeManager` (background/foreground), so the splash matches the theme.
- **An empty (black) frame flashed at the end of a core switch.** The loading screen used to leave as soon as the input field appeared in the DOM, while the chat itself was not painted yet — an empty background showed between the screen going away and the first paint. `startup_ready.js` now sets `window.__agyUiReady` and fires an `agy-ui-ready` event alongside the native ready signal (with the reason: `messages-rendered`, `chat-input-ready`, etc.), and the screen leaves only on that signal, after a ~360 ms pause and two animation frames. The composer-detection fallback remains, with the same pause.
- **The splash logo was drawn black on a near-black background.** The WebView applied algorithmic darkening to the splash page because it did not declare dark-theme support: the `#101010` background stayed, while the white logo was "inverted" to black, so the screen looked empty. The HTML now declares `<meta name="color-scheme" content="dark light">` plus `color-scheme: light dark`, which disables the darkening. Theme colours are also duplicated inline on `<body style="background: …; color: …">`, so the background and logo colour stay correct even if the CSS variables fail. Verified frame by frame on a cold start: background `#101010`, logo `#ffffff`.
- **An empty ~5-second pause remained between the two restart screens.** The screen recording's frames show our screen disappearing while the native splash was empty. There were two causes. First, `SplashController.dismiss()` starts a 280 ms alpha animation; when `showLoading()` ran while it was still going, the old animator pulled alpha back to zero after `setAlpha(1)`, leaving the splash invisible. `setVisible()` now cancels the pending animation (`animate().cancel()`) before setting alpha. Second, the splash HTML was reloaded only when `mode != 0`; it is now reloaded on every show, so the content cannot be lost. In addition, our restart screen moved to the very top of `<head>` and appears as soon as the script runs, without waiting for `DOMContentLoaded` (which the huge deferred `main.js` bundle postpones): previously the screen on the new page appeared ~2.8 s later than possible.
- **The native splash no longer pops up during a core switch.** The splash exists for app launch only; it used to be shown on a core switch too (`watchCore()` called `showLoading()` for every new generation) and stayed for 7–8 seconds until the UI-ready signal, covering our screen. `watchCore()` still reloads the page (needed so the UI rebuilds the model list for the new mode) but no longer shows the splash: our screen stays, then a short page-reload pause, then our screen on the new page. The launch splash stays simple: the active pack's logo, two rings and three dots.
- **The app was thrown to the home screen during a core switch.** This was a bug in the previous splash patch: `ViewPropertyAnimator.cancel()` is declared `void` but was called as a method returning an object, so `NoSuchMethodError` in `SplashController.setVisible()` crashed the process from `watchCore()`. Fixed to `cancel()V`; the crash was reproduced from `logcat` and eliminated.
- **The model list has to be rebuilt after a core switch.** The intermediate "no WebView reload at all" attempt left the built-in models in the menu next to the custom ones and kept the old mode label in the three-dot menu. The reload is kept — it is what rebuilds the state — and our screen smooths the transition.
- **The progress bar now fills to 100%.** Added `__agyLoading.complete()`: before the screen leaves (and before the reload) the bar fills to the end, the screen stays for another ~300 ms and only then fades out. On the new page the progress continues from 88% instead of restarting at zero, so it does not look like the load started over.
- **A single letter ("Г") was left in the status line at the end of loading.** That was the typewriter effect: on completion we stopped it mid-phrase. `complete()`/`hide()` now set a complete status ("Готово" / "Done"), so no truncated words remain.
- **Loading screen: five fixes from the frame analysis.** (1) The animation variant is stored in `__agyCoreRestart` and reused after the reload, so the look no longer changes mid-restart. (2) In the `orbit` and `glow` variants the logo is no longer recoloured with the accent: it stays bright, and the accent only paints the glow and the orbits. (3) Steps stop at the last one instead of retyping in a loop — the truncated "Г" letter is gone (it happened when the main thread was busy with React hydration). (4) After the reload the progress bar continues from 92% up to 100% instead of rolling back. (5) The screen reads the user's choice from `localStorage["agyBrandConfig"]`: the active logo pack (Owl, Lynx, LSX, Angular X) and the accent colour, takes the `viewBox` from the SVG itself (each pack has its own — 1026×879, 760×765, 1022×545, 852×672) and paints the glow, bar, scanlines, frame corners and cursor with the accent.
- **Loading-screen tips: a new set of 20 with no repeats.** Instead of seven generic lines — short hints about providers, reasoning, `@`/`/`, clickable paths, subagents, the shield, Shizuku, `pkg`, branding and self-recovery. The pointer lives in `localStorage["__agyTipIndex"]`, the order is reshuffled (Fisher–Yates) once per cycle (`__agyTipOrder`), so a tip never repeats until all are shown and never appears twice in a row; during one core switch the tip is saved and the same one is shown after the reload.
- **The loading-screen logo now appears in the first frame.** The outlines of all four packs (Owl, Lynx, LSX, Angular X) are embedded in `agy_loading.js`, so there is no `fetch` when showing it and the logo no longer "pops" into the middle of the screen with a delay; the network remains a fallback only for a pack that is not in the build.
- **The card no longer "breathes".** The status line and the tip block got fixed heights (`height:22px` and `height:60px`, text centred, long status truncated with an ellipsis), so changing tips and long model names no longer jolt the window every 2–3 seconds.
- **The Ollama tip was removed** (it was misleading: Ollama is not running on the phone) — replaced with a hint about the “/plan” planning mode.
- **Video icon in composer (`agy_media.js`):** Android WebView handed a broken blob for local videos (`naturalWidth === 0`), causing a broken-image placeholder, and React re-renders wiped injected nodes. `agy_media.js` now hides the broken `<img>` via CSS and injects a clean `.agy-media-badge` (video camera icon + format label like `MP4`, `MOV`), tracking DOM mutations to instantly restore the badge upon re-renders.
- **Instant video playback & touch seek (`main.js`, `agy_player.js`):** Previously, opening a video stalled for ~7 seconds due to heavy base64 data URL serialization. In `generated/main.js`, this was replaced with `URL.createObjectURL(new Blob([Y.content], { type: ea }))`, cutting playback delay to <50 ms. `agy_player.js` implements a mobile-first player experience: double-tap on the left/right halves (±5s) with floating feedback badges, persistent bottom bar with −5s and +5s buttons, hardware-accelerated `fastSeek(t)` with fallback, and a buffering spinner.
- **Adaptive native splash screen & contrast alignment (`classes.dex`, `ThemeController`):** The native `SplashLoadingHtml` splash screen now dynamically adapts to the selected branding pack (Owl, Lynx, LSX, Angular X) and accent color from Settings › Appearance (`agyBrandConfig` in `localStorage`). The splash base URL was switched from `null` to `https://127.0.0.1:48155/`, granting direct access to the app's `localStorage`. In `ThemeController`, the background color was aligned from `-0xefeff0` (`#101010`) to `-0xf4f1e9` (`#0b0e17`), matching the `--bg-main` theme token and eliminating contrast shifts between the native splash and the web UI.
- **Draft line breaks & attachment persistence on core switch (`agy_providers.js`, `agy_ru.js`):** Switching provider cores stripped line breaks (`\n`) from the input draft because Lexical contenteditable was read via `textContent`. Reading now uses `innerText` and insertion simulates a `ClipboardEvent("paste")` via `DataTransfer`, preserving paragraph structure and newlines. Attachments are accumulated in IndexedDB via `appendFiles()` instead of overwriting, preserving all attached files across sequential additions and core reboots.
- **Smooth core restart overlay (`agy_loading.js`):** Fixed status text clipping under the logo ("ОСТАНАВЛИ..."); statuses were shortened to concise phrases ("Stopping the core", "Reading configuration", etc.) with fixed font and container heights (24px, 12px sans-serif). Eliminated the typewriter effect freeze on "Г ▮" during React hydration (now updates DOM directly). Frame height is locked to 410px and the tip box is clamped to 2 lines (64px), preventing layout jumping. Progress bar is strictly monotonic: Phase 1 runs 0% to 60%, state is preserved across reloads, Phase 2 resumes from 60% to 98%, and completes at 100% — never rolling back (e.g. to 82%). Overlay background is aligned to `#0b0e17`.
- **Brand logo on animated splash screen (`classes.dex`):** The animated splash screen displayed spinning rings and pulsing dots, but the selected brand logo in the center was missing. This occurred because inserting SVG with `ns0:path` XML namespace prefixes directly via `.innerHTML` on `<svg>` failed to construct valid SVG DOM elements in WebView. In `SplashLoadingHtml.smali`, `ns0:` prefixes were removed in favor of standard `<path>` tags, the logo was wrapped in a `.logo-wrap` (116×116 px) container with full dynamic `<svg class="logo" viewBox="...">` DOM reconstruction, and the pack and accent color dynamically bind to `localStorage["agyBrandConfig"]` (defaulting to `02_lynx` and `#a3e635`). The active brand logo (Owl, Lynx, LSX, Angular X) now reliably renders and pulses in the center in the chosen accent color.
- **Color shade picker in Settings › Appearance was empty and transparent (`main.js`, `agy_ru.css`):** The theme color picker popover was missing its 2D saturation/value gradient field, and the popover background was semi-transparent, showing underlying text. The gradient child layers used an invalid Tailwind v4 `--tw-gradient-stops: var(...)` syntax with 4 arguments which Chromium rejects, while glass rules in `agy_ru.css` wiped unstyled popup backgrounds to transparent. Gradients in `main.js` were replaced with explicit inline `linear-gradient(to right, #ffffff, rgba(255,255,255,0))` and `linear-gradient(to bottom, transparent, #000000)` styles, and `agy_ru.css` plus the `i_` container now enforce an opaque card background `var(--card, #1e1e20)` with borders and shadow.
- **Eliminated accent color leakage when "Recolor logos and icons" is disabled (`agy_loading.js`, `SplashLoadingHtml`, `BrandHelper`):** When the recolor toggle was unchecked (`recolorLogo: false`), the selected palette color (`#a3e635`) was leaking into the splash screen and loading screen. Fixed across two layers:
  1. *Native splash screen (`SplashLoadingHtml`, `BrandHelper`):* Java's `active_accent()` now returns `var(--fg)` instead of the palette color when `recolorLogo == false`, and `active_logo_markup()` renders the crisp author logo in full-color PNG via Base64 (Wolf, Bear, Lynx, Owl). Embedded JavaScript in the splash no longer unconditionally forces `--accent` or overwrites the DOM with monochrome SVG. Rings and dots are colored in the neutral theme foreground (`var(--fg)`), and the logo preserves its authentic author colors.
  2. *Core restart overlay (`agy_loading.js`):* fixed a fallback bug in `applyAccent()` where `(themeAccent || color)` erroneously picked up the inactive brand color when no custom theme accent was set. The progress bar (`.loading-bar`), tip box border, and percentage indicators now strictly follow the theme's primary color (`--primary`) without any green tint leakage.
- **Replaced 5-leaf petal icon in three-dot menu with `tune` (`agy_providers.js`):** The custom provider toggle item used the `hub` icon (an out-of-place 5-leaf graph node glyph). It has been replaced with the clean geometric `tune` (sliders/settings) symbol from the bundled Material Symbols set, matching the visual style of neighboring menu actions (`edit`, `download`, `keep`, `archive`).
- **Fixed draft duplication and attachment loss on provider switch (`agy_ru.js`, `agy_providers.js`):** Switching provider cores duplicated draft text in the composer and could cause attached files to disappear due to premature cleanup by `watchConsumed()`. `agy_ru.js` now verifies existing editor text prior to draft restoration (aborting duplicate insertion if the text is already present), suppresses `watchConsumed()` drops while a core restart is active, and `__agyToggleProviders` ensures all pending composer attachments are stored before triggering a restart.
- **Square shape for all composer attachments (`agy_media.js`, `agy_ru.css`):** Photo attachments were displayed as 96×96 px squares, whereas video files (MP4, MOV, etc.) and documents appeared as flattened horizontal rectangles (56 px tall) with small badges. Sizing has been strictly unified via `[data-testid="input-attachment"]` with `width: 96px; height: 96px; aspect-ratio: 1 / 1`. The top element (image preview, `.agy-media-badge`, or document icon container) is locked to 72 px, and the bottom remove button strip is locked to 24 px (72 + 24 = 96 px). The camera icon inside `.agy-media-badge` has been enlarged from 15×15 to 24×24 px with bold format text, and document icon containers are vertically centered. All attachment tiles now render as uniform, elegant squares.
- **Android status bar notification icon dynamically adapts to selected brand (`BrandHelper`, `ForegroundNotification`, `AgyShade`, `NotificationHandler`):** Previously, changing the active brand pack (Owl, Lynx, Wolf, Bear) did not update the notification icon, leaving it stuck on Owl because the notification builders statically queried the single drawable `ic_notification`. A new native class `BrandHelper` reads the active pack from `config.json` and loads the corresponding raster icon (`web/brand/<pack>/ic_notification.png`, safely scaled down with bilinear filtering to 96×96 px via `Icon.createWithBitmap` to avoid Binder transaction buffer limits) into `ForegroundNotification`, `AgyShade` chat notifications, and `NotificationHandler` alerts. In `agy_tools.sh`, `current_notification.png` is now automatically copied upon pack switching.
- **Dynamic cold boot splash screen (`SplashLoadingHtml` in `classes.dex`):** Previously, the cold boot splash screen was hardcoded to Lynx (`02_lynx`), and runtime switching was blocked by a JavaScript SyntaxError in the `SVGS` dictionary (double quotes in SVG attributes broke JS string literals). JS string delimiters have been corrected to single quotes `'...'`. In addition, `SplashLoadingHtml` now directly queries `BrandHelper` from Java to retrieve the active pack, accent color, and `recolorLogo` flag before rendering the HTML (`active_vb()`, `active_in()`, `active_accent()`, `active_logo_color()`), ensuring the correct logo (Owl, Lynx, Wolf, Bear) and theme colors appear on the very first frame without flicker or hardcoded fallback.
- **The app crashed on launch: `NoSuchMethodError: active_accent` in the splash.** An intermediate dex referenced the helpers `active_accent()/active_logo_color()/active_vb()/active_in()` but never defined them, so the crash fired in `SplashController.loadInitial → SplashLoadingHtml.getLoadingHtml` on every start. The methods are now added: they pick the active pack's `viewBox`/outlines (`01_owl/02_lynx/03_lsx/04_angular_x`), the accent and the logo colour from `BrandHelper` (which reads `web/brand/config.json`, including the unpacked `/data/user/0/.../files/web/brand/`). All `invoke-static` calls on this class were cross-checked — none missing; verified with a cold start: the process stays alive, no new `FATAL` in `logcat`, the splash draws the selected pack's logo.
- **Fixed excessive transparency in two dropdown menus in Settings › General (`agy_ru.css`, `agy_ru.js`):** The "Security Preset" and "Browser JS Execution Policy" dropdowns had fully transparent backgrounds — page text behind them bled through and merged with menu items, making them unreadable. Added CSS `:has()` rules applying the dense glass surface (`--agy-glass-surface-dense`, alpha 0.96 dark / 0.95 light) and JS detection based on the presence of option subtitles (`described`), independent of the `aria-labelledby` trigger (which was lost during React re-renders). Leostryx's signature "liquid glass" transparency is preserved, but underlying page text no longer shows through.
- **Core restart screen: full-viewport width and height, complete tip readability, and monotonic bar color (`agy_loading.js`):**
  1. *Card width, height & tips:* The frame expands across the full viewport width and height on mobile devices (`width: calc(100vw - 8px); height: calc(100dvh - 12px)` under 480px, `min(840px, calc(100dvh - 16px))` on larger displays), eliminating top and bottom black bars. The logo stage dynamically stretches (`flex: 1 1 auto`), and the tips box expands up to 180px with full multi-line rendering and smooth scrolling, preventing any truncation.
  2. *Progress row layout:* The percentage indicator is docked to the left (`flex: 0 0 auto`) alongside a wrapping target description (`word-break: break-word`, `line-height: 1.35`), eliminating awkward empty space on the left and preventing ellipsis clipping on narrow displays.
  3. *Eliminated progress bar color switching:* Implemented synchronous brand configuration initialization (`initBrandSync()`) on frame 0 and theme token caching (`captureTheme()` preserves `--primary` / `--accent`), preventing the progress bar from temporarily flashing default blue before transitioning to the custom accent.
- **Full Russian localization of the agent error banner in chat (`main.js`, `agy_i18n.js`):** Previously, the 'Agent terminated due to error' notification card displayed untranslated English text ('You can prompt the model to try again...', 'troubleshooting guide'). All error messages have been translated into Russian across both bundle runtime and i18n dictionary layers ('Вы можете попросить модель повторить попытку или начать новый диалог...', 'Руководство по устранению неполадок...').
- **Automatic Shizuku memory leak guardian (`agy-clean-shizuku`):** Added an automated cleaner script to the system environment overlay (`$PREFIX/bin/agy-clean-shizuku`) to detect and terminate orphaned `dsh.android.client:shizuku` processes based on process lifetime analysis, preventing physical RAM and zRAM (swap) exhaustion. Registered with `agy-daemon` for hourly background execution.
- **Video attachment badge in chat message history (`agy_media.js`, `agy_ru.css`):** Fixed video attachment icon disappearing once a message is sent to chat. Previously `agy_media.js` only decorated composer chips (`[data-testid="input-attachment"]`), while in sent chat messages Android WebView attempted to render video URLs inside an `<img>` tag, causing a decode failure with a broken image icon and "User uploaded media" text. CSS and JS decorators now hide broken images and render a sleek 64×64 video badge featuring a camera icon and the video format label (MP4, MOV, WEBM, etc.), with click-to-play seamlessly dispatching to the custom Leostryx video player.
- **Fixed file click interception in chat (`agy_paths.js`):** Previously, the path interceptor captured all filesystem paths, preventing normal files (source code, logs, markdown, JSON) from opening in the built-in IDE file viewer and incorrectly opening the external folder sheet instead. Interception for the folder opening and package installation sheet is now strictly restricted to Android package files (`.apk`). All other files (`.py`, `.ts`, `.md`, `.txt`, `.json`, etc.) open directly in the built-in file viewer and editor as intended.
- **Russian localization for project context menu and delete confirmation modal (`agy_i18n.js`):** Fixed untranslated English strings in project management UI:
  - Project three-dot menu: "Copy Project Name" is translated to "Копировать название проекта", and "Delete Project" is translated to "Удалить проект" (along with workspace equivalents).
  - Delete confirmation dialog: the header "Delete Project" is translated to "Удалить проект", the confirmation body "Are you sure you want to delete the project test?" is translated to "Вы уверены, что хотите удалить проект test?", with full pluralization for active and archived conversation counts ("1 активный диалог", "Это навсегда удалит ... в нём.").
- **Branding in system notifications (`executor.py`, `agy-notify`, `agy-daemon`):** Updated background task execution notifications from "Antigravity Daemon" to "Leostryx Daemon". The default notification title in `agy-notify` has been updated to `Leostryx`, and `agy-daemon` CLI help strings and banners now consistently reflect the Leostryx brand.
- **Version 3.1.12** (`versionCode` 38) in the manifest.
<!-- /EN -->

## v3.1.11 — 2026-11-15 (Лог фоновых задач в реальном времени, работа в фоне, кнопка субагентов, одно уведомление об обновлении)

<!-- RU -->
- **После загрузки обновления в шторке висели два уведомления.** Прогресс постился под тегом `leostryx_update`, «готово» — под `leostryx_ready`, а снять первое было нечем: команды `cmd notification cancel` в этой системе просто нет (проверено через `rish -c "cmd notification post -h"` — существует только `post`). Старый `notify_cancel()` молча ничего не делал, поэтому уведомление о загрузке оставалось висеть рядом с готовым. Теперь оба состояния ставит и снимает само приложение через мост `AgyShade` (`notify`/`cancel` с настоящим `cancel` по тегу): прогресс снимается в момент готовности, и в шторке всегда ровно одна запись.
- **Загрузка сопровождалась непрерывным звуком.** `cmd notification post` пишет в системный канал `shell_cmd` с `flags=0`, то есть без флага «оповещать один раз», а посты шли каждые 5 % — до 20 сигналов за одну загрузку. Теперь прогресс обновляется шагом 10 % через `AgyShade.notify`, который ставит `setOnlyAlertOnce(true)`: запись в шторке обновляется молча, звучит только финальное «Готово к установке».
- **Тап по уведомлению никуда не вёл.** `cmd notification post -c "activity …"` падает с `Permission Denial: getIntentSender() … not allowed to send as package android` (uid=2000 не вправе отправлять интенты от имени пакета `android`), поэтому контентного интента у уведомления из шелла быть не может. Уведомления теперь ставит приложение, у которого контентный интент есть. Тап открывает приложение и поверх любого экрана — модальное окно «Обновление Leostryx» с версией и кнопками «Обновить и установить», «История изменений» и «Позже». Показывать окно сразу нельзя: контентный интент не несёт признака «зачем подняли приложение», поэтому факт готовности сохраняется в `localStorage["agy.upd.ready"]` (срок 6 часов), а окно открывается при возврате в приложение — по `visibilitychange`, `focus` и через 2,5 с после загрузки страницы.
- **Кнопка установки в окне работает на реальный файл.** Путь скачанного APK (`/storage/emulated/0/Download/update-temp.apk`) передаётся в `AgyTools.installApk()` вместе с версией — системный установщик открывается на нужном файле, а не на пустом значении.
- **Лог фоновой задачи открывался пустым.** Задача работает, выводит строки, а в просмотрщике — «Empty log» и тишина до самого конца. Причина в том, что файл лога читается запросом с подпиской на изменения файла, а дописываемый лог (`write` + `append`) такого события не порождает — содержимое оставалось тем, что прочиталось при открытии. Теперь для файлов задач и `.log`-файлов включён опрос раз в секунду (`pollingInterval: 1000` с `refetchOnMountOrArgChange`), и пока вывода ещё нет, вместо «Empty log» показывается спиннер «Ожидание вывода действий задачи…».
- **Свёрнутое приложение обрывало работу агента.** В фоне Android-WebView прижимает `setInterval` до минуты и приостанавливает потоковые соединения, поэтому длинный ответ и фоновая задача замирали, стоило заблокировать экран. Теперь при уходе в фон поднимается Web Worker с собственным тиком в секунду (троттлинг DOM-таймеров на него не действует), плюс зацикленное воспроизведение по-настоящему беззвучного PCM-WAV через `Audio` и метаданные `MediaSession` — при наличии активного медиа-потока система не усыпляет страницу. Значение `volume` поднято с `0.001` до `0.05`: слишком тихую дорожку Chromium считает «тишиной» и медиа-сессию не удерживает. По возвращении в приложение состояние восстанавливается и сеть «пинается» событием `online`.
- **Кнопка субагентов пропадала из поля ввода.** После любого ре-рендера React пересоздаёт блок с кнопками, а прежняя проверка «кнопка уже есть — выходим» смотрела только за наличие элемента по id и не замечала, что тот уже оторван от живого DOM. Теперь кнопка пересоздаётся, если её узел не в актуальном контейнере (`isConnected`), порядок вставки зафиксирован перед кнопкой щита, а `pointerdown` больше не перехватывает фокус — из-за этого ввод «съедал» нажатие. Добавлен `MutationObserver` с дебаунсом через `requestAnimationFrame` поверх периодической проверки, поэтому кнопка появляется сразу после открытия чата.
- **Версия 3.1.11** (`versionCode` 37) в манифесте, «О приложении» и кэш-бастерах `index.html`.
<!-- /RU -->

<!-- EN -->
- **Two notifications were left in the shade after an update download.** Progress was posted under the tag `leostryx_update` and "ready" under `leostryx_ready`, while the first one could not be removed at all: this system has no `cmd notification cancel` command (verified with `rish -c "cmd notification post -h"` — only `post` exists). The old `notify_cancel()` silently did nothing, so the download notification stayed next to the finished one. Both states are now posted and cancelled by the app itself through the `AgyShade` bridge (`notify`/`cancel` with a real tag-based `cancel`): the progress entry is removed the moment the download completes, and there is always exactly one entry in the shade.
- **The download was accompanied by a continuous sound.** `cmd notification post` writes into the system `shell_cmd` channel with `flags=0`, i.e. without the "alert once" flag, and posts happened every 5 % — up to 20 dings per download. Progress now updates in 10 % steps through `AgyShade.notify`, which sets `setOnlyAlertOnce(true)`: the shade entry refreshes silently, and only the final "Ready to install" makes a sound.
- **Tapping the notification led nowhere.** `cmd notification post -c "activity …"` fails with `Permission Denial: getIntentSender() … not allowed to send as package android` (uid=2000 may not send intents as the `android` package), so a shell-posted notification physically cannot carry a content intent. Notifications are now posted by the app, which does have one. A tap opens the app and, over any screen, a modal "Leostryx update" sheet with the version and the buttons "Update & install", "Changelog" and "Later". The sheet cannot be shown immediately: the content intent carries no hint of why the app was raised, so the ready state is stored in `localStorage["agy.upd.ready"]` (6-hour TTL) and the sheet opens when the user returns to the app — on `visibilitychange`, `focus` and 2.5 s after page load.
- **The install button in the sheet acts on the real file.** The downloaded APK path (`/storage/emulated/0/Download/update-temp.apk`) is passed to `AgyTools.installApk()` together with the version, so the system installer opens on the right file instead of an empty value.
- **A background task's log opened empty.** The task was running and printing lines, yet the viewer showed "Empty log" and stayed silent until the very end. The file is read through a query that subscribes to file-change events, and an appended log (`write` + `append`) produces no such event — the content stayed at whatever was read when the view opened. Files under `/tasks/` and `.log` files are now polled once per second (`pollingInterval: 1000` with `refetchOnMountOrArgChange`), and while there is no output yet the "Empty log" text is replaced by a "Waiting for task output…" spinner.
- **A minimised app cut the agent off.** In the background the Android WebView clamps `setInterval` to a minute and suspends streaming connections, so a long answer or a background task froze as soon as the screen was locked. Leaving the app now starts a Web Worker with its own one-second tick (DOM-timer throttling does not apply to it) plus looped playback of a genuinely silent PCM WAV through `Audio` and `MediaSession` metadata — with an active media stream the system does not suspend the page. `volume` is raised from `0.001` to `0.05`: Chromium treats a quieter track as silence and does not hold the media session. On return to the app the state is restored and the network is nudged with an `online` event.
- **The subagents button kept disappearing from the input box.** Any React re-render recreates the button group, while the old "the button already exists — bail out" check only looked for an element by id and never noticed it had been detached from the live DOM. The button is now recreated whenever its node is not inside the current container (`isConnected`), the insertion order is pinned before the shield button, and `pointerdown` no longer steals focus — that was what made the input swallow the tap. A `MutationObserver` debounced through `requestAnimationFrame` sits on top of the periodic check, so the button appears right after a chat is opened.
- **Version 3.1.11** (`versionCode` 37) in the manifest, in "About the app" and in the `index.html` cache-busters.
<!-- /EN -->

## v3.1.10 — 2026-11-15 (Оповещение о завершении: гифка и звук действительно срабатывают)

<!-- RU -->
- **Звук завершения не проигрывался вообще.** WebView запускается с `setMediaPlaybackRequiresUserGesture`, поэтому `play()` отклонялся с `NotAllowedError`, а ошибка молча гасилась пустым `.catch()`. Теперь общий `Audio`-элемент «разблокируется» первым же касанием (тихим проигрыванием), а заблокированный вызов не теряется: он ставится в очередь `soundQueued` и повторяется при следующем касании — звук догоняет гифку, а не пропадает.
- **Оповещения из фоновых чатов и из других бесед отбрасывались.** Правило `done:background → skip` глушило их полностью: если задача завершалась, пока приложение было свёрнуто или открыт другой чат, не было ни гифки, ни звука. Теперь такое событие сохраняется в `pendingDone` (TTL 15 минут) и доставляется на `visibilitychange`, то есть при возврате в приложение.
- **Гифка могла вставиться в чужую беседу.** Найдено тестом, а не на глаз: `announce()` передавал пустой `cascadeId` в значении «не вставлять», но пустой идентификатор отключал защиту внутри `chatInsert`, и гифка попадала в открытый чат вместо того, где задача закончилась. Теперь вызов идёт как `funShow("", { force: true, overlay: true })`, а в `announce()` появился явный выход `if (!inChat || opts.overlay) { show(); playSound(); return; }`.
- **Перерисовка React стирала гифку.** Узел удалялся при следующем ре-рендере, и вместо трёх секунд гифка жила один кадр. Добавлен интервал `_agyKeep`, который возвращает узел на место (не более 10 раз за 35 секунд) и снимает его при смене беседы; `deferred`-таймер `arm` при этом больше не держит ссылку на чужой чат.
- **Возврат из фона срабатывал «на глазок».** Проверка `Date.now() - arm.at > 5000` заменена на отложенную проверку `GRACE_MS = 1500`, которая внутри таймера заново убеждается, что `arm` ещё актуален, `seenBusy` не выставлен и `isAgentBusy()` ложно — иначе возврат в приложение засчитывался как завершение задачи, которая всё ещё работала.
- **Кулдаун снижен с 12 до 2 секунд** (`skip:dup`), чтобы две задачи, завершившиеся подряд, не «съедали» второе оповещение.
- **Появилась диагностика.** `__agyFunDiag()` показывает состояние разблокировки звука, очередь `pendingDone` и счётчики срабатываний; `__agyFunFire()` принудительно запускает оповещение — проверять больше не нужно реальным ожиданием задачи.
- **Тест-стенд на 19 проверок — временный, в комплект не входит.** `fun_notify_test.js` — офлайн-стенд с фейковым DOM и виртуальными таймерами, 7 сценариев (в том числе фон, чужой чат и перерисовка); запускался как `node fun_notify_test.js agy_fun_notify.js` рядом с копией `agy_fun_notify.js`. В репозиторий, APK и исходный архив файл не включён — он существовал только на время работы над фиксом. Именно он нашёл ошибку с вставкой в чужой чат.
- **Внутренняя документация `assets/web/README.md` дополнена.** Файл едет внутри APK, и в нём появилось описание ветвей доставки оповещения (тот же чат → гифка в переписку, другой чат → оверлей, фон → отложенная доставка), `GRACE_MS`, разблокировки `Audio` через `soundQueued` и `_agyKeep`, а также диагностики `__agyFunDiag`/`__agyFunFire`.
- **Новый инструмент `tools/axml_version.py`.** Манифест в репозитории — это скомпилированный AXML, а не текст, и раньше версия правилась в нём вручную. Теперь скрипт переписывает пул строк (чанк `0x0001`) и встроенное значение `versionCode`, умеет работать в режиме проверки и выдаёт результат, который принимает `aapt2 dump badging`.
- **Исправлена главная причина, по которой не скачивались Gradle и AGP.** Встроенный в Termux-OpenJDK файл `cacerts` — это хранилище **PKCS12 под паролем `changeit`**, а JVM по умолчанию использует пустой пароль: хранилище открывалось «молча» с **нулём** доверенных корней, и любой HTTPS-запрос падал с `java.security.InvalidAlgorithmParameterException: the trustAnchors parameter must be non-empty` — Gradle, AGP, `sdkmanager` и Maven не могли скачать вообще ничего. Теперь `agy-selfheal` **нормализует само хранилище**: helper `AgyTruststore` (`$HOME/web/AgyTruststore.java`) собирает union всех CA-бандлов устройства (дедупликация по SHA-256 отпечатку) и пишет его как **JKS с пустым паролем** — единственная кодировка, которую дефолтная JVM открывает целиком (PKCS12, пересохранённый с пустым паролем, перезагружается с **0** записями — проверено) — на место `$JAVA_HOME/lib/security/cacerts`, оригинал сохраняется в `cacerts.pkcs12.orig`. Результат проверяется JVM **без флагов** и при нуле корней откатывается из бэкапа. Измерено: `gradle resolveProbe --no-daemon` скачал `guava:32.1.3-jre` с Maven Central и `com.android.tools.build:gradle:8.7.3` с Google Maven — `BUILD SUCCESSFUL`.
- **Флагов окружения было недостаточно — отсюда «проверка зелёная, а сборка падает».** `JAVA_TOOL_OPTIONS` видит только процесс, который сам подхватил окружение: login-шелл (через `profile.d/65-agy-jvm.sh`) или скрипт, вызвавший `jvm_env_ensure()`. Ядро приложения форкает Gradle-daemon, `sdkmanager`, Maven и `jadx` с окружением, которое было у приложения при старте, а там есть `-Duser.home` и **нет** truststore-флагов. Поэтому `verify jvm` теперь требует `anchors>0` **и** `default>0` (число корней без флагов) и печатает `anchors=149 default=149`, а профиль (маркер `JVM-TRUSTSTORE-FIX-v3`) для нормализованного JKS флаги не добавляет вообще — иначе `-Djavax.net.ssl.trustStorePassword` ломает MAC хранилища.
- **Тулчейн Gradle и AGP с несколькими версиями.** В «Настройки › Инструменты › Gradle & AGP» добавлен каталог `agp-9.1.1`, видны все кэшированные версии, у каждой — трёхпозиционный бейдж (не установлено / в кэше / активно). `agy_tools.sh agp "8.7.3 9.0.0 9.1.1"` и `gradle "8.14.7 auto"` работают без интерфейса; версия `auto` выбирается под проект по `.agy-toolchain` → `gradle-wrapper.properties` → заметке `# AGY-AGP:` → последней стабильной. Активный AGP хранится в `~/.gemini/config/agy-agp.state` и дублируется заметкой в `AGENTS.md`.
- **`agy-selfheal` — починка тулчейна без открытия интерфейса.** Новая обёртка (и одноимённая операция `selfheal` в `agy_tools.sh`) восстанавливает профиль окружения и JVM-профиль, мосты в `runtime/bin`, симлинк `$PREFIX/bin/gradle`, пару `agy-agp.state` ↔ `# AGY-AGP:`, правила `<!-- AGY-GRADLE-AGP -->` в обоих `AGENTS.md` и убирает мусорный `$HOME/AGENTS.md`. Зарегистрирована в `agy-daemon` (`Toolchain self-heal`, каждый час), поэтому после обновления приложения тулчейн чинится сам. Тот же ремонт доступен кнопкой «Починить окружение» в «Настройки › Инструменты».
- **`selfheal` действительно идемпотентен.** `agents_block_put` переписывал блок в **конец** файла, а `write_env` перезаписывал профиль безусловно — из-за этого два блока в одном файле менялись местами при каждом запуске, и счётчик `fixed=N` никогда не доходил до нуля. Теперь блок заменяется **на месте**, а все записи сравниваются через `cmp` до `mv`: повторный запуск печатает `@@selfheal fixed=0`, то есть ничего не изменил.
- **Устранены ещё две мелкие поломки.** `agents_block_put` падал с `tmp: unbound variable` под `set -u` (два `local` в одном объявлении раскрываются до создания переменных) — блок правил не записывался даже после успешной загрузки AGP. А демон писал каждую строку лога дважды (`dup2` stdout в лог-файл плюс явный `print()`), из-за чего один цикл выглядел как два конкурирующих демона.
- **Новый документ `docs/gradle-agp-toolchain.md`** — разбор truststore, каталогов, матрицы совместимости AGP ↔ Gradle ↔ JDK и правил self-heal.
- **Исправлена Java 17 — она была сломана, хотя проверка показывала «зелено».** В `java-17-openjdk/lib/security/cacerts` лежал **висячий симлинк** на `/data/data/com.termux/files/usr/etc/tls/certs/java/cacerts` — путь из чужого сандбокса, которого здесь нет; в самой Java 21 тот же файл был настоящим. Из-за этого 17-я не могла проверить ни один HTTPS-сертификат, а `verify jvm` смотрел только на активную JDK, поэтому проблему не видел. Теперь нормализация идёт **по каждой установленной JDK**: каждая получает собственный union-стор, висячие симлинки удаляются перед записью, результат проверяется JVM без флагов **отдельно для каждой версии**, и при неудаче откатывается из бэкапа именно эта JDK. Замерено: `@@ok jvm truststore ok: java-17-openjdk anchors=149 default=149, java-21-openjdk anchors=149 default=149`.
- **`AgyTruststore` больше не компилируется под чужую версию JDK.** Класс собирался Java 21 (class file 65) и падал на Java 17 с `UnsupportedClassVersionError: runtime accepts up to 61.0`. Теперь компиляция перебирает цели `11 → 17 → 8 → default`, рядом с классом пишется маркер `AgyTruststore.release`, и класс принимается только при совместимой цели — иначе пересобирается. Существующий класс с более новым mtime больше не считается доказательством совместимости.
- **`verify` стал настоящей проверкой, а не `--version`.** Для `ffmpeg` выполняется реальное кодирование одного кадра (lavfi → mp4), для `imagemagick` — рендер картинки 16×16, для `tesseract` — чтение списка языковых моделей, для `numpy` — импорт. Добавлен `verify all`: список проверок строится из того, что реально установлено, без ручного перечисления.
- **Добавлен поиск битых исполняемых файлов (`scan_broken`).** `op_status` теперь сообщает о висячих симлинках (`@@broken <name> dangling -> <target>`), о скриптах с чужим shebang, о несуществующем интерпретаторе и о `#!/usr/bin/env`, которого на Android нет; ELF-бинарники пропускаются. Это те самые «битые инструменты», которые формально установлены, но не запускаются.
- **Медиа-инструменты появились в «Инструментах».** Новая группа «Медиа, распознавание и изображения» и пресет «Медиа и распознавание»: FFmpeg (с проверкой кодирования), Tesseract OCR, ImageMagick, NumPy. Раньше их можно было поставить только из терминала, и приложение о них не знало.
- **Tesseract не находил языковые модели.** Пакет собран под префикс `/data/data/com.termux/...`, поэтому `tesseract --list-langs` отвечал «0 языков» при 23 МБ данных в `$PREFIX/share/tessdata` — установлен, но бесполезен. Профиль окружения теперь экспортирует `TESSDATA_PREFIX`, а сама проверка выставляет его самостоятельно и прямо пишет, в каком каталоге моделей нет.
- **Задачи в фоне больше не «висят» после завершения.** Найдены четыре причины. Первая: `RUNNING_JOBS` снимался только на успешном пути, поэтому исключение в уведомлении навсегда оставляло задачу «выполняющейся» — теперь вся запись результата, уведомление и снятие флага находятся в `finally`. Вторая: `subprocess.run(timeout=…)` убивал только оболочку, а дочерние процессы держали пайпы — теперь процесс запускается в отдельной группе (`start_new_session`) и при таймауте группа гасится `SIGTERM`, затем `SIGKILL`. Третья: планировщик сохранял **весь свой устаревший снимок** файла задач и затирал только что записанный результат — теперь пишутся только изменённые поля (`patch_tasks`) под файловой блокировкой (`flock`). Четвёртая: у задачи не было поля `state` вообще, поэтому интерфейс не мог отличить идущий запуск от законченного.
- **Появилось восстановление «зависших» меток (`reap_stale`).** Если демон был убит или дочерний процесс умер, метка `running` оставалась навсегда, и `execute_action_async` отказывался запускать задачу повторно — одна смерть в неудачном месте отключала задачу целиком. Теперь каждый тик планировщика проверяет живость `run_pid` (и записывает **настоящий** pid дочернего процесса, а не свой) и снимает метку, помечая запуск как `aborted`. `agy-daemon task list` при этом честно показывает `running` или `aborted`, а не выдаёт завершённую задачу за работающую. Проверено вживую: задача с `--delay 3s` переходит `running` → `idle`/`success` (`hello-from-e2e`), а задача `sleep 300` с убитым родителем помечается `aborted`. Мёртвый pid дочернего процесса сам по себе признаком зависания не считается: между выходом оболочки и записью результата остаётся окно, и снятие метки в нём помечало успешный запуск как `aborted`. Теперь мёртвому pid даётся 60-секундная фора, а запись перепроверяется по свежему файлу под блокировкой — проверено: задача, завершившаяся за 7 с, остаётся `success` и в лог больше не попадает ложное `Reaped stale running marker(s)`.
- **Уведомления в шторке Android приходят на языке интерфейса.** `agy-notify` не знал выбранного языка и всегда писал по-русски, даже если приложение было на английском. Теперь язык выбирается по приоритету `--lang`/`-L` → `$AGY_LANG` → `$HOME/.agy_lang` (его пишет операция `setlang`) → `$LANG` → `ru`, и через него проходят не только тексты уведомлений, но и справка, сообщения об ошибках и строка состояния, так что фоновые задачи и их завершение говорят на том же языке, что и интерфейс.
- **Детальный просмотр релиза больше не обрезается.** Тело самого крупного релиза (`v3.1.0` ≈ 29 КБ) не влезало в окно «Что нового» и заканчивалось на «…» посреди списка: лимит поднят с 14 000 до 32 000 символов. Список последних релизов по-прежнему показывает по 700 символов на релиз.
- **В `AGENTS.md` добавлены два новых блока правил.** `AGY-LANG` — агент обязан отвечать и писать на языке пользователя (включая коммиты, `CHANGELOG.md`, тексты для форума и комментарии в коде), технические идентификаторы не переводятся, двуязычная документация правится в обеих половинах. `AGY-BUILD-VERSION` — версия поднимается один раз за сборку, фиксы и фичи по ходу сборки входят в **текущую** версию без перепрыгивания номера, добавление функциональности в идущий билд требует подтверждения пользователя, а `CHANGELOG.md` пишется только после успешной сборки и обязан совпадать с именем APK и `SHA256SUMS`. Блоки лежат в поставляемом `AGENTS.md` и автоматически переносятся в живой файл правил при `agy-selfheal` (повторный запуск печатает `fixed=0`).
- **В сборку больше не попадает байткод Python.** `__pycache__` каталога `app/assets/env/overlay` ехал внутрь APK: `rebuild.py` исключал его только при упаковке архива исходников, а при сборке APK — нет. Пять `.pyc`-файлов (демон и модули планировщика) убраны из установочного пакета.
- **Описания этого релиза теперь соответствуют тому, что действительно лежит в APK.** Опубликованная сборка 3.1.9 была выложена раньше, чем появились truststore, `agy-selfheal`, фикс фоновых задач, язык уведомлений и правила в `AGENTS.md` — в её APK нет ни `agy-selfheal`, ни `AgyTruststore`. Поэтому все эти изменения перечислены здесь, в 3.1.10, а не в тексте 3.1.9.
- **Версия 3.1.10** (`versionCode` 36) в манифесте, «О приложении» и кэш-бастерах `index.html`.
<!-- /RU -->

<!-- EN -->
- **The completion sound never played at all.** The WebView starts with `setMediaPlaybackRequiresUserGesture`, so `play()` was rejected with `NotAllowedError` and the error was swallowed by an empty `.catch()`. A shared `Audio` element is now unlocked by the first touch (a silent run), and a blocked playback is not lost: it is queued in `soundQueued` and retried on the next touch, so the sound catches up with the gif instead of vanishing.
- **Notifications from background chats and from other conversations were dropped.** The `done:background → skip` rule silenced them completely: if a task finished while the app was in the background or another chat was open, there was neither a gif nor a sound. Such an event is now stored in `pendingDone` (15-minute TTL) and delivered on `visibilitychange`, i.e. when the user returns to the app.
- **The gif could be inserted into the wrong conversation.** This was found by the harness, not by eye: `announce()` passed an empty `cascadeId` to mean "do not insert", but an empty id disabled `chatInsert`'s internal guard, so the gif landed in whichever chat was open instead of the one where the task had finished. The call is now `funShow("", { force: true, overlay: true })`, and `announce()` gained an explicit `if (!inChat || opts.overlay) { show(); playSound(); return; }` exit.
- **A React repaint erased the gif.** The node was removed on the next re-render, so the gif lived for a single frame instead of three seconds. A `_agyKeep` interval now puts the node back (at most 10 times per 35 seconds) and drops it on a conversation change; the deferred `arm` timer no longer keeps a reference to someone else's chat.
- **Background return was settled by eye.** The `Date.now() - arm.at > 5000` check was replaced with a deferred `GRACE_MS = 1500` check that re-verifies inside the timer that `arm` is still current, `seenBusy` is unset and `isAgentBusy()` is false — otherwise returning to the app counted as the completion of a task that was still running.
- **The cooldown was reduced from 12 to 2 seconds** (`skip:dup`), so two tasks finishing back to back no longer swallow the second notification.
- **Diagnostics were added.** `__agyFunDiag()` reports the audio unlock state, the `pendingDone` queue and the fired counters; `__agyFunFire()` forces a notification — no more waiting for a real task to check the behaviour.
- **A 19-check test harness — temporary, not part of the release.** `fun_notify_test.js` is an offline stand with a fake DOM and virtual timers, covering 7 scenarios (including background, another chat and a repaint); it was run as `node fun_notify_test.js agy_fun_notify.js` next to a copy of `agy_fun_notify.js`. The file is not included in the repository, the APKs or the source archive — it existed only while the fix was being developed. It is exactly what found the wrong-chat insertion bug.
- **The internal `assets/web/README.md` documentation was extended.** The file travels inside the APK, and it now describes the notification delivery branches (same chat → gif into the conversation, another chat → overlay, background → deferred delivery), `GRACE_MS`, the `Audio` unlock through `soundQueued` and `_agyKeep`, and the `__agyFunDiag`/`__agyFunFire` diagnostics.
- **New tool `tools/axml_version.py`.** The manifest in the repository is compiled AXML rather than text, and the version used to be edited in it by hand. The script now rewrites the string pool (chunk `0x0001`) and the inline `versionCode`, supports a check-only mode, and produces a manifest that `aapt2 dump badging` accepts.
- **The root cause of the broken Gradle/AGP downloads is fixed.** The `cacerts` bundled with Termux-OpenJDK is a **PKCS12 store protected by `changeit`**, while the JVM default password is empty: the store opened silently with **zero** trust anchors and every HTTPS call died with `java.security.InvalidAlgorithmParameterException: the trustAnchors parameter must be non-empty` — Gradle, AGP, `sdkmanager` and Maven could not download anything at all. `agy-selfheal` now **normalises the store itself**: the `AgyTruststore` helper (`$HOME/web/AgyTruststore.java`) builds the union of every CA bundle on the device (deduplicated by SHA-256 fingerprint) and writes it as **JKS with an empty password** — the only encoding a default JVM opens with all certificates intact (PKCS12 re-saved with an empty password reloads with **0** entries, measured) — at `$JAVA_HOME/lib/security/cacerts`, keeping the original as `cacerts.pkcs12.orig`. The result is verified by a **flag-free** JVM and rolled back from the backup when it holds zero anchors. Measured: `gradle resolveProbe --no-daemon` downloaded `guava:32.1.3-jre` from Maven Central and `com.android.tools.build:gradle:8.7.3` from Google Maven — `BUILD SUCCESSFUL`.
- **Environment flags were not enough — hence "the check is green but the build fails".** `JAVA_TOOL_OPTIONS` only reaches a process that picked the environment up itself: a login shell (through `profile.d/65-agy-jvm.sh`) or a script that called `jvm_env_ensure()`. The app core forks the Gradle daemon, `sdkmanager`, Maven and `jadx` with the environment the app had at launch, which carries `-Duser.home` and **no** truststore flags. `verify jvm` therefore now requires `anchors>0` **and** `default>0` (anchors without flags) and prints `anchors=149 default=149`, and the profile (marker `JVM-TRUSTSTORE-FIX-v3`) adds no flags at all for a normalised JKS — `-Djavax.net.ssl.trustStorePassword` would only break the store MAC.
- **A multi-version Gradle and AGP toolchain.** `Settings › Tools › Gradle & AGP` gained the `agp-9.1.1` catalog entry, shows every cached version and gives each one a three-way badge (not installed / cached / active). `agy_tools.sh agp "8.7.3 9.0.0 9.1.1"` and `gradle "8.14.7 auto"` work without the UI; `auto` resolves against the project through `.agy-toolchain` → `gradle-wrapper.properties` → the `# AGY-AGP:` note → the latest stable. The active AGP is stored in `~/.gemini/config/agy-agp.state` and mirrored by a note in `AGENTS.md`.
- **`agy-selfheal` repairs the toolchain without opening the UI.** A new wrapper (plus the matching `selfheal` operation in `agy_tools.sh`) restores the environment profile and the JVM profile, the bridges in `runtime/bin`, the `$PREFIX/bin/gradle` symlink, the `agy-agp.state` ↔ `# AGY-AGP:` pair and the `<!-- AGY-GRADLE-AGP -->` rules in both `AGENTS.md` files, and removes the stray `$HOME/AGENTS.md`. It is registered with `agy-daemon` (`Toolchain self-heal`, hourly), so the toolchain heals itself after an app update. The same repair is available through the "Repair environment" button in `Settings › Tools`.
- **`selfheal` is genuinely idempotent.** `agents_block_put` used to rewrite its block at the **end** of the file and `write_env` rewrote the profile unconditionally, so two blocks in one file swapped places on every run and `fixed=N` could never reach zero. The block is now replaced **in place**, and every write is compared with `cmp` before `mv`: a repeat run prints `@@selfheal fixed=0`, meaning nothing changed.
- **Two further small failures fixed.** `agents_block_put` crashed with `tmp: unbound variable` under `set -u` (two `local` assignments in one statement expand before either variable exists), so the rules block was never written even after a successful AGP download. And the daemon printed every log line twice (`dup2` of stdout onto the log file plus an explicit `print()`), which made a single loop look like two competing daemons.
- **New document `docs/gradle-agp-toolchain.md`** — the truststore analysis, the directory layout, the AGP ↔ Gradle ↔ JDK compatibility matrix and the self-heal rules.
- **Java 17 is fixed — it was broken while the check still reported "green".** `java-17-openjdk/lib/security/cacerts` was a dangling symlink to `/data/data/com.termux/files/usr/etc/tls/certs/java/cacerts` — a path from someone else's sandbox that does not exist here, while the same file in Java 21 was real. Java 17 could validate no HTTPS certificate at all, and `verify jvm` only looked at the active JDK, so it never noticed. Normalisation now runs for every installed JDK: each one gets its own union store, dangling symlinks are removed before writing, the result is verified by a flag-free JVM per version, and on failure that particular JDK is restored from its backup. Measured: `@@ok jvm truststore ok: java-17-openjdk anchors=149 default=149, java-21-openjdk anchors=149 default=149`.
- **`AgyTruststore` is no longer compiled for the wrong JDK.** The class used to be built by Java 21 (class file 65) and failed on Java 17 with `UnsupportedClassVersionError: runtime accepts up to 61.0`. Compilation now walks the targets `11 → 17 → 8 → default`, an `AgyTruststore.release` marker is written next to the class, and the class is accepted only when the target is compatible — otherwise it is rebuilt. An existing class with a newer mtime is no longer taken as proof of compatibility.
- **`verify` is a real check now, not `--version`.** `ffmpeg` actually encodes one frame (lavfi → mp4), `imagemagick` renders a 16×16 image, `tesseract` reads its language list and `numpy` is imported. `verify all` was added: the list of checks is built from what is actually installed, with nothing to enumerate by hand.
- **Broken executables are now detected (`scan_broken`).** `op_status` reports dangling symlinks (`@@broken <name> dangling -> <target>`), scripts with a foreign shebang, a missing interpreter and a `#!/usr/bin/env` that Android does not have; ELF binaries are skipped. These are precisely the "broken tools" that are formally installed but will not start.
- **Media tools appeared in "Tools".** A new "Media, recognition and images" group plus a "Media and recognition" preset: FFmpeg (with an encode check), Tesseract OCR, ImageMagick, NumPy. Previously they could only be installed from the terminal and the app did not know about them.
- **Tesseract could not find its language data.** The package is built for the `/data/data/com.termux/...` prefix, so `tesseract --list-langs` answered "0 languages" despite 23 MB of data in `$PREFIX/share/tessdata` — installed but useless. The environment profile now exports `TESSDATA_PREFIX`, and the check itself sets it and states plainly which directory is missing the models.
- **Background tasks no longer "hang" after they finish.** Four causes were found. First: `RUNNING_JOBS` was cleared only on the success path, so an exception in the notification left the task "running" forever — the result write, the notification and the flag release now all live in `finally`. Second: `subprocess.run(timeout=…)` killed only the shell while the children kept the pipes open — the process is now started in its own group (`start_new_session`) and on timeout the group is signalled with `SIGTERM`, then `SIGKILL`. Third: the scheduler saved its whole stale snapshot of the task file and overwrote the result that had just been written — now only the touched fields are written (`patch_tasks`) under a file lock (`flock`). Fourth: the task had no `state` field at all, so the interface could not tell a live run from a finished one.
- **Stale "running" markers are now recovered (`reap_stale`).** If the daemon was killed or a child process died, the `running` marker stayed forever and `execute_action_async` refused to start the task again — one death in an unlucky place disabled the task entirely. The scheduler now checks the liveness of `run_pid` on every tick (recording the real child pid, not its own) and clears the marker, marking the run `aborted`. `agy-daemon task list` honestly shows `running` or `aborted` instead of passing a completed task off as running. Verified live: a task with `--delay 3s` moves `running` → `idle`/`success` (`hello-from-e2e`), and a `sleep 300` task whose parent was killed is marked `aborted`. A dead child pid is not proof of a hang by itself: between the shell exiting and the result being written there is a window, and reaping inside it marked a successful run as `aborted`. A dead pid now gets a 60-second grace period, and the write is re-checked against the fresh file under the lock — verified: a task that finished in 7 s stays `success` and the log no longer contains a false `Reaped stale running marker(s)`.
- **Android shade notifications now arrive in the interface language.** `agy-notify` did not know the selected language and always wrote in Russian, even with the app in English. The language is now resolved by priority `--lang`/`-L` → `$AGY_LANG` → `$HOME/.agy_lang` (written by the `setlang` operation) → `$LANG` → `ru`, and it covers not only the notification texts but also the usage text, error messages and the status line, so background tasks and their completion speak the same language as the interface.
- **The detailed release view is no longer truncated.** The body of the largest release (`v3.1.0` ≈ 29 KB) did not fit into the "What's new" window and ended with "…" in the middle of the list: the limit was raised from 14 000 to 32 000 characters. The recent-releases list still shows 700 characters per release.
- **Two new rule blocks were added to `AGENTS.md`.** `AGY-LANG` — the agent must answer and write in the user's language (including commits, `CHANGELOG.md`, forum and release texts and code comments), technical identifiers are not translated, and bilingual documentation is edited in both halves. `AGY-BUILD-VERSION` — the version is bumped once per build, fixes and features found mid-build go into the current version without skipping a number, adding functionality to an in-flight build requires the user's confirmation, and `CHANGELOG.md` is written only after a successful build and must match the APK name and `SHA256SUMS`. The blocks live in the shipped `AGENTS.md` and are carried into the live rules file automatically by `agy-selfheal` (a repeat run prints `fixed=0`).
- **Python bytecode no longer ships inside the build.** The `__pycache__` of `app/assets/env/overlay` travelled into the APK: `rebuild.py` excluded it only when packing the source archive, not when building the APK. The five `.pyc` files (the daemon and the scheduler modules) are gone from the installation package.
- **These release notes now match what the APK actually contains.** The published 3.1.9 build was uploaded before the truststore work, `agy-selfheal`, the background-task fix, the notification language and the `AGENTS.md` rules existed — its APK contains neither `agy-selfheal` nor `AgyTruststore`. All of those changes are therefore listed here, in 3.1.10, rather than in the 3.1.9 text.
- **Version 3.1.10** (`versionCode` 36) in the manifest, in "About the app" and in the `index.html` cache-busters.
<!-- /EN -->

## v3.1.9 — 2026-11-15 (Полная локализация RU/EN, просмотр Changelog, загрузка обновлений)

<!-- RU -->
- **Полная локализация интерфейса на английский язык.** Раньше английский интерфейс был наполовину русским: часть строк вообще не проходила через словарь. Теперь переведено всё, что видит пользователь:
  - `agy_tools.js` — статусы «Инструментов», сообщения об ошибках (`Ошибка:` / `Error:`), единицы размера (`МиБ` / `MiB`, `МБ` / `MB`), сохранение selftest-лога;
  - `agy_brand.js` — описания всех девяти шрифтов (`den:` у каждой записи `FONTS`) и предложение-образец в предпросмотре шрифта;
  - `agy_mcp.js` — 21 тег MCP-серверов (`TAG_EN`) и описания четырёх компонентов;
  - `agy_customizations.js` — 16 тегов правил, скиллов и плагинов, а также три шаблона правил (краткость, строгость, русский язык);
  - `agy_ru.js` — заголовки уведомлений в шторке, каталог из 8 субагентов, «Кастомный субагент», подписи кнопок композера (добавлены хелперы `ruLang()` и `T(ru, en)`);
  - `agy_fun_notify.js` — вся панель настроек мем-гифок: переключатель GIF, три поля ввода, раздел звука, пресеты, кнопка предпросмотра;
  - `agy_export_session.js` — заголовки `transcript.md` (`User` / `Assistant` / `Tool` / `Thinking`), все всплывающие сообщения, шапка `MANIFEST.txt`, пути, ошибки, примечание к ZIP и сообщение о превышении размера.
- **Язык интерфейса теперь передаётся в shell-бэкенд.** Добавлена операция `setlang`: она записывает выбранный язык в `$HOME/.agy_lang`, откуда его читают фоновые скрипты (`AGY_LANG` тоже учитывается). В `agy_tools.sh` появился общий хелпер `L(ru, en)`, поэтому уведомления в шторке больше не приходят по-русски при английском интерфейсе.
- **Уведомления о загрузке обновления стали двуязычными** (`updatedownload`): заголовок, текст о ходе загрузки и сообщение об установке формируются через `L()`.
- **Встроенная карточка «Обновления» переписана с нуля** («О приложении»):
  - бейдж текущей версии и мини-кнопка рядом с номером релиза — по нажатию открывается всплывающее окно с Changelog именно этого релиза;
  - проверка новой версии идёт через GitHub Releases API, кэш хранится в `$HOME/.agy_changelog.json`, кнопка «Проверить обновления» умеет обходить кэш;
  - загрузка APK показывает реальный прогресс (процент и объём), а не прежние «5–7 %, потом резко 100 %»;
  - загрузка видна и в шторке Android: отдельное уведомление с процветом, по завершении — уведомление «Обновление скачано, откройте установщик»;
  - по нажатию «Обновить» запускается системный установщик Android (`Intent.ACTION_VIEW` на скачанный APK), приложение обновляется штатно, без ручного поиска файла;
  - весь текст карточки проходит через `T(ru, en)` и меняется вместе с языком интерфейса.
- **Changelog подтягивается с GitHub и показывается на языке интерфейса.** Тела релизов на GitHub теперь содержат обе версии текста, разделённые маркерами `<!-- RU --> … <!-- /RU -->` и `<!-- EN --> … <!-- /EN -->`; `op_changelog` выбирает нужную по языку, а если английского блока в старом релизе нет — аккуратно показывает русский.
- **`CHANGELOG.md` стал двуязычным.** Каждая секция релиза сохранена дословно под маркером RU и продублирована английским переводом под маркером EN — это единый источник и для файла в репозитории, и для тел релизов на GitHub.
- **Окно «Что нового» грузится целиком и всегда свежее.** `AgyTools.read()` отдаёт только 24 КБ хвоста лога, а сырой base64 кириллицы занимает ≈2.7 байта на символ — `v3.1.0` (≈13.6 КБ текста) не влезал и обрезался. Теперь `op_changelog` упаковывает результат в **gzip + base64** и отдаёт чанками `@@CLGZ i/n` (весь список из 12 релизов — ≈6.8 КБ, крупнейший релиз — ≈11 КБ), а `agy_tools.js` распаковывает его через `DecompressionStream`. Парсер маркеров больше не требует их строго в начале строки (регулярка + снятие `\r`), а данные всегда запрашиваются у GitHub API (кеш — только офлайн-фоллбэк), поэтому правки описаний релизов видны сразу.
- **Добавлена Telegram-группа для связи.** В карточке «О разработчике» появился контакт «Telegram · группа Leostryx» (долгое нажатие копирует ссылку-приглашение, обычный тап открывает её), а в «Обратной связи» — строка «Быстрее получить ответ можно в группе **Telegram**». Ссылка: `https://t.me/+qji9jQ68cWRmZDky`.
- **Всё от блока truststore/тулчейна до правил в `AGENTS.md` вышло в 3.1.10, а не в опубликованной 3.1.9.** Эта сборка 3.1.9 была выложена раньше, чем появились эти работы — в её APK нет ни `agy-selfheal`, ни `AgyTruststore`. Полный список — в секции 3.1.10 выше.
- **Версия 3.1.9** (`versionCode` 34) в манифесте и «О приложении».
<!-- /RU -->

<!-- EN -->
- **Complete localisation of the interface into English.** Previously the English interface was half Russian: some strings never went through the dictionary at all. Now everything the user can see is translated:
  - `agy_tools.js` — "Tools" statuses, error messages (`Ошибка:` / `Error:`), size units (`МиБ` / `MiB`, `МБ` / `MB`), saving the selftest log;
  - `agy_brand.js` — the descriptions of all nine fonts (`den:` on every `FONTS` entry) and the sample sentence in the font preview;
  - `agy_mcp.js` — 21 MCP-server tags (`TAG_EN`) and the descriptions of four components;
  - `agy_customizations.js` — 16 rule/skill/plugin tags, plus three rule templates (concise, strict, Russian language);
  - `agy_ru.js` — notification titles in the shade, the 8-entry subagent catalog, "Custom subagent", the composer button captions (the `ruLang()` and `T(ru, en)` helpers were added);
  - `agy_fun_notify.js` — the whole meme-gif settings panel: the GIF toggle, three input fields, the sound section, the presets, the preview button;
  - `agy_export_session.js` — `transcript.md` headings (`User` / `Assistant` / `Tool` / `Thinking`), all toasts, the `MANIFEST.txt` header, paths, errors, the ZIP note and the size-limit message.
- **The interface language is now passed to the shell backend.** A `setlang` operation was added: it stores the selected language in `$HOME/.agy_lang`, which background scripts read (`AGY_LANG` is honoured too). `agy_tools.sh` gained a shared `L(ru, en)` helper, so notifications in the shade no longer arrive in Russian while the interface is in English.
- **Update download notifications are now bilingual** (`updatedownload`): the title, the progress text and the install message are all produced through `L()`.
- **The built-in "Updates" card was rewritten from scratch** ("About the app"):
  - a badge with the current version and a mini-button next to the release number — tapping it opens a popup with the changelog of exactly that release;
  - the new-version check goes through the GitHub Releases API, the cache lives in `$HOME/.agy_changelog.json`, and the "Check for updates" button can bypass the cache;
  - the APK download shows real progress (percentage and size), instead of the previous "5–7 %, then a sudden 100 %";
  - the download is also visible in the Android shade: a dedicated notification with a percentage, and on completion a "Update downloaded, open the installer" notification;
  - pressing "Update" launches the system Android installer (`Intent.ACTION_VIEW` on the downloaded APK), so the app updates through the normal flow with no manual file search;
  - every string on the card goes through `T(ru, en)` and follows the interface language.
- **The changelog is pulled from GitHub and shown in the interface language.** GitHub release bodies now carry both versions of the text, separated by the `<!-- RU --> … <!-- /RU -->` and `<!-- EN --> … <!-- /EN -->` markers; `op_changelog` picks the right one for the language and, if an older release has no English block, gracefully falls back to Russian.
- **`CHANGELOG.md` is bilingual.** Every release section is preserved verbatim under the RU marker and duplicated with an English translation under the EN marker — one source of truth for both the repository file and the GitHub release bodies.
- **The "What's new" window loads in full and is always fresh.** `AgyTools.read()` returns only the last 24 KB of the log, and raw base64 of Cyrillic takes ≈2.7 bytes per character — `v3.1.0` (≈13.6 KB of text) did not fit and was cut off. `op_changelog` now packs the result as **gzip + base64** and streams it in `@@CLGZ i/n` chunks (the whole list of 12 releases is ≈6.8 KB, the largest release ≈11 KB), and `agy_tools.js` unpacks it through `DecompressionStream`. The marker parser no longer requires markers strictly at the start of a line (regex + `\r` stripping), and the data is always requested from the GitHub API (the cache is only an offline fallback), so edits to release descriptions show up immediately.
- **A Telegram group was added for contact.** The "About the developer" card now shows a "Telegram · Leostryx group" contact (long-press copies the invite link, a normal tap opens it), and the Feedback screen gained the line "For a faster reply, join the group **Telegram**". Link: `https://t.me/+qji9jQ68cWRmZDky`.
- **Everything from the truststore/toolchain block to the `AGENTS.md` rules shipped in 3.1.10, not in the published 3.1.9.** This 3.1.9 build was uploaded before that work existed — its APK contains neither `agy-selfheal` nor `AgyTruststore`. The full list is in the 3.1.10 section above.
- **Version 3.1.9** (`versionCode` 34) in the manifest and in "About the app".
<!-- /EN -->

## v3.1.8 — 2026-11-15 (Прикрепление файлов любых типов)

<!-- RU -->
Раньше композер принимал только изображения, PDF, офисные документы, zip, текст, аудио и видео. Любой другой файл — скрипт без известного расширения, `Dockerfile`, `Makefile`, `.env`, дамп, конфиг, неизвестный бинарник — упирался в тупиковое `Unsupported file format`. Причём до этой проверки дело часто даже не доходило: `drag&drop` отбрасывал файл раньше.

- **Включает исправление из сборки 3.1.7** — фикс конвертера сторонних провайдеров (`liblanguage_server.so`, не-графические `inlineData`) вошёл в этот релиз: 3.1.7 выходила как промежуточная сборка, отдельно не публиковалась;
- **Убрано сообщение `Unsupported file format`** (`app/assets/web/generated/main.js`, функция-валидатор `u5a`, терминальная ветка `else`). Вместо отказа работает общая ветка прикрепления: файл читается как `ArrayBuffer`, упаковывается в `I.MediaSchema` с блоком `inlineData` и добавляется к сообщению — тем же путём, что и уже поддерживаемые типы.
- **Расширенный определитель MIME `agyMimeForName()`** — новая функция перед `u5a`. Таблица на ~120 расширений: код (`py`, `js`, `ts`, `tsx`, `go`, `rs`, `java`, `c`, `cpp`, `cs`, `rb`, `php`, `lua`, `kt`, `swift`, `dart`, `sql`, `proto`, `graphql`), конфиги (`json`, `jsonl`, `yaml`, `toml`, `ini`, `cfg`, `conf`, `properties`, `env`, `gradle`, `mk`, `dockerfile`, `gitignore`), разметка и текст (`md`, `rst`, `txt`, `log`, `csv`, `tsv`, `html`, `css`, `scss`, `xml`, `svg`, `tex`, `vtt`), скрипты (`sh`, `bash`, `zsh`, `fish`, `bat`, `cmd`, `ps1`), архивы (`zip`, `gz`, `tgz`, `tar`, `7z`, `rar`, `apk`), шрифты (`ttf`, `otf`, `woff`, `woff2`), а также изображения, аудио, видео и офисные форматы — они нужны, когда браузер отдаёт пустой `File.type`.
- **Определение по содержимому**: если тип остался пустым или равен `application/octet-stream`, проверяются первые 64 КБ. Наличие нулевых байтов, `0x7F` или служебных управляющих символов (более 2 % выборки) означает бинарник — он уходит как `application/octet-stream`, иначе как `text/plain`. Проверка не читает файл целиком и не влияет на скорость.
- **`drag&drop` больше не фильтрует по белому списку.** В `m5a` (`dragover`) условие `CB("",w.type) || image/ || video/ || audio/ || application/pdf || xNa() || pNa.includes()` заменено на `w.kind==="file"`, а в обработчике `drop` убрано `CB(C.name,C.type)` перед `B.items.add(C)`. Именно второй фильтр молча съедал неподдерживаемые файлы: `CB` пропускает только MIME-префиксы `image/`/`video/`/`audio/`, `application/pdf`, резолверы `xNa`/`tB` и набор из 22 расширений `QNa`. Файл без расширения и с пустым `type` до валидатора не доходил вообще.
- **Предохранители вместо тихого сбоя**: пустой файл отклоняется с `File is empty`, файл больше 20 МБ — с `File size exceeds 20MB limit` (тот же потолок, что у zip и аудио). Обе ветки пишут событие `validation_check_failed` в аналитику, как и остальные отказы.
- **Лимит текстовых вложений 1 МБ → 10 МБ** (`Text file size exceeds 10MB limit`). Крупный лог или большой исходник больше не отваливается; ограничение выровнено с PDF и офисными документами.
- **Указатель файла для нативного пути сохранён**: после сборки `Media` вызывается `BB(m) && AB.set(B,m)` — если у файла есть реальный путь (`electronNative.getPathForFile` / `File.path`), он остаётся доступен модулю загрузки `v5a` и файл не дублируется в `inlineData` без необходимости.
- **Синхронизация**: `app/assets/web/generated/main.js` (репозиторий) и `/data/user/0/com.agyru.t2/files/web/generated/main.js` (живая копия) совпадают побайтово; cache-buster `./generated/main.js` → `?v=3.1.8` в обоих `index.html`.
- **Версия 3.1.8** (`versionCode` 33) в манифесте и «О приложении».
<!-- /RU -->

<!-- EN -->
**Attaching files of any type**

Previously the composer accepted only images, PDFs, office documents, zip, text, audio and video. Every other file — a script with an unknown extension, `Dockerfile`, `Makefile`, `.env`, a dump, a config, an unknown binary — hit the dead-end `Unsupported file format`. And often it never even reached that check: `drag&drop` dropped the file earlier.

- **Includes the fix from build 3.1.7** — the third-party provider converter fix (`liblanguage_server.so`, non-image `inlineData`) shipped in this release; 3.1.7 was an intermediate build and was not published separately;
- **Removed the `Unsupported file format` message** (`app/assets/web/generated/main.js`, the validator function `u5a`, terminal `else` branch). Instead of refusing, the generic attachment path runs: the file is read as an `ArrayBuffer`, packed into `I.MediaSchema` with an `inlineData` block and added to the message — the same path already supported types use.
- **Extended MIME resolver `agyMimeForName()`** — a new function in front of `u5a`. A table of ~120 extensions: code (`py`, `js`, `ts`, `tsx`, `go`, `rs`, `java`, `c`, `cpp`, `cs`, `rb`, `php`, `lua`, `kt`, `swift`, `dart`, `sql`, `proto`, `graphql`), configs (`json`, `jsonl`, `yaml`, `toml`, `ini`, `cfg`, `conf`, `properties`, `env`, `gradle`, `mk`, `dockerfile`, `gitignore`), markup and text (`md`, `rst`, `txt`, `log`, `csv`, `tsv`, `html`, `css`, `scss`, `xml`, `svg`, `tex`, `vtt`), scripts (`sh`, `bash`, `zsh`, `fish`, `bat`, `cmd`, `ps1`), archives (`zip`, `gz`, `tgz`, `tar`, `7z`, `rar`, `apk`), fonts (`ttf`, `otf`, `woff`, `woff2`), plus images, audio, video and office formats — the latter are needed when the browser reports an empty `File.type`.
- **Content-based detection**: if the type is still empty or equals `application/octet-stream`, the first 64 KB are inspected. The presence of zero bytes, `0x7F` or service control characters (more than 2 % of the sample) means a binary — it is sent as `application/octet-stream`, otherwise as `text/plain`. The check does not read the whole file and does not affect speed.
- **`drag&drop` no longer filters by an allow-list.** In `m5a` (`dragover`) the condition `CB("",w.type) || image/ || video/ || audio/ || application/pdf || xNa() || pNa.includes()` was replaced with `w.kind==="file"`, and in the `drop` handler `CB(C.name,C.type)` before `B.items.add(C)` was removed. It was precisely that second filter that silently ate unsupported files: `CB` lets through only the MIME prefixes `image/`/`video/`/`audio/`, `application/pdf`, the `xNa`/`tB` resolvers and a set of 22 extensions `QNa`. A file without an extension and with an empty `type` never reached the validator at all.
- **Guards instead of a silent failure**: an empty file is rejected with `File is empty`, a file larger than 20 MB with `File size exceeds 20MB limit` (the same ceiling as for zip and audio). Both branches record a `validation_check_failed` event in analytics, like all other rejections.
- **Text attachment limit raised from 1 MB to 10 MB** (`Text file size exceeds 10MB limit`). A large log or a big source file no longer fails; the restriction is now aligned with PDFs and office documents.
- **File handle for the native path preserved**: after building `Media`, `BB(m) && AB.set(B,m)` is called — if the file has a real path (`electronNative.getPathForFile` / `File.path`), it stays available to the upload module `v5a` and the file is not duplicated into `inlineData` needlessly.
- **Synchronisation**: `app/assets/web/generated/main.js` (repository) and `/data/user/0/com.agyru.t2/files/web/generated/main.js` (live copy) are byte-for-byte identical; cache-buster `./generated/main.js` → `?v=3.1.8` in both `index.html` files.
- **Version 3.1.8** (`versionCode` 33) in the manifest and in "About the app".
<!-- /EN -->

## v3.1.7 — 2026-11-15 (Фикс работы сторонних провайдеров со вложенными файлами)

<!-- RU -->
- **Устранена критическая ошибка сторонних провайдеров (OpenAI / DeepSeek / Claude / локальные серверы)**:
  - **Причина бага**: при отправке сообщения со вложенными файлами (скрипты `.py`, документы `.md`, код `.ts`/`.js`, файлы `.json`, `.pdf`, `.txt`) фронтенд создаёт в истории переписки объект `Media` с MIME-типом (`text/x-python`, `text/markdown` и т. д.) и блоком `inlineData`. При переключении на **стороннего провайдера** (OpenAI-совместимый протокол шлюза `AGY_LLM_GATEWAY_WIRE_PROTOCOL=openai`) встроенный конвертер ядра `liblanguage_server.so` (`convertRequestToOpenAI` / `AgentExecutor.Run`) ожидал в `inlineData` **исключительно картинки** (`image/*` — `0x667dfa8–0x667dfdc`). При встрече любого другого MIME-типа конвертер немедленно завершал работу ошибкой:
    `failed to convert request to OpenAI format: unsupported inline data mime type: "text/x-python": invalid argument`
    Из-за этого чат, в который был прикреплён скрипт или документ, перманентно крашился при любых последующих запросах к сторонним моделям (включая этап суммаризации контекста `context summarization`).
  - **Исправление ядра (`liblanguage_server.so`)**: в процедуре конвертации медиа-частей запроса (`0x667dfa8–0x667dfdc`) проверки длины MIME-типа (`b.lt`) и префикса `"image/"` (`tbz`) перенаправлены с блока генерации ошибки (`0x667e0b4`) на метку перехода к следующей части сообщения (`0x667ddbc`). Не-графические `inlineData` теперь безопасно пропускаются конвертером OpenAI-формата, запрос формируется корректно, а модель получает текстовый запрос и доступ к файлам на диске без сбоя.
  - Обновлены хеши SHA-256 в манифестах `app/assets/runtime/manifest.json` и `variants/bypass/assets/runtime/manifest.json`.
- **Сборка не публиковалась отдельно** — правки вошли в релиз 3.1.8; отдельного коммита у 3.1.7 нет, изменения зафиксированы вместе с 3.1.8;
- **Версия 3.1.7** (`versionCode` 32) в манифесте и «О приложении».
<!-- /RU -->

<!-- EN -->
- **Fixed a critical third-party provider bug (OpenAI / DeepSeek / Claude / local servers)**:
  - **Root cause**: when a message with attached files is sent (`.py` scripts, `.md` documents, `.ts`/`.js` code, `.json`, `.pdf`, `.txt` files), the frontend creates a `Media` object in the conversation history with a MIME type (`text/x-python`, `text/markdown`, etc.) and an `inlineData` block. When switching to a **third-party provider** (OpenAI-compatible gateway protocol `AGY_LLM_GATEWAY_WIRE_PROTOCOL=openai`), the built-in converter in the core `liblanguage_server.so` (`convertRequestToOpenAI` / `AgentExecutor.Run`) expected **images only** in `inlineData` (`image/*` — `0x667dfa8–0x667dfdc`). On encountering any other MIME type the converter immediately aborted with an error:
    `failed to convert request to OpenAI format: unsupported inline data mime type: "text/x-python": invalid argument`
    As a result, a conversation with an attached script or document crashed permanently on every subsequent request to third-party models (including the `context summarization` stage).
  - **Core fix (`liblanguage_server.so`)**: in the media-part conversion routine (`0x667dfa8–0x667dfdc`) the MIME-length check (`b.lt`) and the `"image/"` prefix check (`tbz`) were redirected from the error-generation block (`0x667e0b4`) to the label that jumps to the next message part (`0x667ddbc`). Non-image `inlineData` is now safely skipped by the OpenAI-format converter, the request is built correctly, and the model receives the text prompt plus access to the files on disk without failing.
  - SHA-256 hashes updated in the manifests `app/assets/runtime/manifest.json` and `variants/bypass/assets/runtime/manifest.json`.
- **Not published as a standalone build** — its changes shipped in release 3.1.8; 3.1.7 has no commit of its own, the changes were recorded together with 3.1.8;
- **Version 3.1.7** (`versionCode` 32) in the manifest and in "About the app".
<!-- /EN -->

## v3.1.6 — 2026-11-15 (Собственные звуки завершения: Bell и Portal)

<!-- RU -->
- **Объединённый релиз: включает правки 3.1.3, 3.1.4 и 3.1.5** — эти сборки выходили как промежуточные и отдельно не публиковались; всё, что в них было (гифка в старой переписке, «отрыв» чата от клавиатуры и его настоящая причина, положение гифки под ответом), собрано здесь;
- **Пресеты звука `Chime` и `Pop` больше не зависят от интернета**: раньше `SOUNDS` в `agy_fun_notify.js` указывал на `https://cdn.jsdelivr.net/gh/hyprwm/hyprland-assets@main/sounds/{chime,pop}.mp3`. Без сети `new Audio(url).play()` молча падал (ошибка гасилась пустым `catch`), а при наличии сети каждый показ гифки тянул файл со стороннего CDN;
- **в APK добавлены два собственных файла**: `app/assets/web/leostryx_bell.mp3` (31 808 Б) и `app/assets/web/leostryx_portal.mp3` (43 354 Б) — исходники `Bell.mp3` и `Portal.mp3` из каталога проекта. Они пакуются в APK штатным обходом `app/` в `rebuild.py`, отдельного кода сборки не потребовалось;
- **`SOUNDS`**: `pop → /leostryx_bell.mp3`, `chime → /leostryx_portal.mp3`. Ключи `pop`/`chime` намеренно оставлены прежними — в `localStorage` у пользователя уже может быть сохранён `agy.funDoneSound`, и смена ключей сбросила бы выбор на «Стандартный»;
- **подписи кнопок**: `🎵 Chime` → `🌀 Portal`, `💧 Pop` → `🛎 Bell` — теперь название пресета совпадает с именем файла;
- cache-buster `agy_fun_notify.js` → `?v=3.1.8`;
- **Версия 3.1.6** (`versionCode` 31) в манифесте и «О приложении».
<!-- /RU -->

<!-- EN -->
- **Merged release: includes the changes from 3.1.3, 3.1.4 and 3.1.5** — those builds were intermediate and were never published on their own; everything they contained (the gif in an old conversation, the chat detaching from the keyboard and its real cause, the gif position under the answer) is collected here;
- **The `Chime` and `Pop` sound presets no longer depend on the internet**: previously `SOUNDS` in `agy_fun_notify.js` pointed at `https://cdn.jsdelivr.net/gh/hyprwm/hyprland-assets@main/sounds/{chime,pop}.mp3`. Offline, `new Audio(url).play()` failed silently (the error was swallowed by an empty `catch`), and online every gif display pulled the file from a third-party CDN;
- **two of our own files added to the APK**: `app/assets/web/leostryx_bell.mp3` (31 808 B) and `app/assets/web/leostryx_portal.mp3` (43 354 B) — the sources `Bell.mp3` and `Portal.mp3` from the project directory. They are packed into the APK by the standard `app/` walk in `rebuild.py`, so no separate build code was needed;
- **`SOUNDS`**: `pop → /leostryx_bell.mp3`, `chime → /leostryx_portal.mp3`. The `pop`/`chime` keys are deliberately kept as before — a user may already have `agy.funDoneSound` stored in `localStorage`, and renaming the keys would reset their choice to "Standard";
- **button captions**: `🎵 Chime` → `🌀 Portal`, `💧 Pop` → `🛎 Bell` — the preset name now matches the file name;
- cache-buster `agy_fun_notify.js` → `?v=3.1.8`;
- **Version 3.1.6** (`versionCode` 31) in the manifest and in "About the app".
<!-- /EN -->

## v3.1.5 — 2026-11-15 (Гифка встаёт вплотную под текстом ответа)

<!-- RU -->
- **Мем-гифка больше не «улетает» в низ экрана**: она вставлялась после всего списка сообщений (`div.mx-auto.w-full` → за `[ref=contentRef]`), а **внешний контейнер последнего хода** в бандле получает `min-height: calc(100cqh - 50px)` (у `autoscroll-viewport` стоит `container-type: size`). Из-за этого последний ход растянут почти на всю высоту ленты, и всё, что вставлено после него, оказывалось у нижней кромки вьюпорта — гифка отрывалась от текста примерно на пол-экрана, хотя в ленте между ними ничего нет;
- **`agy_fun_notify.js`**: новый поиск `lastTurnContent()` — берётся `[data-turn-content="latest"]` (внутренний `flex flex-col gap-0.5 w-full`), и гифка добавляется **в конец последнего хода**, сразу под `[aria-label="Agent response"]`. Это flex-столбец по высоте содержимого, поэтому растянутость хода больше ни на что не влияет;
- заодно: удаление старой гифки ищется по всему документу (`.agy-fun-chat`), а не только внутри контейнера; отступы карточки уменьшены (`margin: 8px auto 4px` вместо `14px auto`);
- fallback-ветки (без `[data-turn-content]`) сохранены — вставка перед блоком ввода или в конец контейнера;
- cache-buster `agy_fun_notify.js` → `?v=3.1.7`;
- **Сборка не публиковалась отдельно** — APK этой версии не выпускался, правки вошли в релиз 3.1.6;
- **Версия 3.1.5** (`versionCode` 30) в манифесте и «О приложении».
<!-- /RU -->

<!-- EN -->
- **The meme gif no longer "flies away" to the bottom of the screen**: it was inserted after the whole message list (`div.mx-auto.w-full` → behind `[ref=contentRef]`), while **the outer container of the last turn** gets `min-height: calc(100cqh - 50px)` in the bundle (`autoscroll-viewport` has `container-type: size`). Because of this the last turn is stretched to almost the full height of the feed, and anything inserted after it ended up at the bottom edge of the viewport — the gif was torn away from the text by about half a screen, even though nothing sits between them in the feed;
- **`agy_fun_notify.js`**: new lookup `lastTurnContent()` — it takes `[data-turn-content="latest"]` (the inner `flex flex-col gap-0.5 w-full`) and the gif is appended **to the end of the last turn**, directly under `[aria-label="Agent response"]`. That is a flex column sized by its content, so the stretched turn no longer affects anything;
- as a bonus: removal of the old gif now searches the whole document (`.agy-fun-chat`) instead of only inside the container; the card margins were reduced (`margin: 8px auto 4px` instead of `14px auto`);
- the fallback branches (without `[data-turn-content]`) are preserved — insertion before the input block or at the end of the container;
- cache-buster `agy_fun_notify.js` → `?v=3.1.7`;
- **Not published as a standalone build** — no APK was produced for this version, its changes shipped in release 3.1.6;
- **Version 3.1.5** (`versionCode` 30) in the manifest and in "About the app".
<!-- /EN -->

## v3.1.4 — 2026-11-15 (Настоящая причина «отрыва» чата от клавиатуры)

<!-- RU -->
Диагностика 3.1.3 была неверной: правки `installScrollGuard()` и `html,body,#root{overflow:hidden}` лечили документ, который при открытии IME **вообще не скроллится**.

- **Найден реальный виновник — `[data-testid="conversation-view"]`**:
  - в бандле `generated/main.js` этот узел рендерится как `flex h-full min-h-0 flex-col items-center relative overflow-y-auto` и содержит **соседями** и ленту сообщений (`autoscroll-viewport` внутри `div.relative.flex.flex-col.flex-1.grow.h-full.w-full.min-h-0`), и строку ввода (`agent-input-box`, `shrink-0`);
  - то есть это **второй, внешний скролл-контейнер, внутри которого лежит предок каретки**. Chromium при появлении клавиатуры прокручивает ближайший скроллируемый предок, чтобы показать каретку — прокручивался именно этот блок: вся панель чата уезжала вверх вместе с полем ввода, а клавиатура оставалась на месте. Отсюда и ощущение «чат открепился от контейнера»;
- **`agy_ru.css`**: `[data-testid="conversation-view"] { overflow: hidden !important; }` (блок с подробным комментарием над правилом). `overscroll-behavior: contain` для него сохранён;
- **`agy_ru.js`**: добавлен сторож `pinConvoScroll()` — обнуляет `scrollTop` / `scrollLeft` у всех `conversation-view`; вызывается из capture-обработчика `scroll` и в начале `nudge()`;
- **`index.html`**: в `<meta name="viewport">` добавлен `interactive-widget=resizes-content` — без него `100dvh` в WebView не уменьшается под IME и оболочка приложения остаётся высотой в полный экран (переменная `--agy-vvh` вычислялась в `installViewport()`, но нигде не использовалась);
- **cache-buster'ы**: `agy_ru.css` → `?v=3.1.7`, `agy_ru.js` → `?v=3.1.7`;
- **Сборка не публиковалась отдельно** — APK этой версии не выпускался, правки вошли в релиз 3.1.6;
- **Версия 3.1.4** (`versionCode` 29) в манифесте и «О приложении».
<!-- /RU -->

<!-- EN -->
The 3.1.3 diagnosis was wrong: the `installScrollGuard()` changes and `html,body,#root{overflow:hidden}` treated a document that **does not scroll at all** when the IME opens.

- **The real culprit found — `[data-testid="conversation-view"]`**:
  - in the `generated/main.js` bundle this node renders as `flex h-full min-h-0 flex-col items-center relative overflow-y-auto` and contains **as siblings** both the message feed (`autoscroll-viewport` inside `div.relative.flex.flex-col.flex-1.grow.h-full.w-full.min-h-0`) and the input row (`agent-input-box`, `shrink-0`);
  - that is, it is a **second, outer scroll container, and the caret's ancestor lives inside it**. When the keyboard appears, Chromium scrolls the nearest scrollable ancestor to reveal the caret — this very block was scrolled: the whole chat panel slid up together with the input field while the keyboard stayed in place. Hence the feeling that "the chat detached from its container";
- **`agy_ru.css`**: `[data-testid="conversation-view"] { overflow: hidden !important; }` (a block with a detailed comment above the rule). Its `overscroll-behavior: contain` is preserved;
- **`agy_ru.js`**: added the guard `pinConvoScroll()` — it zeroes `scrollTop` / `scrollLeft` on every `conversation-view`; it is called from the capture `scroll` handler and at the start of `nudge()`;
- **`index.html`**: added `interactive-widget=resizes-content` to `<meta name="viewport">` — without it `100dvh` does not shrink under the IME inside WebView and the app shell stays a full screen tall (the `--agy-vvh` variable was computed in `installViewport()` but never used);
- **cache-busters**: `agy_ru.css` → `?v=3.1.7`, `agy_ru.js` → `?v=3.1.7`;
- **Not published as a standalone build** — no APK was produced for this version, its changes shipped in release 3.1.6;
- **Version 3.1.4** (`versionCode` 29) in the manifest and in "About the app".
<!-- /EN -->

## v3.1.3 — 2026-11-15 (Исправления: гифка в старых чатах, «отрыв» чата от клавиатуры)

<!-- RU -->
- **Мем-гифка завершения больше не появляется в старых переписках**:
  - Удалена отложенная очередь показа (`pendingChatGif` / `watchChatTimer`): раньше после завершения задачи вне чата гифка «ждала» до 30 секунд и затем вставлялась в любой открытый диалог — включая старую переписку, открытую позже.
  - Триггер переписан на конечный автомат: отправка запроса (`send-button` или Enter в поле ввода) → агент занят (`input-send-button-cancel-tooltip` / `agent-loading`) → пауза после последней активности (`GetTurnDiff`) 4,2 с.
  - Гифка показывается только в той переписке, где отправлялся запрос: `data-cascade-id` у `conversation-view` сравнивается с идентификатором на момент отправки. При несовпадении — `chatInsert:other-chat -> skip`, при отсутствии чата — `chatInsert:not-on-chat-screen -> skip` (без откладывания).
  - Enter не считается отправкой, если после нажатия текст остался в поле ввода (`skip:enter-not-sent`).
  - Кнопка «Показать пример» в «Оформление → Мем-гифки» всегда показывает предпросмотр поверх экрана и не блокируется 12-секундным кулдауном.
- **Чат больше не «отрывается» от контейнера при появлении клавиатуры**:
  - `agy_ru.css`: `html`, `body`, `#root` — `overflow: hidden`, у `conversation-view`, `autoscroll-viewport` и `agent-input-box` — `overscroll-behavior: contain`; прокрутка больше не «перетекает» на документ во время IME-анимации.
  - `web_optimizations.js`: новый патч `installScrollGuard()` — на любое событие `scroll` документа и `visualViewport` (`scroll` / `resize`) возвращает `scrollTop` / `scrollLeft` в 0.
  - Вставка гифки прокручивает только список сообщений (`autoscroll-viewport`) и мгновенно (`scrollTop = scrollHeight`), без `smooth`-анимации всей панели чата.
  - Обновлены cache-buster'ы `agy_ru.css`, `web_optimizations.js`, `agy_fun_notify.js` (`?v=3.1.6`), чтобы WebView не держал старые файлы.
  - ⚠️ **Пометка из 3.1.4:** эти правки причину не устраняли — документ при открытии IME не скроллится вообще. Реальный виновник — `conversation-view` (см. раздел v3.1.4).
- **Сборка не публиковалась отдельно** — правки вошли в релиз 3.1.6 вместе с исправлениями 3.1.4 и 3.1.5; отдельного коммита у 3.1.3 нет;
- **Версия 3.1.3** (`versionCode` 28) в манифесте и «О приложении».
<!-- /RU -->

<!-- EN -->
- **The completion meme gif no longer appears in old conversations**:
  - Removed the deferred display queue (`pendingChatGif` / `watchChatTimer`): previously, after a task finished outside the chat, the gif "waited" up to 30 seconds and then was inserted into whatever dialog was open — including an old conversation opened later.
  - The trigger was rewritten as a state machine: request sent (`send-button` or Enter in the input field) → agent busy (`input-send-button-cancel-tooltip` / `agent-loading`) → pause after the last activity (`GetTurnDiff`) of 4.2 s.
  - The gif is shown only in the conversation where the request was sent: `data-cascade-id` of `conversation-view` is compared with the identifier captured at send time. On mismatch — `chatInsert:other-chat -> skip`, when no chat is open — `chatInsert:not-on-chat-screen -> skip` (no deferral).
  - Enter is not treated as a send if text remained in the input field after the keypress (`skip:enter-not-sent`).
  - The "Show a preview" button in "Appearance → Meme gifs" always shows the preview as an overlay and is not blocked by the 12-second cooldown.
- **The chat no longer "detaches" from its container when the keyboard appears**:
  - `agy_ru.css`: `html`, `body`, `#root` — `overflow: hidden`; `conversation-view`, `autoscroll-viewport` and `agent-input-box` — `overscroll-behavior: contain`; scrolling no longer "spills over" onto the document during the IME animation.
  - `web_optimizations.js`: new patch `installScrollGuard()` — on any `scroll` event of the document and of `visualViewport` (`scroll` / `resize`) it resets `scrollTop` / `scrollLeft` to 0.
  - Inserting the gif scrolls only the message list (`autoscroll-viewport`) and does it instantly (`scrollTop = scrollHeight`), without a `smooth` animation of the whole chat panel.
  - Cache-busters updated for `agy_ru.css`, `web_optimizations.js`, `agy_fun_notify.js` (`?v=3.1.6`) so the WebView does not keep old files.
  - ⚠️ **Note added in 3.1.4:** these changes did not remove the cause — the document does not scroll at all when the IME opens. The real culprit is `conversation-view` (see the v3.1.4 section).
- **Not published as a standalone build** — its changes shipped in release 3.1.6 together with the 3.1.4 and 3.1.5 fixes; 3.1.3 has no commit of its own;
- **Version 3.1.3** (`versionCode` 28) in the manifest and in "About the app".
<!-- /EN -->

## v3.1.2 — 2026-11-14 (Мем-гифки в чате при завершении задач, стабильность сборки)

<!-- RU -->
- **Мем-гифки при завершении задач агента (в переписке)**:
  - Добавлена функция показа мем-анимации прямо в ленте чата (`[data-testid="conversation-view"]`) над строкой ввода.
  - Настоящие анимированные GIF-пресеты: Nice (Майкл Розен), DiCaprio (аплодисменты), Bateman (улыбка), Deadpool (Very Nice), Jeremiah Johnson (одобрительный кивок).
  - Поддержка пользовательских GIF/видео через ввод URL и предпросмотр в настройках «Оформление».
  - Конвертация в data URI через FileReader с предзагрузкой при старте — мгновенный рендер без сетевых задержек и SSL-ограничений WebView.
  - Умный триггер завершения задач: срабатывает строго после отправки запроса пользователем (`SendUserCascadeMessage` / Enter) и паузы стриминга (`GetTurnDiff`).
  - Полное устранение ложных срабатываний: при листании истории или открытии старых диалогов гифка не показывается.
  - Аварийный kill-switch (`agyFunSafeMode=1`) и полная изоляция триггеров в try/catch.
- **Оптимизация упаковки исходников в rebuild.py**:
  - Исключены директории `.git` и `dist` из архива исходников `Leostryx-repo.zip`, что уменьшило размер архива с 750 МБ до 275 МБ.
  - Ликвидированы зависания терминала и генерация мусорных временных файлов `zi*` на диске.
<!-- /RU -->

<!-- EN -->
- **Meme gifs when an agent task finishes (inside the conversation)**:
  - Added a function that shows the meme animation right in the chat feed (`[data-testid="conversation-view"]`) above the input row.
  - Real animated GIF presets: Nice (Michael Rosen), DiCaprio (applause), Bateman (smile), Deadpool (Very Nice), Jeremiah Johnson (approving nod).
  - Support for custom GIF/video via URL input with a preview in the "Appearance" settings.
  - Conversion to a data URI via FileReader with preloading at startup — instant rendering without network delays and without WebView SSL restrictions.
  - Smart completion trigger: fires strictly after the user has sent a request (`SendUserCascadeMessage` / Enter) and streaming has paused (`GetTurnDiff`).
  - Complete elimination of false positives: the gif is not shown when scrolling through history or opening old dialogs.
  - An emergency kill-switch (`agyFunSafeMode=1`) and full isolation of the triggers inside try/catch.
- **Optimised source packing in rebuild.py**:
  - The `.git` and `dist` directories are excluded from the `Leostryx-repo.zip` source archive, which shrank it from 750 MB to 275 MB.
  - Terminal freezes and the generation of junk temporary `zi*` files on disk were eliminated.
<!-- /EN -->

## v3.1.1 fix — 2026-11-14 (Исправления: плавный прогресс обновления, статус Gradle)

<!-- RU -->
- **Версия повышена до 3.1.1** (versionName/versionCode в манифесте, «О приложении»).
- **Плавный прогресс загрузки в встроенном обновлении** («О приложении → Обновить»):
  - Процент больше не «прыгает» (0 → 7 → 100): добавлен интерполяционный тикер (lerp, шаг 100 мс), который плавно доводит отображаемое значение до реального прогресса загрузки.
  - Интервал опроса прогресса сокращён с 350 до 250 мс; по завершении загрузки прогресс гарантированно доводится до 100%.
- **Статус Gradle: кнопка «Переключить» вместо «Установить» для скачанных версий**:
  - Подтверждена и зафиксирована передача `@@gradle-cached` в статусе «Инструментов»: скачанная в `$HOME/gradle-dist`, но неактивная версия Gradle всегда помечается бейджем «Скачана — переключение мгновенное» и кнопкой «Переключить» (мгновенное переключение симлинком, без повторного скачивания).
<!-- /RU -->

<!-- EN -->
- **Version raised to 3.1.1** (versionName/versionCode in the manifest, "About the app").
- **Smooth download progress in the built-in updater** ("About the app → Update"):
  - The percentage no longer "jumps" (0 → 7 → 100): an interpolation ticker was added (lerp, 100 ms step) that smoothly brings the displayed value up to the real download progress.
  - The progress polling interval was cut from 350 to 250 ms; when the download completes, the progress is guaranteed to reach 100%.
- **Gradle status: a "Switch" button instead of "Install" for downloaded versions**:
  - Passing `@@gradle-cached` in the "Tools" status is confirmed and locked in: a Gradle version downloaded into `$HOME/gradle-dist` but not active is always marked with the badge "Downloaded — switching is instant" and a "Switch" button (instant switch via a symlink, with no re-download).
<!-- /EN -->

## v3.1.0 — 2026-11-12 (Стабильный базовый релиз: устранение фризов прикрепления файлов, шторка, стеклянные окна)

<!-- RU -->
- **Диагностика и починка битых build-tools (главный баг Leostryx)**:
  - `status` в «Инструментах» теперь определяет, где установлен SDK (`@@sdkhome`): общее хранилище (`/storage/...`, noexec — ELF-бинарники оттуда не запускаются, `aidl` падает с «Permission denied») или внутреннее (`$HOME/android-sdk`). При shared-пути показывается предупреждение с рекомендацией переустановить SDK во внутреннее хранилище и указать `sdk.dir` на внутренний путь.
  - Обнаружение битых заглушек (`@@stub`): `aidl`/`apksigner`/`d8` с чужим shebang (например `#!/data/user/0/com.agr/...` от другой песочницы) помечаются в статусе.
  - Новая операция `repairbt` (кнопка «Починить»): перепривязывает `aidl/aapt/aapt2/zipalign/d8/apksigner` во всех `build-tools/*` на рабочие бинарники из `$PREFIX/bin` (настоящий aarch64 ELF `aidl`; `d8`/`apksigner` через `java` из PATH), оригиналы сохраняются как `.agy-original`.

- **Новый блок «Gradle & AGP» в «Настройки → Инструменты»**:
  - Выбор версии Gradle (8.9 / 8.14.7 / 9.1.0 / 9.9.1) через сворачиваемый селектор «Версии ▼» — по аналогии с Android-платформами и Build-tools. Дистрибутив скачивается с `services.gradle.org` в `$HOME/gradle-dist`, симлинк `$PREFIX/bin/gradle` переключается на выбранную версию (пакетный Gradle резервируется как `.agy-original`, мосты с `JAVA_TOOL_OPTIONS`/`GRADLE_OPTS` обновляются автоматически). Кнопка «Удалить» возвращает пакетный Gradle.
  - **Мультивыбор Gradle**: можно выбрать несколько версий сразу — устанавливаются все выбранные (каждая скачивается/кэшируется в `$HOME/gradle-dist`), активной становится последняя выбранная. Исправлен баг, при котором выбиралась только последняя версия из отмеченных.
  - **Кэширование версий**: скачанные версии Gradle сохраняются в `$HOME/gradle-dist` и переключаются мгновенно (симлинк) без повторного скачивания. В статусе добавлен `@@gradle-cached`, в UI скачанная, но неактивная версия помечается бейджем «Скачана — переключение мгновенное».
  - Из блока «Java и Kotlin» удалён дубль пункта Gradle — установка Gradle только через отдельный блок «Gradle & AGP»; пресет «Android-приложение (Gradle)» теперь ставит Gradle 8.14.7.
  - **Авто-выбор версии Gradle** («Gradle (авто)»): версия подбирается автоматически исходя из проекта — 1) из `gradle/wrapper/gradle-wrapper.properties` (distributionUrl), 2) из заметки AGP `# AGY-AGP:` в `AGENTS.md` (минимально совместимая), 3) последняя стабильная с `services.gradle.org/versions/current` (fallback 9.9.1 без сети).
  - Выбор версии Android Gradle Plugin (8.7.3 / 9.0.0): записывает совместимость (AGP 8.x → Gradle ≥ 8.9, JDK 17; AGP 9.x → Gradle ≥ 9.1, JDK 17+) в `AGENTS.md` проекта (идемпотентное обновление блока `# AGY-AGP:`), чтобы агент использовал корректные версии.
  - В статусе добавлены `@@gradle-active` (активная версия Gradle) и `@@agp-active` (выбранная AGP).

- **Мгновенное открытие меню медиа («+») без сдвига контейнера**:
  - Устранён сдвиг контейнера влево и появление полосы справа: функция блокировки скролла Base UI (`GMa` в `main.js`) уменьшала ширину `body` на 15px (`calc(100vw - 15px)`). Зафиксирована ширина `width: "100%"` и добавлены защитные правила в `agy_ru.css`.
  - Ликвидирована задержка открытия попапа: событие `pointerdown` на кнопке «+» обрабатывается мгновенно в кадре 0 без ожидания синтетического click, а фоновая загрузка кастомных скриптов агента отложена на 60мс через `setTimeout`.
- **Стабильная работа чата и агентов в фоне (без обрывов при сворачивании)**:
  - В `AppLifecycle.smali` порог `onTrimMemory` увеличен с 10 (`0xa`) до 80 (`0x50`, `TRIM_MEMORY_COMPLETE`). Сворачивание приложения (`TRIM_MEMORY_UI_HIDDEN = 20`) больше не вызывает очистку кэша WebView и агрессивный GC.
  - В `WebSettingsFactory.smali` включён `setOffscreenPreRaster(true)` для поддержания конвейера отрисовки WebView в фоновом режиме.
  - В `agy_ru.js` добавлен фоновый keep-alive аудиолуп на время активной генерации: сигнализирует Chromium о приоритетной медиа-сессии, предотвращая засыпание JS event loop и разрыв стриминговых fetch/SSE соединений.
- **Выбор шрифтов интерфейса в Настройки › Оформление**:
  - Блок «Шрифт интерфейса»: выпадающий список выбора выровнен по ширине на 100% блока предпросмотра, убрано усечение названий (`max-width: 140px`).
  - Каталог из 9 открытых шрифтов без нарушения авторских прав (лицензии SIL OFL 1.1, Apache 2.0, Ubuntu Font Licence) с одинаково выверенной поддержкой кириллицы и латиницы:
    1. *Системный (По умолчанию)* — Roboto / MiSans;
    2. *Inter* — эталонный современный UI-гротеск (SIL OFL);
    3. *JetBrains Mono* — специализированный шрифт для кода и редакторов (SIL OFL);
    4. *Fira Code* — моноширинный шрифт с лигатурами (SIL OFL);
    5. *Roboto* — нативный Android-гротеск (Apache 2.0);
    6. *Geist* — технический геометрический гротеск (SIL OFL);
    7. *Montserrat* — геометрический акцидентный гротеск (SIL OFL);
    8. *Ubuntu* — гуманистический гротеск с отличной читаемостью (Ubuntu Licence);
    9. *PT Root UI* — шрифт, специально созданный для цифровой кириллицы (SIL OFL).
  - Мгновенное применение через CSS-токены `--default-font-family`, `--font-sans`, `--font-mono` и синхронизация в `theme-bootstrap.js` до первой отрисовки страницы без мелькания (FOUT).
- **Мгновенное прикрепление файлов («Attach File» / «+») без задержек и черного экрана**:
  - Полностью устранён чёрный экран при открытии проводника: удалён нативный сброс анимации переходов `overridePendingTransition(0, 0)`, который уничтожал поверхность окна `MainActivity` до того, как DocumentsUI успевал отрисовать первый кадр. Теперь фоновая активность сохраняется плавно до появления окна выбора файла.
  - Устранена задержка открытия проводника DocumentsUI: заменён медленный массив из 50 MIME-типов (`accept={PYb}`) на прямой `*/*`, что исключило построение тяжелых SQL-фильтров в системном ContentProvider.
  - **Кнопка «Медиа» больше не тормозит**: `MainActivity.onShowFileChooser` переведён с `ACTION_GET_CONTENT` на `ACTION_OPEN_DOCUMENT`. `GET_CONTENT` сначала поднимает системный диалог выбора приложения, и только потом DocumentsUI — это и была задержка в несколько секунд; `OPEN_DOCUMENT` открывает файловый менеджер сразу, как и кнопка «Папка» (`OPEN_DOCUMENT_TREE`).
  - Побочный, но важный эффект: `takePersistableUriPermission()` в `onActivityResult` теперь работает корректно — постоянные разрешения выдаются только для URI, полученных через `OPEN_DOCUMENT`.
  - Исключена рассинхронизация soft-keyboard: убран синхронный `hideSoftInputFromWindow` перед запуском `startActivityForResult`, предотвращая лишний рефлоу окна.
  - В `main.js` клик по элементу контекстного меню выполняется без лишней синхронной работы, что позволяет меню Radix UI плавно закрыться до появления нативного файлового диалога.
  - **Вторая причина тормозов «Медиа»** — список из ~50 MIME-типов в `accept` у общего поля ввода: пункт «Медиа» переиспользует инпут композера (`accept={PYb}`), тогда как «Папка» использует отдельный голый `webkitdirectory`-инпут. Нативный `onShowFileChooser` всё равно открывает `*/*` и игнорирует `accept`, поэтому список был чистой нагрузкой и удалён из бандла (`PYb` схлопнут до wildcard-MIME). В `agy_ru.js` осталась только регресс-защита: если длинный список вернётся с обновлением бандла, он схлопывается на клике. Клик при этом **не перехватывается** — `preventDefault`/`stopPropagation` не вызываются, диалог открывает сам React, поэтому кнопка «Медиа» работает и в тех случаях, когда синтетический путь не срабатывает.
  - Устранён бесконечный спиннер терминала при инициализации xterm.
  - Оптимизирован рефлоу в `agy_ru.js` (замена `innerText` на `textContent`).
- **Чип `/browser` и упоминания удаляются тапом**:
  - `/browser` вставляется не текстом, а inline-узлом Lexical `beautifulMention`, поэтому нативный Backspace рядом с ним не удалял его.
  - В `agy_ru.js` добавлен перехват клика по чипу: удаление через API самого редактора (`__lexicalEditor` → `editor.update()` → `node.remove()`), а если API недоступен — синтетический `Backspace` сразу после каретки, с повтором через 130 мс.
- **Клавиатура открывается сразу после вложения и вставки чипа**:
  - `focusEditor()` возвращает фокус в `[contenteditable='true']` внутри `[data-testid='agent-input-box']` через 120 мс после появления `[data-testid='input-attachment']` и через 140 мс после клика по пунктам Mentions / Actions / Browser.
  - Кнопки `+`, селектор модели, щит и микрофон по-прежнему не открывают клавиатуру — защита `guard` не менялась.
- **Выразительная прозрачность стеклянных окон и списков (Glass UI)**:
  - Плотность стекла: **0.88** в тёмных темах и **0.72** в светлых. 0.88 — исторически «идеальная» плотность из эталонного коммита: сквозь попап читаются карточки и текст, но панель остаётся плотной и не «плывёт».
  - Поверхность стекла — **ровно `--background` активной темы**, без подмешивания `--primary`. Акцент в поверхности давал грязный оттенок, не совпадающий с фоном (Monokai уходил в оливковый, Dracula — в фиолетовый), поэтому `--primary` остаётся только в рамке, ховере, активном состоянии и тени.
  - В светлых темах фон темы **затемняется на 12 %** перед наложением альфы: белое стекло поверх белой страницы физически не даёт видимой прозрачности ни при какой альфе (`C = α·255 + (1−α)·255 = 255`).
  - Затемнение считается в `updateGlassTheme()` один раз, поэтому светлые темы получают ровно ту же видимую прозрачность, что и тёмные. CSS-фолбэки `--agy-glass-surface` синхронизированы с этими числами, чтобы стекло не вспыхивало другим оттенком до первого кадра JS.
  - `backdrop-filter` принудительно отключён (`none !important`) на всех стеклянных слоях: требование — **чистая прозрачность без размытия**, а не матовое стекло.
  - Устранены непрозрачные участки («местами»): селектор `[class*="animate-slideIn"]` и очистка внутренних слоев применены универсально ко всем попапам вне зависимости от родительского z-index, исключая перекрытие белыми непрозрачными слоями.
  - Восстановлена естественная геометрия выпадающих списков Base UI в Настройках без вылетов за границы экрана.
- **Сессия больше не обрывается при уходе в фон и блокировке экрана**:
  - **Причина.** На MIUI/HyperOS включён `mDozeAfterScreenOff=true`: Doze стартует сразу после гашения экрана и блокирует приложению сеть. Передний сервис и `PARTIAL_WAKE_LOCK` держат CPU, но не спасают поток `core ↔ gateway`, поэтому активный чат рвался, а после разблокировки оставался «мёртвым». Пакета не было в исключениях энергосбережения (`dumpsys deviceidle whitelist`).
  - **Восстановление при возврате.** `agy_ru.js` подписан на `agy:host-resume` (событие приходит из `WebViewLifecycle.resume()`) и `resume`: заново поднимает silent-media keep-alive, если чат выполняется, и диспатчит синтетический `online`, чтобы стрим-хелпер `$i` в `main.js` сделал немедленный ретрай вместо ожидания следующего тика.
  - **Исключение из Doze.** В `agy_tools.sh` добавлена операция `power`: через Shizuku (`rish`) проверяет `dumpsys deviceidle whitelist` и при необходимости выполняет `cmd deviceidle whitelist +com.agyru.t2`, затем пишет состояние в лог (`@@power … whitelisted=yes|no|no-rish`). Без Shizuku операция честно сообщает `no-rish` и ничего не меняет.
  - **Тихий автозапуск.** `agy_ru.js` вызывает операцию не чаще одного раза в 6 часов (`localStorage["agyPowerExemptCheck"]`) и только пишет `console.warn`, если исключение получить не удалось — никаких диалогов и новых экранов.
  - **Медиа-сессия.** После гашения экрана система обычно сносит silent-audio сессию, из-за чего следующий уход в фон оставался без защиты — теперь она пересоздаётся при каждом возврате в приложение.
- **Уведомления подтверждения из шторки больше не спамят**:
  - Пока приложение **открыто** — уведомления из шторки не отправляются вообще
    (`nativeNotifications.send` пропускает отправку при `!document.hidden`);
  - Полностью удалено лишнее пассивное уведомление «Leostryx — Агент работает / Задача выполняется в фоне…»:
    в шторке уже горит постоянный статус ядра «Leostryx core running», дублирующие уведомления удалены;
  - Одно и то же ожидающее подтверждение уведомляет **один раз** (дедупликация
    по тексту сниппета, а не по DOM-кнопке, которую React пересоздаёт);
  - После разрешения подтверждения уведомление из шторки **автоматически
    отменяется**;
  - События завершения `agent-finished-*` теперь всегда пассивные — без кнопок
    «Разрешить / Продолжить».
- **Логотип акцентного цвета на сплэш-скрине и при запуске приложения**:
  - `tools/brand.py` динамически считывает активный цвет пользователя (`#ec4899`) и тинтирует
    `res/drawable-nodpi-v4/splash_logo.png`, иконки лаунчера и уведомлений в выбранный акцент;
  - Нативный экран загрузки ОС Android 12+ (SplashScreen) отображает рысь в розовом цвете;
  - `theme-bootstrap.js` мгновенно применяет переменные акцента (`--primary`, `--accent`)
    из `localStorage["agyBrandConfig"]` до первой отрисовки страницы;
  - `brand_logo.js` распознаёт `props.color: true` на экране входа/запуска и
    гарантированно перекрашивает логотип в брендовый акцентный цвет.
- **Селектор моделей — разделители и названия провайдеров**:
  - Кастомные модели (`RXb`) получили селекторные атрибуты `data-testid="model-selector-item"`
    и `data-model-label`;
  - Метаданные `__agyProviderSpecs` и `cKa` теперь содержат `providerName` и `providerType`;
  - Модели в секции Custom автоматически группируются по провайдерам;
  - Перед моделями каждого провайдера отображаются четкие разделители и названия
    (OpenAI, Claude, Gemini и др.).
- **Исправлен фейковый чат с точкой на экране «Проекты»** при переключении провайдера:
  - Устранена утечка пустого `conversationId` в состоянии моделей `fKa` (`main.js`);
  - Запрещена фоновая отправка завершающих heads-up уведомлений при открытом приложении.
- **Java-сторона (`AgyShade`)**: булев параметр `needsAction` теперь реально
  управляет добавлением кнопок (раньше игнорировался и кнопки добавлялись
  всегда); добавлен `Notification.Builder.setOnlyAlertOnce(true)` — обновление
  уведомления больше не «прыгает» шторкой повторно.
- **Полное руководство по исправленным багам** оформлено в отдельном документе:
  [`docs/BUGFIXES_3.1.0.md`](docs/BUGFIXES_3.1.0.md).
<!-- /RU -->

<!-- EN -->
**Stable base release: file-attachment freezes fixed, notification shade, glass windows**

- **Diagnosis and repair of broken build-tools (the main Leostryx bug)**:
  - `status` in "Tools" now detects where the SDK is installed (`@@sdkhome`): shared storage (`/storage/...`, noexec — ELF binaries cannot be executed from there and `aidl` dies with "Permission denied") or internal storage (`$HOME/android-sdk`). With a shared path a warning is shown recommending reinstalling the SDK into internal storage and pointing `sdk.dir` at the internal path.
  - Detection of broken stubs (`@@stub`): `aidl`/`apksigner`/`d8` with a foreign shebang (for example `#!/data/user/0/com.agr/...` from another sandbox) are flagged in the status.
  - New operation `repairbt` (the "Repair" button): re-binds `aidl/aapt/aapt2/zipalign/d8/apksigner` in every `build-tools/*` to working binaries from `$PREFIX/bin` (a real aarch64 ELF `aidl`; `d8`/`apksigner` via `java` from PATH); the originals are kept as `.agy-original`.

- **New "Gradle & AGP" block in "Settings → Tools"**:
  - Gradle version selection (8.9 / 8.14.7 / 9.1.0 / 9.9.1) through a collapsible "Versions ▼" selector — mirroring Android platforms and Build-tools. The distribution is downloaded from `services.gradle.org` into `$HOME/gradle-dist`, the `$PREFIX/bin/gradle` symlink is switched to the selected version (the packaged Gradle is preserved as `.agy-original`, the `JAVA_TOOL_OPTIONS`/`GRADLE_OPTS` bridges are updated automatically). The "Delete" button restores the packaged Gradle.
  - **Gradle multi-select**: several versions can be chosen at once — all selected ones are installed (each downloaded/cached in `$HOME/gradle-dist`) and the last selected one becomes active. Fixed a bug where only the last of the ticked versions was installed.
  - **Version caching**: downloaded Gradle versions are kept in `$HOME/gradle-dist` and switch instantly (symlink) with no re-download. `@@gradle-cached` was added to the status; in the UI a downloaded but inactive version is marked with the badge "Downloaded — switching is instant".
  - The duplicate Gradle entry was removed from the "Java and Kotlin" block — Gradle is installed only through the dedicated "Gradle & AGP" block; the "Android app (Gradle)" preset now installs Gradle 8.14.7.
  - **Automatic Gradle version selection** ("Gradle (auto)"): the version is picked automatically from the project — 1) from `gradle/wrapper/gradle-wrapper.properties` (distributionUrl), 2) from the AGP note `# AGY-AGP:` in `AGENTS.md` (the minimum compatible one), 3) the latest stable from `services.gradle.org/versions/current` (fallback 9.9.1 when offline).
  - Android Gradle Plugin version selection (8.7.3 / 9.0.0): writes the compatibility matrix (AGP 8.x → Gradle ≥ 8.9, JDK 17; AGP 9.x → Gradle ≥ 9.1, JDK 17+) into the project's `AGENTS.md` (idempotent update of the `# AGY-AGP:` block) so the agent uses the correct versions.
  - `@@gradle-active` (active Gradle version) and `@@agp-active` (selected AGP) were added to the status.

- **Instant opening of the media menu ("+") without shifting the container**:
  - Removed the container shift to the left and the stripe appearing on the right: Base UI's scroll-lock helper (`GMa` in `main.js`) shrank `body` width by 15px (`calc(100vw - 15px)`). The width is pinned to `width: "100%"` and defensive rules were added to `agy_ru.css`.
  - The popup opening delay is gone: the `pointerdown` event on the "+" button is handled instantly on frame 0 without waiting for a synthetic click, and the background loading of custom agent scripts is deferred by 60 ms via `setTimeout`.
- **Stable chat and agent operation in the background (no drops when minimising)**:
  - In `AppLifecycle.smali` the `onTrimMemory` threshold was raised from 10 (`0xa`) to 80 (`0x50`, `TRIM_MEMORY_COMPLETE`). Minimising the app (`TRIM_MEMORY_UI_HIDDEN = 20`) no longer triggers a WebView cache purge and aggressive GC.
  - `setOffscreenPreRaster(true)` was enabled in `WebSettingsFactory.smali` to keep the WebView rendering pipeline alive in the background.
  - A background keep-alive audio loop was added in `agy_ru.js` while generation is active: it signals Chromium that a priority media session exists, preventing the JS event loop from sleeping and the streaming fetch/SSE connections from dropping.
- **Interface font selection in Settings › Appearance**:
  - "Interface font" block: the dropdown is aligned to 100% of the preview block's width and name truncation is gone (`max-width: 140px`).
  - A catalogue of 9 open fonts with no copyright issues (SIL OFL 1.1, Apache 2.0, Ubuntu Font Licence) and equally verified Cyrillic and Latin coverage:
    1. *System (Default)* — Roboto / MiSans;
    2. *Inter* — the reference modern UI grotesque (SIL OFL);
    3. *JetBrains Mono* — a typeface purpose-built for code and editors (SIL OFL);
    4. *Fira Code* — a monospaced font with ligatures (SIL OFL);
    5. *Roboto* — the native Android grotesque (Apache 2.0);
    6. *Geist* — a technical geometric grotesque (SIL OFL);
    7. *Montserrat* — a geometric display grotesque (SIL OFL);
    8. *Ubuntu* — a humanist grotesque with excellent legibility (Ubuntu Licence);
    9. *PT Root UI* — a font created specifically for digital Cyrillic (SIL OFL).
  - Instant application through the CSS tokens `--default-font-family`, `--font-sans`, `--font-mono` and synchronisation in `theme-bootstrap.js` before the first paint, with no flicker (FOUT).
- **Instant file attachment ("Attach File" / "+") with no delays and no black screen**:
  - The black screen when opening the file picker is completely gone: the native transition-animation reset `overridePendingTransition(0, 0)` was removed — it destroyed `MainActivity`'s window surface before DocumentsUI could render its first frame. The background activity now survives smoothly until the file chooser appears.
  - The DocumentsUI opening delay is gone: the slow array of 50 MIME types (`accept={PYb}`) was replaced with a plain `*/*`, which avoided building heavy SQL filters in the system ContentProvider.
  - **The "Media" button no longer lags**: `MainActivity.onShowFileChooser` was switched from `ACTION_GET_CONTENT` to `ACTION_OPEN_DOCUMENT`. `GET_CONTENT` first raises the system app-picker dialog and only then DocumentsUI — that was the several-second delay; `OPEN_DOCUMENT` opens the file manager immediately, exactly like the "Folder" button (`OPEN_DOCUMENT_TREE`).
  - A side effect, but an important one: `takePersistableUriPermission()` in `onActivityResult` now works correctly — persistent permissions are only granted for URIs obtained through `OPEN_DOCUMENT`.
  - Soft-keyboard desynchronisation eliminated: the synchronous `hideSoftInputFromWindow` before `startActivityForResult` was removed, preventing an extra window reflow.
  - In `main.js` a click on a context-menu item now runs without extra synchronous work, letting the Radix UI menu close smoothly before the native file dialog appears.
  - **The second cause of "Media" lag** — the list of ~50 MIME types in the shared input field's `accept`: the "Media" item reuses the composer input (`accept={PYb}`), whereas "Folder" uses a separate bare `webkitdirectory` input. Native `onShowFileChooser` opens `*/*` anyway and ignores `accept`, so the list was pure overhead and was removed from the bundle (`PYb` collapsed to a wildcard MIME). What remains in `agy_ru.js` is only regression protection: if the long list returns with a bundle update, it is collapsed on click. The click itself is **not intercepted** — `preventDefault`/`stopPropagation` are not called and React opens the dialog, so the "Media" button also works in cases where the synthetic path fails.
  - The endless terminal spinner during xterm initialisation is fixed.
  - Reflow in `agy_ru.js` optimised (`innerText` replaced with `textContent`).
- **The `/browser` chip and mentions are deleted by tapping**:
  - `/browser` is inserted not as text but as a Lexical inline node `beautifulMention`, so a native Backspace next to it did not delete it.
  - A click interceptor on the chip was added in `agy_ru.js`: deletion goes through the editor's own API (`__lexicalEditor` → `editor.update()` → `node.remove()`), and if that API is unavailable a synthetic `Backspace` is sent right after the caret, repeated after 130 ms.
- **The keyboard opens immediately after attaching a file or inserting a chip**:
  - `focusEditor()` returns focus to `[contenteditable='true']` inside `[data-testid='agent-input-box']` 120 ms after `[data-testid='input-attachment']` appears and 140 ms after a click on the Mentions / Actions / Browser items.
  - The `+` button, the model selector, the shield and the microphone still do not open the keyboard — the `guard` protection is unchanged.
- **Expressive transparency of the glass windows and lists (Glass UI)**:
  - Glass density: **0.88** in dark themes and **0.72** in light ones. 0.88 is historically the "ideal" density from the reference commit: cards and text read through the popup, yet the panel stays dense and does not "float".
  - The glass surface is **exactly `--background` of the active theme**, with no `--primary` mixed in. The accent in the surface produced a dirty tint that clashed with the background (Monokai drifted olive, Dracula purple), so `--primary` now remains only in the border, hover, active state and shadow.
  - In light themes the theme background is **darkened by 12 %** before the alpha is composited: white glass over a white page physically produces no visible transparency at any alpha (`C = α·255 + (1−α)·255 = 255`).
  - The darkening is computed once in `updateGlassTheme()`, so light themes get exactly the same visible transparency as dark ones. The CSS fallbacks of `--agy-glass-surface` are synced to these numbers so the glass does not flash a different tint before the first JS frame.
  - `backdrop-filter` is force-disabled (`none !important`) on every glass layer: the requirement is **clean transparency without blur**, not frosted glass.
  - Opaque patches ("in places") eliminated: the `[class*="animate-slideIn"]` selector and the clearing of inner layers are applied universally to all popups regardless of the parent z-index, ruling out coverage by opaque white layers.
  - The natural geometry of Base UI dropdowns in Settings is restored, with no overflow beyond the screen edges.
- **The session no longer drops when the app goes to the background or the screen locks**:
  - **Cause.** MIUI/HyperOS ships with `mDozeAfterScreenOff=true`: Doze starts as soon as the screen turns off and blocks the app's network. The foreground service and the `PARTIAL_WAKE_LOCK` keep the CPU alive but do not save the `core ↔ gateway` stream, so an active chat broke and stayed "dead" after unlocking. The package was not in the battery-saving allow-list (`dumpsys deviceidle whitelist`).
  - **Recovery on return.** `agy_ru.js` subscribes to `agy:host-resume` (the event comes from `WebViewLifecycle.resume()`) and to `resume`: it restarts the silent-media keep-alive if a chat is running and dispatches a synthetic `online` so the stream helper `$i` in `main.js` retries immediately instead of waiting for the next tick.
  - **Exemption from Doze.** A new `power` operation was added to `agy_tools.sh`: through Shizuku (`rish`) it checks `dumpsys deviceidle whitelist` and, if needed, runs `cmd deviceidle whitelist +com.agyru.t2`, then writes the state to the log (`@@power … whitelisted=yes|no|no-rish`). Without Shizuku the operation honestly reports `no-rish` and changes nothing.
  - **Silent autostart.** `agy_ru.js` calls the operation no more than once every 6 hours (`localStorage["agyPowerExemptCheck"]`) and only writes `console.warn` if the exemption could not be obtained — no dialogs and no new screens.
  - **Media session.** After the screen turns off the system usually tears down the silent-audio session, leaving the next background trip unprotected — it is now recreated on every return to the app.
- **Confirmation notifications from the shade no longer spam**:
  - While the app is **open**, shade notifications are not sent at all
    (`nativeNotifications.send` skips sending when `!document.hidden`);
  - The superfluous passive notification "Leostryx — Agent is working / A task is running in the background…" was removed entirely:
    the shade already shows the persistent core status "Leostryx core running", so duplicate notifications are gone;
  - The same pending confirmation notifies **once** (deduplication
    by snippet text rather than by the DOM button React recreates);
  - Once a confirmation is resolved, the shade notification is **cancelled
    automatically**;
  - The `agent-finished-*` completion events are now always passive — without
    "Allow / Continue" buttons.
- **Accent-coloured logo on the splash screen and at app launch**:
  - `tools/brand.py` dynamically reads the user's active colour (`#ec4899`) and tints
    `res/drawable-nodpi-v4/splash_logo.png`, the launcher icons and the notification icons to the selected accent;
  - The native Android 12+ boot screen (SplashScreen) shows the lynx in pink;
  - `theme-bootstrap.js` applies the accent variables (`--primary`, `--accent`)
    from `localStorage["agyBrandConfig"]` instantly, before the first paint;
  - `brand_logo.js` recognises `props.color: true` on the sign-in/launch screen and
    reliably recolours the logo to the brand accent.
- **Model selector — separators and provider names**:
  - Custom models (`RXb`) received the selector attributes `data-testid="model-selector-item"`
    and `data-model-label`;
  - The `__agyProviderSpecs` and `cKa` metadata now carry `providerName` and `providerType`;
  - Models in the Custom section are grouped by provider automatically;
  - Before each provider's models, clear separators and names are displayed
    (OpenAI, Claude, Gemini and others).
- **Fixed the fake chat with a dot on the "Projects" screen** when switching provider:
  - An empty `conversationId` leak in the model state `fKa` (`main.js`) is eliminated;
  - Background sending of closing heads-up notifications while the app is open is forbidden.
- **Java side (`AgyShade`)**: the boolean `needsAction` parameter now genuinely
  controls whether buttons are added (previously it was ignored and buttons were added
  always); `Notification.Builder.setOnlyAlertOnce(true)` was added — updating a
  notification no longer re-raises the shade.
- **The complete guide to the fixed bugs** is written up in a separate document:
  [`docs/BUGFIXES_3.1.0.md`](docs/BUGFIXES_3.1.0.md).
<!-- /EN -->

## v3.0.9 — 2026-11-11 (Comprehensive Fixes & System Integrations)

> **Примечание к архивным APK.** В этом релизе все четыре опубликованных APK имеют одинаковую SHA-256. По именам Standard и Bypass выбрать разные варианты невозможно.


<!-- RU -->
- **Восстановление истинной прозрачности и матового стекла (Frosted Glass)**:
  - Исправлены CSS-переменные `--popover`, `--card` и `--background` для обеих тем (светлой и тёмной);
  - Добавлено принудительное размытие `backdrop-filter: blur(22px) saturate(180%) !important` на все шторки, меню, поповеры и диалоги без перекрытия фоновыми подложками.
- **Обновление номера билда при установке поверх**:
  - В бинарном `AndroidManifest.xml` обновлены атрибуты `versionCode` (до 25) и `versionName` (до "3.0.9");
  - Номер версии теперь корректно обновляется в информации о приложении и контекстном меню ярлыка Android.
- **Динамическое переключение значка на рабочем столе Android**:
  - В `agy_tools.sh` (`op_brand`) добавлено мгновенное переключение активного `activity-alias` (`LauncherOwl`, `LauncherLynx`, `LauncherLsx`, `LauncherAngularX`) через `pm` и Shizuku (`rish`), позволяя иконке на рабочем столе сразу менять стиль.
- **Устранение региональной блокировки аккаунтов**:
  - Решена проблема «Этот аккаунт не может использовать Leostryx»: бинарник `liblanguage_server.so` с обходом региональных ограничений интегрирован напрямую в базу приложения `app/`;
  - Встроенный установщик обновлений теперь в первую очередь скачивает `-bypass.apk`.
- **Автоматическое закрытие устаревшего уведомления о моделях Claude**:
  - Полностью переписан сканер закрытия уведомлений в `agy_ru.js`: диалог с предупреждением о переходе на версии 5.5 от 2 ноября мгновенно скрывается вместе с оверлеем и подтверждается по кнопке.
- **Пакеты zip и unzip в категории «Архивы»**:
  - Пакеты `zip` и `unzip` перенесены в раздел «Архивы» каталога инструментов над остальными форматами.
- **Полные краткие описания для всех пакетов**:
  - Добавлены краткие описания на русском и английском языках для всех пакетов (`make`, `cmake`, `ninja`, `pkg-config`, `pip`, `kotlin`, `maven`, `rust`, `go`, `git`, `gh`, `openssh`, `curl`, `wget`, `jq`, `ripgrep`, `fd`, `tree`, SDK platforms и build-tools).
- **Исправление установки Android SDK (37.x)**:
  - Для preview/canary платформ (`android-37.0`, `android-37.1`) и `build-tools;37.0.0` в `op_sdk` автоматически подключается флаг `--channel=3` (canary) в `sdkmanager`.
- **Кнопка вызова субагентов в чате**:
  - Полностью переработан механизм встраивания кнопки 🤖 в панель ввода чата: многоуровневый поиск панели инструментов с резервными селекторами и автоматическим восстановлением при переходах между чатами.
<!-- /RU -->

<!-- EN -->
- **Restoring genuine transparency and frosted glass**:
  - The CSS variables `--popover`, `--card` and `--background` are fixed for both themes (light and dark);
  - `backdrop-filter: blur(22px) saturate(180%) !important` is force-applied to all sheets, menus, popovers and dialogs without being covered by background layers.
- **Build number updated when installing over an existing version**:
  - The `versionCode` (to 25) and `versionName` (to "3.0.9") attributes are updated in the binary `AndroidManifest.xml`;
  - The version number now updates correctly in the app info screen and in the Android shortcut context menu.
- **Dynamic switching of the desktop icon**:
  - Instant switching of the active `activity-alias` (`LauncherOwl`, `LauncherLynx`, `LauncherLsx`, `LauncherAngularX`) through `pm` and Shizuku (`rish`) was added to `agy_tools.sh` (`op_brand`), letting the desktop icon change style immediately.
- **Removal of the regional account lock**:
  - The "This account cannot use Leostryx" problem is solved: the `liblanguage_server.so` binary with the regional restriction bypass is integrated directly into the app base `app/`;
  - The built-in updater now downloads `-bypass.apk` first.
- **Automatic dismissal of the outdated Claude models notification**:
  - The notification-closing scanner in `agy_ru.js` was fully rewritten: the warning dialog about moving to version 5.5 dated 2 November is dismissed instantly along with its overlay and confirmed by the button.
- **`zip` and `unzip` packages in the "Archives" category**:
  - The `zip` and `unzip` packages were moved to the "Archives" section of the tools catalogue above the other formats.
- **Full short descriptions for all packages**:
  - Short descriptions in Russian and English were added for all packages (`make`, `cmake`, `ninja`, `pkg-config`, `pip`, `kotlin`, `maven`, `rust`, `go`, `git`, `gh`, `openssh`, `curl`, `wget`, `jq`, `ripgrep`, `fd`, `tree`, SDK platforms and build-tools).
- **Fix for installing the Android SDK (37.x)**:
  - For preview/canary platforms (`android-37.0`, `android-37.1`) and `build-tools;37.0.0`, the `--channel=3` (canary) flag is now passed to `sdkmanager` automatically in `op_sdk`.
- **Subagent invocation button in the chat**:
  - The mechanism for embedding the 🤖 button into the chat input panel was fully reworked: a multi-level toolbar search with fallback selectors and automatic recovery when switching between chats.
<!-- /EN -->

## v3.0.8 — 2026-11-11 (Leostryx In-App Updater & UI Polish)

<!-- RU -->
- **Переключатель акцентного цвета логотипов и значков**:
  - В раздел «Настройки › Оформление» добавлен переключатель «Перекрашивать логотипы и значки»;
  - В выключенном состоянии (по умолчанию) все 4 логотипа (Owl, Lynx, LSX, Angular X) и системные иконки сохраняют свои оригинальные дизайнерские цвета, полностью соответствующие иконке приложения на рабочем столе Android;
  - При включении переключателя логотипы и значки тонируются выбранным пользователем акцентным цветом.
- **Матовое стекло (Frosted Glass) в светлой теме**:
  - Исправлена непрозрачность в светлой теме: системная переменная `--popover` настроена на `rgba(255, 255, 255, 0.88)` с эффектом размытия `backdrop-filter: blur(22px) saturate(180%)`;
  - Все всплывающие меню, списки и карточки получили аутентичный полупрозрачный вид как в тёмной, так и в светлой теме.
- **Возврат оригинального селектора моделей и исправление шторок**:
  - Селектор выбора моделей возвращён к оригинальной полноценной нижней шторке (как в билдах до 3.0.6);
  - Верхняя правая кнопка в чате (шторка рабочей области: файлы, терминал, история, артефакты) теперь открывается в виде полноценной боковой/нижней шторки без ошибочного сжатия в компактный попап;
  - Исправлено зависание и схлопывание в узкую полоску окна настроек из главного меню.
- **Быстрый вызов субагентов прямо в чате**:
  - В панель инструментов поля ввода чата добавлена кнопка вызова субагентов (🤖) со всплывающим меню быстрого выбора;
  - По нажатию на субагента в поле ввода автоматически вставляется префикс `@<имя_субагента> `;
  - При вызове субагента из раздела «Настройки › Кастомизация › Субагенты» шторка настроек корректно закрывается перед фокусировкой на поле ввода.
- **Встроенная система обновлений и автоматическая установка (In-App Updater)**:
  - Добавлено системное разрешение `android.permission.REQUEST_INSTALL_PACKAGES` в `AndroidManifest.xml` для установки обновлений из приложения;
  - В нативный мост `AgyTools` добавлен метод `installApk(path)` с вызовом системного `PackageInstaller` через `AppFileProvider`;
  - Устранено дублирование кнопок обновления: теперь кнопка одна и плавно меняет состояние: «Проверить обновления» → «Скачать обновление (vX.X.X)» → отображение прогресса скачивания в процентах (`Скачивание… X%`) → «Обновить и установить»;
  - По завершении скачивания автоматически запускается системный установщик пакетов, а повторное нажатие кнопки повторно вызывает установку;
  - Добавлен fallback через elevated Shizuku (`rish`) и `pm install -r`.
- Пересборка и подпись релизных APK `Leostryx-3.0.8-standard.apk` и `Leostryx-3.0.8-bypass.apk`.
<!-- /RU -->

<!-- EN -->
- **Accent colour toggle for logos and icons**:
  - A "Recolour logos and icons" toggle was added to "Settings › Appearance";
  - When off (the default), all 4 logos (Owl, Lynx, LSX, Angular X) and the system icons keep their original designer colours, fully matching the app icon on the Android home screen;
  - Turning the toggle on tints the logos and icons with the accent colour chosen by the user.
- **Frosted glass in the light theme**:
  - Opacity in the light theme is fixed: the system variable `--popover` is set to `rgba(255, 255, 255, 0.88)` with the blur effect `backdrop-filter: blur(22px) saturate(180%)`;
  - All popup menus, lists and cards now have an authentic translucent look in both dark and light themes.
- **Restoring the original model selector and fixing the sheets**:
  - The model selector is back to the original full-height bottom sheet (as in builds before 3.0.6);
  - The top-right button in the chat (the workspace sheet: files, terminal, history, artifacts) now opens as a proper side/bottom sheet instead of being wrongly collapsed into a compact popup;
  - Fixed the freeze and the collapse into a narrow strip of the settings window opened from the main menu.
- **Quick subagent invocation right in the chat**:
  - A subagent button (🤖) with a quick-selection popup menu was added to the chat input toolbar;
  - Tapping a subagent inserts the prefix `@<subagent_name> ` into the input field automatically;
  - When a subagent is invoked from "Settings › Customizations › Subagents", the settings sheet now closes correctly before focus moves to the input field.
- **Built-in update system and automatic installation (In-App Updater)**:
  - The system permission `android.permission.REQUEST_INSTALL_PACKAGES` was added to `AndroidManifest.xml` to allow installing updates from inside the app;
  - A method `installApk(path)` calling the system `PackageInstaller` through `AppFileProvider` was added to the native `AgyTools` bridge;
  - Duplicate update buttons removed: there is now one button whose state changes smoothly: "Check for updates" → "Download update (vX.X.X)" → download progress as a percentage (`Downloading… X%`) → "Update and install";
  - When the download completes the system package installer launches automatically, and pressing the button again re-triggers the installation;
  - A fallback through elevated Shizuku (`rish`) and `pm install -r` was added.
- Rebuild and signing of the release APKs `Leostryx-3.0.8-standard.apk` and `Leostryx-3.0.8-bypass.apk`.
<!-- /EN -->

## v3.0.7 — 2026-11-10 (Leostryx UI & Fluidity Polish)

<!-- RU -->
- **Адаптация селектора выбора моделей к темам и прозрачности** — панель выбора модели (`[data-testid="model-selector-panel"]`, `.agy-model-menu`) теперь полностью интегрирована в дизайн-систему тем:
  - Поддержка матового стекла (frosted glass) с фоном `var(--agy-glass-surface)`, эффектом `backdrop-filter: blur(22px) saturate(190%)` и тонкой границей `var(--agy-glass-border)`;
  - Гармоничный вид как в тёмной (`rgba(26, 26, 30, 0.84)`), так и в светлой (`rgba(255, 255, 255, 0.82)`) теме;
  - Корректная стилизация пунктов выбора моделей и параметров effort с закруглёнными углами и подсветкой при наведении.
- **Истинная прозрачность выпадающих списков и попапов в светлой теме** — устранены непрозрачные сплошные белые подложки во всех выпадающих меню, Radix Popper контейнерах, контекстных списках и всплывающих окнах:
  - Дочерние контейнеры `div`, `ul`, `section` внутри всплывающих окон очищены от перекрывающего непрозрачного фона (`background-color: transparent !important`);
  - Эффект матового стекла (blur + saturation) теперь беспрепятственно отображается во всех всплывающих элементах интерфейса в светлой теме.
- **Мгновенное и плавное открытие проводника файлов (+ / Медиа)** — устранены рывки, чёрный экран, полоса сбоку и задержки при выборе файлов:
  - В нативном слое `MainActivity` убран медленный системный посредник `Intent.createChooser` при открытии медиа/файлов;
  - Добавлено принудительное скрытие экранной клавиатуры перед запуском диалога файлов;
  - Отключена рывковая анимация окон Android (`overridePendingTransition(0, 0)`), благодаря чему проводник открывается моментально и абсолютно плавно.
- **Плавное опускание чата при скрытии клавиатуры** — устранена визуальная задержка и пустой цветной заполнитель на месте закрывающейся клавиатуры:
  - Высота корневого WebView жестко привязана к размеру окна (`height: 100% !important`), минуя задержки пересчета dynamic viewport units Chromium (`dvh`);
  - Синхронизировано обновление переменной `--agy-vvh` при изменении `visualViewport`;
  - В обработчике закрытия клавиатуры отключены искусственные задержки и рывки прокрутки (`nudgeSeries`), благодаря чему чат опускается мгновенно и без артефактов.
- Пересборка и подпись релизных APK `Leostryx-3.0.7-standard.apk` и `Leostryx-3.0.7-bypass.apk`.
<!-- /RU -->

<!-- EN -->
- **Model selector adapted to themes and transparency** — the model selection panel (`[data-testid="model-selector-panel"]`, `.agy-model-menu`) is now fully integrated into the theme design system:
  - Frosted glass support with the `var(--agy-glass-surface)` background, the `backdrop-filter: blur(22px) saturate(190%)` effect and the thin `var(--agy-glass-border)` border;
  - A harmonious look in both the dark (`rgba(26, 26, 30, 0.84)`) and the light (`rgba(255, 255, 255, 0.82)`) theme;
  - Correct styling of the model and effort items with rounded corners and a hover highlight.
- **Genuine transparency of dropdowns and popups in the light theme** — opaque solid white layers are eliminated in all dropdown menus, Radix Popper containers, context lists and popups:
  - The child `div`, `ul`, `section` containers inside popups are cleared of the covering opaque background (`background-color: transparent !important`);
  - The frosted glass effect (blur + saturation) now shows through unimpeded in all popup elements of the light theme.
- **Instant and smooth opening of the file picker (+ / Media)** — jerks, the black screen, the side stripe and the delays when picking files are gone:
  - The slow system mediator `Intent.createChooser` was removed from the native `MainActivity` layer when opening media/files;
  - The on-screen keyboard is now force-hidden before the file dialog starts;
  - The jerky Android window animation is disabled (`overridePendingTransition(0, 0)`), so the picker opens instantly and perfectly smoothly.
- **Smooth chat lowering when the keyboard is hidden** — the visual delay and the empty coloured filler where the closing keyboard was are gone:
  - The root WebView height is hard-bound to the window size (`height: 100% !important`), bypassing the delayed recomputation of Chromium's dynamic viewport units (`dvh`);
  - Updating the `--agy-vvh` variable is synchronised with `visualViewport` changes;
  - The artificial delays and scroll jerks (`nudgeSeries`) are disabled in the keyboard-close handler, so the chat lowers instantly and without artefacts.
- Rebuild and signing of the release APKs `Leostryx-3.0.7-standard.apk` and `Leostryx-3.0.7-bypass.apk`.
<!-- /EN -->

## v3.0.6 — 2026-11-10 (Leostryx Major Update)

<!-- RU -->
- **Субагенты (Subagents) и каталог агентов в 1 клик** — в «Настройки › Кастомизация» добавлена новая вкладка «Субагенты»:
  - Просмотр списка встроенных (`self`, `research`, `image-generator`) и пользовательских субагентов с бейджами прав (`write`, `mcp`, `subagents`) и модели (`inherit`, `pro`, `flash`, `flash_lite`);
  - Создание, редактирование и удаление субагентов с автоматической синхронизацией в правила агента (`~/.gemini/config/rules/custom_subagents.md`);
  - Встроенный каталог готовых субагентов (Code Reviewer, Android Debugger, Security Auditor, Test Engineer, Docs Architect) с быстрой установкой;
  - Кнопка «Вызвать в чате» для моментальной вставки команды субагента в поле ввода;
  - Fallback-маршрутизация в `AgyGateway`: автоматическое перенаправление абстрактных моделей субагентов (`inherit`, `flash`, `pro`) на настроенную модель провайдера без ошибок 404.
- **Уведомления агента в шторке Android с прямым ответом и подтверждением** — реализован нативный мост `AgyShade` и канал высокой важности `agy_agent_chat`:
  - Раскрывающиеся уведомления (`BigTextStyle`) с вопросами и статусом работы агента;
  - Поле прямого ввода (`RemoteInput`) по кнопке «Ответить» в шторке — ответ сразу печатается и отправляется в чат;
  - Кнопка «Разрешить / Продолжить» для мгновенного подтверждения запросов действий без открытия приложения;
  - Двойная доставка: мгновенный JS-мост через `BroadcastReceiver` + очередь `pollReplies` при сворачивании WebView.
- **Оптимизация энергопотребления, скорости и памяти** — глубокая оптимизация рантайма и компонентов:
  - `WebSettings`: отключена избыточная внеэкранная предрастеризация (`setOffscreenPreRaster(false)`), экономящая 30–50% GPU и RAM на длинных переписках;
  - Go-ядро (`CoreEnvironment`): флаг `madvdontneed=1` в `GODEBUG` для немедленного возврата страниц RAM ядру Android, ограничение `GOMEMLIMIT=384MiB` и `GOGC=50`;
  - Очистка памяти в `AppLifecycle.trimMemory` и `WebViewLifecycle.freeMemory` (очистка кэша Chromium и GC при `onTrimMemory >= 10`);
  - `AgyVosk`: автоматическое освобождение 50+ МБ языковой модели из RAM при остановке голосового распознавания.
- **Фирменный баннер с рысью (Lynx)** — заменён баннер репозитория (`assets/leostryx-banner.svg`) в неоновом стиле с акцентной палитрой `#0b84ff` и маскотом рыси.
- **Устранение автоматического сброса на модель Gemini 4 Argon** — исправлена фоновая логика проверки моделей в `main.js`, сбрасывавшая выбранную пользователем модель (Gemini 3.8 Flash и другие) на дефолтный Argon.
- **Динамическая перекраска иконок и логотипа** — выбор акцентного цвета в оформлении теперь перекрашивает не только кнопки, но и логотип рыси, шапку и ключевые иконки через `brand_logo.js` и динамические стили;
- **Расширение лимитов нативного моста AgyTools** — лимит длины аргументов увеличен с 600 до 65536 символов, разрешены спецсимволы `|` и `#` (устранена ошибка `ERR:arg` при сохранении больших навыков и субагентов);
- Пересборка и подпись релизных APK `Leostryx-3.0.6-standard.apk` и `Leostryx-3.0.6-bypass.apk`.
<!-- /RU -->

<!-- EN -->
- **Subagents and a one-click agent catalogue** — a new "Subagents" tab was added to "Settings › Customizations":
  - Viewing the list of built-in (`self`, `research`, `image-generator`) and user-defined subagents with permission badges (`write`, `mcp`, `subagents`) and model badges (`inherit`, `pro`, `flash`, `flash_lite`);
  - Creating, editing and deleting subagents with automatic synchronisation into the agent rules (`~/.gemini/config/rules/custom_subagents.md`);
  - A built-in catalogue of ready-made subagents (Code Reviewer, Android Debugger, Security Auditor, Test Engineer, Docs Architect) with one-click installation;
  - An "Invoke in chat" button that instantly inserts the subagent command into the input field;
  - Fallback routing in `AgyGateway`: abstract subagent models (`inherit`, `flash`, `pro`) are automatically redirected to the configured provider model instead of failing with 404.
- **Agent notifications in the Android shade with direct reply and confirmation** — the native `AgyShade` bridge and the high-importance `agy_agent_chat` channel were implemented:
  - Expandable notifications (`BigTextStyle`) with the agent's questions and work status;
  - A direct-input field (`RemoteInput`) behind the "Reply" button in the shade — the reply is typed and sent to the chat immediately;
  - An "Allow / Continue" button for instant confirmation of action requests without opening the app;
  - Dual delivery: an instant JS bridge through a `BroadcastReceiver` plus a `pollReplies` queue when the WebView is backgrounded.
- **Power, speed and memory optimisation** — a deep optimisation of the runtime and components:
  - `WebSettings`: the redundant offscreen pre-rasterisation is disabled (`setOffscreenPreRaster(false)`), saving 30–50% GPU and RAM on long conversations;
  - Go core (`CoreEnvironment`): the `madvdontneed=1` flag in `GODEBUG` for immediate return of RAM pages to the Android kernel, plus the `GOMEMLIMIT=384MiB` and `GOGC=50` limits;
  - Memory cleanup in `AppLifecycle.trimMemory` and `WebViewLifecycle.freeMemory` (Chromium cache purge and GC at `onTrimMemory >= 10`);
  - `AgyVosk`: automatic release of the 50+ MB speech model from RAM when voice recognition stops.
- **Branded lynx banner** — the repository banner (`assets/leostryx-banner.svg`) was replaced with a neon-style one using the accent palette `#0b84ff` and the lynx mascot.
- **Removal of the automatic reset to the Gemini 4 Argon model** — the background model-check logic in `main.js` that reset the user's chosen model (Gemini 3.8 Flash and others) to the default Argon is fixed.
- **Dynamic recolouring of icons and the logo** — choosing an accent colour in the appearance settings now recolours not only the buttons but also the lynx logo, the header and the key icons, through `brand_logo.js` and dynamic styles;
- **Extended limits of the native AgyTools bridge** — the argument length limit was raised from 600 to 65536 characters, and the special characters `|` and `#` are allowed (fixing the `ERR:arg` error when saving large skills and subagents);
- Rebuild and signing of the release APKs `Leostryx-3.0.6-standard.apk` and `Leostryx-3.0.6-bypass.apk`.
<!-- /EN -->

## v3.0.5 — 2026-11-10 (Leostryx Release)

<!-- RU -->
- **Нативное переключение иконки рабочего стола без пересборки APK** — в манифест добавлены 4 `activity-alias` (`IconPack1Activity`..`IconPack4Activity`) и нативный мост `Android.setIconPack(token, packId)` (`IconPackSwitcher`), меняющий иконку лончера на лету из раздела «Настройки › Оформление»;
- **Живой векторный логотип и динамический акцентный цвет** — выбор логотипа (Сова, Рысь, LSX, Angular X) и акцентного цвета в «Оформлении» мгновенно перекрашивает SVG-логотипы на экране входа, в верхней панели, в превью настроек и все акцентные кнопки интерфейса (`--primary` с приоритетом над пресетами тем);
- **Полный брендинг экрана входа и локализации («Добро пожаловать в Leostryx»)** — обновлены идентификаторы продукта в React-бандле (`main.js`), словаре `agy_i18n.js` (включая полный перевод раздела резервного копирования «Бэкап»), `agy_tools.js`, `agy_mcp.js`, `agy_export_session.js` и заголовке диагностики (`=== Leostryx Diagnostics ===`);
- **Стабильная работа в фоне и устранение обрыва долгих задач** — отключён агрессивный 120-секундный сторож `AGY-P2-16` в `bridge.core.js` (который ошибочно разрывал реактивный канал `StreamCascadeReactiveUpdates` по совпадению `/cascade/i`), а в нативном слое (`WebViewLifecycle`, `AppLifecycle`, `LauncherIconSwitcher`) отключена заморозка таймеров `pauseTimers()`, сброс памяти `freeMemory()` и переключение компонентов при сворачивании приложения;
- **Чистый старт без мелькания экрана ошибки диагностики** — в `startup_ready.js` убран немедленный вызов `Android.onUiError` на некритичных стартовых промисах, а в `agy_tools.sh` добавлена автоочистка поля `skills` в `plugin.json` (устранён спам `customization.go` в `core.log`);
- Пересборка и подпись `Leostryx-3.0.5-standard.apk` и `Leostryx-3.0.5-bypass.apk` (`versionCode 22`).
<!-- /RU -->

<!-- EN -->
- **Native desktop icon switching without rebuilding the APK** — 4 `activity-alias` entries (`IconPack1Activity`..`IconPack4Activity`) were added to the manifest, plus the native bridge `Android.setIconPack(token, packId)` (`IconPackSwitcher`), which changes the launcher icon on the fly from "Settings › Appearance";
- **Live vector logo and dynamic accent colour** — choosing a logo (Owl, Lynx, LSX, Angular X) and an accent colour in "Appearance" instantly recolours the SVG logos on the sign-in screen, in the top bar, in the settings preview, and all accent buttons of the interface (`--primary` takes priority over the theme presets);
- **Full branding of the sign-in screen and localisation ("Welcome to Leostryx")** — product identifiers were updated in the React bundle (`main.js`), the `agy_i18n.js` dictionary (including the full translation of the "Backup" section), `agy_tools.js`, `agy_mcp.js`, `agy_export_session.js` and the diagnostics header (`=== Leostryx Diagnostics ===`);
- **Stable background operation and no dropping of long tasks** — the aggressive 120-second watchdog `AGY-P2-16` in `bridge.core.js` is disabled (it wrongly tore down the reactive channel `StreamCascadeReactiveUpdates` on a `/cascade/i` match), and on the native side (`WebViewLifecycle`, `AppLifecycle`, `LauncherIconSwitcher`) the timer freeze `pauseTimers()`, the memory reset `freeMemory()` and the component switching on app minimisation are turned off;
- **Clean start without the diagnostics error screen flashing** — the immediate `Android.onUiError` call on non-critical startup promises was removed from `startup_ready.js`, and automatic cleanup of the `skills` field in `plugin.json` was added to `agy_tools.sh` (removing the `customization.go` spam in `core.log`);
- Rebuild and signing of `Leostryx-3.0.5-standard.apk` and `Leostryx-3.0.5-bypass.apk` (`versionCode 22`).
<!-- /EN -->

## v3.0.4 — 2026-11-10 (Leostryx Patch Release)

<!-- RU -->
- **Разделители провайдеров в селекторе моделей** — модели из разных провайдеров (OpenAI-совместимые, Claude/Anthropic, Gemini-совместимые) теперь сгруппированы с заголовками провайдера;
- **Проверка отображения всех выбранных моделей** — все модели из настроек провайдеров корректно появляются в селекторе чата в разделе «Пользовательский»;
- **Папка бэкапа: Leostryx Backup**, рабочая папка: **Leostryx Projects** (в интерфейсе, путях по умолчанию и i18n);
- Пересборка standard и bypass APK (`rebuild.py both`) с новыми изменениями;
- Обновлён README.md и CHANGELOG.md под версию 3.0.4.
<!-- /RU -->

<!-- EN -->
- **Provider separators in the model selector** — models from different providers (OpenAI-compatible, Claude/Anthropic, Gemini-compatible) are now grouped under provider headings;
- **Verification that all selected models are displayed** — every model from the provider settings appears correctly in the chat selector under the "Custom" section;
- Backup folder: **Leostryx Backup**, working folder: **Leostryx Projects** (in the interface, in the default paths and in i18n);
- Rebuild of the standard and bypass APKs (`rebuild.py both`) with the new changes;
- README.md and CHANGELOG.md updated for version 3.0.4.
<!-- /EN -->

## v3.0.3 — 2026-11-10 (Leostryx Release)

<!-- RU -->
- **Проект переименован в Leostryx** (репозиторий: `Leostrange/Leostryx`);
- **Новый баннер и брендинг** в стиле Leostryx (цвет `#0b84ff`, маскот — рысь);
- **По умолчанию стоит значок и лого в виде рыси** (pack `02_lynx`);
- **Кастомизация иконок и splash screen** добавлена в оформление: 4 набора (Сова, Рысь, LSX, Angular X), переключение в настройках;
- **Pillow (PIL) интегрирован в приложение** — доступен в билде после сборки;
- **Иконки в SVG** загружены в архиве `Leostryx-4-SVG-logos.7z`;
- Версия bumped до **3.0.3** (versionCode 19);
- Оба APK (standard + bypass) подписаны с Leostryx брендингом: application-label, иконки, dex strings.
<!-- /RU -->

<!-- EN -->
- **The project was renamed to Leostryx** (repository: `Leostrange/Leostryx`);
- **New banner and branding** in the Leostryx style (colour `#0b84ff`, mascot — a lynx);
- **The lynx icon and logo are now the default** (pack `02_lynx`);
- **Icon and splash screen customisation** added to the appearance settings: 4 sets (Owl, Lynx, LSX, Angular X), switchable in settings;
- **Pillow (PIL) is integrated into the app** — available in the build after compilation;
- **SVG icons** uploaded in the archive `Leostryx-4-SVG-logos.7z`;
- Version bumped to **3.0.3** (versionCode 19);
- Both APKs (standard + bypass) are signed with Leostryx branding: application-label, icons, dex strings.
<!-- /EN -->

## Изменения

<!-- RU -->
1. **Полная русификация.**
   - Словарь `agy_i18n.js` (EN → RU) для всего интерфейса приложения.
   - +64 ключа в словаре: статусы действий агента в чате («Распаковка», «Загрузка», «Сборка», «Клонирование», «Анализ», «Тестирование»… и варианты с «…» для прогрессивных статусов), строки карточки и диалога.
   - Живой индикатор рассуждений на русском: «Размышление — N с».
   - Русская плюрализация счётчика вопросов: «N вопрос / вопроса / вопросов».
   - Диалог подтверждений: русские варианты «вне проекта» и «глобально» — убраны английские дубли, из-за которых варианты выглядели одинаковыми.
   - Строки карточки вопроса агента и ответа переведены.

2. **Вложение файлов до 10 штук.**
   - Лимит увеличен с 5 до 10.

3. **Правильное отображение прикреплённых файлов.**

4. **Возможность просмотра и удаления файлов, прикреплённых к чату.**

5. **Режим щита в чате — настройки работы чата (безопасность и JavaScript), режим «не спрашивает».**
   - Секции щита: профиль безопасности, доступ к файлам вне папок, **доступ в интернет** («Всегда спрашивать» / «Разрешить» / «Запретить»), автовыполнение команд терминала, песочница, JavaScript в браузере.
   - Автономная работа агента: выставлено «Не спрашивать» (EAGER) + песочница выключена — на Android нет bwrap, поэтому раньше связка «Выполнять в песочнице» требовала подтверждения на каждой команде. Теперь агент работает автономно и не переспрашивает подтверждения.
   - **Выборы в щите реально сохраняются**: запись через нативный мост `AgyTools` в `config.json` (новая операция `policy`), нормализация значений enum (числа и строки вида `AGENT_SETTING_POLICY_ALLOW`), липкий overlay для мгновенного отображения, синхронизация с конфигом при открытии щита. Ранее запись откатывалась (схема JS-бандла теряла поля `userSettings`) и настройки «не прилипали».
   - Попап щита — строго по ширине контекстного окна (убран лимит 360px).

6. **Начальный онбординг для выбора языка.**

7. **Компактные и аккуратные менюшки, выпадающие списки и окна.**
   - Компактные листы меню и якорные попапы (меню/select) в стиле Out27: скругления 14/12px, компактные пункты, тени; подложка меню полностью прозрачная.
   - Убраны лимиты ширины, центровка и корректное позиционирование в широких окнах.

8. **Применение стилей тем к менюшкам, выпадающим спискам и окнам.**
   - Фон/рамка берутся из токенов темы (`--popover` / `--card` / `--border` / `--foreground`) — одинаково в светлой и тёмной теме.
   - Плашка предупреждения о плагинах переведена на токены темы (без жёлтого `--color-warning`), текст по центру.

9. **Встроенные в настройки инструменты разработки** — установка компонентов из настроек, чтобы агент не скачивал их в чате.
   - Полный NDK: принимает архивы `.tar.xz` / `.tar.gz` / `.zip`, распаковка через `tar`, fallback без GitHub API (защита от rate-limit).
   - TypeScript закреплён на `typescript@5` — TS 7+ (нативный `tsgo`) не собирается под Android.
   - zipalign убран из списка инструментов и пресета «Android-приложение (Gradle)» — нет в репозитории pkg, подпись делает `apksigner`.
   - Мосты инструментов через `exec $(readlink -f …)` — shell-скрипты вроде `ndk-build` больше не ломаются на симлинках.
   - Фиксы пакетной установки пресетов и парсера статуса пакетов.

10. **Добавлена строка «Язык» в модуле настроек «Общие».**

11. **Реализована лёгкая прозрачность и затемнение.**
    - Компактные листы, якорные попапы и попап щита — 90% непрозрачности (10% «стекла»; ранее было 4%).
    - Подложки меню полностью прозрачные; тени `box-shadow` — только в светлой теме (в тёмной отключены); `backdrop-filter` не используется.

12. **Починена работа в фоне** — не виснет на логотипе, если свёрнут; запущенное в памяти приложение продолжает работать.

13. **Поправлены жесты.**
    - Из подменю выход в предыдущее меню, а не сразу в окно с проектами.
    - Настройки сворачиваются вниз, как шторка.

14. **Микрофон — транскрибация текста** для кастомных (добавленных пользователем вручную) провайдеров с помощью Android Speech Cognition.

15. **Кастомные модели видят изображения.**

16. **Настройки диктовки.**

17. **Режимы мышления.**

18. **Навигация «Открыть настройки провайдеров».**
    - Роутеру TanStack путь и query передаются раздельно (`navigate({to, search})`) — раньше URL с `?` превращался в мусорный pathname и переход не работал.
    - Чинит также «Provide Feedback» и переходы по секциям настроек.
    - Вместо ошибки «Plugins not supported for this auth method» — кнопка перехода в настройки провайдеров (в финальной версии — без кнопки, только текст-плашка под тему).

19. **Карточка вопроса агента — убраны дубли строк.**
    - Отключён кроссфейд текстовых переходов (старый и новый текст больше не рендерятся одновременно, «3 и 4 строки» больше не дублируются).

20. **Вкладка «Сочетания клавиш» убрана из настроек** — штатный флаг `hideShortcuts`; десктопные раскладки на Android не нужны.

21. **Полная ширина размышлений и терминала** — убраны боковые отступы `pl-2` / `ml-4`, шаги инструментов идут от левого края.

22. **Тест-харнесс щита** — 47 автопроверок логики щита против реального `config.json` (нормализация enum, запись через мост, синхронизация, защита свежих выборов).

23. **Исправление и адаптация MCP серверов под Android**:
    - Развёрнуто окружение Node.js (`nodejs-lts` 24.22.2) со шлюзами `npm` 12.2.1 и `npx`.
    - Установлены и адаптированы нативные MCP серверы: `sequential-thinking` (v2.0.0), `exa-search-server` (v3.4.2), `github-mcp-server` (v0.6.2, заменён недоступный Docker-контейнер на нативный JS-пакет), `mcp-remote` (StitchMCP).
    - Исправлены shebang-пути через `agy-fix-paths` под userspace префикс Android.
    - Сконфигурирован чистый запуск напрямую через бинарники без задержек и зависимостей от сети (`mcp_config.json`).
    - Удалён несовместимый `android-management-api` (требовавший Google Cloud Application Default Credentials).

24. **Для работы MCP серверов нужно их добавить из стандартного провайдера Antigravity, и переключить ядро.**

25. **Установить Node.js**:
    - Для запуска и работы большинства MCP серверов и их зависимостей требуется установленный в системе Node.js (`pkg install nodejs-lts`).

26. **Исправление работы MCP серверов с кастомными провайдерами**:
    - Устранена циклическая рекурсия shell-мостов (когда создание симлинков в `runtime/bin` приводило к перезаписи оригинальных бинарников в `$PREFIX/bin` скриптами-мостами и сбою `context deadline exceeded` / signal 36).
    - В окружение каждого MCP сервера (`mcp_config.json`) добавлен `LD_LIBRARY_PATH: $PREFIX/lib`, что решает проблему динамической линковки Bionic (`libz.so.1 not found: needed by main executable`) при спавне процессов ядром `language_server`.
    - Скорректированы прямые JS-точки входа: `stdio.cjs` для `exa-mcp-server` и `proxy.js` для `mcp-remote` (StitchMCP).
    - Все 4 MCP сервера (`sequential-thinking`, `exa`, `github-mcp-server`, `StitchMCP` — суммарно 45 инструментов) успешно переходят в статус `MCP_SERVER_STATUS_READY` и отдают свои схемы вызова функций без необходимости переключения ядра, а `AgyGateway` прозрачно перенаправляет вызовы инструментов в кастомные модели по протоколу OpenAI.

27. **Пересборка standard и bypass**:
    - Оба билда собраны заново из актуального дерева исходников (`rebuild.py both`) уже с учётом фиксов MCP-серверов (п. 26) и обновлённой документации.
    - Готовые APK: `Antigravity-BP-2.4.1-ru.fixed-ui-9-standard.apk` и `Antigravity-BP-2.4.1-ru.fixed-ui-9-bypass.apk` — лежат в корне папки `Antigravity Projects/` рядом с репозиторием.
    - Папка `Antigravity Projects` приведена в порядок: оставлены только текущий исходный код (репозиторий с README и CHANGELOG) и два APK; удалены старые сборки (ui-8, базовый fixed-ui-9), промежуточные проекты, архивы и дублирующие рабочие копии.

28. **Устранение падения ядра и команд с кодом завершения 164 (signal 36 / SIGRTMIN+2)**:
    - Выявлен источник сигнала 36: системный фоновый профилировщик Android 16 (`traced_perf` / ART), рассылающий сигналы процессам приложения. Так как в glibc / bionic для сигнала 36 не был установлен обработчик, процессы немедленно завершались с кодом `164 = 128 + 36`.
    - В ядро `liblse_compat.c` добавлена низкоуровневая установка `SIG_IGN` на сигналы 36 и 37 через `raw_rt_sigaction` в конструкторе библиотеки, а также перехватчик `sigaction()`, предотвращающий сброс игнорирования сигнала runtime-компонентами. Так как POSIX гарантирует сохранение `SIG_IGN` при `execve()`, все дочерние процессы наследуют защиту. Перекомпилирован `app/assets/runtime/lib/liblse_compat.so`, обновлены манифесты runtime standard и bypass.
    - Во все стартовые шеллы (`00-env.sh`, `pkg`, `agy_tools.sh`, `bash`-обёртку) добавлен превентивный перехват `trap '' 36 37 2>/dev/null || true`.

29. **Сохранение выбранной кастомной модели при сворачивании приложения**:
    - В `app/assets/web/generated/main.js` (`fKa`) состояние кастомной модели инициализируется и синхронизируется с `localStorage` (`agyLastCustomModel`).
    - Ранее при сворачивании приложения и повторном рендере компонента состояние сбрасывалось в `null`, что приводило к откату выбора на стандартные модели Google. Теперь выбор надёжно сохраняется между сессиями и возвращениями из фона.

30. **Устранение зависания установки инструментов (Settings › Tools) и кнопка сброса**:
    - Диагностирована причина зависания: при аварийном завершении фонового скрипта файл кода завершения `rc` не создавался, из-за чего веб-интерфейс бесконечно опрашивал несуществующий процесс.
    - В интерфейс панели задач `agy_tools.js` добавлена кнопка принудительной отмены/сброса `[✕]`.
    - Добавлен автоматический тайм-аут и детекция зависания: если процесс не обновляет журнал более 45 секунд при общем времени работы более 90 секунд (или превышает 10 минут), задача автоматически помечается завершённой с ошибкой и журнал открывается для анализа.
    - В скрипты `pkg` и `agy_tools.sh` встроен перехват сигналов 36/37, предотвращающий падение пакетов на середине установки.

31. **Исправление запуска терминала (`libandroid-support.so not found`) и моста Bionic bash**:
    - В `overlay/bin/bash` добавлена системная обёртка для `$PREFIX/bin/bash`, которая гарантированно экспортирует `LD_LIBRARY_PATH="$PREFIX/lib"`, настраивает `PREFIX` и переменные Termux, и запускает реальный бинарник `bash.bin`.
    - Это полностью устраняет сбой динамического линкера Bionic при старте терминала из `CoreEnvironment` (где `LD_LIBRARY_PATH` умышленно очищается для изоляции glibc-ядра).
    - В `app/assets/env/manifest.json` обновлены хэши `overlaySha256`, `pkgSha256` и `bundleId` для автоматической накатки оверлея на существующих установках.

32. **Синхронизация репозитория с веткой «tools-log-fix» (ранее изменения жили только в собранном APK)**:
    - В `app/assets/web/` перенесены обновления `agy_tools.js` (уточнённые id проверок `node-lts`/`java17`, компоненты SDK API 36/37 и build-tools 36/37, `aidl`, «aapt + zipalign»), `agy_shield.js` (инициализационная запись политик в `config.json` через мост и игнорирование устаревших enum), `agy_ru.js`, а также добавлен `agy_resolver.sh`.
    - В `app/assets/env/pkg/lib/resolver.sh` перенесён улучшенный выбор альтернатив зависимостей: уже установленная альтернатива выбирается только если её версия удовлетворяет зависимости (защищает `nodejs-lts` от перезаписи `nodejs`).
    - Перенесены обновлённые `overlay/bin/bash`, пересобранный `liblse_compat.so` и актуальные манифесты runtime (standard и bypass) из сборки `*-tools-log-fix`.

33. **Надёжность установки инструментов (Settings › Tools) на нестабильной сети**:
    - Корневая причина прежних сбоев установки: обрывы соединения (curl error 35 «Recv failure: Connection reset by peer») — стандартный `curl --retry` их не повторяет, поэтому `pkg install` падал с первого раза и требовал 3–4 подхода.
    - В `pkg` (`lib/fetch.sh`, загрузка индекса) curl переведён на `--retry 5 --retry-all-errors` с бэкоффом.
    - В `agy_tools.sh` добавлен `pkg_retry` (до 3 попыток с паузами) вокруг всех `pkg update/install/upgrade`, `npm install` (плюс `--fetch-retries=5`); загрузка SDK усилена ретраями; загрузка NDK (~1 ГБ) докачивается с `-C -` с фолбэком на полную перезагрузку.
    - Ошибка `npm: command not found` при самопроверке была следствием того же (обрыв при `pkg install npm`).

34. **Провайдеры: «Загрузить модели» для Claude-совместимых API без каталога моделей**:
    - У провайдеров вроде MiMo Anthropic-эндпоинт работает (`POST /v1/messages` → 200), но список моделей не отдаёт (`GET /v1/models` → 404) — кнопка падала с ошибкой.
    - Добавлен фолбэк: если каталог для типа API недоступен, запрашивается OpenAI-совместимый каталог того же сервера (`<origin>/v1/models`), в сообщении ставится пометка источника.
    - Добавлено ручное добавление моделей (поле «ID модели» + «Добавить») и удаление моделей (✕) — для провайдеров вообще без каталога.
    - Нормализация Base URL: концевые `/` и лишний `/v1` для Anthropic-типа убираются автоматически; ошибки показываются чистым текстом без HTML-мусора.

35. **Пересборка standard и bypass (fixed-ui-10)**:
    - Оба билда собраны из актуального дерева (`rebuild.py both`) с фиксами пп. 32–34; слои `env/pkg` получили новые детекторы `pkgSha256`/`bundleId` в `app/assets/env/manifest.json` для автоматической накатки обновлений на существующие установки.
    - Готовые APK: `Antigravity-BP-2.4.1-ru.fixed-ui-10-standard.apk` и `Antigravity-BP-2.4.1-ru.fixed-ui-10-bypass.apk` в корне `Antigravity Projects/` (контрольные суммы — `SHA256SUMS.txt`).

36. **Автопроверка пакетов и устранение ложной красной плашки при входе в «Инструменты»**:
    - Устранена ложная красная плашка («Список пакетов ещё не загружен — состояние неполное») при входе в «Настройки → Инструменты».
    - В `app/assets/env/overlay/var/lib/pkg/index/` включён готовый индекс пакетов (`repo.1.tsv`, `repo.1.Packages`, `repo.1.url`) — индекс теперь доступен сразу после установки без ожидания загрузки по сети.
    - В `agy_tools.sh` (`op_status`) добавлена автоматическая генерация `.tsv` на лету из `.Packages` через `index.awk`, если файл отсутствует; оптимизирован опрос установленных пакетов в едином `awk` (~120 мс вместо 3+ секунд).
    - В `agy_tools.js` исправлено кэширование `hasIndex`, плашка скрывается при наличии установленных пакетов, а при входе в «Инструменты» (`__agyToolsMount`) проверка компонентов запускается автоматически (`refresh(true)`), делая все индикаторы зелёными без необходимости нажимать кнопку «Проверить» вручную.

37. **Выделенное подменю настроек «Серверы MCP» (ТЗ 14)**:
    - В меню «Настройки» добавлен отдельный раздел «Серверы MCP» (`agy_mcp.js`), зарегистрированный в роутере `main.js` и словарях русской локализации `agy_i18n.js`.
    - **Подменю компонентов**: диагностика и централизованная установка в 1 клик всех необходимых MCP-пакетов (`Node.js LTS`, `@modelcontextprotocol/server-sequential-thinking`, `exa-mcp-server`, `mcp-remote`, `@modelcontextprotocol/server-github`, `gopls`) с автоматическим вызовом `agy-fix-paths` и живым логом в терминале.
    - **Интеграция с кастомными провайдерами**: переключатель поддержки инструментов MCP для сторонних API (OpenAI, Claude, DeepSeek) с автоматической установкой флага `tools: true` в конфигурации моделей.
    - **Карточки серверов и авторизация**: ввод ключей (`EXA_API_KEY`, `GITHUB_PERSONAL_ACCESS_TOKEN`, `X-Goog-Api-Key` для StitchMCP), тумблеры включения/отключения каждого сервера.
    - **Прямой нативный запуск**: автоматическая нормализация `mcp_config.json` на вызов `/runtime/bin/node` с корректными `LD_LIBRARY_PATH`, `PATH` и `NODE_PATH`, исключающая сбои `npx` и неработающего на Android `docker`. Кнопка быстрого перезапуска ядра через мост `AgyProviders.restartCore()`.

38. **Полноценный каталог и маркетплейс серверов MCP**:
    - Расширение подменю «Серверы MCP» до полноценного маркетплейса серверов.
    - В каталог включены проверенные серверы экосистемы MCP:
      - `Sequential Thinking` — пошаговое логическое мышление и планирование;
      - `Memory Graph` — долговременный граф знаний, сущностей и связей;
      - `Filesystem Access` — безопасный доступ к файлам хранилища устройства (`/storage/emulated/0`);
      - `Everything Reference` — эталонный MCP-сервер для тестирования промптов, ресурсов и инструментов;
      - `Exa AI Search` — интеллектуальный нейросетевой веб-поиск в реальном времени;
      - `Context7 Docs` — мгновенный поиск официальной документации библиотек, фреймворков и API;
      - `Brave Search` — поиск через официальный Brave Search API;
      - `Google Stitch MCP` — удаленный доступ к облачным инструментам Stitch API;
      - `GitHub MCP` — полный цикл работы с GitHub (репозитории, PR, issue, коммиты);
      - `Go Language Server (gopls)` — автодополнение, навигация и диагностика Go;
      - `Notion MCP` и `Sentry MCP` — интеграции с рабочими пространствами и мониторингом ошибок.
    - **Фильтрация и поиск**: быстрый поиск по названиям, тегам и описаниям; фильтрация по категориям («Все», «Рассуждения», «Поиск и веб», «Разработка», «Файлы», «Облако»).
    - **Добавление собственных серверов**: интерактивное модальное окно «+ Добавить свой MCP-сервер» с настройкой ID, команды запуска, аргументов и переменных окружения, а также возможность удаления серверов.
    - **Сквозная синхронизация с кастомными провайдерами**: кнопка моментальной синхронизации флага `tools: true` со всеми моделями сторонних провайдеров.
    - **1-клик установка стека**: одновременная установка всех необходимых npm-пакетов и бинарников с живым терминальным логом.

39. **Пересборка standard и bypass (fixed-ui-11)**:
    - Сборка standard и bypass APK из актуального дерева репозитория (`rebuild.py both`) со всеми доработками каталога MCP.
    - Готовые APK: `Antigravity-BP-2.4.1-ru.fixed-ui-11-standard.apk` и `Antigravity-BP-2.4.1-ru.fixed-ui-11-bypass.apk` в корне `Antigravity Projects/` (контрольные суммы — `SHA256SUMS.txt`).

40. **Настройки пользователя: Навыки (Skills), Инструкции (AGENTS.md) и Плагины**:
    - Переработан встроенный раздел «Настройки пользователя» (`Customizations`), ранее зависавший на недоступном для standalone-установок Google Internal Language Server.
    - **Вкладка «Навыки» (Skills)**:
      - Отображение всех 36+ процедурных навыков (встроенные, навыки из плагинов Android CLI, Flutter, Modern Web, и пользовательские).
      - Фильтрация по категориям («Все», «Мои навыки», «Из плагинов», «Встроенные») и живой поиск по названию/описанию.
      - **Создание собственных навыков**: интерактивное модальное окно «+ Создать свой навык» с генерацией корректного YAML-манифеста в `~/.gemini/config/skills/<id>/SKILL.md` (автоматически подхватывается ядром во всех диалогах).
      - Тумблеры включения/отключения навыков и удаление кастомных навыков.
    - **Вкладка «Инструкции» (AGENTS.md)**:
      - Встроенный полноэкранный редактор глобальных инструкций и правил поведения агента (`~/.gemini/config/AGENTS.md`).
      - Пресеты для быстрой вставки правил (лаконичные ответы, строгая типизация, русский язык).
      - Кнопка восстановления эталонных инструкций Android.
    - **Вкладка «Плагины» (Plugins)**:
      - Обзор установленных плагинов (`android-cli-plugin`, `flutter`, `modern-web-guidance-plugin`) со статистикой включённых в них навыков, правил и MCP-серверов.
      - Переключатели активации плагинов с синхронизацией в `~/.gemini/config/config.json`.
    - **Сквозная интеграция с кастомными провайдерами**:
      - Гарантированная передача правил, инструкций и инструментов в сторонние модели (OpenAI, Claude, DeepSeek) с кнопкой моментальной синхронизации `tools: true`.

41. **Пересборка standard и bypass (fixed-ui-12)**:
    - Сборка standard и bypass APK из актуального дерева репозитория (`rebuild.py both`) со всеми доработками подменю «Настройки пользователя».
    - Готовые APK: `Antigravity-BP-2.4.1-ru.fixed-ui-12-standard.apk` и `Antigravity-BP-2.4.1-ru.fixed-ui-12-bypass.apk` в корне `Antigravity Projects/` (контрольные суммы — `SHA256SUMS.txt`).

42. **Реализация поддержки UTCP-серверов и спецификаций OpenAPI 3.0**:
    - Интеграция стандарта **Universal Tool Calling Protocol (UTCP)** (utcp.io) для прямого подключения внешних REST API, Swagger/OpenAPI спецификаций и кастомных JSON-мануалов без написания промежуточных MCP прокси-серверов.
    - Установлен и оптимизирован стек `@utcp/mcp-bridge`, `@utcp/sdk`, `@utcp/http`, `@utcp/file`, `@utcp/cli`, `@utcp/dotenv-loader`.
    - Выделенная вкладка **«🌐 UTCP & OpenAPI»** в настройках MCP-серверов:
      - Обзор состояния моста UTCP ↔ MCP, активного конфига (`~/.gemini/config/utcp_config.json`) и счетчика мануалов.
      - Карточки подключенных сервисов с бейджами типа (`OPENAPI`, `REST`, `FILE`), тумблерами активности, списком обнаруженных инструментов, кнопкой живого тестирования (`🔍 Проверить инструменты`) и удаления.
      - **Каталог готовых бесплатных UTCP API (1-клик подключение)**:
        - *Open-Meteo Weather API*: Прогноз погоды и текущая температура по координатам по всему миру без API ключа.
        - *IP Geolocation API*: Определение страны, города, провайдера и координат по любому IP адресу.
        - *REST Countries Global API*: Энциклопедия стран мира (столицы, валюты, население, языки).
        - *CoinGecko Crypto API*: Курсы криптовалют (BTC, ETH, TON, SOL) в реальном времени.
      - Интерактивное модальное окно **«+ Добавить UTCP мануал / OpenAPI сервис»** с поддержкой удалённых OpenAPI 3.0 спецификаций, REST эндпоинтов и локальных JSON-файлов, а также опциональной Bearer/API Key авторизацией.
    - Автоматическая трансляция всех зарегистрированных UTCP-инструментов через мост в ядро Antigravity и кастомные провайдеры (OpenAI, Claude, DeepSeek).

43. **Пересборка standard и bypass (fixed-ui-13)**:
    - Сборка standard и bypass APK из актуального дерева репозитория (`rebuild.py both`) с полной поддержкой UTCP и OpenAPI.
    - Готовые APK: `Antigravity-BP-2.4.1-ru.fixed-ui-13-standard.apk` и `Antigravity-BP-2.4.1-ru.fixed-ui-13-bypass.apk` в корне `Antigravity Projects/` (контрольные суммы — `SHA256SUMS.txt`).

44. **Редизайн настроек MCP, UTCP и кастомизации в нативный стиль Antigravity IDE**:
    - Полная переработка визуального оформления экранов «MCP Серверы», «UTCP и OpenAPI» и «Настройки пользователя»:
      - Строгое следование архитектуре компонентов Antigravity IDE (`u3` / `v3` / `w3`): группировка настроек в монолитные карточки с горизонтальными разделителями (`rounded-xl border border-border divide-y divide-border bg-card/40`).
      - Сегментированные контролы переключения вкладок (`inline-flex p-1 rounded-lg bg-secondary/50 border border-border/40 gap-1`, активная вкладка `bg-background text-foreground shadow-sm`).
      - Полное удаление цветных эмодзи из табов, фильтров, заголовков и кнопок в пользу аутентичной IDE-эстетики: минималистичные SVG-иконки, строгие шрифты и нативные бейджи (`text-[10px] font-semibold bg-secondary text-secondary-foreground px-2 py-0.5 rounded-full border border-border`).
      - Использование системных токенов темы Antigravity (`--background`, `--foreground`, `--muted-foreground`, `--card`, `--border`, `--secondary`, `--secondary-foreground`, `--primary`, `--destructive`).

45. **Пересборка standard и bypass (fixed-ui-14)**:
    - Сборка standard и bypass APK из актуального дерева репозитория (`rebuild.py both`) с аутентичным оформлением Antigravity IDE.
    - Готовые APK: `Antigravity-BP-2.4.1-ru.fixed-ui-14-standard.apk` и `Antigravity-BP-2.4.1-ru.fixed-ui-14-bypass.apk` в корне `Antigravity Projects/` (контрольные суммы — `SHA256SUMS.txt`).

46. **Обновление раздела «Настройки пользователя» и прямые ссылки на получение API-токенов в MCP**:
    - **Навыки (Skills)**:
      - Добавлена возможность **просмотра** содержимого любого навыка (`SKILL.md`) в модальном окне с подсветкой синтаксиса и описанием триггера агента.
      - Реализована функция **копирования встроенных навыков и навыков из плагинов** в пользовательские навыки (`~/.gemini/config/skills/<name>/SKILL.md`). Пользователь может клонировать любой системный навык под своим именем для кастомизации инструкций.
      - Реализовано **редактирование** инструкций и триггеров пользовательских навыков прямо из интерфейса.
      - Сохранено и улучшено модальное окно **«+ Создать свой навык»** для быстрого добавления процедурных инструкций.
    - **Плагины (Plugins)**:
      - Возвращен и расширен **каталог готовых плагинов с 1-клик установкой**:
        - *Google Workspace & Cloud* (интеграция с Docs, Sheets, Drive и Cloud API).
        - *Python Data Science & ML* (пакет навыков EDA, визуализации данных и машинного обучения).
        - *Docker & Container DevOps* (оптимизация Dockerfile и docker-compose).
        - *Database Engineering & SQL* (проектирование схем и оптимизация SQL-запросов).
        - *Security Audit & Hardening* (поиск уязвимостей OWASP Top 10 и аудит секретов).
        - *Git Automation & Conventional Flow* (стандарты Conventional Commits и ревью PR).
      - Управление установленными плагинами: тумблеры включения/отключения, бейджи количества навыков, правил и MCP-серверов, кнопка удаления для пользовательских плагинов.
      - Функция «+ Создать свой плагин» для быстрого создания структуры плагина в `~/.gemini/config/plugins/`.
    - **Ссылки на получение API-токенов для MCP серверов**:
      - В карточках MCP-серверов рядом с полями ввода ключей добавлены прямые компактные ссылки на официальные порталы выдачи API-токенов (`dashboard.exa.ai`, `github.com/settings/tokens`, `aistudio.google.com`, `api.search.brave.com`, `notion.so/my-integrations`, `sentry.io/settings` и др.).
      - Ссылки открываются в браузере с сохранением контекста и возможностью быстро скопировать токен в буфер обмена.

47. **Пересборка standard и bypass (fixed-ui-15)**:
    - Сборка standard и bypass APK из актуального дерева репозитория (`rebuild.py both`).
    - Готовые APK: `Antigravity-BP-2.4.1-ru.fixed-ui-15-standard.apk` и `Antigravity-BP-2.4.1-ru.fixed-ui-15-bypass.apk` в корне `Antigravity Projects/` (контрольные суммы — `SHA256SUMS.txt`).

48. **Курация каталогов под Android: убрано всё, что не работает на устройстве**:
    - Анализ штатной реализации «Настройки пользователя» (экран *Customizations* стокового Antigravity из репозитория на GitHub): Skills / Agents / MCP servers / Rules / Hooks / UI extensions + удалённый каталог *Build With Google Plugins* и магазин MCP-шаблонов («Add MCP», поиск по имени, установка в 1 клик). Локальная реализация приведена к той же логике: Installed + Marketplace, без лишнего.
    - **MCP-серверы**: из каталога удалены записи `notion` и `sentry` — они не имели пути установки на Android (npx-прокси без компонента) и только засоряли список. Остались 10 серверов, реально работающих на ARM64: sequential-thinking, memory, filesystem, everything, exa, brave-search, context7, github-mcp-server, gopls (через pkg), StitchMCP (mcp-remote).
    - **Плагины**: из каталога 1-клик установки удалён `docker-devops` (Docker на Android недоступен), `database-tools` перенацелен с Postgres/MySQL на **SQLite — нативную БД Android** (`sqlite-optimizer` + `schema-design`). Итоговый каталог: Google Workspace & Cloud, Python Data Science & ML, SQLite & Mobile Databases, Security Audit & Hardening, Git Automation & Conventional Flow — всё исполняется штатными рантаймами устройства (python3, git, sqlite, HTTP-API).
    - Теги каталога плагинов переведены на русский для единообразия интерфейса.
    - **Порядок в разделе «Навыки»**: список (40+ записей из builtin/плагинов) теперь группируется по секциям — «Пользовательские», «Из плагинов», «Встроенные» — с заголовками и счётчиками; убраны дублирующие path-строки в подвале карточек и избыточные бейджи типа (тип теперь задаёт группа).

49. **Пересборка standard и bypass (fixed-ui-16)**:
    - Сборка standard и bypass APK из актуального дерева репозитория (`rebuild.py both`) с очищенными каталогами MCP и плагинов.
    - Готовые APK: `Antigravity-BP-2.4.1-ru.fixed-ui-16-standard.apk` и `Antigravity-BP-2.4.1-ru.fixed-ui-16-bypass.apk` в корне `Antigravity Projects/` (контрольные суммы — `SHA256SUMS.txt`).

50. **Исправлен критический баг «Навыки (0) / Плагины (0)» в настройках пользователя**:
    - Причина: при открытии экрана параллельно запускались два опроса моста (`status` и `read-instructions`), а глобальный `pollTimer` первого опроса отменялся вторым — результат скана навыков и плагинов **никогда не парсился**, и список всегда был пустым (инструкции при этом загружались — они шли вторым опросом).
    - Исправление: опрос переведён на **независимые таймеры на каждый job** (`pollTimers[id]`), каждый опрос разбирает **собственный лог** (`r.log`), счётчик `activeJobs` заменяет единственный `job`; эагер-загрузка инструкций при монтировании убрана (вкладка подхватывает её при открытии).
    - Результат: при открытии раздела отображаются все **36 навыков** (8 встроенных + 28 из плагинов flutter/android-cli/modern-web) и **3 установленных плагина**.

51. **Анализ и очистка работающих MCP-серверов, каталог пополнен плагинами из Build With Google**:
    - Полный smoke-test всех серверов через JSON-RPC `initialize`: **OK** — sequential-thinking, memory, filesystem, everything, exa, context7, github, StitchMCP (mcp-remote), UTCP-мост (загружает 4 мануала), gopls; компоненты node v24.22.2 / npm 12.2.2 / python 3.14.10 / git 2.56.0 установлены.
    - `brave-search` оставлен **отключённым** — в конфиге плейсхолдер `YOUR_BRAVE_KEY`; включится после вставки реального ключа (ссылка на выдачу ключа есть в карточке сервера).
    - Очищен конфиг: удалён мёртвый стоковый `android-management-api` (disabled, пустые args); для `memory` задан `MEMORY_FILE_PATH` вне `node_modules` (защита графа знаний от затирания при обновлении npm-пакета).
    - Каталог плагинов пополнен тремя позициями из магазина Build With Google (фото 4): **Google Antigravity SDK** (Python SDK для агентов), **Science** (научные задачи), **Firebase** (Auth/Firestore/Functions) — все на текстовых навыках, работают на Android без дополнительных рантаймов.

52. **Пересборка standard и bypass (fixed-ui-17)**:
    - Сборка standard и bypass APK из актуального дерева репозитория (`rebuild.py both`) с починенным сканом навыков/плагинов и обновлённым каталогом.
    - Готовые APK: `Antigravity-BP-2.4.1-ru.fixed-ui-17-standard.apk` и `Antigravity-BP-2.4.1-ru.fixed-ui-17-bypass.apk` в корне `Antigravity Projects/` (контрольные суммы — `SHA256SUMS.txt`).

53. **Тулчейн-фиксы: JVM-пути Termux-JDK и Flutter/Dart на Android (автоматизация)**:
    - **Корневая причина JVM-ошибок** (jadx/apktool/d8/apksigner/Gradle: `AccessDeniedException` в `/data/data/com.termux/...`): Termux-OpenJDK зашивает `user.home` и `java.io.tmpdir` в недоступные пути; JVM игнорирует `TMPDIR` для `java.io.tmpdir`.
    - Новый профиль **`$PREFIX/etc/profile.d/65-agy-jvm.sh`** (входит в overlay): выставляет `JAVA_TOOL_OPTIONS="-Duser.home=$HOME -Djava.io.tmpdir=…"` для **всех** Java-инструментов сразу; выбор tmp-каталога — с проверкой записываемости `TMPDIR`. `agy-fix-paths` дополнен шагом 3 — профиль самовосстанавливается при отсутствии.
    - Новая обёртка **`jadx-agy`**: песочные JVM-флаги + `-Xmx1500m` (защита от OOM-kill/137 на ~2 ГБ RAM), рекомендация `-j 2 --no-res`; `--single-class-thread` не существует в jadx 1.5.x.
    - Новый идемпотентный скрипт **`agy-fix-flutter`** (все 7 разделов документа фиксов): подмена glibc `cache/dart-sdk` на bionic-сборку `pkg install dart` (сверка версий, оригинал → `dart-sdk.glibc`), патчи `os.dart` / `platform.dart` / pub-cache `local_platform.dart` (все `platform-*`), инвалидация `flutter_tools.snapshot` только при реальных правках, `gradle.properties` (`-Duser.home`/`-Djava.io.tmpdir`), очистка битого `~/.gradle/native` (проверка ELF-магии). Проверен на устройстве: повторный запуск — «всё [ok], 0 fix(es)».
    - **Механизм доставки**: `overlaySha256` в `app/assets/env/manifest.json` — версионный токен (декомпиляция `EnvInstaller` подтвердила: несовпадение с маркером `$PREFIX/.installed` → перекопирование overlay слиянием, без стирания). Токен пересчитан генератором `tools/gen_env_overlay_sha.py` (схема: sha256 по отсортированным «sha256 relpath»-строкам) → новые файлы попадут в `$PREFIX` при следующем старте приложения.
    - Документация: `docs/jadx-fixes.md` и `docs/flutter-toolchain.md` (полные документы фиксов), раздел 8 «Toolchain Fixes» добавлен в seed `AGENTS.md` и `AGENTS.md` окружения — агент знает про `agy-fix-flutter` и `jadx-agy`.

54. **Пересборка standard и bypass (fixed-ui-18)**:
    - Сборка standard и bypass APK из актуального дерева репозитория (`rebuild.py both`) с тулчейн-фиксами JVM/Flutter/jadx в overlay.
    - Готовые APK: `Antigravity-BP-2.4.1-ru.fixed-ui-18-standard.apk` и `Antigravity-BP-2.4.1-ru.fixed-ui-18-bypass.apk` в корне `Antigravity Projects/` (контрольные суммы — `SHA256SUMS.txt`).

55. **Интеграция Flutter SDK в инструменты, исправление сбоя MCP-конфигурации и ссылки Stitch (fixed-ui-19)**:
    - **Интеграция Flutter SDK в «Настройки → Инструменты» (`agy_tools.js`, `agy_tools.sh`)**:
      - Добавлена группа компонентов «Flutter & Dart» (компонент `flutter-sdk`, проверка `flutter,dart`) и готовый пресет «Flutter-разработка» для быстрой установки в 1 клик.
      - Скрипт автоматической установки `op_flutter()`: автоматическая загрузка системных пакетов (`dart`, `git`, `curl`, `tar`, `xz-utils`, `python`), клонирование официального SDK ветки `stable` в `$HOME/flutter_sdk`, экспорт путей `FLUTTER_ROOT` и `$HOME/flutter_sdk/bin` в окружение (`write_env()`), запуск bionic-патчера `agy-fix-flutter` (замена glibc Dart SDK на нативный Dart из `pkg`, адаптация `os.dart`, `platform.dart` и `local_platform.dart` в pub-cache).
      - Добавлена проверка жизнеспособности инструментов `flutter` и `dart` в общую верификацию (`op_verify`).
      - Реализована функция полного и чистого удаления Flutter SDK (`op_flutterremove`) с очисткой экспортируемых путей.
      - Добавлено отслеживание прогресса установки Flutter в UI (`agy_tools.js`).
    - **Исправление сбоя работы и сохранения MCP-серверов (`mcp_config.json`)**:
      - Устранена ошибка `json.decoder.JSONDecodeError`, возникавшая при сохранении API-ключей (`set-key`) и переключении тумблеров серверов (`toggle`) при пустом (0-байтовом) файле `~/.gemini/config/mcp_config.json`.
      - Добавлен автоматический fallback с инициализацией структуры `{"mcpServers": {}}` во всех операциях чтения/записи `op_mcp`.
    - **Маскирование API-ключей звёздочками (`***`)**:
      - Исправлено определение приватных полей в `agy_mcp.js`: проверка заменена с регистрозависимой `indexOf("KEY")` на регулярное выражение `/key|token|secret|auth|password/i`. Теперь ключи `X-Goog-Api-Key` (Stitch), `api_token` и `access_token` надёжно маскируются как `type="password"`.
    - **Исправление StitchMCP**:
      - Исправлен официальный URL получения ключа / авторизации: ссылка перенаправлена с `aistudio.google.com` на `https://stitch.withgoogle.com/`.
      - Добавлена автогенерация валидной конфигурации StitchMCP в `mcp_config.json` с вызовом через `node`, прокси `mcp-remote`, аргументами и корректным окружением `LD_LIBRARY_PATH`.

56. **Пересборка standard и bypass (fixed-ui-19)**:
    - Сборка standard и bypass APK из актуального дерева репозитория (`rebuild.py both`) со всеми исправлениями инструментов, Flutter SDK и MCP-серверов.
    - Готовые APK: `Antigravity-BP-2.4.1-ru.fixed-ui-19-standard.apk` и `Antigravity-BP-2.4.1-ru.fixed-ui-19-bypass.apk`.

57. **Переход на мажорную версию 3.0 (v3.0)**:
    - Обновление нумерации проекта на собственную мажорную версию **3.0**:
      - В манифесте `app/AndroidManifest.xml` прописана версия `3.0.0-ru.s7p1` (`versionName`).
      - В `rebuild.py` обновлена конфигурация сборки под релиз 3.0.
      - Все 29 крупных блоков улучшений и исправлений (пп. 28–56), разработанных после публичного аудита v2.4.1 на GitHub, консолидированы в единую стабильную ветку 3.0.
    - Собраны официальные релизные пакеты:
      - `Antigravity-BP-3.0-standard.apk` (базовая сборка)
      - `Antigravity-BP-3.0-bypass.apk` (сборка с region bypass)
    - Сгенерированы контрольные суммы SHA-256 в `SHA256SUMS.txt`.

---
<!-- /RU -->

<!-- EN -->
1. **Full Russian localisation.**
   - The `agy_i18n.js` dictionary (EN → RU) for the whole app interface.
   - +64 dictionary keys: the agent's action statuses in the chat ("Unpacking", "Downloading", "Building", "Cloning", "Analysing", "Testing"… and the "…" variants for progressive statuses), the card and dialog strings.
   - A live reasoning indicator in Russian: "Thinking — N s".
   - Russian pluralisation of the question counter: "N вопрос / вопроса / вопросов".
   - The confirmation dialog: Russian variants "outside the project" and "globally" — the English duplicates that made the variants look identical were removed.
   - The strings of the agent question card and of the answer are translated.

2. **Attaching up to 10 files.**
   - The limit was raised from 5 to 10.

3. **Correct display of attached files.**

4. **Ability to view and delete files attached to the chat.**

5. **Shield mode in the chat — chat behaviour settings (security and JavaScript), "does not ask" mode.**
   - Shield sections: security profile, access to files outside folders, **internet access** ("Always ask" / "Allow" / "Deny"), automatic execution of terminal commands, sandbox, JavaScript in the browser.
   - Autonomous agent operation: "Do not ask" (EAGER) is set and the sandbox is off — Android has no bwrap, so previously the "Run in sandbox" combination required confirmation for every command. Now the agent works autonomously and does not ask for confirmation again.
   - **Shield choices are actually persisted**: writing through the `AgyTools` native bridge into `config.json` (new `policy` operation), enum value normalisation (numbers and strings like `AGENT_SETTING_POLICY_ALLOW`), a sticky overlay for instant display, and synchronisation with the config when the shield opens. Previously the write was rolled back (the JS bundle schema dropped the `userSettings` fields) and the settings "did not stick".
   - The shield popup is strictly the width of the context window (the 360px limit is gone).

6. **Initial onboarding for choosing the language.**

7. **Compact and tidy menus, dropdowns and windows.**
   - Compact menu sheets and anchored popups (menu/select) in the Out27 style: 14/12px radii, compact items, shadows; the menu backing layer is fully transparent.
   - Width limits removed, centring and correct positioning in wide windows.

8. **Applying theme styles to the menus, dropdowns and windows.**
   - Background/border come from the theme tokens (`--popover` / `--card` / `--border` / `--foreground`) — identically in the light and dark theme.
   - The plugin warning banner is switched to theme tokens (no yellow `--color-warning`), the text is centred.

9. **Developer tools built into the settings** — installing components from the settings so the agent does not download them in the chat.
   - Full NDK: accepts `.tar.xz` / `.tar.gz` / `.zip` archives, unpacked with `tar`, with a fallback that avoids the GitHub API (rate-limit protection).
   - TypeScript pinned to `typescript@5` — TS 7+ (the native `tsgo`) does not build on Android.
   - zipalign removed from the tool list and from the "Android app (Gradle)" preset — it is absent from the pkg repository and `apksigner` does the signing.
   - Tool bridges through `exec $(readlink -f …)` — shell scripts such as `ndk-build` no longer break on symlinks.
   - Fixes for batch preset installation and for the package status parser.

10. **A "Language" row added to the "General" settings module.**

11. **Light transparency and darkening implemented.**
    - Compact sheets, anchored popups and the shield popup — 90% opacity (10% of "glass"; previously 4%).
    - Menu backings fully transparent; `box-shadow` shadows only in the light theme (disabled in the dark one); `backdrop-filter` is not used.

12. **Background operation fixed** — it no longer hangs on the logo when minimised; an app kept in memory keeps working.

13. **Gestures fixed.**
    - Back from a submenu returns to the previous menu instead of jumping straight to the projects window.
    - Settings collapse downwards like a sheet.

14. **Microphone — text transcription** for custom providers (added by the user manually) using Android Speech Cognition.

15. **Custom models can see images.**

16. **Dictation settings.**

17. **Thinking modes.**

18. **The "Open provider settings" navigation.**
    - The path and the query are passed to the TanStack router separately (`navigate({to, search})`) — previously a URL with `?` turned into a garbage pathname and the transition did not work.
    - This also fixes "Provide Feedback" and navigation between settings sections.
    - Instead of the "Plugins not supported for this auth method" error — a button that goes to the provider settings (in the final version — no button, only a theme-aware text banner).

19. **Agent question card — duplicate strings removed.**
    - The crossfade of text transitions is disabled (the old and the new text are no longer rendered at the same time, "lines 3 and 4" are no longer duplicated).

20. **The "Keyboard shortcuts" tab is removed from the settings** — via the stock `hideShortcuts` flag; desktop layouts are not needed on Android.

21. **Full width for reasoning and the terminal** — the side paddings `pl-2` / `ml-4` are gone, tool steps start from the left edge.

22. **Shield test harness** — 47 automatic checks of the shield logic against the real `config.json` (enum normalisation, writing through the bridge, synchronisation, protection of fresh choices).

23. **Fixing and adapting MCP servers for Android**:
    - A Node.js environment was deployed (`nodejs-lts` 24.22.2) with the `npm` 12.2.1 and `npx` gateways.
    - Native MCP servers were installed and adapted: `sequential-thinking` (v2.0.0), `exa-search-server` (v3.4.2), `github-mcp-server` (v0.6.2, the unavailable Docker container replaced with a native JS package), `mcp-remote` (StitchMCP).
    - Shebang paths fixed through `agy-fix-paths` for the Android userspace prefix.
    - Clean startup configured directly through the binaries, without delays and without network dependencies (`mcp_config.json`).
    - The incompatible `android-management-api` removed (it required Google Cloud Application Default Credentials).

24. **For MCP servers to work they must be added from the standard Antigravity provider, and the core must be switched.**

25. **Install Node.js**:
    - Running and operating most MCP servers and their dependencies requires Node.js installed on the system (`pkg install nodejs-lts`).

26. **Fixing MCP server operation with custom providers**:
    - Cyclic recursion of the shell bridges eliminated (when creating symlinks in `runtime/bin` overwrote the original binaries in `$PREFIX/bin` with bridge scripts and caused `context deadline exceeded` / signal 36 failures).
    - `LD_LIBRARY_PATH: $PREFIX/lib` added to the environment of every MCP server (`mcp_config.json`), which solves the Bionic dynamic linking problem (`libz.so.1 not found: needed by main executable`) when the `language_server` core spawns processes.
    - The direct JS entry points corrected: `stdio.cjs` for `exa-mcp-server` and `proxy.js` for `mcp-remote` (StitchMCP).
    - All 4 MCP servers (`sequential-thinking`, `exa`, `github-mcp-server`, `StitchMCP` — 45 tools in total) successfully reach `MCP_SERVER_STATUS_READY` and expose their function-calling schemas without needing to switch the core, and `AgyGateway` transparently forwards tool calls to custom models over the OpenAI protocol.

27. **Rebuild of standard and bypass**:
    - Both builds were rebuilt from the current source tree (`rebuild.py both`), now including the MCP server fixes (item 26) and the updated documentation.
    - Ready APKs: `Antigravity-BP-2.4.1-ru.fixed-ui-9-standard.apk` and `Antigravity-BP-2.4.1-ru.fixed-ui-9-bypass.apk` — located in the root of the `Antigravity Projects/` folder next to the repository.
    - The `Antigravity Projects` folder was tidied up: only the current source code (the repository with README and CHANGELOG) and the two APKs were kept; old builds (ui-8, the base fixed-ui-9), intermediate projects, archives and duplicate working copies were deleted.

28. **Eliminating core and command crashes with exit code 164 (signal 36 / SIGRTMIN+2)**:
    - The source of signal 36 was identified: the Android 16 system background profiler (`traced_perf` / ART), which broadcasts signals to app processes. Because no handler for signal 36 was installed in glibc / bionic, the processes terminated immediately with code `164 = 128 + 36`.
    - A low-level `SIG_IGN` installation for signals 36 and 37 through `raw_rt_sigaction` was added to the `liblse_compat.c` core in the library constructor, together with a `sigaction()` interceptor that prevents the ignore flag from being reset by runtime components. Since POSIX guarantees `SIG_IGN` survives `execve()`, all child processes inherit the protection. `app/assets/runtime/lib/liblse_compat.so` was recompiled and the runtime manifests for standard and bypass were updated.
    - A preventive `trap '' 36 37 2>/dev/null || true` was added to all startup shells (`00-env.sh`, `pkg`, `agy_tools.sh`, the `bash` wrapper).

29. **Preserving the selected custom model when the app is minimised**:
    - In `app/assets/web/generated/main.js` (`fKa`) the custom-model state is initialised and synchronised with `localStorage` (`agyLastCustomModel`).
    - Previously, when the app was minimised and the component re-rendered, the state was reset to `null`, which rolled the selection back to the standard Google models. The choice is now reliably preserved across sessions and returns from the background.

30. **Fixing the tool installation hang (Settings › Tools) and the reset button**:
    - The cause of the hang was diagnosed: when the background script terminated abnormally, the `rc` exit-code file was never created, so the web UI polled a non-existent process forever.
    - A forced cancel/reset `[✕]` button was added to the task panel UI in `agy_tools.js`.
    - Automatic timeout and hang detection were added: if a process does not update its journal for more than 45 seconds while having run for more than 90 seconds in total (or exceeds 10 minutes), the job is automatically marked as failed and the journal is opened for analysis.
    - Signals 36/37 are intercepted inside the `pkg` and `agy_tools.sh` scripts, preventing packages from dying in the middle of an installation.

31. **Fixing terminal startup (`libandroid-support.so not found`) and the Bionic bash bridge**:
    - A system wrapper for `$PREFIX/bin/bash` was added to `overlay/bin/bash`; it reliably exports `LD_LIBRARY_PATH="$PREFIX/lib"`, sets `PREFIX` and the Termux variables, and launches the real `bash.bin` binary.
    - This completely removes the Bionic dynamic linker failure when the terminal starts from `CoreEnvironment` (where `LD_LIBRARY_PATH` is deliberately cleared to isolate the glibc core).
    - The `overlaySha256`, `pkgSha256` and `bundleId` hashes in `app/assets/env/manifest.json` were updated so the overlay is rolled onto existing installations automatically.

32. **Synchronising the repository with the "tools-log-fix" branch (previously the changes only lived in the built APK)**:
    - The updates to `agy_tools.js` (refined check ids for `node-lts`/`java17`, SDK API 36/37 and build-tools 36/37 components, `aidl`, "aapt + zipalign"), `agy_shield.js` (initial policy write into `config.json` through the bridge and ignoring outdated enums) and `agy_ru.js` were moved into `app/assets/web/`, and `agy_resolver.sh` was added.
    - Improved dependency-alternative selection was moved into `app/assets/env/pkg/lib/resolver.sh`: an already installed alternative is chosen only if its version satisfies the dependencies (protecting `nodejs-lts` from being overwritten by `nodejs`).
    - The updated `overlay/bin/bash`, the rebuilt `liblse_compat.so` and the current runtime manifests (standard and bypass) were moved over from the `*-tools-log-fix` build.

33. **Reliability of tool installation (Settings › Tools) on an unstable network**:
    - The root cause of the earlier installation failures: connection resets (curl error 35 "Recv failure: Connection reset by peer") — the standard `curl --retry` does not retry them, so `pkg install` failed on the first attempt and needed 3–4 tries.
    - In `pkg` (`lib/fetch.sh`, index download) curl was switched to `--retry 5 --retry-all-errors` with backoff.
    - `pkg_retry` (up to 3 attempts with pauses) was added to `agy_tools.sh` around all `pkg update/install/upgrade` and `npm install` calls (plus `--fetch-retries=5`); the SDK download is hardened with retries; the NDK download (~1 GB) resumes with `-C -` and falls back to a full re-download.
    - The `npm: command not found` error during self-test was a consequence of the same problem (an interruption during `pkg install npm`).

34. **Providers: "Load models" for Claude-compatible APIs without a model catalogue**:
    - For providers such as MiMo the Anthropic endpoint works (`POST /v1/messages` → 200) but does not expose a model list (`GET /v1/models` → 404) — the button failed with an error.
    - A fallback was added: if the catalogue for the API type is unavailable, the OpenAI-compatible catalogue of the same server (`<origin>/v1/models`) is requested and the source is noted in the message.
    - Manual model addition (a "Model ID" field + "Add") and model deletion (✕) were added — for providers with no catalogue at all.
    - Base URL normalisation: trailing `/` and a redundant `/v1` for the Anthropic type are stripped automatically; errors are shown as clean text without HTML noise.

35. **Rebuild of standard and bypass (fixed-ui-10)**:
    - Both builds were compiled from the current tree (`rebuild.py both`) with the fixes from items 32–34; the `env/pkg` layers received new `pkgSha256`/`bundleId` detectors in `app/assets/env/manifest.json` so updates roll onto existing installations automatically.
    - Ready APKs: `Antigravity-BP-2.4.1-ru.fixed-ui-10-standard.apk` and `Antigravity-BP-2.4.1-ru.fixed-ui-10-bypass.apk` in the root of `Antigravity Projects/` (checksums — `SHA256SUMS.txt`).

36. **Automatic package check and removal of the false red banner when opening "Tools"**:
    - The false red banner ("The package list is not loaded yet — the state is incomplete") when opening "Settings → Tools" is eliminated.
    - A ready package index (`repo.1.tsv`, `repo.1.Packages`, `repo.1.url`) is now shipped in `app/assets/env/overlay/var/lib/pkg/index/` — the index is available immediately after installation without waiting for a network download.
    - Automatic on-the-fly `.tsv` generation from `.Packages` through `index.awk` was added to `agy_tools.sh` (`op_status`) for the case when the file is missing; polling of installed packages was optimised into a single `awk` (~120 ms instead of 3+ seconds).
    - In `agy_tools.js` the `hasIndex` caching was fixed, the banner is hidden when packages are installed, and opening "Tools" (`__agyToolsMount`) now triggers the component check automatically (`refresh(true)`), making all indicators green without having to press the "Check" button manually.

37. **A dedicated "MCP Servers" settings submenu (spec 14)**:
    - A separate "MCP Servers" section (`agy_mcp.js`) was added to the "Settings" menu, registered in the `main.js` router and in the Russian localisation dictionaries of `agy_i18n.js`.
    - **Components submenu**: diagnostics and centralised one-click installation of all required MCP packages (`Node.js LTS`, `@modelcontextprotocol/server-sequential-thinking`, `exa-mcp-server`, `mcp-remote`, `@modelcontextprotocol/server-github`, `gopls`) with automatic invocation of `agy-fix-paths` and a live terminal log.
    - **Integration with custom providers**: a toggle for MCP tool support in third-party APIs (OpenAI, Claude, DeepSeek) that automatically sets the `tools: true` flag in the model configuration.
    - **Server cards and authorisation**: key entry (`EXA_API_KEY`, `GITHUB_PERSONAL_ACCESS_TOKEN`, `X-Goog-Api-Key` for StitchMCP) and on/off switches for each server.
    - **Direct native startup**: automatic normalisation of `mcp_config.json` to call `/runtime/bin/node` with correct `LD_LIBRARY_PATH`, `PATH` and `NODE_PATH`, ruling out `npx` failures and the Android-incompatible `docker`. A quick core-restart button through the `AgyProviders.restartCore()` bridge.

38. **A full catalogue and marketplace of MCP servers**:
    - The "MCP Servers" submenu was expanded into a full server marketplace.
    - The catalogue includes vetted MCP ecosystem servers:
      - `Sequential Thinking` — step-by-step logical reasoning and planning;
      - `Memory Graph` — a long-term graph of knowledge, entities and relations;
      - `Filesystem Access` — safe access to the device storage files (`/storage/emulated/0`);
      - `Everything Reference` — the reference MCP server for testing prompts, resources and tools;
      - `Exa AI Search` — intelligent neural web search in real time;
      - `Context7 Docs` — instant lookup of official documentation for libraries, frameworks and APIs;
      - `Brave Search` — search through the official Brave Search API;
      - `Google Stitch MCP` — remote access to the cloud Stitch API tools;
      - `GitHub MCP` — the full GitHub workflow (repositories, PRs, issues, commits);
      - `Go Language Server (gopls)` — autocompletion, navigation and diagnostics for Go;
      - `Notion MCP` and `Sentry MCP` — workspace integrations and error monitoring.
    - **Filtering and search**: quick search by name, tags and descriptions; filtering by category ("All", "Reasoning", "Search & web", "Development", "Files", "Cloud").
    - **Adding your own servers**: an interactive "+ Add your own MCP server" modal for configuring the id, launch command, arguments and environment variables, plus the ability to delete servers.
    - **End-to-end synchronisation with custom providers**: a button that instantly syncs the `tools: true` flag to all models of third-party providers.
    - **One-click stack installation**: simultaneous installation of all required npm packages and binaries with a live terminal log.

39. **Rebuild of standard and bypass (fixed-ui-11)**:
    - Standard and bypass APKs built from the current repository tree (`rebuild.py both`) with all the MCP catalogue work.
    - Ready APKs: `Antigravity-BP-2.4.1-ru.fixed-ui-11-standard.apk` and `Antigravity-BP-2.4.1-ru.fixed-ui-11-bypass.apk` in the root of `Antigravity Projects/` (checksums — `SHA256SUMS.txt`).

40. **User settings: Skills, Instructions (AGENTS.md) and Plugins**:
    - The built-in "User settings" (`Customizations`) section was reworked; it previously hung on the Google Internal Language Server that is unavailable to standalone installations.
    - **The "Skills" tab**:
      - Display of all 36+ procedural skills (built-in ones, skills from the Android CLI, Flutter and Modern Web plugins, and user-defined ones).
      - Filtering by category ("All", "My skills", "From plugins", "Built-in") and live search by name/description.
      - **Creating your own skills**: an interactive "+ Create your own skill" modal that generates a valid YAML manifest in `~/.gemini/config/skills/<id>/SKILL.md` (picked up by the core in all conversations automatically).
      - Toggles to enable/disable skills and deletion of custom skills.
    - **The "Instructions" (AGENTS.md) tab**:
      - A built-in full-screen editor for the global agent instructions and behaviour rules (`~/.gemini/config/AGENTS.md`).
      - Presets for quick insertion of rules (concise answers, strict typing, Russian language).
      - A button to restore the reference Android instructions.
    - **The "Plugins" tab**:
      - An overview of the installed plugins (`android-cli-plugin`, `flutter`, `modern-web-guidance-plugin`) with statistics on the skills, rules and MCP servers they contain.
      - Plugin activation switches synchronised into `~/.gemini/config/config.json`.
    - **End-to-end integration with custom providers**:
      - Guaranteed delivery of rules, instructions and tools to third-party models (OpenAI, Claude, DeepSeek) with an instant `tools: true` sync button.

41. **Rebuild of standard and bypass (fixed-ui-12)**:
    - Standard and bypass APKs built from the current repository tree (`rebuild.py both`) with all the "User settings" submenu work.
    - Ready APKs: `Antigravity-BP-2.4.1-ru.fixed-ui-12-standard.apk` and `Antigravity-BP-2.4.1-ru.fixed-ui-12-bypass.apk` in the root of `Antigravity Projects/` (checksums — `SHA256SUMS.txt`).

42. **Implementing UTCP server and OpenAPI 3.0 specification support**:
    - Integration of the **Universal Tool Calling Protocol (UTCP)** standard (utcp.io) for directly connecting external REST APIs, Swagger/OpenAPI specifications and custom JSON manuals without writing intermediate MCP proxy servers.
    - The `@utcp/mcp-bridge`, `@utcp/sdk`, `@utcp/http`, `@utcp/file`, `@utcp/cli`, `@utcp/dotenv-loader` stack was installed and optimised.
    - A dedicated **"🌐 UTCP & OpenAPI"** tab in the MCP server settings:
      - An overview of the UTCP ↔ MCP bridge state, the active config (`~/.gemini/config/utcp_config.json`) and a manual counter.
      - Cards of connected services with type badges (`OPENAPI`, `REST`, `FILE`), activity toggles, a list of discovered tools, a live test button (`🔍 Check tools`) and deletion.
      - **A catalogue of ready-made free UTCP APIs (one-click connection)**:
        - *Open-Meteo Weather API*: weather forecast and current temperature by coordinates worldwide, with no API key.
        - *IP Geolocation API*: country, city, provider and coordinates for any IP address.
        - *REST Countries Global API*: an encyclopaedia of the world's countries (capitals, currencies, population, languages).
        - *CoinGecko Crypto API*: real-time cryptocurrency rates (BTC, ETH, TON, SOL).
      - An interactive **"+ Add UTCP manual / OpenAPI service"** modal supporting remote OpenAPI 3.0 specifications, REST endpoints and local JSON files, plus optional Bearer/API Key authorisation.
    - Automatic translation of all registered UTCP tools through the bridge into the Antigravity core and into custom providers (OpenAI, Claude, DeepSeek).

43. **Rebuild of standard and bypass (fixed-ui-13)**:
    - Standard and bypass APKs built from the current repository tree (`rebuild.py both`) with full UTCP and OpenAPI support.
    - Ready APKs: `Antigravity-BP-2.4.1-ru.fixed-ui-13-standard.apk` and `Antigravity-BP-2.4.1-ru.fixed-ui-13-bypass.apk` in the root of `Antigravity Projects/` (checksums — `SHA256SUMS.txt`).

44. **Redesigning the MCP, UTCP and customisation settings in the native Antigravity IDE style**:
    - A complete rework of the visual styling of the "MCP Servers", "UTCP and OpenAPI" and "User settings" screens:
      - Strict adherence to the Antigravity IDE component architecture (`u3` / `v3` / `w3`): settings grouped into monolithic cards with horizontal dividers (`rounded-xl border border-border divide-y divide-border bg-card/40`).
      - Segmented tab-switching controls (`inline-flex p-1 rounded-lg bg-secondary/50 border border-border/40 gap-1`, active tab `bg-background text-foreground shadow-sm`).
      - Complete removal of coloured emoji from tabs, filters, headings and buttons in favour of the authentic IDE aesthetic: minimalist SVG icons, strict typefaces and native badges (`text-[10px] font-semibold bg-secondary text-secondary-foreground px-2 py-0.5 rounded-full border border-border`).
      - Use of the Antigravity system theme tokens (`--background`, `--foreground`, `--muted-foreground`, `--card`, `--border`, `--secondary`, `--secondary-foreground`, `--primary`, `--destructive`).

45. **Rebuild of standard and bypass (fixed-ui-14)**:
    - Standard and bypass APKs built from the current repository tree (`rebuild.py both`) with the authentic Antigravity IDE styling.
    - Ready APKs: `Antigravity-BP-2.4.1-ru.fixed-ui-14-standard.apk` and `Antigravity-BP-2.4.1-ru.fixed-ui-14-bypass.apk` in the root of `Antigravity Projects/` (checksums — `SHA256SUMS.txt`).

46. **Updating the "User settings" section and direct links for obtaining API tokens in MCP**:
    - **Skills**:
      - The ability to **view** the contents of any skill (`SKILL.md`) in a modal with syntax highlighting and an agent-trigger description was added.
      - A function to **copy built-in skills and plugin skills** into user skills (`~/.gemini/config/skills/<name>/SKILL.md`) was implemented. The user can clone any system skill under their own name to customise its instructions.
      - **Editing** of the instructions and triggers of user skills directly from the interface was implemented.
      - The **"+ Create your own skill"** modal for quickly adding procedural instructions was kept and improved.
    - **Plugins**:
      - The **catalogue of ready-made plugins with one-click installation** was restored and extended:
        - *Google Workspace & Cloud* (integration with Docs, Sheets, Drive and the Cloud API).
        - *Python Data Science & ML* (a skill pack for EDA, data visualisation and machine learning).
        - *Docker & Container DevOps* (Dockerfile and docker-compose optimisation).
        - *Database Engineering & SQL* (schema design and SQL query optimisation).
        - *Security Audit & Hardening* (finding OWASP Top 10 vulnerabilities and auditing secrets).
        - *Git Automation & Conventional Flow* (Conventional Commits standards and PR review).
      - Management of installed plugins: enable/disable toggles, badges with the number of skills, rules and MCP servers, and a delete button for user plugins.
      - A "+ Create your own plugin" function for quickly scaffolding a plugin structure in `~/.gemini/config/plugins/`.
    - **Links for obtaining API tokens for MCP servers**:
      - Compact direct links to the official API-token portals (`dashboard.exa.ai`, `github.com/settings/tokens`, `aistudio.google.com`, `api.search.brave.com`, `notion.so/my-integrations`, `sentry.io/settings` and others) were added next to the key input fields in the MCP server cards.
      - The links open in the browser while preserving context and allow the token to be copied to the clipboard quickly.

47. **Rebuild of standard and bypass (fixed-ui-15)**:
    - Standard and bypass APKs built from the current repository tree (`rebuild.py both`).
    - Ready APKs: `Antigravity-BP-2.4.1-ru.fixed-ui-15-standard.apk` and `Antigravity-BP-2.4.1-ru.fixed-ui-15-bypass.apk` in the root of `Antigravity Projects/` (checksums — `SHA256SUMS.txt`).

48. **Curating the catalogues for Android: everything that does not work on the device is removed**:
    - An analysis of the stock "User settings" implementation (the *Customizations* screen of upstream Antigravity from the GitHub repository): Skills / Agents / MCP servers / Rules / Hooks / UI extensions, plus the remote *Build With Google Plugins* catalogue and the MCP template store ("Add MCP", search by name, one-click installation). The local implementation was brought to the same logic: Installed + Marketplace, nothing extra.
    - **MCP servers**: the `notion` and `sentry` entries were removed from the catalogue — they had no installation path on Android (an npx proxy without the component) and only cluttered the list. 10 servers that genuinely work on ARM64 remain: sequential-thinking, memory, filesystem, everything, exa, brave-search, context7, github-mcp-server, gopls (via pkg), StitchMCP (mcp-remote).
    - **Plugins**: `docker-devops` was removed from the one-click installation catalogue (Docker is unavailable on Android) and `database-tools` was retargeted from Postgres/MySQL to **SQLite — the native Android database** (`sqlite-optimizer` + `schema-design`). The final catalogue: Google Workspace & Cloud, Python Data Science & ML, SQLite & Mobile Databases, Security Audit & Hardening, Git Automation & Conventional Flow — all of them run on the device's stock runtimes (python3, git, sqlite, HTTP APIs).
    - The plugin catalogue tags were translated into Russian for interface consistency.
    - **Order in the "Skills" section**: the list (40+ entries from builtin/plugins) is now grouped into sections — "User-defined", "From plugins", "Built-in" — with headings and counters; the duplicate path lines in the card footers and the redundant type badges were removed (the group now conveys the type).

49. **Rebuild of standard and bypass (fixed-ui-16)**:
    - Standard and bypass APKs built from the current repository tree (`rebuild.py both`) with the cleaned MCP and plugin catalogues.
    - Ready APKs: `Antigravity-BP-2.4.1-ru.fixed-ui-16-standard.apk` and `Antigravity-BP-2.4.1-ru.fixed-ui-16-bypass.apk` in the root of `Antigravity Projects/` (checksums — `SHA256SUMS.txt`).

50. **Fixed the critical "Skills (0) / Plugins (0)" bug in the user settings**:
    - Cause: when the screen opened, two bridge polls started in parallel (`status` and `read-instructions`), and the global `pollTimer` of the first poll was cancelled by the second — the result of the skills and plugins scan **was never parsed**, and the list was always empty (the instructions did load, because they went through the second poll).
    - Fix: polling was switched to **independent timers per job** (`pollTimers[id]`), each poll parses **its own log** (`r.log`), the `activeJobs` counter replaces the single `job`; the eager instruction load on mount was removed (the tab picks it up when opened).
    - Result: opening the section now shows all **36 skills** (8 built-in + 28 from the flutter/android-cli/modern-web plugins) and **3 installed plugins**.

51. **Analysis and cleanup of the working MCP servers, catalogue extended with plugins from Build With Google**:
    - A full smoke test of all servers through a JSON-RPC `initialize`: **OK** — sequential-thinking, memory, filesystem, everything, exa, context7, github, StitchMCP (mcp-remote), the UTCP bridge (loads 4 manuals), gopls; the components node v24.22.2 / npm 12.2.2 / python 3.14.10 / git 2.56.0 are installed.
    - `brave-search` is left **disabled** — the config holds the `YOUR_BRAVE_KEY` placeholder; it will enable once a real key is inserted (the link for issuing a key is in the server card).
    - The config was cleaned: the dead stock `android-management-api` was removed (disabled, empty args); `MEMORY_FILE_PATH` for `memory` was set outside `node_modules` (protecting the knowledge graph from being wiped when the npm package updates).
    - The plugin catalogue gained three entries from the Build With Google store (photo 4): **Google Antigravity SDK** (a Python SDK for agents), **Science** (scientific tasks) and **Firebase** (Auth/Firestore/Functions) — all built on text skills and working on Android without extra runtimes.

52. **Rebuild of standard and bypass (fixed-ui-17)**:
    - Standard and bypass APKs built from the current repository tree (`rebuild.py both`) with the fixed skills/plugins scan and the updated catalogue.
    - Ready APKs: `Antigravity-BP-2.4.1-ru.fixed-ui-17-standard.apk` and `Antigravity-BP-2.4.1-ru.fixed-ui-17-bypass.apk` in the root of `Antigravity Projects/` (checksums — `SHA256SUMS.txt`).

53. **Toolchain fixes: Termux-JDK JVM paths and Flutter/Dart on Android (automation)**:
    - **Root cause of the JVM errors** (jadx/apktool/d8/apksigner/Gradle: `AccessDeniedException` in `/data/data/com.termux/...`): the Termux OpenJDK hard-codes `user.home` and `java.io.tmpdir` to inaccessible paths; the JVM ignores `TMPDIR` for `java.io.tmpdir`.
    - A new profile **`$PREFIX/etc/profile.d/65-agy-jvm.sh`** (part of the overlay): it sets `JAVA_TOOL_OPTIONS="-Duser.home=$HOME -Djava.io.tmpdir=…"` for **all** Java tools at once; the tmp directory is chosen after checking that `TMPDIR` is writable. `agy-fix-paths` gained step 3 — the profile restores itself when missing.
    - A new wrapper **`jadx-agy`**: sandbox JVM flags + `-Xmx1500m` (protection against OOM-kill/137 on ~2 GB of RAM), with `-j 2 --no-res` recommended; `--single-class-thread` does not exist in jadx 1.5.x.
    - A new idempotent script **`agy-fix-flutter`** (all 7 sections of the fixes document): swaps the glibc `cache/dart-sdk` for the bionic build from `pkg install dart` (with version comparison, the original kept as `dart-sdk.glibc`), patches `os.dart` / `platform.dart` / the pub-cache `local_platform.dart` (every `platform-*`), invalidates `flutter_tools.snapshot` only when real edits happen, fixes `gradle.properties` (`-Duser.home`/`-Djava.io.tmpdir`) and purges a broken `~/.gradle/native` (ELF magic check). Verified on the device: a second run reports "everything [ok], 0 fix(es)".
    - **Delivery mechanism**: `overlaySha256` in `app/assets/env/manifest.json` is a version token (decompiling `EnvInstaller` confirmed it: a mismatch with the `$PREFIX/.installed` marker triggers a merge copy of the overlay without erasing). The token is recomputed by the `tools/gen_env_overlay_sha.py` generator (scheme: sha256 over sorted "sha256 relpath" lines) → the new files land in `$PREFIX` on the next app start.
    - Documentation: `docs/jadx-fixes.md` and `docs/flutter-toolchain.md` (the complete fix documents), and section 8 "Toolchain Fixes" was added to the seed `AGENTS.md` and the environment `AGENTS.md` — the agent knows about `agy-fix-flutter` and `jadx-agy`.

54. **Rebuild of standard and bypass (fixed-ui-18)**:
    - Standard and bypass APKs built from the current repository tree (`rebuild.py both`) with the JVM/Flutter/jadx toolchain fixes in the overlay.
    - Ready APKs: `Antigravity-BP-2.4.1-ru.fixed-ui-18-standard.apk` and `Antigravity-BP-2.4.1-ru.fixed-ui-18-bypass.apk` in the root of `Antigravity Projects/` (checksums — `SHA256SUMS.txt`).

55. **Integrating the Flutter SDK into the tools, fixing the MCP configuration failure and the Stitch links (fixed-ui-19)**:
    - **Flutter SDK integration into "Settings → Tools" (`agy_tools.js`, `agy_tools.sh`)**:
      - A "Flutter & Dart" component group was added (component `flutter-sdk`, check `flutter,dart`) along with a ready "Flutter development" preset for one-click installation.
      - An automatic installation script `op_flutter()`: downloads the system packages (`dart`, `git`, `curl`, `tar`, `xz-utils`, `python`) automatically, clones the official `stable` SDK branch into `$HOME/flutter_sdk`, exports `FLUTTER_ROOT` and `$HOME/flutter_sdk/bin` into the environment (`write_env()`) and runs the bionic patcher `agy-fix-flutter` (replacing the glibc Dart SDK with the native Dart from `pkg`, adapting `os.dart`, `platform.dart` and `local_platform.dart` in the pub-cache).
      - Viability checks for the `flutter` and `dart` tools were added to the general verification (`op_verify`).
      - A function for a complete and clean removal of the Flutter SDK (`op_flutterremove`) was implemented, including clearing the exported paths.
      - Flutter installation progress tracking was added to the UI (`agy_tools.js`).
    - **Fixing the failure and persistence of MCP servers (`mcp_config.json`)**:
      - The `json.decoder.JSONDecodeError` that occurred when saving API keys (`set-key`) and toggling servers (`toggle`) with an empty (0-byte) `~/.gemini/config/mcp_config.json` file is eliminated.
      - An automatic fallback that initialises the `{"mcpServers": {}}` structure was added to all read/write operations of `op_mcp`.
    - **Masking API keys with asterisks (`***`)**:
      - Private-field detection in `agy_mcp.js` was fixed: the case-sensitive `indexOf("KEY")` check was replaced with the regular expression `/key|token|secret|auth|password/i`. The `X-Goog-Api-Key` (Stitch), `api_token` and `access_token` keys are now reliably masked as `type="password"`.
    - **Fixing StitchMCP**:
      - The official key-obtaining/authorisation URL was corrected: the link now points to `https://stitch.withgoogle.com/` instead of `aistudio.google.com`.
      - Automatic generation of a valid StitchMCP configuration in `mcp_config.json` was added, invoking it through `node`, the `mcp-remote` proxy, the arguments and a correct `LD_LIBRARY_PATH` environment.

56. **Rebuild of standard and bypass (fixed-ui-19)**:
    - Standard and bypass APKs built from the current repository tree (`rebuild.py both`) with all the tool, Flutter SDK and MCP server fixes.
    - Ready APKs: `Antigravity-BP-2.4.1-ru.fixed-ui-19-standard.apk` and `Antigravity-BP-2.4.1-ru.fixed-ui-19-bypass.apk`.

57. **Moving to the major version 3.0 (v3.0)**:
    - The project numbering was updated to its own major version **3.0**:
      - The manifest `app/AndroidManifest.xml` now declares version `3.0.0-ru.s7p1` (`versionName`).
      - The build configuration in `rebuild.py` was updated for the 3.0 release.
      - All 29 major blocks of improvements and fixes (items 28–56) developed after the public v2.4.1 audit on GitHub were consolidated into a single stable 3.0 branch.
    - The official release packages were built:
      - `Antigravity-BP-3.0-standard.apk` (base build)
      - `Antigravity-BP-3.0-bypass.apk` (region-bypass build)
    - SHA-256 checksums were generated in `SHA256SUMS.txt`.
<!-- /EN -->

## Что нового в 3.0.1

> **Примечание к архивным APK.** В GitHub Releases файлы Standard для 3.0.1 и 3.0.2 имеют одинаковую SHA-256. То же относится к паре Bypass. Имена файлов этих двух релизов не позволяют отличить версии приложения.


<!-- RU -->
Изменения, внесённые после релиза 3.0 на GitHub.

58. **Консоль приложения (Tools → Консоль приложения)**:
    - Команды выполняются отдельным запуском (`op_termrun`) в окружении приложения, без PTY сессии проекта — устранены ошибки `Terminal input failed: ENXIO/ENOENT` на `.agy-tools-terminal.fifo`.
    - Тулбар с кнопками «Копировать вывод» и «Очистить экран».
    - Кнопка `logcat` для быстрого снятия логов (`logcat -d -t 80 *:W`).
    - Каждая команда — отдельный job с кодом возврата; таймаут 25 с.

59. **История ошибок — фильтр настоящих сбоев**:
    - В журнал попадают только реальные ошибки (код возврата ≠ 0 или маркер `@@fail`).
    - Успешные установки, где слово «error» встречается в тексте лицензий или прогрессе, больше не засоряют окно.
    - Кнопки «Копировать всё» (clipboard API + fallback) и «Очистить» (`op_histclear`) в тулбаре.

60. **Прокрутка окна ошибок и терминала**:
    - Свой видимый ползунок (`attachScroll21`) — Android WebView не рисует `::-webkit-scrollbar`.
    - Позиция прокрутки сохраняется при догрузке текста; авто-прокрутка вниз только если пользователь уже у нижнего края.
    - Фоновая прокрутка чата заблокирована, пока модальное окно открыто (P2-22).

61. **PDF-экспорт сессий**:
    - Сборка PDF через `pymupdf` (`op_pdfin` + `op_pdf`), без пустого системного принтера.
    - Потоковая передача больших файлов через `@@PDFB64`-чанки.

62. **Защита потока чата (P2-16/P2-22)**:
    - Сторож зависшего потока сужен до URL генерации — фоновые запросы не обрываются.

63. **Подтверждение обновления пакетов (P2-11)**:
    - Перед `pkg upgrade` показывается число пакетов и объём загрузки; без подтверждения не запускается.

64. **Сортировка диалогов — узкое меню**:
    - Всплывающее меню сортировки («По дате обновления» / «Свой порядок») больше не растягивается на всю ширину панели: ширина по содержимому, максимум 210px поверх встроенного класса `w-56`.

65. **Экспорт сессий — текст и изображения**:
    - Markdown-файл и изображения сохраняются в исходном формате (`agy_export_session.js`).
<!-- /RU -->

<!-- EN -->
Changes made after the 3.0 release on GitHub.

58. **Application console (Tools → Application console)**:
    - Commands run as a separate invocation (`op_termrun`) in the app's environment, without a PTY session of the project — the `Terminal input failed: ENXIO/ENOENT` errors on `.agy-tools-terminal.fifo` are gone.
    - A toolbar with the "Copy output" and "Clear screen" buttons.
    - A `logcat` button for quickly capturing logs (`logcat -d -t 80 *:W`).
    - Every command is a separate job with a return code; timeout 25 s.

59. **Error history — a filter for genuine failures**:
    - Only real errors reach the log (non-zero return code or the `@@fail` marker).
    - Successful installations where the word "error" appears in licence text or progress output no longer clutter the window.
    - "Copy all" (clipboard API + fallback) and "Clear" (`op_histclear`) buttons in the toolbar.

60. **Scrolling of the error and terminal windows**:
    - Our own visible scrollbar (`attachScroll21`) — the Android WebView does not draw `::-webkit-scrollbar`.
    - The scroll position is preserved when more text loads; auto-scroll downwards only if the user is already at the bottom edge.
    - Background scrolling of the chat is blocked while the modal window is open (P2-22).

61. **PDF export of sessions**:
    - PDF assembly through `pymupdf` (`op_pdfin` + `op_pdf`), without the empty system printer.
    - Streaming of large files through `@@PDFB64` chunks.

62. **Chat stream protection (P2-16/P2-22)**:
    - The hung-stream watchdog is narrowed to the generation URL — background requests are not interrupted.

63. **Package upgrade confirmation (P2-11)**:
    - Before `pkg upgrade` the number of packages and the download size are shown; it does not start without confirmation.

64. **Conversation sorting — a narrow menu**:
    - The sorting popup ("By update date" / "Custom order") no longer stretches to the full width of the panel: width by content, at most 210px on top of the built-in `w-56` class.

65. **Session export — text and images**:
    - The Markdown file and the images are saved in their original format (`agy_export_session.js`).
<!-- /EN -->

## 3.1.0 — Динамический сплэш-скрин (Android 12+)

<!-- RU -->
- **Сплэш-скрин больше не захардкожен в розовый**: из `SplashTheme` (все конфигурации v31)
  удалён статический `windowSplashScreenAnimatedIcon` (`0x0101062d`).
  Android 12+ автоматически подставляет иконку **активного** `activity-alias`,
  поэтому при смене цвета/набора иконок в настройках сплэш-скрин меняется
  вместе с лаунчером без пересборки APK.
- `windowSplashScreenIconBackgroundColor` (`0x0101062e`) теперь ссылается на
  `@color/ic_launcher_background` (вместо невалидной ссылки на `@drawable/splash_icon`),
  фон иконки сплэша синхронизирован с активным набором.
- Патч автоматизирован в `tools/brand.py` (`build_overlay`): ретаргет и инвалидация
  выполняются на этапе сборки, попадание проверяется выводом
  `brand: dynamic splash: removed ... retargeted ...`.
<!-- /RU -->

<!-- EN -->
- **The splash screen is no longer hard-coded to pink**: the static `windowSplashScreenAnimatedIcon`
  (`0x0101062d`) was removed from `SplashTheme` (all v31 configurations).
  Android 12+ substitutes the icon of the **active** `activity-alias` automatically,
  so when the colour/icon set is changed in the settings the splash screen changes
  together with the launcher, with no APK rebuild.
- `windowSplashScreenIconBackgroundColor` (`0x0101062e`) now points at
  `@color/ic_launcher_background` (instead of an invalid reference to `@drawable/splash_icon`),
  so the splash icon background stays in sync with the active set.
- The patch is automated in `tools/brand.py` (`build_overlay`): the retargeting and invalidation
  run at build time, and the result is verified by the output
  `brand: dynamic splash: removed ... retargeted ...`.
<!-- /EN -->
