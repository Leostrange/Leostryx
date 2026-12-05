<p align="center"><img src="assets/leostryx-banner.jpg" alt="Leostryx для Android" width="600"></p>

# Leostryx для Android

Откройте проект на телефоне и опишите задачу в чате. Leostryx работает на базе Antigravity: агент может изменить код, запустить команду в терминале и собрать приложение прямо на Android. Выберите Gemini или подключите своего ИИ-провайдера.

**Стабильный релиз · 3.2.2 · сборка 96**<br>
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

## Что нового в 3.2.2

- **Пять новых групп в каталоге «Инструменты».** «Реверс-инжиниринг» (radare2, binwalk, capstone, dex2jar), «Терминал и редакторы» (tmux, neovim, micro, fzf, bat, eza), «Данные и форматы» (sqlite, litecli, yq, dasel, duckdb), «Сеть и удалённое управление» (mosh, autossh, rclone, cloudflared) и «Качество кода и git» (shellcheck, shfmt, ruff, gitleaks, lazygit, git-delta).
- **Пресет «Реверс-инжиниринг».** radare2, binwalk, capstone и dex2jar одной кнопкой.
- **Пакеты pip.** ropper, ropgadget и pwntools ставятся из PyPI прямо из каталога: статус определяется по `*.dist-info`, без запуска интерпретатора.
- **Честный verify.** Новые инструменты реально проверяются: shellcheck/shfmt/ruff прогоняют код, sqlite3 выполняет запрос, capstone и rasm2 дизассемблируют инструкцию, binwalk сканирует файл, pip-пакеты импортируются.

[Все изменения 3.2.2][release] · [История версий](CHANGELOG.md)

## Установка и обновление

1. Скачайте один из двух APK выше. Для сторонних провайдеров подойдёт Standard.
2. Откройте файл на телефоне и подтвердите установку. Если Android запросит разрешение, разрешите установку для приложения, из которого открыли APK.
3. При обновлении Leostryx 3.x с тем же пакетом `com.agyru.t2` и той же подписью установите APK поверх текущей версии. Для перехода со старой сборки с другой подписью сначала сохраните нужные данные.

## Возможности

- **Модели и чат.** Gemini, пользовательские API, вложения, ветвление диалогов и сжатие контекста. Поддержка изображений, аудио, видео и вызова инструментов зависит от модели и провайдера.
- **Агенты и инструменты.** Субагенты доступны через `@` и меню действий. Возможности агента можно расширять плагинами и MCP-серверами. Для разработки есть терминал, logcat, инструменты Gradle и установка Flutter SDK.
- **Разрешения.** В меню «Щит» задаются профиль безопасности, доступ к файлам и сети, правила запуска терминала и выполнения JavaScript в браузере.
- **Оформление.** Светлая, тёмная и пользовательские темы, настройка шрифтов и цветов. Для значка приложения доступны волк, медведь, рысь и сова.
- **Интеграция с Android.** Голосовой ввод с офлайн-распознаванием речи Sherpa-ONNX, уведомления о задачах, открытие файлов проекта в проводнике и просмотр локального видео.

<details>
<summary><strong>Исходники и сборка</strong></summary>

[Архив исходников релиза][source] — единый zip-архив `Leostryx-repo.zip` со всем деревом проекта (без `.git` и `dist`). Для сборки из рабочего дерева репозитория используются Python 3 и OpenJDK 17. Из корня проекта выполните:

```sh
python3 rebuild.py both
```

Для одного варианта передайте `standard` или `bypass`. Сборщик помещает подписанные APK в `dist/signed/` и заново пакует архив исходников `Leostryx-repo.zip`. Логика упаковки и подписи описана в [rebuild.py](rebuild.py).

</details>

<details>
<summary><strong>English overview</strong></summary>

Leostryx is an Android build of Antigravity for working with an AI coding agent on your phone. Open a project, choose a provider and use the chat to edit files or run commands.

**Stable release 3.2.2, build 96** requires Android 8.0 or later on ARM64. Download [Standard][standard] for the default core or [Bypass][bypass] for the alternative Gemini region check. This release expands the Tools catalog with five new groups (reverse engineering, terminal and editors, data and formats, network and remote control, code quality and git), adds a one-tap Reverse Engineering preset, PyPI `pip` packages and honest verify checks that actually run every tool. See the [release notes][release] for details.

</details>

## Проект и лицензия

Leostryx основан на [Antigravity для Android](https://github.com/werdio325-png/antigravity-android). Сборку поддерживает [Leostrange](https://github.com/Leostrange). Код проекта распространяется по [Apache License 2.0](LICENSE). Для сторонних компонентов действуют лицензии их авторов.

[standard]: https://github.com/Leostrange/Leostryx/releases/download/v3.2.2/Leostryx-3.2.2-standard.apk
[bypass]: https://github.com/Leostrange/Leostryx/releases/download/v3.2.2/Leostryx-3.2.2-bypass.apk
[release]: https://github.com/Leostrange/Leostryx/releases/tag/v3.2.2
[sums]: https://github.com/Leostrange/Leostryx/releases/download/v3.2.2/SHA256SUMS-3.2.2.txt
[source]: https://github.com/Leostrange/Leostryx/releases/tag/v3.2.2
[telegram]: https://t.me/+qji9jQ68cWRmZDky
