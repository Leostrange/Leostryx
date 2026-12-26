<p align="center"><img src="assets/leostryx-banner.jpg" alt="Leostryx для Android" width="600"></p>

# Leostryx для Android

Откройте проект на телефоне и опишите задачу в чате. Leostryx работает на базе Antigravity: агент может изменить код, запустить команду в терминале и собрать приложение прямо на Android. Выберите Gemini или подключите своего ИИ-провайдера.

**Стабильный релиз · 3.3.1 · сборка 3301**<br>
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

## Что нового в 3.3.1

- **`LeostryxBridge.exe` для Windows (Wi-Fi / Tailscale / HTTPS 4G без VPS).** Готовое приложение в системном трее с чётким QR-кодом, автозапуском, кнопкой Брандмауэра Windows (UAC) и встроенным Cloudflare Tunnel (HTTP/2 over TCP 443) — Python не нужен. Подробнее: [tools/pc_bridge/README.md](tools/pc_bridge/README.md).
- **Ускорение удалённого чата и устранение лага клавиатуры в Android WebView.** Прямой `fetch()` для всех эндпоинтов по `https://` / LAN, мгновенное оптимистичное скрытие карточек `question`/`confirm` (с откатом при ошибке), инкрементальный рендер ленты, отказ от сброса `height = "auto"` при росте текста, защита IME-композиции, умный поллинг (пауза при печати, `4.5 с` в простое) и CSS-изоляция (`contain`, `content-visibility`, отключение `backdrop-filter` на композере).
- **Фото, документы и размышления агента прямо в чате ПК.** Квадратные плитки вложений с `✕` внизу, сжатие крупных фото (`1280 px` JPEG), чанковая отправка/чтение без лимита `termrun` (`4000` символов) и без обрезки длинных чатов, ленивый показ фото в Lightbox, встроенный просмотр текстовых документов, блок **«Размышления»** (`thinking` / `thinkingDuration`) и закреплённая панель интерактивных вопросов `askQuestion` (`‹ 1 / N ›`).
- **Модели, мышление и локальные разрешения.** Отображение `defaultModel` в режиме «Авто (ПК)», компактные кнопки уровней (`Low / Med / High / XH`) прямо в строках моделей, отдельная полоса **«Мышление»**, индикатор режима на кнопке щита и выбор области разрешения в карточках подтверждения (**Отклонить / Разрешить 1 раз / Для чата / Всегда**).
- **Фикс `AgyResponses` (`classes7.dex`).** Обновлён `User-Agent` для `api.xingchiapi.com` (`codex_cli_rs/0.177.3`).

[Все изменения 3.3.1][release] · [История версий](CHANGELOG.md)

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

[Архив исходников релиза][source] — единый zip-архив `Leostryx-3.3.1-source.zip` со всем деревом исходников проекта (включая `smali/com/agy/*`, без `.git`, `dist` и ключей подписи). Для сборки из рабочего дерева репозитория используются Python 3 и OpenJDK 17. Из корня проекта выполните:

```sh
python3 rebuild.py both
```

Для одного варианта передайте `standard` или `bypass`. Сборщик помещает подписанные APK в `dist/signed/` и пакует архив исходников. Логика упаковки и подписи описана в [rebuild.py](rebuild.py).

</details>

<details>
<summary><strong>English overview</strong></summary>

Leostryx is an Android build of Antigravity for working with an AI coding agent on your phone. Open a project, choose a provider and use the chat to edit files or run commands.

**Stable release 3.3.1, build 3301** requires Android 8.0 or later on ARM64. Download [Standard][standard], [Bypass][bypass], or the standalone Windows tray app [`LeostryxBridge.exe`][bridge] (no Python required, supports Wi-Fi, Tailscale, and 4G/5G via Cloudflare Tunnel HTTPS). This release delivers full Android WebView keyboard lag elimination, direct `fetch()` across all endpoints over HTTPS/LAN, instant optimistic dismissal for interactive cards, incremental feed rendering, inline image/document viewers, collapsible agent thinking blocks, `defaultModel` & inline model/thinking selectors, permission scopes (`once` / `conversation` / `always`), and updated `AgyResponses` `User-Agent`. See [tools/pc_bridge/README.md](tools/pc_bridge/README.md) and the [release notes][release].

</details>

## Проект и лицензия

Leostryx основан на [Antigravity для Android](https://github.com/werdio325-png/antigravity-android). Сборку поддерживает [Leostrange](https://github.com/Leostrange). Код проекта распространяется по [Apache License 2.0](LICENSE). Для сторонних компонентов действуют лицензии их авторов.

[standard]: https://github.com/Leostrange/Leostryx/releases/download/v3.3.1/Leostryx-3.3.1-standard.apk
[bypass]: https://github.com/Leostrange/Leostryx/releases/download/v3.3.1/Leostryx-3.3.1-bypass.apk
[bridge]: https://github.com/Leostrange/Leostryx/releases/download/v3.3.1/LeostryxBridge.exe
[release]: https://github.com/Leostrange/Leostryx/releases/tag/v3.3.1
[sums]: https://github.com/Leostrange/Leostryx/releases/download/v3.3.1/SHA256SUMS-3.3.1.txt
[source]: https://github.com/Leostrange/Leostryx/releases/tag/v3.3.1
[telegram]: https://t.me/+qji9jQ68cWRmZDky
