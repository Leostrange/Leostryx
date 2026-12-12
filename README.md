<p align="center"><img src="assets/leostryx-banner.jpg" alt="Leostryx для Android" width="600"></p>

# Leostryx для Android

Откройте проект на телефоне и опишите задачу в чате. Leostryx работает на базе Antigravity: агент может изменить код, запустить команду в терминале и собрать приложение прямо на Android. Выберите Gemini или подключите своего ИИ-провайдера.

**Стабильный релиз · 3.2.4 · сборка 104**<br>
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

## Что нового в 3.2.4

- **Ускорение старта на ~700 КБ JS.** Синхронный `agy_loading.js` уменьшен с 342 КБ до 42 КБ (SVG-контуры вынесены в `brand/loading_<pack>.json` с кэшем в `localStorage`), а тяжёлые экраны настроек и экспорта (~400 КБ) переведены на ленивую загрузку через `agy_lazy.js`.
- **Плавный скролл и меньше нагрузки в фоне.** 17 отдельных `MutationObserver` сведены в единый rAF-диспетчер `window.__agyDomBus`, убраны дублирующие вечные `setInterval`-поллеры, добавлены `contain: layout style` на ходах диалога и отключение тяжёлых мобильных blur/mask-проходов.
- **Масштаб интерфейса (75%–130%).** Новый ползунок с быстрыми пресетами в «Настройки → Оформление» применяется сразу без перезапуска.
- **Точное распознавание ошибок агента.** Гифка и звук ошибки срабатывают на мгновенных `HTTP 400` и `loop detected`, игнорируют текст/код обычного ответа агента и выводят в чате подпись «Ошибка выполнения ❌».

[Все изменения 3.2.4][release] · [История версий](CHANGELOG.md)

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

**Stable release 3.2.4, build 104** requires Android 8.0 or later on ARM64. Download [Standard][standard] for the default core or [Bypass][bypass] for the alternative Gemini region check. This release trims ~700 KB of startup JS (`agy_loading.js` 342 KB → 42 KB + `agy_lazy.js` on-demand loading for Tools, Customizations, MCP, and Export), consolidates 17 `MutationObserver` instances into a unified `window.__agyDomBus` rAF dispatcher, removes redundant `setInterval` pollers, adds mobile scroll/GPU optimizations and an Interface Scale slider (`75%–130%`) in Appearance, and fixes agent error notification detection and captions. See the [release notes][release] for details.

</details>

## Проект и лицензия

Leostryx основан на [Antigravity для Android](https://github.com/werdio325-png/antigravity-android). Сборку поддерживает [Leostrange](https://github.com/Leostrange). Код проекта распространяется по [Apache License 2.0](LICENSE). Для сторонних компонентов действуют лицензии их авторов.

[standard]: https://github.com/Leostrange/Leostryx/releases/download/v3.2.4/Leostryx-3.2.4-standard.apk
[bypass]: https://github.com/Leostrange/Leostryx/releases/download/v3.2.4/Leostryx-3.2.4-bypass.apk
[release]: https://github.com/Leostrange/Leostryx/releases/tag/v3.2.4
[sums]: https://github.com/Leostrange/Leostryx/releases/download/v3.2.4/SHA256SUMS-3.2.4.txt
[source]: https://github.com/Leostrange/Leostryx/releases/tag/v3.2.4
[telegram]: https://t.me/+qji9jQ68cWRmZDky
