# Beta-сборка «рядом» (side-by-side)

Отдельный APK, который ставится **рядом** с установленным Leostryx и позволяет
проверить изменения, не трогая рабочее приложение.

```bash
python3 tools/build_beta.py            # собрать dist/signed/Leostryx-beta-b2.apk
python3 tools/build_beta.py --prepare  # только подготовить дерево dist/.beta
```

## Что отличается от обычной сборки

| | обычная | beta |
|---|---|---|
| package | `com.agyru.t2` | `com.agyru.b2` |
| метка в лончере | Leostryx | Leostryx Beta |
| FileProvider | `com.agyru.t2.fileprovider` | `com.agyru.b2.fileprovider` |
| внутренний broadcast | `com.agyru.t2.permission.INTERNAL_BROADCAST` | `com.agyru.b2.…` |
| каталог данных | `/data/user/0/com.agyru.t2/files` | `/data/user/0/com.agyru.b2/files` |
| core / gateway | 48155 / 48156 / 48158 | 48165 / 48166 / 48168 |

Порты разведены сознательно: два core на одном `127.0.0.1:48155` не уживаются,
и без этого beta показывала бы «ядро недоступно», пока работает основное
приложение.

## Как это сделано

`tools/build_beta.py` собирает overrides и упаковывает APK существующим
`rebuild.py` (тот же compress-map, zipalign и ключ подписи).

* `tools/axml_variant.py` — правка бинарного `AndroidManifest.xml`: пакет,
  authority, permission и `android:label` (литералом, без правки
  `resources.arsc`).
* `classes*.dex` — замена строк пакета (одинаковая длина, поэтому индексы не
  сдвигаются), портов в проверенных точках (см. `PORT_SITES`) и пересчёт
  `checksum`/`SHA-1 signature`.
* ассеты (`assets/web`, `assets/env`, `assets/runtime`) — тот же пакет: иначе
  скрипты beta писали бы в `$HOME` установленного приложения.
* `assets/runtime/manifest.json` и `assets/env/manifest.json` пересчитываются
  по фактически упакованному дереву: RuntimeManager сверяет хеши при старте.

## Что проверяет текущая beta (b2)

Помимо смены пакета, beta несёт два отличия от обычной сборки — оба лежат в
`variants/bypass/` и попадают в APK только при сборке beta:

* `assets/runtime/bin/liblanguage_server.so` — bypass-ядро (sha256 начинается
  на `9d28317f…`; в обычной сборке `5c3fcdb6…`). Остальное ядро то же.
* `assets/web/generated/bridge.core.js` — патч восстановления мёртвого стрима:
  `trackStream` / `recoverDeadStreams` / `isAbortedError` обрывают зависший
  запрос и переоткрывают его вместо бесконечного ожидания.

Проверить, что в собранном APK именно эти файлы:

```bash
python3 - <<'EOF'
import zipfile, hashlib
z = zipfile.ZipFile('dist/signed/Leostryx-beta-b2.apk')
so = z.read('assets/runtime/bin/liblanguage_server.so')
print(hashlib.sha256(so).hexdigest()[:16])          # ожидается 9d28317f7f43ba9f
print(z.read('assets/web/generated/bridge.core.js').count(b'recoverDeadStreams'))
EOF
```

## Ограничения, о которых надо помнить

* Первый запуск beta распаковывает свой `env`/`runtime` в
  `/data/user/0/com.agyru.b2/files` — это ещё ~0,6–1 ГБ на диске.
* Разрешения (доступ к файлам, Shizuku, уведомления) придётся выдать заново:
  для системы это другое приложение.
* Смещения портов в dex привязаны к текущим `app/classes*.dex`. Если dex
  обновится, сборка упадёт с сообщением «dex изменился» — смещения надо
  перепроверить (jadx + `PORT_SITES`), а не отключать проверку.
* Это тестовая сборка: `versionName`/`versionCode` не меняются, в `CHANGELOG.md`
  она не попадает, автообновление внутри beta ставить не нужно.
