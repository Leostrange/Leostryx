/* Antigravity RU — Settings › Tools (ТЗ 9.3, B-22).
 * Rendered into the "Tools" settings screen (main.js calls
 * window.__agyToolsMount(el)). Every action goes through the native
 * window.AgyTools bridge, which runs the bundled agy-tools.sh with a
 * validated operation; the page only polls the job log. */
(function () {
  "use strict";
  if (window.__agyToolsReady) return;
  window.__agyToolsReady = true;

  function ru() {
    try { return window.__agyI18n ? window.__agyI18n.getLanguage() === "ru" : true; } catch (e) { return true; }
  }
  function T(r, e) { return ru() ? r : e; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; }

  /* ------------------------------------------------------------ catalog */
  // kind: pkg (Termux package via pkg), npm (global npm), pip (PyPI package),
  // sdk (sdkmanager id), ndk (full NDK), gradle/agp (toolchain versions)
  var GROUPS = [
    { id: "node", ru: "Node.js — плагины и расширения", en: "Node.js — plugins and extensions", items: [
      { id: "nodejs-lts", kind: "pkg", ru: "Node.js LTS + npm", en: "Node.js LTS + npm", dru: "Рекомендуется. Нужен для плагинов, MCP-серверов и расширений.", den: "Recommended. Required by plugins, MCP servers and extensions.", verify: "node-lts,npm" },
      { id: "nodejs", kind: "pkg", ru: "Node.js (текущая версия)", en: "Node.js (current)", dru: "Вместо LTS, если нужна самая новая версия. Не ставить вместе с LTS.", den: "Instead of LTS when the newest version is needed. Do not install together with LTS.", verify: "node-current,npm" },
      { id: "yarn", kind: "pkg", ru: "Yarn", en: "Yarn", dru: "Менеджер пакетов JavaScript.", den: "JavaScript package manager." },
      { id: "pnpm", kind: "npm", ru: "pnpm", en: "pnpm", dru: "Устанавливается через npm -g.", den: "Installed with npm -g.", verify: "pnpm" },
      { id: "typescript", kind: "npm", ru: "TypeScript (tsc)", en: "TypeScript (tsc)", dru: "Компилятор TypeScript через npm -g.", den: "TypeScript compiler via npm -g.", verify: "tsc" }
    ] },
    { id: "build", ru: "Сборка нативного кода", en: "Native build tools", items: [
      { id: "clang", kind: "pkg", ru: "Clang / LLVM", en: "Clang / LLVM", dru: "C/C++ компилятор; нужен node-gyp и NDK-сборкам.", den: "C/C++ compiler; needed by node-gyp and NDK builds.", verify: "clang" },
      { id: "lld", kind: "pkg", ru: "LLD", en: "LLD", dru: "Линкер LLVM.", den: "LLVM linker." },
      { id: "make", kind: "pkg", ru: "Make", en: "Make", dru: "Классическая система сборки по Makefile.", den: "Classic Makefile-based build system." },
      { id: "cmake", kind: "pkg", ru: "CMake", en: "CMake", dru: "Кроссплатформенная система сборки для C/C++.", den: "Cross-platform build system generator for C/C++.", verify: "cmake" },
      { id: "cmake3221", kind: "op", op: "cmake3221", ru: "CMake 3.22.1 (ARM64)", en: "CMake 3.22.1 (ARM64)", dru: "Официальный Kitware 3.22.1 для проектов Android/AGP.", den: "Official Kitware 3.22.1 for Android/AGP projects." },
      { id: "ninja", kind: "pkg", ru: "Ninja", en: "Ninja", dru: "Быстрая система сборки, используется CMake и NDK.", den: "Fast build system used by CMake and NDK." },
      { id: "pkg-config", kind: "pkg", ru: "pkg-config", en: "pkg-config", dru: "Получение флагов компилятора для системных библиотек.", den: "Retrieves compiler flags for installed system libraries." },
      { id: "binutils", kind: "pkg", ru: "Binutils", en: "Binutils", dru: "objdump, readelf, strip…", den: "objdump, readelf, strip…" },
      { id: "python", kind: "pkg", ru: "Python 3", en: "Python 3", dru: "Нужен node-gyp и многим скриптам.", den: "Needed by node-gyp and many scripts.", verify: "python" },
      { id: "python-pip", kind: "pkg", ru: "pip", en: "pip", dru: "Менеджер пакетов Python.", den: "Python package manager." }
    ] },
    { id: "java", ru: "Java и Kotlin", en: "Java and Kotlin", items: [
      { id: "openjdk-17", kind: "pkg", ru: "OpenJDK 17", en: "OpenJDK 17", dru: "Для Gradle и AGP 8.x. Активная версия переключается кнопкой; для проекта — java=17 в .agy-toolchain.", den: "For Gradle and AGP 8.x. Switch the active JDK with the button; per project use java=17 in .agy-toolchain.", verify: "java17,javac17" },
      { id: "openjdk-21", kind: "pkg", ru: "OpenJDK 21", en: "OpenJDK 21", dru: "Новее; для AGP 9.x и современных проектов. Переключается кнопкой, пин проекта — java=21.", den: "Newer; for AGP 9.x and modern projects. Switch with the button, pin per project with java=21.", verify: "java21,javac21" },
      { id: "kotlin", kind: "pkg", ru: "Kotlin (kotlinc)", en: "Kotlin (kotlinc)", dru: "Компилятор языка Kotlin.", den: "Kotlin language compiler.", verify: "kotlin" },
      { id: "maven", kind: "pkg", ru: "Maven", en: "Maven", dru: "Система сборки и управления зависимостями для Java.", den: "Build and dependency management system for Java." }
    ] },
    { id: "android", ru: "Android: сборка APK", en: "Android: APK build", items: [
      { id: "aapt", kind: "pkg", ru: "aapt + zipalign", en: "aapt + zipalign", dru: "Упаковка ресурсов и выравнивание APK.", den: "Resource packaging and APK alignment; zipalign is included in aapt.", verify: "aapt,zipalign" },
      { id: "aapt2", kind: "pkg", ru: "aapt2", en: "aapt2", dru: "Обработка ресурсов Android.", den: "Native aapt2 — Gradle uses it instead of the x86 build.", verify: "aapt2" },
      { id: "aidl", kind: "pkg", ru: "aidl", en: "aidl", dru: "Нативный компилятор интерфейсов AIDL.", den: "Native AIDL interface compiler.", verify: "aidl" },
      { id: "d8", kind: "pkg", ru: "d8", en: "d8", dru: "Компиляция в DEX.", den: "DEX compiler.", verify: "d8" },
      { id: "apksigner", kind: "pkg", ru: "apksigner", en: "apksigner", dru: "Подпись APK v1–v4.", den: "APK signing v1–v4.", verify: "apksigner" },
      { id: "android-tools", kind: "pkg", ru: "adb / fastboot", en: "adb / fastboot", dru: "Отладка по Wi-Fi и через Shizuku.", den: "Debugging over Wi-Fi and via Shizuku.", verify: "adb" },
      { id: "apktool", kind: "pkg", ru: "apktool", en: "apktool", dru: "Разбор и сборка APK.", den: "Decode and rebuild APKs.", verify: "apktool" },
      { id: "jadx", kind: "pkg", ru: "jadx", en: "jadx", dru: "Декомпилятор DEX → Java.", den: "DEX → Java decompiler.", verify: "jadx" },
      // smali/baksmali are not in the Termux archive: the app ships its own
      // local package repository (see tools/build_local_debs.py), which is why
      // this entry can be installed like any other.
      { id: "smali", kind: "pkg", ru: "smali / baksmali", en: "smali / baksmali", dru: "Разбор DEX в smali и обратная сборка. Нужен для правки уже собранных классов (например, LocalAccount или AgyResponses).", den: "Disassemble DEX into smali and assemble it back. Needed to patch classes that exist only inside a built dex, such as LocalAccount or AgyResponses.", verify: "smali,baksmali" }
    ] },
    { id: "reverse", ru: "Реверс-инжиниринг", en: "Reverse engineering", items: [
      { id: "radare2", kind: "pkg", ru: "Radare2 (r2, rasm2, rabin2…)", en: "Radare2 (r2, rasm2, rabin2…)", dru: "Фреймворк реверса: дизассемблирование, анализ ELF/DEX, патчинг бинарников.", den: "Reverse-engineering framework: disassembly, ELF/DEX analysis, binary patching.", verify: "radare2" },
      { id: "binwalk", kind: "pkg", ru: "Binwalk", en: "Binwalk", dru: "Поиск встроенных файлов и сигнатур в прошивках и бинарниках.", den: "Finds embedded files and signatures in firmware and binaries.", verify: "binwalk" },
      { id: "capstone", kind: "pkg", ru: "Capstone (cstool)", en: "Capstone (cstool)", dru: "Дизассемблер-библиотека и утилита cstool для многих архитектур.", den: "Disassembly library and cstool for many architectures.", verify: "capstone" },
      { id: "dex2jar", kind: "pkg", ru: "dex2jar", en: "dex2jar", dru: "Конвертация DEX в JAR для анализа Java-кода чужих приложений.", den: "Converts DEX to JAR for analyzing other apps' Java code.", verify: "dex2jar" },
      { id: "ropper", kind: "pip", ru: "Ropper (ROP-цепочки)", en: "Ropper (ROP chains)", dru: "Поиск ROP/JOP-гаджетов и сборка цепочек. Ставится через PyPI.", den: "Finds ROP/JOP gadgets and builds chains. Installed from PyPI.", verify: "ropper" },
      { id: "ropgadget", kind: "pip", ru: "ROPgadget", en: "ROPgadget", dru: "Классический поиск ROP-гаджетов. Ставится через PyPI.", den: "Classic ROP gadget search. Installed from PyPI.", verify: "ropgadget" },
      { id: "pwntools", kind: "pip", ru: "pwntools", en: "pwntools", dru: "Библиотека для разработки эксплойтов (pwnlib). Ставится через PyPI.", den: "Exploit-development library (pwnlib). Installed from PyPI.", verify: "pwntools" }
    ] },
    { id: "sdk", ru: "Android SDK", en: "Android SDK", note: { ru: "Загружается с dl.google.com через sdkmanager. Нужен OpenJDK — поставится сам. x86-бинарники build-tools заменяются нативными aapt/aapt2/zipalign.", en: "Downloaded from dl.google.com with sdkmanager. Needs OpenJDK (installed automatically). x86 build-tools binaries are replaced with native aapt/aapt2/zipalign." }, items: [
      { id: "platforms;android-37.1", kind: "sdk", ru: "Платформа Android 17 preview (API 37.1)", en: "Android 17 preview platform (API 37.1)", dru: "Canary-версия Android 17. Требуется --channel=3 в sdkmanager.", den: "Android 17 canary preview. Requires --channel=3 in sdkmanager." },
      { id: "platforms;android-37.0", kind: "sdk", ru: "Платформа Android 17 preview (API 37.0)", en: "Android 17 preview platform (API 37.0)", dru: "Ранний preview Android 17. Требуется --channel=3 в sdkmanager.", den: "Early Android 17 preview. Requires --channel=3 in sdkmanager." },
      { id: "platforms;android-36", kind: "sdk", ru: "Платформа Android 16 (API 36)", en: "Android 16 platform (API 36)", dru: "android.jar для компиляции под Android 16.", den: "android.jar for compiling against Android 16." },
      { id: "platforms;android-35", kind: "sdk", ru: "Платформа Android 15 (API 35)", en: "Android 15 platform (API 35)", dru: "android.jar для компиляции. Рекомендуется.", den: "android.jar for compilation. Recommended." },
      { id: "platforms;android-34", kind: "sdk", ru: "Платформа Android 14 (API 34)", en: "Android 14 platform (API 34)", dru: "android.jar для компиляции под Android 14.", den: "android.jar for compiling against Android 14." },
      { id: "build-tools;37.0.0", kind: "sdk", ru: "Build-tools 37.0.0", en: "Build-tools 37.0.0", dru: "Инструменты сборки для Android 17 preview (canary).", den: "Build tools for Android 17 preview (canary channel)." },
      { id: "build-tools;36.0.0", kind: "sdk", ru: "Build-tools 36.0.0", en: "Build-tools 36.0.0", dru: "Инструменты сборки для Android 16.", den: "Build tools for Android 16." },
      { id: "build-tools;35.0.0", kind: "sdk", ru: "Build-tools 35.0.0", en: "Build-tools 35.0.0", dru: "Нужны Gradle (d8, lib). Рекомендуется.", den: "Required by Gradle (d8, lib). Recommended." },
      { id: "build-tools;34.0.0", kind: "sdk", ru: "Build-tools 34.0.0", en: "Build-tools 34.0.0", dru: "Инструменты сборки для Android 14.", den: "Build tools for Android 14." }
    ] },
    { id: "ndk", ru: "Android NDK", en: "Android NDK", note: { ru: "Версии NDK сосуществуют: r29 (29.0.14206865) и r27c LTS (27.2.12479018). Установленная версия переключается мгновенно, без повторной загрузки; оба имени (android-ndk-r29 и 29.0.14206865) ведут в один каталог.", en: "NDK versions coexist: r29 (29.0.14206865) and r27c LTS (27.2.12479018). An installed version switches instantly with no re-download; both names (android-ndk-r29 and 29.0.14206865) resolve to the same directory." }, items: [
      { id: "ndk-sysroot", kind: "pkg", ru: "NDK sysroot", en: "NDK sysroot", dru: "Заголовки и библиотеки Android для clang.", den: "Android headers and libraries for clang." },
      { id: "ndk-multilib", kind: "pkg", ru: "NDK multilib", en: "NDK multilib", dru: "Библиотеки для arm, x86, x86_64.", den: "Libraries for arm, x86, x86_64." },
      { id: "ndk-r29", kind: "ndk", ndkVer: "r29", ru: "NDK r29 (29.0.14206865)", en: "NDK r29 (29.0.14206865)", dru: "Актуальный NDK для нативных Android-сборок (~1 ГБ, сборка Termux).", den: "Current NDK for native Android builds (~1 GB, Termux build).", verify: "ndk" },
      { id: "ndk-r27c", kind: "ndk", ndkVer: "r27c", ru: "NDK r27c LTS (27.2.12479018)", en: "NDK r27c LTS (27.2.12479018)", dru: "LTS-ветка: стабильнее для старых проектов и AGP 8.x (~1 ГБ).", den: "LTS line: steadier for older projects and AGP 8.x (~1 GB).", verify: "ndk" },
      { id: "ndk-full", kind: "ndk", ndkVer: "latest", ru: "Полный NDK (последний релиз)", en: "Full NDK (latest release)", dru: "Самый новый релиз сборки Termux, какая бы версия ни была.", den: "Newest Termux-build release, whatever version that is.", verify: "ndk" }
    ] },
    { id: "flutter", ru: "Flutter & Dart", en: "Flutter & Dart", note: { ru: "Кроссплатформенный SDK для создания Android/Web-приложений. Автоматически настраивается для Android bionic через agy-fix-flutter.", en: "Cross-platform SDK for Android/Web apps. Automatically patched for Android bionic userspace via agy-fix-flutter." }, items: [
      { id: "flutter-sdk", kind: "flutter", ru: "Flutter SDK (stable)", en: "Flutter SDK (stable)", dru: "SDK для Flutter-приложений.", den: "Flutter SDK + Dart + bionic libc autopatch.", verify: "flutter,dart" }
    ] },
    { id: "gradle", ru: "Gradle & AGP", en: "Gradle & AGP", note: { ru: "Версии Gradle скачиваются один раз и кэшируются во внутреннем хранилище ($HOME/gradle-dist) — переключение между скачанными версиями мгновенное, без повторной загрузки. Можно выбрать несколько версий сразу: установятся все, активной станет последняя выбранная. Выбор AGP записывает совместимую версию в AGENTS.md проекта. AGP 8.x → Gradle ≥ 8.9, JDK 17; AGP 9.x → Gradle ≥ 9.1, JDK 17+.", en: "Gradle versions are downloaded once and cached in internal storage ($HOME/gradle-dist) — switching between downloaded versions is instant, with no re-download. Multiple versions can be selected at once: all are installed, the last one becomes active. Picking AGP writes the compatible version to the project AGENTS.md. AGP 8.x → Gradle ≥ 8.9, JDK 17; AGP 9.x → Gradle ≥ 9.1, JDK 17+." }, items: [
      { id: "gradle-auto", kind: "gradle", ru: "Gradle (авто)", en: "Gradle (auto)", dru: "Версия подбирается по проекту: wrapper → заметка AGP → последняя стабильная.", den: "Version picked from the project: wrapper → AGP note → latest stable." },
      { id: "gradle-9.9.1", kind: "gradle", ru: "Gradle 9.9.1", en: "Gradle 9.9.1", dru: "Последняя стабильная; для AGP 9.x.", den: "Latest stable; for AGP 9.x." },
      { id: "gradle-9.1.0", kind: "gradle", ru: "Gradle 9.1.0", en: "Gradle 9.1.0", dru: "Минимум для AGP 9.x.", den: "Minimum for AGP 9.x." },
      { id: "gradle-8.14.7", kind: "gradle", ru: "Gradle 8.14.7", en: "Gradle 8.14.7", dru: "Для AGP 8.x. Рекомендуется.", den: "For AGP 8.x. Recommended." },
      { id: "gradle-8.9", kind: "gradle", ru: "Gradle 8.9", en: "Gradle 8.9", dru: "Минимум для AGP 8.x.", den: "Minimum for AGP 8.x." },
      { id: "agp-9.1.1", kind: "agp", ru: "Android Gradle Plugin 9.1.1", en: "Android Gradle Plugin 9.1.1", dru: "Актуальная ветка AGP; требует Gradle ≥ 9.1.", den: "Current AGP branch; needs Gradle ≥ 9.1.", verify: "agp" },
      { id: "agp-9.0.0", kind: "agp", ru: "Android Gradle Plugin 9.0.0", en: "Android Gradle Plugin 9.0.0", dru: "Предыдущая ветка AGP 9; требует Gradle ≥ 9.1.", den: "Previous AGP 9 branch; needs Gradle ≥ 9.1.", verify: "agp" },
      { id: "agp-8.7.3", kind: "agp", ru: "Android Gradle Plugin 8.7.3", en: "Android Gradle Plugin 8.7.3", dru: "Стабильная ветка AGP; Gradle ≥ 8.9. Рекомендуется.", den: "Stable AGP branch; Gradle ≥ 8.9. Recommended.", verify: "agp" }
    ] },
    { id: "lang", ru: "Другие языки", en: "Other languages", items: [
      { id: "rust", kind: "pkg", ru: "Rust (cargo)", en: "Rust (cargo)", dru: "Компилятор Rust и менеджер пакетов cargo.", den: "Rust compiler and cargo package manager.", verify: "rust" },
      { id: "golang", kind: "pkg", ru: "Go", en: "Go", dru: "Компилятор языка Go.", den: "Go language compiler.", verify: "go" }
    ] },
    { id: "term", ru: "Терминал и редакторы", en: "Terminal and editors", items: [
      { id: "tmux", kind: "pkg", ru: "tmux", en: "tmux", dru: "Мультиплексор терминала: сессии живут после обрыва соединения.", den: "Terminal multiplexer: sessions survive disconnects.", verify: "tmux" },
      { id: "neovim", kind: "pkg", ru: "Neovim", en: "Neovim", dru: "Мощный консольный редактор с плагинами.", den: "Powerful console editor with plugins.", verify: "neovim" },
      { id: "micro", kind: "pkg", ru: "micro", en: "micro", dru: "Простой редактор с привычными хоткеями (Ctrl+C/V).", den: "Simple editor with familiar shortcuts (Ctrl+C/V).", verify: "micro" },
      { id: "fzf", kind: "pkg", ru: "fzf", en: "fzf", dru: "Нечёткий поиск по файлам, истории и чему угодно.", den: "Fuzzy finder for files, history and anything else.", verify: "fzf" },
      { id: "bat", kind: "pkg", ru: "bat", en: "bat", dru: "cat с подсветкой синтаксиса.", den: "cat with syntax highlighting.", verify: "bat" },
      { id: "eza", kind: "pkg", ru: "eza", en: "eza", dru: "Современная замена ls с цветами и git-статусом.", den: "Modern ls replacement with colors and git status.", verify: "eza" }
    ] },
    { id: "data", ru: "Данные и форматы", en: "Data and formats", items: [
      { id: "sqlite", kind: "pkg", ru: "SQLite (sqlite3)", en: "SQLite (sqlite3)", dru: "Встраиваемая СУБД и CLI для .db-файлов.", den: "Embedded database and CLI for .db files.", verify: "sqlite" },
      { id: "litecli", kind: "pkg", ru: "litecli", en: "litecli", dru: "CLI для SQLite с автодополнением и подсветкой.", den: "SQLite CLI with autocompletion and highlighting.", verify: "litecli" },
      { id: "yq", kind: "pkg", ru: "yq", en: "yq", dru: "Обработка YAML/JSON/XML в конвейерах (как jq).", den: "YAML/JSON/XML processing in pipelines (like jq).", verify: "yq" },
      { id: "dasel", kind: "pkg", ru: "dasel", en: "dasel", dru: "Поиск и правки в JSON/YAML/TOML/XML одной утилитой.", den: "Query and edit JSON/YAML/TOML/XML with one tool.", verify: "dasel" },
      { id: "duckdb", kind: "pkg", ru: "DuckDB", en: "DuckDB", dru: "Аналитическая СУБД: запросы к CSV/Parquet/JSON прямо из CLI.", den: "Analytical database: query CSV/Parquet/JSON from the CLI.", verify: "duckdb" },
      { id: "anymd", kind: "op", op: "anymd", ru: "anymd WASM (PDF / Office)", en: "anymd WASM (PDF / Office)", dru: "Офлайн-движок (3.4 МБ, SHA-256) для чтения PDF, DOCX, PPTX, XLSX и HTML агентом через MCP Local Docs.", den: "Offline engine (3.4 MB, SHA-256 verified) for reading PDF, DOCX, PPTX, XLSX and HTML via Local Docs MCP." }
    ] },
    { id: "net", ru: "Сеть и удалённое управление", en: "Networking and remote access", items: [
      { id: "mosh", kind: "pkg", ru: "mosh", en: "mosh", dru: "Замена SSH, переживающая смену сети и обрывы.", den: "SSH replacement that survives network changes.", verify: "mosh" },
      { id: "autossh", kind: "pkg", ru: "autossh", en: "autossh", dru: "Автопереподключение SSH-туннелей.", den: "Automatic SSH tunnel reconnection.", verify: "autossh" },
      { id: "rclone", kind: "pkg", ru: "rclone", en: "rclone", dru: "Синхронизация с облаками и S3-хранилищами.", den: "Sync with cloud storages and S3.", verify: "rclone" },
      { id: "cloudflared", kind: "pkg", ru: "cloudflared", en: "cloudflared", dru: "Cloudflare Tunnel: доступ к локальным сервисам без открытых портов.", den: "Cloudflare Tunnel: expose local services without open ports.", verify: "cloudflared" }
    ] },
    { id: "quality", ru: "Качество кода и git", en: "Code quality and git", items: [
      { id: "shellcheck", kind: "pkg", ru: "ShellCheck", en: "ShellCheck", dru: "Линтер shell-скриптов.", den: "Shell script linter.", verify: "shellcheck" },
      { id: "shfmt", kind: "pkg", ru: "shfmt", en: "shfmt", dru: "Форматтер shell-скриптов.", den: "Shell script formatter.", verify: "shfmt" },
      { id: "ruff", kind: "pkg", ru: "Ruff", en: "Ruff", dru: "Быстрый линтер и форматтер Python.", den: "Fast Python linter and formatter.", verify: "ruff" },
      { id: "gitleaks", kind: "pkg", ru: "Gitleaks", en: "Gitleaks", dru: "Поиск секретов и токенов в репозиториях.", den: "Finds secrets and tokens in repositories.", verify: "gitleaks" },
      { id: "lazygit", kind: "pkg", ru: "lazygit", en: "lazygit", dru: "Удобный TUI-клиент для git.", den: "Friendly git TUI.", verify: "lazygit" },
      { id: "git-delta", kind: "pkg", ru: "git-delta", en: "git-delta", dru: "Красивые цветные git diff/merge-просмотры.", den: "Beautiful colored git diffs and merges.", verify: "git-delta" }
    ] },
    { id: "util", ru: "Git и утилиты", en: "Git and utilities", items: [
      { id: "git", kind: "pkg", ru: "Git", en: "Git", dru: "Система контроля версий.", den: "Version control system.", verify: "git" },
      { id: "gh", kind: "pkg", ru: "GitHub CLI", en: "GitHub CLI", dru: "Управление репозиториями и релизами GitHub из терминала.", den: "Manage GitHub repositories and releases from the terminal." },
      { id: "openssh", kind: "pkg", ru: "OpenSSH", en: "OpenSSH", dru: "SSH-клиент и агент ключей для git и удалённых серверов.", den: "SSH client and key agent for git and remote servers." },
      { id: "openssl-tool", kind: "pkg", ru: "OpenSSL (openssl)", en: "OpenSSL (openssl)", dru: "Сертификаты, ключи подписи PKCS#12/PEM и криптография.", den: "Certificates, PKCS#12/PEM signing keys and cryptography.", verify: "openssl" },
      { id: "gnupg", kind: "pkg", ru: "GnuPG (gpg)", en: "GnuPG (gpg)", dru: "Рекомендуется: подпись коммитов и релизов, проверка подписей, шифрование бэкапов ключей.", den: "Recommended: commit/release signing, signature checks, encrypting key backups.", verify: "gnupg" },
      { id: "curl", kind: "pkg", ru: "curl", en: "curl", dru: "Загрузка файлов и HTTP-запросы из терминала.", den: "File downloads and HTTP requests from the terminal." },
      { id: "wget", kind: "pkg", ru: "wget", en: "wget", dru: "Рекурсивная загрузка файлов по HTTP/FTP.", den: "Recursive file downloads over HTTP/FTP." },
      { id: "jq", kind: "pkg", ru: "jq", en: "jq", dru: "Обработка и фильтрация JSON в терминале.", den: "JSON processing and filtering in the terminal." },
      { id: "ripgrep", kind: "pkg", ru: "ripgrep (rg)", en: "ripgrep (rg)", dru: "Быстрый рекурсивный поиск текста в файлах.", den: "Fast recursive text search across files." },
      { id: "fd", kind: "pkg", ru: "fd", en: "fd", dru: "Быстрый поиск файлов, замена find.", den: "Fast file search, modern replacement for find." },
      { id: "tree", kind: "pkg", ru: "tree", en: "tree", dru: "Отображение дерева файловой системы.", den: "Display directory tree in the terminal." }
    ] },
    { id: "archives", ru: "Архивы", en: "Archives", items: [
      { id: "zip", kind: "pkg", ru: "zip", en: "zip", dru: "Создание ZIP-архивов.", den: "Create ZIP archives." },
      { id: "unzip", kind: "pkg", ru: "unzip", en: "unzip", dru: "Распаковка ZIP-архивов.", den: "Extract ZIP archives." },
      { id: "7zip", kind: "pkg", ru: "7zip (7z, tar, gz, bz2, xz, iso)", en: "7zip (7z, tar, gz, bz2, xz, iso)", dru: "Основной пакет для открытия остальных форматов архивов.", den: "Main package for opening the remaining archive formats.", verify: "7z" },
      { id: "unrar", kind: "pkg", ru: "unrar (RAR)", en: "unrar (RAR)", dru: "Распаковка архивов RAR.", den: "Extracts RAR archives.", verify: "unrar" },
      { id: "zstd", kind: "pkg", ru: "zstd (.zst)", en: "zstd (.zst)", dru: "Сжатие и распаковка .zst.", den: "Compresses and extracts .zst.", verify: "zstd" },
      { id: "lz4", kind: "pkg", ru: "lz4", en: "lz4", dru: "Сжатие .lz4.", den: "Compresses .lz4.", verify: "lz4" },
      { id: "lhasa", kind: "pkg", ru: "lhasa (.lzh)", en: "lhasa (.lzh)", dru: "Архивы LHA/LZH.", den: "LHA/LZH archives.", verify: "lha" },
      { id: "lrzip", kind: "pkg", ru: "lrzip (.lrz)", en: "lrzip (.lrz)", dru: "Долгое сжатие .lrz.", den: "Long-range .lrz compression.", verify: "lrzip" }
    ] },
    { id: "media", ru: "Медиа, распознавание и изображения", en: "Media, OCR and images", note: { ru: "Проверка каждого пункта — реальная операция: ffmpeg кодирует один кадр, ImageMagick рисует картинку, tesseract перечисляет языковые модели. Так видно, что инструмент не просто установлен, а работает.", en: "Each entry is checked with a real operation: ffmpeg encodes one frame, ImageMagick renders an image, tesseract lists its language models. This proves the tool works, not just that it is installed." }, items: [
      { id: "ffmpeg", kind: "pkg", ru: "FFmpeg (ffmpeg + ffprobe)", en: "FFmpeg (ffmpeg + ffprobe)", dru: "Конвертация видео и звука, извлечение кадров и субтитров, работа с медиа для агента.", den: "Video and audio conversion, frame and subtitle extraction, media work for the agent.", verify: "ffmpeg,ffprobe" },
      { id: "tesseract", kind: "pkg", ru: "Tesseract OCR", en: "Tesseract OCR", dru: "Распознавание текста на изображениях и скриншотах.", den: "Text recognition on images and screenshots.", verify: "tesseract" },
      { id: "imagemagick", kind: "pkg", ru: "ImageMagick (magick, convert)", en: "ImageMagick (magick, convert)", dru: "Обрезка, масштабирование и конвертация изображений без графической программы.", den: "Crop, resize and convert images without a graphics app.", verify: "magick" },
      { id: "python-pillow", kind: "pkg", ru: "Pillow (PIL)", en: "Pillow (PIL)", dru: "Рисование изображений и кадров GIF в Python.", den: "Draw images and GIF frames in Python.", verify: "pillow" },
      { id: "gifsicle", kind: "pkg", ru: "Gifsicle", en: "Gifsicle", dru: "Сборка и оптимизация GIF.", den: "Assemble and optimize GIFs.", verify: "gifsicle" },
      { id: "pycairo", kind: "pkg", ru: "PyCairo", en: "PyCairo", dru: "Рисование векторных иллюстраций в Python.", den: "Draw vector illustrations in Python.", verify: "pycairo" },
      { id: "potrace", kind: "pkg", ru: "Potrace", en: "Potrace", dru: "Трассировка растра в вектор (SVG/EPS). Конвертирует PNG в кривые для логотипов и иконок.", den: "Trace bitmaps into vectors (SVG/EPS). Turns PNG into curves for logos and icons.", verify: "potrace" },
      { id: "python-numpy", kind: "pkg", ru: "NumPy", en: "NumPy", dru: "Массивы и математика для Python: нужен скриптам обработки изображений и данных.", den: "Arrays and maths for Python: needed by image and data processing scripts.", verify: "numpy" }
    ] }
  ];
  var PRESETS = [
    { id: "image-generation", ru: "Генератор иллюстраций (Pillow)", en: "Illustration generator (Pillow)",
      dru: "Локальное рисование PNG и GIF через Python. Для работы из чата установите навык «Иллюстрации в чате» из каталога плагинов.",
      den: "Draw PNG and GIF locally with Python. For use in chat, install the Chat Illustrations skill from the plugin catalog.",
      items: ["python", "python-pillow"] },
    { id: "plugins", ru: "Плагины приложения", en: "App plugins", dru: "Node.js LTS, Python, clang, make, openssl, gnupg", den: "Node.js LTS, Python, clang, make, openssl, gnupg",
      items: ["nodejs-lts", "python", "clang", "make", "pkg-config", "openssl-tool", "gnupg"] },
    { id: "apk", ru: "Android-приложение (Gradle)", en: "Android app (Gradle)", dru: "OpenJDK 17, Gradle, Kotlin, aapt2, d8, apksigner, apktool, jadx, openssl, gnupg, SDK 35", den: "OpenJDK 17, Gradle, Kotlin, aapt2, d8, apksigner, apktool, jadx, openssl, gnupg, SDK 35",
      items: ["openjdk-17", "gradle-auto", "kotlin", "aapt", "aapt2", "d8", "apksigner", "apktool", "jadx", "openssl-tool", "gnupg", "zip", "unzip", "android-tools", "platforms;android-35", "build-tools;35.0.0"] },
    { id: "native", ru: "Нативный код (NDK)", en: "Native code (NDK)", dru: "clang, CMake, Ninja, NDK sysroot/multilib", den: "clang, CMake, Ninja, NDK sysroot/multilib",
      items: ["clang", "lld", "cmake", "ninja", "make", "ndk-sysroot", "ndk-multilib"] },
    { id: "media", ru: "Медиа и распознавание", en: "Media and OCR", dru: "FFmpeg, Tesseract, ImageMagick, NumPy", den: "FFmpeg, Tesseract, ImageMagick, NumPy",
      items: ["ffmpeg", "tesseract", "imagemagick", "python-numpy"] },
    { id: "reverse", ru: "Реверс-инжиниринг", en: "Reverse engineering",
      dru: "Radare2, Binwalk, Capstone, dex2jar", den: "Radare2, Binwalk, Capstone, dex2jar",
      items: ["radare2", "binwalk", "capstone", "dex2jar"] }
  ];
  var ITEMS = {};
  GROUPS.forEach(function (g) { g.items.forEach(function (it) { it.group = g.id; ITEMS[it.id] = it; }); });

  /* ------------------------------------------------------------ state */
  var host = null, root = null;
  var status = {};          // id -> {avail, inst}
  var special = { cmdline: false, platforms: {}, buildtools: {}, ndk: [], flutter: false, ndkVersions: [], ndkActive: "", javaActive: "", javaInstalled: [], cmakeBridge: "", cmake3221: "", anymd: "" };
  var checks = {};          // verify name -> {ok, text}
  var selected = {};
  var versionOpen = {};
  var batchLog = "";
  var job = null;           // {id, op, label, log, rc}
  var queue = [];
  var logOpen = false;
  var loaded = false;

  function bridge() { return window.AgyTools && typeof window.AgyTools.start === "function" ? window.AgyTools : null; }

  /* -------------------------------------------------- уведомления обновления */
  /* Постятся самим приложением через мост AgyShade. Только у него есть
     контентный интент (тап открывает приложение), setOnlyAlertOnce (тихое
     обновление прогресса без повторного звука) и рабочий cancel().
     Из шелла это невозможно: `cmd notification cancel` в системе отсутствует,
     а `-c/--content-intent` падает с Permission Denial (uid=2000 не может
     send as package android). */
  var UPD_SHADE_TAG = "leostryx_update";
  var UPD_READY_TAG = "leostryx_ready";
  var UPD_READY_KEY = "agy.upd.ready";
  var UPD_READY_TTL_MS = 6 * 60 * 60 * 1000;
  var UPD_DEFAULT_APK = "/storage/emulated/0/Download/update-temp.apk";
  function getAppVersion() {
    var installed = "";
    try {
      installed = window.Android.installedVersionName();
    } catch (_) {
      // Older Android bridges and browser previews use the bundled version.
    }
    return String(installed || window.__agyAppVersion || "3.2").trim().replace(/^v/i, "");
  }

  function parseVer(v) {
    return String(v || "").replace(/^v/, "").split(".").map(function (n) { return parseInt(n, 10) || 0; });
  }

  function isNewer(remote, current) {
    var r = parseVer(remote), c = parseVer(current);
    for (var i = 0; i < Math.max(r.length, c.length); i++) {
      var rv = r[i] || 0, cv = c[i] || 0;
      if (rv > cv) return true;
      if (rv < cv) return false;
    }
    return false;
  }

  function shade() {
    var s = window.AgyShade;
    return (s && typeof s.notify === "function") ? s : null;
  }

  function shadeNotify(tag, title, body) {
    var s = shade();
    if (!s) return false;
    try { s.notify(tag, title, body, false); return true; } catch (e) { return false; }
  }

  function shadeCancel(tag) {
    var s = shade();
    if (!s) return;
    try { if (typeof s.cancel === "function") s.cancel(tag); } catch (e) {}
  }

  function updTitleText() {
    return T("Leostryx — обновление", "Leostryx — update");
  }

  /* «Готово к установке» запоминаем: тап по уведомлению поднимает приложение,
     но не сообщает, зачем его подняли — окно обновления откроется на возврате. */
  function setReadyInfo(info) {
    try { localStorage.setItem(UPD_READY_KEY, JSON.stringify(info)); } catch (e) {}
  }

  function takeReadyInfo() {
    var v = null;
    try { v = JSON.parse(localStorage.getItem(UPD_READY_KEY) || "null"); } catch (e) {}
    try { localStorage.removeItem(UPD_READY_KEY); } catch (e) {}
    if (!v || !v.ts || (Date.now() - v.ts) > UPD_READY_TTL_MS) return null;
    var cur = getAppVersion();
    // Если версия загруженного обновления не новее текущей — не показываем окно
    if (!v.version || !isNewer(v.version, cur)) {
      shadeCancel(UPD_READY_TAG);
      return null;
    }
    return v;
  }

  var updSheet = null;

  function closeUpdateSheet() {
    if (updSheet && updSheet.parentNode) updSheet.parentNode.removeChild(updSheet);
    updSheet = null;
  }

  function openUpdateSheet(info) {
    var ACCENT = "#0b84ff";
    var BORDER = "rgba(127,127,127,.18)";
    var ver = (info && info.version) ? String(info.version) : "";
    var apkPath = (info && info.path) ? String(info.path) : UPD_DEFAULT_APK;
    closeUpdateSheet();

    var ov = document.createElement("div");
    ov.setAttribute("data-update-sheet", "");
    ov.setAttribute("data-agy-no-translate", "");
    ov.style.cssText = "position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483000;background:transparent;backdrop-filter:none;display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box";
    ov.onclick = function (e) { if (e.target === ov) closeUpdateSheet(); };

    var sheet = document.createElement("div");
    sheet.style.cssText = "width:100%;max-width:420px;background:var(--background,#141414);border:1px solid " + BORDER + ";border-radius:18px;padding:18px;box-sizing:border-box;box-shadow:0 24px 64px rgba(0,0,0,.55)";

    var title = document.createElement("div");
    title.style.cssText = "font-size:17px;font-weight:600;color:var(--foreground,#eee);margin-bottom:6px";
    title.textContent = T("Обновление Leostryx", "Leostryx update");
    sheet.appendChild(title);

    var sub = document.createElement("div");
    sub.style.cssText = "font-size:13px;color:#888;line-height:1.5;margin-bottom:16px";
    sub.textContent = ver
      ? T("Версия " + ver + " загружена. Осталось установить.", "Version " + ver + " is downloaded. One tap to install.")
      : T("Обновление загружено. Осталось установить.", "The update is downloaded. One tap to install.");
    sheet.appendChild(sub);

    var btnInstall = document.createElement("button");
    btnInstall.style.cssText = "width:100%;padding:12px;border:0;border-radius:12px;background:" + ACCENT + ";color:#fff;font-size:14px;font-weight:500;cursor:pointer";
    btnInstall.textContent = T("Обновить и установить", "Update & install");
    btnInstall.onclick = function () {
      shadeCancel(UPD_READY_TAG);
      var ok = false;
      try {
        if (window.AgyTools && typeof window.AgyTools.installApk === "function") {
          window.AgyTools.installApk(apkPath);
          ok = true;
        }
      } catch (e) {
        console.warn("installApk error:", e);
      }
      if (ok) { closeUpdateSheet(); return; }
      sub.textContent = T("Не удалось открыть установщик. APK лежит в Download/update-temp.apk.",
                          "Could not open the installer. The APK is at Download/update-temp.apk.");
    };
    sheet.appendChild(btnInstall);

    var btnLog = document.createElement("button");
    btnLog.style.cssText = "width:100%;margin-top:8px;padding:11px;border:1px solid " + BORDER + ";border-radius:12px;background:transparent;color:" + ACCENT + ";font-size:13px;font-weight:500;cursor:pointer";
    btnLog.textContent = T("История изменений", "Changelog");
    btnLog.onclick = function () {
      closeUpdateSheet();
      try { if (typeof window.__agyOpenChangelog === "function") window.__agyOpenChangelog(ver ? "v" + ver : null); } catch (e) {}
    };
    sheet.appendChild(btnLog);

    var btnLater = document.createElement("button");
    btnLater.style.cssText = "width:100%;margin-top:8px;padding:11px;border:0;border-radius:12px;background:transparent;color:#888;font-size:13px;cursor:pointer";
    btnLater.textContent = T("Позже", "Later");
    btnLater.onclick = closeUpdateSheet;
    sheet.appendChild(btnLater);

    ov.appendChild(sheet);
    document.body.appendChild(ov);
    updSheet = ov;
  }

  function maybeOpenUpdateSheet() {
    if (document.hidden) return;
    var info = takeReadyInfo();
    if (!info) return;
    openUpdateSheet(info);
  }

  document.addEventListener("visibilitychange", function () { if (!document.hidden) maybeOpenUpdateSheet(); });
  window.addEventListener("focus", maybeOpenUpdateSheet);
  setTimeout(maybeOpenUpdateSheet, 2500);
  window.__agyOpenUpdate = openUpdateSheet;

  /* Язык интерфейса сообщаем shell-бэкенду: фоновые операции (уведомления
     обновления в шторке, сообщения об ошибках) обязаны говорить на том же
     языке, что и экран. Пишем только при смене значения. */
  var shellLangSent = "";
  function syncShellLang() {
    var b = bridge();
    if (!b) return;
    var lang = ru() ? "ru" : "en";
    if (lang === shellLangSent) return;
    shellLangSent = lang;
    try { b.start("setlang", lang); } catch (e) {}
  }

  function installed(it) {
    if (it.kind === "pkg") { var s = status[it.id]; return !!(s && s.inst && s.inst !== "-"); }
    if (it.kind === "sdk") { var p = it.id.split(";"); return (p[0] === "platforms" ? special.platforms[p[1]] : special.buildtools[p[1]]) === true; }
    if (it.kind === "ndk") {
      var vers = special.ndkVersions || [];
      if (it.ndkVer === "r29") return vers.some(function (v) { return /^29\./.test(v); });
      if (it.ndkVer === "r27c") return vers.some(function (v) { return /^27\.2\./.test(v); });
      return special.ndk.length > 0 || vers.length > 0;
    }
    if (it.kind === "flutter") return !!special.flutter;
    if (it.kind === "npm") { var n = status["npm:" + it.id]; return !!(n && n.inst); }
    if (it.kind === "gradle") return it.id === "gradle-auto" ? !!special.gradle :
      special.gradle === it.id.slice(7) || (special.gradlecached || []).indexOf(it.id.slice(7)) >= 0;
    if (it.kind === "agp") return special.agp === it.id.slice(4) || (special.agpcached || []).indexOf(it.id.slice(4)) >= 0;
    if (it.kind === "pip") { var q = status["pip:" + it.id]; return !!(q && q.inst); }
    if (it.kind === "op") return it.id === "cmake3221" ? !!special.cmake3221 : (it.id === "anymd" ? !!special.anymd : false);
    return false;
  }
  function availability(it) {
    if (it.kind !== "pkg") return true;
    var s = status[it.id];
    return !hasIndex || !s || s.avail !== "-";
  }

  /* ------------------------------------------------------------ jobs */
  function run(op, arg, label, after, continueOnFailure) {
    queue.push({ op: op, arg: arg || "", label: label, after: after, continueOnFailure: !!continueOnFailure });
    if (!job) next();
    render();
  }
  function next() {
    var q = queue.shift();
    if (!q) { job = null; render(); return; }
    var b = bridge();
    if (!b) { job = { op: q.op, label: q.label, log: T("Нативный мост AgyTools недоступен.", "Native AgyTools bridge is not available."), rc: "1", after: q.after, continueOnFailure: q.continueOnFailure }; finish(); return; }
    var id = b.start(q.op, q.arg);
    if (!id || /^ERR/.test(id)) {
      job = { op: q.op, label: q.label, log: T("Не удалось запустить: ", "Could not start: ") + String(id), rc: "1", after: q.after, continueOnFailure: q.continueOnFailure };
      finish();
      return;
    }
    job = { id: id, op: q.op, arg: q.arg, label: q.label, log: "", rc: "", after: q.after, continueOnFailure: q.continueOnFailure, t0: Date.now() };
    lastLogChange = Date.now();
    if (!QUIET[q.op]) {
      store("agyToolsJob", JSON.stringify({ id: id, op: q.op, arg: q.arg, label: q.label, t0: job.t0 }));
    }

    poll();
  }
  // A saved job can outlive its process after reboot. Probe its process before
  // clearing the saved state; a UI timeout alone cannot stop a real install.
  function probeRestoredJob(target) {
    if (!job || job !== target || !/^[A-Za-z0-9_.-]{1,128}$/.test(target.id)) return;
    var b = bridge(); if (!b) return;
    var cmd = '"$PREFIX/bin/bash" "$PREFIX/../web/agy_tools.sh" jobprobe ' + target.id;
    var probeId = b.start("termrun", btoa(cmd));
    if (!probeId || /^ERR/.test(probeId)) return;
    var tries = 0;
    function readProbe() {
      if (!job || job !== target) return;
      var response = {};
      try { response = JSON.parse(b.read(probeId) || "{}"); } catch (_) {}
      if (response.rc !== undefined && response.rc !== "" && response.rc !== null) {
        var state = /@@JOBSTATE (alive|dead|unknown)/.exec(response.log || "");
        var ownDir = /@@PROBE_DIR ([A-Za-z0-9_.-]+)/.exec(response.log || "");
        var identityConfirmed = ownDir && (ownDir[1] === probeId || ownDir[1] === "job-" + probeId);
        if (String(response.rc) === "0" && identityConfirmed && state && state[1] === "dead") {
          // Recheck the target before declaring it interrupted: completion may
          // have raced with the probe. Do not start another install here.
          var final = {};
          try { final = JSON.parse(b.read(target.id) || "{}"); } catch (_) {}
          if (final.rc !== undefined && final.rc !== "" && final.rc !== null) {
            target.log = final.log || target.log; target.rc = final.rc;
          } else {
            target.rc = "1";
            target.log += "\n" + T("Установка прервалась: её процесс больше не работает. Проверьте состояние пакетов и повторите установку.", "Installation was interrupted: its process is no longer running. Check package status and retry.");
            queue = [];
          }
          finish();
          refreshStatus();
        } else if (identityConfirmed && state && state[1] === "alive") {
          setTimeout(function () { probeRestoredJob(target); }, 30000);
        }
        return;
      }
      if (++tries < 80) setTimeout(readProbe, 250);
    }
    setTimeout(readProbe, 250);
  }
  var pollTimer = 0;
  var lastLogChange = 0;
  function poll() {
    clearTimeout(pollTimer);
    if (!job || !job.id) return;
    var b = bridge(); if (!b) return;
    var r = {};
    try { r = JSON.parse(b.read(job.id) || "{}"); } catch (e) {}
    var prevLen = (job.log || "").length;
    job.log = r.log || job.log || "";
    if (job.log.length !== prevLen) lastLogChange = Date.now();
    if (r.rc !== undefined && r.rc !== "") { job.rc = r.rc; finish(); return; }
    var now = Date.now();
    var jobAge = job.t0 ? (now - job.t0) : 0;
    if (job.op === "status" && jobAge >= 8000) {
      job.rc = "1";
      job.log += "\n" + T("Проверка не ответила за 8 секунд. Можно продолжить работу или повторить проверку.", "Check did not respond within 8 seconds. You can keep working or retry.");
      finish();
      return;
    }
    // Silent package and SDK operations may take minutes. A UI-only timeout
    // cannot stop the native process and must not start the next queued job.
    renderLog();
    pollTimer = setTimeout(poll, job.op === "status" ? 400 : 700);
  }
  function finish() {
    var j = job;
    store("agyToolsJob", null);
    parse(j);
    if (j.rc !== "0" && !QUIET[j.op] && !j.continueOnFailure) {
      // Stop subsequent changes; still refresh the actual installed state.
      queue = queue.filter(function (q) { return q.op === "status"; });
    }
    if ((j.op !== "status" && j.op !== "verify") || j.rc !== "0") {
      j.done = true;
      if (hiddenJob !== j || j.rc !== "0") lastDone = j;
      if (j.rc !== "0") logOpen = true;
    }
    if (hiddenJob === j) hiddenJob = null;
    if (typeof j.after === "function") { try { j.after(j); } catch (e) {} }
    job = null;
    next();
    render();
  }
  var lastDone = null, hiddenJob = null;

  function parse(j) {
    if (j.op === "status") special = { cmdline: false, platforms: {}, buildtools: {}, ndk: [], flutter: false, sdkhome: null, stubs: [], gradle: "", agp: "", gradlecached: [], agpcached: [], ndkVersions: [], ndkActive: "", javaActive: "", javaInstalled: [], cmakeBridge: "", cmake3221: "", anymd: "" };
    (j.log || "").split("\n").forEach(function (line) {
      var m;
      if ((m = /^@@pkg (\S+) (\S+) (\S+)/.exec(line))) status[m[1]] = { avail: m[2], inst: m[3] };
      else if ((m = /^@@special cmdline-tools (\S+)/.exec(line))) special.cmdline = m[1] === "ok";
      else if ((m = /^@@special platform (\S+)(?: (\S+))?/.exec(line))) special.platforms[m[1]] = m[2] === "incomplete" ? "incomplete" : true;
      else if ((m = /^@@special build-tools (\S+)(?: (\S+))?/.exec(line))) special.buildtools[m[1]] = m[2] === "incomplete" ? "incomplete" : true;
      else if ((m = /^@@special ndk (\S+)/.exec(line))) { if (special.ndk.indexOf(m[1]) < 0) special.ndk.push(m[1]); }
      else if ((m = /^@@special flutter (\S+)/.exec(line))) special.flutter = m[1] === "ok";
      else if ((m = /^@@sdkhome (\S+) ?(.*)$/.exec(line))) special.sdkhome = { mode: m[1], path: m[2] };
      else if ((m = /^@@stub (\S+) (\S+)/.exec(line))) { if (special.stubs.indexOf(m[1]) < 0) special.stubs.push(m[1]); }
      else if ((m = /^@@gradle-active (\S+)/.exec(line))) special.gradle = m[1];
      else if ((m = /^@@gradle-cached (\S+)/.exec(line))) { special.gradlecached = special.gradlecached || []; special.gradlecached.push(m[1]); }
      else if ((m = /^@@agp-active (\S+)/.exec(line))) special.agp = m[1];
      else if ((m = /^@@agp-cached (\S+)/.exec(line))) { special.agpcached = special.agpcached || []; if (special.agpcached.indexOf(m[1]) < 0) special.agpcached.push(m[1]); }
      else if ((m = /^@@ndk (\S+) (\S+) ([01])$/.exec(line))) { special.ndkVersions = special.ndkVersions || []; if (special.ndkVersions.indexOf(m[1]) < 0) special.ndkVersions.push(m[1]); if (m[3] === "1") special.ndkActive = m[1]; }
      else if ((m = /^@@ndk-active (\S+)/.exec(line))) special.ndkActive = m[1];
      else if ((m = /^@@java-active (\S+)/.exec(line))) special.javaActive = m[1];
      else if ((m = /^@@java-installed (\S+)/.exec(line))) { special.javaInstalled = special.javaInstalled || []; if (special.javaInstalled.indexOf(m[1]) < 0) special.javaInstalled.push(m[1]); }
      else if ((m = /^@@cmake-bridge (\S+) (\S+)/.exec(line))) special.cmakeBridge = m[2] === "ok" ? m[1] : "";
      else if ((m = /^@@cmake3221 (\S+)/.exec(line))) special.cmake3221 = m[1] === "-" ? "" : m[1];
      else if ((m = /^@@anymd (\S+)/.exec(line))) special.anymd = m[1] === "-" ? "" : m[1];
      else if ((m = /^@@(ok|fail) (\S+) ?(.*)$/.exec(line))) checks[m[2]] = { ok: m[1] === "ok", text: m[3] };
      else if ((m = /^@@npm (\S+) (\S+)/.exec(line))) status["npm:" + m[1]] = { inst: m[2] !== "-" };
      else if ((m = /^@@pip (\S+) (\S+)/.exec(line))) status["pip:" + m[1]] = { inst: m[2] !== "-" };
      else if ((m = /^@@index (\S+)/.exec(line))) hasIndex = m[1] === "ok";
    });
    if (j.op === "status") {
      Object.keys(selected).forEach(function (k) {
        if (ITEMS[k] && installed(ITEMS[k])) delete selected[k];
      });
      Object.keys(ITEMS).forEach(function (k) {
        var it = ITEMS[k];
        if (!it || !it.verify || installed(it)) return;
        it.verify.split(",").forEach(function (v) { delete checks[v]; });
      });
    }
    saveCache();
  }
  var hasIndex = true;
  var CACHE_VER = 3;
  function saveCache() {
    store("agyToolsCache", JSON.stringify({ v: CACHE_VER, t: Date.now(), status: status, special: special, checks: checks, hasIndex: hasIndex }));
  }
  function loadCache() {
    var c = null;
    try { c = JSON.parse(store("agyToolsCache") || "null"); } catch (e) {}
    if (!c) return false;
    status = c.status || {}; special = c.special || special;
    // Drop stale failed verify entries cached by older script versions.
    checks = (c.v === CACHE_VER && c.checks) ? c.checks : {};
    hasIndex = c.hasIndex !== false;
    loaded = true;
    if (c.v !== CACHE_VER) saveCache();
    return true;
  }

  function refreshStatus(afterStatus) {
    var names = [];
    GROUPS.forEach(function (g) { g.items.forEach(function (it) { if (it.kind === "pkg") names.push(it.id); }); });
    run("status", names.join(","), T("Быстрая проверка", "Quick check"), function (result) {
      if (String(result.rc) === "0") loaded = true;
      if (afterStatus) afterStatus(result);
    });
  }
  /* Run the real tool checks for the given items. A component counts as checked
     only once `verify` has actually run: `status` reports what the package
     database says is installed, not whether the tool starts. */
  function verifyIds(ids, afterVerify) {
    var names = [], seen = {};
    (ids || []).forEach(function (id) {
      var it = ITEMS[id];
      if (!it || !it.verify) return;
      it.verify.split(",").forEach(function (v) {
        if (v && !seen[v]) { seen[v] = 1; names.push(v); }
      });
    });
    if (!names.length) { if (afterVerify) afterVerify(); return; }
    run("verify", names.join(","), T("Проверка инструментов", "Verifying tools"), function () {
      if (afterVerify) afterVerify();
    });
  }

  function nodeConflict(ids) {
    var wantLts = ids.indexOf("nodejs-lts") >= 0, wantCurrent = ids.indexOf("nodejs") >= 0;
    if (wantLts && (wantCurrent || installed(ITEMS.nodejs))) return T("Чтобы установить Node.js LTS, сначала удалите другую версию Node.js и снимите её выбор. Версии используют общие файлы npm.", "To install Node.js LTS, remove the other Node.js version and deselect it first. Both versions share npm files.");
    if (wantCurrent && installed(ITEMS["nodejs-lts"])) return T("Чтобы установить другую версию Node.js, сначала удалите Node.js LTS. Версии используют общие файлы npm.", "To install the other Node.js version, remove Node.js LTS first. Both versions share npm files.");
    return "";
  }
  function installIds(ids) {
    var conflict = nodeConflict(ids); if (conflict) { alert(conflict); return; }
    batchLog = T("Выбрано компонентов: ", "Selected components: ") + ids.length + "\n"; logOpen = true;
    var pk = [], sdk = [], npm = [], pip = [], ndks = [], flutter = false, gradles = [], agps = [], ops = [];
    var failures = [];
    function recordFailure(j) {
      if (!j) return;
      batchLog += "\n== " + (j.label || j.op) + "\n" + (j.log || "") + "\n";
      if (String(j.rc) === "0") return;
      failures.push((j.label || j.op) + "\n" + (j.log || T("Ошибка запуска", "Failed to start")));
    }
    ids.forEach(function (id) {
      var it = ITEMS[id]; if (!it) return;
      if (it.kind === "pkg") {
        // Cached availability may be stale; let pkg refresh its index and report
        // the real error rather than silently omitting a selected component.
        pk.push(id);
      }
      else if (it.kind === "sdk") sdk.push(id);
      else if (it.kind === "npm") npm.push(id);
      else if (it.kind === "pip") pip.push(id);
      else if (it.kind === "ndk") ndks.push(it.ndkVer || "latest");
      else if (it.kind === "flutter") flutter = true;
      else if (it.kind === "gradle") gradles.push(it.id.slice(7));
      else if (it.kind === "agp") agps.push(it.id.slice(4));
      else if (it.kind === "op") ops.push(it);
    });
    // Install Node.js first (if selected), then batch the remaining pkg packages
    // in a single `pkg install` invocation (avoids re-parsing the index and
    // rebuilding bridges N times; op_install falls back to per-package on error).
    var pkNode = [], pkRest = [];
    pk.forEach(function (id) { (/^nodejs/.test(id) ? pkNode : pkRest).push(id); });
    pkNode.forEach(function (id) { run("install", id, T("Установка: ", "Install: ") + id, recordFailure, true); });
    if (pkRest.length === 1) {
      run("install", pkRest[0], T("Установка: ", "Install: ") + pkRest[0], recordFailure, true);
    } else if (pkRest.length > 1) {
      run("install", pkRest.join(" "), T("Установка пакетов (", "Install packages (") + pkRest.length + ")", recordFailure, true);
    }
    npm.forEach(function (id) { run("npm", id, "npm -g " + id, recordFailure, true); });
    pip.forEach(function (id) { run("pip", id, "pip " + id, recordFailure, true); });
    sdk.forEach(function (id) { run("sdk", id, "sdkmanager " + id, recordFailure, true); });
    ndks.forEach(function (v) { run("ndk", v, T("NDK: ", "NDK: ") + v, recordFailure, true); });
    if (flutter) run("flutter", "", T("Flutter SDK", "Flutter SDK"), recordFailure, true);
    gradles.forEach(function (id) { run("gradle", id, "Gradle: " + id, recordFailure, true); });
    agps.forEach(function (id) { run("agp", id, "AGP: " + id, recordFailure, true); });
    ops.forEach(function (it) { run("install", it.id, T("Установка: ", "Install: ") + (it.ru || it.id), recordFailure, true); });
    var finalizeInstall = function (check) {
      if (String(check.rc) !== "0") {
        failures.push(T("Итоговая проверка пакетов не завершилась. Повторите «Проверить».", "Final package check did not finish. Run Check again."));
      } else {
        ids.forEach(function (id) {
          var it = ITEMS[id];
          if (it && it.kind !== "op" && !installed(it)) failures.push(T("Не установлено: ", "Not installed: ") + id);
          else if (it && it.verify && it.kind !== "agp" && !verified(it)) failures.push(T("Не прошёл проверку: ", "Verification failed: ") + id);
        });
      }
      if (batchLog) {
        lastDone = {op: "install", label: failures.length ? T("Установлено не всё", "Some components failed") : T("Установка завершена", "Installation complete"), rc: failures.length ? "1" : "0", log: batchLog + (failures.length ? "\n== " + T("Не установлено / ошибки", "Missing / failed") + "\n" + failures.join("\n\n") : "\n== " + T("Все выбранные компоненты проверены", "All selected components verified"))};
        logOpen = true;
      }
    };
    refreshStatus(function (check) {
      // `status` only refreshes the package database. Without a real run the
      // checks map is still empty and every tool would look broken.
      if (String(check.rc) !== "0") { finalizeInstall(check); return; }
      verifyIds(ids, function () { finalizeInstall(check); });
    });
  }
  function removeId(id) {
    var it = ITEMS[id]; if (!it) return;
    if (it.kind === "pkg") run("remove", id, T("Удаление: ", "Remove: ") + id);
    else if (it.kind === "sdk") run("sdkremove", id, T("Удаление: ", "Remove: ") + id);
    else if (it.kind === "ndk") run("ndkremove", it.ndkVer && it.ndkVer !== "latest" ? it.ndkVer : "", T("Удаление NDK", "Remove NDK"));
    else if (it.kind === "flutter") run("flutterremove", "", T("Удаление Flutter SDK", "Remove Flutter SDK"));
    else if (it.kind === "gradle") run("gradleremove", "", T("Возврат пакетного Gradle", "Restore packaged Gradle"));
    else if (it.kind === "pip") run("pipremove", id, T("Удаление: ", "Remove: ") + id);
    else if (it.kind === "op" && it.id === "anymd") run("remove", "anymd", T("Удаление: anymd WASM", "Remove: anymd WASM"));
    else return;
    refreshStatus();
  }

  /* ------------------------------------------------------------ render */
  function verified(it) {
    if (!installed(it)) return false;
    if (!it.verify) return true;
    // No record means "not checked yet", not "broken": only an explicit failed
    // check may turn this red.
    return it.verify.split(",").every(function (v) { return !checks[v] || checks[v].ok; });
  }
  function needsPresetInstall(it) {
    if (!installed(it)) return true;
    return !!(it.verify && it.verify.split(",").some(function (v) { return checks[v] && !checks[v].ok; }));
  }
  function badge(it) {
    if (job && job.arg && (" " + job.arg.replace(/,/g, " ") + " ").indexOf(" " + it.id + " ") >= 0 && /install|sdk|npm|pip/.test(job.op))
      return '<span class="agy-t-badge run">' + esc(T("Устанавливается…", "Installing…")) + "</span>";
    if ((it.id === "openjdk-17" || it.id === "openjdk-21") && installed(it) && special.javaActive === it.id.slice(8) &&
        !(it.verify && it.verify.split(",").some(function (v) { return checks[v] && !checks[v].ok; })))
      return '<span class="agy-t-badge ok">' + esc(T("Активна", "Active")) + "</span>";
    if (it.kind === "pkg") {
      var s = status[it.id];
      if (!loaded || !s) return '<span class="agy-t-badge">' + esc(T("Не проверено", "Unchecked")) + "</span>";
      if (s.inst !== "-" && it.verify && it.verify.split(",").some(function (v) { return checks[v] && !checks[v].ok; })) return '<span class="agy-t-badge off">' + esc(T("Ошибка проверки", "Check failed")) + "</span>";
      if (s.inst !== "-") return '<span class="agy-t-badge ok">' + esc(T("Установлено ", "Installed ") + s.inst) + "</span>";
      if (!hasIndex && s.avail === "-") return '<span class="agy-t-badge">' + esc(T("Нет данных индекса", "Index unavailable")) + "</span>";
      if (s.avail === "-") return '<span class="agy-t-badge off">' + esc(T("Нет в репозитории", "Not in repository")) + "</span>";
      return '<span class="agy-t-badge">' + esc(T("Доступно ", "Available ") + s.avail) + "</span>";
    }
    if (!loaded) return '<span class="agy-t-badge">' + esc(T("Не проверено", "Unchecked")) + "</span>";
    if (it.kind === "gradle") {
      if (it.id === "gradle-auto") return installed(it) ? '<span class="agy-t-badge ok">' + esc(T("Активна: ", "Active: ") + special.gradle) + '</span>' : '<span class="agy-t-badge">' + esc(T("Не активна", "Not active")) + '</span>';
      if (installed(it)) return '<span class="agy-t-badge ok">' + esc(T("Активна", "Active")) + '</span>';
      if (special.gradlecached && special.gradlecached.indexOf(it.id.slice(7)) >= 0) return '<span class="agy-t-badge ok">' + esc(T("Скачана — переключение мгновенное", "Cached — instant switch")) + '</span>';
      return '<span class="agy-t-badge">' + esc(T("Не активна", "Not active")) + '</span>';
    }
    if (it.kind === "agp") {
      if (installed(it) && it.verify && checks[it.verify] && !checks[it.verify].ok) return '<span class="agy-t-badge off">' + esc(T("Ошибка проверки", "Check failed")) + '</span>';
      if (special.agp === it.id.slice(4)) return '<span class="agy-t-badge ok">' + esc(T("Выбрано", "Selected")) + '</span>';
      if ((special.agpcached || []).indexOf(it.id.slice(4)) >= 0) return '<span class="agy-t-badge ok">' + esc(T("Скачано — переключение мгновенное", "Cached — instant switch")) + '</span>';
      return '<span class="agy-t-badge">' + esc(T("Не выбрано", "Not selected")) + '</span>';
    }
    if (it.kind === "ndk" && installed(it)) {
      var isActiveNdk = (it.ndkVer === "r29" && /^29\./.test(special.ndkActive || "")) ||
        (it.ndkVer === "r27c" && /^27\.2\./.test(special.ndkActive || "")) ||
        (it.ndkVer === "latest" && !!special.ndkActive);
      if (it.verify && checks[it.verify] && !checks[it.verify].ok) return '<span class="agy-t-badge off">' + esc(T("Ошибка проверки", "Check failed")) + "</span>";
      return isActiveNdk ? '<span class="agy-t-badge ok">' + esc(T("Активна: ", "Active: ") + special.ndkActive) + "</span>"
                         : '<span class="agy-t-badge ok">' + esc(T("Установлена", "Installed")) + "</span>";
    }
    if (it.kind === "sdk") { var p = it.id.split(";"); if ((p[0] === "platforms" ? special.platforms[p[1]] : special.buildtools[p[1]]) === "incomplete") return '<span class="agy-t-badge off">' + esc(T("Не хватает файлов", "Missing files")) + '</span>'; }
    if (installed(it) && it.verify && it.verify.split(",").some(function (v) { return checks[v] && !checks[v].ok; }))
      return '<span class="agy-t-badge off">' + esc(T("Ошибка проверки", "Check failed")) + "</span>";
    if (it.kind === "op" && installed(it)) {
      var opVer = it.id === "cmake3221" ? (special.cmake3221 || "3.22.1") : (it.id === "anymd" ? (special.anymd || "8.6.0") : "");
      return '<span class="agy-t-badge ok">' + esc(T("Установлено", "Installed") + (opVer ? " " + opVer : "")) + "</span>";
    }
    return installed(it) ? '<span class="agy-t-badge ok">' + esc(T("Установлено", "Installed")) + "</span>"
                         : '<span class="agy-t-badge">' + esc(T("Не установлено", "Not installed")) + "</span>";
  }
  function checkLine(it) {
    if (!it.verify || !installed(it)) return "";
    var failed = it.verify.split(",").some(function(v) { return checks[v] && !checks[v].ok; });
    return failed ? '<div class="agy-t-check bad">' + esc(T("Ошибка проверки — откройте журнал", "Check failed — open the log")) + '</div>' : "";
  }
  var VERSION_GROUPS = {
    node: [{title: ["Node.js", "Node.js"], ids: ["nodejs-lts", "nodejs"]}],
    java: [{title: ["OpenJDK", "OpenJDK"], ids: ["openjdk-17", "openjdk-21"]}],
    sdk: [{title: ["Платформа Android", "Android platform"], ids: ["platforms;android-37.1", "platforms;android-37.0", "platforms;android-36", "platforms;android-35", "platforms;android-34"]},
          {title: ["Android Build-tools", "Android Build-tools"], ids: ["build-tools;37.0.0", "build-tools;36.0.0", "build-tools;35.0.0", "build-tools;34.0.0"]}],
    ndk: [{title: ["NDK", "NDK"], ids: ["ndk-r29", "ndk-r27c", "ndk-full"]}],
    gradle: [{title: ["Gradle", "Gradle"], ids: ["gradle-auto", "gradle-9.9.1", "gradle-9.1.0", "gradle-8.14.7", "gradle-8.9"]},
             {title: ["Android Gradle Plugin", "Android Gradle Plugin"], ids: ["agp-9.1.1", "agp-9.0.0", "agp-8.7.3"]}]
  };

  var health = null;

  function healthResult(j) {
    var log = j.log || "";
    var rows = Array.from(log.matchAll(/^@@(ok|fail) ([\w.-]+)(?: ([^\r\n]*))?\r?$/gm), function (m) {
      return { ok: m[1] === "ok", name: m[2], text: m[3] || "" };
    });
    var passed = rows.filter(function (row) { return row.ok; }).length;
    var failed = rows.length - passed;
    var total = /^@@verified (\d+) (\d+)\r?$/m.exec(log);
    var complete = !!total && rows.length > 0 && +total[1] === passed && +total[2] === failed &&
      String(j.rc) === (failed ? "1" : "0");
    return { rows: rows, passed: passed, failed: failed, complete: complete };
  }

  function healthSummary(result) {
    return (result.complete ? "" : T("Проверка не завершена. ", "Check did not complete. ")) +
      T("Успешно: ", "Passed: ") + result.passed + " · " + T("Ошибок: ", "Failed: ") + result.failed;
  }

  var projectProfile = null;
  var projectPath = (function () { return store("agyProjectPath") || ""; })();

  function projectTypeLabel(t) {
    var map = {
      android: "Android",
      nodejs: "Node.js",
      python: "Python",
      flutter: "Flutter",
      rust: "Rust",
      go: "Go",
      cmake: "C/C++ (CMake)",
      unknown: T("Не определён", "Unknown")
    };
    return map[t] || t;
  }

  function parseProjectProfile(j, fallbackPath) {
    var log = (j && j.log) || "";
    var out = {
      dir: fallbackPath || "",
      types: [],
      reqs: [],
      gradle: null,
      agp: null,
      notes: [],
      candidates: [],
      error: ""
    };
    log.split("\n").forEach(function (line) {
      var m;
      if ((m = /^@@project-candidate (.+)$/.exec(line))) out.candidates.push(m[1].trim());
      else if ((m = /^@@project-dir (.+)$/.exec(line))) out.dir = m[1].trim();
      else if ((m = /^@@project-type (.+)$/.exec(line))) out.types = m[1].trim().split(",").filter(Boolean);
      else if ((m = /^@@project-req (\S+) (ok|missing) (.+)$/.exec(line))) {
        out.reqs.push({ id: m[1], ok: m[2] === "ok", label: m[3].trim() });
      }
      else if ((m = /^@@project-gradle (\S+) (\S+) (ok|cached|missing|none) (\S+)$/.exec(line))) {
        out.gradle = {
          requested: m[1] === "-" ? "" : m[1],
          active: m[2] === "-" ? "" : m[2],
          state: m[3],
          source: m[4] === "-" ? "" : m[4]
        };
      }
      else if ((m = /^@@project-agp (\S+) (\S+) (ok|cached|missing|none)$/.exec(line))) {
        out.agp = {
          requested: m[1] === "-" ? "" : m[1],
          active: m[2] === "-" ? "" : m[2],
          state: m[3]
        };
      }
      else if ((m = /^@@project-note (\S+)/.exec(line))) out.notes.push(m[1]);
      else if ((m = /^@@error (.+)$/.exec(line))) out.error = m[1].trim();
    });
    if (!out.error && String(j && j.rc) !== "0") {
      out.error = cleanLog(log).trim() || T("Не удалось проверить проект.", "Failed to inspect project.");
    }
    return out;
  }

  function confirmAction(message, onOk) {
    if (typeof window.__agyConfirm === "function") {
      window.__agyConfirm(message, onOk);
      return;
    }
    if (typeof confirm === "function" && confirm(message)) onOk();
  }

  function scanProjectPath(path) {
    var trimmed = String(path || "").trim();
    if (!trimmed) {
      projectProfile = { loading: false, result: { error: T("Укажите путь к папке проекта.", "Enter a project directory path."), types: [], reqs: [], notes: [], candidates: [] } };
      render();
      return;
    }
    projectPath = trimmed;
    store("agyProjectPath", trimmed);
    var prevCandidates = (projectProfile && projectProfile.result && projectProfile.result.candidates) || [];
    projectProfile = { loading: true, mode: "scan", result: null, candidates: prevCandidates };
    run("project", trimmed, T("Анализ проекта", "Inspecting project"), function (res) {
      var parsed = parseProjectProfile(res, trimmed);
      parsed.candidates = prevCandidates;
      projectProfile = { loading: false, mode: "scan", result: parsed };
      render();
    }, true);
  }

  var wsClean = null;

  function formatBytes(bytes) {
    var b = Math.max(0, Number(bytes) || 0);
    if (b < 1024) return b + " B";
    if (b < 1048576) return (b / 1024).toFixed(1) + " KB";
    if (b < 1073741824) return (b / 1048576).toFixed(1) + " MB";
    return (b / 1073741824).toFixed(2) + " GB";
  }

  function parseCleanWs(j) {
    var log = (j && j.log) || "";
    var out = { items: [], total: 0, freed: null, error: "" };
    log.split("\n").forEach(function (line) {
      var m;
      if ((m = /^@@cleanws-item (\S+) (\d+) (\d+)$/.exec(line))) {
        out.items.push({ id: m[1], bytes: parseInt(m[2], 10) || 0, count: parseInt(m[3], 10) || 0 });
      } else if ((m = /^@@cleanws-total (\d+)$/.exec(line))) {
        out.total = parseInt(m[1], 10) || 0;
      } else if ((m = /^@@cleanws-freed (\d+)$/.exec(line))) {
        out.freed = parseInt(m[1], 10) || 0;
      } else if ((m = /^@@error (.+)$/.exec(line))) {
        out.error = m[1].trim();
      }
    });
    if (!out.items.length && String((j && j.rc) || "") !== "0" && !out.error) {
      out.error = T("Не удалось проанализировать кэш.", "Could not scan cache.");
    }
    return out;
  }

  var binCheck = null;
  var binCheckPath = (function () { return store("agyBinCheckPath") || ""; })();

  function parseBinCheck(j, fallbackPath) {
    var log = (j && j.log) || "";
    var out = { path: fallbackPath || "", kind: "", arch: "", loader: "", noexec: false, exec: false, verdict: "", reason: "", candidates: [], error: "" };
    log.split("\n").forEach(function (line) {
      var m;
      if ((m = /^@@bin-candidate (.+)$/.exec(line))) out.candidates.push(m[1].trim());
      else if ((m = /^@@bin-path (.+)$/.exec(line))) out.path = m[1].trim();
      else if ((m = /^@@bin-kind (.+)$/.exec(line))) out.kind = m[1].trim();
      else if ((m = /^@@bin-arch (.+)$/.exec(line))) out.arch = m[1].trim();
      else if ((m = /^@@bin-loader (.+)$/.exec(line))) out.loader = m[1].trim();
      else if ((m = /^@@bin-noexec (yes|no)$/.exec(line))) out.noexec = m[1] === "yes";
      else if ((m = /^@@bin-exec (yes|no)$/.exec(line))) out.exec = m[1] === "yes";
      else if ((m = /^@@bin-verdict (\S+) (.+)$/.exec(line))) { out.verdict = m[1]; out.reason = m[2].trim(); }
      else if ((m = /^@@error (.+)$/.exec(line))) out.error = m[1].trim();
    });
    if (!out.error && String(j && j.rc) !== "0") {
      out.error = cleanLog(log).trim() || T("Не удалось проверить файл.", "Failed to inspect file.");
    }
    return out;
  }

  function inspectBinaryBuffer(buf, fileName) {
    var u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf || 0);
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    var out = { path: fileName || "", kind: "unknown", arch: "-", loader: "-", noexec: null, exec: null, verdict: "warn", reason: T("Неизвестный формат файла", "Unknown file format"), candidates: [], error: "" };
    var MACHINES = { 3: "x86 (32-bit)", 40: "ARM (32-bit)", 62: "x86_64", 183: "ARM64 (aarch64)", 243: "RISC-V" };
    if (u8.length >= 52 && u8[0] === 0x7f && u8[1] === 0x45 && u8[2] === 0x4c && u8[3] === 0x46) {
      var cls = u8[4];
      var le = u8[5] === 1;
      out.kind = cls === 2 ? "ELF 64-bit" : "ELF 32-bit";
      var mach = dv.getUint16(18, le);
      out.arch = MACHINES[mach] || ("ELF machine " + mach);
      var interp = "";
      try {
        if (cls === 2 && u8.length >= 64) {
          var phoff = Number(dv.getBigUint64(32, le));
          var phent = dv.getUint16(54, le);
          var phnum = Math.min(dv.getUint16(56, le), 64);
          for (var i = 0; i < phnum; i++) {
            var off = phoff + i * phent;
            if (off + 40 > u8.length) break;
            if (dv.getUint32(off, le) === 3) {
              var ioff = Number(dv.getBigUint64(off + 8, le));
              var isz = Math.min(Number(dv.getBigUint64(off + 32, le)), 256);
              if (ioff + isz <= u8.length) {
                var s = "";
                for (var k = 0; k < isz && u8[ioff + k] !== 0; k++) s += String.fromCharCode(u8[ioff + k]);
                interp = s;
              }
              break;
            }
          }
        } else if (cls === 1) {
          var phoff32 = dv.getUint32(28, le);
          var phent32 = dv.getUint16(42, le);
          var phnum32 = Math.min(dv.getUint16(44, le), 64);
          for (var j = 0; j < phnum32; j++) {
            var off32 = phoff32 + j * phent32;
            if (off32 + 20 > u8.length) break;
            if (dv.getUint32(off32, le) === 3) {
              var ioff32 = dv.getUint32(off32 + 4, le);
              var isz32 = Math.min(dv.getUint32(off32 + 16, le), 256);
              if (ioff32 + isz32 <= u8.length) {
                var s32 = "";
                for (var k32 = 0; k32 < isz32 && u8[ioff32 + k32] !== 0; k32++) s32 += String.fromCharCode(u8[ioff32 + k32]);
                interp = s32;
              }
              break;
            }
          }
        }
      } catch (_) {}
      out.loader = interp || "static";
      if (mach !== 183) {
        out.verdict = "incompatible";
        out.reason = T("Архитектура ", "Architecture ") + out.arch + T(" не подходит для ARM64 (aarch64)", " does not match ARM64 (aarch64)");
      } else if (interp && /ld-linux|glibc|ld-musl/.test(interp)) {
        out.verdict = "incompatible";
        out.reason = T("Чужой загрузчик (", "Non-Android loader (") + interp + T("); Android требует bionic (/system/bin/linker64) или static", "); Android requires bionic (/system/bin/linker64) or static");
      } else if (interp && interp.indexOf("/system/bin/linker") !== 0) {
        out.verdict = "incompatible";
        out.reason = T("Неподдерживаемый загрузчик: ", "Unsupported loader: ") + interp;
      } else {
        out.verdict = "ok";
        out.reason = T("Совместимый ARM64-бинарник (для запуска скопируйте в $PREFIX/bin или $HOME, т.к. общая память смонтирована с noexec)", "Compatible ARM64 binary (copy to $PREFIX/bin or $HOME to run, as shared storage is mounted noexec)");
      }
    } else if (u8.length >= 2 && u8[0] === 0x23 && u8[1] === 0x21) {
      var line = "";
      for (var c = 2; c < Math.min(u8.length, 256) && u8[c] !== 10 && u8[c] !== 13; c++) line += String.fromCharCode(u8[c]);
      out.kind = "script";
      out.arch = "text/script";
      out.loader = line.trim() || "-";
      out.verdict = "warn";
      out.reason = T("Скрипт — на общей памяти (noexec) запускайте через bash или python", "Script — invoke via bash or python on shared storage (noexec)");
    } else if (u8.length >= 2 && u8[0] === 0x4d && u8[1] === 0x5a) {
      out.kind = "Windows PE";
      out.arch = "Windows";
      out.verdict = "incompatible";
      out.reason = T("Исполняемый файл Windows не запустится нативно на Android", "Windows executable cannot run natively on Android");
    } else if (u8.length >= 4 && u8[0] === 0x50 && u8[1] === 0x4b && u8[2] === 0x03 && u8[3] === 0x04) {
      out.kind = "ZIP/APK archive";
      out.arch = "archive";
      out.verdict = "warn";
      out.reason = T("Архив/APK, не нативный ELF-бинарник", "Archive/APK, not a native ELF binary");
    } else if (u8.length >= 4 && u8[0] === 0x64 && u8[1] === 0x65 && u8[2] === 0x78 && u8[3] === 0x0a) {
      out.kind = "Android DEX";
      out.arch = "Dalvik/ART";
      out.verdict = "warn";
      out.reason = T("Байткод DEX, не нативный ELF-бинарник", "DEX bytecode, not a native ELF binary");
    }
    return out;
  }

  function render() {
    if (!root) return;
    if (!root.isConnected && root.children.length > 0) return;
    var busy = !!job || queue.length > 0;
    Object.keys(selected).forEach(function (k) { if (ITEMS[k] && installed(ITEMS[k])) delete selected[k]; });
    var nsel = Object.keys(selected).filter(function (k) { return selected[k]; }).length;
    var h = '<div class="agy-t-head"><div class="agy-t-head-row"><div class="agy-t-title">' + esc(T("Инструменты", "Tools")) + '</div><button type="button" class="agy-t-btn sec" style="padding:7px 11px;line-height:1" data-act="tools-menu" aria-label="' + esc(T("Меню инструментов", "Tools menu")) + '">☰</button></div>' +
      '<div class="agy-t-sub">' + esc(T("Компоненты для разработки прямо в приложении: Node.js для плагинов, Java, Android SDK/NDK, компиляторы. Устанавливаются в окружение агента и сразу доступны ему.", "Development components inside the app: Node.js for plugins, Java, Android SDK/NDK, compilers. Installed into the agent environment and available to it right away.")) + "</div>" +
      '<div class="agy-t-actions">' +
      '<button type="button" data-act="selfheal"' + (busy ? " disabled" : "") + ">" + esc(T("Починить окружение", "Repair environment")) + "</button>" +
      '<button type="button" data-act="upgrade"' + (busy ? " disabled" : "") + ">" + esc(T("Обновить всё", "Upgrade all")) + "</button>" +
      '<button type="button" data-act="verify-android"' + (busy ? " disabled" : "") + ">" + esc(T("Проверка Android", "Verify Android")) + "</button>" +
      '<button type="button" data-act="selftest-save"' + (busy ? " disabled" : "") + ">" + esc(T("Тест сохранения", "Save test")) + "</button></div></div>"; /* AGY-P1-5-SELFTEST */

    h += '<div class="agy-t-job" hidden>' +
      '<div class="agy-t-jtop"><span class="agy-t-jicon"></span><span class="agy-t-jlabel"></span><span class="agy-t-jpct"></span><button type="button" class="agy-t-jcancel" data-act="cancel-job" title="' + esc(T("Закрыть окно", "Close panel")) + '">✕</button></div>' +
      '<div class="agy-t-pbar"><div class="agy-t-pfill"></div></div>' +
      '<div class="agy-t-jrow"><span class="agy-t-jphase"></span><span class="agy-t-jtime"></span></div>' +
      '<div class="agy-t-jfacts"></div>' +
      '<div class="agy-t-jrow"><span class="agy-t-jtail"></span><button type="button" class="agy-t-jlog" data-act="log"></button><button type="button" data-act="copy-log">' + esc(T("Копировать", "Copy")) + '</button></div>' +
      '<pre class="agy-t-log" hidden></pre></div>';
    if (loaded && !hasIndex) h += '<div class="agy-t-warn">' + esc(T("Список пакетов ещё не загружен — состояние неполное.", "Package list is not downloaded yet — status is incomplete.")) +
      ' <button type="button" class="agy-t-btn" data-act="index"' + (busy ? " disabled" : "") + ">" + esc(T("Загрузить", "Download")) + "</button></div>";
    if (!bridge()) h += '<div class="agy-t-warn">' + esc(T("Нативный мост недоступен в этой сборке.", "Native bridge is not available in this build.")) + "</div>";
    if (loaded && special.sdkhome && special.sdkhome.mode === "shared") h += '<div class="agy-t-warn">' +
      esc(T("SDK находится на общем хранилище (" + special.sdkhome.path + "), которое смонтировано с noexec — ELF-бинарники оттуда не запускаются (например, aidl: «Permission denied»). Рекомендуется установить SDK во внутреннее хранилище приложения и указать в проекте sdk.dir на внутренний путь.", "SDK is on shared storage (" + special.sdkhome.path + "), which is mounted noexec — ELF binaries there cannot run (e.g. aidl: \"Permission denied\"). Install the SDK into the app's internal storage and point sdk.dir at the internal path in your project.")) + "</div>";
    if (loaded && special.stubs && special.stubs.length) h += '<div class="agy-t-warn">' +
      esc(T("В build-tools найдены сломанные заглушки с чужим shebang (не " + "наш sandbox) — их нужно заменить рабочими бинарниками.", "Broken stubs with a foreign shebang found in build-tools — they must be replaced with working binaries.")) +
      ' <button type="button" class="agy-t-btn" data-act="repairbt"' + (busy ? " disabled" : "") + ">" + esc(T("Починить", "Repair")) + "</button></div>";

    h += '<div class="agy-t-sec">' + esc(T("Готовые наборы", "Presets")) + "</div>";
    PRESETS.forEach(function (p) {
      var all = p.items.every(function (id) { var it = ITEMS[id]; return it && !needsPresetInstall(it); });
      var pending = p.items.filter(function (id) { var it = ITEMS[id]; return it && availability(it) && needsPresetInstall(it); }).length;
      h += '<div class="agy-t-card"><div class="agy-t-main"><div class="agy-t-name">' + esc(T(p.ru, p.en)) + '</div><div class="agy-t-desc">' + esc(T(p.dru, p.den)) + ' · ' + esc(T("В наборе: ", "In preset: ") + p.items.length) + (loaded && !busy && pending ? ' · ' + esc(T("К установке: ", "To install: ") + pending) : '') + "</div></div>" +
        (all ? '<span class="agy-t-badge ok">' + esc(T("Готово", "Ready")) + "</span>"
             : '<button type="button" class="agy-t-btn" data-preset="' + p.id + '"' + (busy ? " disabled" : "") + ">" + esc(T("Установить", "Install")) + "</button>") + "</div>";
    });

    GROUPS.forEach(function (g) {
      h += '<div class="agy-t-sec">' + esc(T(g.ru, g.en)) + "</div>";
      if (g.note) h += '<div class="agy-t-note">' + esc(T(g.note.ru, g.note.en)) + '</div>';
      if (g.id === "sdk") h += '<div class="agy-t-note">' + esc(T("Платформы и инструменты сборки Android.", "Android platforms and build tools.")) + "</div>";
      if (g.id === "flutter") h += '<div class="agy-t-note">' + esc(T("SDK для разработки Flutter-приложений.", "SDK for Flutter development.")) + "</div>";
      h += '<div class="agy-t-group">';
      function renderItem(it) {
        var inst = installed(it), av = availability(it);
        h += '<div class="agy-t-row">' +
          '<label class="agy-t-chk"><input type="checkbox" data-sel="' + esc(it.id) + '"' + (selected[it.id] ? " checked" : "") + (inst || !av || busy ? " disabled" : "") + "></label>" +
          '<div class="agy-t-main"><div class="agy-t-name">' + esc(T(it.ru, it.en)) + " " + badge(it) + "</div>" +
          (T(it.dru, it.den) ? '<div class="agy-t-desc">' + esc(T(it.dru, it.den)) + "</div>" : "") + checkLine(it) + "</div>" +
          (inst
            ? ((it.id === "openjdk-17" || it.id === "openjdk-21") && special.javaActive !== it.id.slice(8)
                ? '<div class="agy-t-btns"><button type="button" class="agy-t-btn" data-java-switch="' + esc(it.id.slice(8)) + '"' + (busy ? " disabled" : "") + ">" + esc(T("Выбрать", "Use")) + '</button><button type="button" class="agy-t-btn sec" data-rm="' + esc(it.id) + '"' + (busy ? " disabled" : "") + ">" + esc(T("Удалить", "Remove")) + "</button></div>"
                : it.kind === "ndk" && it.ndkVer !== "latest" && !((it.ndkVer === "r29" && /^29\./.test(special.ndkActive || "")) || (it.ndkVer === "r27c" && /^27\.2\./.test(special.ndkActive || "")))
                ? '<div class="agy-t-btns"><button type="button" class="agy-t-btn" data-in="' + esc(it.id) + '"' + (busy ? " disabled" : "") + ">" + esc(T("Выбрать", "Use")) + '</button><button type="button" class="agy-t-btn sec" data-rm="' + esc(it.id) + '"' + (busy ? " disabled" : "") + ">" + esc(T("Удалить", "Remove")) + "</button></div>"
                : ((it.verify && it.verify.split(",").some(function(v) { return checks[v] && !checks[v].ok; })) ? '<button type="button" class="agy-t-btn" data-in="' + esc(it.id) + '"' + (busy ? " disabled" : "") + ">" + esc(T("Починить", "Repair")) + "</button>" : (it.kind !== "npm" ? '<button type="button" class="agy-t-btn sec" data-rm="' + esc(it.id) + '"' + (busy ? " disabled" : "") + ">" + esc(T("Удалить", "Remove")) + "</button>" : "")))
            : (!inst && av
              ? (it.kind === "gradle" && it.id !== "gradle-auto" && special.gradlecached && special.gradlecached.indexOf(it.id.slice(7)) >= 0
                ? '<button type="button" class="agy-t-btn sec" data-in="' + esc(it.id) + '"' + (busy ? " disabled" : "") + ">" + esc(T("Переключить", "Switch")) + "</button>"
                : '<button type="button" class="agy-t-btn" data-in="' + esc(it.id) + '"' + (busy ? " disabled" : "") + ">" + esc(T("Установить", "Install")) + "</button>")
              : "")) +
          "</div>";
      }
      var rendered = {};
      g.items.forEach(function(it) {
        var groups = VERSION_GROUPS[g.id] || [];
        var vg = groups.filter(function(x) { return x.ids.indexOf(it.id) >= 0; })[0];
        if (!vg) { renderItem(it); return; }
        var key = g.id + ":" + vg.title[1];
        if (rendered[key]) return;
        rendered[key] = true;
        h += '<div class="agy-t-versions"><div class="agy-t-row"><div class="agy-t-main"><div class="agy-t-name">' + esc(T(vg.title[0], vg.title[1])) + '</div><div class="agy-t-desc">' + esc(T("Выбор версии", "Choose version")) + '</div></div>' +
          '<button type="button" class="agy-t-btn sec" data-version-toggle="' + esc(key) + '" aria-expanded="' + (versionOpen[key] ? 'true' : 'false') + '">' + esc(versionOpen[key] ? T("Скрыть ▲", "Hide ▲") : T("Версии ▼", "Versions ▼")) + '</button></div>';
        if (versionOpen[key]) vg.ids.forEach(function(id) { if (ITEMS[id]) renderItem(ITEMS[id]); });
        h += '</div>';
      });
      h += "</div>";
    });

    h += '<div class="agy-t-bar">' +
      '<button type="button" class="agy-t-btn" data-act="install-sel"' + (!nsel || busy ? " disabled" : "") + ">" + esc(T("Установить выбранные", "Install selected") + (nsel ? " (" + nsel + ")" : "")) + "</button>" +
      "</div>";
    root.innerHTML = h;
    renderLog();
    renderDiagModal();
  }
  var QUIET = { status: 1, verify: 1, project: 1, bincheck: 1, cleanws: 1 };
  // Log text: drop machine lines and curl "####" bars; keep the last state of \r-lines.
  function cleanLog(raw) {
    return (raw || "").split("\n").map(function (l) { var p = l.split("\r"); while (p.length && !p[p.length - 1].trim()) p.pop(); return p.pop() || ""; })
      .map(function (l) { return l.replace(/^@@fail\s+/, T("Ошибка: ", "Error: ")).replace(/^@@error\s+/, T("Ошибка: ", "Error: ")); })
      .filter(function (l) { return !/^@@/.test(l) && !/^[#\s]*(\d{1,3}(?:[.,]\d+)?%?)?\s*$/.test(l) && !/^#{3,}/.test(l); }).join("\n");
  }
  // Progress model from pkg / curl / sdkmanager output.
  function progress(j) {
    var raw = j.log || "", r = { pct: -1, phase: "", facts: [] };
    // Each pkg invocation reports its own package list and counters. In
    // particular npm is installed in a second invocation after Node.js.
    // Never combine the first list with Setting up lines from later runs.
    var pkgStage = "";
    if (/install|upgrade/.test(j.op)) {
      var stages = Array.from(raw.matchAll(/^== pkg (?:install|upgrade)\b[^\r\n]*/gm));
      if (stages.length) {
        var latestStage = stages[stages.length - 1];
        pkgStage = latestStage[0].slice(3);
        raw = raw.slice(latestStage.index);
      }
      var lists = Array.from(raw.matchAll(/^The following NEW packages will be installed:\s*$/gm));
      if (lists.length) raw = raw.slice(lists[lists.length - 1].index);
    }
    var mNew = /The following NEW packages will be installed:\n([\s\S]*?)\n(?:Need to get|\S)/.exec(raw);
    var names = mNew ? mNew[1].trim().split(/\s+/) : [];
    var total = names.length;
    var size = (/Need to get ([^\n]+?) of archives/.exec(raw) || [])[1];
    var gets = (raw.match(/^Get:\d+ /gm) || []).length;
    var sets = raw.match(/^Setting up (\S+)/gm) || [];
    var pcts = raw.match(/\d{1,3}(?:[.,]\d+)?%/g) || [];
    var cur = pcts.length ? parseFloat(pcts[pcts.length - 1].replace(",", ".")) : 0;
    if (/install|upgrade/.test(j.op) && total) {
      var dl = Math.max(0, gets - 1) + (gets ? Math.min(1, cur / 100) : 0);
      r.pct = Math.min(99, Math.round((dl / total) * 50 + (sets.length / total) * 50));
      var lastName = sets.length ? sets[sets.length - 1].replace(/^Setting up /, "") : "";
      r.phase = sets.length >= gets && gets
        ? T("Установлено ", "Installed ") + Math.min(sets.length, total) + T(" из ", " of ") + total + (lastName ? " · " + lastName : "")
        : T("Загрузка ", "Downloading ") + Math.min(Math.max(gets, 1), total) + T(" из ", " of ") + total + (cur ? " · " + Math.round(cur) + "%" : "");
      if (pkgStage === "pkg install npm") r.phase = "npm · " + r.phase;
      r.facts.push(T("Пакетов: ", "Packages: ") + total + (size ? T(" · объём ", " · size ") + size : ""));
    } else if (/sdk|ndk|npm|flutter/.test(j.op) && pcts.length) {
      r.pct = Math.min(99, Math.round(cur));
      r.phase = T("Загрузка · ", "Downloading · ") + Math.round(cur) + "%";
    } else if (/^== pkg update/m.test(raw) && !/Reading package lists/.test(raw)) {
      r.phase = T("Загрузка списка пакетов…", "Downloading package list…");
    } else if (/Reading package lists/.test(raw) && !total && j.op === "install") {
      r.phase = T("Подготовка…", "Preparing…");
    }
    var steps = raw.match(/^== .+$/gm);
    if (!r.phase && steps) r.phase = steps[steps.length - 1].slice(3);
    if (/^(sdk|npm)$/.test(j.op) && j.arg) {
      var requested = j.arg.trim().split(/\s+/).filter(Boolean).length;
      if (requested) r.facts.push(T("Компонентов на этом этапе: ", "Components in this stage: ") + requested);
    } else if (/^(ndk|flutter)$/.test(j.op)) {
      r.facts.push(T("Компонентов на этом этапе: 1", "Components in this stage: 1"));
    }
    return r;
  }
  function elapsed(j) {
    if (!j.t0) return "";
    var s = Math.round((Date.now() - j.t0) / 1000);
    return (s >= 60 ? Math.floor(s / 60) + T(" мин ", " min ") : "") + (s % 60) + T(" с", " s");
  }
  var tick = 0;
  function renderLog() {
    if (!root || !root.isConnected) return;
    var panel = root.querySelector(".agy-t-job");
    if (!panel) return;
    var j = job && !QUIET[job.op] ? (hiddenJob === job ? null : job) : lastDone;
    if (!j) { panel.hidden = true; return; }
    panel.hidden = false;
    var checking = !!(job && job.op === "verify" && j === lastDone && j.rc === "0");
    var running = j === job || checking;
    var ok = !running && j.rc === "0";
    panel.className = "agy-t-job" + (running ? " run" : ok ? " ok" : " bad");
    var pr = running ? progress(j) : { pct: ok ? 100 : -1, phase: "", facts: [] };
    tick = (tick + 1) % 4;
    panel.querySelector(".agy-t-jicon").textContent = running ? ["◐", "◓", "◑", "◒"][tick] : ok ? "✓" : "✗";
    panel.querySelector(".agy-t-jlabel").textContent = j.label;
    panel.querySelector(".agy-t-jpct").textContent = running && pr.pct >= 0 ? pr.pct + "%" : "";
    panel.querySelector(".agy-t-jphase").textContent = checking ? T("Проверка компонентов…", "Checking components…") : running ? (pr.phase || T("Выполняется…", "Running…"))
      : ok ? T("Готово", "Done") : T("Ошибка — откройте журнал", "Failed — open the log");
    panel.querySelector(".agy-t-jtime").textContent = running ? elapsed(j) + (queue.filter(function (q) { return !QUIET[q.op]; }).length ? T(" · этапов в очереди: ", " · stages queued: ") + queue.filter(function (q) { return !QUIET[q.op]; }).length : "") : "";
    panel.querySelector(".agy-t-jfacts").textContent = pr.facts.join("  ");
    var bar = panel.querySelector(".agy-t-pbar"), fill = panel.querySelector(".agy-t-pfill");
    bar.hidden = !running && !ok;
    fill.style.width = (pr.pct >= 0 ? Math.max(3, pr.pct) : 3) + "%";
    var text = cleanLog((j === job && batchLog ? batchLog + "\n== " + j.label + "\n" : "") + j.log);
    var lines = text.split("\n").filter(function (l) { return l.trim(); });
    panel.querySelector(".agy-t-jtail").textContent = logOpen ? "" : (lines[lines.length - 1] || "");
    panel.querySelector(".agy-t-jlog").textContent = logOpen ? T("Скрыть журнал", "Hide log") : T("Журнал", "Log");
    var pre = panel.querySelector(".agy-t-log");
    pre.hidden = !logOpen;
    if (logOpen) {
      var stick = pre.scrollTop + pre.clientHeight >= pre.scrollHeight - 20;
      pre.textContent = text.slice(-20000) || T("(пока пусто)", "(empty so far)");
      if (stick) pre.scrollTop = pre.scrollHeight;
    }
  }

  /* AGY-P2-11: локальное уведомление (глобального toast нет в этом бандле) */
  function agyToast11(msg){ try { var d=document.createElement("div"); d.textContent=msg; d.style.cssText="position:fixed;left:12px;right:12px;bottom:24px;z-index:999999;background:#222;color:#fff;padding:12px 14px;border-radius:10px;font-size:14px;line-height:1.4;"; document.body.appendChild(d); setTimeout(function(){ try{d.remove();}catch(e){} },6000); } catch(e){ try{alert(msg);}catch(e2){} } }
  /* AGY-P1-5-SELFTEST: диагностика нативного сохранения файлов */
  function selftestSave15() {
    var txt = "AGY selftest " + new Date().toISOString() + "\n" +
      T("Если вы видите этот файл в Загрузках — нативный экспорт работает.",
        "If you can see this file in Downloads — native export works.") + "\n";
    var blob = new Blob([txt], { type: "text/plain" });
    var fr = new FileReader();
    fr.onload = function () {
      var s = String(fr.result || ""); var i = s.indexOf(",");
      var b64 = i >= 0 ? s.slice(i + 1) : s;
      var a = (window.AndroidBridge && window.AndroidBridge.saveBlob) ? window.AndroidBridge : (window.Android && window.Android.saveBlob ? window.Android : null);
      var tok = window.__AG_NATIVE_BRIDGE_TOKEN__ || (function () { try { return localStorage.getItem("agy_bridge_token") || null; } catch (e) { return null; } })();
      if (!a || !tok) { alert(T("Мост недоступен: saveBlob=", "Bridge unavailable: saveBlob=") + (!!a) + T(", токен=", ", token=") + (!!tok)); return; }
      try {
        a.saveBlob(tok, b64, "agy-selftest.txt", "text/plain");
        alert(T("saveBlob вызван. Файл agy-selftest.txt должен появиться в Загрузках.",
                "saveBlob called. The file agy-selftest.txt should appear in Downloads."));
      } catch (e) { alert(T("Ошибка saveBlob: ", "saveBlob error: ") + e); }
    };
    fr.onerror = function () { alert("FileReader failed"); };
    fr.readAsDataURL(blob);
  }
  function onClick(e) {
    var b = e.target.closest("button,input"); if (!b || b.disabled) return;
    var toggle = b.getAttribute("data-version-toggle");
    if (toggle) {
      var scroller = b.closest('[data-testid="settings-main-scroller"]') || (root && root.parentElement) || document.scrollingElement;
      var beforeTop = scroller ? scroller.scrollTop : 0;
      var beforeY = b.getBoundingClientRect ? b.getBoundingClientRect().top : null;
      versionOpen[toggle] = !versionOpen[toggle];
      render();
      if (scroller) {
        var nextBtn = root && root.querySelector ? root.querySelector('[data-version-toggle="' + toggle.replace(/"/g, '\\"') + '"]') : null;
        if (beforeY !== null && nextBtn && nextBtn.getBoundingClientRect) {
          var afterY = nextBtn.getBoundingClientRect().top;
          scroller.scrollTop = Math.max(0, beforeTop + (afterY - beforeY));
        } else {
          scroller.scrollTop = beforeTop;
        }
        if (nextBtn && typeof nextBtn.focus === "function") {
          try { nextBtn.focus({ preventScroll: true }); } catch (_) {}
        }
      }
      return;
    }
    if (b.matches("input[data-sel]")) {
      var selectedId = b.getAttribute("data-sel");
      var proposed = Object.keys(selected).filter(function(k) { return selected[k] && k !== selectedId; });
      if (b.checked) proposed.push(selectedId);
      var conflict = nodeConflict(proposed);
      if (conflict) { b.checked = false; alert(conflict); return; }
      selected[selectedId] = b.checked; render(); return;
    }
    var act = b.getAttribute("data-act");
    if (act === "tools-menu") openToolsMenu();
    else if (act === "selftest-save") { try { selftestSave15(); } catch (e15) { alert("selftest error: " + e15); } } /* AGY-P1-5-SELFTEST */
    else if (act === "refresh" && !job && !queue.length) {
      health = { result: null };
      refreshStatus(function (res) {
        if (String(res.rc) !== "0") { health.result = healthResult(res); return; }
        checks = {};
        saveCache();
        run("verify", "all", T("Проверка инструментов", "Verifying tools"), function (result) {
          health.result = healthResult(result);
        });
      });
    }
    else if (act === "copy-health" && health && health.result) {
      copyHealthReport(b, health.result);
    }
    else if (b.getAttribute("data-project-pick") && !job && !queue.length) {
      scanProjectPath(b.getAttribute("data-project-pick"));
    }
    else if (act === "project-scan" && !job && !queue.length) {
      var inp = (modal && modal.querySelector ? modal.querySelector("[data-project-path]") : null) ||
        (root && root.querySelector ? root.querySelector("[data-project-path]") : null);
      scanProjectPath(inp ? inp.value : projectPath);
    }
    else if (act === "project-discover" && !job && !queue.length) {
      projectProfile = { loading: true, mode: "discover", result: null, candidates: [] };
      run("project", "discover", T("Поиск проектов", "Finding projects"), function (res) {
        var parsed = parseProjectProfile(res, "");
        if (!parsed.error && !parsed.candidates.length) {
          parsed.error = T("Проекты в стандартных папках не найдены. Укажите путь вручную.", "No projects found in default folders. Enter a path manually.");
        }
        projectProfile = { loading: false, mode: "discover", result: parsed, candidates: parsed.candidates };
        render();
      }, true);
    }
    else if (act === "project-switch-gradle" && !job && !queue.length && projectProfile && projectProfile.result && projectProfile.result.gradle && projectProfile.result.gradle.requested) {
      var gr = projectProfile.result.gradle;
      var grMsg = gr.state === "cached"
        ? T("Переключить активный Gradle на уже установленную версию ", "Switch active Gradle to already installed version ") + gr.requested + "?"
        : T("Скачать и переключить активный Gradle на версию ", "Download and switch active Gradle to version ") + gr.requested + "?";
      confirmAction(grMsg, function () {
        run("gradle", gr.requested, T("Переключение Gradle ", "Switching Gradle ") + gr.requested, function () {
          refreshStatus();
          if (projectPath) scanProjectPath(projectPath);
        });
      });
    }
    else if (act === "project-install-missing" && !job && !queue.length && projectProfile && projectProfile.result) {
      var miss = projectProfile.result.reqs.filter(function (r) { return !r.ok && ITEMS[r.id]; });
      if (miss.length) {
        var missNames = miss.map(function (r) { return r.label; }).join(", ");
        confirmAction(T("Установить недостающие инструменты для проекта: ", "Install missing project tools: ") + missNames + "?", function () {
          installIds(miss.map(function (r) { return r.id; }));
        });
      }
    }
    else if (b.getAttribute("data-bincheck-pick") && !job && !queue.length) {
      var pickFile = b.getAttribute("data-bincheck-pick");
      var prevBinCands = (binCheck && binCheck.candidates) || (binCheck && binCheck.result && binCheck.result.candidates) || [];
      binCheckPath = pickFile;
      store("agyBinCheckPath", pickFile);
      binCheck = { loading: true, result: null, candidates: prevBinCands };
      run("bincheck", pickFile, T("Проверка бинарника", "Inspecting binary"), function (res) {
        var parsed = parseBinCheck(res, pickFile);
        parsed.candidates = prevBinCands;
        binCheck = { loading: false, result: parsed, candidates: prevBinCands };
        render();
      }, true);
    }
    else if (act === "bincheck-discover" && !job && !queue.length) {
      binCheck = { loading: true, result: null, candidates: [] };
      run("bincheck", "discover", T("Поиск файлов", "Finding files"), function (res) {
        var parsed = parseBinCheck(res, "");
        if (!parsed.error && !parsed.candidates.length) {
          parsed.error = T("В Загрузках не найдено бинарников и архивов. Нажмите «Выбрать файл».", "No binaries or archives found in Download. Tap Choose file.");
        }
        binCheck = { loading: false, result: parsed, candidates: parsed.candidates };
        render();
      }, true);
    }
    else if (act === "bincheck-run" && !job && !queue.length) {
      var binInp = (modal && modal.querySelector ? modal.querySelector("[data-bincheck-path]") : null) ||
        (root && root.querySelector ? root.querySelector("[data-bincheck-path]") : null);
      var targetFile = String(binInp ? binInp.value : binCheckPath).trim();
      var prevC = (binCheck && binCheck.candidates) || (binCheck && binCheck.result && binCheck.result.candidates) || [];
      if (!targetFile) {
        binCheck = { loading: false, result: { error: T("Выберите файл или укажите путь.", "Choose a file or enter a path."), candidates: prevC }, candidates: prevC };
        render();
        return;
      }
      binCheckPath = targetFile;
      store("agyBinCheckPath", targetFile);
      binCheck = { loading: true, result: null, candidates: prevC };
      run("bincheck", targetFile, T("Проверка бинарника", "Inspecting binary"), function (res) {
        var parsed = parseBinCheck(res, targetFile);
        parsed.candidates = prevC;
        binCheck = { loading: false, result: parsed, candidates: prevC };
        render();
      }, true);
    }
    else if (act === "cleanws-scan" && !job && !queue.length) {
      wsClean = { loading: true, mode: "scan", result: wsClean && wsClean.result };
      renderDiagModal();
      run("cleanws", "scan", T("Подсчёт кэша", "Scanning workspace cache"), function (res) {
        wsClean = { loading: false, mode: "scan", result: parseCleanWs(res) };
        render();
      }, true);
    }
    else if (act === "cleanws-run" && !job && !queue.length) {
      var curTot = wsClean && wsClean.result ? wsClean.result.total : 0;
      var msgClean = T(
        "Очистить кэш рабочей области (" + formatBytes(curTot) + ")?\nУстановленные пакеты, SDK/NDK, Gradle/AGP и проекты не будут затронуты.",
        "Clean workspace cache (" + formatBytes(curTot) + ")?\nInstalled packages, SDK/NDK, Gradle/AGP, and projects will not be touched."
      );
      var doClean = function () {
        wsClean = { loading: true, mode: "run", result: wsClean && wsClean.result };
        renderDiagModal();
        run("cleanws", "run", T("Очистка кэша", "Cleaning workspace cache"), function (res) {
          wsClean = { loading: false, mode: "run", result: parseCleanWs(res) };
          render();
        }, true);
      };
      if (typeof window.__agyConfirm === "function") window.__agyConfirm(msgClean, doClean);
      else if (confirm(msgClean)) doClean();
    }
    else if (b.getAttribute("data-java-switch") && !job && !queue.length) {
      var jv = b.getAttribute("data-java-switch");
      run("java", jv, T("JDK: переключение на ", "JDK: switching to ") + jv, function () { refreshStatus(); });
    }
    else if (act === "verify-android" && !job && !queue.length) {
      run("verify", "android", T("Проверка Android-цепочки", "Verifying the Android chain"), function () { refreshStatus(); });
    }
    else if (act === "repairbt") { run("repairbt", "", T("Починка build-tools", "Repairing build-tools")); refreshStatus(); }
    else if (act === "selfheal") { run("selfheal", "", T("Починка окружения", "Repairing environment")); refreshStatus(function (res) { if (String(res.rc) === "0") { checks = {}; saveCache(); run("verify", "all", T("Проверка инструментов", "Verifying tools")); } }); }
    /* AGY-P2-11: предпоказ объёма и подтверждение перед pkg upgrade */
    else if (act === "upgrade") {
      var b11 = bridge();
      var doUpgrade = function () { run("upgrade", "", T("Обновление пакетов", "Upgrading packages")); refreshStatus(); };
      if (!b11 || !b11.start) { doUpgrade(); return; }
      var statsId = b11.start("pkgstats", "");
      if (!statsId || /^ERR/.test(statsId)) { doUpgrade(); return; }
      var poll11 = function (tries) {
        var raw = "";
        try { raw = b11.read(statsId) || ""; } catch (_) {}
        var res = {};
        try { res = JSON.parse(raw) || {}; } catch (_) {}
        if (res.rc === undefined || res.rc === "") {
          if (tries > 600) { doUpgrade(); return; }
          setTimeout(function () { poll11(tries + 1); }, 150);
          return;
        }
        var n = parseInt(res.count, 10);
        var mb = Math.round((parseInt(res.bytes, 10) || 0) / 1048576);
        var msg;
        if (res.error || isNaN(n)) {
          msg = T("Обновление пакетов может занять 10+ минут и десятки МБ. Продолжить?", "Upgrading packages may take 10+ minutes and tens of MB. Continue?");
        } else if (n === 0) {
          agyToast11(T("Обновления не требуются: все пакеты актуальны.", "Nothing to upgrade: all packages are up to date."));
          return;
        } else {
          msg = T("Будет обновлено пакетов: ", "Packages to upgrade: ") + n + (mb > 0 ? ("\n" + T("Объём загрузки: ~", "Download size: ~") + mb + T(" МиБ", " MiB")) : "") + "\n\n" + T("Это может занять 10+ минут. Продолжить?", "This may take 10+ minutes. Continue?");
        }
        window.__agyConfirm(msg, doUpgrade);
      };
      poll11(0);
    }
    else if (act === "install-sel") { var ids = Object.keys(selected).filter(function (k) { return selected[k]; }); selected = {}; installIds(ids); }
    else if (act === "index") { run("index", "", T("Загрузка списка пакетов", "Downloading package list")); refreshStatus(); }
    else if (act === "log") { logOpen = !logOpen; renderLog(); }
    else if (act === "copy-log") {
      var shown = job && !QUIET[job.op] ? job : lastDone;
      var txt = shown ? cleanLog(shown.log || "") : "";
      if (!txt) return;
      /* AGY-P2-11: clipboard API first, execCommand fallback */
      var ok11 = function () { b.textContent = T("Скопировано", "Copied"); };
      var fail11 = function () { logOpen = true; renderLog(); alert(T("Не удалось скопировать. Выделите текст журнала вручную.", "Copy failed. Select the log text manually.")); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(ok11, function () {
          var area = document.createElement("textarea"); area.value = txt;
          area.setAttribute("readonly", ""); area.style.position = "fixed"; area.style.left = "-9999px";
          document.body.appendChild(area); area.select();
          var copied = false; try { copied = document.execCommand("copy"); } catch (_) {}
          area.remove();
          if (copied) ok11(); else fail11();
        });
      } else { fail11(); }
    }
    else if (act === "cancel-job") {
      // Closing the panel must not cancel a running operation or its follow-up checks.
      if (job && !QUIET[job.op]) hiddenJob = job;
      else lastDone = null;
      logOpen = false;
      render();
    }
    else if (b.getAttribute("data-preset")) {
      var p = PRESETS.filter(function (x) { return x.id === b.getAttribute("data-preset"); })[0];
      if (p) installIds(p.items.filter(function (id) { return ITEMS[id] && needsPresetInstall(ITEMS[id]); }));
    }
    else if (b.getAttribute("data-in")) installIds([b.getAttribute("data-in")]);
    else if (b.getAttribute("data-rm")) removeId(b.getAttribute("data-rm"));
  }

  var termJobId = null, termTimer = null, modal = null, historyText = "", diagTab = null;
  var scroll21List = [];
  function closeToolsModal() {
    if (modal && modal.__agyUnlockScroll) { try { modal.__agyUnlockScroll(); } catch (_) {} }
    if (modal) modal.remove(); modal = null; diagTab = null;
    if (termTimer) clearTimeout(termTimer); termTimer = null;
    scroll21List.forEach(function (fn) { try { if (fn && fn.__off) fn.__off(); } catch (_) {} });
    scroll21List.length = 0;
  }
  function modalBox(title, body) {
    closeToolsModal();
    modal = document.createElement("div");
    modal.style.cssText = "position:fixed;inset:0;z-index:2147483000;background:transparent;display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box;";
    modal.innerHTML = '<div data-card style="box-sizing:border-box;background:var(--card, #1c1c1e);color:var(--foreground, #eee);border:1px solid var(--agy-glass-border, var(--border, rgba(127,127,127,.3)));border-radius:18px;padding:18px;width:min(100%,560px);max-height:88vh;overflow:hidden;display:flex;flex-direction:column;box-shadow:var(--agy-glass-shadow, 0 16px 40px rgba(0,0,0,.5))"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding-bottom:10px;border-bottom:1px solid var(--border, rgba(127,127,127,.2))"><strong style="font-size:15px;color:var(--foreground,#eee)">' + esc(title) + '</strong><button type="button" data-modal="close" style="background:transparent;border:none;color:var(--muted-foreground,#888);font-size:18px;line-height:1;cursor:pointer;padding:4px 8px;border-radius:6px">✕</button></div>' + body + '</div>';
    document.body.appendChild(modal);
    modal.addEventListener("click", function(e) { if (e.target===modal || e.target.getAttribute("data-modal")==="close") closeToolsModal(); });
    /* AGY-P2-22: пока окно открыто, чат позади не листается вообще */
    var scroller = document.scrollingElement || document.documentElement;
    var lockedTop = scroller.scrollTop;
    var lock = function () { if (scroller.scrollTop !== lockedTop) scroller.scrollTop = lockedTop; };
    scroller.addEventListener("scroll", lock, { passive: true });
    modal.__agyUnlockScroll = function () { try { scroller.removeEventListener("scroll", lock); } catch (_) {} };
    modal.addEventListener("touchmove", function (e) {
      if (e.target.closest && e.target.closest("[data-donation-cards]")) return;
      var pane = e.target.closest && e.target.closest("[data-history],[data-terminal],[data-diag-scroll]");
      if (!pane) e.preventDefault();
    }, { passive: false });
    return modal;
  }

  function pillBadge(text, tone) {
    var styles = {
      ok: "background:rgba(34,197,94,.14);color:#4ade80;border:1px solid rgba(34,197,94,.32)",
      warn: "background:rgba(245,158,11,.14);color:#fbbf24;border:1px solid rgba(245,158,11,.32)",
      bad: "background:rgba(239,68,68,.14);color:#f87171;border:1px solid rgba(239,68,68,.32)",
      info: "background:rgba(59,130,246,.14);color:#60a5fa;border:1px solid rgba(59,130,246,.32)"
    };
    return '<span style="display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:999px;font-size:11.5px;font-weight:500;' + (styles[tone] || styles.info) + '">' + esc(text) + '</span>';
  }

  var MODAL_BTN_PRI = "display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:8px 14px;border-radius:10px;border:none;background:var(--primary,#0b84ff);color:var(--primary-foreground,#fff);font-size:13px;font-weight:600;line-height:1.25;cursor:pointer;white-space:nowrap;";
  var MODAL_BTN_SEC = "display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:8px 12px;border-radius:10px;border:1px solid var(--border,rgba(127,127,127,.28));background:var(--muted,#2a2a2e);color:var(--foreground,#eee);font-size:12.5px;font-weight:500;line-height:1.25;cursor:pointer;white-space:nowrap;";
  var MODAL_BTN_CHIP = "display:inline-flex;align-items:center;gap:4px;padding:5px 10px;border-radius:999px;border:1px solid var(--border,rgba(127,127,127,.28));background:var(--muted,#2a2a2e);color:var(--foreground,#eee);font-size:12px;font-weight:500;line-height:1.2;cursor:pointer;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;";

  function renderHealthCompact(busy) {
    var r = health && health.result;
    var h = '<section data-diag-body style="display:grid;gap:10px">' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">' +
        '<button type="button" style="' + MODAL_BTN_PRI + (busy ? "opacity:.5;cursor:default;" : "") + '" data-act="refresh"' + (busy ? " disabled" : "") + '>' + esc(T("Проверить всё", "Check all")) + '</button>' +
        (r ? '<button type="button" style="' + MODAL_BTN_SEC + '" data-act="copy-health">' + esc(T("Скопировать отчёт", "Copy report")) + '</button>' : '') +
      '</div>';
    if (!health) {
      h += '<div class="agy-t-sub" role="status" style="margin:0;padding:10px 12px;border-radius:10px;font-size:12.5px;background:var(--muted,#2a2a2e);border:1px solid var(--border,rgba(127,127,127,.2))">' +
        esc(T("Проверка ещё не запускалась.", "No check has been run yet.")) + '</div>';
    } else if (!r) {
      h += '<div class="agy-t-sub" role="status" style="margin:0;padding:10px 12px;border-radius:10px;font-size:12.5px;background:rgba(59,130,246,.1);border:1px solid rgba(59,130,246,.28)">' +
        esc(T("Проверка выполняется…", "Checking…")) + '</div>';
    } else {
      h += '<div role="status" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">' +
        pillBadge("✓ " + T("Успешно: ", "Passed: ") + r.passed, "ok") +
        pillBadge("✗ " + T("Ошибок: ", "Failed: ") + r.failed, r.failed ? "bad" : "ok") +
        (!r.complete ? pillBadge(T("Проверка не завершена", "Check did not complete"), "warn") : "") +
        '<span style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)">' + esc(healthSummary(r)) + '</span>' +
      '</div>' +
      '<div class="agy-t-sub" role="status" data-health-copy-status style="margin:0;font-size:12px"></div>' +
      '<textarea data-health-copy-text hidden readonly rows="6" style="width:100%;box-sizing:border-box;font-size:11.5px;border-radius:8px;padding:8px;background:var(--muted,#2a2a2e);color:inherit;border:1px solid var(--border,rgba(127,127,127,.25));user-select:text;-webkit-user-select:text" aria-label="' +
      esc(T("Отчёт о здоровье окружения", "Environment health report")) + '"></textarea>';
      if (r.rows.length) {
        var sorted = r.rows.slice().sort(function (a, b) { return (a.ok === b.ok) ? 0 : (a.ok ? 1 : -1); });
        h += '<details' + (r.failed ? ' open' : '') + ' style="border-radius:10px;padding:8px 10px;background:var(--muted,#2a2a2e);border:1px solid var(--border,rgba(127,127,127,.2))"><summary style="font-size:12.5px;font-weight:500;cursor:pointer">' +
          esc(T("Результаты по инструментам (", "Results by tool (") + sorted.length + ")") + '</summary>' +
          '<div style="display:grid;gap:4px;margin-top:8px;font-size:12px">' +
          sorted.map(function (row) {
            var color = row.ok ? "#4ade80" : "#f87171";
            return '<div style="display:flex;gap:6px;align-items:baseline;overflow-wrap:anywhere"><span style="color:' + color + ';font-weight:700">' + (row.ok ? "✓" : "✗") + '</span><span><strong>' + esc(row.name) + '</strong>' + (!row.ok && row.text ? ': <span style="opacity:.85">' + esc(row.text) + '</span>' : '') + '</span></div>';
          }).join("") + '</div></details>';
      }
    }
    return h + '</section>';
  }

  function renderProjectCompact(busy) {
    var pr = projectProfile && projectProfile.result;
    var cands = (pr && pr.candidates && pr.candidates.length) ? pr.candidates : ((projectProfile && projectProfile.candidates) || []);
    var h = '<section data-diag-body style="display:grid;gap:10px">' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px">' +
        '<button type="button" style="' + MODAL_BTN_PRI + (busy ? "opacity:.5;cursor:default;" : "") + '" data-act="project-discover"' + (busy ? " disabled" : "") + '>📂 ' + esc(T("Найти проекты", "Find projects")) + '</button>' +
        '<button type="button" style="' + MODAL_BTN_SEC + (busy ? "opacity:.5;cursor:default;" : "") + '" data-act="project-scan"' + (busy ? " disabled" : "") + '>' + esc(T("Проверить путь", "Inspect path")) + '</button>' +
      '</div>' +
      '<input id="agy-project-path" type="text" data-project-path value="' + esc(projectPath) + '" placeholder="/storage/emulated/0/..." aria-label="' + esc(T("Папка проекта", "Project folder")) + '" style="width:100%;box-sizing:border-box;padding:8px 10px;border-radius:10px;border:1px solid var(--border,rgba(127,127,127,.28));background:var(--background,rgba(0,0,0,.15));color:inherit;font-size:12px">';
    if (cands.length) {
      h += '<div style="display:flex;flex-wrap:wrap;gap:6px">' + cands.map(function (cp) {
        var shortName = cp.split("/").filter(Boolean).pop() || cp;
        return '<button type="button" style="' + MODAL_BTN_CHIP + (busy ? "opacity:.5;cursor:default;" : "") + '" data-project-pick="' + esc(cp) + '"' + (busy ? " disabled" : "") + '>📁 ' + esc(shortName) + '</button>';
      }).join("") + '</div>';
    }
    if (projectProfile && projectProfile.loading) {
      h += '<div class="agy-t-sub" role="status" style="margin:0;padding:10px 12px;border-radius:10px;font-size:12.5px;background:rgba(59,130,246,.1);border:1px solid rgba(59,130,246,.28)">' + esc(T("Анализ проекта…", "Inspecting project…")) + '</div>';
    } else if (pr && pr.error) {
      h += '<div role="status" style="padding:10px 12px;border-radius:10px;font-size:12.5px;background:rgba(239,68,68,.12);color:#f87171;border:1px solid rgba(239,68,68,.3)">' + esc(T("Ошибка: ", "Error: ") + pr.error) + '</div>';
    } else if (pr && pr.types && pr.types.length) {
      var missingIds = pr.reqs.filter(function (r) { return !r.ok && ITEMS[r.id]; }).map(function (r) { return r.id; });
      h += '<div style="display:grid;gap:8px;padding:10px 12px;border-radius:12px;background:var(--muted,#2a2a2e);border:1px solid var(--border,rgba(127,127,127,.2))">' +
        '<div role="status" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center"><span style="font-size:12px;opacity:.75">' + esc(T("Профиль:", "Profile:")) + '</span>' +
        '<span style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)">' + esc(T("Профиль: ", "Profile: ") + pr.types.map(projectTypeLabel).join(", ")) + '</span>' +
        pr.types.map(function (t) { return pillBadge(projectTypeLabel(t), "info"); }).join("") + '</div>';
      if (pr.reqs.length) {
        h += '<div style="display:flex;flex-wrap:wrap;gap:5px">' + pr.reqs.map(function (r) {
          return pillBadge((r.ok ? "✓ " : "✗ ") + r.label, r.ok ? "ok" : "bad");
        }).join("") + '</div>';
      }
      if (pr.gradle && pr.gradle.requested) {
        var g = pr.gradle;
        var srcLabel = g.source === "toolchain" ? ".agy-toolchain" : "gradle-wrapper.properties";
        if (g.state === "ok") {
          h += '<div style="font-size:12px;color:#4ade80">✓ ' + esc("Gradle " + g.requested + " (" + srcLabel + ") — " + T("совпадает", "active")) + '</div>';
        } else {
          h += '<div style="font-size:12px;padding:8px 10px;border-radius:8px;background:rgba(245,158,11,.1);border:1px solid rgba(245,158,11,.28);display:grid;gap:8px">' +
            '<div>' + esc(T("Проект требует Gradle ", "Project requires Gradle ") + g.requested + " (" + srcLabel + ")" + (g.active ? " · " + T("сейчас ", "active ") + g.active : "")) + '</div>' +
            '<div><button type="button" style="' + MODAL_BTN_PRI + (busy ? "opacity:.5;cursor:default;" : "") + '" data-act="project-switch-gradle"' + (busy ? " disabled" : "") + '>' +
            esc((g.state === "cached" ? T("Переключить на Gradle ", "Switch to Gradle ") : T("Установить Gradle ", "Install Gradle ")) + g.requested) + '</button></div></div>';
        }
      }
      if (pr.notes && pr.notes.indexOf("noexec") >= 0) {
        h += '<div style="font-size:11.5px;opacity:.8">⚠ ' + esc(T("Общая память (noexec): запускайте скрипты через bash/python и gradle вместо ./gradlew.", "Shared storage (noexec): run scripts via bash/python and gradle instead of ./gradlew.")) + '</div>';
      }
      if (missingIds.length) {
        h += '<div><button type="button" style="' + MODAL_BTN_PRI + (busy ? "opacity:.5;cursor:default;" : "") + '" data-act="project-install-missing"' + (busy ? " disabled" : "") + '>' +
          esc(T("Установить недостающие (", "Install missing (") + missingIds.length + ")") + '</button></div>';
      }
      h += '</div>';
    }
    return h + '</section>';
  }

  function renderBinCheckCompact(busy) {
    var bc = binCheck && binCheck.result;
    var cands = (bc && bc.candidates && bc.candidates.length) ? bc.candidates : ((binCheck && binCheck.candidates) || []);
    var h = '<section data-diag-body style="display:grid;gap:10px">' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">' +
        '<label for="agy-bincheck-file" style="' + MODAL_BTN_PRI + '">📂 ' + esc(T("Выбрать файл", "Choose file")) + '</label>' +
        '<input id="agy-bincheck-file" type="file" data-bincheck-file style="position:absolute;width:1px;height:1px;opacity:0;pointer-events:none">' +
        '<button type="button" style="' + MODAL_BTN_SEC + (busy ? "opacity:.5;cursor:default;" : "") + '" data-act="bincheck-discover"' + (busy ? " disabled" : "") + '>' + esc(T("Из Загрузок", "From Download")) + '</button>' +
      '</div>';
    if (cands.length) {
      h += '<div style="display:flex;flex-wrap:wrap;gap:6px">' + cands.map(function (fp) {
        var shortName = fp.split("/").filter(Boolean).pop() || fp;
        return '<button type="button" style="' + MODAL_BTN_CHIP + (busy ? "opacity:.5;cursor:default;" : "") + '" data-bincheck-pick="' + esc(fp) + '"' + (busy ? " disabled" : "") + '>' + esc(shortName) + '</button>';
      }).join("") + '</div>';
    }
    h += '<details style="font-size:12px"><summary style="cursor:pointer;opacity:.75">' + esc(T("Указать путь вручную", "Enter path manually")) + '</summary>' +
      '<div style="display:flex;gap:6px;margin-top:8px">' +
        '<input id="agy-bincheck-path" type="text" data-bincheck-path value="' + esc(binCheckPath) + '" placeholder="/storage/emulated/0/Download/tool" aria-label="' + esc(T("Путь к файлу", "File path")) + '" style="flex:1;min-width:0;box-sizing:border-box;padding:7px 9px;border-radius:8px;border:1px solid var(--border,rgba(127,127,127,.28));background:var(--background,rgba(0,0,0,.15));color:inherit;font-size:12px">' +
        '<button type="button" style="' + MODAL_BTN_SEC + (busy ? "opacity:.5;cursor:default;" : "") + '" data-act="bincheck-run"' + (busy ? " disabled" : "") + '>' + esc(T("Проверить", "Inspect")) + '</button>' +
      '</div></details>';
    if (binCheck && binCheck.loading) {
      h += '<div class="agy-t-sub" role="status" style="margin:0;padding:10px 12px;border-radius:10px;font-size:12.5px;background:rgba(59,130,246,.1);border:1px solid rgba(59,130,246,.28)">' + esc(T("Читаю заголовки файла…", "Reading file headers…")) + '</div>';
    } else if (bc && bc.error) {
      h += '<div role="status" style="padding:10px 12px;border-radius:10px;font-size:12.5px;background:rgba(239,68,68,.12);color:#f87171;border:1px solid rgba(239,68,68,.3)">' + esc(T("Ошибка: ", "Error: ") + bc.error) + '</div>';
    } else if (bc && bc.verdict) {
      var tone = bc.verdict === "ok" ? "ok" : bc.verdict === "warn" ? "warn" : "bad";
      var vLabel = bc.verdict === "ok" ? T("Совместим", "Compatible") :
        bc.verdict === "warn" ? T("Есть ограничения", "Needs adjustment") :
        T("Несовместим", "Incompatible");
      var noexecTxt = bc.noexec === null ? T("общая память (осторожно)", "shared storage") : (bc.noexec ? T("да", "yes") : T("нет", "no"));
      var execTxt = bc.exec === null ? "-" : (bc.exec ? T("да", "yes") : T("нет", "no"));
      h += '<div style="display:grid;gap:8px;padding:10px 12px;border-radius:12px;background:var(--muted,#2a2a2e);border:1px solid var(--border,rgba(127,127,127,.2))">' +
        '<div role="status" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">' + pillBadge(vLabel, tone) +
        (bc.path ? '<span style="font-size:11.5px;opacity:.75;overflow-wrap:anywhere">' + esc(bc.path.split("/").pop()) + '</span>' : '') + '</div>' +
        '<div style="font-size:12px;line-height:1.4">' + esc(bc.reason) + '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;font-size:11.5px">' +
          '<div style="padding:6px 8px;border-radius:8px;background:var(--background,rgba(0,0,0,.15))"><div style="opacity:.6">' + esc(T("Формат", "Format")) + '</div><div><strong>' + esc(bc.kind || "-") + '</strong></div></div>' +
          '<div style="padding:6px 8px;border-radius:8px;background:var(--background,rgba(0,0,0,.15))"><div style="opacity:.6">' + esc(T("Архитектура", "Architecture")) + '</div><div><strong>' + esc(bc.arch || "-") + '</strong></div></div>' +
          '<div style="padding:6px 8px;border-radius:8px;background:var(--background,rgba(0,0,0,.15));grid-column:span 2;overflow-wrap:anywhere"><div style="opacity:.6">' + esc(T("Загрузчик", "Loader")) + '</div><div><strong>' + esc(bc.loader || "-") + '</strong></div></div>' +
          '<div style="padding:6px 8px;border-radius:8px;background:var(--background,rgba(0,0,0,.15));grid-column:span 2"><div style="opacity:.6">noexec · +x</div><div><strong>' + esc("noexec: " + noexecTxt + " · +x: " + execTxt) + '</strong></div></div>' +
        '</div>' +
      '</div>';
    }
    return h + '</section>';
  }

  function cleanWsCatLabel(id) {
    var map = {
      npm: T("Кэш npm (_cacache, _npx, _logs)", "npm cache (_cacache, _npx, _logs)"),
      pip: T("Кэш pip и jadx", "pip & jadx cache"),
      tmp: T("Временные файлы (tmp / cache)", "Temp files (tmp / cache)"),
      jobs: T("Старые журналы задач (agy-tools)", "Old task logs (agy-tools)"),
      pkg: T("Скачанные архивы пакетов (.deb)", "Downloaded package archives (.deb)")
    };
    return map[id] || id;
  }

  function renderCleanWsCompact(busy) {
    var res = wsClean && wsClean.result;
    var loading = wsClean && wsClean.loading;
    var hasCache = res && res.total > 0;
    var h = '<section data-diag-body style="display:grid;gap:10px">' +
      '<div style="font-size:12px;line-height:1.45;opacity:.85">' +
        esc(T("Удаляет только временные файлы и кэш. Установленные пакеты, SDK/NDK, кэш Gradle/AGP, проекты и настройки не затрагиваются.", "Removes only temporary files and caches. Installed packages, SDK/NDK, Gradle/AGP caches, projects, and settings are never touched.")) +
      '</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">' +
        '<button type="button" style="' + MODAL_BTN_PRI + ((busy || !hasCache) ? "opacity:.5;cursor:default;" : "") + '" data-act="cleanws-run"' + ((busy || !hasCache) ? " disabled" : "") + '>🧹 ' + esc(T("Очистить кэш", "Clean cache")) + (hasCache ? ' (' + esc(formatBytes(res.total)) + ')' : '') + '</button>' +
        '<button type="button" style="' + MODAL_BTN_SEC + (busy ? "opacity:.5;cursor:default;" : "") + '" data-act="cleanws-scan"' + (busy ? " disabled" : "") + '>' + esc(T("Обновить", "Refresh")) + '</button>' +
      '</div>';
    if (loading) {
      h += '<div class="agy-t-sub" role="status" style="margin:0;padding:10px 12px;border-radius:10px;font-size:12.5px;background:rgba(59,130,246,.1);border:1px solid rgba(59,130,246,.28)">' +
        esc(wsClean.mode === "run" ? T("Очищаю кэш рабочей области…", "Cleaning workspace cache…") : T("Подсчитываю размер кэша…", "Scanning cache size…")) + '</div>';
    } else if (res && res.error) {
      h += '<div role="status" style="padding:10px 12px;border-radius:10px;font-size:12.5px;background:rgba(239,68,68,.12);color:#f87171;border:1px solid rgba(239,68,68,.3)">' + esc(T("Ошибка: ", "Error: ") + res.error) + '</div>';
    } else if (res) {
      if (res.freed !== null) {
        h += '<div role="status" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">' +
          pillBadge("✓ " + T("Освобождено: ", "Freed: ") + formatBytes(res.freed), "ok") + '</div>';
      }
      h += '<div style="display:grid;gap:6px;padding:10px 12px;border-radius:12px;background:var(--muted,#2a2a2e);border:1px solid var(--border,rgba(127,127,127,.2))">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;font-size:12.5px;padding-bottom:6px;border-bottom:1px solid var(--border,rgba(127,127,127,.18))">' +
          '<span>' + esc(T("Всего к очистке", "Total reclaimable")) + '</span>' +
          '<strong>' + esc(formatBytes(res.total)) + '</strong>' +
        '</div>' +
        res.items.map(function (it) {
          return '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px">' +
            '<span style="opacity:.85">' + esc(cleanWsCatLabel(it.id)) + (it.count ? ' <span style="opacity:.6">(' + it.count + ')</span>' : '') + '</span>' +
            '<strong style="white-space:nowrap">' + esc(formatBytes(it.bytes)) + '</strong>' +
          '</div>';
        }).join("") +
      '</div>';
    }
    return h + '</section>';
  }

  function renderDiagModal() {
    if (!modal || !diagTab) return;
    var host = modal.querySelector ? modal.querySelector("[data-diag-scroll]") : null;
    if (!host) return;
    var busy = !!job || queue.length > 0;
    if (diagTab === "health") host.innerHTML = renderHealthCompact(busy);
    else if (diagTab === "project") host.innerHTML = renderProjectCompact(busy);
    else if (diagTab === "bincheck") host.innerHTML = renderBinCheckCompact(busy);
    else if (diagTab === "cleanws") host.innerHTML = renderCleanWsCompact(busy);
  }

  function openDiagModal(tab) {
    var which = tab || "health";
    var titles = {
      health: T("🩺 Здоровье окружения", "🩺 Environment health"),
      project: T("📁 Профили проектов", "📁 Project profiles"),
      bincheck: T("🔍 Проверка бинарника", "🔍 Binary check"),
      cleanws: T("🧹 Очистка рабочей области", "🧹 Clean workspace cache")
    };
    var m = modalBox(titles[which] || T("Диагностика", "Diagnostics"),
      '<div data-diag-scroll style="overflow:auto;max-height:68vh;margin-top:12px;padding-right:2px"></div>'
    );
    diagTab = which;
    m.addEventListener("click", function (e) {
      var btn = e.target && e.target.closest ? e.target.closest("button[data-act],button[data-project-pick],button[data-bincheck-pick]") : null;
      if (btn) onClick(e);
    });
    m.addEventListener("change", function (e) {
      var fi = e.target && e.target.matches && e.target.matches("[data-bincheck-file]") ? e.target : null;
      if (!fi || !fi.files || !fi.files[0]) return;
      var file = fi.files[0];
      var prevC = (binCheck && binCheck.candidates) || (binCheck && binCheck.result && binCheck.result.candidates) || [];
      binCheck = { loading: true, result: null, candidates: prevC };
      renderDiagModal();
      var slice = file.slice(0, 65536);
      var finishBuf = function (buf) {
        var parsed = inspectBinaryBuffer(buf, file.name);
        parsed.candidates = prevC;
        binCheck = { loading: false, result: parsed, candidates: prevC };
        renderDiagModal();
      };
      if (typeof slice.arrayBuffer === "function") {
        slice.arrayBuffer().then(finishBuf, function () {
          binCheck = { loading: false, result: { error: T("Не удалось прочитать выбранный файл.", "Could not read selected file."), candidates: prevC }, candidates: prevC };
          renderDiagModal();
        });
      } else if (typeof FileReader !== "undefined") {
        var fr = new FileReader();
        fr.onload = function () { finishBuf(fr.result); };
        fr.onerror = function () {
          binCheck = { loading: false, result: { error: T("Не удалось прочитать выбранный файл.", "Could not read selected file."), candidates: prevC }, candidates: prevC };
          renderDiagModal();
        };
        fr.readAsArrayBuffer(slice);
      }
    });
    renderDiagModal();
    if (which === "cleanws" && !job && !queue.length) {
      wsClean = { loading: true, mode: "scan", result: wsClean && wsClean.result };
      renderDiagModal();
      run("cleanws", "scan", T("Подсчёт кэша", "Scanning workspace cache"), function (res) {
        wsClean = { loading: false, mode: "scan", result: parseCleanWs(res) };
        render();
      }, true);
    }
  }

  function openToolsMenu() {
    function menuRow(id, icon, tint, title, sub) {
      return '<button type="button" data-modal="' + id + '" style="display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:10px 12px;border-radius:12px;background:var(--muted,#2a2a2e);color:var(--foreground,#eee);border:1px solid var(--border,rgba(127,127,127,.22));cursor:pointer">' +
        '<span style="width:34px;height:34px;border-radius:10px;display:inline-flex;align-items:center;justify-content:center;font-size:17px;flex:none;background:' + tint + '">' + icon + '</span>' +
        '<span style="display:grid;gap:2px;min-width:0"><span style="font-size:13.5px;font-weight:600;line-height:1.2">' + esc(title) + '</span>' +
        '<span style="font-size:11.5px;opacity:.7;line-height:1.25">' + esc(sub) + '</span></span></button>';
    }
    var m = modalBox(T("Инструменты", "Tools"),
      '<div style="display:grid;gap:8px;margin-top:12px">' +
        '<div style="font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;opacity:.6;padding:0 2px">' + esc(T("Диагностика", "Diagnostics")) + '</div>' +
        menuRow("health", "🩺", "rgba(34,197,94,.16)", T("Здоровье окружения", "Environment health"), T("Проверка всех инструментов и отчёт", "Verify all tools and copy report")) +
        menuRow("project", "📁", "rgba(59,130,246,.16)", T("Профили проектов", "Project profiles"), T("Android / Node.js / Python и пины Gradle", "Android / Node.js / Python & Gradle pins")) +
        menuRow("bincheck", "🔍", "rgba(245,158,11,.16)", T("Проверка бинарника", "Binary check"), T("Архитектура, загрузчик и noexec без запуска", "Arch, loader & noexec without executing")) +
        '<div style="font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;opacity:.6;padding:6px 2px 0">' + esc(T("Утилиты", "Utilities")) + '</div>' +
        menuRow("cleanws", "🧹", "rgba(20,184,166,.16)", T("Очистка рабочей области", "Clean workspace cache"), T("Кэш npm, pip, tmp и старые логи без удаления пакетов", "npm, pip, tmp cache & old logs without removing packages")) +
        menuRow("history", "📜", "rgba(168,85,247,.16)", T("История ошибок", "Error history"), T("Журнал прошлых сбоев", "Previous failure logs")) +
        menuRow("terminal", "💻", "rgba(100,116,139,.2)", T("Консоль приложения", "App console"), T("Прямой shell в окружении", "Direct shell in app environment")) +
      '</div>');
    m.querySelector('[data-modal="health"]').onclick = function () { openDiagModal("health"); };
    m.querySelector('[data-modal="project"]').onclick = function () { openDiagModal("project"); };
    m.querySelector('[data-modal="bincheck"]').onclick = function () { openDiagModal("bincheck"); };
    var btnClean = m.querySelector('[data-modal="cleanws"]');
    if (btnClean) btnClean.onclick = function () { openDiagModal("cleanws"); };
    m.querySelector('[data-modal="history"]').onclick = openErrorHistory;
    m.querySelector('[data-modal="terminal"]').onclick = openToolsTerminal;
  }
  function pollAux(id, done, tries) {
    if (!modal) return;
    var b=bridge(), r={};
    try { r=JSON.parse(b.read(id)||"{}"); } catch (_) {}
    if (r.rc!==undefined && r.rc!=="") { done(r); return; }
    if (tries>600) { done({rc:"1",log:"Timeout"}); return; }
    setTimeout(function(){pollAux(id,done,tries+1);},150);
  }
  /* AGY-BACKUP: poll without modal dependency, no artificial timeout */
  function pollStandalone(id, done, tries) {
    var b = bridge();
    if (!b) { done({rc:"1",log:"Bridge unavailable"}); return; }
    var r = {};
    try { r = JSON.parse(b.read(id) || "{}"); } catch (_) {}
    if (r.rc !== undefined && r.rc !== "") { done(r); return; }
    if (tries > 20000) { done({rc:"1",log:"Timeout after 50 min"}); return; }
    setTimeout(function () { pollStandalone(id, done, tries + 1); }, 250);
  }
  function copyHealthReport(button, result) {
    var panel = button && typeof button.closest === "function" ? button.closest("section") : null;
    var status = panel && panel.querySelector ? panel.querySelector("[data-health-copy-status]") : null;
    var report = panel && panel.querySelector ? panel.querySelector("[data-health-copy-text]") : null;
    var text = [T("Здоровье окружения", "Environment health"), healthSummary(result)].concat(
      result.rows.map(function (row) { return (row.ok ? "OK" : "FAIL") + " " + row.name; })
    ).join("\n");
    copyText(text, function (ok) {
      if (panel && !panel.isConnected) return;
      if (report) report.hidden = ok;
      if (status) {
        status.textContent = ok ? T("Отчёт скопирован", "Report copied") :
          T("Не удалось скопировать автоматически. Удерживайте выделенный текст и выберите «Копировать».",
            "Automatic copy failed. Long-press the selected text and choose Copy.");
      }
      if (!ok && report) {
        report.value = text;
        if (report.focus) report.focus();
        if (report.select) report.select();
      }
    });
  }

  /* AGY-P2-18: clipboard API first (execCommand мёртв в Android WebView) */
  function copyText(txt, done) {
    var finish = done || function (ok) {
      if (!ok) alert(T("Не удалось скопировать; выделите текст вручную.", "Copy failed; select the text manually."));
    };
    function legacyCopy() {
      var a = document.createElement("textarea");
      a.value = txt;
      a.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
      a.readOnly = true;
      document.body.appendChild(a);
      var ok = false;
      var previous = document.activeElement;
      try {
        if (a.focus) a.focus({ preventScroll: true });
        if (a.select) a.select();
        ok = document.execCommand("copy");
      } catch (_) {} finally {
        if (a.remove) a.remove();
        if (previous && previous.isConnected && previous.focus) previous.focus({ preventScroll: true });
      }
      finish(!!ok);
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(function () { finish(true); }, legacyCopy);
        return;
      }
    } catch (_) {}
    legacyCopy();
  }

  /* AGY-P2-21: видимый ползунок внутри окна (Android WebView не рисует ::-webkit-scrollbar) */
  function attachScroll21(wrap, pane) {
    if (!wrap || !pane) return function(){};
    var sb = document.createElement("div");
    sb.setAttribute("data-sb", "");
    sb.style.cssText = "position:absolute;top:6px;right:2px;bottom:6px;width:18px;border-radius:10px;"
      + "background:rgba(255,255,255,.06);opacity:0;transition:opacity .15s;touch-action:none;user-select:none;z-index:3";
    var thumb = document.createElement("div");
    thumb.style.cssText = "position:absolute;left:4px;width:10px;border-radius:6px;background:#9a9aa0;"
      + "min-height:28px;opacity:.92;touch-action:none;user-select:none";
    sb.appendChild(thumb);
    wrap.appendChild(sb);
    function sync() {
      var ch = pane.clientHeight, sh = pane.scrollHeight;
      if (sh <= ch + 6) { sb.style.opacity = "0"; sb.style.pointerEvents = "none"; return; }
      sb.style.opacity = "1"; sb.style.pointerEvents = "auto";
      var th = Math.max(28, Math.round((ch / sh) * sb.clientHeight));
      thumb.style.height = th + "px";
      var track = sb.clientHeight - th;
      var max = sh - ch;
      thumb.style.top = (max > 0 ? Math.round((pane.scrollTop / max) * track) : 0) + "px";
    }
    pane.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync);
    var dragging = false, startY = 0, startTop = 0;
    thumb.addEventListener("pointerdown", function (e) {
      dragging = true; startY = e.clientY; startTop = parseFloat(thumb.style.top) || 0;
      e.preventDefault(); e.stopPropagation();
      try { thumb.setPointerCapture(e.pointerId); } catch (_) {}
    });
    thumb.addEventListener("pointermove", function (e) {
      if (!dragging) return;
      var th = thumb.offsetHeight;
      var track = sb.clientHeight - th;
      if (track <= 0) return;
      var top = Math.min(track, Math.max(0, startTop + (e.clientY - startY)));
      pane.scrollTop = (top / track) * (pane.scrollHeight - pane.clientHeight);
    });
    thumb.addEventListener("pointerup", function () { dragging = false; });
    thumb.addEventListener("pointercancel", function () { dragging = false; });
    sb.addEventListener("click", function (e) {
      if (e.target !== sb) return;
      var r = sb.getBoundingClientRect();
      var y = e.clientY - r.top;
      pane.scrollTop = (y / sb.clientHeight) * (pane.scrollHeight - pane.clientHeight) - pane.clientHeight / 2;
      sync();
    });
    sync.__off = function () {
      try { window.removeEventListener("resize", sync); } catch (_) {}
    };
    scroll21List.push(sync);
    requestAnimationFrame(sync);
    setTimeout(sync, 80);
    setTimeout(sync, 400);
    return sync;
  }

  function openErrorHistory() {
    /* AGY-P2-20: тулбар истории ошибок + своя прокрутка, не терминал проекта */
    var m=modalBox(T("История ошибок", "Error history"),
      '<div data-toolbar style="display:flex;gap:8px;align-items:center;margin:12px 0 8px"></div>' +
      '<div data-pane style="position:relative;flex:1 1 auto;min-height:200px">' +
      '<pre data-history style="position:absolute;inset:0;white-space:pre-wrap;overflow-wrap:anywhere;overflow-y:scroll;overflow-x:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;background:var(--muted, #101012);color:var(--foreground, #eee);border:1px solid var(--border, rgba(127,127,127,.25));padding:10px 18px 10px 10px;margin:0;border-radius:10px;font-family:monospace;font-size:12px"></pre></div>');
    var bar=m.querySelector('[data-toolbar]');
    function toolBtn(label, title) {
      var b=document.createElement("button");
      b.type="button"; b.textContent=label; b.title=title;
      b.style.cssText="background:var(--muted, #2a2a2e);color:var(--foreground, #eee);border:1px solid var(--border, rgba(127,127,127,.3));border-radius:8px;padding:6px 12px;font-size:13px;cursor:pointer";
      bar.appendChild(b); return b;
    }
    var btnCopy=toolBtn("⧉  " + T("Копировать всё", "Copy all"), T("Копировать всё", "Copy all"));
    var btnClear=toolBtn("⌫  " + T("Очистить", "Clear"), T("Очистить журнал ошибок", "Clear error log"));
    var output=m.querySelector('[data-history]'), decoder=new TextDecoder(), bytes=[]; historyText="";
    var syncH=attachScroll21(m.querySelector('[data-pane]'), output);
    output.textContent=T("Загрузка истории…", "Loading history…");
    btnCopy.onclick=function(){ copyText(historyText); btnCopy.textContent="✓  " + T("Скопировано", "Copied"); setTimeout(function(){ btnCopy.textContent="⧉  " + T("Копировать всё", "Copy all"); }, 1200); };
    btnClear.onclick=function(){
      window.__agyConfirm(T("Очистить журнал ошибок?", "Clear the error log?"), function () {
        var id=bridge().start("histclear","");
        if (!id || /^ERR/.test(id)) { alert(String(id)); return; }
        pollAux(id, function(){ historyText=""; output.textContent=T("Ошибок пока нет.","No errors yet."); }, 0);
      }, T("Очистка журнала", "Clear Log"));
    };
    var userMoved=false, ignoreScroll=0;
    output.addEventListener("scroll", function(){ if (!ignoreScroll) userMoved=true; }, {passive:true});
    function placeScroll(top) {
      ignoreScroll++;
      output.scrollTop=top;
      setTimeout(function(){ ignoreScroll=Math.max(0, ignoreScroll-1); }, 60);
    }
    function load(offset) {
      if (modal!==m) return;
      var id=bridge().start("histread",String(offset));
      if (!id || /^ERR/.test(id)) { output.textContent=T("Не удалось открыть историю: ","Cannot open history: ")+id; return; }
      pollAux(id,function(r){
        if (modal!==m) return;
        var match=/@@HISTORY (\d+) (\d+) ?([A-Za-z0-9+/=]*)/.exec(r.log||"");
        if (String(r.rc)!=="0" || !match) {output.textContent=T("Ошибка чтения: ","Read error: ")+(r.log||"");return;}
        var raw=atob(match[3]||""), part=new Uint8Array(raw.length); for(var i=0;i<raw.length;i++)part[i]=raw.charCodeAt(i);
        var keep=output.scrollTop, atBottom=keep+output.clientHeight>=output.scrollHeight-24;
        historyText+=decoder.decode(part,{stream:Number(match[1])<Number(match[2])});
        output.textContent=historyText || T("Ошибок пока нет.","No errors yet.");
        if (!userMoved) placeScroll(0);
        else if (atBottom) placeScroll(output.scrollHeight);
        else placeScroll(keep);
        if (typeof syncH === "function") syncH();
        if (Number(match[1])<Number(match[2]) && Number(match[1])>offset) setTimeout(function(){load(Number(match[1]));},80);
      },0);
    }
    if (!bridge()) {output.textContent=T("Мост недоступен.","Bridge unavailable.");return;} load(0);
  }
  function openToolsTerminal() {
    /* AGY-P2-20: консоль снятия логов приложения. Каждая команда — отдельный запуск,
       не PTY открытой сессии/проекта (тот FIFO умирал и ввод падал с ENXIO). */
    var m=modalBox(T("Консоль приложения", "App console"),
      '<div data-toolbar style="display:flex;gap:8px;align-items:center;margin:10px 0 8px"></div>' +
      '<div data-pane style="position:relative;flex:1 1 auto;min-height:200px">' +
      '<pre data-terminal style="position:absolute;inset:0;white-space:pre-wrap;overflow-wrap:anywhere;overflow-y:scroll;overflow-x:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;background:var(--muted, #101012);color:var(--foreground, #eee);border:1px solid var(--border, rgba(127,127,127,.25));padding:10px 18px 10px 10px;margin:0;border-radius:10px;font-family:monospace;font-size:12px"></pre></div>' +
      '<div style="display:flex;gap:8px;margin-top:8px"><input data-command style="flex:1;min-width:0;background:var(--card, #101012);color:var(--foreground, #eee);border:1px solid var(--border, rgba(127,127,127,.3));border-radius:8px;padding:8px 12px" placeholder="' + esc(T("Команда для логов приложения", "Command for app logs")) + '">' +
      '<button type="button" data-send style="background:var(--primary, #0b84ff);color:#fff;border:0;border-radius:8px;padding:8px 16px;font-weight:600;cursor:pointer">▶</button></div>' +
      '<div style="margin-top:6px;color:var(--muted-foreground, #888);font-size:12px">' + esc(T("Это не терминал открытого проекта: команда выполняется в окружении приложения и сразу завершается.", "This is not the open project terminal: the command runs in the app environment and then exits.")) + '</div>');
    var bar=m.querySelector('[data-toolbar]');
    function toolBtn(label, title) {
      var b=document.createElement("button");
      b.type="button"; b.textContent=label; b.title=title;
      b.style.cssText="background:var(--muted, #2a2a2e);color:var(--foreground, #eee);border:1px solid var(--border, rgba(127,127,127,.3));border-radius:8px;padding:6px 12px;font-size:13px;cursor:pointer";
      bar.appendChild(b); return b;
    }
    var out=m.querySelector('[data-terminal]'), input=m.querySelector('[data-command]');
    var syncT=attachScroll21(m.querySelector('[data-pane]'), out);
    var transcript="";
    function paint(extra) {
      if (extra) transcript += extra;
      if (transcript.length > 80000) transcript = transcript.slice(-80000);
      out.textContent = transcript || T("Готово. Введите команду, например: logcat -d -t 80", "Ready. Try: logcat -d -t 80");
      out.scrollTop = out.scrollHeight;
      if (typeof syncT === "function") syncT();
    }
    paint("");
    toolBtn("⧉  " + T("Копировать", "Copy"), T("Копировать вывод", "Copy output")).onclick=function(){ copyText(transcript); };
    toolBtn("⌫  " + T("Очистить", "Clear"), T("Очистить экран", "Clear screen")).onclick=function(){ transcript=""; paint(""); };
    toolBtn("logcat", "logcat -d -t 80").onclick=function(){ input.value="logcat -d -t 80 *:W"; send(); };
    if (!bridge()) { out.textContent=T("Мост недоступен.","Bridge unavailable."); return; }
    function send(){
      var v=(input.value||"").replace(/\r/g,"");
      if (!v.trim()) return;
      input.value="";
      var encoded=new TextEncoder().encode(v);
      if (encoded.length>3500){ alert(T("Команда слишком длинная.","Command is too long.")); return; }
      var raw=""; encoded.forEach(function(x){ raw+=String.fromCharCode(x); });
      transcript += "\n$ " + v + "\n";
      paint("");
      var id=bridge().start("termrun", btoa(raw));
      if (!id || /^ERR/.test(id)) { paint(String(id||"ERR")+"\n"); return; }
      pollAux(id, function(r){
        var log=String(r.log||"");
        paint(log.replace(/@@[A-Z0-9_]+[^\n]*\n?/g,"") + (log && !/\n$/.test(log) ? "\n" : ""));
      }, 0);
    }
    m.querySelector('[data-send]').onclick=send;
    input.onkeydown=function(e){ if(e.key==="Enter"){ e.preventDefault(); send(); } };
    input.focus();
  }

  /* AGY-BACKUP: экспорт/импорт всех данных (провайдеры, MCP, настройки, чаты) */
  function openBackupSection(hostEl) {
    if (!hostEl) return;
    if (hostEl.querySelector("[data-backup-section]") && hostEl.children.length === 1) return;
    hostEl.innerHTML = "";
    var wrap = document.createElement("div");
    wrap.className = "agy-tools";
    wrap.setAttribute("data-backup-section", "");
    wrap.setAttribute("data-agy-no-translate", "");

    var sec = document.createElement("div");
    sec.className = "agy-t-sec";
    sec.textContent = T("Резервное копирование", "Backup && Restore");
    wrap.appendChild(sec);

    var note = document.createElement("div");
    note.className = "agy-t-note";
    note.textContent = T(
      "Отметьте, что сохранить, и укажите путь. По умолчанию — папка «Leostryx Backup» на телефоне. Включает провайдеры, ключи MCP, настройки и историю чатов с фото.",
      "Check what to save and set the path. Default folder: Leostryx Backup on the phone. Includes providers, MCP keys, settings and chat history with photos."
    );
    wrap.appendChild(note);

    /* AGY-BACKUP: поле выбора пути сохранения */
    var pathRow = document.createElement("div");
    pathRow.style.cssText = "display:flex;gap:8px;align-items:center;margin-bottom:10px";
    var pathLabel = document.createElement("span");
    pathLabel.style.cssText = "font-size:12px;color:#888;white-space:nowrap";
    pathLabel.textContent = T("Путь:", "Path:");
    pathRow.appendChild(pathLabel);
    var pathInput = document.createElement("input");
    pathInput.type = "text";
    pathInput.value = "/storage/emulated/0/Leostryx Backup";
    pathInput.style.cssText = "flex:1;min-width:0;background:#101012;color:#eee;border:1px solid #555;border-radius:8px;padding:8px;font-size:12px";
    pathInput.setAttribute("data-backup-path", "");
    pathRow.appendChild(pathInput);
    wrap.appendChild(pathRow);

    /* AGY-BACKUP: галочки выбора данных */
    var checkData = [
      { id: "providers", label: T("Провайдеры и API-ключи", "Providers & API keys"), checked: true },
      { id: "mcp", label: T("Ключи MCP-серверов", "MCP server keys"), checked: true },
      { id: "settings", label: T("Настройки приложения", "App settings"), checked: true },
      { id: "chats", label: T("История чатов", "Chat history"), checked: true },
      { id: "attachments", label: T("Фото и вложения", "Photos & attachments"), checked: true },
    ];
    var checkWrap = document.createElement("div");
    checkWrap.style.cssText = "display:flex;flex-direction:column;gap:6px;margin-bottom:12px";
    var checkLabel = document.createElement("div");
    checkLabel.style.cssText = "font-size:12px;color:#888;margin-bottom:2px";
    checkLabel.textContent = T("Что резервировать:", "What to back up:");
    checkWrap.appendChild(checkLabel);
    checkData.forEach(function (item) {
      var row = document.createElement("label");
      row.style.cssText = "display:flex;align-items:center;gap:8px;cursor:pointer;font-size:13px";
      var cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = item.checked;
      cb.setAttribute("data-bk-item", item.id);
      cb.style.cssText = "width:18px;height:18px;accent-color:#0b84ff";
      row.appendChild(cb);
      var span = document.createElement("span");
      span.textContent = item.label;
      row.appendChild(span);
      checkWrap.appendChild(row);
    });
    wrap.appendChild(checkWrap);

    var card = document.createElement("div");
    card.className = "agy-t-card";

    var main = document.createElement("div");
    main.className = "agy-t-main";
    var name = document.createElement("div");
    name.className = "agy-t-name";
    name.textContent = T("Экспорт / Импорт данных", "Export / Import data");
    main.appendChild(name);

    var desc = document.createElement("div");
    desc.className = "agy-t-desc";
    desc.setAttribute("data-desc", "");
    desc.textContent = T("Архив сохраняется в папку «Leostryx Backup» на телефоне.", "Archive is saved to the Leostryx Backup folder on the phone.");
    main.appendChild(desc);

    card.appendChild(main);

    var actions = document.createElement("div");
    actions.style.cssText = "display:flex;gap:8px;flex-shrink:0";

    var btnExport = document.createElement("button");
    btnExport.className = "agy-t-btn";
    btnExport.textContent = T("Экспорт", "Export");
    var progressBar = document.createElement("div");
    progressBar.style.cssText = "display:none;align-items:center;gap:8px;margin-top:8px";
    var pbarOuter = document.createElement("div");
    pbarOuter.style.cssText = "flex:1;height:6px;border-radius:6px;background:rgba(255,255,255,.1);overflow:hidden";
    var pbarFill = document.createElement("div");
    pbarFill.style.cssText = "height:100%;width:0%;border-radius:6px;background:#0b84ff;transition:width .3s";
    pbarOuter.appendChild(pbarFill);
    var pbarTime = document.createElement("span");
    pbarTime.style.cssText = "font-size:11px;color:#888;white-space:nowrap;font-variant-numeric:tabular-nums";
    progressBar.appendChild(pbarOuter);
    progressBar.appendChild(pbarTime);
    card.appendChild(progressBar);
    btnExport.onclick = function () {
      var items = [];
      wrap.querySelectorAll("[data-bk-item]").forEach(function (cb) {
        if (cb.checked) items.push(cb.getAttribute("data-bk-item"));
      });
      if (!items.length) { alert(T("Отметьте хотя бы один пункт.", "Check at least one item.")); return; }
      var path = (pathInput.value || "").trim();
      var arg = path + "@" + items.join(",");
      btnExport.disabled = true;
      btnExport.textContent = T("Сохранение…", "Saving…");
      progressBar.style.display = "flex";
      pbarFill.style.width = "5%";
      var t0 = Date.now();
      var timer = setInterval(function () {
        var s = Math.round((Date.now() - t0) / 1000);
        var min = Math.floor(s / 60), sec = s % 60;
        pbarTime.textContent = (min > 0 ? min + T(" мин ", " min ") : "") + sec + T(" с", " s");
        /* indeterminate: oscillate between 5% and 90% */
        var pct = 5 + (Math.sin(Date.now() / 600) + 1) * 42.5;
        pbarFill.style.width = pct.toFixed(0) + "%";
      }, 400);
      var b = bridge();
      if (!b) { clearInterval(timer); progressBar.style.display = "none"; alert(T("Мост недоступен.", "Bridge unavailable.")); btnExport.disabled = false; return; }
      var id = b.start("backup", arg);
      if (!id || /^ERR/.test(id)) { clearInterval(timer); progressBar.style.display = "none"; alert(String(id)); btnExport.disabled = false; return; }
      pollStandalone(id, function (r) {
        clearInterval(timer);
        pbarFill.style.width = "100%";
        setTimeout(function () { progressBar.style.display = "none"; pbarFill.style.width = "0%"; }, 800);
        btnExport.disabled = false;
        btnExport.textContent = T("Экспорт", "Export");
        var elapsed = Math.round((Date.now() - t0) / 1000);
        var emin = Math.floor(elapsed / 60), esec = elapsed % 60;
        var timeStr = (emin > 0 ? emin + T(" мин ", " min ") : "") + esec + T(" с", " s");
        var m = /^@@BACKUP[ \t]+(.+?)[ \t]+(\d+)[ \t]+(\d+)[ \t]*\r?$/m.exec(r.log || "");
        if (String(r.rc) === "0" && m) {
          var mb = Math.round(parseInt(m[2], 10) / 1048576);
          desc.textContent = T(
            "Готово за " + timeStr + ": " + mb + " МБ, " + m[3] + " файлов → " + m[1],
            "Done in " + timeStr + ": " + mb + " MB, " + m[3] + " files → " + m[1]
          );
          agyToast11(T("Бэкап за ", "Backup done in ") + timeStr);
          refreshBkList();
        } else {
          desc.textContent = T("Ошибка экспорта: ", "Export error: ") + (r.log || "");
        }
      }, 0);
    };
    actions.appendChild(btnExport);

    var btnImport = document.createElement("button");
    btnImport.className = "agy-t-btn sec";
    btnImport.textContent = T("Импорт", "Import");
    btnImport.onclick = function () {
      var b = bridge();
      if (!b) { alert(T("Мост недоступен.", "Bridge unavailable.")); return; }
      var lsId = b.start("termrun", btoa("ls -1t \"/storage/emulated/0/Leostryx Backup\"/agy-backup-*.zip \"/storage/emulated/0/Antigravity Backup\"/agy-backup-*.zip 2>/dev/null | head -15"));
      if (!lsId || /^ERR/.test(lsId)) { alert(String(lsId)); return; }
      pollStandalone(lsId, function (r) {
        var lines = (r.log || "").split("\n").filter(function (l) { return l.trim() && l.indexOf(".zip") >= 0; });
        if (!lines.length) { alert(T("Нет файлов бэкапа в папке Leostryx Backup.", "No backup files found.")); return; }
        var overlay = document.createElement("div");
        overlay.className = "agy-backup-picker-overlay";
        var box = document.createElement("div");
        box.className = "agy-backup-picker";
        var title = document.createElement("div");
        title.style.cssText = "margin-bottom:10px;font-weight:600";
        title.textContent = T("Выберите бэкап:", "Choose backup:");
        box.appendChild(title);
        lines.forEach(function (line) {
          var name = line.trim().split("/").pop();
          var btn = document.createElement("button");
          btn.textContent = name;
          btn.className = "agy-backup-picker-item";
          btn.onclick = function () {
            overlay.remove();
            btnImport.disabled = true;
            btnImport.textContent = T("Восстановление…", "Restoring…");
            var id = b.start("restore", line.trim());
            if (!id || /^ERR/.test(id)) { alert(String(id)); btnImport.disabled = false; btnImport.textContent = T("Импорт", "Import"); return; }
            pollStandalone(id, function (r2) {
              btnImport.disabled = false;
              btnImport.textContent = T("Импорт", "Import");
              var ok = /@@RESTORE OK (\d+)/.exec(r2.log || "");
              if (String(r2.rc) === "0" && ok) {
                desc.textContent = T("Восстановлено файлов: " + ok[1] + ". Перезапустите приложение.", "Restored: " + ok[1] + " files. Restart the app.");
                agyToast11(T("Данные восстановлены. Перезапустите приложение.", "Data restored. Restart the app."));
              } else {
                desc.textContent = T("Ошибка импорта: ", "Import error: ") + (r2.log || "");
              }
            }, 0);
          };
          box.appendChild(btn);
        });
        var cancel = document.createElement("button");
        cancel.textContent = T("Отмена", "Cancel");
        cancel.className = "agy-backup-picker-item agy-backup-picker-cancel";
        cancel.onclick = function () { overlay.remove(); };
        box.appendChild(cancel);
        overlay.appendChild(box);
        document.body.appendChild(overlay);
      }, 0);
    };
    actions.appendChild(btnImport);

    card.appendChild(actions);
    wrap.appendChild(card);

    /* AGY-BACKUP: список существующих бэкапов */
    var listSec = document.createElement("div");
    listSec.className = "agy-t-sec";
    listSec.textContent = T("Сохранённые бэкапы", "Saved backups");
    wrap.appendChild(listSec);

    var listWrap = document.createElement("div");
    listWrap.setAttribute("data-bk-list", "");
    listWrap.style.cssText = "display:flex;flex-direction:column;gap:6px;margin-bottom:16px";
    wrap.appendChild(listWrap);

    function refreshBkList() {
      listWrap.innerHTML = "";
      var b = bridge();
      if (!b) return;
      var id = b.start("bklist", "");
      if (!id || /^ERR/.test(id)) return;
      pollStandalone(id, function (r) {
        var lines = (r.log || "").split("\n").filter(function (l) { return l.indexOf("@@BKFILE") === 0; });
        if (!lines.length) {
          var empty = document.createElement("div");
          empty.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:6px;padding:20px 12px;border:1px dashed rgba(127,127,127,.25);border-radius:12px;color:#888;font-size:12px;text-align:center";
          empty.innerHTML = '<svg width="24" height="24" fill="none" stroke="#888" stroke-width="1.5" viewBox="0 0 24 24"><path d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/></svg>' +
            '<div>' + T("Пока нет сохранённых бэкапов.", "No saved backups yet.") + '</div>';
          listWrap.appendChild(empty);
          return;
        }
        lines.forEach(function (line, idx) {
          var parts = line.split(" ");
          if (parts.length < 4) return;
          var fname = parts[1], sz = parseInt(parts[2], 10), ts = parts.slice(3).join(" ");
          var mb = (sz / 1048576).toFixed(1);
          var row = document.createElement("div");
          row.style.cssText = "display:flex;align-items:center;gap:12px;padding:12px 14px;border:1px solid rgba(127,127,127,.15);border-radius:12px;background:rgba(255,255,255,.02);transition:background .15s,border-color .15s";
          row.onmouseenter = function() { row.style.borderColor = "rgba(127,127,127,.35)"; row.style.background = "rgba(255,255,255,.05)"; };
          row.onmouseleave = function() { row.style.borderColor = "rgba(127,127,127,.15)"; row.style.background = "rgba(255,255,255,.02)"; };

          /* icon */
          var icon = document.createElement("div");
          icon.style.cssText = "width:36px;height:36px;border-radius:10px;background:rgba(11,132,255,.12);display:flex;align-items:center;justify-content:center;flex-shrink:0";
          icon.innerHTML = '<svg width="18" height="18" fill="none" stroke="#0b84ff" stroke-width="1.5" viewBox="0 0 24 24"><path d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/></svg>';
          row.appendChild(icon);

          /* info */
          var info = document.createElement("div");
          info.style.cssText = "flex:1;min-width:0";
          var nameEl = document.createElement("div");
          nameEl.style.cssText = "font-size:13px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--foreground, inherit)";
          nameEl.textContent = fname.replace("agy-backup-", "").replace(".zip", "");
          var meta = document.createElement("div");
          meta.style.cssText = "font-size:11px;color:var(--foreground, inherit);margin-top:2px;display:flex;gap:8px;align-items:center";
          var dateIcon = '<svg width="12" height="12" fill="none" stroke="#888" stroke-width="1.5" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>';
          var sizeIcon = '<svg width="12" height="12" fill="none" stroke="#888" stroke-width="1.5" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>';
          meta.innerHTML = dateIcon + ' ' + ts + ' <span style="opacity:.5">·</span> ' + sizeIcon + ' ' + mb + ' ' + esc(T("МБ", "MB"));
          info.appendChild(nameEl);
          info.appendChild(meta);
          row.appendChild(info);

          /* delete button */
          var btnDel = document.createElement("button");
          btnDel.type = "button";
          btnDel.title = T("Удалить", "Delete");
          btnDel.style.cssText = "padding:0;width:32px;height:32px;border-radius:8px;background:transparent;border:1px solid rgba(214,69,69,.2);color:#d64545;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:background .15s;flex-shrink:0";
          btnDel.innerHTML = '<svg aria-hidden="true" style="flex:none;width:18px;height:18px" width="18" height="18" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7" viewBox="0 0 24 24"><path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2m3 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6h14M10 11v6M14 11v6"/></svg>';
          btnDel.onmouseenter = function() { btnDel.style.background = "rgba(214,69,69,.15)"; };
          btnDel.onmouseleave = function() { btnDel.style.background = "transparent"; };
          btnDel.onclick = function () {
            var confirmation = modalBox(T("Удаление бэкапа", "Delete Backup"),
              '<p style="color:var(--foreground);line-height:1.45">' + esc(T("Удалить бэкап от ", "Delete backup from ") + ts + "?") + '</p>' +
              '<div style="display:flex;justify-content:flex-end;gap:10px;margin-top:12px"><button type="button" data-backup-cancel class="agy-t-btn sec">' + esc(T("Отмена", "Cancel")) + '</button><button type="button" data-backup-delete class="agy-t-btn">' + esc(T("Удалить", "Delete")) + '</button></div>');
            confirmation.querySelector('[data-backup-cancel]').onclick = closeToolsModal;
            confirmation.querySelector('[data-backup-delete]').onclick = function () {
              closeToolsModal();
              row.style.opacity = "0.4";
              var did = b.start("bkdelete", fname);
              if (!did || /^ERR/.test(did)) { row.style.opacity = "1"; alert(String(did)); return; }
              pollStandalone(did, function () { refreshBkList(); }, 0);
            };
          };
          row.appendChild(btnDel);
          listWrap.appendChild(row);
        });
      }, 0);
    }
    refreshBkList();

    hostEl.appendChild(wrap);
  }
  window.__agyBackupMount = openBackupSection;

  /* AGY-ABOUT: О приложении — три карточки: приложение, разработчик, обновления */
  function openAboutSection(hostEl) {
    syncShellLang();
    if (!hostEl) return;
    if (hostEl.querySelector("[data-about-section]") && hostEl.children.length === 1) return;
    hostEl.innerHTML = "";

    var ACCENT = "#0b84ff";
    var BORDER = "rgba(127,127,127,.18)";
    var BG = "rgba(255,255,255,.025)";

    var wrap = document.createElement("div");
    wrap.setAttribute("data-about-section", "");
    wrap.style.cssText = "padding:20px;max-width:560px;overflow-y:auto;height:100%;box-sizing:border-box";

    /* ── fixed header ── */
    var header = document.createElement("div");
    header.style.cssText = "position:sticky;top:0;z-index:2;background:var(--background,#111);display:flex;align-items:center;padding:0 0 14px 0;margin-bottom:12px";
    var hTitle = document.createElement("div");
    hTitle.style.cssText = "font-size:18px;font-weight:600;color:var(--foreground,#eee)";
    hTitle.textContent = T("О приложении", "About");
    header.appendChild(hTitle);
    wrap.appendChild(header);

    function makeCard() {
      var c = document.createElement("div");
      c.style.cssText = "background:" + BG + ";border:1px solid " + BORDER + ";border-radius:16px;padding:16px;margin-bottom:12px";
      return c;
    }

    /* ── Card 1: Приложение ── */
    var c1 = makeCard();
    var appRow = document.createElement("div");
    appRow.style.cssText = "display:flex;align-items:center;gap:12px;margin-bottom:12px";
    var appIcon = document.createElement("div");
    appIcon.style.cssText = "width:40px;height:40px;border-radius:12px;background:rgba(11,132,255,.12);display:flex;align-items:center;justify-content:center;flex-shrink:0";
    appIcon.innerHTML = '<svg width="22" height="22" fill="none" stroke="' + ACCENT + '" stroke-width="1.5" viewBox="0 0 24 24"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg>';
    appRow.appendChild(appIcon);
    var appInfo = document.createElement("div");
    var appName = document.createElement("div");
    appName.style.cssText = "font-size:17px;font-weight:600;color:var(--foreground,#eee)";
    appName.textContent = "Leostryx";
    var appVer = document.createElement("div");
    appVer.setAttribute("data-agy-ver", "1");
    appVer.style.cssText = "font-size:12px;color:#888;margin-top:2px;user-select:none;-webkit-user-select:none";
    appVer.textContent = getAppVersion();
    appInfo.appendChild(appName);
    appInfo.appendChild(appVer);
    appRow.appendChild(appInfo);
    c1.appendChild(appRow);

    var appDesc = document.createElement("div");
    appDesc.style.cssText = "font-size:14px;line-height:1.55;color:var(--foreground,#ddd);margin-bottom:6px";
    appDesc.textContent = T(
      "Среда разработки с ИИ-агентом для Android. Позволяет работать с кодом, редактировать файлы и запускать инструменты прямо на устройстве.",
      "AI agent development environment for Android. Work with code, edit files and run tools right on your device."
    );
    c1.appendChild(appDesc);

    var appDesc2 = document.createElement("div");
    appDesc2.style.cssText = "font-size:13px;line-height:1.5;color:#999;margin-bottom:14px";
    appDesc2.textContent = T(
      "Сборка Leostrange: русский интерфейс, пользовательские ИИ-провайдеры, настройки безопасности, MCP и инструменты разработки.",
      "Leostrange build: Russian UI, custom AI providers, security settings, MCP and developer tools."
    );
    c1.appendChild(appDesc2);

    var linksRow = document.createElement("div");
    linksRow.style.cssText = "display:flex;gap:16px;flex-wrap:wrap";
    function makeLink(text, url) {
      var a = document.createElement("a");
      a.textContent = text;
      a.href = url;
      a.target = "_blank";
      a.style.cssText = "font-size:13px;color:" + ACCENT + ";text-decoration:none;cursor:pointer;border-bottom:1px solid rgba(11,132,255,.3);padding-bottom:1px";
      return a;
    }
    linksRow.appendChild(makeLink(T("Исходный код", "Source code"), "https://github.com/Leostrange/Leostryx"));
    linksRow.appendChild(makeLink(T("История изменений", "Changelog"), "https://github.com/Leostrange/Leostryx/blob/main/CHANGELOG.md"));
    c1.appendChild(linksRow);

    var credit = document.createElement("div");
    credit.style.cssText = "margin-top:12px;font-size:11px;color:#666;line-height:1.4";
    credit.innerHTML = T("На основе проекта ", "Based on ") + '<a href="https://github.com/werdio325-png/antigravity-android" target="_blank" style="color:#888;text-decoration:underline">werdio325-png/antigravity-android</a>';
    c1.appendChild(credit);
    wrap.appendChild(c1);

    /* ── Card 2: Разработчик ── */
    var c2 = makeCard();
    var devTitle = document.createElement("div");
    devTitle.style.cssText = "font-size:16px;font-weight:600;color:var(--foreground,#eee);margin-bottom:10px";
    devTitle.textContent = T("О разработчике", "About the developer");
    c2.appendChild(devTitle);

    var devName = document.createElement("div");
    devName.style.cssText = "font-size:15px;font-weight:500;color:var(--foreground,#eee);margin-bottom:6px";
    devName.textContent = "Leostrange";
    c2.appendChild(devName);

    var devDesc = document.createElement("div");
    devDesc.style.cssText = "font-size:14px;line-height:1.55;color:var(--foreground,#ddd);margin-bottom:14px";
    devDesc.textContent = T(
      "Создаю приложения для Android и компьютеров, инструменты с ИИ и русификации программ. Развиваю открытые проекты, стараясь делать технологии удобнее и доступнее. Пишу книгу, увлекаюсь музыкой и фотографией.",
      "Creating apps for Android and desktop, AI tools and software localization. Building open-source projects to make technology more accessible. Writing a book, passionate about music and photography."
    );
    c2.appendChild(devDesc);

    var coffee = document.createElement("button");
    coffee.type = "button";
    coffee.textContent = "☕ " + T("Купить кофе", "Buy me a coffee");
    coffee.style.cssText = "display:flex;width:100%;box-sizing:border-box;align-items:center;justify-content:center;padding:9px 16px;margin:0 0 14px;border:0;border-radius:10px;background:" + ACCENT + ";color:#fff;font-size:13px;font-weight:600;cursor:pointer";
    coffee.onclick = function () {
      var m = modalBox(T("Поддержать разработку", "Support development"),
        '<p style="color:var(--foreground);line-height:1.45">' +
        T("Если хотите поддержать развитие Leostryx, можно сделать добровольный перевод. Перед отправкой проверьте имя получателя: Соболев Алексей Игоревич.",
          "If you would like to support Leostryx, you can make a voluntary transfer. Before sending, verify the recipient: Alexey Igorevich Sobolev.") + '</p>' +
        '<div data-donation-cards style="display:grid;gap:10px"></div>' +
        '<button type="button" data-donation-close class="agy-t-btn sec" style="align-self:flex-end;margin-top:12px">' + T("Закрыть", "Close") + '</button>');
      var list = m.querySelector('[data-donation-cards]');
      [
        {name: T("Сбер", "Sber"), number: "2202205368121221"},
        {name: T("Озон Банк", "Ozon Bank"), number: "2204320148219787"},
        {name: "WebMoney", number: "Z234711855752", wallet: true}
      ].forEach(function (bank) {
        var row = document.createElement("div");
        row.style.cssText = "padding:12px;border:1px solid var(--border,rgba(127,127,127,.3));border-radius:10px;background:var(--muted,var(--background));color:var(--foreground)";
        var label = document.createElement("div");
        label.textContent = bank.name + " · " + bank.number;
        label.style.cssText = "font-size:14px;font-weight:600;overflow-wrap:anywhere;margin-bottom:8px";
        row.appendChild(label);
        var actions = document.createElement("div");
        actions.style.cssText = "display:flex;gap:8px;flex-wrap:wrap";
        var copy = document.createElement("button");
        copy.type = "button";
        copy.className = "agy-t-btn sec";
        copy.textContent = bank.wallet ? T("Скопировать кошелёк", "Copy wallet") : T("Скопировать номер", "Copy card number");
        copy.style.cssText = "min-height:44px;touch-action:manipulation;pointer-events:auto;position:relative;z-index:1";
        copy.addEventListener("click", function (event) {
          event.preventDefault();
          event.stopPropagation();
          var copied = false;
          try {
            copied = !!(window.AgyTools && window.AgyTools.copyDonationCard &&
              window.AgyTools.copyDonationCard(bank.number));
          } catch (_) {}
          if (!copied) { copyText(bank.number); return; }
          copy.textContent = T("✓ Скопировано", "✓ Copied");
          clearTimeout(copy.__resetTimer);
          copy.__resetTimer = setTimeout(function () {
            copy.textContent = bank.wallet ? T("Скопировать кошелёк", "Copy wallet") : T("Скопировать номер", "Copy card number");
          }, 1800);
        });
        actions.appendChild(copy);
        row.appendChild(actions);
        list.appendChild(row);
      });
      m.querySelector('[data-donation-close]').onclick = closeToolsModal;
    };
    c2.appendChild(coffee);

    var contacts = [
      { icon: '<svg width="15" height="15" fill="#888" viewBox="0 0 24 24"><path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z"/></svg>',
        text: "GitHub · Leostrange", url: "https://github.com/Leostrange" },
      { icon: '<svg width="15" height="15" fill="#888" viewBox="0 0 24 24"><path d="M11.944 0A12 12 0 000 12a12 12 0 0012 12 12 12 0 0012-12A12 12 0 0012 0a12 12 0 00-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 01.171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/></svg>',
        text: T("Telegram для связи и поддержки", "Telegram for contact and support"), url: "https://t.me/+qji9jQ68cWRmZDky", copy: "https://t.me/+qji9jQ68cWRmZDky" },
      { icon: '<svg width="15" height="15" fill="none" stroke="#888" stroke-width="1.5" viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 4l-10 8L2 4"/></svg>',
        text: "xmetalcore@outlook.com", url: "mailto:xmetalcore@outlook.com" },
      { icon: '<svg width="15" height="15" fill="none" stroke="#888" stroke-width="1.5" viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 4l-10 8L2 4"/></svg>',
        text: "chester.god.alive@gmail.com", url: "mailto:chester.god.alive@gmail.com" }
    ];
    contacts.forEach(function (ct) {
      var row = document.createElement("div");
      row.style.cssText = "display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid " + BORDER + ";cursor:pointer;transition:opacity .15s";
      row.onmouseenter = function() { row.style.opacity = "0.7"; };
      row.onmouseleave = function() { row.style.opacity = "1"; };
      row.onclick = function() { window.open(ct.url, "_blank"); };
      /* long-press to copy */
      var lpTimer = null;
      row.onmousedown = function() { lpTimer = setTimeout(function() { copyText(ct.copy || ct.text); }, 600); };
      row.onmouseup = function() { clearTimeout(lpTimer); };
      row.onmouseleave = function() { clearTimeout(lpTimer); row.style.opacity = "1"; };
      var ic = document.createElement("div");
      ic.style.cssText = "width:28px;height:28px;border-radius:8px;background:rgba(127,127,127,.08);display:flex;align-items:center;justify-content:center;flex-shrink:0";
      ic.innerHTML = ct.icon;
      row.appendChild(ic);
      var tx = document.createElement("div");
      tx.style.cssText = "font-size:13px;color:var(--foreground,#ddd);word-break:break-all;flex:1;min-width:0";
      tx.textContent = ct.text;
      row.appendChild(tx);
      c2.appendChild(row);
    });
    wrap.appendChild(c2);

    /* ── Card 3: Обновления + Changelog ── */
    var CURRENT_VERSION = getAppVersion();
    /* ── Changelog: окно тянет текст живьём с GitHub Releases ── */
    var clOverlay = null;
    function closeChangelog() {
      if (clOverlay && clOverlay.parentNode) clOverlay.parentNode.removeChild(clOverlay);
      clOverlay = null;
    }
    function b64utf8(b64) {
      try {
        var bin = atob(String(b64 || "").replace(/-/g, "+").replace(/_/g, "/"));
        var bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        try { return new TextDecoder("utf-8").decode(bytes); } catch (e) { return bin; }
      } catch (e) { return ""; }
    }
    function clLang() { return ru() ? "ru" : "en"; }
    /* Распаковка payload: op_changelog отдаёт gzip+base64, разбитый на
       `@@CLGZ <i>/<n> <base64>`. Кириллица в сыром base64 занимала
       ~2.7 байта на символ и упиралась в 24 КБ хвоста лога AgyTools.read(). */
    function clUnpack(b64, cb) {
      var bin, bytes, i;
      try {
        bin = atob(String(b64 || "").replace(/-/g, "+").replace(/_/g, "/"));
        bytes = new Uint8Array(bin.length);
        for (i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      } catch (e) { cb(null); return; }
      if (typeof DecompressionStream !== "function") { cb(null); return; }
      try {
        var st = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
        new Response(st).arrayBuffer().then(function (buf) {
          cb(new TextDecoder("utf-8").decode(new Uint8Array(buf)));
        }).catch(function () { cb(null); });
      } catch (e) { cb(null); }
    }
    /* Парсит поток @@CLMETA / @@CLL / @@CLEND, который печатает op_changelog.
       Ищем маркеры регуляркой в любом месте строки (а не indexOf === 0):
       AgyTools.read() может отдавать строки с \r или служебным префиксом. */
    function fetchChangelog(tag, cb) {
      var b = bridge();
      if (!b) { cb(null, "bridge"); return; }
      var arg = clLang() + (tag ? "-" + String(tag).replace(/^v/i, "") : "");
      var id = b.start("changelog", arg);
      if (!id || /^ERR/.test(id)) { cb(null, "start"); return; }
      pollStandalone(id, function (r) {
        var log = String(r.log || "");
        var em = /@@CLERR ([^\n]*)/.exec(log);
        if (em) { cb(null, em[1].trim(), log.length); return; }

        var parts = [], pm, pre = /@@CLGZ\s+(\d+)\/(\d+)\s+(\S+)/g;
        while ((pm = pre.exec(log)) !== null) parts[parseInt(pm[1], 10) - 1] = pm[3];
        if (parts.length) {
          clUnpack(parts.join(""), function (jsonText) {
            if (!jsonText) { cb(null, "unpack", log.length); return; }
            var arr = null;
            try { arr = JSON.parse(jsonText); } catch (_) {}
            if (!arr || !arr.length) { cb(null, "parse", log.length); return; }
            cb(arr.map(function (o) {
              return {
                tag: o.tag, name: o.name, date: o.date,
                items: (o.items || []).map(function (p) { return { k: p[0], v: p[1] }; })
              };
            }), null, log.length);
          });
          return;
        }

        /* запасной путь — старый построчный протокол */
        var out = [], cur = null, mm, ln;
        var lines = log.split("\n");
        for (var i = 0; i < lines.length; i++) {
          ln = lines[i].replace(/\r+$/, "").trim();
          if (!ln) continue;
          mm = /@@CLMETA\s+(\S+)\s+(\S+)\s+(\S+)/.exec(ln);
          if (mm) {
            cur = { tag: b64utf8(mm[1]), name: b64utf8(mm[2]), date: b64utf8(mm[3]), items: [] };
            out.push(cur);
            continue;
          }
          mm = /@@CLL\s+(\S+)/.exec(ln);
          if (mm && cur) {
            var raw = b64utf8(mm[1]);
            if (raw.length >= 2) cur.items.push({ k: raw.charAt(0), v: raw.slice(2) });
            continue;
          }
          if (ln.indexOf("@@CLEND") >= 0) { cur = null; continue; }
        }
        cb(out.length ? out : null, out.length ? null : "empty", log.length);
      }, 0);
    }

    function openChangelog(tag) {
      closeChangelog();
      var ov = document.createElement("div");
      ov.setAttribute("data-changelog-modal", "");
      ov.setAttribute("data-agy-no-translate", "");
      ov.style.cssText = "position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483000;background:transparent;backdrop-filter:none;display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box";
      ov.onclick = function (e) { if (e.target === ov) closeChangelog(); };

      var sheet = document.createElement("div");
      sheet.style.cssText = "width:100%;max-width:560px;max-height:84vh;background:var(--background,#141414);border:1px solid " + BORDER + ";border-radius:18px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 64px rgba(0,0,0,.55)";

      var head = document.createElement("div");
      head.style.cssText = "display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid " + BORDER + ";flex-shrink:0";
      var htxt = document.createElement("div");
      htxt.style.cssText = "flex:1;min-width:0";
      var h1 = document.createElement("div");
      h1.style.cssText = "font-size:16px;font-weight:600;color:var(--foreground,#eee)";
      h1.textContent = tag ? T("Что нового в " + tag, "What's new in " + tag) : T("История изменений", "Changelog");
      var h2 = document.createElement("div");
      h2.style.cssText = "font-size:11px;color:#777;margin-top:2px";
      h2.textContent = T("Загружается с GitHub", "Fetched from GitHub");
      htxt.appendChild(h1);
      htxt.appendChild(h2);
      head.appendChild(htxt);
      var btnX = document.createElement("button");
      btnX.style.cssText = "width:32px;height:32px;border:0;border-radius:10px;background:rgba(127,127,127,.14);color:#aaa;font-size:18px;line-height:1;cursor:pointer;flex-shrink:0";
      btnX.textContent = "\u00d7";
      btnX.onclick = closeChangelog;
      head.appendChild(btnX);
      sheet.appendChild(head);

      var body = document.createElement("div");
      body.style.cssText = "flex:1;overflow-y:auto;padding:14px 16px 20px;-webkit-overflow-scrolling:touch";
      sheet.appendChild(body);

      var loading = document.createElement("div");
      loading.style.cssText = "display:flex;align-items:center;gap:10px;padding:24px 4px;color:#888;font-size:13px";
      var spin0 = document.createElement("div");
      spin0.style.cssText = "width:16px;height:16px;border:2px solid rgba(127,127,127,.3);border-top-color:" + ACCENT + ";border-radius:50%;animation:agy-usage-spin .7s linear infinite";
      loading.appendChild(spin0);
      var ltxt = document.createElement("span");
      ltxt.textContent = T("Загрузка с GitHub…", "Loading from GitHub…");
      loading.appendChild(ltxt);
      body.appendChild(loading);

      ov.appendChild(sheet);
      document.body.appendChild(ov);
      clOverlay = ov;

      fetchChangelog(tag, function (releases, err, logLen) {
        if (!clOverlay) return;
        body.innerHTML = "";
        if (!releases) {
          var er = document.createElement("div");
          er.style.cssText = "font-size:13px;color:#d64545;line-height:1.5;padding:12px 0";
          er.textContent = T("Не удалось загрузить историю изменений. Проверьте подключение к сети.", "Could not load the changelog. Check your network connection.");
          body.appendChild(er);
          var hint = document.createElement("div");
          hint.style.cssText = "font-size:12px;color:#777";
          hint.textContent = (err ? String(err) : "") + (typeof logLen === "number" ? " · log " + logLen + " b" : "");
          body.appendChild(hint);
          return;
        }
        releases.forEach(function (rel) {
          var card = document.createElement("div");
          card.style.cssText = "padding:12px 0;border-bottom:1px solid " + BORDER;
          var top = document.createElement("div");
          top.style.cssText = "display:flex;align-items:baseline;gap:8px;margin-bottom:8px";
          var tg = document.createElement("div");
          tg.style.cssText = "font-size:15px;font-weight:600;color:" + ACCENT;
          tg.textContent = rel.tag;
          top.appendChild(tg);
          var dt = document.createElement("div");
          dt.style.cssText = "font-size:11px;color:#777";
          dt.textContent = rel.date || "";
          top.appendChild(dt);
          card.appendChild(top);
          rel.items.forEach(function (it) {
            var el = document.createElement("div");
            if (it.k === "H") {
              el.style.cssText = "font-size:13px;font-weight:600;color:var(--foreground,#eee);margin:10px 0 4px";
              el.textContent = it.v;
            } else if (it.k === "B") {
              el.style.cssText = "font-size:13px;line-height:1.5;color:var(--foreground,#ccc);padding-left:16px;position:relative;margin:3px 0";
              var dot = document.createElement("span");
              dot.style.cssText = "position:absolute;left:4px;top:7px;width:4px;height:4px;border-radius:50%;background:" + ACCENT + ";opacity:.8";
              el.appendChild(dot);
              el.appendChild(document.createTextNode(it.v));
            } else if (it.k === "E") {
              el.style.cssText = "height:6px";
            } else {
              el.style.cssText = "font-size:13px;line-height:1.55;color:var(--foreground,#bbb);margin:4px 0";
              el.textContent = it.v;
            }
            card.appendChild(el);
          });
          if (!tag) {
            var more = document.createElement("button");
            more.style.cssText = "margin-top:10px;padding:7px 12px;border:1px solid " + BORDER + ";border-radius:10px;background:transparent;color:" + ACCENT + ";font-size:12px;cursor:pointer";
            more.textContent = T("Читать полностью", "Read in full");
            more.onclick = function () { openChangelog(rel.tag); };
            card.appendChild(more);
          }
          body.appendChild(card);
        });
        var foot = document.createElement("div");
        foot.style.cssText = "margin-top:14px";
        var gh = document.createElement("a");
        gh.href = "https://github.com/Leostrange/Leostryx/releases";
        gh.target = "_blank";
        gh.style.cssText = "font-size:12px;color:#777;text-decoration:underline";
        gh.textContent = T("Все релизы на GitHub", "All releases on GitHub");
        foot.appendChild(gh);
        body.appendChild(foot);
      });
    }
    window.__agyOpenChangelog = openChangelog;

    /* ── Card 3: Обновления ── */
    var c3 = makeCard();
    var updTitle = document.createElement("div");
    updTitle.style.cssText = "font-size:16px;font-weight:600;color:var(--foreground,#eee);margin-bottom:6px";
    updTitle.textContent = T("Обновления", "Updates");
    c3.appendChild(updTitle);

    var updStatus = document.createElement("div");
    updStatus.style.cssText = "font-size:13px;color:#888;margin-bottom:12px;min-height:20px;line-height:1.45";
    updStatus.textContent = T("Версия " + CURRENT_VERSION + ". Нажмите для проверки обновлений.", "Version " + CURRENT_VERSION + ". Tap to check for updates.");
    c3.appendChild(updStatus);

    var btnUpd = document.createElement("button");
    btnUpd.style.cssText = "width:100%;padding:12px;border:0;border-radius:12px;background:" + ACCENT + ";color:#fff;font-size:14px;font-weight:500;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;transition:opacity .15s, background .15s";
    btnUpd.onmouseenter = function() { btnUpd.style.opacity = "0.85"; };
    btnUpd.onmouseleave = function() { btnUpd.style.opacity = "1"; };
    btnUpd.textContent = T("Проверить обновления", "Check for updates");
    c3.appendChild(btnUpd);

    var btnHistory = document.createElement("button");
    btnHistory.style.cssText = "width:100%;margin-top:8px;padding:11px;border:1px solid " + BORDER + ";border-radius:12px;background:transparent;color:" + ACCENT + ";font-size:13px;font-weight:500;cursor:pointer";
    btnHistory.textContent = T("История изменений", "Changelog");
    btnHistory.onclick = function () { openChangelog(null); };
    c3.appendChild(btnHistory);

    var downloadedApkPath = UPD_DEFAULT_APK;
    var pendingApkUrl = null;
    var pendingTag = "";
    var updState = "check"; // "check" | "available" | "downloading" | "ready"

    /* Рядом с номером релиза — мини-кнопка, открывающая Changelog этого релиза. */
    function showAvailable(tag, apkUrl) {
      pendingApkUrl = apkUrl;
      pendingTag = String(tag || "").replace(/^v/, "");
      updState = "available";
      updStatus.innerHTML = "";
      var line = document.createElement("span");
      line.textContent = T("Доступна новая версия: ", "Update available: ");
      updStatus.appendChild(line);
      var tg = document.createElement("span");
      tg.style.cssText = "color:" + ACCENT + ";font-weight:600";
      tg.textContent = tag;
      updStatus.appendChild(tg);
      var info = document.createElement("button");
      info.style.cssText = "margin-left:6px;display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:6px;border:1px solid " + BORDER + ";background:rgba(11,132,255,.12);color:" + ACCENT + ";font-size:11px;font-weight:700;cursor:pointer;vertical-align:middle;padding:0;line-height:1";
      info.textContent = "i";
      info.title = T("Что нового", "What's new");
      info.onclick = function (e) { e.stopPropagation(); openChangelog(tag); };
      updStatus.appendChild(info);
      btnUpd.textContent = T("Скачать обновление (" + tag + ")", "Download update (" + tag + ")");
      btnUpd.style.background = ACCENT;
      btnUpd.disabled = false;
    }

    function triggerInstall(apkPath) {
      var p = apkPath || downloadedApkPath;
      try {
        if (window.AgyTools && typeof window.AgyTools.installApk === "function") {
          window.AgyTools.installApk(p);
          return true;
        }
      } catch (e) {
        console.warn("AgyTools.installApk error:", e);
      }
      return false;
    }

    btnUpd.onclick = function () {
      var b = bridge();
      if (!b) {
        updStatus.textContent = T("Мост недоступен.", "Bridge unavailable.");
        return;
      }

      if (updState === "ready") {
        updStatus.textContent = T("Запуск системного установщика…", "Launching the system installer…");
        if (!triggerInstall(downloadedApkPath)) {
          updStatus.textContent = T("Не удалось открыть установщик. APK лежит в Download/update-temp.apk.", "Could not open the installer. The APK is at Download/update-temp.apk.");
        }
        return;
      }

      if (updState === "check") {
        btnUpd.disabled = true;
        btnUpd.textContent = "";
        var spin = document.createElement("div");
        spin.style.cssText = "width:18px;height:18px;border:2px solid rgba(255,255,255,.3);border-top-color:#fff;border-radius:50%;animation:agy-usage-spin .7s linear infinite";
        btnUpd.appendChild(spin);
        var stx = document.createElement("span");
        stx.textContent = T(" Проверяем…", " Checking…");
        btnUpd.appendChild(stx);
        updStatus.textContent = T("Проверка обновлений на GitHub…", "Checking GitHub for updates…");

        var id = b.start("updatecheck", "");
        if (!id || /^ERR/.test(id)) {
          updStatus.textContent = T("Не удалось проверить обновления.", "Could not check for updates.");
          btnUpd.disabled = false;
          btnUpd.textContent = T("Проверить обновления", "Check for updates");
          return;
        }

        pollStandalone(id, function (r) {
          btnUpd.disabled = false;
          var m = /@@UPDATE (\S+) (\S+) (\S+)/.exec(r.log || "");
          if (m && m[1] && !m[1].startsWith("ERR")) {
            var tag = m[1], apkUrl = m[3];
            var cleanTag = tag.replace(/^v/, "");
            if (!isNewer(cleanTag, CURRENT_VERSION)) {
              updStatus.textContent = T("Установлена актуальная версия (" + CURRENT_VERSION + ").", "The latest version is installed (" + CURRENT_VERSION + ").");
              btnUpd.textContent = T("Проверить обновления", "Check for updates");
              updState = "check";
            } else {
              showAvailable(tag, apkUrl);
            }
          } else {
            updStatus.textContent = T("Не удалось проверить обновления.", "Could not check for updates.");
            btnUpd.textContent = T("Проверить обновления", "Check for updates");
            updState = "check";
          }
        }, 0);
        return;
      }

      if (updState === "available") {
        if (!pendingApkUrl) return;
        btnUpd.disabled = true;
        btnUpd.textContent = T("Скачивание… 0%", "Downloading… 0%");
        updStatus.textContent = T("Загрузка APK… Прогресс также виден в шторке уведомлений.", "Downloading APK… Progress is also shown in the notification shade.");
        updState = "downloading";

        var dlId = b.start("updatedownload", pendingApkUrl);
        if (!dlId || /^ERR/.test(dlId)) {
          shadeCancel(UPD_SHADE_TAG);
          updStatus.textContent = T("Не удалось начать загрузку.", "Download failed to start.");
          btnUpd.disabled = false;
          btnUpd.textContent = T("Скачать обновление", "Download update");
          updState = "available";
          return;
        }

        /* Одно уведомление на всю загрузку: тот же тег = та же запись в шторке,
           а setOnlyAlertOnce не даёт ей звонить на каждом обновлении. */
        shadeNotify(UPD_SHADE_TAG, updTitleText(), T("Загрузка… 0%", "Downloading… 0%"));

        /* b.read() возвращает JSON {"log": "...", "rc": ...} — разбираем его,
           иначе экранированные \n не находятся и берётся самое первое значение
           прогресса (отсюда прежние «5–7%, а потом сразу готово»). */
        var dlTarget = 0, dlShown = 0, dlShadeStep = 0;
        var dlSmoothTimer = setInterval(function () {
          if (dlShown < dlTarget) {
            dlShown = Math.min(dlTarget, dlShown + Math.max(1, Math.ceil((dlTarget - dlShown) / 5)));
            btnUpd.textContent = T("Скачивание… " + dlShown + "%", "Downloading… " + dlShown + "%");
            updStatus.textContent = T("Загрузка APK: " + dlShown + "% (прогресс виден в шторке)", "Downloading APK: " + dlShown + "% (progress is in the notification shade)");
            var step = Math.floor(dlShown / 10);
            if (step > dlShadeStep && dlShown < 100) {
              dlShadeStep = step;
              shadeNotify(UPD_SHADE_TAG, updTitleText(),
                          T("Загрузка " + dlShown + "%", "Downloading " + dlShown + "%"));
            }
          }
        }, 120);
        var dlPollTimer = setInterval(function () {
          var parsed = null;
          try { parsed = JSON.parse(b.read(dlId) || "{}"); } catch (_) {}
          var log = (parsed && parsed.log) ? String(parsed.log) : "";
          if (!log) return;
          var found = null, re = /@@UPDPROGRESS (\d+) (\d+)/g, mm;
          while ((mm = re.exec(log)) !== null) { found = mm; }   /* берём ПОСЛЕДНЕЕ значение */
          if (!found) return;
          var done = parseInt(found[1], 10), total = parseInt(found[2], 10);
          if (total > 0) {
            dlTarget = Math.min(99, Math.round((done * 100) / total));
          } else if (done > 0) {
            dlTarget = Math.min(95, dlTarget + 1);
          }
        }, 300);

        pollStandalone(dlId, function (r2) {
          clearInterval(dlPollTimer);
          clearInterval(dlSmoothTimer);
          dlShown = dlTarget = 100;
          var log = String(r2.log || "");
          if (log.indexOf("@@UPDOK installed") >= 0) {
            btnUpd.disabled = false;
            btnUpd.style.background = "#30d158";
            btnUpd.textContent = T("Обновлено! Перезапустить", "Updated! Restart");
            btnUpd.onclick = function() { location.reload(); };
            updStatus.textContent = T("Обновление успешно установлено!", "Update successfully installed!");
            updState = "done";
          } else if (log.indexOf("@@UPDREADY") >= 0) {
            var rm = /@@UPDREADY (\S+)/.exec(log);
            if (rm && rm[1]) downloadedApkPath = rm[1];
            btnUpd.disabled = false;
            btnUpd.style.background = "#30d158";
            btnUpd.textContent = T("Обновить и установить", "Update & install");
            updStatus.textContent = T("Загрузка завершена. Запускаю системный установщик…", "Download complete. Launching the system installer…");
            updState = "ready";
            /* Прогресс снимаем, «готово» ставим отдельным тегом: так в шторке
               всегда ровно одно уведомление, и оно звонит один раз. */
            shadeCancel(UPD_SHADE_TAG);
            shadeNotify(UPD_READY_TAG, updTitleText(),
                        T("Готово к установке. Нажмите, чтобы открыть.",
                          "Ready to install. Tap to open."));
            setReadyInfo({ path: downloadedApkPath, version: pendingTag, ts: Date.now() });
            triggerInstall(downloadedApkPath);
          } else {
            shadeCancel(UPD_SHADE_TAG);
            updStatus.textContent = T("Ошибка загрузки.", "Download error.");
            btnUpd.disabled = false;
            btnUpd.textContent = T("Повторить скачивание", "Retry download");
            updState = "available";
          }
        }, 0);
      }
    };

    wrap.appendChild(c3);

    /* ── Card 4 (fix28): Диагностика / Debug info ── */
    var c4 = makeCard();
    var dbgTitle = document.createElement("div");
    dbgTitle.style.cssText = "font-size:15px;font-weight:600;color:var(--foreground,#eee);margin-bottom:6px";
    dbgTitle.textContent = T("Диагностика (Debug info)", "Diagnostics (Debug info)");
    c4.appendChild(dbgTitle);
    var dbgDesc = document.createElement("div");
    dbgDesc.style.cssText = "font-size:12.5px;line-height:1.45;color:#999;margin-bottom:10px";
    dbgDesc.textContent = T(
      "Версия сборки, ядро, хэши, плагины и свободное место — без токенов и ключей.",
      "Build version, core, hashes, plugins and free space — no tokens or keys."
    );
    c4.appendChild(dbgDesc);
    var dbgPre = document.createElement("pre");
    dbgPre.style.cssText = "display:none;max-height:180px;overflow:auto;padding:10px;border-radius:10px;background:rgba(0,0,0,.28);font-size:11px;line-height:1.4;white-space:pre-wrap;word-break:break-all;margin:0 0 10px";
    c4.appendChild(dbgPre);
    var dbgBtn = document.createElement("button");
    dbgBtn.type = "button";
    dbgBtn.style.cssText = "width:100%;padding:10px 14px;border-radius:10px;border:none;background:" + ACCENT + ";color:#fff;font-size:13px;font-weight:600;cursor:pointer";
    dbgBtn.textContent = T("Скопировать debug-сводку", "Copy debug summary");
    function redactDebugText(s) {
      return String(s || "")
        .replace(/Bearer\s+[A-Za-z0-9._\-]{8,}/gi, "Bearer ***")
        .replace(/(token|api[_-]?key|secret|password)=([^&\s"']+)/gi, "$1=***");
    }
    function buildClientDebug(serverInfo) {
      var mode = "gemini";
      try { mode = localStorage.getItem("agy_core_mode") || (window.__APP_CONFIG__ && window.__APP_CONFIG__.coreMode) || "gemini"; } catch (_) {}
      var devId = "";
      try {
        var rid = window.AgyRemoteAuth && JSON.parse(window.AgyRemoteAuth.getDeviceIdentity() || "{}");
        if (rid && rid.deviceId) devId = rid.deviceId;
      } catch (_) {}
      var ep = "";
      try { ep = String((window.__AG_ENDPOINTS__ && window.__AG_ENDPOINTS__.enginePort) || ""); } catch (_) {}
      var obj = Object.assign({
        appVersion: "3.2.9",
        locale: (window.__APP_CONFIG__ && window.__APP_CONFIG__.locale) || navigator.language || "",
        coreMode: mode,
        enginePort: ep,
        online: navigator.onLine !== false,
        deviceId: devId,
        userAgent: navigator.userAgent || ""
      }, serverInfo || {});
      return redactDebugText(JSON.stringify(obj, null, 2));
    }
    function finishDebugCopy(text) {
      dbgPre.textContent = text;
      dbgPre.style.display = "block";
      var done = function () {
        dbgBtn.disabled = false;
        dbgBtn.textContent = T("Debug-сводка скопирована", "Debug summary copied");
        setTimeout(function () { dbgBtn.textContent = T("Скопировать debug-сводку", "Copy debug summary"); }, 2400);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(function () {
          try {
            var ta = document.createElement("textarea");
            ta.value = text;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand("copy");
            ta.remove();
          } catch (_) {}
          done();
        });
      } else {
        done();
      }
    }
    dbgBtn.onclick = function () {
      dbgBtn.disabled = true;
      dbgBtn.textContent = T("Собираю…", "Collecting…");
      var st = window.AgyTools;
      if (!st || typeof st.start !== "function" || typeof st.read !== "function") {
        finishDebugCopy(buildClientDebug({}));
        return;
      }
      var id = "";
      try { id = String(st.start("debuginfo", "") || ""); } catch (_) { id = ""; }
      if (!id || /^ERR/.test(id)) { finishDebugCopy(buildClientDebug({})); return; }
      var tries = 0;
      (function pollDbg() {
        var r = {};
        try { r = JSON.parse(st.read(id) || "{}"); } catch (_) {}
        if (r.rc !== undefined && r.rc !== "") {
          var sInfo = {};
          var m = /^@@debuginfo (.+)$/m.exec(String(r.log || ""));
          if (m) { try { sInfo = JSON.parse(m[1]); } catch (_) {} }
          finishDebugCopy(buildClientDebug(sInfo));
          return;
        }
        if (++tries > 40) { finishDebugCopy(buildClientDebug({ note: "debuginfo timeout" })); return; }
        setTimeout(pollDbg, 120);
      })();
    };
    c4.appendChild(dbgBtn);
    wrap.appendChild(c4);
    hostEl.appendChild(wrap);
  }
  window.__agyAboutMount = openAboutSection;

  /* AGY-FEEDBACK: Оставить отзыв — отправка по электронной почте */
  function openFeedbackSection(hostEl) {
    if (!hostEl) return;
    if (hostEl.querySelector("[data-feedback-section]") && hostEl.children.length === 1) return;
    hostEl.innerHTML = "";

    var ACCENT = "#0b84ff";
    var BORDER = "rgba(127,127,127,.18)";
    var BG = "rgba(255,255,255,.025)";

    var wrap = document.createElement("div");
    wrap.setAttribute("data-feedback-section", "");
    wrap.style.cssText = "padding:20px;max-width:560px;overflow-y:auto;height:100%;box-sizing:border-box";

    /* header */
    var header = document.createElement("div");
    header.style.cssText = "display:flex;align-items:center;padding:0 0 14px 0;margin-bottom:12px";
    var hTitle = document.createElement("div");
    hTitle.style.cssText = "font-size:18px;font-weight:600;color:var(--foreground,#eee)";
    hTitle.textContent = T("Обратная связь", "Feedback");
    header.appendChild(hTitle);
    wrap.appendChild(header);

    var intro = document.createElement("div");
    intro.style.cssText = "font-size:14px;line-height:1.55;color:#999;margin-bottom:16px";
    intro.textContent = T(
      "Отзывы и предложения отправляются напрямую на почту разработчика. Опишите проблему или идею — ответ приходит в течение нескольких дней.",
      "Feedback and suggestions go directly to the developer's email. Describe a problem or idea — you'll get a reply within a few days."
    );
    wrap.appendChild(intro);

    var tgIntro = document.createElement("div");
    tgIntro.style.cssText = "font-size:13px;line-height:1.55;color:#888;margin:-6px 0 16px 0";
    tgIntro.innerHTML = T("Быстрее получить ответ можно в группе ", "For a faster reply, join the group ") +
      '<a href="https://t.me/+qji9jQ68cWRmZDky" target="_blank" style="color:' + ACCENT + ';text-decoration:none;border-bottom:1px solid rgba(11,132,255,.3)">Telegram</a>';
    wrap.appendChild(tgIntro);

    /* card: form */
    var card = document.createElement("div");
    card.style.cssText = "background:" + BG + ";border:1px solid " + BORDER + ";border-radius:16px;padding:16px;margin-bottom:12px";

    /* category */
    var catLabel = document.createElement("div");
    catLabel.style.cssText = "font-size:13px;color:#888;margin-bottom:8px";
    catLabel.textContent = T("Тип обращения:", "Category:");
    card.appendChild(catLabel);

    var catRow = document.createElement("div");
    catRow.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px";
    var categories = [
      { id: "bug", label: T("Ошибка", "Bug report"), icon: "🐛" },
      { id: "idea", label: T("Предложение", "Suggestion"), icon: "💡" },
      { id: "other", label: T("Другое", "Other"), icon: "✉️" }
    ];
    var selectedCat = "idea";
    categories.forEach(function (cat) {
      var chip = document.createElement("button");
      chip.style.cssText = "padding:8px 14px;border-radius:10px;border:1px solid " + (cat.id === selectedCat ? ACCENT : BORDER) + ";background:" + (cat.id === selectedCat ? "rgba(11,132,255,.12)" : "transparent") + ";color:" + (cat.id === selectedCat ? ACCENT : "#aaa") + ";font-size:13px;cursor:pointer;transition:all .15s;display:flex;align-items:center;gap:6px";
      chip.innerHTML = cat.icon + " " + cat.label;
      chip.onclick = function () {
        selectedCat = cat.id;
        catRow.querySelectorAll("button").forEach(function (b, i) {
          var active = categories[i].id === selectedCat;
          b.style.borderColor = active ? ACCENT : BORDER;
          b.style.background = active ? "rgba(11,132,255,.12)" : "transparent";
          b.style.color = active ? ACCENT : "#aaa";
        });
      };
      catRow.appendChild(chip);
    });
    card.appendChild(catRow);

    /* message */
    var msgLabel = document.createElement("div");
    msgLabel.style.cssText = "font-size:13px;color:#888;margin-bottom:6px";
    msgLabel.textContent = T("Сообщение:", "Message:");
    card.appendChild(msgLabel);

    var textarea = document.createElement("textarea");
    textarea.style.cssText = "width:100%;min-height:120px;padding:12px;border:1px solid " + BORDER + ";border-radius:12px;background:rgba(0,0,0,.2);color:var(--foreground,#eee);font-size:14px;line-height:1.5;resize:vertical;box-sizing:border-box;outline:none;font-family:inherit";
    textarea.placeholder = T("Опишите проблему или предложение...", "Describe a problem or suggestion...");
    textarea.onfocus = function() { textarea.style.borderColor = ACCENT; };
    textarea.onblur = function() { textarea.style.borderColor = BORDER; };
    card.appendChild(textarea);

    /* email to send from */
    var emailLabel = document.createElement("div");
    emailLabel.style.cssText = "font-size:13px;color:#888;margin:12px 0 6px";
    emailLabel.textContent = T("Ваш email для ответа (необязательно):", "Your email for reply (optional):");
    card.appendChild(emailLabel);

    var emailInput = document.createElement("input");
    emailInput.type = "email";
    emailInput.style.cssText = "width:100%;padding:10px 12px;border:1px solid " + BORDER + ";border-radius:12px;background:rgba(0,0,0,.2);color:var(--foreground,#eee);font-size:14px;box-sizing:border-box;outline:none";
    emailInput.placeholder = "email@example.com";
    emailInput.onfocus = function() { emailInput.style.borderColor = ACCENT; };
    emailInput.onblur = function() { emailInput.style.borderColor = BORDER; };
    card.appendChild(emailInput);

    /* send button */
    var btnSend = document.createElement("button");
    btnSend.style.cssText = "width:100%;margin-top:16px;padding:12px;border:0;border-radius:12px;background:" + ACCENT + ";color:#fff;font-size:14px;font-weight:500;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;transition:opacity .15s";
    btnSend.onmouseenter = function() { btnSend.style.opacity = "0.85"; };
    btnSend.onmouseleave = function() { btnSend.style.opacity = "1"; };
    btnSend.innerHTML = '<svg width="18" height="18" fill="none" stroke="#fff" stroke-width="1.5" viewBox="0 0 24 24"><path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/></svg> ' + T("Отправить", "Send");
    card.appendChild(btnSend);

    wrap.appendChild(card);

    /* recipients info */
    var info = document.createElement("div");
    info.style.cssText = "font-size:12px;color:#666;line-height:1.5";
    info.innerHTML = T("Письмо откроется в вашем почтовом приложении. Также можно написать напрямую: ", "The email will open in your mail app. You can also write directly: ") +
      '<a href="mailto:xmetalcore@outlook.com" style="color:#888;text-decoration:underline">xmetalcore@outlook.com</a>' +
      T(" или в группу ", " or in the group ") +
      '<a href="https://t.me/+qji9jQ68cWRmZDky" style="color:#888;text-decoration:underline">Telegram</a>';
    wrap.appendChild(info);

    /* send action — через Intent, т.к. window.open(mailto:) не работает в WebView */
    btnSend.onclick = function () {
      var text = textarea.value.trim();
      if (!text) {
        textarea.style.borderColor = "#d64545";
        textarea.focus();
        setTimeout(function() { textarea.style.borderColor = BORDER; }, 2000);
        return;
      }
      var catName = categories.filter(function(c) { return c.id === selectedCat; })[0];
      var subject = "[Leostryx] " + (catName ? catName.label : "");
      var body = text;
      if (emailInput.value.trim()) {
        body += "\n\n---\n" + T("Ответить на: ", "Reply to: ") + emailInput.value.trim();
      }
      var mailto = "mailto:xmetalcore@outlook.com?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
      /* Method 1: anchor click (WebView may handle mailto) */
      var a = document.createElement("a");
      a.href = mailto;
      document.body.appendChild(a);
      a.click();
      a.remove();
      /* Method 2: rish (Shizuku) → am start Intent */
      setTimeout(function () {
        var b = bridge();
        if (b) {
          var cmd = "rish -c \"am start -a android.intent.action.SENDTO -d '" + mailto.replace(/'/g, "'\\''") + "'\"";
          b.start("termrun", btoa(cmd));
        }
      }, 400);
    };

    hostEl.appendChild(wrap);
  }
  window.__agyFeedbackMount = openFeedbackSection;

  window.__agyToolsMount = function (el) {
    if (!el) return;
    host = el;
    if (root && root.parentElement === el && el.children.length === 1 && root.children.length > 0) return;
    el.innerHTML = "";
    root = document.createElement("div");
    root.className = "agy-tools";
    root.setAttribute("data-agy-no-translate", "");
    root.addEventListener("click", onClick);
    el.appendChild(root);
    // Re-attach to a job that was running when the page was closed.
    if (!job) {
      var saved = null;
      try { saved = JSON.parse(store("agyToolsJob") || "null"); } catch (e) {}
      if (saved && QUIET[saved.op]) {
        // Older builds saved read-only checks. Their jobs may have died without an exit code.
        store("agyToolsJob", null);
      } else if (saved && saved.id && bridge()) {
        job = { id: saved.id, op: saved.op, arg: saved.arg, label: saved.label, log: "", rc: "", t0: saved.t0 || Date.now() };
        lastLogChange = Date.now();
        logOpen = true;
        poll();
        if (job) probeRestoredJob(job);
      }
    }
    // Opening the catalog uses the saved snapshot; checks are user initiated.
    if (!loaded) loadCache();
    render();
    requestAnimationFrame(function () {
      if (root && root.isConnected && root.children.length === 0) render();
    });
  };
  var openToolsHost = document.querySelector(".agy-tools-host");
  if (openToolsHost) window.__agyToolsMount(openToolsHost);
})();


