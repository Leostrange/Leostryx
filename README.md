<p align="center"><img src="assets/leostryx-banner.jpg" alt="Leostryx для Android" width="600"></p>

# Leostryx для Android

Откройте проект на телефоне и опишите задачу в чате. Leostryx работает на базе Antigravity: агент может изменить код, запустить команду в терминале и собрать приложение прямо на Android. Выберите Gemini или подключите своего ИИ-провайдера.

**Стабильный релиз · 3.2.8 · сборка 3208**<br>
Android 8.0 и выше · ARM64

- **[Скачать Standard APK][standard]** — основной вариант для Gemini и пользовательских провайдеров.
- **[Скачать Bypass APK][bypass]** — вариант с изменённой региональной проверкой Gemini.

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

## Что нового в 3.2.8

- **Встроенный браузер агента (`agy-browser`) и голосовая запись.** Агент может открывать и читать страницы, нажимать элементы и делать скриншоты через встроенный MCP-браузер (`/web`), а в поле ввода появилась запись голосовых сообщений.
- **Быстрый селектор моделей и выбор мышления.** Кэш по ревизии убрал сотни лишних чтений моста и перерисовок DOM — меню моделей и усилий мышления открывается плавно.
- **Холодный старт окружения, `CMake 3.22.1` (ARM64) и фикс `npx`/PATH.** Все 10 переменных Android/NDK/Java/Gradle видны с первого вызова терминала; обёртка `bash` сохраняет унаследованный `PATH` (работают `npx`, `modern-web-guidance`, `npm run`, `.venv`); в «Инструменты» добавлен настоящий Kitware `CMake 3.22.1` ARM64 и улучшена диагностика Shizuku.
- **Гифки/звуки ошибок, «Оформление» и русские метки времени.** Настройки гифок и звука возвращены в «Оформление», при ошибке задачи корректно проигрываются гифка и звук ошибки (через события ядра UI `wEd`/`Bmb` и DOM-фолбэк), а относительное время сообщений переведено на русский с правильными склонениями.

[Все изменения 3.2.8][release] · [История версий](CHANGELOG.md)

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

[Архив исходников релиза][source] — единый zip-архив `Leostryx-3.2.8-source.zip` со всем деревом исходников проекта (включая `smali/com/agy/*`, без `.git`, `dist` и ключей подписи). Для сборки из рабочего дерева репозитория используются Python 3 и OpenJDK 17. Из корня проекта выполните:

```sh
python3 rebuild.py both
```

Для одного варианта передайте `standard` или `bypass`. Сборщик помещает подписанные APK в `dist/signed/` и пакует архив исходников. Логика упаковки и подписи описана в [rebuild.py](rebuild.py).

</details>

<details>
<summary><strong>English overview</strong></summary>

Leostryx is an Android build of Antigravity for working with an AI coding agent on your phone. Open a project, choose a provider and use the chat to edit files or run commands.

**Stable release 3.2.8, build 3208** requires Android 8.0 or later on ARM64. Download [Standard][standard] for the default core or [Bypass][bypass] for the alternative Gemini region check. Building on the `2.41.2` core, Swarm, Remote Control, and isolated localhost preview from `3.2.7`, this release adds the built-in `agy-browser` MCP browser (`/web`), voice recording, real ARM64 Kitware `CMake 3.22.1` in Tools, and `fix18` error diagnostic cards; fixes model-selector lag, cold-start Android environment variables (10/10), child-`bash` `PATH` preservation (`npx`/`npm`/`.venv`), Shizuku diagnostics, Russian relative timestamps, Appearance GIF/sound settings placement, reliable error vs completion GIF/sound detection, and cleans up the `bypass` core patch to 15 bytes. See the [release notes][release] for details.

</details>

## Проект и лицензия

Leostryx основан на [Antigravity для Android](https://github.com/werdio325-png/antigravity-android). Сборку поддерживает [Leostrange](https://github.com/Leostrange). Код проекта распространяется по [Apache License 2.0](LICENSE). Для сторонних компонентов действуют лицензии их авторов.

[standard]: https://github.com/Leostrange/Leostryx/releases/download/v3.2.8/Leostryx-3.2.8-standard.apk
[bypass]: https://github.com/Leostrange/Leostryx/releases/download/v3.2.8/Leostryx-3.2.8-bypass.apk
[release]: https://github.com/Leostrange/Leostryx/releases/tag/v3.2.8
[sums]: https://github.com/Leostrange/Leostryx/releases/download/v3.2.8/SHA256SUMS-3.2.8.txt
[source]: https://github.com/Leostrange/Leostryx/releases/tag/v3.2.8
[telegram]: https://t.me/+qji9jQ68cWRmZDky
