<p align="center"><img src="assets/leostryx-banner.jpg" alt="Leostryx для Android" width="600"></p>

# Leostryx для Android

Откройте проект на телефоне и опишите задачу в чате. Leostryx работает на базе Antigravity: агент может изменить код, запустить команду в терминале и собрать приложение прямо на Android. Выберите Gemini или подключите своего ИИ-провайдера.

**Стабильный релиз · 3.3.3 · сборка 3303**<br>
Android 8.0 и выше · ARM64

- **[Скачать Standard APK][standard]** — основной вариант для Gemini и пользовательских провайдеров.
- **[Скачать Bypass APK][bypass]** — вариант с изменённой региональной проверкой Gemini.
- **[Скачать Leostryx Bridge for Windows (`LeostryxBridge.exe`)][bridge]** — готовое приложение для удалённого управления Antigravity Desktop на ПК (Wi-Fi / Tailscale / 4G через Cloudflare Tunnel HTTPS, без Python).

[Страница релиза][release] · [Контрольные суммы SHA-256][sums] · [Telegram][telegram]

## Интерфейс

Слева — проекты и чаты, справа — выбор модели. Коснитесь снимка, чтобы рассмотреть детали.

<a href="assets/screenshots/home.jpg"><img src="assets/screenshots/home.jpg" width="47%" alt="Главный экран с проектами и чатами"></a>
<a href="assets/screenshots/models.jpg"><img src="assets/screenshots/models.jpg" width="47%" alt="Выбор модели и уровня мышления"></a>

<details>
<summary>Щит, диктовка и темы оформления</summary>

**Разрешения агента и голосовой ввод**

<a href="assets/screenshots/shield.jpg"><img src="assets/screenshots/shield.jpg" width="47%" alt="Щит и разрешения агента"></a>
<a href="assets/screenshots/dictation.jpg"><img src="assets/screenshots/dictation.jpg" width="47%" alt="Настройки диктовки"></a>

**Тёмная и светлая темы**

<a href="assets/screenshots/dark-theme.jpg"><img src="assets/screenshots/dark-theme.jpg" width="47%" alt="Настройка тёмной темы"></a>
<a href="assets/screenshots/light-theme.jpg"><img src="assets/screenshots/light-theme.jpg" width="47%" alt="Настройка светлой темы"></a>

</details>

## Что нового в 3.3.3

- **Встроенная локальная память проекта (`leostryx-memory`, SQLite FTS5).** Офлайн MCP-сервер с русским стеммингом Snowball, историей решений (`supersedes`), синонимами, точным поиском по меткам (`ё`, `C++`) и защитой от случайной записи API-ключей/секретов. Включается в 1 клик в **Настройки → MCP** (с выбором ID проекта и переключателем записи `--enable-writes`).
- **Офлайн-ридер документов (`leostryx-docs`, `anymd 8.6.0` WASM).** Чтение PDF, DOCX, PPTX, XLSX, HTML, CSV и Markdown с точными цитатами страниц (`#page=N`) прямо на телефоне без отправки файлов в облако. Движок (~3.4 МБ, проверка SHA-256) ставится в 1 тап в **Настройки → Инструменты** или прямо с карточки в **Настройки → MCP**; инструмент `anymd_import_local` позволяет агенту читать локальные файлы проекта без ручного копирования в `inbox`.

[Все изменения 3.3.3][release] · [История версий](CHANGELOG.md)

## Гайд: удалённое управление ПК (Leostryx Bridge for Windows)

<p align="center"><img src="assets/screenshots/leostryx-bridge.jpg" alt="Leostryx Bridge для Windows" width="600"></p>

1. **Запустите [LeostryxBridge.exe][bridge] на Windows-ПК** (Python не требуется). Убедитесь, что открыт **Antigravity Desktop** — индикатор в трее станет зелёным.
2. **Выберите режим подключения:**
   - **`HTTPS (4G)` (рекомендуется, Wi-Fi ↔ 4G/5G без VPS):** при первом запуске нажмите **«Скачать cloudflared»**, дождитесь появления QR-кода и ссылки `https://….trycloudflare.com` (для постоянного адреса настройте домен через кнопку **«Домен…»**).
   - **`Wi-Fi` (только домашняя сеть):** один раз нажмите **«Брандмауэр TCP 48220»** и подтвердите UAC.
   - **`Tailscale`:** если клиент установлен на ПК и телефоне, программа сама подхватит приватный адрес `100.x.y.z`.
