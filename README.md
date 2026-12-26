<p align="center"><img src="assets/leostryx-banner.jpg" alt="Leostryx для Android" width="600"></p>

# Leostryx для Android

Откройте проект на телефоне и опишите задачу в чате. Leostryx работает на базе Antigravity: агент может изменить код, запустить команду в терминале и собрать приложение прямо на Android. Выберите Gemini или подключите своего ИИ-провайдера.

**Стабильный релиз · 3.3.0 · сборка 3300**<br>
Android 8.0 и выше · ARM64

- **[Скачать Standard APK][standard]** — основной вариант для Gemini и пользовательских провайдеров.
- **[Скачать Bypass APK][bypass]** — вариант с изменённой региональной проверкой Gemini.
- **[Скачать PC Bridge (`leostryx-pc-bridge-3.3.0.zip`)][bridge]** — локальный мост для удалённого управления Antigravity Desktop на ПК.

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

## Что нового в 3.3.0

- **Нативное удалённое управление ПК (Antigravity Desktop) по Wi-Fi/LAN.** Полноценный чат прямо внутри Leostryx через локальный мост [`tools/pc_bridge/`](tools/pc_bridge/) (`leostryx-pc-bridge-3.3.0.zip`) без браузера и без `X-Frame-Options`.
- **Список «Диалоги» как в приложении.** Переключение, создание, переименование (`UpdateConversationAnnotations` с `cascadeIds`) и удаление (`DeleteCascadeTrajectory`) чатов на ПК с видимыми кнопками на каждой строке.
- **Панель ввода в стиле основного чата.** Монохромные SVG-иконки, карточка **«Модель»** с группировкой по семейству и выбором уровня мышления прямо в строке, **«Профиль безопасности»** (3 режима: Запрашивать подтверждение / С помощью агента / Турборежим), меню **`+` («Добавить контекст»)**, **«Субагенты»**, **«Контекст и статус»**, подсказки `/` и `@`, превью фото, вставка из буфера и голосовой ввод с живой строкой распознавания.
- **Подтверждения и вопросы агента прямо в чате.** Карточки разрешений («Разрешить» / «Отклонить») и вопросов `askQuestion` с вариантами ответа и своим вводом.
- **Улучшенный QR-сканер и сохранение сессии.** Прямое открытие сканера, автоподключение по `leostryx://pair?...`, сохранение активной сессии при выходе из «Устройств» и автоматический показ подключённого ПК-чата по кнопке удалённого управления в шапке.
- **Мост `leostryx_pc_bridge.py`:** обнаружение `hub_*.json`, автоопределение модели по умолчанию (`resolve_default_model`), отправка фото без текста и защита от пустого `planModel`.

[Все изменения 3.3.0][release] · [История версий](CHANGELOG.md)

## Гайд: удалённое управление ПК (Antigravity Desktop)

1. **Запустите мост на Windows-ПК.** Откройте **Antigravity Desktop**, распакуйте [`leostryx-pc-bridge-3.3.0.zip`][bridge] и запустите `start_windows.bat` (скрипт сам поставит пакет `qrcode` и выведет QR-код в консоль).
2. **Откройте порт в Брандмауэре Windows (один раз).** Если телефон не видит ПК, выполните в PowerShell от администратора:
   ```powershell
   New-NetFirewallRule -DisplayName "Leostryx PC Bridge" -Direction Inbound -Protocol TCP -LocalPort 48220 -Action Allow
   ```
3. **Подключите телефон (одна Wi-Fi сеть или VPN/Tailscale).** В Leostryx нажмите кнопку удалённого управления в шапке (или **Настройки → Удалённое управление → Antigravity на ПК → QR / Ссылка**), отсканируйте QR-код из окна `start_windows.bat` или вставьте ссылку `leostryx://pair?url=...&token=...&name=...`.
4. **Работайте в нативном чате:**
   - Нажмите на строку **«☰ Диалоги»**, чтобы открыть список чатов ПК, создать новый (`+`), переименовать (`✎`) или удалить (`🗑`).
   - В нижней панели выберите модель и уровень мышления (иконка искры), профиль безопасности (щит), субагента (робот), прикрепите файл/фото (`+`) или используйте микрофон.
   - Запросы подтверждения команд и вопросы агента приходят карточками прямо в ленту чата.
   - Выход в **«Устройства»** не сбрасывает сессию — завершает её только кнопка `✕` в шапке.
