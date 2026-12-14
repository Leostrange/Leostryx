<p align="center"><img src="assets/leostryx-banner.jpg" alt="Leostryx для Android" width="600"></p>

# Leostryx для Android

Откройте проект на телефоне и опишите задачу в чате. Leostryx работает на базе Antigravity: агент может изменить код, запустить команду в терминале и собрать приложение прямо на Android. Выберите Gemini или подключите своего ИИ-провайдера.

**Стабильный релиз · 3.2.6 · сборка 106**<br>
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

## Что нового в 3.2.6

- **Инструкции `AGENTS.md` больше не сбрасываются при смене ядра (Gemini ↔ пользовательские модели).** Чтение и запись переведены на чанковое хранилище без обрезки на 24/64 КБ, добавлены проверка записи, защита от 0-байтного сброса `OnboardingSeeder` и от повторного дописывания удалённых шаблонных блоков при `selfheal`.
- **Быстрый редактор `AGENTS.md` прямо в Артефактах.** Слева от кнопки CodeMirror (`</>`) появилась кнопка редактирования глобальных инструкций без входа в настройки — с полной двусторонней синхронизацией с «Настройки пользователя → Инструкции (`AGENTS.md`)».
- **Загрузка инструкций из документа.** В обоих редакторах `AGENTS.md` появилась кнопка «Загрузить документ» с поддержкой `.md`, `.txt`, других текстовых файлов и Word `.docx` (режимы «Заменить» и «В конец»).
- **Исправлена вечная «Загрузка…» в разделах настроек.** Ленивые экраны (`Настройки пользователя`, `Инструменты`, `MCP`, `Бэкап`, `О программе`) теперь грузятся по корневым путям `/agy_*.js` и работают на любом маршруте чата.

[Все изменения 3.2.6][release] · [История версий](CHANGELOG.md)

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

**Stable release 3.2.6, build 106** requires Android 8.0 or later on ARM64. Download [Standard][standard] for the default core or [Bypass][bypass] for the alternative Gemini region check. This release fixes `AGENTS.md` global instructions resetting when switching between Gemini and custom providers (chunked reading/writing bypassing 24 KiB / 64 KiB bridge limits, verified atomic saves, 0-byte `OnboardingSeeder` protection, and `selfheal` custom-rules protection), fixes stuck "Loading…" states in lazy Settings sections opened from deep chat routes, adds a quick `AGENTS.md` editor button in the Artifacts toolbar to the left of CodeMirror (`</>`) synced with User Settings, and adds "Load Document" support (`.md`, `.txt`, plain text, and `.docx`) in both editors. See the [release notes][release] for details.

</details>

## Проект и лицензия

Leostryx основан на [Antigravity для Android](https://github.com/werdio325-png/antigravity-android). Сборку поддерживает [Leostrange](https://github.com/Leostrange). Код проекта распространяется по [Apache License 2.0](LICENSE). Для сторонних компонентов действуют лицензии их авторов.

[standard]: https://github.com/Leostrange/Leostryx/releases/download/v3.2.6/Leostryx-3.2.6-standard.apk
[bypass]: https://github.com/Leostrange/Leostryx/releases/download/v3.2.6/Leostryx-3.2.6-bypass.apk
[release]: https://github.com/Leostrange/Leostryx/releases/tag/v3.2.6
[sums]: https://github.com/Leostrange/Leostryx/releases/download/v3.2.6/SHA256SUMS-3.2.6.txt
[source]: https://github.com/Leostrange/Leostryx/releases/tag/v3.2.6
[telegram]: https://t.me/+qji9jQ68cWRmZDky
