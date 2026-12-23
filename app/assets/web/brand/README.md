# Brand pack (`app/assets/web/brand`)

Ассеты логотипов: SVG + PNG-паки (`icon_512`, `splash_logo`, `ic_launcher_logo`,
`ic_notification`, `source_res/mipmap-*`, `source_res/drawable-*`).
`tools/brand.py` подставляет выбранный пак в APK по `config.json`.

## Инвариант: SVG — источник истины

Путь из `<pack>-mono.svg` **дословно** вшит в `app/classes.dex`
(`com/agy/ui/splash/SplashLoadingHtml` → `in_3lsx()` / `in_4angularx()`).
Если SVG и dex разойдутся, сплэш перестанет рисоваться — молча, без ошибки
сборки. Поэтому:

> [!IMPORTANT]
> fix4 (beta 2.41.2): моно-арт рыси/совы был только самой тёмной гранью
> логотипа — плоская перекраска давала абстрактный знак вместо животного.
> Теперь `<pack>-mono.svg` для `01_owl`/`02_lynx` — все цветовые грани в
> `currentColor` (силуэт с прозрачными глазами/носом), а в dex
> `in_1owl()`/`in_2lynx()` при сборке beta-fix заменяются многотонными
> гранями (`style="fill:color-mix(...var(--logo-color)...)"`) скриптом
> `patch_dex_splash.py` в корне сборки; иконки `res/` по умолчанию
> (в базовом APK — синий волк и абстрактная рысь) заменяются из
> `res_override/` (генератор `generate_brand_fix4.py`). Волк/медведь
> (`in_3lsx`/`in_4angularx`) не тронуты. При пересборке dex из исходников
> 3.2.x этот патч нужно перенести в `SplashLoadingHtml`, иначе сплэш
> рыси снова станет абстрактным.

* моно-SVG никогда не трассируется заново «на всякий случай»;
* любая правка SVG требует прогона `tools/patch_smali_splash.py`
  (он пересобирает `app/classes.dex`);
* проверить согласие: `python tools/generate_animal_brand_packs.py --check`
  или `python tools/patch_smali_splash.py --check`.

### `tools/patch_smali_splash.py`

```bash
python tools/patch_smali_splash.py            # вшить; если уже вшито — ничего не делает
python tools/patch_smali_splash.py --check    # только проверить, код 1 при расхождении
python tools/patch_smali_splash.py --force    # пересобрать, даже если расхождений нет
```

Дерево smali распаковывается во временный каталог (`--work-dir`) и удаляется —
постоянного кэша распаковки больше нет. Нужны `baksmali` и `smali` в `PATH`
(`pkg install smali`); при нестандартном расположении — переменные окружения
`LEOSTRYX_SMALI` и `LEOSTRYX_BAKSMALI`. Флаг `--json <path>` дополнительно
сверяет векторный кэш с SVG и считает расхождение ошибкой.

Новый dex проверяется **до** подмены файла: `magic`, `file_size` в заголовке,
`adler32`-контрольная сумма, SHA-1 подпись и наличие обоих контуров. Запись
атомарная (`classes.dex.new` → `rename`), поэтому упавшая сборка не может
оставить обрезанный dex.

> [!NOTE]
> Пересборка **не байт-детерминирована**: dexlib2 по-разному раскладывает
> блоки данных, и два прогона дают разные хеши при одинаковом размере.
> Дизассемблированные деревья при этом совпадают полностью (`diff -rq` без
> расхождений), так что сверять результат нужно по дереву, а не по хешу файла.
> Размер `app/classes.dex` после пересборки тоже отличается от закоммиченного
> (287 416 → 287 972 байта) — это нормально.

## Источники растра

`src/<pack>.png` — 1024×1024 RGB на чёрном фоне. Это **производные** файлы:
они рендерятся из цветового SVG командой `--from-svg`. Нужны только для
пересборки PNG-паков (у PNG есть альфа, её нельзя получить из SVG напрямую).

## Команды

```bash
python tools/generate_animal_brand_packs.py --check      # проверка (по умолчанию)
python tools/generate_animal_brand_packs.py --from-svg   # src/*.png из цветовых SVG
python tools/generate_animal_brand_packs.py --packs      # пересобрать PNG-паки
python tools/generate_animal_brand_packs.py --vector     # vector-кэш из SVG
python tools/generate_animal_brand_packs.py --retrace    # трассировка (меняет dex!)
```

`--check` сверяет три вещи: пути в SVG ↔ векторный кэш ↔ содержимое `classes.dex`,
и наличие растра/PNG. Код возврата 1 при любом расхождении.

## Чего больше нет

Исходные JPEG-загрузки жили в каталоге brain старой беседы и удалены вместе с
ней (в бэкапах `Leostryx Backup/*.zip` их тоже нет). Восстановить их нельзя.
Растр из цветового SVG визуально совпадает с прежним (покрытие 0.331 против
0.333, RMSE ≈ 12–17 на видимых пикселях), но **трассировка даёт другие кривые**:
5951 символ против 9321 в dex. Поэтому источником вектора объявлены сами SVG,
а `--retrace` — явная операция с последующей пересборкой dex.