5. **Если что-то пошло не так:** при `Unauthorized` закройте лишние окна `start_windows.bat` и отсканируйте QR заново; при ошибке «Нет связи» проверьте, что телефон и ПК в одной сети Wi-Fi и не мешает VPN/брандмауэр. Подробности: [tools/pc_bridge/README.md](tools/pc_bridge/README.md).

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

[Архив исходников релиза][source] — единый zip-архив `Leostryx-3.3.0-source.zip` со всем деревом исходников проекта (включая `smali/com/agy/*`, без `.git`, `dist` и ключей подписи). Для сборки из рабочего дерева репозитория используются Python 3 и OpenJDK 17. Из корня проекта выполните:

```sh
python3 rebuild.py both
```

Для одного варианта передайте `standard` или `bypass`. Сборщик помещает подписанные APK в `dist/signed/` и пакует архив исходников. Логика упаковки и подписи описана в [rebuild.py](rebuild.py).

</details>

<details>
<summary><strong>English overview</strong></summary>

Leostryx is an Android build of Antigravity for working with an AI coding agent on your phone. Open a project, choose a provider and use the chat to edit files or run commands.

**Stable release 3.3.0, build 3300** requires Android 8.0 or later on ARM64. Download [Standard][standard] for the default core, [Bypass][bypass] for the alternative Gemini region check, or the [PC Bridge][bridge] (`leostryx-pc-bridge-3.3.0.zip`) for native remote control of Antigravity Desktop on Windows over Wi-Fi/LAN. This release adds a native PC chat with a full Conversations list (create/rename/delete), a redesigned composer matching the main chat (grouped model+thinking selector, 3-mode security profile, `+` context menu, subagents, context/status info, `/` and `@` autocomplete, image attachments & paste, live voice dictation), inline permission confirmations and `askQuestion` cards, an improved QR scanner, persistent sessions, and `resolve_default_model` fallback in the bridge.

**Remote Control Quick Start (EN):** open **Antigravity Desktop** on Windows, unzip [`leostryx-pc-bridge-3.3.0.zip`][bridge], run `start_windows.bat` (allow TCP port `48220` in Windows Firewall if needed), then open **Remote Control → Antigravity on PC → QR / Link** in Leostryx and scan the QR code or paste `leostryx://pair?...`. Leaving **Devices** keeps the session active; tap `✕` to end it. See [tools/pc_bridge/README.md](tools/pc_bridge/README.md) and the [release notes][release] for details.

</details>

## Проект и лицензия

Leostryx основан на [Antigravity для Android](https://github.com/werdio325-png/antigravity-android). Сборку поддерживает [Leostrange](https://github.com/Leostrange). Код проекта распространяется по [Apache License 2.0](LICENSE). Для сторонних компонентов действуют лицензии их авторов.

[standard]: https://github.com/Leostrange/Leostryx/releases/download/v3.3.0/Leostryx-3.3.0-standard.apk
[bypass]: https://github.com/Leostrange/Leostryx/releases/download/v3.3.0/Leostryx-3.3.0-bypass.apk
[bridge]: https://github.com/Leostrange/Leostryx/releases/download/v3.3.0/leostryx-pc-bridge-3.3.0.zip
[release]: https://github.com/Leostrange/Leostryx/releases/tag/v3.3.0
[sums]: https://github.com/Leostrange/Leostryx/releases/download/v3.3.0/SHA256SUMS-3.3.0.txt
[source]: https://github.com/Leostrange/Leostryx/releases/tag/v3.3.0
[telegram]: https://t.me/+qji9jQ68cWRmZDky
