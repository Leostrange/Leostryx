<p align="center"><img src="assets/leostryx-banner.jpg" alt="Leostryx для Android" width="600"></p>

# Leostryx для Android

Откройте проект на телефоне и опишите задачу в чате. Leostryx работает на базе Antigravity: агент может изменить код, запустить команду в терминале и собрать приложение прямо на Android. Выберите Gemini или подключите своего ИИ-провайдера.

**Стабильный релиз · 3.2.5 · сборка 105**<br>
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

## Что нового в 3.2.5

- **Надёжный возврат в чат при смене ядра (Gemini ↔ пользовательские модели).** Экран загрузки теперь ждёт реальной готовности UI, не перезагружает страницу во время прогрева ядра и сохраняет маршрут чата при переключении из любого места (включая настройки).
- **Исправленный логотип на экране загрузки.** Починены контуры совы и рыси, кэш контуров переведён на v2 с валидацией и абсолютными путями `/brand/...`, а фон и карточка загрузки всегда непрозрачные.
- **Бейдж фактической модели субагента.** Рядом с заголовком карточки и вкладки субагента отображается реальная модель генерации с индикаторами `≠` (отличается от родителя) и `↻` (смена модели по шагам).
- **Быстрые действия файлов, Lightbox и тяжёлые вложения.** Лонгпресс по пути в чате открывает карточку действий («В редактор», «Открыть в приложении» по MIME, «Открыть папку», копирование полного и относительного пути); тап по фото в чате и поле ввода открывает полноразмерный оригинал с чётким pinch-to-zoom; тяжёлые файлы (>10 МБ для PDF/документов/текста, ≥20 МБ для остальных) добавляются ссылкой `file:///...`.

[Все изменения 3.2.5][release] · [История версий](CHANGELOG.md)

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

[Архив исходников релиза][source] — единый zip-архив `Leostryx-repo.zip` со всем деревом проекта (без `.git` и `dist`). Для сборки из рабочего дерева репозитория используются Python 3 и OpenJDK 17. Из корня проекта выполните:

```sh
python3 rebuild.py both
```

Для одного варианта передайте `standard` или `bypass`. Сборщик помещает подписанные APK в `dist/signed/` и пакует архив исходников. Логика упаковки и подписи описана в [rebuild.py](rebuild.py).

</details>

<details>
<summary><strong>English overview</strong></summary>

Leostryx is an Android build of Antigravity for working with an AI coding agent on your phone. Open a project, choose a provider and use the chat to edit files or run commands.

**Stable release 3.2.5, build 105** requires Android 8.0 or later on ARM64. Download [Standard][standard] for the default core or [Bypass][bypass] for the alternative Gemini region check. This release fixes returning to the chat after switching between Gemini and custom providers (waiting for UI readiness, preserving chat route from Settings, and preventing reload loops), fixes loading screen owl/lynx logo contours, v2 contour caching, and opaque backgrounds, and adds actual subagent model badges (`≠`/`↻`), quick file path actions (open in app by MIME, copy full/relative path), full-resolution image Lightbox with crisp pinch-to-zoom in chat and composer previews, and automatic local `file://` linking for oversized chat attachments. See the [release notes][release] for details.

</details>

## Проект и лицензия

Leostryx основан на [Antigravity для Android](https://github.com/werdio325-png/antigravity-android). Сборку поддерживает [Leostrange](https://github.com/Leostrange). Код проекта распространяется по [Apache License 2.0](LICENSE). Для сторонних компонентов действуют лицензии их авторов.

[standard]: https://github.com/Leostrange/Leostryx/releases/download/v3.2.5/Leostryx-3.2.5-standard.apk
[bypass]: https://github.com/Leostrange/Leostryx/releases/download/v3.2.5/Leostryx-3.2.5-bypass.apk
[release]: https://github.com/Leostrange/Leostryx/releases/tag/v3.2.5
[sums]: https://github.com/Leostrange/Leostryx/releases/download/v3.2.5/SHA256SUMS-3.2.5.txt
[source]: https://github.com/Leostrange/Leostryx/releases/tag/v3.2.5
[telegram]: https://t.me/+qji9jQ68cWRmZDky
