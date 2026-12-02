# smali / baksmali 2.5.2

Локальный пакет. В зеркале Termux его нет, поэтому приложение поставляет его
само: `.deb` и индекс едут внутри APK и разворачиваются в `$PREFIX` при первом
запуске. Ставится без сети.

## Команды

```bash
smali --version                 # smali 2.5.2 (http://smali.org)
baksmali --version              # baksmali 2.5.2 (http://smali.org)
smali a out/ -o classes.dex     # собрать дерево smali в dex
baksmali d classes.dex -o out/  # разобрать dex в дерево smali
```

## Где лежит

| Что | Путь |
|---|---|
| Обёртки | `$PREFIX/bin/smali`, `$PREFIX/bin/baksmali` |
| Jar-ы | `$PREFIX/share/java/smali/*.jar` |
| Мосты для агента | `$HOME/runtime/bin/smali`, `$HOME/runtime/bin/baksmali` |
| Архив пакета | `$PREFIX/var/lib/pkg/local/pool/main/s/smali/smali_2.5.2_all.deb` |
| Индекс для pkg | `$PREFIX/var/lib/pkg/index/repo.90.*` |

Зависимость: `openjdk-21 | openjdk-17`. Обёртки вызывают
`org.jf.smali.Main` и `org.jf.baksmali.Main` — у jar-ов нет `Main-Class`,
поэтому класс задаётся явно через `-cp`.

> [!IMPORTANT]
> Ранее в этом документе упоминались версия 3.0.10, классы
> `com.android.tools.smali.*`, индекс `repo.90.Packages` без всякого механизма
> его наполнения и каталог `~/.local/pkg/repo`. Первых двух не было никогда,
> а `~/.local` не используется вовсе. Документ переписан под фактическое
> состояние.

## Установка

```bash
pkg install smali     # офлайн, из локального индекса
pkg info smali        # 2.5.2, arch all, depends openjdk
pkg remove smali      # удаляет bin/, share/java/ и запись в базе
```

`smali` и `baksmali` — один пакет: jar-ы у них общие.

## Как устроен локальный индекс (и почему не через repo.conf)

Первая, очевидная схема — добавить локальный репозиторий первым в
`PKG_REPOS` — **не работает**. Она проверена и отброшена:

> [!WARNING]
> `cmd_update` в `pkg` пишет индекс только в слот `repo.1`, в который попадает
> **первый** адрес из `PKG_REPOS`, и на нём останавливается (`break`). Если
> первым стоит локальный репозиторий, то `pkg update` заменяет индекс Termux
> (1.8 МБ, тысячи пакетов) индексом из одного пакета. В результате `pkg info
> git` перестаёт находить пакет. Проверено на живой системе: индекс сжался с
> 1 889 256 до 321 байта.

Поэтому локальный пакет живёт в **отдельном слоте индекса**:

```
$PREFIX/var/lib/pkg/index/repo.90.Packages   # stanza из одного пакета
$PREFIX/var/lib/pkg/index/repo.90.tsv        # собран index.awk
$PREFIX/var/lib/pkg/index/repo.90.url        # каталог с pool/
```

Это работает потому, что `index_lookup` перебирает **все** `repo.*.tsv` и
выбирает пакет с наибольшей версией, а `install_one` склеивает адрес из
`<slot>.url` и поля `Filename`:

```bash
url="$(cat "$PKG_INDEX/$base.url")/$fn"
```

`cmd_update` трогает только `repo.1`, поэтому слот `repo.90` переживает
`pkg update` и не мешает получать пакеты из Termux. `repo.conf` при этом
остаётся нетронутым — в нём только зеркала Termux.

### Требование к пути

Каталог с пакетами не должен содержать пробелов: `curl` с `file://` на таком
пути падает с `URL rejected: Malformed input to a URL function`. Поэтому
репозиторий лежит в `$PREFIX`, а не в каталоге проекта
(`/storage/emulated/0/Leostryx Projects/...` — с пробелом).

## Сборка пакета

```bash
python tools/build_local_debs.py            # .deb + слот репозитория
python tools/build_local_debs.py --check    # проверка, exit 1 при расхождении
python tools/build_local_debs.py --list     # состав пакета
```

Скрипт читает обёртки и jar-ы из живого `$PREFIX`, переписывает пути на
канонический префикс и складывает готовые артефакты в
`app/assets/env/overlay/`, который приложение разворачивает в `$PREFIX`:

```
overlay/var/lib/pkg/local/pool/main/s/smali/smali_2.5.2_all.deb
overlay/var/lib/pkg/local/dists/.../Packages          (для чтения человеком)
overlay/var/lib/pkg/index/repo.90.Packages            (слот индекса)
overlay/var/lib/pkg/index/repo.90.url
```

## Правка уже собранных классов

`smali`/`baksmali` нужны не сами по себе, а чтобы менять классы, которые есть
только внутри dex (например `LocalAccount` или `AgyResponses`). Цикл
автоматизирован:

```bash
python tools/build_patch_dex.py --check   # что расходится между src и dex
python tools/build_patch_dex.py           # пересобрать dex из tools/patches/src
```

Скрипт компилирует `tools/patches/src` через `javac` + `d8`, подменяет классы
в нужном dex и проверяет, что изменились ровно они.