3. **Подключите телефон.** В Leostryx откройте **Удалённое управление → Antigravity на ПК → QR / Ссылка**, отсканируйте QR-код из окна `LeostryxBridge.exe` (или нажмите **«Копировать ссылку»**).
4. **Работайте в нативном чате:** список **«☰ Диалоги»** (создание, переименование, удаление), модели и мышление, профиль безопасности (`Спрашивать / Авто / Турбо`), субагенты, фото и документы (открываются внутри чата), размышления агента и интерактивные вопросы/подтверждения.

Подробное описание, архитектура, API (11 эндпоинтов) и решение частых проблем: [tools/pc_bridge/README.md](tools/pc_bridge/README.md).

## Установка и обновление

1. Скачайте один из двух APK выше. Для сторонних провайдеров подойдёт Standard.
2. Откройте файл на телефоне и подтвердите установку. Если Android запросит разрешение, разрешите установку для приложения, из которого открыли APK.
3. При обновлении Leostryx 3.x с тем же пакетом `com.agyru.t2` и той же подписью установите APK поверх текущей версии. Для перехода со старой сборки с другой подписью сначала сохраните нужные данные.

## Возможности

- **Модели и чат.** Gemini, пользовательские API, вложения, ветвление диалогов и сжатие контекста. Поддержка изображений, аудио, видео и вызова инструментов зависит от модели и провайдера.
- **Агенты и инструменты.** Субагенты доступны через `@` и меню действий. Возможности агента можно расширять плагинами и MCP-серверами. Для разработки есть терминал, встроенный редактор кода, logcat, инструменты Gradle и установка Flutter SDK.
- **Разрешения.** В меню «Щит» задаются профиль безопасности, доступ к файлам и сети, правила запуска терминала и выполнения JavaScript в браузере.
- **Оформление.** Светлая, тёмная и пользовательские темы, масштаб интерфейса, настройка шрифтов и цветов. Для значка приложения доступны волк, медведь, рысь и сова.
- **Интеграция с Android.** Голосовой ввод с офлайн-распознаванием речи Sherpa-ONNX, уведомления о задачах, открытие файлов проекта в проводнике и просмотр локального видео.

<details>
<summary><strong>Исходники и сборка</strong></summary>

[Архив исходников релиза][source] — единый zip-архив `Leostryx-3.3.3-source.zip` со всем деревом исходников проекта (включая `smali/com/agy/*`, без `.git`, `dist` и ключей подписи). Для сборки из рабочего дерева репозитория используются Python 3 и OpenJDK 17. Из корня проекта выполните:

```sh
python3 rebuild.py both
```

Для одного варианта передайте `standard` или `bypass`. Сборщик помещает подписанные APK в `dist/signed/` и пакует архив исходников. Логика упаковки и подписи описана в [rebuild.py](rebuild.py).

</details>

<details>
<summary><strong>English overview</strong></summary>

Leostryx is an Android build of Antigravity for working with an AI coding agent on your phone. Open a project, choose a provider and use the chat to edit files or run commands.

**Stable release 3.3.3, build 3303** requires Android 8.0 or later on ARM64. Download [Standard][standard], [Bypass][bypass], or the standalone Windows tray app [`LeostryxBridge.exe`][bridge] (no Python required, supports Wi-Fi, Tailscale, and 4G/5G via Cloudflare Tunnel HTTPS). This release adds built-in offline local MCP servers: **`leostryx-memory`** (SQLite FTS5 with Russian Snowball stemming, decision history, synonyms, and credential-filter guard) and **`leostryx-docs`** (`anymd 8.6.0` WASM offline PDF/DOCX/PPTX/XLSX/HTML/CSV/MD reader with `#page=N` citations and 1-tap engine installer in Tools & MCP settings). See [tools/pc_bridge/README.md](tools/pc_bridge/README.md) and the [release notes][release].

</details>

## Проект и лицензия

Leostryx основан на [Antigravity для Android](https://github.com/werdio325-png/antigravity-android). Сборку поддерживает [Leostrange](https://github.com/Leostrange). Код проекта распространяется по [Apache License 2.0](LICENSE). Для сторонних компонентов действуют лицензии их авторов.

[standard]: https://github.com/Leostrange/Leostryx/releases/download/v3.3.3/Leostryx-3.3.3-standard.apk
[bypass]: https://github.com/Leostrange/Leostryx/releases/download/v3.3.3/Leostryx-3.3.3-bypass.apk
[bridge]: https://github.com/Leostrange/Leostryx/releases/download/v3.3.3/LeostryxBridge.exe
[release]: https://github.com/Leostrange/Leostryx/releases/tag/v3.3.3
[sums]: https://github.com/Leostrange/Leostryx/releases/download/v3.3.3/SHA256SUMS-3.3.3.txt
[source]: https://github.com/Leostrange/Leostryx/releases/tag/v3.3.3
[telegram]: https://t.me/+qji9jQ68cWRmZDky
