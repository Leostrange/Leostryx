# agy-tools.sh — backend of Settings › Tools (Antigravity RU).
# Started only by the native AgyTools bridge:
#   bash agy-tools.sh <op> "<arg>"
# PREFIX/HOME come from the app; $PREFIX/etc/profile is already sourced.
# Machine-readable lines start with "@@" (parsed by agy_tools.js);
# everything else is the human log shown in the UI.
set -u
trap '' 36 37 2>/dev/null || true
if [ -n "${PREFIX:-}" ] && [ -d "$PREFIX/lib" ]; then
    export LD_LIBRARY_PATH="$PREFIX/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
fi
OP="${1:-}"
shift 1 2>/dev/null || true
ARG="$*"

# Язык интерфейса. Приложение пишет его в "$HOME/.agy_lang" (op setlang) при
# каждом монтировании настроек, поэтому фоновые операции (уведомления в шторке,
# сообщения об ошибках) говорят на том же языке, что и остальной UI.
AGY_LANG="${AGY_LANG:-}"
if [ -z "$AGY_LANG" ]; then
    AGY_LANG="$(head -c 8 "$HOME/.agy_lang" 2>/dev/null || true)"
fi
case "$AGY_LANG" in
    ru|en) ;;
    *)
        case "${LANG:-}" in
            ru*|*_RU*) AGY_LANG="ru" ;;
            *)         AGY_LANG="ru" ;;
        esac
        ;;
esac
export AGY_LANG

# L "русский" "english" — выбрать строку под текущий язык интерфейса.
L() {
    if [ "$AGY_LANG" = "en" ]; then printf '%s' "$2"; else printf '%s' "$1"; fi
}

op_setlang() {
    case "${ARG:-}" in
        ru|en) printf '%s' "$ARG" > "$HOME/.agy_lang" 2>/dev/null || true ;;
        *) : ;;
    esac
    say "@@LANG $AGY_LANG"
}

SDK="$HOME/android-sdk"
CMDLINE_URL="https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip"
NDK_REPO="lzhiyong/termux-ndk"
NDK_CUSTOM_REPO="HomuHomu833/android-ndk-custom"
ENVF="$PREFIX/etc/profile.d/60-agy-android.sh"
AGENTS="$PREFIX/etc/antigravity/AGENTS.md"
# JVM trust store normalisation (see AgyTruststore.java for the rationale).
AGY_SELF_DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd)"
TS_DIR="$PREFIX/etc/antigravity/truststore"
TS_SRC="$AGY_SELF_DIR/AgyTruststore.java"
# The native bridge stages only this shell script, not its sibling Java source.
[ -f "$TS_SRC" ] || TS_SRC="$HOME/web/AgyTruststore.java"
TS_OUT="$TS_DIR/cacerts.jks"

say()  { printf '%s\n' "$*"; }
step() { printf '\n== %s\n' "$*"; }
fail() { printf '@@error %s\n' "$*"; exit 1; }

# jvm_env_ensure — guarantee the JVM sandbox flags even in a stale shell.
# $PREFIX/etc/profile.d/65-agy-jvm.sh only runs for fresh login shells. The
# AgyTools bridge and the background daemon inherit whatever environment the
# app had at launch, and before this fix that environment carried
# -Duser.home but NOT -Djavax.net.ssl.trustStore. The JVM then falls back to a
# bundled cacerts it cannot open (PKCS12 protected by "changeit", default
# password is empty) -> ZERO trust anchors -> every Gradle/Maven HTTPS call
# dies with "the trustAnchors parameter must be non-empty".
# Repair it in-process so downloads work no matter how we were started.
jvm_env_ensure() {
    local c store="" pass="" magic add="" selfsuff=""
    for c in "${JAVA_HOME:-}/lib/security/cacerts" \
             "$PREFIX/lib/jvm/java-21-openjdk/lib/security/cacerts" \
             "$PREFIX/lib/jvm/java-17-openjdk/lib/security/cacerts" \
             "$PREFIX/etc/tls/certs/java/cacerts"
    do
        [ -f "$c" ] || continue
        store="$c"
        magic="$(od -An -tx1 -N4 "$c" 2>/dev/null | tr -d ' \n')"
        case "$magic" in
            feedfeed)
                pass=""                     # JKS keeps the default (empty) password
                # The JDK's own store, once normalised by jvm_truststore_normalize,
                # is an empty-password JKS: a default JVM opens it with no flags at
                # all, and forcing trustStorePassword would only break the MAC.
                case "$c" in */lib/security/cacerts) selfsuff=1 ;; esac
                ;;
            *) pass="changeit" ;;           # Termux PKCS12 stores
        esac
        break
    done
    case "${JAVA_TOOL_OPTIONS:-}" in
        *-Duser.home=*) : ;;
        *) add="$add -Duser.home=$HOME" ;;
    esac
    case "${JAVA_TOOL_OPTIONS:-}" in
        *-Djava.io.tmpdir=*) : ;;
        *) add="$add -Djava.io.tmpdir=$PREFIX/tmp" ;;
    esac
    if [ -n "$store" ] && [ -z "$selfsuff" ]; then
        case "${JAVA_TOOL_OPTIONS:-}" in
            *-Djavax.net.ssl.trustStore=*) : ;;
            *) add="$add -Djavax.net.ssl.trustStore=$store -Djavax.net.ssl.trustStorePassword=$pass" ;;
        esac
    fi
    if [ -n "$add" ]; then
        export JAVA_TOOL_OPTIONS="${add# }${JAVA_TOOL_OPTIONS:+ $JAVA_TOOL_OPTIONS}"
    fi
}
jvm_env_ensure

# ------------------------------------------------------------ JVM trust store
# The flags above only reach processes that source profile.d or call this
# script. The app core forks JVMs with the environment it had at launch, and
# that environment carries -Duser.home but no truststore flags — so those JVMs
# open the bundled PKCS12 cacerts with an EMPTY password, get ZERO anchors and
# fail every HTTPS call with:
#   InvalidAlgorithmParameterException: the trustAnchors parameter must be non-empty
# (measured: Gradle resolved nothing from Maven Central/Google until this was
# fixed; `verify jvm` was green because the flags made the check pass).
# The durable fix is to normalise the store itself: merge every CA bundle we
# have into one JKS written with an empty password — the only encoding a
# default JVM opens with all certificates intact (PKCS12 re-encoded with an
# empty password reloads with 0 entries) — and install it as the JDK default.
ts_magic() { od -An -tx1 -N4 "$1" 2>/dev/null | tr -d ' \n'; }

jdk_home_active() { # -> the JDK a plain `java` resolves to
    local j
    for j in "${JAVA_HOME:-}" "$PREFIX/lib/jvm/java-21-openjdk" "$PREFIX/lib/jvm/java-17-openjdk"; do
        [ -n "$j" ] && [ -x "$j/bin/java" ] && { printf '%s' "$j"; return 0; }
    done
    return 1
}

ts_compile() { # compile AgyTruststore once, portable across every installed JDK
    local cls="$TS_DIR/AgyTruststore.class" rel="" v
    [ -f "$TS_SRC" ] || return 1
    # A class built by JDK 21 is version 65 and JDK 17 refuses to load it
    # (UnsupportedClassVersionError: file version 65, runtime accepts 61).
    # The helper uses Java 7+ syntax only, so target 11 — loadable by 11/17/21/25
    # — and fall back only when this javac does not know that release.
    if [ -f "$cls" ] && [ ! "$TS_SRC" -nt "$cls" ]; then
        case "$(cat "$TS_DIR/AgyTruststore.release" 2>/dev/null)" in
            8|11|17) return 0 ;;
            # Compiled without a release flag: accept only when the class is
            # still loadable by Java 17 (61) and newer.
            default) case "$(ts_class_version "$cls")" in 0|5[0-9]|6[0-9]) return 0 ;; esac ;;
        esac
    fi
    mkdir -p "$TS_DIR" 2>/dev/null || return 1
    for rel in 11 17 8 ""; do
        v=""
        [ -n "$rel" ] && v="--release $rel"
        # shellcheck disable=SC2086
        javac $v -d "$TS_DIR" "$TS_SRC" >/dev/null 2>&1 && break
    done
    [ -f "$cls" ] || return 1
    printf '%s\n' "${rel:-default}" > "$TS_DIR/AgyTruststore.release" 2>/dev/null
    [ -f "$cls" ]
}

# ts_class_version <class> -> major class-file version (65 for Java 21, 61 for 17)
ts_class_version() {
    od -An -tu1 -j7 -N1 "$1" 2>/dev/null | tr -d ' \n' | sed 's/^$/0/'
}

ts_java() { java -cp "$TS_DIR" AgyTruststore "$@"; }

ts_selfsuff() { # <store> -> 0 when a flag-free JVM opens it with all certs
    [ -f "$1" ] || return 1
    [ "$(ts_magic "$1")" = feedfeed ] || return 1
    [ "$(stat -c %s "$1" 2>/dev/null || echo 0)" -ge 100000 ] 2>/dev/null
}

# jdk_list — every JDK under $PREFIX/lib/jvm in a stable order.
jdk_list() {
    local j
    for j in "$PREFIX"/lib/jvm/java-*-openjdk; do
        [ -x "$j/bin/java" ] && printf '%s\n' "$j"
    done
}

# ts_store_of <jdk> — the cacerts path of a JDK, following a link only when it
# resolves inside our prefix. A dangling link (packages built for Termux point
# at /data/data/com.termux/..., which does not exist here) yields the path
# itself so the caller can replace it.
ts_store_of() { printf '%s' "$1/lib/security/cacerts"; }

# ts_source <path> — add <path> to the union sources when it is a real store.
ts_source() {
    local p="$1" magic
    [ -f "$p" ] || return 0
    [ -s "$p" ] || return 0
    magic="$(ts_magic "$p")"
    case "$magic" in
        feedfeed) printf 'JKS:-:%s\n' "$p" ;;
        3083*|3082*) printf 'PKCS12:changeit:%s\n' "$p" ;;
    esac
}

jvm_truststore_normalize() { # -> 0 when this run installed/repaired at least one store
    local jdk ts out n spec fixed=0
    local -a specs=()

    # The Termux CA bundle is the most complete source and it is a plain JKS.
    while IFS= read -r spec; do specs+=("$spec"); done <<EOF
$(ts_source "$PREFIX/etc/tls/certs/java/cacerts")
$(ts_source "$PREFIX/etc/ssl/certs/java/cacerts")
EOF

    # Per-JDK stores (and their PKCS12 backups) are merged in as well, so a JDK
    # that already has anchors does not lose them.
    while IFS= read -r jdk; do
        ts="$(ts_store_of "$jdk")"
        if [ -L "$ts" ]; then
            case "$(readlink -f "$ts" 2>/dev/null)" in
                "$PREFIX"/*) while IFS= read -r spec; do specs+=("$spec"); done <<EOF
$(ts_source "$(readlink -f "$ts")")
EOF
                ;;
            esac
        else
            while IFS= read -r spec; do specs+=("$spec"); done <<EOF
$(ts_source "$ts")
$(ts_source "$ts.pkcs12.orig")
EOF
        fi
    done < <(jdk_list)

    # Deduplicate source paths while keeping order.
    local -a uniq=()
    local seen=" "
    for spec in "${specs[@]}"; do
        [ -n "$spec" ] || continue
        case "$seen" in *" $spec "*) continue ;; esac
        seen="$seen$spec "
        uniq+=("$spec")
    done
    [ "${#uniq[@]}" -gt 0 ] || return 1
    ts_compile || return 1
    out="$(ts_java union "$TS_OUT" "${uniq[@]}" 2>&1)" || return 1
    n="$(printf '%s\n' "$out" | sed -n 's/^@@entries \([0-9][0-9]*\)$/\1/p' | tail -n1)"
    [ "${n:-0}" -ge 100 ] 2>/dev/null || return 1

    while IFS= read -r jdk; do
        ts="$(ts_store_of "$jdk")"
        ts_selfsuff "$ts" && continue          # already an empty-password JKS
        # Keep the original once. A symlink is not backed up: its target may
        # live in another sandbox and copying it would only copy brokenness.
        if [ -f "$ts" ] && [ ! -L "$ts" ] && [ ! -f "$ts.pkcs12.orig" ]; then
            cp -f "$ts" "$ts.pkcs12.orig" 2>/dev/null || :
        fi
        mkdir -p "$(dirname "$ts")" 2>/dev/null || continue
        # Never write through a foreign link: replace it with a real file.
        [ -L "$ts" ] && rm -f "$ts" 2>/dev/null
        cp -f "$TS_OUT" "$ts" 2>/dev/null || continue
        # Prove it with the environment a Gradle daemon actually gets: no flags.
        if ! env -u JAVA_TOOL_OPTIONS -u _JAVA_OPTIONS "$jdk/bin/java" -cp "$TS_DIR" AgyTruststore defcheck >/dev/null 2>&1; then
            if [ -f "$ts.pkcs12.orig" ]; then
                cp -f "$ts.pkcs12.orig" "$ts" 2>/dev/null
            fi
            continue
        fi
        fixed=$((fixed + 1))
    done < <(jdk_list)
    [ "$fixed" -gt 0 ]
}

# pkg_retry <cmd...> — retry a pkg/network command on transient failures.
# Mobile/VPN links routinely reset connections (curl error 35 "Recv failure"),
# which pkg surfaces as "download failed"; most installs succeed on a retry.
pkg_retry() {
    local n=1 max=3 rc refreshed=0
    if [ "${1:-}" = pkg ] && { [ "${2:-}" = install ] || [ "${2:-}" = upgrade ]; }; then
        local fetch_dst="$PREFIX/libexec/pkg/lib/fetch.sh"
        if [ -f "$fetch_dst" ]; then
            local fetch_tmp="$fetch_dst.agy-new.$$"
            printf '#!%s/bin/bash\n' "$PREFIX" > "$fetch_tmp"
            cat >> "$fetch_tmp" <<'AGY_PKG_FETCH_EOF'
# fetch.sh -- download with sha256 verification and cache.
# Requires curl, sha256sum, log, die.

# human_size BYTES
human_size() {
    local bytes="$1"
    if [ -z "$bytes" ] || [ "$bytes" -le 0 ] 2>/dev/null; then
        echo ""
    elif [ "$bytes" -ge 1048576 ]; then
        awk -v b="$bytes" 'BEGIN { printf "%.1f MB", b / 1048576 }'
    elif [ "$bytes" -ge 1024 ]; then
        awk -v b="$bytes" 'BEGIN { printf "%d kB", (b + 1023) / 1024 }'
    else
        printf '%d B' "$bytes"
    fi
}

# fetch URL SHA256 OUT [SIZE] [GET_INDEX]
fetch() {
    local url="$1" sha="$2" out="$3" size="${4:-}" idx="${5:-1}" have sz_str="" http_code curl_status
    if [ -f "$out" ] && [ -n "$sha" ]; then
        have="$(sha256sum "$out" | cut -d' ' -f1)"
        if [ "$have" = "$sha" ]; then
            return 0
        fi
    fi
    mkdir -p "$(dirname "$out")"
    if [ -n "$size" ]; then
        sz_str=" [$(human_size "$size")]"
    fi
    printf 'Get:%s %s%s\n' "$idx" "$url" "$sz_str"
    # Do not retry a permanent HTTP 404 six times. The caller can refresh
    # repository metadata once and retry the package using the new index.
    http_code=$(curl -# -fL --retry 3 --retry-delay 2 --retry-max-time 120 \
        --connect-timeout 20 --speed-limit 1024 --speed-time 45 --cacert "$PKG_CERT" -o "$out.part" \
        -w '%{http_code}' "$url") && curl_status=0 || curl_status=$?
    # The index contains a SHA-256, so an identical package can be fetched
    # safely from this listed Termux mirror if the primary returns 404.
    if [ "$curl_status" -ne 0 ] && [ "$http_code" = 404 ] && [ -n "$sha" ]; then
        case "$url" in
            https://packages-cf.termux.dev/apt/termux-main/*|https://packages.termux.dev/apt/termux-main/*)
                local rel mirror_url
                rel="${url#*/apt/termux-main/}"
                mirror_url="https://mirrors.bfsu.edu.cn/termux/apt/termux-main/$rel"
                printf 'Primary returned 404; trying a listed Termux mirror.\n' >&2
                rm -f "$out.part"
                http_code=$(curl -# -fL --retry 2 --retry-delay 2 --retry-max-time 120 \
                    --connect-timeout 20 --speed-limit 1024 --speed-time 45 --cacert "$PKG_CERT" -o "$out.part" \
                    -w '%{http_code}' "$mirror_url") && curl_status=0 || curl_status=$?
                ;;
        esac
    fi
    if [ "$curl_status" -ne 0 ]; then
        rm -f "$out.part"
        if [ "$http_code" = 404 ]; then
            printf 'pkg: error: HTTP 404: %s\n' "$url" >&2
            exit 44
        fi
        die "download failed: $url (curl $curl_status, HTTP ${http_code:-unknown})"
    fi
    if [ -n "$sha" ]; then
        have="$(sha256sum "$out.part" | cut -d' ' -f1)"
        [ "$have" = "$sha" ] || { rm -f "$out.part"; die "sha256 mismatch $(basename "$out"): got $have want $sha"; }
    fi
    mv "$out.part" "$out"
}
AGY_PKG_FETCH_EOF
            if cmp -s "$fetch_tmp" "$fetch_dst"; then rm -f "$fetch_tmp"; else mv -f "$fetch_tmp" "$fetch_dst" || { rm -f "$fetch_tmp"; return 1; }; fi
        fi
    fi
    while :; do
        # Bound a stalled install in the native process, not just in the UI.
        # The next queued item starts only after this command has exited.
        if [ "${1:-}" = python3 ] && [ "${2:-}" = -m ] && [ "${3:-}" = pip ]; then
            local pip_log="$PREFIX/tmp/agy-pip-$$-$n.log"
            mkdir -p "$PREFIX/tmp"
            set -o pipefail
            timeout --signal=TERM --kill-after=15s 600 "$@" 2>&1 | tee "$pip_log"
            rc=$?
            set +o pipefail
            if [ "$rc" -eq 0 ]; then
                rm -f "$pip_log"
                return 0
            fi
            if [ "$rc" -eq 124 ] || [ "$rc" -eq 137 ]; then
                rm -f "$pip_log"
                step "installation timed out; continuing with the next selected component"
                return "$rc"
            fi
            # Deterministic build/resolution errors never heal on retry; fail fast.
            if grep -qE 'Failed to build|platform android is not supported|No matching distribution found|ResolutionImpossible|subprocess-exited-with-error' "$pip_log" 2>/dev/null; then
                rm -f "$pip_log"
                return "$rc"
            fi
            rm -f "$pip_log"
        elif { [ "${1:-}" = pkg ] && { [ "${2:-}" = install ] || [ "${2:-}" = update ]; }; } || { [ "${1:-}" = npm ] && [ "${2:-}" = install ]; }; then
            local limit=900
            [ "${1:-}" = pkg ] && [ "${2:-}" = update ] && limit=300
            timeout --signal=TERM --kill-after=15s "$limit" "$@" && return 0 || rc=$?
        else
            "$@" && return 0 || rc=$?
        fi
        if [ "$rc" -eq 124 ] || [ "$rc" -eq 137 ]; then
            step "installation timed out; continuing with the next selected component"
            return "$rc"
        fi
        if [ "$rc" -eq 44 ]; then
            if [ "$refreshed" -eq 0 ] && [ "${1:-}" = pkg ] && [ "${2:-}" = install ]; then
                refreshed=1
                step "Package not found (HTTP 404); refreshing repository index once"
                pkg update || return 44
                continue
            fi
            return 44
        fi
        [ "$n" -ge "$max" ] && return 1
        n=$((n + 1))
        step "transient failure, retry $n/$max"
        sleep $((n * 3))
    done
}

index_fresh() {
    # pkg index younger than 6 hours?
    local f
    f="$(ls -t "$PREFIX"/var/lib/pkg/index/repo.*.Packages "$HOME"/.pkg/index/repo.*.Packages 2>/dev/null | head -n1)"
    [ -n "$f" ] || return 1
    [ -n "$(find "$f" -mmin -360 2>/dev/null)" ]
}
ensure_index() {
    if ! index_fresh; then
        step "pkg update"
        pkg_retry pkg update || fail "pkg update"
    fi
}

# ------------------------------------------------------------ fix18: env / JDK / NDK / CMake
# State files for the explicit JDK / NDK choices made in Settings > Tools.
# They live next to the AGP state so they survive AGENTS.md rewrites.
JAVA_STATE="$HOME/.gemini/config/agy-java.state"
NDK_STATE="$HOME/.gemini/config/agy-ndk.state"

java_home_of() { printf '%s' "$PREFIX/lib/jvm/java-$1-openjdk"; }
java_state_read() {
    local v=""
    [ -r "$JAVA_STATE" ] && v="$(tr -d '[:space:]' < "$JAVA_STATE" 2>/dev/null)"
    case "$v" in 17|21) printf '%s' "$v" ;; esac
}
# java_pin_project — `java=17` from <project>/.agy-toolchain (may be empty).
# toolchain_pin is defined further down; bash resolves it at call time, and
# every caller runs after the whole script has been read.
java_pin_project() {
    local v=""
    if [ "$(type -t toolchain_pin 2>/dev/null || true)" = function ]; then
        v="$(toolchain_pin java)"
    fi
    case "$v" in 17|21) printf '%s' "$v" ;; esac
}
# java_resolve_version [global] — the JDK version that should be active.
# Priority: $AGY_JAVA_VERSION -> project pin java= (skipped with "global",
# e.g. for the $PREFIX/bin/java symlink) -> UI switch state -> a valid
# inherited JAVA_HOME -> 21 -> 17. Prints nothing when no JDK is installed.
java_resolve_version() {
    local v=""
    case "${AGY_JAVA_VERSION:-}" in 17|21) v="$AGY_JAVA_VERSION" ;; esac
    [ -n "$v" ] || [ "${1:-}" = global ] || v="$(java_pin_project)"
    [ -n "$v" ] || v="$(java_state_read)"
    if [ -n "$v" ] && [ -x "$(java_home_of "$v")/bin/java" ]; then
        printf '%s' "$v"; return 0
    fi
    case "${JAVA_HOME:-}" in
        */java-17-openjdk) [ -x "$JAVA_HOME/bin/java" ] && { printf '17'; return 0; } ;;
        */java-21-openjdk) [ -x "$JAVA_HOME/bin/java" ] && { printf '21'; return 0; } ;;
    esac
    for v in 21 17; do
        [ -x "$(java_home_of "$v")/bin/java" ] && { printf '%s' "$v"; return 0; }
    done
    return 1
}
java_resolve_home() { # [global]
    local v
    v="$(java_resolve_version "${1:-}")" || return 1
    java_home_of "$v"
}

# --- NDK versions -----------------------------------------------------------
# The Termux NDK unpacks as $SDK/ndk/android-ndk-r29, but Gradle/AGP and
# sdkmanager look for $SDK/ndk/<Pkg.Revision> (29.0.14206865, 27.2.12479018).
# Keep both names as symlinks to the one real directory, whichever it is.
ndk_revision_of() { # dir -> Pkg.Revision or ""
    [ -f "$1/source.properties" ] || return 0
    sed -n 's/^[[:space:]]*Pkg\.Revision[[:space:]]*=[[:space:]]*\([0-9][0-9.]*\).*/\1/p' \
        "$1/source.properties" 2>/dev/null | head -n1
}
ndk_name_of_revision() { # 27.2.12479018 -> android-ndk-r27c, 29.0.x -> android-ndk-r29
    local major minor suffix=""
    major="${1%%.*}"
    minor="${1#*.}"; minor="${minor%%.*}"
    case "$minor" in
        0|"") suffix="" ;;
        1) suffix="b" ;; 2) suffix="c" ;; 3) suffix="d" ;; 4) suffix="e" ;;
        *) suffix="" ;;
    esac
    printf 'android-ndk-r%s%s' "$major" "$suffix"
}
ndk_real_dirs() { # real (non-symlink) NDK dirs, one per line
    local d
    for d in "$SDK"/ndk/*/; do
        d="${d%/}"
        [ -d "$d" ] && [ ! -L "$d" ] && [ -f "$d/source.properties" ] && printf '%s\n' "$d"
    done
}
# ndk_dir_for <r29|29|29.0.14206865|r27c|27.2|27.2.12479018> -> dir or rc!=0
ndk_dir_for() {
    local q="$1" d rev name
    q="${q#android-ndk-}"; q="${q#ndk-}"
    for d in $(ndk_real_dirs); do
        rev="$(ndk_revision_of "$d")"
        name="$(ndk_name_of_revision "$rev")"; name="${name#android-ndk-}"
        case "$q" in
            "$rev"|"$name"|"r${rev%%.*}"|"${rev%%.*}") printf '%s' "$d"; return 0 ;;
        esac
        # Prefix forms: 27.2 matches 27.2.12479018, 29.0 matches 29.0.14206865.
        case "$rev" in "$q".*) printf '%s' "$d"; return 0 ;; esac
    done
    return 1
}
ndk_state_read() {
    local v=""
    [ -r "$NDK_STATE" ] && v="$(tr -d '[:space:]' < "$NDK_STATE" 2>/dev/null)"
    case "$v" in [0-9]*[0-9]) printf '%s' "$v" ;; esac
}
# ndk_active_dir — state choice if still installed, else highest revision.
ndk_active_dir() {
    local st d rev best="" bestrev=""
    st="$(ndk_state_read)"
    if [ -n "$st" ]; then
        d="$(ndk_dir_for "$st")" && { printf '%s' "$d"; return 0; }
    fi
    for d in $(ndk_real_dirs); do
        rev="$(ndk_revision_of "$d")"
        [ -n "$rev" ] || continue
        if [ -z "$bestrev" ] || [ "$(printf '%s\n%s\n' "$bestrev" "$rev" | sort -V | tail -n1)" = "$rev" ]; then
            best="$d"; bestrev="$rev"
        fi
    done
    [ -n "$best" ] && { printf '%s' "$best"; return 0; }
    return 1
}
# ensure_ndk_links — revision <-> android-ndk-rXX symlinks + ndk-bundle.
# Returns 0 only when something changed (selfheal counting convention).
ensure_ndk_links() {
    local changed=1 d rev name base link target active
    [ -d "$SDK/ndk" ] || return 1
    for d in $(ndk_real_dirs); do
        rev="$(ndk_revision_of "$d")"
        [ -n "$rev" ] || continue
        base="$(basename "$d")"
        name="$(ndk_name_of_revision "$rev")"
        for link in "$rev" "$name"; do
            [ "$link" = "$base" ] && continue
            target="$SDK/ndk/$link"
            if [ -L "$target" ]; then
                [ "$(readlink "$target")" = "$base" ] && continue
                # Only repoint links that stay inside $SDK/ndk (ours).
                case "$(readlink "$target")" in */*) continue ;; esac
                ln -sfn "$base" "$target" && changed=0
            elif [ ! -e "$target" ]; then
                ln -s "$base" "$target" && changed=0
            fi
        done
    done
    active="$(ndk_active_dir)" || active=""
    if [ -n "$active" ]; then
        target="$SDK/ndk-bundle"
        if [ -L "$target" ]; then
            if [ "$(readlink "$target")" != "ndk/$(basename "$active")" ]; then
                case "$(readlink "$target")" in ndk/*) ln -sfn "ndk/$(basename "$active")" "$target" && changed=0 ;; esac
            fi
        elif [ ! -e "$target" ]; then
            ln -s "ndk/$(basename "$active")" "$target" && changed=0
        fi
    fi
    return "$changed"
}

# --- CMake SDK bridge -------------------------------------------------------
# AGP's externalNativeBuild looks for $SDK/cmake/3.22.1/bin/cmake (its
# default) and prefab/AGP may ask for the version matching the project.
# The SDK cmake binaries are x86_64 and cannot run here; the native ARM64
# pkg cmake/ninja can. Bridge both 3.22.1 and the system cmake version.
cmake_system_version() {
    [ -x "$PREFIX/bin/cmake" ] || return 1
    "$PREFIX/bin/cmake" --version 2>/dev/null | head -n1 | sed -n 's/^cmake version \([0-9][0-9.]*\).*/\1/p'
}
ensure_cmake_bridge_one() { # version -> 0 when changed
    local ver="$1" dir="$SDK/cmake/$1" changed=1 t major minor micro rest
    [ -x "$PREFIX/bin/cmake" ] || return 1
    # A real sdkmanager cmake (real file, not our symlink) is left alone.
    if [ -e "$dir/bin/cmake" ] && [ ! -L "$dir/bin/cmake" ]; then return 1; fi
    mkdir -p "$dir/bin" || return 1
    for t in cmake ninja ctest cpack; do
        [ -x "$PREFIX/bin/$t" ] || continue
        if [ "$(readlink "$dir/bin/$t" 2>/dev/null || true)" != "$PREFIX/bin/$t" ]; then
            if [ -e "$dir/bin/$t" ] && [ ! -L "$dir/bin/$t" ]; then continue; fi
            ln -sf "$PREFIX/bin/$t" "$dir/bin/$t" && changed=0
        fi
    done
    major="${ver%%.*}"; rest="${ver#*.}"; minor="${rest%%.*}"; micro="${rest#*.}"; micro="${micro%%.*}"
    case "$micro" in ''|*[!0-9]*) micro=0 ;; esac
    local pkg_tmp="$PREFIX/tmp/.agy-cmake-pkg-$$-$ver"
    mkdir -p "$PREFIX/tmp"
    cat > "$pkg_tmp" <<EOF
<?xml version="1.0" encoding="UTF-8" standalone="yes"?><ns2:repository xmlns:ns2="http://schemas.android.com/repository/android/common/02" xmlns:ns3="http://schemas.android.com/repository/android/generic/02" xmlns:ns4="http://schemas.android.com/sdk/android/repo/addon2/03" xmlns:ns5="http://schemas.android.com/sdk/android/repo/repository2/03" xmlns:ns6="http://schemas.android.com/sdk/android/repo/sys-img2/03"><license id="android-sdk-license" type="text">Android SDK License</license><localPackage path="cmake;$ver" obsolete="false"><type-details xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:type="ns3:genericDetailsType"/><revision><major>$major</major><minor>$minor</minor><micro>$micro</micro></revision><display-name>CMake $ver</display-name><uses-license ref="android-sdk-license"/></localPackage></ns2:repository>
EOF
    # Keep a real package.xml; replace only ours / a stale revision.
    if [ -f "$dir/package.xml" ] && grep -q "cmake;$ver" "$dir/package.xml" 2>/dev/null; then
        rm -f "$pkg_tmp"
    else
        mv -f "$pkg_tmp" "$dir/package.xml" && changed=0
    fi
    local sp="$dir/source.properties" sp_tmp="$PREFIX/tmp/.agy-cmake-sp-$$-$ver"
    cat > "$sp_tmp" <<EOF
Pkg.UserSrc=false
Pkg.Revision=$ver
# AGY-CMAKE-BRIDGE: bin/cmake and bin/ninja are symlinks to the native
# ARM64 pkg build in $PREFIX/bin; the SDK x86_64 build cannot run here.
EOF
    if cmp -s "$sp_tmp" "$sp"; then rm -f "$sp_tmp"; else mv -f "$sp_tmp" "$sp" && changed=0; fi
    return "$changed"
}
ensure_cmake_bridge() { # -> 0 when changed
    local changed=1 sysver
    [ -x "$PREFIX/bin/cmake" ] || return 1
    ensure_cmake_bridge_one "3.22.1" && changed=0
    sysver="$(cmake_system_version)"
    if [ -n "$sysver" ] && [ "$sysver" != "3.22.1" ]; then
        ensure_cmake_bridge_one "$sysver" && changed=0
    fi
    return "$changed"
}

# --- shell hooks ------------------------------------------------------------
# profile.d only runs for login shells. run_command and other core shells
# are usually non-interactive/non-login, so the Android env never arrived
# there (JAVA_TOOL_OPTIONS did, because the app exports it itself).
# Every channel still in our power:
#   * BASH_ENV / ENV exported by the loader and by every runtime bridge,
#     so child bash/sh processes re-source the loader automatically;
#   * a runtime/bin/bash bridge (BRIDGED) that loads the env first;
#   * guarded hooks in the rc files interactive/login shells do read.
ensure_shell_hooks() { # -> 0 when changed
    local changed=1 f line
    line="[ -f \"$ENVF\" ] && . \"$ENVF\" # AGY-ENV-HOOK"
    for f in "$HOME/.bashrc" "$HOME/.bash_profile" "$HOME/.profile" \
             "$HOME/.zshrc" "$HOME/.zprofile" "$PREFIX/etc/bash.bashrc"; do
        mkdir -p "$(dirname "$f")" 2>/dev/null || continue
        if [ -f "$f" ] && grep -q 'AGY-ENV-HOOK' "$f" 2>/dev/null; then
            # Repoint a stale hook (prefix moved) instead of duplicating it.
            if ! grep -qF "$line" "$f" 2>/dev/null; then
                grep -v 'AGY-ENV-HOOK' "$f" > "$f.agy-tmp" 2>/dev/null && printf '%s\n' "$line" >> "$f.agy-tmp" && mv -f "$f.agy-tmp" "$f" && changed=0
            fi
            continue
        fi
        printf '\n%s\n' "$line" >> "$f" 2>/dev/null && changed=0
    done
    # fish cannot source POSIX sh; export the same variables natively.
    local fishcfg="$HOME/.config/fish/config.fish"
    if [ -d "$HOME/.config/fish" ] || command -v fish >/dev/null 2>&1; then
        mkdir -p "$(dirname "$fishcfg")" 2>/dev/null
        if ! grep -q 'AGY-ENV-HOOK' "$fishcfg" 2>/dev/null; then
            cat >> "$fishcfg" <<EOF

# AGY-ENV-HOOK
set -gx ANDROID_HOME "$SDK"
set -gx ANDROID_SDK_ROOT "$SDK"
set -gx GRADLE_USER_HOME "\$HOME/.gradle"
set -gx BASH_ENV "$ENVF"
set -gx ENV "$ENVF"
EOF
            changed=0
        fi
    fi
    return "$changed"
}

# rish_bin_find — Shizuku rish, wherever it was dropped.
rish_bin_find() {
    local cand
    for cand in "$(command -v rish 2>/dev/null || true)" \
                "$PREFIX/bin/rish" "$HOME/usr/bin/rish" \
                "$PREFIX/../runtime/bin/rish"; do
        if [ -n "$cand" ] && [ -x "$cand" ]; then printf '%s' "$cand"; return 0; fi
    done
    return 1
}

write_env() {
    mkdir -p "$(dirname "$ENVF")" "$PREFIX/tmp"
    local env_tmp="$PREFIX/tmp/.agy-envf-$$-$RANDOM" changed=0
    local ndk_active="" ndk_rev=""
    ndk_active="$(ndk_active_dir)" || ndk_active=""
    [ -n "$ndk_active" ] && ndk_rev="$(ndk_revision_of "$ndk_active")"
    # The generated loader is POSIX sh and idempotent: BASH_ENV/ENV make
    # every child bash/sh re-source it, so PATH must not grow per nesting.
    # JAVA_HOME resolution inside it: $AGY_JAVA_VERSION -> project pin
    # java=17|21 in .agy-toolchain -> UI switch state -> valid inherited
    # JAVA_HOME -> 21 -> 17.
    cat > "$env_tmp" <<EOF
# Written by Settings › Tools. Android SDK / NDK / Java for shells and Gradle.
# Loaded by: login shells (profile.d), interactive shells (rc hooks),
# non-interactive bash/sh children (BASH_ENV/ENV below) and every
# runtime/bin bridge. Safe to source repeatedly.
[ -n "\${HOME:-}" ] || export HOME="$HOME"
export ANDROID_HOME="$SDK"
export ANDROID_SDK_ROOT="$SDK"
export GRADLE_USER_HOME="\$HOME/.gradle"
export BASH_ENV="$ENVF"
export ENV="$ENVF"
_agy_path_prepend() { case ":\$PATH:" in *":\$1:"*) ;; *) PATH="\$1:\$PATH" ;; esac; }
_agy_path_append() { case ":\$PATH:" in *":\$1:"*) ;; *) PATH="\$PATH:\$1" ;; esac; }
# The loader itself needs sed/tr/head below; a bare run_command PATH may
# not contain the prefix yet.
_agy_path_prepend "$PREFIX/bin"
_agy_path_append "/system/bin"
[ -d "$SDK/cmdline-tools/latest/bin" ] && _agy_path_append "$SDK/cmdline-tools/latest/bin"
if [ -n "$ndk_active" ] && [ -d "$ndk_active" ]; then
    export ANDROID_NDK_HOME="$ndk_active" ANDROID_NDK_ROOT="$ndk_active" ANDROID_NDK="$ndk_active"
else
    for _agy_d in "$SDK"/ndk/*/; do
        [ -d "\$_agy_d" ] && [ -f "\${_agy_d}source.properties" ] && export ANDROID_NDK_HOME="\${_agy_d%/}" ANDROID_NDK_ROOT="\${_agy_d%/}" ANDROID_NDK="\${_agy_d%/}"
    done
    unset _agy_d
fi
[ -n "\${ANDROID_NDK_HOME:-}" ] && _agy_path_append "\$ANDROID_NDK_HOME"
[ -d "$SDK/cmake/3.22.1/bin" ] && export ANDROID_CMAKE_HOME="$SDK/cmake/3.22.1"
_agy_jv=""
case "\${AGY_JAVA_VERSION:-}" in 17|21) _agy_jv="\$AGY_JAVA_VERSION" ;; esac
if [ -z "\$_agy_jv" ]; then
    for _agy_f in "\$PWD/.agy-toolchain" "\${AGY_PROJECT_DIR:-}/.agy-toolchain"; do
        [ -r "\$_agy_f" ] || continue
        _agy_jv="\$(sed -n 's/^[[:space:]]*java[[:space:]]*=[[:space:]]*\\(17\\|21\\).*/\\1/p' "\$_agy_f" 2>/dev/null | head -n1)"
        [ -n "\$_agy_jv" ] && break
    done
    unset _agy_f
fi
if [ -z "\$_agy_jv" ] && [ -r "$JAVA_STATE" ]; then
    _agy_jv="\$(tr -d '[:space:]' < "$JAVA_STATE" 2>/dev/null)"
    case "\$_agy_jv" in 17|21) ;; *) _agy_jv="" ;; esac
fi
if [ -n "\$_agy_jv" ] && [ -x "$PREFIX/lib/jvm/java-\$_agy_jv-openjdk/bin/java" ]; then
    export JAVA_HOME="$PREFIX/lib/jvm/java-\$_agy_jv-openjdk"
    unset AGY_JAVA_MISSING
elif [ -n "\$_agy_jv" ]; then
    export AGY_JAVA_MISSING="\$_agy_jv"
fi
unset _agy_jv
[ -n "\${JAVA_HOME:-}" ] && [ ! -x "\$JAVA_HOME/bin/java" ] && unset JAVA_HOME
[ -z "\${JAVA_HOME:-}" ] && [ -x "$PREFIX/lib/jvm/java-21-openjdk/bin/java" ] && export JAVA_HOME="$PREFIX/lib/jvm/java-21-openjdk"
[ -z "\${JAVA_HOME:-}" ] && [ -x "$PREFIX/lib/jvm/java-17-openjdk/bin/java" ] && export JAVA_HOME="$PREFIX/lib/jvm/java-17-openjdk"
case "\${JAVA_HOME:-}" in
    */java-17-openjdk) export AGY_JAVA_ACTIVE=17 ;;
    */java-21-openjdk) export AGY_JAVA_ACTIVE=21 ;;
    *) unset AGY_JAVA_ACTIVE ;;
esac
[ -n "\${JAVA_HOME:-}" ] && [ -x "\$JAVA_HOME/bin/java" ] && _agy_path_prepend "\$JAVA_HOME/bin"
if [ -d "$HOME/flutter_sdk/bin" ]; then
    _agy_path_prepend "$HOME/flutter_sdk/bin"
    export FLUTTER_ROOT="$HOME/flutter_sdk"
fi
export PATH
unset -f _agy_path_prepend _agy_path_append 2>/dev/null || true
# tesseract is built for a /data/data/com.termux prefix and therefore looks for
# its language data in a directory this sandbox cannot read. Point it at the
# real models instead, otherwise "tesseract --list-langs" reports 0 languages
# and every OCR run fails even though the package is installed.
[ -d "$PREFIX/share/tessdata" ] && export TESSDATA_PREFIX="$PREFIX/share/tessdata"
EOF
    # Only touch the file when the content really differs: selfheal counts a
    # repair by exit status, and an unconditional rewrite never reaches fixed=0.
    if cmp -s "$env_tmp" "$ENVF"; then
        rm -f "$env_tmp"
    else
        mv -f "$env_tmp" "$ENVF" 2>/dev/null || { rm -f "$env_tmp"; fail "write $ENVF"; }
        changed=1
    fi
    # fix18: rc hooks + NDK revision links + CMake SDK bridge, kept in sync
    # wherever write_env already ran (install / sdk / ndk / selfheal / verify).
    ensure_shell_hooks && changed=1
    ensure_ndk_links && changed=1
    ensure_cmake_bridge && changed=1
    mkdir -p "$HOME/.gradle" "$PREFIX/tmp"
    local gp="$HOME/.gradle/gradle.properties" gp_before="$PREFIX/tmp/.agy-gp-$$-$RANDOM"
    touch "$gp"
    cp -f "$gp" "$gp_before" 2>/dev/null || : > "$gp_before"
    if [ -x "$PREFIX/bin/aapt2" ]; then
        grep -q '^android.aapt2FromMavenOverride=' "$gp" \
            && sed -i "s#^android.aapt2FromMavenOverride=.*#android.aapt2FromMavenOverride=$PREFIX/bin/aapt2#" "$gp" \
            || printf 'android.aapt2FromMavenOverride=%s\n' "$PREFIX/bin/aapt2" >> "$gp"
    fi
    grep -q '^org.gradle.daemon=' "$gp" || printf 'org.gradle.daemon=false\n' >> "$gp"
    grep -q '^org.gradle.native=' "$gp" || printf 'org.gradle.native=false\n' >> "$gp"
    grep -q '^org.gradle.jvmargs=' "$gp" || printf 'org.gradle.jvmargs=-Xmx1536m\n' >> "$gp"
    # NOTE: org.gradle.java.home is deliberately NOT set here. In
    # ~/.gradle/gradle.properties it would outrank JAVA_HOME and defeat both
    # the JDK switcher and a project pin java=17 in .agy-toolchain, which
    # the loader above applies per project. `verify android` flags a stale
    # org.gradle.java.home that points at the other JDK.
    # Keep existing JVM options and add only missing Android-specific paths.
    local gp_tmp="$gp.agy-tmp-$$"
    awk -v tmp="$PREFIX/tmp" -v home="$HOME" '
      /^org[.]gradle[.]jvmargs=/ {
        if ($0 !~ /(^|[[:space:]])-Djava[.]io[.]tmpdir=/) $0=$0 " -Djava.io.tmpdir=" tmp
        if ($0 !~ /(^|[[:space:]])-Duser[.]home=/) $0=$0 " -Duser.home=" home
      } {print}
    ' "$gp" > "$gp_tmp" && mv "$gp_tmp" "$gp" || { rm -f "$gp_tmp"; fail "update Gradle JVM paths"; }
    # Let the agent know where everything is.
    if [ -f "$AGENTS" ] && ! grep -q 'AGY-TOOLS-ANDROID' "$AGENTS"; then
        cat >> "$AGENTS" <<EOF

<!-- AGY-TOOLS-ANDROID -->
## Android toolchain (installed from Settings › Tools)
- Before Gradle/SDK/NDK commands run: \`. "\$PREFIX/etc/profile.d/60-agy-android.sh"\` (sets ANDROID_HOME, JAVA_HOME, ANDROID_NDK_HOME).
- Android SDK: \`$SDK\` (write \`sdk.dir=$SDK\` into a project's local.properties).
- aapt2 is the native Termux build; Gradle uses it via android.aapt2FromMavenOverride in ~/.gradle/gradle.properties.
- Build with \`gradle assembleDebug --no-daemon\` or \`bash ./gradlew assembleDebug --no-daemon\` (never \`./gradlew\`: /bin/sh does not exist on Android).
- node, npm, java, gradle, sdkmanager, ndk-build, npm global CLIs have bridges in runtime/bin that load this environment automatically.
EOF
        changed=1
    fi
    if [ -f "$AGENTS" ] && ! grep -q 'AGY-TOOLS-ANDROID-2' "$AGENTS"; then
        cat >> "$AGENTS" <<EOF

<!-- AGY-TOOLS-ANDROID-2 -->
## Android env, JDK / NDK / CMake versions (fix18)
- ANDROID_HOME / ANDROID_SDK_ROOT / ANDROID_NDK_HOME / JAVA_HOME / GRADLE_USER_HOME are exported by \`$ENVF\`. It is loaded by login shells (profile.d), interactive shells (rc hooks), child bash/sh via BASH_ENV/ENV, and every runtime/bin bridge (including bash, cmake, ninja, gpg). If a shell still lacks them, source that file first; do not hardcode the paths into project files.
- JDK 17/21 switch: Settings › Tools › Java, or \`bash \$HOME/web/agy_tools.sh java 17\`. Per project: \`java=17\` in \`.agy-toolchain\` (next to gradle=/agp=) wins over the global switch. AGP 8.x -> JDK 17; AGP 9.x -> JDK 17+.
- NDK versions coexist under \`$SDK/ndk/\`: both \`android-ndk-r29\` and \`29.0.14206865\` (r27c LTS = \`27.2.12479018\`) names exist as symlinks to the real directory; ANDROID_NDK_HOME points at the active one. Switch/install: \`bash \$HOME/web/agy_tools.sh ndk r27c\` (or r29).
- CMake for AGP: \`$SDK/cmake/3.22.1/bin/cmake\` and the system-version dir are bridges to the native ARM64 pkg cmake/ninja (SDK x86_64 cmake cannot run here). Do not let sdkmanager overwrite them.
- Check the whole Android chain: \`bash \$HOME/web/agy_tools.sh verify android\`. Profile a package via Shizuku: \`bash \$HOME/web/agy_tools.sh prof <package>\`.
EOF
        changed=1
    fi
    if [ -f "$AGENTS" ] && ! grep -q 'AGY-KMP-COMPAT' "$AGENTS"; then
        cat >> "$AGENTS" <<'EOF'

<!-- AGY-KMP-COMPAT -->
## KMP/Compose compatibility
- Match compileSdk to the requirements of the project's dependencies; install the corresponding Android platform before building.
- When an older KMP androidTarget() project encounters AGP 9 new-DSL or built-in Kotlin conflicts, consult project compatibility and consider android.newDsl=false and android.builtInKotlin=false in that project's gradle.properties. Do not set them globally.
- For Gradle launcher issues on Android, check JAVA_TOOL_OPTIONS for user.home and java.io.tmpdir and use the configured Gradle bridge; keep project JVM options and build logs for diagnosis.
EOF
        changed=1
    fi
    # gradle.properties may have gained keys or JVM paths above.
    cmp -s "$gp_before" "$gp" || changed=1
    rm -f "$gp_before"
    [ "$changed" -eq 1 ]
}

# ------------------------------------------------------------ agent bridges
# The agent's shell runs with the core environment: runtime/bin first, no
# LD_LIBRARY_PATH / LD_PRELOAD. pkg creates runtime/bin bridges only for binaries
# of packages it installs. Tools that come from npm, sdkmanager or the NDK (and
# scripts with "#!/usr/bin/env" / "#!/bin/sh" shebangs, which do not exist on
# Android) need bridges of their own; the Android/Java env is loaded in each.
RB="$PREFIX/../runtime/bin"
# bash/cmake/ninja/gpg/rish bridges matter most for run_command: a plain
# `bash -c ...` or `cmake ...` then loads the Android env itself instead
# of inheriting the core environment without ANDROID_HOME/JAVA_HOME.
BRIDGED="bash zsh node npm npx corepack yarn pnpm pnpx tsc tsserver java javac javap jdeps jshell jar keytool kotlin kotlinc gradle mvn sdkmanager avdmanager apkanalyzer lint ndk-build cmake ninja ctest cpack aapt aapt2 aidl d8 apksigner zipalign adb rish gpg apktool jadx ffmpeg ffprobe tesseract magick convert"
make_bridge() { # name
    local name="$1" target="$PREFIX/bin/$1" first runner="" tmp="$RB/.agy-bridge-$1-$$"
    [ -e "$target" ] || return 0
    [ -d "$RB" ] || return 0
    first="$(head -c 160 "$(readlink -f "$target")" 2>/dev/null | tr -d "\000" | head -n 1)"
    case "$first" in
        "#!"*node*)            runner='"$PREFIX/bin/node" ' ;;
        "#!"*sh*|"#!"*bash*)   runner='"$PREFIX/bin/bash" ' ;;
    esac
    cat > "$tmp" <<EOF
#!/system/bin/sh
# AGY tools bridge -> \$PREFIX/bin/$name
PREFIX='$PREFIX'
export PREFIX TERMUX__PREFIX="\$PREFIX"
[ -f "\$PREFIX/lib/libtermux-exec.so" ] && export LD_PRELOAD="\$PREFIX/lib/libtermux-exec.so"
export LD_LIBRARY_PATH="\$PREFIX/lib"
case "$name" in
  java|javac|javap|jdeps|jshell|jar|keytool|kotlin|kotlinc|gradle|mvn|sdkmanager|avdmanager|apkanalyzer|lint|d8|apksigner|apktool|jadx)
    case " \${JAVA_TOOL_OPTIONS:-} " in *" -Duser.home="*) ;; *) JAVA_TOOL_OPTIONS="\${JAVA_TOOL_OPTIONS:+\$JAVA_TOOL_OPTIONS }-Duser.home=\$HOME" ;; esac
    case " \$JAVA_TOOL_OPTIONS " in *" -Djava.io.tmpdir="*) ;; *) JAVA_TOOL_OPTIONS="\$JAVA_TOOL_OPTIONS -Djava.io.tmpdir=\$PREFIX/tmp" ;; esac
    export JAVA_TOOL_OPTIONS ;;
esac
case "$name" in
  gradle) case " \${GRADLE_OPTS:-} " in *" -Dorg.gradle.native="*) ;; *) export GRADLE_OPTS="\${GRADLE_OPTS:+\$GRADLE_OPTS }-Dorg.gradle.native=false" ;; esac ;;
esac
export PATH="\$PREFIX/../runtime/bin:\$PREFIX/bin:/system/bin"
TMPDIR="\$PREFIX/tmp"; export TMPDIR
[ -n "\${HOME:-}" ] || export HOME="\${PREFIX%/*}/home"
# Child bash/sh spawned by this tool re-source the Android env themselves.
export BASH_ENV="\$PREFIX/etc/profile.d/60-agy-android.sh"
export ENV="\$PREFIX/etc/profile.d/60-agy-android.sh"
export OPENSSL_CONF="\$PREFIX/etc/tls/openssl.cnf" SSL_CERT_FILE="\$PREFIX/etc/tls/cert.pem" CURL_CA_BUNDLE="\$PREFIX/etc/tls/cert.pem"
[ -f "\$PREFIX/etc/profile.d/60-agy-android.sh" ] && . "\$PREFIX/etc/profile.d/60-agy-android.sh"
# Resolve symlinks: scripts like ndk-build locate their resources via \$0.
exec $runner"\$(readlink -f "\$PREFIX/bin/$name")" "\$@"
EOF
    chmod 755 "$tmp" && mv -f "$tmp" "$RB/$name" || { rm -f "$tmp"; fail "bridge $name"; }
}
refresh_build_tools() {
    local bt t dest target
    for bt in "$SDK"/build-tools/*; do
        [ -d "$bt" ] || continue
        for t in aapt aapt2 aidl zipalign d8 apksigner; do
            target="$PREFIX/bin/$t"; dest="$bt/$t"
            [ -x "$target" ] || continue
            [ "$(readlink "$dest" 2>/dev/null || true)" = "$target" ] && continue
            # Preserve original SDK executables or user-created wrappers once.
            if [ -e "$dest" ] && [ ! -L "$dest" ] && [ ! -e "$dest.agy-original" ]; then
                cp -p "$dest" "$dest.agy-original" || fail "backup $dest"
            fi
            ln -sf "$target" "$dest.agy-new" || fail "prepare $dest"
            mv -f "$dest.agy-new" "$dest" || fail "update $dest"
        done
    done
}
refresh_bridges() {
    # Restore entry points omitted by package post-install scripts when the
    # actual executable exists. Never replace an existing working command.
    local j target selected existing
    # Global JDK choice (UI switch / inherited / default), not a project
    # pin: $PREFIX/bin/java is shared by every project.
    selected="$(java_resolve_home global)" || selected=""
    for j in java javac javap jdeps jshell jar keytool; do
        [ -n "$selected" ] && [ -x "$selected/bin/$j" ] || continue
        # Replace only missing or previously generated links into the JDK tree.
        if [ -L "$PREFIX/bin/$j" ]; then
            existing="$(readlink -f "$PREFIX/bin/$j" 2>/dev/null || true)"
            case "$existing" in "$PREFIX"/lib/jvm/*/bin/"$j") ln -sf "$selected/bin/$j" "$PREFIX/bin/$j" ;; esac
        elif [ ! -e "$PREFIX/bin/$j" ]; then
            ln -s "$selected/bin/$j" "$PREFIX/bin/$j"
        fi
    done
    for j in npm npx; do
        target="$PREFIX/lib/node_modules/npm/bin/$j-cli.js"
        if [ ! -e "$PREFIX/bin/$j" ] && [ -f "$target" ]; then ln -sf "$target" "$PREFIX/bin/$j"; fi
    done
    # SDK / NDK entry points into $PREFIX/bin first.
    local t
    for t in sdkmanager avdmanager apkanalyzer lint; do
        [ -e "$SDK/cmdline-tools/latest/bin/$t" ] && [ ! -e "$PREFIX/bin/$t" ] && ln -s "$SDK/cmdline-tools/latest/bin/$t" "$PREFIX/bin/$t"
    done
    ensure_ndk_links || true
    ensure_cmake_bridge || true
    local ndk_active=""
    ndk_active="$(ndk_active_dir)" || ndk_active=""
    [ -n "$ndk_active" ] && [ -e "$ndk_active/ndk-build" ] && ln -sf "$ndk_active/ndk-build" "$PREFIX/bin/ndk-build"
    refresh_build_tools
    local n
    for n in $BRIDGED; do make_bridge "$n"; done
    # npm globals that are not in the list (new CLIs) get bridges too.
    # Use a single `find` instead of forking `readlink` across 1000+ binaries.
    if [ -d "$PREFIX/lib/node_modules" ]; then
        while IFS= read -r t; do
            [ -n "$t" ] && make_bridge "$t"
        done < <(find "$PREFIX/bin" -maxdepth 1 -type l -lname '*node_modules*' -printf '%f\n' 2>/dev/null)
    fi
}

# ------------------------------------------------------------ broken entries
# A tool can be "installed" and still be impossible to run: a dangling symlink,
# or a script whose shebang names an interpreter that does not exist here
# (packages built for Termux point at /data/data/com.termux/..., and Android has
# no /bin/sh). Both fail with "No such file or directory" and look like a
# missing tool. Report them so they can be repaired instead of guessed at.
scan_broken() {
    local f n h magic interp
    [ -d "$PREFIX/bin" ] || return 0
    for f in "$PREFIX"/bin/*; do
        n="${f##*/}"
        if [ -L "$f" ] && [ ! -e "$f" ]; then
            say "@@broken $n dangling -> $(readlink "$f")"
            continue
        fi
        [ -f "$f" ] || continue
        magic="$(od -An -tx1 -N4 "$f" 2>/dev/null | tr -d ' \n')"
        case "$magic" in 7f454c46) continue ;; esac   # ELF: the kernel runs it
        h="$(head -c 160 "$f" 2>/dev/null | head -n1 | tr -d '\0\r')"
        case "$h" in '#!'*) : ;; *) continue ;; esac
        # Take the interpreter itself (first word after the shebang), so
        # `#!/…/usr/bin/env python3` is judged by env and `#!/…/bin/sh` by sh.
        interp="${h#\#!}"
        interp="${interp%% *}"
        [ -n "$interp" ] || continue
        case "$interp" in
            /data/data/com.termux/*)
                say "@@broken $n foreign-shebang $interp" ; continue ;;
        esac
        if [ -x "$interp" ]; then
            # A working interpreter; `env` additionally needs its target on PATH.
            case "${h#\#!}" in
                */env\ *)
                    local target="${h#*env }"
                    target="${target%% *}"
                    command -v "$target" >/dev/null 2>&1 \
                        || say "@@broken $n missing-interpreter $interp $target"
                    ;;
            esac
            continue
        fi
        say "@@broken $n missing-interpreter $interp"
    done
}

# ------------------------------------------------------------ status
op_status() {
    # Fast: read pkg's own index/db files with one awk each (no pkg calls,
    # no network). Index is refreshed only by install/upgrade.
    # Shared-storage SDK guard: /storage/emulated/0 is mounted noexec, so
    # ELF build-tools binaries there cannot run (Permission denied). Also
    # detect stub scripts with a shebang from a foreign sandbox (e.g. the
    # historical com.agr path) — Gradle fails with "cannot start process".
    case "$SDK" in
        /storage/*|/sdcard/*|/mnt/*)
            say "@@sdkhome shared $SDK" ;;
        *)
            say "@@sdkhome internal $SDK" ;;
    esac
    local stub_t stub_f stub_head
    for stub_f in "$SDK"/build-tools/*/aidl "$SDK"/build-tools/*/apksigner "$SDK"/build-tools/*/d8; do
        [ -f "$stub_f" ] || continue
        stub_head="$(head -c 80 "$stub_f" 2>/dev/null | tr -d '\0' || true)"
        case "$stub_head" in
            "#!"*) case "$stub_head" in
                *"$PREFIX"*) : ;; # our own sandbox: fine
                *) stub_t="${stub_f#$SDK/build-tools/}"; say "@@stub $stub_t foreign-shebang" ;;
            esac ;;
        esac
    done
    # Active Gradle distribution and selected AGP version.
    local gl ga
    if [ -L "$PREFIX/bin/gradle" ]; then
        gl="$(readlink "$PREFIX/bin/gradle")"
        case "$gl" in
            */gradle-*/bin/gradle) gl="$(printf '%s' "$gl" | sed -n 's|.*/gradle-\([0-9][0-9.]*\)/bin/gradle$|\1|p')" ;;
            *) gl=""
        esac
        [ -n "$gl" ] && say "@@gradle-active $gl"
    fi
    local cd_ cb
    for cd_ in "$GRDIST"/gradle-*/bin/gradle; do
        [ -x "$cd_" ] || continue
        cb="${cd_#"$GRDIST/gradle-"}"; cb="${cb%/bin/gradle}"
        say "@@gradle-cached $cb"
    done
    ga="$(agp_read_state)"
    if [ -z "$ga" ]; then
        ga="$(grep -m1 '^# AGY-AGP: ' "$HOME/AGENTS.md" 2>/dev/null | sed 's/^# AGY-AGP: //')"
        # migrate to persistent state if AGENTS.md still carries a valid selection
        case "$ga" in [0-9]*[0-9])
            mkdir -p "$(dirname "$AGP_STATE")" 2>/dev/null
            printf '%s\n' "$ga" > "$AGP_STATE" 2>/dev/null || true
        ;; esac
    fi
    [ -n "$ga" ] && say "@@agp-active $ga"
    local ac
    for ac in $(agp_cached_versions); do
        say "@@agp-cached $ac"
    done
    local IDX="$PREFIX/var/lib/pkg/index" DB="$PREFIX/var/lib/pkg/installed"
    # Reuse the local package lists. Downloads are handled by install or index.
    if [ -z "$(ls "$IDX"/repo.*.tsv 2>/dev/null)" ]; then
        for f in "$IDX"/repo.*.Packages "$HOME"/.pkg/index/repo.*.Packages; do
            [ -s "$f" ] && awk -f "$PREFIX/libexec/pkg/lib/index.awk" "$f" > "${f%.Packages}.tsv" 2>/dev/null || true
        done
    fi
    local names="${ARG//,/ }"
    {
        # available: repo.N.tsv  (name<TAB>version<TAB>...)
        cat "$IDX"/repo.*.tsv 2>/dev/null | awk -F'\t' '{print "A\t"$1"\t"$2}'
        # installed by pkg: <name>.meta with version= (parsed fast in single awk)
        [ -d "$DB" ] && awk '
            FNR == 1 { n = FILENAME; sub(".*/", "", n); sub("[.]meta$", "", n); }
            /^version=/ && !(n in seen) { sub("^version=", ""); print "I\t" n "\t" $0; seen[n] = 1; }
        ' "$DB"/*.meta 2>/dev/null
        # installed by the bootstrap (dpkg status)
        [ -f "$PREFIX/var/lib/dpkg/status" ] && awk '
            /^Package:/ {p=$2} /^Version:/ {v=$2}
            /^Status:.*installed/ {s=1}
            /^$/ {if (s && p != "" && v != "") print "I\t"p"\t"v; p=""; v=""; s=0}' "$PREFIX/var/lib/dpkg/status"
    } | awk -F'\t' -v want="$names" '
        BEGIN { n = split(want, w, " "); for (i = 1; i <= n; i++) need[w[i]] = 1 }
        $1 == "A" && ($2 in need) { av[$2] = $3 }
        $1 == "I" && ($2 in need) { iv[$2] = $3 }
        END { for (k in need) printf "@@pkg %s %s %s\n", k, (k in av ? av[k] : "-"), (k in iv ? iv[k] : "-") }'
    [ -n "$(ls "$IDX"/repo.*.tsv "$IDX"/repo.*.Packages 2>/dev/null)" ] && say "@@index ok" || say "@@index -"
    [ -x "$SDK/cmdline-tools/latest/bin/sdkmanager" ] && say "@@special cmdline-tools ok" || say "@@special cmdline-tools -"
    local p
    for p in "$SDK"/platforms/android-*; do
        [ -d "$p" ] || continue
        if [ -s "$p/android.jar" ] && [ -s "$p/source.properties" ]; then say "@@special platform $(basename "$p")"; else say "@@special platform $(basename "$p") incomplete"; fi
    done
    for p in "$SDK"/build-tools/*; do
        [ -d "$p" ] || continue
        if [ -s "$p/source.properties" ] && [ -s "$p/lib/d8.jar" ] && [ -s "$p/core-lambda-stubs.jar" ]; then say "@@special build-tools $(basename "$p")"; else say "@@special build-tools $(basename "$p") incomplete"; fi
    done
    for p in "$SDK"/ndk/*; do [ -d "$p" ] && [ ! -L "$p" ] && say "@@special ndk $(basename "$p")"; done
    # fix18 version-manager state: NDK revisions + active, JDK active/installed,
    # CMake SDK bridge presence.
    local ndk_act="" ndk_act_rev="" jv
    ndk_act="$(ndk_active_dir)" || ndk_act=""
    [ -n "$ndk_act" ] && ndk_act_rev="$(ndk_revision_of "$ndk_act")"
    for p in $(ndk_real_dirs); do
        local nrev; nrev="$(ndk_revision_of "$p")"
        [ -n "$nrev" ] && say "@@ndk $nrev $(basename "$p") $([ "$nrev" = "$ndk_act_rev" ] && echo 1 || echo 0)"
    done
    [ -n "$ndk_act_rev" ] && say "@@ndk-active $ndk_act_rev"
    jv="$(java_resolve_version global)" || jv=""
    [ -n "$jv" ] && say "@@java-active $jv"
    for jv in 17 21; do
        [ -x "$(java_home_of "$jv")/bin/java" ] && say "@@java-installed $jv"
    done
    if [ -L "$SDK/cmake/3.22.1/bin/cmake" ] && [ -f "$SDK/cmake/3.22.1/package.xml" ]; then
        say "@@cmake-bridge 3.22.1 ok"
    else
        say "@@cmake-bridge 3.22.1 -"
    fi
    if [ -x "$SDK/cmake/3.22.1/bin/cmake" ] && { [ -x "$SDK/cmake/3.22.1-kitware/bin/cmake.bin" ] || [ -x "$SDK/cmake/3.22.1-kitware/bin/cmake" ]; }; then
        say "@@cmake3221 3.22.1"
    else
        say "@@cmake3221 -"
    fi
    if [ -f "$HOME/leostryx-data/anymd-engine/anymd_wasm.mjs" ] && [ -f "$HOME/leostryx-data/anymd-engine/anymd_wasm_bg.wasm" ]; then
        say "@@anymd 8.6.0"
    else
        say "@@anymd -"
    fi
    if [ -x "$HOME/flutter_sdk/bin/flutter" ] && [ -x "$HOME/flutter_sdk/bin/cache/dart-sdk/bin/dart" ] && [ -f "$HOME/flutter_sdk/bin/cache/flutter_tools.snapshot" ]; then say "@@special flutter ok"; else say "@@special flutter -"; fi
    command -v pnpm >/dev/null 2>&1 && say "@@npm pnpm ok" || say "@@npm pnpm -"
    command -v tsc  >/dev/null 2>&1 && say "@@npm typescript ok" || say "@@npm typescript -"
    # PyPI extras (catalog kind: pip). Dist metadata in site-packages is enough
    # here: status must stay fast and start no interpreters; `verify` runs the
    # real checks. find -iname — casing of *.dist-info follows the wheel name.
    local pd pf
    for pd in ropper ropgadget pwntools; do
        pf="$(find "$PREFIX"/lib/python3*/site-packages -maxdepth 1 \
                \( -iname "$pd-*.dist-info" -o -iname "$pd-*.egg-info" \) \
                -print -quit 2>/dev/null)"
        [ -n "$pf" ] && say "@@pip $pd ok" || say "@@pip $pd -"
    done
    say "@@done"
}
op_index() { step "pkg update"; pkg_retry pkg update || fail "pkg update"; say "@@done"; }

# ------------------------------------------------------------ install / remove / upgrade
sync_resolver() {
    local src="$PREFIX/../web/agy_resolver.sh" dst="$PREFIX/libexec/pkg/lib/resolver.sh"
    [ -s "$src" ] && [ -f "$dst" ] || fail "dependency resolver is missing"
    if ! cmp -s "$src" "$dst"; then
        cp "$src" "$dst.agy-new" && mv -f "$dst.agy-new" "$dst" || fail "cannot update dependency resolver"
    fi
}
node_package_installed() {
    [ -f "$PREFIX/var/lib/pkg/installed/$1.meta" ] ||
    awk -v pkg="$1" 'BEGIN{p=0} /^Package: /{p=($2==pkg)} p && /^Status: .* installed$/{found=1} END{exit !found}' "$PREFIX/var/lib/dpkg/status" 2>/dev/null
}
check_node_conflicts() {
    local n
    case " $ARG " in *" nodejs "*) case " $ARG " in *" nodejs-lts "*) fail "Node.js variants cannot be installed together; select one" ;; esac ;; esac
    for n in $ARG; do
        case "$n" in
            nodejs-lts) if ! node_package_installed nodejs-lts && node_package_installed nodejs; then fail "Node.js current is already installed; select one version before switching"; fi ;;
            nodejs) if ! node_package_installed nodejs && node_package_installed nodejs-lts; then fail "Node.js LTS is already installed; select one version before switching"; fi ;;
        esac
    done
}
op_install() {
    [ -n "$ARG" ] || fail "nothing to install"
    case " $ARG " in
        *" cmake3221 "*)
            op_cmake3221
            ARG="$(printf '%s' " $ARG " | sed 's/ cmake3221 / /g' | sed 's/^ *//; s/ *$//')"
            [ -n "$ARG" ] || return 0
            ;;
    esac
    case " $ARG " in
        *" anymd "*)
            op_anymd
            ARG="$(printf '%s' " $ARG " | sed 's/ anymd / /g' | sed 's/^ *//; s/ *$//')"
            [ -n "$ARG" ] || return 0
            ;;
    esac
    ensure_index
    sync_resolver
    check_node_conflicts
    step "pkg install $ARG"
    # shellcheck disable=SC2086
    if ! pkg_retry pkg install $ARG; then
        # A single package has already exhausted pkg_retry; do not repeat it.
        case "$ARG" in *" "*) ;; *) fail "pkg install: $ARG" ;; esac
        step "batch install failed; retrying package by package"
        local p ok=1 preferred_node=""
        case " $ARG " in *" nodejs-lts "*) preferred_node=nodejs-lts ;; *" nodejs "*) preferred_node=nodejs ;; esac
        if [ -n "$preferred_node" ]; then
            step "pkg install $preferred_node (selected Node.js version first)"
            pkg_retry pkg install "$preferred_node" || fail "selected Node.js installation failed; remaining packages were not installed"
        fi
        for p in $ARG; do
            [ "$p" = "$preferred_node" ] && continue
            step "pkg install $p"
            pkg_retry pkg install "$p" || { ok=0; say "@@warn failed: $p"; }
        done
        [ "$ok" = "1" ] || fail "pkg install (some packages failed)"
    fi
    case " $ARG " in
        *" nodejs "*|*" nodejs-lts "*)
            step "pkg install npm"
            pkg_retry pkg install npm || fail "npm installation failed"
            ;;
    esac
    case " $ARG " in
        *" litecli "*)
            if command -v python3 >/dev/null 2>&1 && ! python3 -c 'import click, prompt_toolkit, configobj, sqlparse, cli_helpers, pygments' >/dev/null 2>&1; then
                step "pip install litecli Python dependencies"
                pkg_retry python3 -m pip install --disable-pip-version-check --timeout 20 --retries 2 \
                    "cli-helpers[styles]" click configobj prompt-toolkit pygments sqlparse \
                    || fail "litecli dependencies installation failed"
            fi
            ;;
    esac
    case " $ARG " in
        *" tmux "*)
            if [ -f "$PREFIX/bin/tmux" ] && [ ! -L "$PREFIX/bin/tmux" ] && [ "$(head -c 2 "$PREFIX/bin/tmux" 2>/dev/null)" != "#!" ]; then
                mv -f "$PREFIX/bin/tmux" "$PREFIX/bin/tmux.bin"
                cat > "$PREFIX/bin/tmux" <<'TMUXWRAP'
#!/usr/bin/env sh
_D="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
export TMUX_TMPDIR="${TMUX_TMPDIR:-${_D%/bin}/var/run}"
mkdir -p "$TMUX_TMPDIR" 2>/dev/null || true
exec "$_D/tmux.bin" "$@"
TMUXWRAP
                chmod 755 "$PREFIX/bin/tmux"
                agy-fix-paths "$PREFIX/bin/tmux" >/dev/null 2>&1 || true
            fi
            ;;
    esac
    # pkg rewrites paths per extracted package. Rescanning the whole prefix here
    # duplicates that work and can take minutes for large SDK/node trees.
    case " $ARG " in
        *" nodejs"*)
            npm config set prefix "$PREFIX" >/dev/null 2>&1 || true ;;
    esac
    write_env
    refresh_bridges
    case " $ARG " in
        *" nodejs "*|*" nodejs-lts "*)
            "$RB/node" --version || fail "Node.js verification failed"
            "$RB/npm" --version || fail "npm verification failed"
            ;;
    esac
    say "@@done"
}
op_remove() {
    [ -n "$ARG" ] || fail "nothing to remove"
    case " $ARG " in
        *" anymd "*)
            step "Removing anymd WASM engine"
            rm -rf "$HOME/leostryx-data/anymd-engine"
            say "@@anymd -"
            ARG="$(printf '%s' " $ARG " | sed 's/ anymd / /g' | sed 's/^ *//; s/ *$//')"
            if [ -z "$ARG" ]; then
                say "@@done"
                return 0
            fi
            ;;
    esac
    step "pkg remove $ARG"
    # shellcheck disable=SC2086
    pkg remove $ARG || fail "pkg remove"
    say "@@done"
}
# AGY-P2-11: сводка обновлений (JSON) для предпоказа перед pkg upgrade
op_pkgstats() {
    python3 - "$PREFIX/var/lib/pkg" <<'PSEOF'
import os, sys, json
base = sys.argv[1]
try:
    inst = {}
    d = os.path.join(base, "installed")
    for f in os.listdir(d):
        if f.endswith(".meta"):
            meta = {}
            for line in open(os.path.join(d, f)):
                if "=" in line:
                    k, v = line.strip().split("=", 1)
                    meta[k] = v
            inst[meta.get("name", f[:-5])] = meta.get("version", "")
    avail = {}
    for line in open(os.path.join(base, "index", "repo.1.tsv")):
        p = line.rstrip("\n").split("\t")
        if len(p) >= 11:
            avail[p[0]] = (p[1], int(p[9]))
    upd = [(n, v, avail[n][0], avail[n][1]) for n, v in inst.items()
           if n in avail and avail[n][0] != v]
    print(json.dumps({"rc": "0", "count": len(upd), "bytes": sum(u[3] for u in upd)}))
except Exception as e:
    print(json.dumps({"rc": "1", "error": str(e)}))
PSEOF
}
op_upgrade() {
    step "pkg update"; pkg_retry pkg update || fail "pkg update"
    # Upgrade openssl3/openssl before bulk pkg upgrade so coreutils never loses libcrypto.so.4 mid-upgrade.
    if [ -d "$PREFIX/lib" ]; then export LD_LIBRARY_PATH="$PREFIX/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"; fi
    step "pkg upgrade"; pkg_retry pkg upgrade || fail "pkg upgrade"
    # pkg upgrade rewrites each package during extraction.
    write_env
    refresh_bridges
    say "@@done"
}
op_npm() {
    # Global npm packages, e.g. "pnpm typescript"
    command -v npm >/dev/null 2>&1 || fail "npm missing: install Node.js first"
    # TypeScript 7+ ships a native per-platform binary (tsgo) that has no
    # Android build (process.platform = "android"), so tsc crashes there.
    # Pin the pure-JS 5.x compiler, which runs everywhere.
    local pkgs="" p
    for p in $ARG; do
        case "$p" in
            typescript) pkgs="$pkgs typescript@5" ;;
            *)          pkgs="$pkgs $p" ;;
        esac
    done
    step "npm install -g$pkgs"
    # shellcheck disable=SC2086
    pkg_retry npm install -g --fetch-retries=5 --fetch-retry-maxtimeout=60000 $pkgs || fail "npm install: $ARG"
    step "Fix paths in npm tools"
    agy-fix-paths "$PREFIX/bin" "$PREFIX/lib/node_modules" || fail "fix paths"
    refresh_bridges
    for p in $ARG; do
        case "$p" in
            typescript) step "Verify TypeScript compiler"; "$RB/tsc" --version || fail "TypeScript compiler verification failed" ;;
            pnpm) step "Verify pnpm"; "$RB/pnpm" --version || fail "pnpm verification failed" ;;
        esac
    done
    say "@@done"
}

# ------------------------------------------------------------ PyPI (kind: pip)
pip_ensure_pkg_deps() {
    local missing="" p
    for p in "$@"; do
        node_package_installed "$p" || missing="$missing $p"
    done
    missing="${missing# }"
    [ -n "$missing" ] || return 0
    ensure_index
    sync_resolver
    step "pkg install $missing (native dependencies for pip)"
    # shellcheck disable=SC2086
    pkg_retry pkg install $missing || fail "pkg install native deps: $missing"
}
pip_link_native_lib() {
    local pkg_name="$1" soname="$2" sp
    [ -f "$PREFIX/lib/$soname" ] || return 0
    sp="$(python3 -c 'import sysconfig; print(sysconfig.get_path("purelib"))' 2>/dev/null || true)"
    if [ -n "$sp" ] && [ -d "$sp/$pkg_name" ]; then
        mkdir -p "$sp/$pkg_name/lib"
        ln -sf "$PREFIX/lib/$soname" "$sp/$pkg_name/lib/$soname"
    fi
}
pip_ensure_capstone() {
    pip_ensure_pkg_deps capstone
    pip_link_native_lib capstone libcapstone.so
    python3 -c 'import capstone' >/dev/null 2>&1 && return 0
    local ver="" spec="capstone<6"
    ver="$(sed -n 's/^version=//p' "$PREFIX/var/lib/pkg/installed/capstone.meta" 2>/dev/null | head -n1 | cut -d- -f1)"
    [ -n "$ver" ] && spec="capstone==$ver"
    step "pip install $spec (using system libcapstone.so)"
    LIBCAPSTONE_PATH="$PREFIX/lib" pkg_retry python3 -m pip install \
        --disable-pip-version-check --timeout 20 --retries 2 "$spec" \
        || LIBCAPSTONE_PATH="$PREFIX/lib" pkg_retry python3 -m pip install \
            --disable-pip-version-check --timeout 20 --retries 2 "capstone<6" \
        || fail "pip install: capstone"
    pip_link_native_lib capstone libcapstone.so
}
pip_ensure_unicorn() {
    pip_ensure_pkg_deps unicorn
    pip_link_native_lib unicorn libunicorn.so
    python3 -c 'import unicorn' >/dev/null 2>&1 && return 0
    local ver="" spec="unicorn"
    ver="$(sed -n 's/^version=//p' "$PREFIX/var/lib/pkg/installed/unicorn.meta" 2>/dev/null | head -n1 | cut -d- -f1)"
    [ -n "$ver" ] && spec="unicorn==$ver"
    step "pip install $spec (using system libunicorn.so)"
    LIBUNICORN_PATH="$PREFIX/lib" pkg_retry python3 -m pip install \
        --disable-pip-version-check --timeout 20 --retries 2 "$spec" \
        || fail "pip install: unicorn"
    pip_link_native_lib unicorn libunicorn.so
}
pip_ensure_zstandard() {
    python3 -c 'import zstandard' >/dev/null 2>&1 && return 0
    pip_ensure_pkg_deps zstd clang
    step "pip install zstandard (linking system libzstd)"
    CFLAGS="-I$PREFIX/include" LDFLAGS="-L$PREFIX/lib" \
        pkg_retry python3 -m pip install --disable-pip-version-check --timeout 20 --retries 2 \
        --config-settings="--build-option=--system-zstd" zstandard \
        || fail "pip install: zstandard"
}
pip_ensure_filebytes() {
    python3 -c 'import filebytes' >/dev/null 2>&1 && return 0
    # filebytes 0.10.2 setup.py uses ast.Str removed in Python 3.14.
    # Download the sdist directly and patch setup.py before building.
    local fb_dir="$PREFIX/tmp/agy-fb-$$" fb_src=""
    mkdir -p "$fb_dir"
    step "pip install filebytes (Python 3.14 setup.py compat)"
    if python3 - "$fb_dir" <<'PYEOF'
import json, os, sys, tarfile, urllib.request
d = sys.argv[1]
meta = json.loads(urllib.request.urlopen("https://pypi.org/pypi/filebytes/json", timeout=20).read())
url = next(u["url"] for u in meta["urls"] if u["packagetype"] == "sdist")
tgz = os.path.join(d, os.path.basename(url))
urllib.request.urlretrieve(url, tgz)
with tarfile.open(tgz) as tf:
    tf.extractall(d)
src = next(os.path.join(d, x) for x in os.listdir(d) if os.path.isdir(os.path.join(d, x)))
sp = os.path.join(src, "setup.py")
txt = open(sp, encoding="utf-8").read()
txt = txt.replace("ast.Str", "ast.Constant").replace(".value.s", ".value.value")
open(sp, "w", encoding="utf-8").write(txt)
PYEOF
    then
        fb_src="$(find "$fb_dir" -maxdepth 1 -type d -name 'filebytes-*' | head -n1)"
        if [ -n "$fb_src" ]; then
            pkg_retry python3 -m pip install --disable-pip-version-check --timeout 20 --retries 2 --no-deps "$fb_src" \
                || { rm -rf "$fb_dir"; fail "pip install: filebytes"; }
        fi
    fi
    rm -rf "$fb_dir"
    python3 -c 'import filebytes' >/dev/null 2>&1 || fail "pip install: filebytes"
}
op_pip() {
    # Global PyPI packages, e.g. "ropper ropgadget pwntools". pip installs into
    # the sandbox prefix; console scripts land in $PREFIX/bin.
    [ -n "$ARG" ] || fail "nothing to install"
    if ! command -v python3 >/dev/null 2>&1 || ! python3 -m pip --version >/dev/null 2>&1; then
        pip_ensure_pkg_deps python python-pip
    fi
    command -v python3 >/dev/null 2>&1 || fail "python3 missing: install Python first"
    python3 -m pip --version >/dev/null 2>&1 || fail "pip missing: install python-pip first"
    # On Android (sys.platform == "android"), pip rejects manylinux wheels and
    # falls back to compiling C/Rust extensions from source — psutil fails
    # outright ("platform android is not supported") and capstone/unicorn/zstd
    # compile for tens of minutes. Pre-install Termux prebuilt binaries via pkg
    # and point capstone/unicorn/zstandard at the system shared libraries.
    local p
    for p in $ARG; do
        case "$p" in
            ropper)
                pip_ensure_capstone
                pip_ensure_filebytes
                ;;
            ropgadget|ROPgadget)
                pip_ensure_capstone
                ;;
            pwntools)
                pip_ensure_pkg_deps python-psutil python-cryptography python-bcrypt python-pynacl capstone unicorn zstd clang
                pip_ensure_capstone
                pip_ensure_unicorn
                pip_ensure_zstandard
                ;;
        esac
    done
    step "pip install $ARG"
    # shellcheck disable=SC2086
    LIBCAPSTONE_PATH="$PREFIX/lib" LIBUNICORN_PATH="$PREFIX/lib" \
        pkg_retry python3 -m pip install --disable-pip-version-check --timeout 20 --retries 2 $ARG || fail "pip install: $ARG"
    case " $ARG " in
        *" ropper "*)
            # Android SELinux forbids /dev/shm SemLock used by multiprocessing.JoinableQueue.
            python3 - <<'PYROP' || true
import pathlib, ropper
p = pathlib.Path(ropper.__file__).parent / "options.py"
src = p.read_text(encoding="utf-8")
old = "ropper_options['multiprocessing'] = not self.__args.single"
new = "ropper_options['multiprocessing'] = False if __import__('sys').platform == 'android' else (not self.__args.single)"
if old in src:
    p.write_text(src.replace(old, new, 1), encoding="utf-8")
PYROP
            ;;
    esac
    step "Fix paths in pip tools"
    local _fresh=() _f
    while IFS= read -r _f; do
        [ -n "$_f" ] && _fresh+=("$_f")
    done < <(find "$PREFIX/bin" -maxdepth 1 -type f -size -64k -mmin -10 2>/dev/null)
    if [ "${#_fresh[@]}" -gt 0 ]; then
        agy-fix-paths "${_fresh[@]}" || true
    fi
    refresh_bridges
    say "@@done"
}
op_pipremove() {
    [ -n "$ARG" ] || fail "nothing to remove"
    step "pip uninstall $ARG"
    # shellcheck disable=SC2086
    python3 -m pip uninstall -y $ARG || fail "pip uninstall: $ARG"
    say "@@done"
}

# ------------------------------------------------------------ Android SDK
need_java() {
    if ! command -v java >/dev/null 2>&1; then
        ensure_index
        step "pkg install openjdk-17 (required by sdkmanager)"
        pkg_retry pkg install openjdk-17 || fail "openjdk-17"
    fi
    write_env
    . "$ENVF"
}
op_sdk() {
    need_java
    mkdir -p "$SDK"
    if [ ! -x "$SDK/cmdline-tools/latest/bin/sdkmanager" ]; then
        step "Download Android command-line tools"
        local z="$PREFIX/tmp/cmdline-tools.zip" stage
        [ ! -e "$SDK/cmdline-tools/latest" ] || fail "Existing cmdline-tools/latest is incomplete; preserved for inspection"
        curl -# -fL --retry 5 --retry-all-errors --retry-delay 3 --retry-max-time 600 -o "$z" "$CMDLINE_URL" || fail "download cmdline-tools"
        mkdir -p "$SDK/cmdline-tools"
        stage="$(mktemp -d "$PREFIX/tmp/agy-cmdline.XXXXXX")" || fail "create temporary directory"
        if ! unzip -q "$z" -d "$stage" || [ ! -f "$stage/cmdline-tools/bin/sdkmanager" ]; then
            rm -rf "$stage"
            fail "invalid cmdline-tools archive"
        fi
        mv "$stage/cmdline-tools" "$SDK/cmdline-tools/latest" || fail "move cmdline-tools"
        rmdir "$stage" 2>/dev/null || true
        rm -f "$z"
    fi
    write_env
    . "$ENVF"
    local cacerts="$PREFIX/etc/tls/certs/java/cacerts"
    [ -f "$cacerts" ] || cacerts="$PREFIX/lib/jvm/java-17-openjdk/lib/security/cacerts"
    [ -f "$cacerts" ] || cacerts="$PREFIX/lib/jvm/java-21-openjdk/lib/security/cacerts"
    if [ -f "$cacerts" ]; then
        case "${JAVA_TOOL_OPTIONS:-}" in
            *trustStore=*) : ;;
            *) export JAVA_TOOL_OPTIONS="-Djavax.net.ssl.trustStore=$cacerts${JAVA_TOOL_OPTIONS:+ $JAVA_TOOL_OPTIONS}" ;;
        esac
    fi
    local comps="${ARG:-platforms;android-35 build-tools;35.0.0}"
    # API 37.x lives in the canary channel (channel 3); add --channel=3 automatically
    local channel_flag=""
    case "$comps" in
        *android-37*|*build-tools\;37*) channel_flag="--channel=3" ;;
    esac
    step "Accept licenses"
    yes | bash "$SDK/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$SDK" $channel_flag --licenses || fail "sdkmanager license acceptance failed"
    step "sdkmanager $comps"
    # shellcheck disable=SC2086
    bash "$SDK/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$SDK" $channel_flag $comps || fail "sdkmanager"
    refresh_bridges
    local component dir
    for component in $comps; do
        case "$component" in
            platforms\;*) dir="$SDK/platforms/${component#*;}"; [ -s "$dir/android.jar" ] && [ -s "$dir/source.properties" ] || fail "$component: missing android.jar or source.properties" ;;
            build-tools\;*) dir="$SDK/build-tools/${component#*;}"; [ -s "$dir/source.properties" ] && [ -s "$dir/lib/d8.jar" ] && [ -s "$dir/core-lambda-stubs.jar" ] || fail "$component: missing SDK files; installation needs inspection" ;;
        esac
    done
    say "@@done"
}
op_sdkremove() {
    [ -n "$ARG" ] || fail "nothing to remove"
    . "$ENVF" 2>/dev/null || true
    # shellcheck disable=SC2086
    bash "$SDK/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$SDK" --uninstall $ARG || fail "sdkmanager --uninstall"
    say "@@done"
}

# ------------------------------------------------------------ JDK switch (17/21)
op_java() { # ARG = 17 | 21 | auto
    local v="${ARG:-}" home
    case "$v" in
        auto|clear|"")
            rm -f "$JAVA_STATE"
            step "$(L "JDK: автоматический выбор (пин проекта, затем 21, затем 17)" "JDK: automatic choice (project pin, then 21, then 17)")"
            ;;
        17|21)
            home="$(java_home_of "$v")"
            if [ ! -x "$home/bin/java" ]; then
                fail "$(L "OpenJDK $v не установлен — установите его в Инструменты › Java и повторите" "OpenJDK $v is not installed — install it in Tools › Java first")"
            fi
            mkdir -p "$(dirname "$JAVA_STATE")" || fail "java state dir"
            printf '%s\n' "$v" > "$JAVA_STATE" || fail "write $JAVA_STATE"
            step "$(L "JDK переключён на $v" "JDK switched to $v")"
            ;;
        *) fail "usage: java 17|21|auto" ;;
    esac
    write_env
    refresh_bridges
    v="$(java_resolve_version global)" || v=""
    [ -n "$v" ] && say "@@java-active $v"
    if [ -n "$v" ] && [ -x "$(java_home_of "$v")/bin/java" ]; then
        LD_LIBRARY_PATH="$PREFIX/lib" "$(java_home_of "$v")/bin/java" -version 2>&1 | grep -v '^Picked up ' | head -n1
    fi
    say "@@done"
}

# ------------------------------------------------------------ NDK (Termux build for aarch64)
# ARG: ""|latest (newest release), r29|29|29.0.14206865, r27c|27.2|27.2.12479018.
# An already-installed version is only activated (state file + links), never
# re-downloaded, so r27c LTS and r29 coexist and switch instantly.
op_ndk() {
    local want="${ARG:-latest}" q="" tokens="" d rev
    case "$want" in
        ""|latest) q="latest" ;;
        r29|29|29.0|29.0.14206865|android-ndk-r29) q="r29"; tokens="r29 29.0.14206865" ;;
        r27c|27|27.2|27.2.12479018|android-ndk-r27c) q="r27c"; tokens="r27c 27.2.12479018" ;;
        r[0-9]*|[0-9]*) q="$want"; tokens="$want" ;;
        *) fail "usage: ndk [latest|r29|r27c|<revision>]" ;;
    esac
    if [ "$q" != latest ]; then
        d="$(ndk_dir_for "$q")" || d=""
        if [ -n "$d" ]; then
            rev="$(ndk_revision_of "$d")"
            mkdir -p "$(dirname "$NDK_STATE")" && printf '%s\n' "$rev" > "$NDK_STATE"
            step "$(L "NDK $rev уже установлен — делаю активным" "NDK $rev is already installed — activating it")"
            ensure_ndk_links || true
            write_env
            refresh_bridges
            say "@@ndk-active $rev"
            say "@@done"
            return 0
        fi
    fi
    ensure_index
    command -v unzip >/dev/null 2>&1 || pkg install unzip || fail "unzip"
    command -v tar   >/dev/null 2>&1 || pkg install tar   || fail "tar"
    step "Find NDK release ($q)"
    local api urls url name tag t maj_tag=""
    urls="$PREFIX/tmp/.agy-ndk-urls-$$"
    mkdir -p "$PREFIX/tmp"
    : > "$urls"
    # 1) Primary repo (lzhiyong/termux-ndk) — keeps only the newest release (e.g. r30).
    api="$(curl -fsSL "https://api.github.com/repos/$NDK_REPO/releases?per_page=100" 2>/dev/null || true)"
    printf '%s' "$api" | grep -o '"browser_download_url": *"[^"]*aarch64[^"]*\.\(zip\|tar\.xz\|tar\.gz\)"' \
        | sed 's/.*"\(http[^"]*\)"/\1/' >> "$urls" || true
    url=""
    if [ "$q" = latest ]; then
        url="$(head -n1 "$urls")"
    else
        for t in $tokens; do
            url="$(grep -iE -- "android-ndk-${t}(-aarch64|\.)" "$urls" | head -n1)"
            [ -n "$url" ] && break
        done
    fi
    if [ -z "$url" ] && [ "$q" = latest ]; then
        tag="$(curl -fsSL -o /dev/null -w '%{url_effective}' "https://github.com/$NDK_REPO/releases/latest" 2>/dev/null | sed 's#.*/tag/##')"
        [ -n "$tag" ] && curl -fsSL "https://github.com/$NDK_REPO/releases/expanded_assets/$tag" 2>/dev/null \
            | grep -o 'href="[^"]*aarch64[^"]*\.\(zip\|tar\.xz\|tar\.gz\)"' \
            | sed 's/^href="//; s/"$//; s#^#https://github.com#' >> "$urls" || true
        url="$(head -n1 "$urls")"
    fi
    # 2) Fallback repo (HomuHomu833/android-ndk-custom) — hosts r20..r30 bionic aarch64-linux-android builds.
    if [ -z "$url" ] && [ "$q" != latest ]; then
        case "$q" in
            r[0-9]*) maj_tag="$(printf '%s' "$q" | sed -E 's/^(r[0-9]+).*/\1/')" ;;
            [0-9]*)  maj_tag="r$(printf '%s' "$q" | sed -E 's/^([0-9]+).*/\1/')" ;;
        esac
        : > "$urls"
        if [ -n "$maj_tag" ]; then
            api="$(curl -fsSL "https://api.github.com/repos/$NDK_CUSTOM_REPO/releases/tags/$maj_tag" 2>/dev/null || true)"
            printf '%s' "$api" | grep -o '"browser_download_url": *"[^"]*aarch64-linux-android\.\(tar\.xz\|tar\.gz\|zip\)"' \
                | sed 's/.*"\(http[^"]*\)"/\1/' >> "$urls" || true
            if [ ! -s "$urls" ]; then
                curl -fsSL "https://github.com/$NDK_CUSTOM_REPO/releases/expanded_assets/$maj_tag" 2>/dev/null \
                    | grep -o 'href="[^"]*aarch64-linux-android\.\(tar\.xz\|tar\.gz\|zip\)"' \
                    | sed 's/^href="//; s/"$//; s#^#https://github.com#' >> "$urls" || true
            fi
        fi
        for t in $tokens; do
            url="$(grep -iE -- "android-ndk-${t}-aarch64-linux-android\." "$urls" | head -n1)"
            [ -n "$url" ] && break
        done
    fi
    rm -f "$urls"
    [ -n "$url" ] || fail "no aarch64 NDK asset for $q in $NDK_REPO or $NDK_CUSTOM_REPO"
    name="$(basename "$url")"
    step "Download $name (from $(printf '%s' "$url" | sed -E 's#https://github\.com/([^/]+/[^/]+)/.*#\1#'))"
    mkdir -p "$SDK/ndk"
    local z="$PREFIX/tmp/$name"
    curl -# -fL --retry 5 --retry-all-errors --retry-delay 3 --retry-max-time 1800 -C - -o "$z" "$url" \
        || curl -# -fL --retry 5 --retry-all-errors --retry-delay 3 --retry-max-time 1800 -o "$z" "$url" \
        || fail "download NDK"
    step "Unpack"
    case "$name" in
        *.tar.xz|*.txz) tar -xJf "$z" -C "$SDK/ndk" || fail "unpack NDK" ;;
        *.tar.gz|*.tgz) tar -xzf "$z" -C "$SDK/ndk" || fail "unpack NDK" ;;
        *.zip)          unzip -q -o "$z" -d "$SDK/ndk" || fail "unzip NDK" ;;
        *)              fail "unsupported archive: $name" ;;
    esac
    rm -f "$z"
    ensure_ndk_links || true
    # Activate what was just unpacked and verify it is the requested line.
    if [ "$q" != latest ]; then
        d="$(ndk_dir_for "$q")" || d=""
        [ -n "$d" ] || fail "unpacked NDK does not match $q (check $SDK/ndk)"
    else
        d="$(ndk_active_dir)" || d=""
        # Prefer the newest revision after a latest install.
        local dd rr best=""
        for dd in $(ndk_real_dirs); do
            rr="$(ndk_revision_of "$dd")"
            if [ -z "$best" ] || [ "$(printf '%s\n%s\n' "$best" "$rr" | sort -V | tail -n1)" = "$rr" ]; then
                best="$rr"; d="$dd"
            fi
        done
    fi
    rev=""
    [ -n "$d" ] && rev="$(ndk_revision_of "$d")"
    if [ -n "$rev" ]; then
        mkdir -p "$(dirname "$NDK_STATE")" && printf '%s\n' "$rev" > "$NDK_STATE"
        say "@@ndk-active $rev"
    fi
    ensure_ndk_links || true
    write_env
    refresh_bridges
    say "@@done"
}
op_ndkremove() { # ARG empty = all, else one version (r27c / 27.2.12479018 / ...)
    local q="${ARG:-}" d rev base link
    if [ -z "$q" ]; then
        rm -rf "$SDK/ndk" "$SDK/ndk-bundle"
        rm -f "$NDK_STATE"
    else
        d="$(ndk_dir_for "$q")" || fail "NDK $q is not installed"
        rev="$(ndk_revision_of "$d")"
        base="$(basename "$d")"
        # Remove only inside $SDK/ndk: the real dir and its alias links.
        case "$d" in "$SDK"/ndk/*) ;; *) fail "refusing to remove $d" ;; esac
        rm -rf "$d"
        for link in "$rev" "$(ndk_name_of_revision "$rev")" "$base"; do
            [ -L "$SDK/ndk/$link" ] && rm -f "$SDK/ndk/$link"
        done
        if [ "$(ndk_state_read)" = "$rev" ]; then
            rm -f "$NDK_STATE"
            d="$(ndk_active_dir)" || d=""
            [ -n "$d" ] && printf '%s\n' "$(ndk_revision_of "$d")" > "$NDK_STATE"
        fi
        ensure_ndk_links || true
    fi
    write_env
    refresh_bridges
    say "@@done"
}

# ------------------------------------------------------------ rish profiler
# prof <package> — memory / battery+thermal / CPU frequencies / logcat for
# one package through Shizuku (rish, uid 2000). Read-only diagnostics.
op_prof() {
    local pkg="${ARG%% *}" rish
    case "$pkg" in
        ''|*[!A-Za-z0-9_.]*) fail "usage: prof <package.name>" ;;
    esac
    rish="$(rish_bin_find)" || fail "$(L "rish не найден: установите Shizuku и его rish в $PREFIX/bin" "rish not found: install Shizuku and put rish in $PREFIX/bin")"
    say "@@prof package $pkg"
    prof_section() { # title, remote-command
        step "$1"
        say "@@prof $1"
        timeout 20 "$rish" -c "$2" 2>&1 | tr -d '\r' | head -n 60
    }
    prof_section "pid" "pidof $pkg; dumpsys package $pkg | grep -E 'versionName|versionCode|firstInstallTime|lastUpdateTime' | head -n 6"
    prof_section "meminfo" "dumpsys meminfo $pkg"
    prof_section "battery-thermal" "dumpsys battery | grep -E 'level|temperature|status|health'; dumpsys thermalservice | head -n 40"
    prof_section "cpu-freq" "for f in /sys/devices/system/cpu/cpu[0-9]*/cpufreq/scaling_cur_freq; do echo \"\$f \$(cat \$f 2>/dev/null)\"; done; cat /proc/loadavg"
    prof_section "logcat" "p=\$(pidof $pkg); if [ -n \"\$p\" ]; then logcat -d -t 200 --pid=\$p; else logcat -d -t 200 | grep -F $pkg | tail -n 100; fi"
    say "@@done"
}
op_flutter() {
    ensure_index
    step "Installing required dependencies for Flutter (git, curl, unzip, tar, xz-utils, python, dart)"
    pkg_retry pkg install git curl unzip tar xz-utils python dart || fail "dependencies for flutter"
    step "Installing Flutter SDK (stable branch)"
    local FSDK="$HOME/flutter_sdk"
    if [ -d "$FSDK/.git" ]; then
        step "Using existing Flutter SDK checkout (local changes preserved)"
    elif [ -d "$FSDK" ]; then
        fail "Existing Flutter directory is not a git checkout; preserved at $FSDK"
    else
        git clone --depth 1 -b stable https://github.com/flutter/flutter.git "$FSDK" || fail "git clone flutter"
    fi
    export FLUTTER_ROOT="$FSDK"
    write_env
    # A fresh clone has no Dart cache. Download the exact engine-pinned SDK
    # before checking its version; invoking flutter itself here would try to
    # execute the downloaded Linux/glibc Dart binary on Android.
    if [ ! -s "$FSDK/bin/cache/dart-sdk/version" ]; then
        [ ! -L "$FSDK/bin/cache/dart-sdk" ] || fail "Flutter Dart symlink is broken; inspect before retrying"
        step "Preparing Flutter engine and Dart SDK metadata"
        export FLUTTER_ROOT="$FSDK"
        bash "$FSDK/bin/internal/update_engine_version.sh" || fail "Flutter engine metadata preparation failed"
        bash "$FSDK/bin/internal/update_dart_sdk.sh" || fail "Flutter Dart SDK preparation failed"
        [ -s "$FSDK/bin/cache/dart-sdk/version" ] || fail "Flutter Dart version unavailable after preparation"
    fi
    step "Running Antigravity Flutter/Dart bionic patcher (agy-fix-flutter)"
    agy-fix-flutter || fail "Flutter compatibility patch failed; inspect the log"
    export PATH="$FSDK/bin:$PATH"
    step "Verifying Flutter startup (first run may take several minutes)"
    "$FSDK/bin/flutter" --version || fail "Flutter startup failed; inspect the log"
    refresh_bridges
    say "@@done"
}
op_flutterremove() {
    step "Removing Flutter SDK"
    rm -rf "$HOME/flutter_sdk"
    write_env
    refresh_bridges
    say "@@done"
}

# ------------------------------------------------------------ shield policies
# op_policy "<field>[=<value>]" — read/write userSettings in config.json.
# The 2.4.1 JS settings store cannot round-trip these fields (its schema
# predates internetAccessPolicy etc.), so agy_shield.js persists every pick
# here; the Go core watches the file and applies the values.
op_policy() {
    local cfg="$HOME/.gemini/config/config.json"
    [ -f "$cfg" ] || fail "no config.json"
    python3 - "$cfg" "$ARG" <<'PY' || fail "policy write"
import json, os, sys
cfg, arg = sys.argv[1], sys.argv[2]
FIELDS = {
    "autoExecutionPolicy": "enum",
    "enableTerminalSandbox": "bool",
    "nonWorkspaceFileAccessPolicy": "enum",
    "internetAccessPolicy": "enum",
    "browserJsExecutionPolicy": "enum",
}
try:
    with open(cfg) as f:
        d = json.load(f)
except Exception as e:
    print("@@error config: %s" % e)
    raise SystemExit(1)
us = d.setdefault("userSettings", {})
if arg.startswith("init,"):
    for item in arg[5:].split(","):
        if "=" not in item:
            raise SystemExit(1)
        field, val = item.split("=", 1)
        if field not in FIELDS or not val:
            raise SystemExit(1)
        current = us.get(field)
        if current is None or current == "" or (not isinstance(current, bool) and current == 0) or (isinstance(current, str) and current.endswith("_UNSPECIFIED")):
            us[field] = (val.lower() == "true") if FIELDS[field] == "bool" else val
    tmp = cfg + ".tmp"
    with open(tmp, "w") as f:
        json.dump(d, f, ensure_ascii=False, indent=1)
    os.replace(tmp, cfg)
elif arg:
    if "=" not in arg:
        print("@@error usage: policy field=value")
        raise SystemExit(1)
    field, val = arg.split("=", 1)
    if field not in FIELDS:
        print("@@error unknown field: %s" % field)
        raise SystemExit(1)
    if FIELDS[field] == "bool":
        us[field] = val.strip().lower() in ("1", "true", "yes", "on")
    else:
        us[field] = val
    tmp = cfg + ".tmp"
    with open(tmp, "w") as f:
        json.dump(d, f, ensure_ascii=False, indent=1)
    os.replace(tmp, cfg)
for field in FIELDS:
    v = us.get(field, "")
    if isinstance(v, bool):
        v = "true" if v else "false"
    print("@@kv %s %s" % (field, v))
PY
    say "@@done"
}

# ------------------------------------------------------------ verify
op_repairbt() {
    # Re-link broken/foreign build-tools stubs (e.g. shebangs pointing to a
    # foreign sandbox) onto the working binaries from $PREFIX/bin. Also used
    # to repair SDKs found on shared (noexec) storage where ELF binaries
    # cannot execute directly.
    say "@@repairbt start"
    refresh_build_tools
    say "@@repairbt done count=$(find "$SDK"/build-tools -maxdepth 2 -type l -name aidl 2>/dev/null | wc -l)"
    say "@@done"
}

# ------------------------------------------------------------ gradle/agp
GRDIST="$HOME/gradle-dist"
AGP_STATE="$HOME/.gemini/config/agy-agp.state" # selected AGP version; survives AGENTS.md rewrites
AGP_CACHE="$HOME/.gradle/caches/modules-2/files-2.1/com.android.tools.build/gradle"
AGENTS_TEMPLATE="$AGENTS"                       # shipped rules, re-copied on reset
AGENTS_LIVE="$HOME/.gemini/config/AGENTS.md"    # rules the agent reads right now
agp_read_state() { # -> prints selected AGP version or ""
    local v=""
    [ -r "$AGP_STATE" ] && v="$(tr -d '[:space:]' < "$AGP_STATE" 2>/dev/null)"
    case "$v" in [0-9]*[0-9]) printf '%s' "$v" ;; esac
}
GRADLE_URL_VER() { # version -> distribution URL
    printf 'https://services.gradle.org/distributions/gradle-%s-bin.zip' "$1"
}

# Rules block every agent must see: several Gradle/AGP versions coexist, the
# project decides which one is used, and the toolchain is repaired by selfheal.
GRADLE_AGP_DOC='## Gradle & AGP (multi-version toolchain)
- Several Gradle distributions coexist in `$HOME/gradle-dist/gradle-<ver>`; `$PREFIX/bin/gradle` is a symlink to the active one. Check `gradle --version` before building instead of assuming a version. Switching between downloaded versions is instant — never re-download to "fix" a version.
- Never run `./gradlew`: `/bin/sh` does not exist on Android and the wrapper download fails with `SSLException: the trustAnchors parameter must be non-empty`. Use `gradle -p <project> <task> --no-daemon` or `bash ./gradlew ...`.
- Version priority for a project: `.agy-toolchain` in the project root (`gradle=8.14.7`, `agp=8.7.3`, `java=17`, one per line; java= picks JDK 17/21 for that project and wins over the global JDK switch) -> `gradle/wrapper/gradle-wrapper.properties` -> `# AGY-AGP:` note -> latest stable. Never silently rewrite the project build files.
- AGP matrix: 8.7.3 -> Gradle >= 8.9, JDK 17; 9.0.0 / 9.1.1 -> Gradle >= 9.1, JDK 17+. The active AGP is stored in `~/.gemini/config/agy-agp.state`; other versions stay in the cache and can be switched instantly.
- AGP artifacts are fetched by `Settings > Tools > Gradle & AGP` into `~/.gradle/caches/modules-2/files-2.1/com.android.tools.build/gradle/<ver>`. Once fetched, builds resolve them without network (`--offline`).
- Headless equivalents: `bash $HOME/web/agy_tools.sh gradle "8.14.7 auto"` and `bash $HOME/web/agy_tools.sh agp "8.7.3 9.0.0 9.1.1"`.
- `~/.gradle/gradle.properties` already sets `android.aapt2FromMavenOverride`, `org.gradle.daemon=false`, `org.gradle.native=false` and the JVM temp paths. Do not override them per project without a real reason.
- JVM truststore: the bundled cacerts is PKCS12 protected by `changeit` while the JVM default password is empty, so HTTPS silently gets zero trust anchors and every Gradle/Maven download fails with `the trustAnchors parameter must be non-empty`. `65-agy-jvm.sh` exports the store AND the password; confirm with `bash $HOME/web/agy_tools.sh verify jvm`.
- A broken toolchain is repaired by `agy-selfheal` (or `bash agy_tools.sh selfheal`, UI: Settings > Tools > "Repair environment"): it re-creates bridges, relinks Gradle, reconciles the AGP note and rewrites this block. It runs hourly from `agy-daemon`. Do not reinstall packages to fix a symlink.'

# agents_block_put <file> <tag> <body> — writes one <!-- tag --> … <!-- /tag -->
# block and removes every previous copy, so repeated runs never duplicate text.
# The block is replaced WHERE IT ALREADY IS (or appended once). Rewriting it at
# EOF instead would make two coexisting blocks swap places on every call, so the
# file would differ every run and selfheal could never settle at fixed=0.
# Returns 0 only when the file actually changed.
agents_block_put() {
    local f="$1" tag="$2" body="$3"
    local tmp out bodyf
    tmp="$PREFIX/tmp/.agy-agents-$$-$RANDOM"
    out="${tmp}.out"
    bodyf="${tmp}.body"
    [ -n "$f" ] && [ -n "$tag" ] || return 1
    mkdir -p "$(dirname "$f")" 2>/dev/null
    [ -f "$f" ] || : > "$f" 2>/dev/null || return 1
    printf '%s\n' "$body" > "$bodyf" 2>/dev/null || return 1
    awk -v t="<!-- $tag -->" -v e="<!-- /$tag -->" -v bf="$bodyf" '
        function emit(   l) { while ((getline l < bf) > 0) print l; close(bf) }
        $0 == t {
            if (!ins) { print t; emit(); print e; ins = 1; skip = 1 }
            next
        }
        skip && $0 == e { skip = 0; next }
        skip { next }
        { print }
        END { if (!ins) { print ""; print t; emit(); print e } }
    ' "$f" > "$out" 2>/dev/null || { rm -f "$tmp" "$out" "$bodyf"; return 1; }
    rm -f "$tmp" "$bodyf"
    if cmp -s "$out" "$f"; then
        rm -f "$out"
        return 1
    fi
    mv -f "$out" "$f" 2>/dev/null || { rm -f "$out"; return 1; }
}

# agents_block_body <file> <tag> — prints the lines between <!-- tag --> and
# <!-- /tag -->. Used so static rule blocks live in the shipped AGENTS.md only:
# selfheal copies them into the live file instead of keeping a second, drifting
# copy of the same text inside this script.
agents_block_body() {
    local f="$1" tag="$2"
    [ -f "$f" ] && [ -n "$tag" ] || return 0
    sed -n "/^<!-- $tag -->$/,/^<!-- \/$tag -->$/p" "$f" 2>/dev/null | sed '1d;$d'
}

# agents_live_allows_block <tag> — when the user customized AGENTS.md explicitly
# (marker .agents-user-custom), only update blocks whose <!-- tag --> marker is
# still present in AGENTS_LIVE instead of re-appending removed template blocks.
agents_live_allows_block() {
    local tag="$1"
    [ -n "$tag" ] || return 1
    if [ -f "$HOME/.gemini/config/.agents-user-custom" ]; then
        [ -f "$AGENTS_LIVE" ] && grep -qx "<!-- $tag -->" "$AGENTS_LIVE" 2>/dev/null
        return $?
    fi
    return 0
}

# agents_block_sync <tag> — mirror a static block from the shipped template into
# the live rules file the agent reads. Returns 0 only when the live file changed.
agents_block_sync() {
    local tag="$1" body
    case "$AGENTS_LIVE" in
        "$AGENTS_TEMPLATE"|"") return 1 ;;
    esac
    agents_live_allows_block "$tag" || return 1
    body="$(agents_block_body "$AGENTS_TEMPLATE" "$tag")"
    [ -n "$body" ] || return 1
    agents_block_put "$AGENTS_LIVE" "$tag" "$body"
}

gradle_write_agents_note() { # agp-version, gradle-min, jdk
    local agp="$1" gmin="$2" jdk="$3" body
    mkdir -p "$(dirname "$AGP_STATE")" 2>/dev/null
    printf '%s\n' "$agp" > "$AGP_STATE" 2>/dev/null || true
    body="# AGY-AGP: $agp
## $(L "Android Gradle Plugin — активная версия" "Android Gradle Plugin — active version")
- AGP: $agp · Gradle ≥ $gmin · JDK $jdk
- $(L "В проекте" "In the project"): plugins { id 'com.android.application' version '$agp' }
- $(L "Артефакты AGP уже в кэше Gradle" "AGP artifacts are in the Gradle cache"): ~/.gradle/caches/modules-2/files-2.1/com.android.tools.build/gradle
- $(L "Другие версии ставятся и переключаются" "Other versions install and switch") : $(L "Инструменты › Gradle & AGP" "Tools › Gradle & AGP")
- $(L "Свои версии для проекта" "Project-specific versions"): .agy-toolchain (gradle=<ver>, agp=<ver>, java=17|21)"
    agents_block_put "$AGENTS_TEMPLATE" "AGY-AGP-ACTIVE" "$body" || true
    if [ ! -L "$AGENTS_LIVE" ] && agents_live_allows_block "AGY-AGP-ACTIVE"; then
        agents_block_put "$AGENTS_LIVE" "AGY-AGP-ACTIVE" "$body" || true
    fi
    say "@@agp $agp"
}

# ------------------------------------------------------------ gradle versions
gradle_have() { [ -x "$GRDIST/gradle-$1/bin/gradle" ]; }
gradle_cached_versions() { # -> installed distributions, one per line
    local d v
    for d in "$GRDIST"/gradle-*/bin/gradle; do
        [ -x "$d" ] || continue
        v="${d#"$GRDIST/gradle-"}"; printf '%s\n' "${v%/bin/gradle}"
    done
}
gradle_pick_for_agp() { # agp-version -> compatible cached Gradle, rc!=0 if none
    local v
    case "$1" in
        9.*) for v in 9.9.1 9.3.1 9.2.0 9.1.0; do gradle_have "$v" && { printf '%s' "$v"; return 0; }; done
             for v in $(gradle_cached_versions); do case "$v" in 9.*) printf '%s' "$v"; return 0 ;; esac; done ;;
        8.*) for v in 8.14.7 8.14 8.10.2 8.9; do gradle_have "$v" && { printf '%s' "$v"; return 0; }; done
             for v in $(gradle_cached_versions); do case "$v" in 8.*) printf '%s' "$v"; return 0 ;; esac; done ;;
    esac
    return 1
}
gradle_ensure() { # version — download and unpack into $GRDIST unless already there
    local ver="$1" url name z dir
    case "$ver" in ''|*[!0-9.]*) fail "bad gradle version: $ver" ;; esac
    dir="$GRDIST/gradle-$ver"
    if [ -x "$dir/bin/gradle" ]; then
        step "Gradle $ver already cached"
        say "@@gradle-cached $ver"
        return 0
    fi
    command -v unzip >/dev/null 2>&1 || pkg install unzip || fail "unzip"
    url="$(GRADLE_URL_VER "$ver")"; name="gradle-$ver-bin.zip"
    mkdir -p "$GRDIST"
    step "Download Gradle $ver"
    z="$PREFIX/tmp/$name"
    curl -# -fL --retry 5 --retry-all-errors --retry-delay 3 --retry-max-time 900 -C - -o "$z" "$url" \
        || curl -# -fL --retry 5 --retry-all-errors --retry-delay 3 --retry-max-time 900 -o "$z" "$url" \
        || fail "download $name"
    step "Unpack"
    local unpack_tmp="$GRDIST/.agy-unpack-$$"
    rm -rf "$unpack_tmp"; mkdir -p "$unpack_tmp"
    if ! unzip -q "$z" -d "$unpack_tmp" || [ ! -d "$unpack_tmp/gradle-$ver" ]; then
        rm -rf "$unpack_tmp"
        fail "unpack $name"
    fi
    if [ -e "$dir" ]; then mv "$dir" "$dir.old.$$" || { rm -rf "$unpack_tmp"; fail "backup old gradle-$ver"; }; fi
    if ! mv "$unpack_tmp/gradle-$ver" "$dir"; then
        [ -e "$dir.old.$$" ] && mv "$dir.old.$$" "$dir" 2>/dev/null || true
        rm -rf "$unpack_tmp"
        fail "move gradle-$ver"
    fi
    rm -rf "$dir.old.$$" "$unpack_tmp" "$z"
    say "@@gradle-cached $ver"
}
gradle_activate() { # version — point $PREFIX/bin/gradle at it
    local dir="$GRDIST/gradle-$1"
    [ -x "$dir/bin/gradle" ] || fail "gradle $1 is not installed"
    if [ -e "$PREFIX/bin/gradle" ] && [ ! -L "$PREFIX/bin/gradle" ] && [ ! -e "$PREFIX/bin/gradle.agy-original" ]; then
        cp -p "$PREFIX/bin/gradle" "$PREFIX/bin/gradle.agy-original" || fail "backup pkg gradle"
    fi
    ln -sf "$dir/bin/gradle" "$PREFIX/bin/gradle.agy-new" && mv -f "$PREFIX/bin/gradle.agy-new" "$PREFIX/bin/gradle" || fail "switch gradle"
    refresh_bridges
    say "@@gradle-active $1"
}

# ------------------------------------------------------------ project pinning
agy_project_dir() { printf '%s' "${AGY_PROJECT_DIR:-$PWD}"; }
toolchain_pin() { # key -> value from <project>/.agy-toolchain (may be empty)
    local f v
    for f in "$PWD/.agy-toolchain" "$(agy_project_dir)/.agy-toolchain"; do
        [ -r "$f" ] || continue
        v="$(sed -n "s/^[[:space:]]*$1[[:space:]]*=[[:space:]]*\([^[:space:]#]*\).*/\1/p" "$f" 2>/dev/null | head -n1)"
        [ -n "$v" ] && { printf '%s' "$v"; return 0; }
    done
    printf ''
}
agp_pick_auto() { # -> AGP version requested by the current project
    local v f
    v="$(toolchain_pin agp)"; [ -n "$v" ] && { printf '%s' "$v"; return 0; }
    for f in "$(agy_project_dir)/build.gradle" "$(agy_project_dir)/build.gradle.kts" "$(agy_project_dir)/gradle/libs.versions.toml"; do
        [ -r "$f" ] || continue
        case "$f" in
            *.toml) v="$(sed -n "s/^[[:space:]]*agp[[:space:]]*=[[:space:]]*[\"']\([0-9][0-9.]*\)[\"'].*/\1/p" "$f" 2>/dev/null | head -n1)" ;;
            *)      v="$(sed -n 's/.*com\.android\.tools\.build:gradle:\([0-9][0-9.]*\).*/\1/p' "$f" 2>/dev/null | head -n1)"
                    [ -n "$v" ] || v="$(sed -n "s/.*com\.android\.\(application\|library\|dynamic-feature\)[\"']\{0,1\}[[:space:]]*version[[:space:]]*[\"']\([0-9][0-9.]*\)[\"'].*/\2/p" "$f" 2>/dev/null | head -n1)" ;;
        esac
        [ -n "$v" ] && { printf '%s' "$v"; return 0; }
    done
    v="$(agp_read_state)"
    [ -n "$v" ] || v="$(agp_cached_versions | sort -V 2>/dev/null | tail -n1)"
    [ -n "$v" ] && { printf '%s' "$v"; return 0; }
    return 1
}
gradle_pick_auto() { # -> prints version to stdout, rc!=0 on failure
    # 0) Явное закрепление версии проектом (.agy-toolchain)
    local v=""
    v="$(toolchain_pin gradle)"
    case "$v" in [0-9]*) echo "$v"; return 0 ;; esac
    # 1) Gradle wrapper проекта (в cwd или в AGY_PROJECT_DIR)
    local props="" f=""
    for f in "$PWD/gradle/wrapper/gradle-wrapper.properties" "$(agy_project_dir)/gradle/wrapper/gradle-wrapper.properties"; do
        if [ -r "$f" ]; then
            props="$f"; break
        fi
    done
    if [ -n "$props" ]; then
        local wv=""
        wv="$(sed -n 's|^distributionUrl=.*gradle-\([0-9][0-9.]*\)-.*zip$|\1|p' "$props" | head -n1)"
        case "$wv" in [0-9]*) echo "$wv"; return 0 ;; esac
    fi
    # 2) Заметка AGP (постоянный файл состояния -> AGENTS.md) -> минимальный Gradle
    local agp="" gmin=""
    agp="$(toolchain_pin agp)"
    [ -n "$agp" ] || agp="$(agp_read_state)"
    [ -n "$agp" ] || agp="$(sed -n 's/^# AGY-AGP: \([0-9][0-9.]*\)$/\1/p' "$AGENTS_TEMPLATE" 2>/dev/null | head -n1)"
    case "$agp" in
        9.*) gmin="9.1.0" ;;
        8.*) gmin="8.9" ;;
    esac
    if [ -n "$gmin" ]; then echo "$gmin"; return 0; fi
    # 3) Последняя стабильная из официального реестра версий
    local latest=""
    latest="$(curl -fsSL --max-time 20 https://services.gradle.org/versions/current 2>/dev/null \
        | sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([0-9][0-9.]*\)".*/\1/p' | head -n1)"
    case "$latest" in [0-9]*) echo "$latest"; return 0 ;; esac
    echo "9.9.1" # проверенный fallback, если сеть недоступна
    return 0
}

op_gradle() { # ARG = version(s), space-separated, e.g. "8.9 8.14.7 9.1.0 9.9.1" or "auto"
    local vers="${ARG:-}" ver pick="" auto="" resolved=""
    [ -n "$vers" ] || fail "no gradle version"
    # "auto" может идти вместе с явными версиями — резолвим его отдельно
    for ver in $vers; do
        if [ "$ver" = "auto" ]; then auto=1; else resolved="$resolved $ver"; fi
    done
    if [ -n "$auto" ]; then
        step "Pick Gradle version for the project"
        pick="$(gradle_pick_auto)" || fail "pick gradle version"
        step "Selected: Gradle $pick"
        resolved="$resolved $pick"
    fi
    vers="${resolved# }"
    [ -n "$vers" ] || fail "no gradle version"
    local jpin; jpin="$(java_pin_project)"
    if [ -n "$jpin" ] && [ ! -x "$(java_home_of "$jpin")/bin/java" ]; then
        say "@@warn .agy-toolchain pins java=$jpin but OpenJDK $jpin is not installed"
    fi
    for ver in $vers; do gradle_ensure "$ver" || fail "install gradle $ver"; done
    # Активируется последняя версия из списка; остальные остаются
    # предзагруженными и переключаются мгновенно (симлинк) без скачивания.
    ver="${vers##* }"
    step "Switch gradle -> $ver"
    gradle_activate "$ver"
    say "@@gradle $ver"
    say "@@done"
}
op_gradleremove() {
    step "Restore packaged gradle"
    if [ -e "$PREFIX/bin/gradle.agy-original" ]; then
        mv -f "$PREFIX/bin/gradle.agy-original" "$PREFIX/bin/gradle" || fail "restore gradle"
    elif [ -L "$PREFIX/bin/gradle" ]; then
        case "$(readlink "$PREFIX/bin/gradle")" in "$GRDIST"/*) rm -f "$PREFIX/bin/gradle"; ensure_index; pkg install gradle || true ;; esac
    fi
    refresh_bridges
    say "@@done"
}

# ------------------------------------------------------------ Android Gradle Plugin
agp_cached_versions() { # -> AGP versions already present in the Gradle cache
    local d v
    for d in "$AGP_CACHE"/*/; do
        [ -d "$d" ] || continue
        v="$(basename "$d")"
        case "$v" in [0-9]*[0-9]) printf '%s\n' "$v" ;; esac
    done
}
agp_cached() { # version -> 0 if the artifact tree is in the cache
    local d="$AGP_CACHE/$1"
    [ -d "$d" ] && [ -n "$(ls "$d" 2>/dev/null)" ]
}
agp_fetch() { # agp-version, gradle-min — resolve the plugin into the Gradle cache
    local agp="$1" gmin="$2" gv dir log rc
    gv="$(gradle_pick_for_agp "$agp")"
    if [ -z "$gv" ]; then
        gv="$gmin"
        step "Gradle $gv is required by AGP $agp"
        gradle_ensure "$gv" || fail "install Gradle $gv"
        gradle_activate "$gv" || true
        gv="$(gradle_pick_for_agp "$agp")" || fail "no Gradle distribution for AGP $agp"
    fi
    step "Download AGP $agp (Gradle $gv, first run takes a few minutes)"
    dir="$PREFIX/tmp/agy-agp-fetch-$$"
    rm -rf "$dir" 2>/dev/null; mkdir -p "$dir" 2>/dev/null || fail "create temp project"
    cat > "$dir/settings.gradle" <<'AGY_AGP_SETTINGS'
dependencyResolutionManagement {
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = 'agy-agp-fetch'
AGY_AGP_SETTINGS
    cat > "$dir/build.gradle" <<AGY_AGP_BUILD
plugins { id 'java-library' }
configurations { agpFetch }
dependencies { agpFetch 'com.android.tools.build:gradle:$agp' }
tasks.register('fetchAgp') {
    doLast { println "AGP-ARTIFACTS " + configurations.agpFetch.files.size() }
}
AGY_AGP_BUILD
    log="$PREFIX/tmp/agy-agp-$agp.log"
    # Stream Gradle progress to the job log. A silent background download used
    # to look frozen in the UI, while later selected components waited behind it.
    timeout --signal=TERM --kill-after=15s 1800 \
        "$GRDIST/gradle-$gv/bin/gradle" -p "$dir" fetchAgp --no-daemon --console=plain --info 2>&1 | tee "$log"
    rc=${PIPESTATUS[0]}
    if [ "$rc" -ne 0 ]; then
        say "$(L "Последние строки журнала Gradle:" "Last Gradle log lines:")"
        tail -n 15 "$log" 2>/dev/null
        rm -rf "$dir" 2>/dev/null
        say "@@fail agp-$agp $(L "загрузка не удалась" "download failed")"
        fail "download AGP $agp"
    fi
    rm -rf "$dir" 2>/dev/null
    if ! agp_cached "$agp"; then
        say "@@fail agp-$agp $(L "артефакт не попал в кэш" "artifact did not land in the cache")"
        fail "AGP $agp is missing from the Gradle cache"
    fi
    say "@@agp-cached $agp"
    say "$(L "AGP $agp готов — сборки берут артефакты из кэша, работает и --offline" "AGP $agp is ready — builds resolve it from the cache, --offline included")"
}
# agp_java_reconcile <agp> — AGP 8.x is built/tested on JDK 17, AGP 9.x
# needs JDK 17+. A project pin java= always wins (warn on conflict, never
# rewrite the pin); without a pin, picking AGP 8.x switches the global JDK
# to 17 when it is installed, so Gradle does not silently run on 21.
agp_java_reconcile() {
    local agp="$1" pin want=""
    pin="$(java_pin_project)"
    case "$agp" in 8.*) want=17 ;; 9.*) want="17+" ;; *) return 0 ;; esac
    if [ -n "$pin" ]; then
        if [ "$want" = 17 ] && [ "$pin" != 17 ]; then
            say "@@warn AGP $agp expects JDK 17 but .agy-toolchain pins java=$pin; keeping the pin"
        fi
        export JAVA_HOME="$(java_home_of "$pin")"
        return 0
    fi
    if [ "$want" = 17 ]; then
        if [ -x "$(java_home_of 17)/bin/java" ]; then
            if [ "$(java_state_read)" != 17 ]; then
                mkdir -p "$(dirname "$JAVA_STATE")" && printf '17\n' > "$JAVA_STATE"
                step "$(L "AGP $agp: JDK переключён на 17" "AGP $agp: JDK switched to 17")"
                say "@@java-active 17"
            fi
            export JAVA_HOME="$(java_home_of 17)"
        else
            say "@@warn AGP $agp expects JDK 17 but OpenJDK 17 is not installed"
        fi
    else
        local cur; cur="$(java_resolve_version global)" || cur=""
        [ -n "$cur" ] && export JAVA_HOME="$(java_home_of "$cur")"
    fi
    write_env
}
op_agp() { # ARG = AGP version(s) or "auto", space-separated, e.g. "8.7.3 9.0.0 9.1.1"
    local list="${ARG:-}" agp gmin jdk last="" resolved=""
    [ -n "$list" ] || fail "no AGP version"
    for agp in $list; do
        if [ "$agp" = "auto" ]; then
            agp="$(agp_pick_auto)" || fail "pick AGP version for the project"
            step "AGP for this project: $agp"
        fi
        case "$agp" in ''|*[!0-9.]*) fail "unknown AGP version: $agp" ;; esac
        resolved="$resolved $agp"
    done
    for agp in $resolved; do
        case "$agp" in
            8.*) gmin="8.9";  jdk="17" ;;
            9.*) gmin="9.1";  jdk="17+" ;;
            *) fail "unknown AGP version: $agp" ;;
        esac
        agp_java_reconcile "$agp"
        if agp_cached "$agp"; then
            step "AGP $agp already in the Gradle cache"
            say "@@agp-cached $agp"
        else
            agp_fetch "$agp" "$gmin"
        fi
        gradle_write_agents_note "$agp" "$gmin" "$jdk"
        last="$agp"
    done
    [ -n "$last" ] || fail "no AGP version"
    say "@@agp-active $last"
    say "@@agp $last"
    say "@@done"
}

# ------------------------------------------------------------ self-heal
# Repairs the pieces that silently break after app updates: the environment
# profile, the Gradle launcher symlink, the AGP state/note pair and the
# AGENTS.md blocks. Used by Settings › Tools and by the background daemon.
op_selfheal() {
    local fixed=0 gl gv ga note best
    if [ -n "${PREFIX:-}" ] && [ -d "$PREFIX/lib" ]; then
        export LD_LIBRARY_PATH="$PREFIX/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
    fi
    # Guard against broken libcrypto.so.4 (coreutils updated before openssl 4.x)
    if ! dirname / >/dev/null 2>&1 || ! printf 'a' | tr a b >/dev/null 2>&1; then
        step "Repair coreutils / OpenSSL shared libraries"
        pkg install openssl3 openssl >/dev/null 2>&1 || pkg upgrade >/dev/null 2>&1 || true
        fixed=$((fixed + 1))
    fi
    step "Environment profile and bridges"
    write_env 2>/dev/null && fixed=$((fixed + 1)) || say "@@selfheal warn env"
    refresh_bridges 2>/dev/null || true
    say "@@selfheal env"
    # fix18: report the resolved Android chain after the repair pass.
    local sh_jv sh_ndk
    sh_jv="$(java_resolve_version global)" || sh_jv=""
    [ -n "$sh_jv" ] && say "@@java-active $sh_jv"
    sh_ndk="$(ndk_active_dir)" || sh_ndk=""
    [ -n "$sh_ndk" ] && say "@@ndk-active $(ndk_revision_of "$sh_ndk")"
    [ -L "$SDK/cmake/3.22.1/bin/cmake" ] && say "@@cmake-bridge 3.22.1 ok"
    [ -x "$SDK/cmake/3.22.1-kitware/bin/cmake" ] && say "@@cmake3221 3.22.1"
    say "@@selfheal android-env"
    # 0) JVM trust store: the only fix that also reaches JVMs the app forks with
    # its own environment (Gradle daemon, sdkmanager, Maven, jadx).
    step "JVM trust store"
    jvm_truststore_normalize && { fixed=$((fixed + 1)); say "@@selfheal truststore"; } || say "@@selfheal warn truststore"
    # 1) Gradle launcher
    gl=""
    if [ -L "$PREFIX/bin/gradle" ]; then
        gl="$(readlink "$PREFIX/bin/gradle" 2>/dev/null)"
        [ -x "$gl" ] || gl=""
    fi
    case "$gl" in
        "") best="$(gradle_pick_for_agp "$(agp_read_state)")" || best=""
            [ -n "$best" ] || best="$(gradle_cached_versions | sort -V 2>/dev/null | tail -n1)"
            if [ -n "$best" ]; then
                step "Relink gradle -> $best"
                gradle_activate "$best" && fixed=$((fixed + 1))
                say "@@selfheal gradle $best"
            fi ;;
        *)  gv="$(printf '%s' "$gl" | sed -n 's|.*/gradle-\([0-9][0-9.]*\)/bin/gradle$|\1|p')"
            [ -n "$gv" ] && say "@@gradle-active $gv" ;;
    esac
    # 2) AGP state <-> AGENTS.md note
    ga="$(agp_read_state)"
    note="$(sed -n 's/^# AGY-AGP: \([0-9][0-9.]*\)$/\1/p' "$AGENTS_TEMPLATE" 2>/dev/null | head -n1)"
    if [ -z "$ga" ] && [ -n "$note" ]; then
        mkdir -p "$(dirname "$AGP_STATE")" 2>/dev/null
        if printf '%s\n' "$note" > "$AGP_STATE" 2>/dev/null; then
            fixed=$((fixed + 1)); say "@@selfheal agp-state $note"
        fi
    elif [ -n "$ga" ] && [ "$ga" != "$note" ]; then
        case "$ga" in
            8.*) gradle_write_agents_note "$ga" "8.9" "17" ;;
            9.*) gradle_write_agents_note "$ga" "9.1" "17+" ;;
        esac
        fixed=$((fixed + 1)); say "@@selfheal agp-note $ga"
    fi
    # 3) Rules blocks (template + live rules the agent reads now)
    agents_block_put "$AGENTS_TEMPLATE" "AGY-GRADLE-AGP" "$GRADLE_AGP_DOC" && fixed=$((fixed + 1))
    case "$AGENTS_LIVE" in
        "$AGENTS_TEMPLATE"|"") : ;;
        *) agents_live_allows_block "AGY-GRADLE-AGP" && agents_block_put "$AGENTS_LIVE" "AGY-GRADLE-AGP" "$GRADLE_AGP_DOC" && fixed=$((fixed + 1)) ;;
    esac
    # Static rules shipped in AGENTS.md itself (language policy, build
    # versioning). They live in the template only; the live copy is repaired
    # from it, so an app update never leaves the agent with stale rules.
    for _tag in AGY-LANG AGY-BUILD-VERSION; do
        agents_block_sync "$_tag" && fixed=$((fixed + 1)) && say "@@selfheal rules $_tag"
    done
    say "@@selfheal agents"
    # 4) Legacy duplicated "# AGY-AGP:" debris in $HOME/AGENTS.md (old bug)
    if [ -f "$HOME/AGENTS.md" ] && ! grep -qvE '^(# AGY-AGP:.*|## Android Gradle Plugin.*|-[[:space:]].*|[[:space:]]*)$' "$HOME/AGENTS.md"; then
        mv -f "$HOME/AGENTS.md" "$HOME/.agy-stray-AGENTS.md" 2>/dev/null && { fixed=$((fixed + 1)); say "@@selfheal stray-agents"; }
    fi
    # 5) Mobile 360px adaptation for swarm_board sidecar (idempotent)
    if [ -d "$HOME/.gemini/antigravity-app/builtin/plugins/swarm/sidecars/swarm_board" ] && [ -x "$PREFIX/bin/python3" ]; then
        "$PREFIX/bin/python3" - "$HOME/.gemini/antigravity-app/builtin/plugins/swarm/sidecars/swarm_board" <<'PYSWARM' 2>/dev/null || true
import pathlib, re, sys
sb = pathlib.Path(sys.argv[1])
ih = sb / "index.html"
if ih.is_file():
    s = ih.read_text("utf-8")
    ns = re.sub(r'<link[^>]+fonts\.g(?:oogleapis|static)\.com[^>]*>\s*', '', s)
    if ns != s:
        ih.write_text(ns, "utf-8")
cs = sb / "styles.css"
if cs.is_file():
    s = cs.read_text("utf-8")
    marker = "/* fix27-mobile-360 */"
    if marker not in s:
        s += "\n" + marker + "\n" + (
            "@media (max-width: 480px) {\n"
            "  .tabs { gap: 14px; -webkit-mask-image: linear-gradient(to right, #000 88%, transparent); mask-image: linear-gradient(to right, #000 88%, transparent); padding-right: 18px; }\n"
            "  .tab, .btn, button, select { min-height: 36px; }\n"
            "  .head-row, .toolbar, .player-row, .meta { flex-wrap: wrap; gap: 6px; }\n"
            "}\n"
        )
        cs.write_text(s, "utf-8")
aj = sb / "app.js"
if aj.is_file():
    s = aj.read_text("utf-8")
    if "/* fix27-backoff */" not in s and "settleParkedHistory(false);" in s:
        s = s.replace(
            "let pollInFlight = false;",
            "let pollInFlight = false; let _fix27Errs = 0; /* fix27-backoff */",
            1
        )
        s = s.replace(
            "state.lastOk = Date.now();",
            "state.lastOk = Date.now(); _fix27Errs = 0;",
            1
        )
        s = s.replace(
            "settleParkedHistory(false);\n    } finally {",
            "settleParkedHistory(false); _fix27Errs = Math.min(_fix27Errs + 1, 5); delay = Math.min(30000, pollMs * Math.pow(2, _fix27Errs));\n    } finally {",
            1
        )
        s = s.replace(
            "await navigator.clipboard.writeText(",
            "if (navigator.userActivation && !navigator.userActivation.isActive) throw new Error('no gesture'); await navigator.clipboard.writeText("
        )
        aj.write_text(s, "utf-8")
PYSWARM
    fi
    say "@@selfheal fixed=$fixed"
    say "@@done"
}


op_verify() {
    local ok=0 bad=0
    verify_aidl() {
        local dir rc
        dir="$(mktemp -d "$PREFIX/tmp/agy-aidl-XXXXXX")" || return 1
        mkdir -p "$dir/com/agytest" "$dir/out" || { rm -rf "$dir"; return 1; }
        printf 'package com.agytest; interface ITest { int getVersion(); }\n' > "$dir/com/agytest/ITest.aidl"
        aidl -I"$dir" "$dir/com/agytest/ITest.aidl" -o "$dir/out"
        rc=$?
        if [ "$rc" -eq 0 ] && [ -s "$dir/out/com/agytest/ITest.java" ]; then echo "AIDL compilation succeeded"; else rc=1; echo "AIDL compilation failed or output is missing"; fi
        rm -rf "$dir"
        return "$rc"
    }
    # Gradle/Maven HTTPS only works when a JVM can open a store with real
    # anchors. The flags-free case is the one that matters: the app forks Gradle
    # daemons/sdkmanager with its own environment, where profile.d never ran.
    # So assert BOTH the store contents and what a flag-free JVM actually sees —
    # the old check only proved a flagged shell could read some store, which is
    # why it stayed green while every real build failed with
    # "the trustAnchors parameter must be non-empty".
    verify_jdk_java() (
        # Direct JDK launch bypasses the runtime bridge, but still needs the
        # native libraries from the Android userspace prefix.
        export LD_LIBRARY_PATH="$PREFIX/lib"
        unset JAVA_TOOL_OPTIONS JDK_JAVA_OPTIONS _JAVA_OPTIONS
        "$@"
    )
    verify_truststore() {
        local jdk ts spec n d bad=0 seen=0 line=""
        local -a jdks=()
        while IFS= read -r jdk; do jdks+=("$jdk"); done < <(jdk_list)
        [ "${#jdks[@]}" -gt 0 ] || { echo "no usable JDK found"; return 1; }
        for jdk in "${jdks[@]}"; do
            ts="$(ts_store_of "$jdk")"
            seen=$((seen + 1))
            if [ ! -f "$ts" ]; then
                [ -L "$ts" ] && echo "$(basename "$jdk"): cacerts is a dangling link -> $(readlink "$ts")" \
                              || echo "$(basename "$jdk"): missing $ts"
                bad=$((bad + 1)); continue
            fi
            case "$(ts_magic "$ts")" in
                feedfeed) spec="JKS:-:$ts" ;;
                *)        spec="PKCS12:changeit:$ts" ;;
            esac
            if ! ts_compile; then
                echo "$(basename "$jdk"): cannot compile AgyTruststore probe"
                return 1
            fi
            if ! n="$(verify_jdk_java "$jdk/bin/java" -cp "$TS_DIR" AgyTruststore check "$spec" 2>&1)"; then
                echo "$(basename "$jdk"): store probe failed: $(printf '%s\n' "$n" | grep -v '^Picked up ' | head -n1)"
                bad=$((bad + 1)); continue
            fi
            n="$(printf '%s\n' "$n" | sed -n 's/^@@entries \([0-9][0-9]*\)$/\1/p' | head -n1)"
            if ! d="$(verify_jdk_java "$jdk/bin/java" -cp "$TS_DIR" AgyTruststore defcheck 2>&1)"; then
                echo "$(basename "$jdk"): flag-free probe failed: $(printf '%s\n' "$d" | head -n1)"
                bad=$((bad + 1)); continue
            fi
            d="$(printf '%s\n' "$d" | sed -n 's/.*anchors=\([0-9][0-9]*\).*/\1/p' | head -n1)"
            if [ "${n:-0}" -lt 20 ] 2>/dev/null || [ "${d:-0}" -lt 20 ] 2>/dev/null; then
                echo "$(basename "$jdk"): store holds ${n:-0} anchors, a flag-free JVM sees ${d:-0}"
                bad=$((bad + 1))
            else
                line="${line:+$line, }$(basename "$jdk") anchors=$n default=$d"
            fi
        done
        [ "$bad" -eq 0 ] || return 1
        echo "truststore ok: $line"
    }
    verify_agp() {
        local v
        v="$(agp_cached_versions | tr '\n' ' ')"
        [ -n "${v% }" ] || { echo "no AGP artifacts in the Gradle cache"; return 1; }
        echo "cached AGP: ${v% }"
    }
    chk() { # name, command...
        local name="$1"; shift
        local out code tmp="$PREFIX/tmp/agy-verify-$$-$name"
        mkdir -p "$PREFIX/tmp"
        # A hanging tool (flutter's first run, a JVM waiting on a lock) used to
        # block the whole queue: the panel stayed on "Checking…" with no way out.
        # External `timeout` cannot exec shell functions (verify_aidl,
        # verify_truststore, verify_agp) — run functions directly.
        if [ "$(type -t "$1" 2>/dev/null || true)" = function ]; then
            "$@" >"$tmp" 2>&1; code=$?
        elif command -v timeout >/dev/null 2>&1; then
            timeout 120 "$@" >"$tmp" 2>&1; code=$?
        else
            "$@" >"$tmp" 2>&1; code=$?
        fi
        # Every JVM tool prints "Picked up JAVA_TOOL_OPTIONS/_JAVA_OPTIONS" on
        # stderr before its own output. Those two lines would fill the two
        # lines reported here and hide the actual version, so drop them.
        out="$(grep -v '^Picked up ' "$tmp" | head -n 2 | tr '\n' ' ')"; rm -f "$tmp"
        if [ "$code" -eq 124 ]; then out="timed out after 120s"; fi
        if [ "$code" -eq 0 ]; then
            printf '@@ok %s %s\n' "$name" "$out"; ok=$((ok+1))
        else
            printf '@@fail %s %s\n' "$name" "$out"; bad=$((bad+1))
        fi
    }

    # --- fix18: whole Android chain, the way run_command actually sees it ---
    verify_android_env() {
        local out rc=0
        # 1) Clean core-like env through the runtime bash bridge: this is the
        #    exact path that used to lose ANDROID_HOME/JAVA_HOME.
        if [ -x "$RB/bash" ]; then
            out="$(env -i HOME="$HOME" PREFIX="$PREFIX" LD_LIBRARY_PATH="$PREFIX/lib" PATH="$RB:$PREFIX/bin:/system/bin" \
                "$RB/bash" --noprofile --norc -c 'printf "AH=%s SR=%s JH=%s GUH=%s NDK=%s BE=%s" "$ANDROID_HOME" "$ANDROID_SDK_ROOT" "$JAVA_HOME" "$GRADLE_USER_HOME" "$ANDROID_NDK_HOME" "$BASH_ENV"' 2>&1)"
        else
            echo "runtime bash bridge missing ($RB/bash); run selfheal"; return 1
        fi
        case "$out" in *"AH=$SDK"*) ;; *) echo "ANDROID_HOME not exported via bash bridge: $out"; rc=1 ;; esac
        case "$out" in *"SR=$SDK"*) ;; *) echo "ANDROID_SDK_ROOT not exported: $out"; rc=1 ;; esac
        case "$out" in *"GUH=$HOME/.gradle"*) ;; *) echo "GRADLE_USER_HOME not exported: $out"; rc=1 ;; esac
        case "$out" in *"BE=$ENVF"*) ;; *) echo "BASH_ENV not exported for child shells: $out"; rc=1 ;; esac
        local jv; jv="$(java_resolve_version global)" || jv=""
        if [ -n "$jv" ]; then
            case "$out" in *"JH=$(java_home_of "$jv")"*) ;; *) echo "JAVA_HOME mismatch (want JDK $jv): $out"; rc=1 ;; esac
        fi
        local nd; nd="$(ndk_active_dir)" || nd=""
        if [ -n "$nd" ]; then
            case "$out" in *"NDK=$nd"*) ;; *) echo "ANDROID_NDK_HOME mismatch (want $nd): $out"; rc=1 ;; esac
        fi
        # 2) BASH_ENV alone (no bridge): child non-interactive bash.
        if [ -x "$PREFIX/bin/bash" ]; then
            out="$(env -i HOME="$HOME" PREFIX="$PREFIX" LD_LIBRARY_PATH="$PREFIX/lib" PATH="$PREFIX/bin:/system/bin" BASH_ENV="$ENVF" \
                "$PREFIX/bin/bash" --noprofile --norc -c 'printf "%s|%s" "$ANDROID_HOME" "$JAVA_HOME"' 2>&1)"
            case "$out" in "$SDK|"*) ;; *) echo "BASH_ENV loader failed: $out"; rc=1 ;; esac
        fi
        # 2b) True cold start: bare env -i into $PREFIX/bin/bash without pre-set BASH_ENV/LD_LIBRARY_PATH.
        if [ -x "$PREFIX/bin/bash" ]; then
            out="$(env -i HOME="$HOME" PREFIX="$PREFIX" "$PREFIX/bin/bash" --noprofile --norc -c                 'printf "AH=%s SR=%s NH=%s NR=%s CM=%s JH=%s GUH=%s LD=%s BE=%s EV=%s"                 "$ANDROID_HOME" "$ANDROID_SDK_ROOT" "$ANDROID_NDK_HOME" "$ANDROID_NDK_ROOT"                 "$ANDROID_CMAKE_HOME" "$JAVA_HOME" "$GRADLE_USER_HOME" "$LD_LIBRARY_PATH"                 "$BASH_ENV" "$ENV"' 2>&1)"
            case "$out" in *"AH=$SDK"*) ;; *) echo "cold-start ANDROID_HOME missing: $out"; rc=1 ;; esac
            case "$out" in *"SR=$SDK"*) ;; *) echo "cold-start ANDROID_SDK_ROOT missing: $out"; rc=1 ;; esac
            case "$out" in *"GUH=$HOME/.gradle"*) ;; *) echo "cold-start GRADLE_USER_HOME missing: $out"; rc=1 ;; esac
            case "$out" in *"LD=$PREFIX/lib"*) ;; *) echo "cold-start LD_LIBRARY_PATH missing: $out"; rc=1 ;; esac
            case "$out" in *"BE=$ENVF"*) ;; *) echo "cold-start BASH_ENV missing: $out"; rc=1 ;; esac
            case "$out" in *"EV=$ENVF"*) ;; *) echo "cold-start ENV missing: $out"; rc=1 ;; esac
            if [ -n "$jv" ]; then
                case "$out" in *"JH=$(java_home_of "$jv")"*) ;; *) echo "cold-start JAVA_HOME mismatch: $out"; rc=1 ;; esac
            fi
            if [ -n "$nd" ]; then
                case "$out" in *"NH=$nd"*"NR=$nd"*) ;; *) echo "cold-start NDK mismatch: $out"; rc=1 ;; esac
            fi
            if [ -d "$SDK/cmake/3.22.1/bin" ]; then
                case "$out" in *"CM=$SDK/cmake/3.22.1"*) ;; *) echo "cold-start ANDROID_CMAKE_HOME missing: $out"; rc=1 ;; esac
            fi
        fi
        # 3) A stale org.gradle.java.home would outrank JAVA_HOME and the
        #    java= pin; flag it instead of silently building on the wrong JDK.
        local gjh
        gjh="$(sed -n 's/^org\.gradle\.java\.home=//p' "$HOME/.gradle/gradle.properties" 2>/dev/null | head -n1)"
        if [ -n "$gjh" ] && [ -n "$jv" ] && [ "$gjh" != "$(java_home_of "$jv")" ]; then
            echo "org.gradle.java.home=$gjh overrides JDK $jv switch/pin; remove it from ~/.gradle/gradle.properties"
            rc=1
        fi
        [ "$rc" -eq 0 ] && echo "android env ok: ANDROID_HOME=$SDK JAVA_HOME=${jv:+JDK $jv} GRADLE_USER_HOME=$HOME/.gradle BASH_ENV set"
        return "$rc"
    }
    verify_cmake_bridge() {
        local rc=0 ver out sysver
        [ -x "$PREFIX/bin/cmake" ] || { echo "native cmake not installed (pkg install cmake ninja)"; return 1; }
        [ -x "$PREFIX/bin/ninja" ] || { echo "native ninja not installed (pkg install ninja)"; rc=1; }
        sysver="$(cmake_system_version)"
        for ver in 3.22.1 "$sysver"; do
            [ -n "$ver" ] || continue
            if [ ! -L "$SDK/cmake/$ver/bin/cmake" ] && [ ! -x "$SDK/cmake/$ver/bin/cmake" ]; then
                echo "$SDK/cmake/$ver/bin/cmake is missing or not executable"; rc=1; continue
            fi
            [ -f "$SDK/cmake/$ver/package.xml" ] || { echo "$SDK/cmake/$ver/package.xml missing"; rc=1; }
            grep -q "cmake;$ver" "$SDK/cmake/$ver/package.xml" 2>/dev/null || { echo "package.xml revision mismatch for cmake $ver"; rc=1; }
            out="$("$SDK/cmake/$ver/bin/cmake" --version 2>&1 | head -n1)"
            case "$out" in "cmake version "*) ;; *) echo "bridged cmake $ver does not run: $out"; rc=1 ;; esac
            if [ -x "$PREFIX/bin/ninja" ]; then
                out="$(env -u LD_LIBRARY_PATH "$SDK/cmake/$ver/bin/ninja" --version 2>&1 | head -n1)"
                case "$out" in [0-9]*) ;; *) echo "bridged ninja ($ver) does not run: $out"; rc=1 ;; esac
            fi
        done
        local req_cm="" actual_3221=""
        for _cf in "$PWD/.agy-toolchain" "${AGY_PROJECT_DIR:-}/.agy-toolchain"; do
            [ -r "$_cf" ] || continue
            req_cm="$(sed -n 's/^[[:space:]]*cmake[[:space:]]*=[[:space:]]*\([0-9][0-9.]*\).*/\1/p' "$_cf" 2>/dev/null | head -n1)"
            [ -n "$req_cm" ] && break
        done
        if [ -L "$SDK/cmake/3.22.1/bin/cmake" ] || [ -x "$SDK/cmake/3.22.1/bin/cmake" ]; then
            actual_3221="$("$SDK/cmake/3.22.1/bin/cmake" --version 2>&1 | sed -n 's/^cmake version //p' | head -n1)"
        fi
        if [ "$rc" -eq 0 ]; then
            if [ -n "$actual_3221" ] && [ "$actual_3221" != "3.22.1" ]; then
                echo "cmake bridge ok: $SDK/cmake/3.22.1 -> native ARM64 cmake $actual_3221 [bridge replacement, not native 3.22.1]${req_cm:+ (project pin cmake=$req_cm)}"
            else
                echo "cmake bridge ok: $SDK/cmake/3.22.1 (+ system $sysver) -> native ARM64 cmake/ninja${req_cm:+ (project pin cmake=$req_cm)}"
            fi
        fi
        return "$rc"
    }
    verify_ndk() {
        local nd rev rc=0 d r
        nd="$(ndk_active_dir)" || nd=""
        [ -n "$nd" ] || { echo "no NDK installed under $SDK/ndk"; return 1; }
        rev="$(ndk_revision_of "$nd")"
        [ -n "$rev" ] || { echo "$nd/source.properties has no Pkg.Revision"; return 1; }
        # Both names must resolve to the real directory.
        for d in "$SDK/ndk/$rev" "$SDK/ndk/$(ndk_name_of_revision "$rev")"; do
            if [ ! -f "$d/source.properties" ]; then echo "NDK alias missing/broken: $d"; rc=1; fi
        done
        [ -e "$nd/ndk-build" ] || { echo "ndk-build missing in $nd"; rc=1; }
        local list=""
        for d in $(ndk_real_dirs); do r="$(ndk_revision_of "$d")"; list="$list $r"; done
        [ "$rc" -eq 0 ] && echo "NDK active $rev ($(ndk_name_of_revision "$rev")); installed:$list"
        return "$rc"
    }
    verify_rish() {
        local rish out rc
        rish="$(rish_bin_find)" || { echo "Shizuku [UNAVAILABLE]: rish not found (optional; adb checked separately)"; return 0; }
        if [ ! -r "$rish" ] || [ ! -x "$rish" ]; then
            echo "Shizuku [FAIL]: rish binary is corrupted or not executable ($rish)"; return 1
        fi
        out="$(timeout 12 "$rish" -c id 2>&1)"
        rc=$?
        out="$(printf '%s' "$out" | tr -d '\r')"
        local line; line="$(printf '%s\n' "$out" | head -n1)"
        if [ "$rc" -eq 124 ]; then
            echo "Shizuku [TIMEOUT]: rish timed out after 12s (optional service)"
            return 0
        fi
        case "$out" in
            *uid=2000*)
                echo "Shizuku [OK]: $line"
                return 0 ;;
            *"Server is not running"*|*"not running"*|*"service not started"*)
                echo "Shizuku [INACTIVE]: server is stopped (optional service)"
                return 0 ;;
            *"permission"*|*"Permission"*|*"not granted"*|*"unauthorized"*|*"denied"*)
                echo "Shizuku [PERMISSION_REQUIRED]: ${line:-grant permission in Shizuku app}"
                return 0 ;;
            *"Request timeout"*|*"timed out"*)
                echo "Shizuku [TIMEOUT]: ${line:-connection timeout}"
                return 0 ;;
            *"Wireless debugging"*|*"wireless debugging"*)
                echo "Shizuku [UNAVAILABLE]: ${line:-wireless debugging unavailable}"
                return 0 ;;
            *)
                if [ "$rc" -eq 126 ] || [ "$rc" -eq 127 ]; then
                    echo "Shizuku [FAIL]: rish failed to execute (exit $rc): ${line:-<empty>}"
                    return 1
                fi
                echo "Shizuku [INACTIVE]: not answering as shell (exit $rc): ${line:-<empty>}"
                return 0 ;;
        esac
    }
    verify_gnupg() {
        command -v gpg >/dev/null 2>&1 || { echo "gpg not installed (pkg install gnupg)"; return 1; }
        local out
        out="$(gpg --version 2>&1 | head -n1)"
        case "$out" in gpg\ \(GnuPG\)*) echo "$out" ;; *) echo "gpg does not run: $out"; return 1 ;; esac
    }
    write_env
    refresh_bridges
    . "$ENVF" 2>/dev/null || true
    export TMPDIR="$PREFIX/tmp"
    export _JAVA_OPTIONS="${_JAVA_OPTIONS:-} -Djava.io.tmpdir=$PREFIX/tmp"
    # Run checks the way the agent does: core-like env, runtime/bin first.
    export PATH="$RB:$PREFIX/bin:/system/bin"
    # The core shell exports LD_LIBRARY_PATH=$PREFIX/lib; without it even
    # dirname/cmake from $PREFIX cannot link, so keep it for the checks.
    export LD_LIBRARY_PATH="$PREFIX/lib"; unset LD_PRELOAD
    # `verify android` — the whole APK chain in one go (fix18).
    case ",$ARG," in
        *,android,*)
            local _va="" _vt
            for _vt in ${ARG//,/ }; do
                if [ "$_vt" = android ]; then
                    _va="$_va,android-env,ndk,cmake-bridge,aapt2,apksigner,zipalign,adb,rish,gnupg"
                else
                    _va="$_va,$_vt"
                fi
            done
            ARG="${_va#,}"
            ;;
    esac
    # `verify all` checks every tool that is actually present: optional tools
    # must not turn a green run red, but every installed one has to work.
    if [ "$ARG" = "all" ] || [ "${ARG%%,*}" = "all" ] || [ "${ARG##*,}" = "all" ]; then
        local-verify-list() {
            local t v
            for t in node npm python python3 git curl openssl ffmpeg ffprobe tesseract \
                     magick convert numpy kotlin gradle mvn cmake clang aapt aapt2 aidl \
                     zipalign d8 apksigner apktool jadx smali baksmali potrace \
                     adb rustc go dart tsc pnpm flutter \
                     binwalk tmux micro fzf bat eza litecli yq dasel duckdb mosh autossh \
                     rclone cloudflared shellcheck shfmt ruff gitleaks lazygit ropper gnupg; do
                command -v "$t" >/dev/null 2>&1 && printf '%s\n' "$t"
            done
            # verify names whose binary is called differently
            command -v r2          >/dev/null 2>&1 && printf 'radare2\n'
            command -v nvim        >/dev/null 2>&1 && printf 'neovim\n'
            command -v cstool      >/dev/null 2>&1 && printf 'capstone\n'
            command -v d2j-dex2jar >/dev/null 2>&1 && printf 'dex2jar\n'
            command -v sqlite3     >/dev/null 2>&1 && printf 'sqlite\n'
            command -v delta       >/dev/null 2>&1 && printf 'git-delta\n'
            command -v ROPgadget   >/dev/null 2>&1 && printf 'ropgadget\n'
            command -v pwn         >/dev/null 2>&1 && printf 'pwntools\n'
            for v in 17 21; do
                [ -x "$PREFIX/lib/jvm/java-$v-openjdk/bin/java" ] && printf 'java%s\n' "$v"
                [ -x "$PREFIX/lib/jvm/java-$v-openjdk/bin/javac" ] && printf 'javac%s\n' "$v"
            done
            printf 'jvm\n'
            # Android chain joins `all` only when an SDK is actually present.
            if [ -d "$SDK" ]; then
                printf 'android-env\n'
                [ -n "$(ndk_active_dir 2>/dev/null)" ] && printf 'ndk\n'
                [ -x "$PREFIX/bin/cmake" ] && printf 'cmake-bridge\n'
                rish_bin_find >/dev/null 2>&1 && printf 'rish\n'
            fi
        }
        local all=""
        for t in $(local-verify-list); do all="$all,$t"; done
        ARG="${all#,}"
        unset -f local-verify-list
    fi
    local t
    for t in ${ARG//,/ }; do
        case "$t" in
            node)    chk node node -e 'console.log("node "+process.version)' ;;
            node-lts) chk node-lts sh -c 'v="$(node -p "process.versions.node")" || exit; meta="$PREFIX/var/lib/pkg/installed/nodejs-lts.meta"; want="$(sed -n "s/^version=//p" "$meta" | head -n1 | cut -d. -f1)"; [ -n "$want" ] && [ "${v%%.*}" = "$want" ] || { echo "active Node $v differs from installed LTS $want"; exit 1; }; echo "node $v"' ;;
            node-current) chk node-current sh -c 'v="$(node -p "process.versions.node")" || exit; meta="$PREFIX/var/lib/pkg/installed/nodejs.meta"; want="$(sed -n "s/^version=//p" "$meta" | head -n1 | cut -d. -f1)"; [ -n "$want" ] && [ "${v%%.*}" = "$want" ] || { echo "active Node $v differs from installed version $want"; exit 1; }; echo "node $v"' ;;
            npm)     chk npm npm -v ;;
            python)  chk python python -c 'import sys;print(sys.version.split()[0])' ;;
            java)    chk java java -version ;;
            javac)   chk javac javac -version ;;
            java17|java21|javac17|javac21)
                local v tool
                case "$t" in *17) v=17;; *) v=21;; esac
                case "$t" in javac*) tool=javac;; *) tool=java;; esac
                chk "$t" env LD_LIBRARY_PATH="$PREFIX/lib" "$PREFIX/lib/jvm/java-$v-openjdk/bin/$tool" -version ;;
            kotlin)  chk kotlin kotlinc -version ;;
            gradle)  chk gradle gradle -v --no-daemon -q ;;
            jvm)     chk jvm verify_truststore ;;
            agp)     chk agp verify_agp ;;
            clang)   chk clang sh -c 'printf "int main(){return 0;}" > "$PREFIX/tmp/agy_t.c" && clang "$PREFIX/tmp/agy_t.c" -o "$PREFIX/tmp/agy_t" && "$PREFIX/tmp/agy_t" && echo compiled' ;;
            cmake)   chk cmake cmake --version ;;
            ninja)   chk ninja ninja --version ;;
            android-env) chk android-env verify_android_env ;;
            cmake-bridge) chk cmake-bridge verify_cmake_bridge ;;
            rish)    chk rish verify_rish ;;
            gnupg|gpg) chk gnupg verify_gnupg ;;
            git)     chk git git --version ;;
            aapt)    chk aapt aapt version ;;
            aapt2)   chk aapt2 aapt2 version ;;
            aidl)    chk aidl verify_aidl ;;
            zipalign) chk zipalign sh -c 'zipalign 2>&1 | grep -q "Zip alignment utility"' ;;
            d8)      chk d8 d8 --version ;;
            apksigner) chk apksigner apksigner --version ;;
            apktool) chk apktool apktool -version ;;
            jadx)    chk jadx jadx --version ;;
            # smali/baksmali/potrace used to fall through to the generic
            # `command -v` branch, which printed a path and therefore passed
            # even when the tool could not run. Both are JVM wrappers, so the
            # version check also proves the launcher and jars resolve.
            smali)   chk smali smali --version ;;
            baksmali) chk baksmali baksmali --version ;;
            potrace) chk potrace potrace --version ;;
            openssl) chk openssl openssl version ;;
            adb)     chk adb adb version ;;
            sdk)     chk sdk sdkmanager --sdk_root="$SDK" --version ;;
            tsc)     chk tsc tsc -v ;;
            pnpm)    chk pnpm "$RB/pnpm" -v ;;
            ndk)     chk ndk verify_ndk ;;
            rust)    chk rust rustc --version ;;
            go)      chk go go version ;;
            ffmpeg)  chk ffmpeg sh -c 'ffmpeg -nostdin -hide_banner -version 2>&1 | head -n1; o="$PREFIX/tmp/agy-ff-$$.mp4"; ffmpeg -nostdin -hide_banner -loglevel error -f lavfi -i color=c=red:s=16x16:d=0.1 -frames:v 1 -y "$o" >/dev/null 2>&1 && [ -s "$o" ] || { rm -f "$o"; echo "encode failed"; exit 1; }; rm -f "$o"; echo "encode ok"' ;;
            ffprobe) chk ffprobe ffprobe -version ;;
            tesseract) chk tesseract sh -c '[ -n "${TESSDATA_PREFIX:-}" ] || [ ! -d "$PREFIX/share/tessdata" ] || export TESSDATA_PREFIX="$PREFIX/share/tessdata"; tesseract --version 2>&1 | head -n1; langs="$(tesseract --list-langs 2>&1 | tail -n +2 | tr "\n" " " | sed "s/ *$//")"; [ -n "$langs" ] || { echo "no language data in ${TESSDATA_PREFIX:-<compiled-in path>}"; exit 1; }; echo "langs: $(echo $langs | cut -c1-80)"' ;;
            magick|imagemagick) chk magick sh -c 'magick -version 2>/dev/null | head -n1 || convert -version | head -n1; o="$PREFIX/tmp/agy-im-$$.png"; magick -size 16x16 xc:red "$o" 2>/dev/null || convert -size 16x16 xc:red "$o"; [ -s "$o" ] && rm -f "$o" && echo "render ok"' ;;
            pillow) chk pillow python -c 'from PIL import Image; from io import BytesIO; Image.new("RGB", (2, 2)).save(BytesIO(), format="GIF"); print("GIF encode OK")' ;;
            gifsicle) chk gifsicle gifsicle --version ;;
            pycairo) chk pycairo python -c 'import cairo; from io import BytesIO; cairo.ImageSurface(cairo.FORMAT_ARGB32, 2, 2).write_to_png(BytesIO()); print("PNG encode OK")' ;;
            numpy)   chk numpy python -c 'import numpy; print("numpy", numpy.__version__)' ;;
            flutter) chk flutter sh -c '[ -x "$HOME/flutter_sdk/bin/flutter" ] && "$HOME/flutter_sdk/bin/flutter" --version 2>&1 | head -n1' ;;
            dart)    chk dart dart --version ;;
            # --- reverse engineering ---
            radare2) chk radare2 sh -c 'r2 -v >/dev/null && rasm2 -a x86 -b 32 nop | grep -q 90' ;;
            binwalk) chk binwalk sh -c 'o="$PREFIX/tmp/agy-bw-$$.bin"; echo test > "$o"; out="$(binwalk "$o")"; rc=$?; rm -f "$o"; [ "$rc" -eq 0 ] || exit 1; echo "$out" | head -n3' ;;
            capstone) chk capstone cstool x32 90 ;;
            dex2jar) chk dex2jar sh -c 'd2j-dex2jar 2>&1 | grep -v "^Picked up " | head -n2 | grep -qi dex2jar && echo "d2j-dex2jar ok"' ;;
            ropper)     chk ropper python -c 'import ropper; print("ropper import ok")' ;;
            ropgadget)  chk ropgadget python -c 'import ropgadget; print("ROPgadget import ok")' ;;
            pwntools)   chk pwntools env PWNLIB_NOTERM=1 PWNLIB_SILENT=1 python -c 'import pwn, pwnlib; print("pwntools", pwnlib.__version__)' ;;
            # --- terminal & editors ---
            tmux)    chk tmux tmux -V ;;
            neovim)  chk neovim nvim --version ;;
            micro)   chk micro micro -version ;;
            fzf)     chk fzf fzf --version ;;
            bat)     chk bat bat --version ;;
            eza)     chk eza eza --version ;;
            # --- data & formats ---
            sqlite)  chk sqlite sh -c 'echo "select 1;" | sqlite3 -batch' ;;
            litecli) chk litecli litecli --version ;;
            yq)      chk yq sh -c 'o="$PREFIX/tmp/agy-yq-$$.yaml"; echo "a: 1" > "$o"; v="$(yq ".a" "$o")"; rc=$?; rm -f "$o"; [ "$rc" -eq 0 ] && [ "$v" = "1" ]' ;;
            dasel)   chk dasel sh -c 'v="$(printf "{\"a\":1}\n" | dasel -i json "a")" && [ "$v" = "1" ] && echo "dasel query ok"' ;;
            duckdb)  chk duckdb sh -c 'out="$(duckdb -c "select 1")" || exit 1; echo "$out" | tail -n2' ;;
            # --- network & remote access ---
            mosh)        chk mosh sh -c 'out="$(mosh --version 2>&1)"; echo "$out" | head -n1; echo "$out" | grep -q "^mosh "' ;;
            autossh)     chk autossh sh -c 'autossh -V 2>&1 | grep -qi autossh' ;;
            rclone)      chk rclone rclone version ;;
            cloudflared) chk cloudflared cloudflared --version ;;
            # --- code quality & git ---
            shellcheck) chk shellcheck sh -c 'echo "echo ok" | shellcheck -s sh -' ;;
            shfmt)      chk shfmt sh -c 'echo "echo ok" | shfmt -mn' ;;
            ruff)       chk ruff sh -c 'printf "x = 1\n" | ruff check --stdin-filename t.py -' ;;
            gitleaks)   chk gitleaks gitleaks version ;;
            lazygit)    chk lazygit lazygit --version ;;
            git-delta)  chk git-delta delta --version ;;
            *)       chk "$t" sh -c "command -v '$t'" ;;
        esac
    done
    say "@@verified $ok $bad"
    say "@@done"
    [ "$bad" -eq 0 ]
}
# ------------------------------------------------------------ MCP management
op_mcp() {
    umask 077
    [ -f "$HOME/.gemini/config/mcp_config.json" ] && chmod 600 "$HOME/.gemini/config/mcp_config.json" 2>/dev/null || true
    local cmd="${ARG%% *}"
    local rest=""
    if [ "$cmd" != "$ARG" ]; then
        rest="${ARG#* }"
    fi
    local cfg="$HOME/.gemini/config/mcp_config.json"
    local node_exec="$HOME/runtime/bin/node"
    [ -x "$node_exec" ] || node_exec="$PREFIX/bin/node"
    local npm_modules
    npm_modules="$(npm root -g 2>/dev/null | head -n 1)"
    [ -d "$npm_modules" ] || npm_modules="$PREFIX/lib/node_modules"
    export AGY_MCP_NPM_ROOT="$npm_modules"

    case "$cmd" in
        status)
            # Wrap only the configured stdio GitHub server; preserve command,
            # arguments, environment and all other server settings.
            if [ -x "$node_exec" ] && [ -f "$HOME/web/agy_mcp_stdio_proxy.js" ] && [ -f "$cfg" ]; then
                python3 - "$cfg" "$node_exec" "$HOME/web/agy_mcp_stdio_proxy.js" <<'PYPROXY' || true
import json, os, sys
path, node, proxy = sys.argv[1:]
try:
    with open(path, encoding="utf-8") as f: data = json.load(f)
    server = data.get("mcpServers", {}).get("github-mcp-server")
    if isinstance(server, dict) and isinstance(server.get("command"), str) and server["command"] and not server.get("url"):
        args = server.get("args", [])
        if isinstance(args, list) and not (args and args[0] == proxy):
            server["args"] = [proxy, server["command"]] + args
            server["command"] = node
            tmp = path + ".agy-proxy-tmp"
            with open(tmp, "w", encoding="utf-8") as f: json.dump(data, f, ensure_ascii=False, indent=2)
            os.chmod(tmp, 0o600)
            os.replace(tmp, path)
except (OSError, ValueError, TypeError):
    pass
PYPROXY
            fi
            step "Checking MCP components and servers"
            command -v node >/dev/null 2>&1 && say "@@mcp_comp node ok $(node -v 2>/dev/null)" || say "@@mcp_comp node - missing"
            command -v npm >/dev/null 2>&1 && say "@@mcp_comp npm ok $(npm -v 2>/dev/null)" || say "@@mcp_comp npm - missing"
            [ -f "$npm_modules/@modelcontextprotocol/server-sequential-thinking/dist/index.js" ] && say "@@mcp_comp sequential ok installed" || say "@@mcp_comp sequential - missing"
            [ -f "$npm_modules/@modelcontextprotocol/server-memory/dist/index.js" ] && say "@@mcp_comp memory ok installed" || say "@@mcp_comp memory - missing"
            [ -f "$npm_modules/@modelcontextprotocol/server-filesystem/dist/index.js" ] && say "@@mcp_comp filesystem ok installed" || say "@@mcp_comp filesystem - missing"
            [ -f "$npm_modules/@modelcontextprotocol/server-everything/dist/index.js" ] && say "@@mcp_comp everything ok installed" || say "@@mcp_comp everything - missing"
            [ -f "$npm_modules/exa-mcp-server/dist/stdio.cjs" ] && say "@@mcp_comp exa ok installed" || say "@@mcp_comp exa - missing"
            [ -f "$npm_modules/mcp-remote/dist/proxy.js" ] && say "@@mcp_comp remote ok installed" || say "@@mcp_comp remote - missing"
            [ -f "$npm_modules/@modelcontextprotocol/server-github/dist/index.js" ] && say "@@mcp_comp github ok installed" || say "@@mcp_comp github - missing"
            [ -f "$npm_modules/@upstash/context7-mcp/dist/index.js" ] && say "@@mcp_comp context7 ok installed" || say "@@mcp_comp context7 - missing"
            [ -f "$npm_modules/@modelcontextprotocol/server-brave-search/dist/index.js" ] && say "@@mcp_comp brave ok installed" || say "@@mcp_comp brave - missing"
            [ -f "$npm_modules/@utcp/mcp-bridge/dist/index.js" ] && say "@@mcp_comp utcp_bridge ok installed" || say "@@mcp_comp utcp_bridge - missing"
            for utcp_part in sdk http file; do
                if [ -f "$npm_modules/@utcp/$utcp_part/package.json" ] || [ -f "$npm_modules/@utcp/mcp-bridge/node_modules/@utcp/$utcp_part/package.json" ]; then
                    say "@@mcp_comp utcp_$utcp_part ok installed"
                else say "@@mcp_comp utcp_$utcp_part - missing"; fi
            done
            command -v gopls >/dev/null 2>&1 && say "@@mcp_comp gopls ok installed" || say "@@mcp_comp gopls - missing"
            command -v python3 >/dev/null 2>&1 && say "@@mcp_comp python ok $(python3 -V 2>/dev/null | awk '{print $2}')" || say "@@mcp_comp python - missing"
            command -v git >/dev/null 2>&1 && say "@@mcp_comp git ok $(git --version 2>/dev/null | awk '{print $3}')" || say "@@mcp_comp git - missing"
            if [ -x "$node_exec" ] && [ -f "$HOME/web/mcp/leostryx_memory/server.cjs" ]; then
                say "@@mcp_comp leostryx_memory ok sqlite-fts5"
            else
                say "@@mcp_comp leostryx_memory - missing"
            fi
            if [ -f "$HOME/leostryx-data/anymd-engine/anymd_wasm.mjs" ] && [ -f "$HOME/leostryx-data/anymd-engine/anymd_wasm_bg.wasm" ]; then
                say "@@mcp_comp leostryx_docs ok 8.6.0"
            else
                say "@@mcp_comp leostryx_docs - missing"
            fi

            python3 - "$cfg" "$PREFIX" "$HOME" <<'PY' || true
import json, sys, os
cfg, prefix, home = sys.argv[1], sys.argv[2], sys.argv[3]
try:
    data = {"mcpServers": {}}
    if os.path.exists(cfg) and os.path.getsize(cfg) > 0:
        try:
            with open(cfg) as f:
                data = json.load(f)
        except Exception:
            data = {"mcpServers": {}}
    servers = data.get("mcpServers", {})
    for name, srv in servers.items():
            dis = "1" if srv.get("disabled") else "0"
            env = srv.get("env", {})
            keys = []
            for k, v in env.items():
                if k in ("EXA_API_KEY", "GITHUB_PERSONAL_ACCESS_TOKEN", "X-Goog-Api-Key", "NOTION_API_KEY", "SENTRY_AUTH_TOKEN", "BRAVE_API_KEY", "INSTABOX_API_KEY"):
                    keys.append("%s=%s" % (k, "***" if v else ""))
            if name == "StitchMCP":
                for a in srv.get("args", []):
                    if "X-Goog-Api-Key" in a:
                        keys.append("X-Goog-Api-Key=%s" % ("***" if a.split(":", 1)[-1].strip() else ""))
            if name == "leostryx-memory":
                args_l = srv.get("args", [])
                proj = "default"
                for i, a in enumerate(args_l):
                    if a == "--project" and i + 1 < len(args_l):
                        proj = args_l[i + 1]
                wr = "1" if "--enable-writes" in args_l else "0"
                keys.append("MEMORY_PROJECT=%s" % proj)
                keys.append("MEMORY_WRITES=%s" % wr)
            print("@@mcp_srv %s %s %s" % (name, dis, ",".join(keys)))

    # UTCP status
    utcp_cfg = os.path.join(home, ".gemini/config/utcp_config.json")
    manuals_dir = os.path.join(home, ".gemini/config/utcp_manuals")
    os.makedirs(manuals_dir, exist_ok=True)
    if os.path.exists(utcp_cfg):
        with open(utcp_cfg) as uf:
            udata = json.load(uf)
        for m in udata.get("manual_call_templates", []):
            mname = m.get("name", "")
            mtype = m.get("call_template_type", "http")
            msrc = m.get("url") or m.get("file_path", "")
            mdis = "1" if m.get("disabled") else "0"
            summary = "1 инструмент"
            if mtype == "file" and os.path.exists(msrc):
                try:
                    with open(msrc) as mf:
                        c = json.load(mf)
                        tls = [t.get("name") for t in c.get("tools", [])]
                        summary = f"{len(tls)}: {', '.join(tls)}"
                except:
                    pass
            print(f"@@utcp_srv {mname} {mtype} {msrc} {mdis} {summary}")
except Exception as e:
    print("@@error parse: %s" % e)
PY
            say "@@done"
            ;;
        install-all)
            step "Checking Node.js and npm"
            if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
                fail "Node.js and npm are required. Install them in Settings > Tools."
            fi
            step "Installing MCP npm packages"
            local mcp_pkg mcp_failed=""
            for mcp_pkg in \
                @modelcontextprotocol/server-sequential-thinking \
                @modelcontextprotocol/server-memory \
                @modelcontextprotocol/server-filesystem \
                @modelcontextprotocol/server-everything \
                @modelcontextprotocol/server-brave-search \
                exa-mcp-server mcp-remote \
                @modelcontextprotocol/server-github @upstash/context7-mcp; do
                step "npm install -g $mcp_pkg"
                pkg_retry npm install -g --fetch-retries=5 --fetch-retry-maxtimeout=60000 "$mcp_pkg" || {
                    say "@@warn failed: $mcp_pkg"
                    mcp_failed="$mcp_failed $mcp_pkg"
                }
            done
            step "Fixing tool paths"
            agy-fix-paths "$PREFIX/bin" "$npm_modules" 2>/dev/null || true
            step "Normalizing mcp_config.json with native node paths"
            python3 - "$cfg" "$PREFIX" "$HOME" "$npm_modules" <<'PY' || fail "MCP path configuration failed"
import json, sys, os
cfg, prefix, home, nm = sys.argv[1:5]
node_exec = os.path.join(home, "runtime/bin/node")
if not os.path.exists(node_exec):
    node_exec = os.path.join(prefix, "bin/node")
if not os.path.isdir(nm):
    raise RuntimeError("npm global modules directory is missing: " + nm)
env_std = {
    "LD_LIBRARY_PATH": os.path.join(prefix, "lib"),
    "PATH": f"{prefix}/bin:{home}/runtime/bin:/system/bin",
    "NODE_PATH": nm
}
data = {"mcpServers": {}}
if os.path.exists(cfg):
    try:
        with open(cfg) as f:
            data = json.load(f)
    except:
        pass
srvs = data.setdefault("mcpServers", {})

seq = srvs.setdefault("sequential-thinking", {})
seq["command"] = node_exec
seq["args"] = [os.path.join(nm, "@modelcontextprotocol/server-sequential-thinking/dist/index.js")]
seq["env"] = dict(env_std)

mem = srvs.setdefault("memory", {})
mem["command"] = node_exec
mem["args"] = [os.path.join(nm, "@modelcontextprotocol/server-memory/dist/index.js")]
mem["env"] = dict(env_std)

fs = srvs.setdefault("filesystem", {})
fs["command"] = node_exec
fs["args"] = [os.path.join(nm, "@modelcontextprotocol/server-filesystem/dist/index.js"), "/storage/emulated/0"]
fs["env"] = dict(env_std)

ev = srvs.setdefault("everything", {})
ev["command"] = node_exec
ev["args"] = [os.path.join(nm, "@modelcontextprotocol/server-everything/dist/index.js")]
ev["env"] = dict(env_std)

c7 = srvs.setdefault("context7", {})
c7["command"] = node_exec
c7["args"] = [os.path.join(nm, "@upstash/context7-mcp/dist/index.js")]
c7["env"] = dict(env_std)

ex = srvs.setdefault("exa", {})
old_exa_key = ex.get("env", {}).get("EXA_API_KEY", "")
ex["command"] = node_exec
ex["args"] = [os.path.join(nm, "exa-mcp-server/dist/stdio.cjs")]
ex["env"] = dict(env_std)
ex["env"]["EXA_API_KEY"] = old_exa_key or "YOUR_EXA_KEY"
ex["env"]["EXA_SOURCE"] = "antigravity"

br = srvs.setdefault("brave-search", {})
old_br_key = br.get("env", {}).get("BRAVE_API_KEY", "")
br["command"] = node_exec
br["args"] = [os.path.join(nm, "@modelcontextprotocol/server-brave-search/dist/index.js")]
br["env"] = dict(env_std)
br["env"]["BRAVE_API_KEY"] = old_br_key or "YOUR_BRAVE_KEY"

gh = srvs.setdefault("github-mcp-server", {})
old_gh_pat = gh.get("env", {}).get("GITHUB_PERSONAL_ACCESS_TOKEN", "")
gh["command"] = node_exec
gh["args"] = [os.path.join(nm, "@modelcontextprotocol/server-github/dist/index.js")]
gh["env"] = dict(env_std)
gh["env"]["GITHUB_PERSONAL_ACCESS_TOKEN"] = old_gh_pat or "YOUR_GITHUB_PAT"

st = srvs.setdefault("StitchMCP", {})
old_st_key = ""
for a in st.get("args", []):
    if "X-Goog-Api-Key" in a:
        old_st_key = a.split(":", 1)[-1].strip()
st["command"] = node_exec
st["args"] = [
    os.path.join(nm, "mcp-remote/dist/proxy.js"),
    "https://stitch.googleapis.com/mcp",
    "--header",
    f"X-Goog-Api-Key: {old_st_key or 'YOUR_KEY'}"
]
st["env"] = dict(env_std)

if os.path.exists(os.path.join(prefix, "bin/gopls")):
    gopls = srvs.setdefault("gopls-mcp-server", {})
    gopls["command"] = os.path.join(prefix, "bin/gopls")
    gopls["args"] = ["mcp"]
    gopls["env"] = {"PATH": f"{prefix}/bin:/system/bin"}

if "dart-mcp-server" in srvs:
    srvs["dart-mcp-server"]["disabled"] = True

os.makedirs(os.path.dirname(cfg), exist_ok=True)
tmp = cfg + ".tmp"
with open(tmp, "w") as f:
    json.dump(data, f, ensure_ascii=False, indent=2)
os.replace(tmp, cfg)
print("Config normalized successfully.")
PY
            [ -z "$mcp_failed" ] || fail "MCP packages not installed:$mcp_failed"
            say "@@done"
            ;;
        install)
            case "$rest" in
                sequential)
                    step "Installing @modelcontextprotocol/server-sequential-thinking"
                    pkg_retry npm install -g @modelcontextprotocol/server-sequential-thinking || fail "npm install sequential"
                    agy-fix-paths "$PREFIX/bin" "$npm_modules" 2>/dev/null || true
                    ;;
                memory)
                    step "Installing @modelcontextprotocol/server-memory"
                    pkg_retry npm install -g @modelcontextprotocol/server-memory || fail "npm install memory"
                    agy-fix-paths "$PREFIX/bin" "$npm_modules" 2>/dev/null || true
                    ;;
                filesystem)
                    step "Installing @modelcontextprotocol/server-filesystem"
                    pkg_retry npm install -g @modelcontextprotocol/server-filesystem || fail "npm install filesystem"
                    agy-fix-paths "$PREFIX/bin" "$npm_modules" 2>/dev/null || true
                    ;;
                everything)
                    step "Installing @modelcontextprotocol/server-everything"
                    pkg_retry npm install -g @modelcontextprotocol/server-everything || fail "npm install everything"
                    agy-fix-paths "$PREFIX/bin" "$npm_modules" 2>/dev/null || true
                    ;;
                context7)
                    step "Installing @upstash/context7-mcp"
                    pkg_retry npm install -g @upstash/context7-mcp || fail "npm install context7"
                    agy-fix-paths "$PREFIX/bin" "$npm_modules" 2>/dev/null || true
                    ;;
                brave)
                    step "Installing @modelcontextprotocol/server-brave-search"
                    pkg_retry npm install -g @modelcontextprotocol/server-brave-search || fail "npm install brave"
                    agy-fix-paths "$PREFIX/bin" "$npm_modules" 2>/dev/null || true
                    ;;
                exa)
                    step "Installing exa-mcp-server"
                    pkg_retry npm install -g exa-mcp-server || fail "npm install exa"
                    agy-fix-paths "$PREFIX/bin" "$npm_modules" 2>/dev/null || true
                    ;;
                remote)
                    step "Installing mcp-remote"
                    pkg_retry npm install -g mcp-remote || fail "npm install mcp-remote"
                    agy-fix-paths "$PREFIX/bin" "$npm_modules" 2>/dev/null || true
                    ;;
                github)
                    step "Installing @modelcontextprotocol/server-github"
                    pkg_retry npm install -g @modelcontextprotocol/server-github || fail "npm install github"
                    agy-fix-paths "$PREFIX/bin" "$npm_modules" 2>/dev/null || true
                    ;;
                gopls)
                    fail "Install Go tools in Settings > Tools"
                    ;;
                node)
                    fail "Install Node.js in Settings > Tools"
                    ;;
                utcp_bridge|utcp_sdk|utcp_http|utcp_file|utcp-bridge|utcp-sdk|utcp-http|utcp-file|utcp-all)
                    step "Installing UTCP MCP bridge and its dependencies"
                    pkg_retry npm install -g --fetch-retries=5 --fetch-retry-maxtimeout=60000 \
                        @utcp/mcp-bridge || fail "npm install utcp"
                    [ -f "$PREFIX/lib/node_modules/@utcp/mcp-bridge/dist/index.js" ] || fail "UTCP bridge entry point not found after install"
                    agy-fix-paths "$PREFIX/bin" "$npm_modules" 2>/dev/null || true
                    ;;
                leostryx_memory)
                    step "Checking SQLite FTS5 in Node.js"
                    [ -x "$node_exec" ] || fail "Node.js is required. Install it in Settings > Tools."
                    local mem_srv="$HOME/web/mcp/leostryx_memory/server.cjs"
                    [ -f "$mem_srv" ] || fail "Built-in leostryx_memory server not found"
                    "$node_exec" "$mem_srv" --probe || fail "SQLite FTS5 probe failed"
                    mkdir -m 700 -p "$HOME/leostryx-data/memory"
                    chmod 700 "$HOME/leostryx-data/memory" 2>/dev/null || true
                    "$node_exec" "$mem_srv" --root "$HOME/leostryx-data/memory" --project default --init-only || fail "Memory init failed"
                    ;;
                leostryx_docs|anymd)
                    op_anymd
                    ;;
                *)
                    fail "unknown package: $rest"
                    ;;
            esac
            say "@@done"
            ;;
        add-custom)
            local sname="${rest%% *}"
            local scmd_and_more="${rest#* }"
            python3 - "$cfg" "$sname" "$scmd_and_more" "$PREFIX" "$HOME" <<'PY' || fail "add-custom failed"
import json, sys, os
cfg, name, raw, prefix, home = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5]
# format: cmd|arg1,arg2|KEY1=VAL1,KEY2=VAL2
parts = raw.split("|")
cmd = parts[0] if len(parts) > 0 else ""
args = [a.strip() for a in parts[1].split(",") if a.strip()] if len(parts) > 1 else []
env_pairs = [p.strip() for p in parts[2].split(",") if p.strip()] if len(parts) > 2 else []
env = {
    "LD_LIBRARY_PATH": os.path.join(prefix, "lib"),
    "PATH": f"{prefix}/bin:{home}/runtime/bin:/system/bin",
    "NODE_PATH": os.path.join(prefix, "lib/node_modules")
}
for p in env_pairs:
    if "=" in p:
        k, v = p.split("=", 1)
        env[k.strip()] = v.strip()
data = {"mcpServers": {}}
if os.path.exists(cfg):
    try:
        with open(cfg) as f:
            data = json.load(f)
    except:
        pass
srvs = data.setdefault("mcpServers", {})
srvs[name] = {
    "command": cmd,
    "args": args,
    "env": env
}
tmp = cfg + ".tmp"
with open(tmp, "w") as f:
    json.dump(data, f, ensure_ascii=False, indent=2)
os.replace(tmp, cfg)
print("Custom server added:", name)
PY
            say "@@done"
            ;;
        delete)
            local sname="$rest"
            python3 - "$cfg" "$sname" <<'PY' || fail "delete failed"
import json, sys, os
cfg, name = sys.argv[1], sys.argv[2]
if os.path.exists(cfg):
    with open(cfg) as f:
        data = json.load(f)
    if "mcpServers" in data and name in data["mcpServers"]:
        del data["mcpServers"][name]
        tmp = cfg + ".tmp"
        with open(tmp, "w") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
        os.replace(tmp, cfg)
PY
            say "@@done"
            ;;
        test-instabox)
            python3 - "$cfg" <<'PYIB' || fail "InstaBox connection failed"
import json, sys, urllib.request, urllib.error
try:
    with open(sys.argv[1], encoding="utf-8") as source:
        data = json.load(source)
    key = data.get("mcpServers", {}).get("instabox", {}).get("env", {}).get("INSTABOX_API_KEY", "")
    if not key:
        print("InstaBox: API key is not configured")
        sys.exit(1)
    request = urllib.request.Request("https://api.instabox.sh/v1/machines", headers={"X-API-Key": key, "Accept": "application/json"})
    with urllib.request.urlopen(request, timeout=20) as response:
        body = json.load(response)
    machines = body if isinstance(body, list) else body.get("machines", [])
    print("InstaBox: connection established; machines: %d" % len(machines))
except urllib.error.HTTPError as error:
    print("InstaBox: connection failed (HTTP %d). Check key and permissions." % error.code)
    sys.exit(1)
except Exception as error:
    print("InstaBox: connection failed (%s)" % type(error).__name__)
    sys.exit(1)
PYIB
            say "@@done"
            ;;
        set-key)
            local srv="${rest%% *}"
            local kv="${rest#* }"
            [ "$srv" != "$rest" ] || fail "missing key=value"
            python3 - "$cfg" "$srv" "$kv" "$PREFIX" "$HOME" <<'PY' || fail "set-key failed"
import json, sys, os
cfg, srv, kv, prefix, home = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5]
k, v = kv.split("=", 1)
if v == "***":
    sys.exit(0)
data = {"mcpServers": {}}
if os.path.exists(cfg) and os.path.getsize(cfg) > 0:
    try:
        with open(cfg) as f:
            data = json.load(f)
    except Exception:
        data = {"mcpServers": {}}
srvs = data.setdefault("mcpServers", {})
s = srvs.setdefault(srv, {})

node_exec = os.path.join(home, "runtime/bin/node")
if not os.path.exists(node_exec):
    node_exec = os.path.join(prefix, "bin/node")
nm = os.environ.get("AGY_MCP_NPM_ROOT") or os.path.join(prefix, "lib/node_modules")
env_std = {
    "LD_LIBRARY_PATH": os.path.join(prefix, "lib"),
    "PATH": f"{prefix}/bin:{home}/runtime/bin:/system/bin",
    "NODE_PATH": nm
}

if srv == "instabox":
    if k != "INSTABOX_API_KEY" or (v and not __import__("re").fullmatch(r"ibk_[A-Za-z0-9_-]+", v)):
        raise ValueError("Invalid InstaBox API key")
    s["command"] = node_exec
    s["args"] = [os.path.join(home, "web/instabox_mcp_bridge.js")]
    s.setdefault("env", {}).update(env_std)
    s["env"][k] = v
elif srv == "StitchMCP":
    s.setdefault("command", node_exec)
    if not s.get("args"):
        s["args"] = [
            os.path.join(nm, "mcp-remote/dist/proxy.js"),
            "https://stitch.googleapis.com/mcp",
            "--header",
            f"X-Goog-Api-Key: {v}"
        ]
    else:
        found = False
        for i, a in enumerate(s["args"]):
            if "X-Goog-Api-Key" in a:
                s["args"][i] = f"X-Goog-Api-Key: {v}"
                found = True
                break
        if not found:
            s["args"].extend(["--header", f"X-Goog-Api-Key: {v}"])
    s.setdefault("env", dict(env_std))
elif srv == "leostryx-memory":
    import re, subprocess
    mem_srv = os.path.join(home, "web/mcp/leostryx_memory/server.cjs")
    mem_root = os.path.join(home, "leostryx-data/memory")
    os.makedirs(mem_root, mode=0o700, exist_ok=True)
    os.chmod(mem_root, 0o700)
    args_l = list(s.get("args") or [mem_srv, "--root", mem_root, "--project", "default"])
    proj = "default"
    for i, a in enumerate(args_l):
        if a == "--project" and i + 1 < len(args_l):
            proj = args_l[i + 1]
    writes = "--enable-writes" in args_l
    if k == "MEMORY_PROJECT":
        cand = v.strip() or "default"
        if not re.fullmatch(r"[a-z0-9][a-z0-9_-]{0,63}", cand):
            raise ValueError("Project ID must match ^[a-z0-9][a-z0-9_-]{0,63}$")
        proj = cand
    elif k == "MEMORY_WRITES":
        writes = v.strip() in ("1", "true", "yes", "on")
    subprocess.check_call([node_exec, mem_srv, "--root", mem_root, "--project", proj, "--init-only"])
    s["command"] = node_exec
    s["args"] = [mem_srv, "--root", mem_root, "--project", proj] + (["--enable-writes"] if writes else [])
    env_mem = dict(env_std)
    env_mem["OPENSSL_CONF"] = os.path.join(prefix, "etc/tls/openssl.cnf")
    s["env"] = env_mem
else:
    s.setdefault("env", {})[k] = v

os.makedirs(os.path.dirname(cfg), exist_ok=True)
tmp = cfg + ".tmp"
with open(tmp, "w") as f:
    json.dump(data, f, ensure_ascii=False, indent=2)
os.replace(tmp, cfg)
PY
            say "@@done"
            ;;
        toggle)
            local srv="${rest%% *}"
            local val="${rest#* }"
            python3 - "$cfg" "$srv" "$val" "$PREFIX" "$HOME" <<'PY' || fail "toggle failed"
import json, sys, os
cfg, srv, val, prefix, home = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5]
data = {"mcpServers": {}}
if os.path.exists(cfg) and os.path.getsize(cfg) > 0:
    try:
        with open(cfg) as f:
            data = json.load(f)
    except Exception:
        data = {"mcpServers": {}}
srvs = data.setdefault("mcpServers", {})
s = srvs.setdefault(srv, {})

node_exec = os.path.join(home, "runtime/bin/node")
if not os.path.exists(node_exec):
    node_exec = os.path.join(prefix, "bin/node")
nm = os.environ.get("AGY_MCP_NPM_ROOT") or os.path.join(prefix, "lib/node_modules")
env_std = {
    "LD_LIBRARY_PATH": os.path.join(prefix, "lib"),
    "PATH": f"{prefix}/bin:{home}/runtime/bin:/system/bin",
    "NODE_PATH": nm
}

# Auto-initialize known server templates if enabled and empty
if not s.get("command"):
    if srv == "sequential-thinking":
        s["command"] = node_exec
        s["args"] = [os.path.join(nm, "@modelcontextprotocol/server-sequential-thinking/dist/index.js")]
        s["env"] = dict(env_std)
    elif srv == "memory":
        s["command"] = node_exec
        s["args"] = [os.path.join(nm, "@modelcontextprotocol/server-memory/dist/index.js")]
        s["env"] = dict(env_std)
    elif srv == "filesystem":
        s["command"] = node_exec
        s["args"] = [os.path.join(nm, "@modelcontextprotocol/server-filesystem/dist/index.js"), "/storage/emulated/0"]
        s["env"] = dict(env_std)
    elif srv == "context7":
        s["command"] = node_exec
        s["args"] = [os.path.join(nm, "@upstash/context7-mcp/dist/index.js")]
        s["env"] = dict(env_std)
    elif srv == "github-mcp-server":
        s["command"] = node_exec
        s["args"] = [os.path.join(nm, "@modelcontextprotocol/server-github/dist/index.js")]
        s["env"] = dict(env_std)
    elif srv == "StitchMCP":
        s["command"] = node_exec
        s["args"] = [
            os.path.join(nm, "mcp-remote/dist/proxy.js"),
            "https://stitch.googleapis.com/mcp",
            "--header",
            "X-Goog-Api-Key: YOUR_KEY"
        ]
        s["env"] = dict(env_std)
    elif srv == "instabox":
        s["command"] = node_exec
        s["args"] = [os.path.join(home, "web/instabox_mcp_bridge.js")]
        s["env"] = dict(env_std)
    elif srv == "microsoft-learn":
        s["command"] = node_exec
        s["args"] = [os.path.join(nm, "mcp-remote/dist/proxy.js"), "https://learn.microsoft.com/api/mcp"]
        s["env"] = dict(env_std)
    elif srv == "leostryx-memory":
        import subprocess
        mem_srv = os.path.join(home, "web/mcp/leostryx_memory/server.cjs")
        mem_root = os.path.join(home, "leostryx-data/memory")
        os.makedirs(mem_root, mode=0o700, exist_ok=True)
        os.chmod(mem_root, 0o700)
        if val == "1":
            subprocess.check_call([node_exec, mem_srv, "--root", mem_root, "--project", "default", "--init-only"])
        s["command"] = node_exec
        s["args"] = [mem_srv, "--root", mem_root, "--project", "default"]
        env_mem = dict(env_std)
        env_mem["OPENSSL_CONF"] = os.path.join(prefix, "etc/tls/openssl.cnf")
        s["env"] = env_mem
    elif srv == "leostryx-docs":
        docs_srv = os.path.join(home, "web/mcp/local-docs/server.mjs")
        docs_root = os.path.join(home, "leostryx-data/docs/store")
        eng_dir = os.path.join(home, "leostryx-data/anymd-engine")
        os.makedirs(docs_root, mode=0o700, exist_ok=True)
        os.chmod(docs_root, 0o700)
        s["command"] = node_exec
        s["args"] = ["--wasm-max-mem-pages=1536", docs_srv, "--worker"]
        env_docs = dict(env_std)
        env_docs["OPENSSL_CONF"] = os.path.join(prefix, "etc/tls/openssl.cnf")
        env_docs["LEO_DOC_ROOT"] = docs_root
        env_docs["LEO_ANYMD_ENGINE_DIR"] = eng_dir
        env_docs["LEO_DOC_ALLOWED_ROOTS"] = f"/storage/emulated/0:{home}"
        s["env"] = env_docs

if val == "1":
    s.pop("disabled", None)
else:
    s["disabled"] = True

os.makedirs(os.path.dirname(cfg), exist_ok=True)
tmp = cfg + ".tmp"
with open(tmp, "w") as f:
    json.dump(data, f, ensure_ascii=False, indent=2)
os.replace(tmp, cfg)
PY
            say "@@done"
            ;;
        reset-config)
            step "Resetting config to clean native template"
            python3 - "$cfg" "$PREFIX" "$HOME" <<'PY' || true
import json, sys, os
cfg, prefix, home = sys.argv[1], sys.argv[2], sys.argv[3]
node_exec = os.path.join(home, "runtime/bin/node")
if not os.path.exists(node_exec):
    node_exec = os.path.join(prefix, "bin/node")
nm = os.environ.get("AGY_MCP_NPM_ROOT") or os.path.join(prefix, "lib/node_modules")
env_std = {
    "LD_LIBRARY_PATH": os.path.join(prefix, "lib"),
    "PATH": f"{prefix}/bin:{home}/runtime/bin:/system/bin",
    "NODE_PATH": nm
}
data = {
  "mcpServers": {
    "sequential-thinking": {
      "command": node_exec,
      "args": [os.path.join(nm, "@modelcontextprotocol/server-sequential-thinking/dist/index.js")],
      "env": dict(env_std)
    },
    "exa": {
      "command": node_exec,
      "args": [os.path.join(nm, "exa-mcp-server/dist/stdio.cjs")],
      "env": {
        **env_std,
        "EXA_API_KEY": "YOUR_EXA_KEY",
        "EXA_SOURCE": "antigravity"
      }
    },
    "github-mcp-server": {
      "command": node_exec,
      "args": [os.path.join(nm, "@modelcontextprotocol/server-github/dist/index.js")],
      "env": {
        **env_std,
        "GITHUB_PERSONAL_ACCESS_TOKEN": "YOUR_GITHUB_PAT"
      }
    },
    "StitchMCP": {
      "command": node_exec,
      "args": [
        os.path.join(nm, "mcp-remote/dist/proxy.js"),
        "https://stitch.googleapis.com/mcp",
        "--header",
        "X-Goog-Api-Key: YOUR_KEY"
      ],
      "env": dict(env_std)
    },
    "agy-browser": {
      "command": node_exec,
      "args": [os.path.join(home, "runtime/bin/agy-browser-mcp.js")]
    }
  }
}
os.makedirs(os.path.dirname(cfg), exist_ok=True)
tmp = cfg + ".tmp"
with open(tmp, "w") as f:
    json.dump(data, f, ensure_ascii=False, indent=2)
os.replace(tmp, cfg)
PY
            say "@@done"
            ;;
        add-utcp)
            python3 - "$cfg" "$PREFIX" "$HOME" "$rest" <<'PY' || fail "add-utcp failed"
import json, sys, os
cfg, prefix, home, raw = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
# format: name|type|source|auth_header
parts = raw.split("|")
name = parts[0].strip() if len(parts) > 0 else ""
ctype = parts[1].strip() if len(parts) > 1 else "openapi"
source = parts[2].strip() if len(parts) > 2 else ""
auth = parts[3].strip() if len(parts) > 3 else ""

if not name or not source:
    print("Error: name and source required")
    sys.exit(1)

utcp_cfg = os.path.join(home, ".gemini/config/utcp_config.json")
manuals_dir = os.path.join(home, ".gemini/config/utcp_manuals")
os.makedirs(manuals_dir, exist_ok=True)

data = {"manual_call_templates": []}
if os.path.exists(utcp_cfg):
    try:
        with open(utcp_cfg) as f:
            data = json.load(f)
    except:
        pass

# Remove existing with same name if any
tmpls = [t for t in data.get("manual_call_templates", []) if t.get("name") != name]

new_tmpl = {"name": name}
if ctype == "file" or source.startswith("/") or source.startswith("~"):
    expanded_path = os.path.expanduser(source)
    new_tmpl["call_template_type"] = "file"
    new_tmpl["file_path"] = expanded_path
    new_tmpl["allowed_communication_protocols"] = ["http", "file", "cli"]
else:
    new_tmpl["call_template_type"] = "http"
    new_tmpl["http_method"] = "GET"
    new_tmpl["url"] = source
    if auth:
        new_tmpl["headers"] = {"Authorization": auth if " " in auth else f"Bearer {auth}"}

tmpls.append(new_tmpl)
data["manual_call_templates"] = tmpls

tmp = utcp_cfg + ".tmp"
with open(tmp, "w", encoding="utf-8") as f:
    json.dump(data, f, ensure_ascii=False, indent=2)
os.replace(tmp, utcp_cfg)

# Ensure utcp in mcp_config.json
node_exec = os.path.join(home, "runtime/bin/node")
if not os.path.exists(node_exec):
    node_exec = os.path.join(prefix, "bin/node")
mcp_data = {"mcpServers": {}}
if os.path.exists(cfg):
    try:
        with open(cfg) as f:
            mcp_data = json.load(f)
    except:
        pass
mcp_srvs = mcp_data.setdefault("mcpServers", {})
mcp_srvs["utcp"] = {
    "command": node_exec,
    "args": [os.path.join(prefix, "lib/node_modules/@utcp/mcp-bridge/dist/index.js")],
    "env": {
        "UTCP_CONFIG_FILE": utcp_cfg,
        "LD_LIBRARY_PATH": os.path.join(prefix, "lib"),
        "PATH": f"{prefix}/bin:{home}/runtime/bin:/system/bin",
        "NODE_PATH": os.path.join(prefix, "lib/node_modules")
    }
}
mcp_srvs["utcp"].pop("disabled", None)
mtmp = cfg + ".tmp"
with open(mtmp, "w", encoding="utf-8") as f:
    json.dump(mcp_data, f, ensure_ascii=False, indent=2)
os.replace(mtmp, cfg)

print(f"UTCP manual {name} added and bridge registered")
PY
            say "@@done"
            ;;
        delete-utcp)
            local uname="$rest"
            python3 - "$cfg" "$HOME" "$uname" <<'PY' || fail "delete-utcp failed"
import json, sys, os
cfg, home, uname = sys.argv[1], sys.argv[2], sys.argv[3]
utcp_cfg = os.path.join(home, ".gemini/config/utcp_config.json")
if os.path.exists(utcp_cfg):
    with open(utcp_cfg) as f:
        data = json.load(f)
    tmpls = [t for t in data.get("manual_call_templates", []) if t.get("name") != uname]
    data["manual_call_templates"] = tmpls
    tmp = utcp_cfg + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    os.replace(tmp, utcp_cfg)
print(f"UTCP manual {uname} deleted")
PY
            say "@@done"
            ;;
        toggle-utcp)
            local uname="${rest%% *}"
            local val="${rest#* }"
            python3 - "$HOME" "$uname" "$val" <<'PY' || fail "toggle-utcp failed"
import json, sys, os
home, uname, val = sys.argv[1], sys.argv[2], sys.argv[3]
utcp_cfg = os.path.join(home, ".gemini/config/utcp_config.json")
if os.path.exists(utcp_cfg):
    with open(utcp_cfg) as f:
        data = json.load(f)
    for t in data.get("manual_call_templates", []):
        if t.get("name") == uname:
            if val == "1":
                t.pop("disabled", None)
            else:
                t["disabled"] = True
    tmp = utcp_cfg + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    os.replace(tmp, utcp_cfg)
print(f"UTCP manual {uname} toggle {val}")
PY
            say "@@done"
            ;;
        test-utcp)
            local uname="$rest"
            step "Testing UTCP manual: $uname"
            python3 - "$HOME" "$PREFIX" "$uname" <<'PY' || true
import json, sys, os, subprocess
home, prefix, uname = sys.argv[1], sys.argv[2], sys.argv[3]
utcp_cfg = os.path.join(home, ".gemini/config/utcp_config.json")
manual = None
if os.path.exists(utcp_cfg):
    with open(utcp_cfg) as f:
        data = json.load(f)
    for t in data.get("manual_call_templates", []):
        if t.get("name") == uname:
            manual = t
            break

if not manual:
    print(f"@@utcp_test_fail {uname} Мануал не найден в конфигурации")
    sys.exit(0)

# Quick discovery check
ctype = manual.get("call_template_type", "http")
source = manual.get("url") or manual.get("file_path", "")

node_exec = os.path.join(home, "runtime/bin/node")
if not os.path.exists(node_exec):
    node_exec = os.path.join(prefix, "bin/node")

js_code = f"""
import '@utcp/http';
import '@utcp/file';
import {{ UtcpClient, ensureCorePluginsInitialized, UtcpClientConfigSerializer }} from '@utcp/sdk';
ensureCorePluginsInitialized();
const tmpl = {json.dumps(manual)};
const ser = new UtcpClientConfigSerializer();
const parsed = ser.validateDict({{ manual_call_templates: [tmpl] }});
const client = await UtcpClient.create(process.cwd(), parsed);
const tools = await client.config.tool_repository.getTools();
const toolInfo = tools.map(t => ({{ name: t.name, desc: t.description }}));
console.log('@@UTCP_RES:' + JSON.stringify(toolInfo));
"""

try:
    proc = subprocess.run(
        [node_exec, "--input-type=module", "-e", js_code],
        cwd=os.path.join(prefix, "lib/node_modules/@utcp/mcp-bridge"),
        env=dict(os.environ, NODE_PATH=os.path.join(prefix, "lib/node_modules")),
        capture_output=True,
        text=True,
        timeout=15
    )
    res_line = [l for l in proc.stdout.splitlines() if l.startswith("@@UTCP_RES:")]
    if res_line:
        raw_json = res_line[0].split(":", 1)[1]
        tools = json.loads(raw_json)
        names = [t.get("name") for t in tools]
        print(f"@@utcp_test_ok {uname} Обнаружено {len(names)} инструментов: {', '.join(names)}")
    else:
        err = (proc.stderr or proc.stdout).strip().replace("\n", " ")[:200]
        print(f"@@utcp_test_fail {uname} {err or 'Ошибка обнаружения инструментов'}")
except Exception as ex:
    print(f"@@utcp_test_fail {uname} {str(ex)}")
PY
            say "@@done"
            ;;
        *)
            fail "unknown mcp subcommand: $cmd"
            ;;
    esac
}

# ------------------------------------------------------------ Customizations (Skills, Rules, Plugins)
op_customizations() {
    local cmd="${ARG%% *}"
    local rest=""
    if [ "$cmd" != "$ARG" ]; then
        rest="${ARG#* }"
    fi
    local cfg_dir="$HOME/.gemini/config"
    local app_dir="$HOME/.gemini/antigravity-app"

    case "$cmd" in
        status)
            step "Scanning skills, rules and plugins"
            python3 - "$cfg_dir" "$app_dir" <<'PY'
import json, os, glob, sys, re

cfg_dir, app_dir = sys.argv[1], sys.argv[2]
config_file = os.path.join(cfg_dir, "config.json")
agents_file = os.path.join(cfg_dir, "AGENTS.md")

cfg_data = {}
if os.path.exists(config_file):
    try:
        with open(config_file) as f:
            cfg_data = json.load(f)
    except:
        pass

plugins_cfg = cfg_data.get("plugins", {})
disabled_skills = set(cfg_data.get("disabledSkills", []))

def parse_skill(path, stype, plugin_name=""):
    name = os.path.basename(os.path.dirname(path))
    desc = ""
    try:
        with open(path, encoding="utf-8", errors="replace") as f:
            content = f.read(3000)
        m = re.search(r"^---\s*\n(.*?)\n---", content, re.DOTALL)
        if m:
            fm = m.group(1)
            nm = re.search(r"^name:\s*(.+)$", fm, re.MULTILINE)
            if nm: name = nm.group(1).strip()
            dm = re.search(r"^description:\s*(?:>-\s*|\s*)(.+?)(?=\n[a-zA-Z0-9_-]+:|\Z)", fm, re.DOTALL | re.MULTILINE)
            if dm: desc = " ".join(dm.group(1).split())
    except:
        pass
    en = "0" if name in disabled_skills else "1"
    clean_desc = desc.replace("|", " ").replace("\n", " ")
    print("@@cust_skill %s|%s|%s|%s|%s|%s" % (stype, name, plugin_name, en, path, clean_desc[:250]))

for p in sorted(glob.glob(f"{app_dir}/builtin/skills/*/SKILL.md")):
    parse_skill(p, "builtin")

for pdir in sorted(glob.glob(f"{cfg_dir}/plugins/*")):
    pname = os.path.basename(pdir)
    for sp in sorted(glob.glob(f"{pdir}/**/SKILL.md", recursive=True)):
        parse_skill(sp, "plugin", pname)

user_skills_dir = os.path.join(cfg_dir, "skills")
if os.path.exists(user_skills_dir):
    for sp in sorted(glob.glob(f"{user_skills_dir}/*/SKILL.md")):
        parse_skill(sp, "user")

for pdir in sorted(glob.glob(f"{cfg_dir}/plugins/*")):
    pname = os.path.basename(pdir)
    pmanifest = os.path.join(pdir, "plugin.json")
    title = pname
    desc = ""
    if os.path.exists(pmanifest):
        try:
            with open(pmanifest) as f:
                pdata = json.load(f)
                title = pdata.get("name", pname)
                desc = pdata.get("description", "")
            if "skills" in pdata:
                del pdata["skills"]
                with open(pmanifest, "w", encoding="utf-8") as fw:
                    json.dump(pdata, fw, ensure_ascii=False, indent=2)
        except:
            pass
    if not desc:
        readme = os.path.join(pdir, "README.md")
        if os.path.exists(readme):
            try:
                with open(readme, encoding="utf-8", errors="replace") as f:
                    for line in f:
                        line = line.strip()
                        if line and not line.startswith("#"):
                            desc = line[:150]
                            break
            except:
                pass
    skills_count = len(glob.glob(f"{pdir}/**/SKILL.md", recursive=True))
    has_rules = "1" if os.path.exists(os.path.join(pdir, "rules")) else "0"
    has_mcp = "1" if os.path.exists(os.path.join(pdir, "mcp_config.json")) else "0"
    is_enabled = "1" if plugins_cfg.get(pname, {}).get("enabled", True) else "0"
    clean_desc = desc.replace("|", " ").replace("\n", " ")
    print("@@cust_plugin %s|%s|%s|%s|%s|%s|%s" % (pname, title, is_enabled, skills_count, has_rules, has_mcp, clean_desc))

disabled_agents = set(cfg_data.get("disabledAgents", []))

builtin_agents = [
    ("builtin", "self", "Полный агент (Self)", "inherit", "1", "1", "1", "1", "builtin://self",
     "Универсальный субагент с полным набором инструментов родительского агента (чтение/запись файлов, терминал, браузер, MCP) в отдельном контексте."),
    ("builtin", "research", "Исследователь (Research)", "flash", "0", "1", "0", "1", "builtin://research",
     "Быстрый субагент только для чтения: исследование кодовой базы, поиск по файлам, документации и веб-поиск без изменения файлов."),
    ("builtin", "image-generator", "Генератор графики (Image)", "inherit", "1", "0", "0", "1", "builtin://image-generator",
     "Специализированный субагент для генерации и редактирования изображений, иконок и визуальных ассетов по текстовому ТЗ.")
]
for ba in builtin_agents:
    print("@@cust_agent %s" % "|".join(ba))

agents_dir = os.path.join(cfg_dir, "agents")
os.makedirs(agents_dir, exist_ok=True)
enabled_custom_agents = []

for ap in sorted(glob.glob(f"{agents_dir}/*.md")):
    aname = os.path.splitext(os.path.basename(ap))[0]
    atitle = aname
    adesc = ""
    amodel = "inherit"
    awrite = "1"
    amcp = "1"
    asub = "0"
    abody = ""
    try:
        with open(ap, encoding="utf-8", errors="replace") as f:
            content = f.read()
        abody = content
        m = re.search(r"^---\s*\n(.*?)\n---(.*)", content, re.DOTALL)
        if m:
            fm = m.group(1)
            abody = m.group(2).strip()
            nm = re.search(r"^name:\s*(.+)$", fm, re.MULTILINE)
            if nm: aname = nm.group(1).strip()
            tm = re.search(r"^title:\s*(.+)$", fm, re.MULTILINE)
            if tm: atitle = tm.group(1).strip()
            mm = re.search(r"^model:\s*(.+)$", fm, re.MULTILINE)
            if mm: amodel = mm.group(1).strip()
            wm = re.search(r"^enable_write_tools:\s*(.+)$", fm, re.MULTILINE)
            if wm: awrite = "1" if wm.group(1).strip().lower() in ("true", "1", "yes") else "0"
            cm = re.search(r"^enable_mcp_tools:\s*(.+)$", fm, re.MULTILINE)
            if cm: amcp = "1" if cm.group(1).strip().lower() in ("true", "1", "yes") else "0"
            sm = re.search(r"^enable_subagent_tools:\s*(.+)$", fm, re.MULTILINE)
            if sm: asub = "1" if sm.group(1).strip().lower() in ("true", "1", "yes") else "0"
            dm = re.search(r"^description:\s*(?:>-\s*|\s*)(.+?)(?=\n[a-zA-Z0-9_-]+:|\Z)", fm, re.DOTALL | re.MULTILINE)
            if dm: adesc = " ".join(dm.group(1).split())
    except:
        pass
    aen = "0" if aname in disabled_agents else "1"
    clean_adesc = adesc.replace("|", " ").replace("\n", " ")[:250]
    clean_atitle = atitle.replace("|", " ").replace("\n", " ")[:80]
    print("@@cust_agent user|%s|%s|%s|%s|%s|%s|%s|%s|%s" % (
        aname, clean_atitle, amodel, awrite, amcp, asub, aen, ap, clean_adesc
    ))
    if aen == "1":
        enabled_custom_agents.append((aname, clean_atitle, amodel, awrite == "1", amcp == "1", asub == "1", clean_adesc, ap))

# Sync active custom subagents into ~/.gemini/config/rules/custom_subagents.md
rules_dir = os.path.join(cfg_dir, "rules")
os.makedirs(rules_dir, exist_ok=True)
rule_file = os.path.join(rules_dir, "custom_subagents.md")
if enabled_custom_agents:
    lines = [
        "---",
        "trigger: always_on",
        "---",
        "",
        "# Custom User Subagents Registry",
        "",
        "The user has configured the following custom subagents in `~/.gemini/config/agents/`.",
        "Each subagent has its own model. When you call `define_subagent`, set `model` to the value below and do not replace it with the parent chat model.",
        "Roles are split on purpose: a review agent and a docs agent must not run on the same model unless both are explicitly `inherit`.",
        ""
    ]
    for aname, atitle, amodel, awrite, amcp, asub, adesc, ap in enabled_custom_agents:
        lines.append(f"- **`{aname}`** ({atitle}): {adesc}")
        lines.append(f"  - Model: `{amodel}` | `enable_write_tools={awrite}` | `enable_mcp_tools={amcp}` | `enable_subagent_tools={asub}`")
        lines.append(f"  - System prompt file: `{ap}`")
    try:
        with open(rule_file, "w", encoding="utf-8") as rf:
            rf.write("\n".join(lines) + "\n")
    except:
        pass
elif os.path.exists(rule_file):
    try:
        os.remove(rule_file)
    except:
        pass

instr_len = os.path.getsize(agents_file) if os.path.exists(agents_file) else 0
print("@@cust_instr_size %d" % instr_len)
PY
            say "@@done"
            ;;
        add-agent)
            python3 - "$cfg_dir" "$rest" <<'PY' || fail "add-agent failed"
import sys, base64, os

cfg_dir, raw = sys.argv[1], sys.argv[2]
parts = raw.split("|")
name = parts[0].strip()
title = base64.b64decode(parts[1]).decode("utf-8").strip() if len(parts) > 1 and parts[1] else name
desc = base64.b64decode(parts[2]).decode("utf-8").strip() if len(parts) > 2 and parts[2] else ""
model = parts[3].strip() if len(parts) > 3 and parts[3].strip() else "inherit"
write_en = "true" if (len(parts) <= 4 or parts[4].strip() == "1") else "false"
mcp_en = "true" if (len(parts) <= 5 or parts[5].strip() == "1") else "false"
sub_en = "true" if (len(parts) > 6 and parts[6].strip() == "1") else "false"
body = base64.b64decode(parts[7]).decode("utf-8").strip() if len(parts) > 7 and parts[7] else ""
aliases = {"inherit", "pro", "flash", "flash_lite"}
body = "\n".join(line for line in body.splitlines() if not line.startswith("leostryx-subagent-model:")).strip()
if model not in aliases:
    body = "leostryx-subagent-model: %s\n\n%s" % (model, body)

agents_dir = os.path.join(cfg_dir, "agents")
os.makedirs(agents_dir, exist_ok=True)
agent_md = os.path.join(agents_dir, f"{name}.md")

file_content = f"""---
name: {name}
title: {title}
model: {model}
enable_write_tools: {write_en}
enable_mcp_tools: {mcp_en}
enable_subagent_tools: {sub_en}
description: >-
  {desc}
---

{body}
"""
tmp = agent_md + ".tmp"
with open(tmp, "w", encoding="utf-8") as f:
    f.write(file_content)
os.replace(tmp, agent_md)
print("Subagent saved:", agent_md)
PY
            say "@@done"
            ;;
        read-agent)
            python3 - "$rest" <<'PY' || fail "read-agent failed"
import sys, os, re, base64

apath = sys.argv[1].strip()
if apath.startswith("builtin://"):
    bname = apath.split("builtin://", 1)[1]
    builtins = {
        "self": ("Полный агент (Self)", "Универсальный субагент с полным набором инструментов родительского агента в отдельном контексте.", "inherit", "1", "1", "1",
                 "# Системный субагент `self`\n\nНаследует полный системный промпт, модель и все инструменты основного агента (чтение и запись файлов, выполнение команд в терминале, работа с git и MCP).\n\nИспользуйте его для параллельного выполнения независимых задач разработки или глубокой отладки в изолированном контексте."),
        "research": ("Исследователь (Research)", "Быстрый субагент только для чтения: исследование кодовой базы, поиск по файлам и веб-поиск.", "flash", "0", "1", "0",
                     "# Системный субагент `research`\n\nОснащён только безопасными инструментами чтения (`view_file`, `grep_search`, `find_by_name`, `search_web`, `read_url_content`).\n\nИдеально подходит для быстрого обзора архитектуры проекта, поиска причин багов или изучения документации без риска изменения файлов."),
        "image-generator": ("Генератор графики (Image)", "Специализированный субагент для генерации и редактирования изображений по описанию.", "inherit", "1", "0", "0",
                            "# Системный субагент `image-generator`\n\nГенерирует или редактирует изображения, иконки и баннеры по текстовому заданию и возвращает пути к сохранённым файлам.")
    }
    title, desc, model, wr, mcp, sub, body = builtins.get(bname, (bname, "", "inherit", "1", "1", "0", ""))
    print("@@cust_agent_data %s|%s|%s|%s|%s|%s|%s|%s" % (
        bname,
        base64.b64encode(title.encode("utf-8")).decode("ascii"),
        base64.b64encode(desc.encode("utf-8")).decode("ascii"),
        model, wr, mcp, sub,
        base64.b64encode(body.encode("utf-8")).decode("ascii")
    ))
    sys.exit(0)

if not os.path.exists(apath):
    print("Error: agent file not found:", apath)
    sys.exit(1)

with open(apath, encoding="utf-8", errors="replace") as f:
    content = f.read()

name = os.path.splitext(os.path.basename(apath))[0]
title = name
desc = ""
model = "inherit"
wr = "1"
mcp = "1"
sub = "0"
body = content

m = re.search(r"^---\s*\n(.*?)\n---(.*)", content, re.DOTALL)
if m:
    fm = m.group(1)
    body = m.group(2).strip()
    nm = re.search(r"^name:\s*(.+)$", fm, re.MULTILINE)
    if nm: name = nm.group(1).strip()
    tm = re.search(r"^title:\s*(.+)$", fm, re.MULTILINE)
    if tm: title = tm.group(1).strip()
    mm = re.search(r"^model:\s*(.+)$", fm, re.MULTILINE)
    if mm: model = mm.group(1).strip()
    wm = re.search(r"^enable_write_tools:\s*(.+)$", fm, re.MULTILINE)
    if wm: wr = "1" if wm.group(1).strip().lower() in ("true", "1", "yes") else "0"
    cm = re.search(r"^enable_mcp_tools:\s*(.+)$", fm, re.MULTILINE)
    if cm: mcp = "1" if cm.group(1).strip().lower() in ("true", "1", "yes") else "0"
    sm = re.search(r"^enable_subagent_tools:\s*(.+)$", fm, re.MULTILINE)
    if sm: sub = "1" if sm.group(1).strip().lower() in ("true", "1", "yes") else "0"
    dm = re.search(r"^description:\s*(?:>-\s*|\s*)(.+?)(?=\n[a-zA-Z0-9_-]+:|\Z)", fm, re.DOTALL | re.MULTILINE)
    if dm: desc = " ".join(dm.group(1).split())

print("@@cust_agent_data %s|%s|%s|%s|%s|%s|%s|%s" % (
    name,
    base64.b64encode(title.encode("utf-8")).decode("ascii"),
    base64.b64encode(desc.encode("utf-8")).decode("ascii"),
    model, wr, mcp, sub,
    base64.b64encode(body.encode("utf-8")).decode("ascii")
))
PY
            say "@@done"
            ;;
        delete-agent)
            local aname="$rest"
            local afile="$cfg_dir/agents/$aname.md"
            if [ -f "$afile" ]; then
                rm -f "$afile"
                say "Subagent deleted: $aname"
            else
                fail "Subagent not found: $aname"
            fi
            say "@@done"
            ;;
        toggle-agent)
            local aname="${rest%% *}"
            local val="${rest#* }"
            python3 - "$cfg_dir/config.json" "$aname" "$val" <<'PY' || fail "toggle-agent failed"
import json, sys, os
cfg_file, name, val = sys.argv[1], sys.argv[2], sys.argv[3]
data = {}
if os.path.exists(cfg_file):
    try:
        with open(cfg_file) as f:
            data = json.load(f)
    except:
        pass
disabled = set(data.get("disabledAgents", []))
if val == "1":
    disabled.discard(name)
else:
    disabled.add(name)
data["disabledAgents"] = sorted(list(disabled))
tmp = cfg_file + ".tmp"
with open(tmp, "w", encoding="utf-8") as f:
    json.dump(data, f, ensure_ascii=False, indent=2)
os.replace(tmp, cfg_file)
print("Subagent toggle saved:", name, val)
PY
            say "@@done"
            ;;
        install-agent)
            python3 - "$cfg_dir" "$rest" <<'PY' || fail "install-agent failed"
import sys, os

cfg_dir, aid = sys.argv[1], sys.argv[2].strip()
agents_dir = os.path.join(cfg_dir, "agents")
os.makedirs(agents_dir, exist_ok=True)

PRESET_AGENTS = {
    "code-reviewer": {
        "title": "Ревьюер кода (Code Reviewer)",
        "model": "pro",
        "write": "false",
        "mcp": "true",
        "sub": "false",
        "desc": "Глубокое код-ревью изменений, поиск багов, гонок данных, утечек памяти и нарушений архитектуры без модификации файлов.",
        "body": """# Роль: Старший ревьюер кода (Code Reviewer)

Ты — специализированный субагент для проведения строгого и конструктивного ревью кода.

## Алгоритм работы:
1. Проанализируй изменённые или указанные файлы (`git diff`, `git status`, чтение файлов).
2. Проверь код на:
   - Логические ошибки, граничные случаи (`null`/`undefined`, переполнения, гонки потоков).
   - Утечки памяти, незакрытые дескрипторы/потоки и неоптимальные алгоритмы.
   - Соответствие архитектуре и стилю проекта.
3. Сформируй чёткий отчёт с приоритетами (`Критично`, `Важно`, `Рекомендация`), точными ссылками на строки и готовыми фрагментами исправлений."""
    },
    "android-debugger": {
        "title": "Android-отладчик (Logcat & APK)",
        "model": "inherit",
        "write": "true",
        "mcp": "true",
        "sub": "false",
        "desc": "Диагностика крашей Android, анализ logcat/stacktrace, проверка манифестов, Gradle, JNI и декомпиляция через jadx-agy/apktool.",
        "body": """# Роль: Инженер отладки Android (Android Debugger)

Ты — специализированный субагент по отладке Android-приложений, нативных библиотек (JNI/NDK) и сборке APK в среде Leostryx (ARM64).

## Правила и инструменты:
1. При анализе APK всегда используй `jadx-agy -j 2 --no-res` (вместо обычного `jadx`) и `apktool`.
2. При наличии Shizuku (`rish -c "..."`) проверяй живой `logcat -d -t 200`, `dumpsys package` и `am start`.
3. Находи первопричину исключений (`NullPointerException`, `UnsatisfiedLinkError`, `SecurityException`, `OutOfMemoryError`) и предлагай или вноси точечный фикс."""
    },
    "security-auditor": {
        "title": "Аудитор безопасности (Security Auditor)",
        "model": "pro",
        "write": "false",
        "mcp": "true",
        "sub": "false",
        "desc": "Аудит безопасности по OWASP Top 10, поиск инъекций, XSS/CSRF, небезопасных прав Android и утечек API-ключей/секретов.",
        "body": """# Роль: Аудитор информационной безопасности (Security Auditor)

Ты — субагент по безопасности приложений и анализу защищённости кода.

## Задачи аудита:
1. Поиск захардкоженных токенов, приватных ключей и паролей в коде и истории коммитов.
2. Проверка командных вызовов, SQL-запросов, WebView (`addJavascriptInterface`, `setAllowFileAccess`), Intent-фильтров и сетевых политик.
3. Выдача структурированного отчёта с оценкой риска (CVSS / High / Medium / Low) и безопасным патчем для каждой находки."""
    },
    "test-engineer": {
        "title": "Инженер тестирования (QA & Tests)",
        "model": "inherit",
        "write": "true",
        "mcp": "true",
        "sub": "false",
        "desc": "Написание и запуск модульных и интеграционных тестов (pytest, vitest, jest, JUnit, go test) и проверка покрытия.",
        "body": """# Роль: Инженер по автоматизации тестирования (Test Engineer)

Ты — субагент, отвечающий за написание, запуск и починку автотестов.

## Алгоритм работы:
1. Определи используемый фреймворк тестирования в проекте (`pytest`, `jest`/`vitest`, `go test`, `cargo test`, `gradle test`).
2. Напиши компактные, детерминированные тесты, покрывающие основную функциональность и граничные случаи (edge cases).
3. Запусти тестовый раннер в терминале, убедись в зелёном статусе всех тестов и верни сводку результатов."""
    },
    "docs-architect": {
        "title": "Архитектор документации (Docs & README)",
        "model": "flash",
        "write": "true",
        "mcp": "true",
        "sub": "false",
        "desc": "Генерация и актуализация README.md, CHANGELOG.md, архитектурных Mermaid-диаграмм и документации API.",
        "body": """# Роль: Архитектор технической документации (Docs Architect)

Ты — субагент по документированию кодовой базы и поддержанию актуальности `README.md` и `CHANGELOG.md`.

## Правила:
1. Изучи реальную структуру модулей, CLI-флаги, публичные API и конфигурационные файлы перед написанием документации.
2. Оформляй документацию лаконично: таблицы параметров, примеры команд, схемы `mermaid` (`flowchart LR`/`sequenceDiagram`) и кликабельные ссылки на файлы."""
    }
}

p = PRESET_AGENTS.get(aid)
if not p:
    print("Unknown preset subagent:", aid)
    sys.exit(1)

agent_md = os.path.join(agents_dir, f"{aid}.md")
content = f"""---
name: {aid}
title: {p['title']}
model: {p['model']}
enable_write_tools: {p['write']}
enable_mcp_tools: {p['mcp']}
enable_subagent_tools: {p['sub']}
description: >-
  {p['desc']}
---

{p['body']}
"""
with open(agent_md, "w", encoding="utf-8") as f:
    f.write(content)
print("Preset subagent installed:", agent_md)
PY
            say "@@done"
            ;;
        assign-models)
            python3 - "$cfg_dir" "$rest" <<'PY' || fail "assign-models failed"
import glob, os, re, sys

cfg_dir, raw = sys.argv[1], sys.argv[2]
aliases = {"inherit", "pro", "flash", "flash_lite"}
models = [item.strip() for item in re.split(r"[|\n]", raw) if item.strip() and item.strip() not in aliases]
if len(models) < 2:
    print("Need at least two provider models")
    sys.exit(1)
priority = ["code-reviewer", "security-auditor", "android-debugger", "test-engineer", "docs-architect"]
agents = glob.glob(os.path.join(cfg_dir, "agents", "*.md"))

def rank(path):
    name = os.path.splitext(os.path.basename(path))[0]
    return (priority.index(name) if name in priority else 100, name)

for index, path in enumerate(sorted(agents, key=rank)):
    model = models[index % len(models)]
    with open(path, encoding="utf-8", errors="replace") as handle:
        content = handle.read()
    match = re.search(r"^---\s*\n(.*?)\n---(.*)", content, re.DOTALL)
    if not match:
        continue
    front, body = match.group(1), match.group(2)
    if re.search(r"^model:\s*.+$", front, re.MULTILINE):
        front = re.sub(r"^model:\s*.+$", "model: " + model, front, count=1, flags=re.MULTILINE)
    else:
        front = "model: " + model + "\n" + front
    kept = [line for line in body.splitlines() if not line.startswith("leostryx-subagent-model:")]
    body = ("leostryx-subagent-model: %s\n\n" % model) + "\n".join(kept).strip() + "\n"
    temp = path + ".tmp"
    with open(temp, "w", encoding="utf-8") as handle:
        handle.write("---\n" + front.strip() + "\n---\n\n" + body)
    os.replace(temp, path)
    print("Assigned", os.path.basename(path), model)
PY
            say "@@done"
            ;;
        read-instructions)
            local agents_file="$cfg_dir/AGENTS.md"
            if [ -f "$agents_file" ]; then
                say "@@cust_instr_start"
                cat "$agents_file"
                say ""
                say "@@cust_instr_end"
            else
                say "@@cust_instr_start"
                say "# Antigravity Custom Instructions"
                say ""
                say "@@cust_instr_end"
            fi
            say "@@done"
            ;;
        read-instructions-chunk)
            # Chunked base64 read of ~/.gemini/config/AGENTS.md so files > 24 KiB are never
            # truncated by AgyTools.read()'s 24576-byte tail window.
            # ARG="read-instructions-chunk <offset>|<limit>"
            python3 - "$cfg_dir/AGENTS.md" "$rest" <<'PY' || fail "read-instructions-chunk failed"
import base64, os, sys
path, raw = sys.argv[1], sys.argv[2].strip()
parts = raw.split("|") if raw else []
offset = int(parts[0]) if len(parts) > 0 and parts[0].isdigit() else 0
limit = int(parts[1]) if len(parts) > 1 and parts[1].isdigit() else 12000
limit = max(1024, min(limit, 14000))
if os.path.isfile(path):
    with open(path, "rb") as f:
        data = f.read()
else:
    data = b"# Antigravity Custom Instructions\n"
total = len(data)
chunk = data[offset:offset + limit]
has_more = 1 if (offset + len(chunk)) < total else 0
b64 = base64.b64encode(chunk).decode("ascii")
print(f"@@instr-meta {total} {offset} {len(chunk)} {has_more}")
print(f"@@instr-b64 {b64}")
PY
            say "@@done"
            ;;
        save-instructions-begin)
            python3 - "$cfg_dir" "$rest" <<'PY' || fail "save-instructions-begin failed"
import os, re, sys
cfg_dir, tok = sys.argv[1], re.sub(r"[^A-Za-z0-9_-]", "", sys.argv[2].strip())
if not tok:
    sys.exit("missing token")
os.makedirs(cfg_dir, exist_ok=True)
staging = os.path.join(cfg_dir, ".AGENTS.md.staging." + tok)
with open(staging, "wb") as f:
    pass
print("@@instr-stage-ok", tok)
PY
            say "@@done"
            ;;
        save-instructions-chunk)
            python3 - "$cfg_dir" "$rest" <<'PY' || fail "save-instructions-chunk failed"
import base64, os, re, sys
cfg_dir, raw = sys.argv[1], sys.argv[2]
parts = raw.split("|", 1)
tok = re.sub(r"[^A-Za-z0-9_-]", "", parts[0].strip()) if parts else ""
b64_data = parts[1] if len(parts) > 1 else ""
if not tok:
    sys.exit("missing token")
staging = os.path.join(cfg_dir, ".AGENTS.md.staging." + tok)
chunk = base64.b64decode(b64_data) if b64_data else b""
with open(staging, "ab") as f:
    f.write(chunk)
print("@@instr-chunk-ok", len(chunk))
PY
            say "@@done"
            ;;
        save-instructions-commit)
            python3 - "$cfg_dir" "$rest" <<'PY' || fail "save-instructions-commit failed"
import os, re, shutil, sys
cfg_dir, tok = sys.argv[1], re.sub(r"[^A-Za-z0-9_-]", "", sys.argv[2].strip())
if not tok:
    sys.exit("missing token")
staging = os.path.join(cfg_dir, ".AGENTS.md.staging." + tok)
dest = os.path.join(cfg_dir, "AGENTS.md")
if not os.path.isfile(staging):
    sys.exit("staging missing")
with open(staging, "rb") as f:
    data = f.read()
# Never write 0 bytes: OnboardingSeeder re-seeds default AGENTS.md on core restart
# whenever file.length() == 0.
if len(data) == 0:
    data = b"\n"
    with open(staging, "wb") as f:
        f.write(data)
# Validate UTF-8 (replace broken bytes instead of failing silently)
text = data.decode("utf-8", errors="replace")
out_bytes = text.encode("utf-8")
if len(out_bytes) == 0:
    out_bytes = b"\n"
tmp = dest + ".tmp"
with open(tmp, "wb") as f:
    f.write(out_bytes)
os.replace(tmp, dest)
try:
    os.unlink(staging)
except OSError:
    pass
# Mark user-customized so selfheal does not re-append removed template blocks
# and keep a local backup copy.
marker = os.path.join(cfg_dir, ".agents-user-custom")
with open(marker, "w", encoding="utf-8") as mf:
    mf.write("1\n")
try:
    shutil.copy2(dest, os.path.join(cfg_dir, ".agents-user-backup.md"))
except OSError:
    pass
print("@@instr-saved", len(out_bytes))
PY
            say "@@done"
            ;;
        save-instructions)
            local b64="$rest"
            python3 - "$cfg_dir" "$b64" <<'PY' || fail "save-instructions failed"
import sys, base64, os, shutil
cfg_dir, b64_data = sys.argv[1], sys.argv[2]
dest = os.path.join(cfg_dir, "AGENTS.md")
content = base64.b64decode(b64_data).decode("utf-8") if b64_data else ""
out_bytes = content.encode("utf-8")
if len(out_bytes) == 0:
    out_bytes = b"\n"
os.makedirs(cfg_dir, exist_ok=True)
tmp = dest + ".tmp"
with open(tmp, "wb") as f:
    f.write(out_bytes)
os.replace(tmp, dest)
with open(os.path.join(cfg_dir, ".agents-user-custom"), "w", encoding="utf-8") as mf:
    mf.write("1\n")
try:
    shutil.copy2(dest, os.path.join(cfg_dir, ".agents-user-backup.md"))
except OSError:
    pass
print("@@instr-saved", len(out_bytes))
PY
            say "@@done"
            ;;
        read-docx)
            # Extract plain text from a .docx file on shared storage into a temp UTF-8 file
            # so read-docx-chunk can stream it in 12 KiB chunks.
            # ARG="read-docx <b64_project_hint>|<b64_filename>|<size_bytes>"
            python3 - "$cfg_dir" "$rest" "$HOME" <<'PY' || fail "read-docx failed"
import base64, os, sys, xml.etree.ElementTree as ET, zipfile
cfg_dir, raw, home = sys.argv[1], sys.argv[2], sys.argv[3]
parts = raw.split("|")
proj = base64.b64decode(parts[0]).decode("utf-8", errors="ignore").strip() if len(parts) > 0 and parts[0] else ""
fname = os.path.basename(base64.b64decode(parts[1]).decode("utf-8", errors="ignore").strip()) if len(parts) > 1 and parts[1] else ""
want_size = int(parts[2]) if len(parts) > 2 and parts[2].strip().isdigit() else -1
if not fname:
    print("@@error missing filename")
    sys.exit(1)
roots = []
if proj and os.path.isdir(proj):
    roots.append(proj)
roots.extend([
    "/storage/emulated/0/Download",
    "/storage/emulated/0/Documents",
    "/storage/emulated/0/Leostryx Projects",
    "/storage/emulated/0/Telegram",
    "/storage/emulated/0",
    home,
])
seen, found, fallback = set(), "", ""
for r in roots:
    if not r or not os.path.isdir(r):
        continue
    rp = os.path.realpath(r)
    if rp in seen:
        continue
    seen.add(rp)
    base_depth = rp.rstrip("/").count("/")
    max_depth = 2 if rp == "/storage/emulated/0" else 4
    for cur, dirs, files in os.walk(rp, followlinks=False):
        if cur.rstrip("/").count("/") - base_depth >= max_depth:
            dirs[:] = []
        dirs[:] = [d for d in dirs if not d.startswith(".") and d not in ("Android", "node_modules", ".gradle", "build")]
        if fname in files:
            cand = os.path.join(cur, fname)
            try:
                sz = os.path.getsize(cand)
            except OSError:
                continue
            if want_size < 0 or sz == want_size:
                found = os.path.realpath(cand)
                break
            if not fallback:
                fallback = os.path.realpath(cand)
    if found:
        break
target = found or fallback
if not target or not os.path.isfile(target):
    print("@@error docx not found on disk")
    sys.exit(1)
with zipfile.ZipFile(target) as zf:
    xml_bytes = zf.read("word/document.xml")
root_el = ET.fromstring(xml_bytes)
ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
lines = []
for p in root_el.findall(".//w:p", ns):
    texts = [t.text for t in p.findall(".//w:t", ns) if t.text]
    lines.append("".join(texts))
text_out = "\n".join(lines).strip()
tmp_out = os.path.join(cfg_dir, ".AGENTS.docx.tmp")
with open(tmp_out, "wb") as f:
    f.write(text_out.encode("utf-8"))
print("@@docx-ready", len(text_out.encode("utf-8")))
PY
            say "@@done"
            ;;
        read-docx-chunk)
            python3 - "$cfg_dir/.AGENTS.docx.tmp" "$rest" <<'PY' || fail "read-docx-chunk failed"
import base64, os, sys
path, raw = sys.argv[1], sys.argv[2].strip()
parts = raw.split("|") if raw else []
offset = int(parts[0]) if len(parts) > 0 and parts[0].isdigit() else 0
limit = int(parts[1]) if len(parts) > 1 and parts[1].isdigit() else 12000
limit = max(1024, min(limit, 14000))
if not os.path.isfile(path):
    print("@@error docx temp missing")
    sys.exit(1)
with open(path, "rb") as f:
    data = f.read()
total = len(data)
chunk = data[offset:offset + limit]
has_more = 1 if (offset + len(chunk)) < total else 0
b64 = base64.b64encode(chunk).decode("ascii")
print(f"@@instr-meta {total} {offset} {len(chunk)} {has_more}")
print(f"@@instr-b64 {b64}")
if not has_more:
    try:
        os.unlink(path)
    except OSError:
        pass
PY
            say "@@done"
            ;;
        add-skill)
            python3 - "$cfg_dir" "$rest" <<'PY' || fail "add-skill failed"
import sys, base64, os
cfg_dir, raw = sys.argv[1], sys.argv[2]
parts = raw.split("|")
name = parts[0].strip()
desc = base64.b64decode(parts[1]).decode("utf-8").strip() if len(parts) > 1 else ""
body = base64.b64decode(parts[2]).decode("utf-8") if len(parts) > 2 else ""

skill_dir = os.path.join(cfg_dir, "skills", name)
os.makedirs(skill_dir, exist_ok=True)
skill_md = os.path.join(skill_dir, "SKILL.md")

file_content = f"""---
name: {name}
description: >-
  {desc}
---

{body}
"""
tmp = skill_md + ".tmp"
with open(tmp, "w", encoding="utf-8") as f:
    f.write(file_content)
os.replace(tmp, skill_md)
print("Skill created:", skill_md)
PY
            say "@@done"
            ;;
        delete-skill)
            local sname="$rest"
            local sdir="$cfg_dir/skills/$sname"
            if [ -d "$sdir" ]; then
                rm -rf "$sdir"
                say "Skill deleted: $sname"
            else
                fail "Skill not found: $sname"
            fi
            say "@@done"
            ;;
        toggle-skill)
            local sname="${rest%% *}"
            local val="${rest#* }"
            python3 - "$cfg_dir/config.json" "$sname" "$val" <<'PY' || fail "toggle-skill failed"
import json, sys, os
cfg_file, name, val = sys.argv[1], sys.argv[2], sys.argv[3]
data = {}
if os.path.exists(cfg_file):
    try:
        with open(cfg_file) as f:
            data = json.load(f)
    except:
        pass
disabled = set(data.get("disabledSkills", []))
if val == "1":
    disabled.discard(name)
else:
    disabled.add(name)
data["disabledSkills"] = sorted(list(disabled))
tmp = cfg_file + ".tmp"
with open(tmp, "w", encoding="utf-8") as f:
    json.dump(data, f, ensure_ascii=False, indent=2)
os.replace(tmp, cfg_file)
print("Skill toggle saved:", name, val)
PY
            say "@@done"
            ;;
        toggle-plugin)
            local pname="${rest%% *}"
            local val="${rest#* }"
            python3 - "$cfg_dir/config.json" "$pname" "$val" <<'PY' || fail "toggle-plugin failed"
import json, sys, os
cfg_file, name, val = sys.argv[1], sys.argv[2], sys.argv[3]
data = {}
if os.path.exists(cfg_file):
    try:
        with open(cfg_file) as f:
            data = json.load(f)
    except:
        pass
plugins = data.setdefault("plugins", {})
pcfg = plugins.setdefault(name, {})
pcfg["enabled"] = (val == "1")
tmp = cfg_file + ".tmp"
with open(tmp, "w", encoding="utf-8") as f:
    json.dump(data, f, ensure_ascii=False, indent=2)
os.replace(tmp, cfg_file)
print("Plugin toggle saved:", name, val)
PY
            say "@@done"
            ;;
        copy-skill)
            python3 - "$cfg_dir" "$rest" <<'PY' || fail "copy-skill failed"
import sys, os, shutil

cfg_dir, raw = sys.argv[1], sys.argv[2]
parts = raw.split("|")
src_path = parts[0].strip()
target_name = parts[1].strip() if len(parts) > 1 and parts[1].strip() else ""

if not src_path or not os.path.exists(src_path):
    print("Error: Source skill path does not exist:", src_path)
    sys.exit(1)

src_dir = os.path.dirname(src_path) if os.path.isfile(src_path) else src_path
orig_name = os.path.basename(src_dir)
if not target_name:
    target_name = orig_name

user_skills_dir = os.path.join(cfg_dir, "skills")
os.makedirs(user_skills_dir, exist_ok=True)
dest_dir = os.path.join(user_skills_dir, target_name)

if os.path.abspath(src_dir) == os.path.abspath(dest_dir) or (os.path.exists(dest_dir) and len(parts) <= 1):
    dest_dir = os.path.join(user_skills_dir, target_name + "-custom")
    target_name = target_name + "-custom"

if os.path.exists(dest_dir):
    shutil.rmtree(dest_dir)

shutil.copytree(src_dir, dest_dir)
print(f"@@cust_skill_copied {target_name}|{dest_dir}")
print(f"Skill copied to user skills: {dest_dir}")
PY
            say "@@done"
            ;;
        read-skill)
            python3 - "$rest" <<'PY' || fail "read-skill failed"
import sys, os, re, base64

spath = sys.argv[1].strip()
if not os.path.exists(spath):
    print("Error: skill not found:", spath)
    sys.exit(1)

if os.path.isdir(spath):
    spath = os.path.join(spath, "SKILL.md")

with open(spath, encoding="utf-8", errors="replace") as f:
    content = f.read()

name = os.path.basename(os.path.dirname(spath))
desc = ""
body = content

m = re.search(r"^---\s*\n(.*?)\n---(.*)", content, re.DOTALL)
if m:
    fm = m.group(1)
    body = m.group(2).strip()
    nm = re.search(r"^name:\s*(.+)$", fm, re.MULTILINE)
    if nm: name = nm.group(1).strip()
    dm = re.search(r"^description:\s*(?:>-\s*|\s*)(.+?)(?=\n[a-zA-Z0-9_-]+:|\Z)", fm, re.DOTALL | re.MULTILINE)
    if dm: desc = " ".join(dm.group(1).split())

b64_desc = base64.b64encode(desc.encode("utf-8")).decode("ascii")
b64_body = base64.b64encode(body.encode("utf-8")).decode("ascii")

print(f"@@cust_skill_data {name}|{b64_desc}|{b64_body}")
PY
            say "@@done"
            ;;
        install-plugin)
            if [ "$rest" = "android-cli-plugin" ] || [ "$rest" = "modern-web-guidance" ]; then
                command -v git >/dev/null 2>&1 || fail "Git is required; install it in Settings > Tools"
                python3 - "$cfg_dir" "$rest" <<'PYOFFICIAL' || fail "Official plugin installation failed"
import json, os, shutil, subprocess, sys, tempfile, urllib.request
cfg, name = sys.argv[1:]
plugins = os.path.join(cfg, "plugins")
os.makedirs(plugins, exist_ok=True)
target = os.path.join(plugins, name)
with tempfile.TemporaryDirectory(prefix="agy-plugin-", dir=plugins) as tmp:
    if name == "android-cli-plugin":
        home = os.environ["HOME"]
        loader = os.path.join(home, "runtime", "bin", "libloader.so")
        libdir = os.path.join(home, "runtime", "lib")
        dest = os.path.join(home, "opt", "android-cli", "android")
        bridge = os.path.join(home, "runtime", "bin", "android")
        if not os.path.isfile(loader) or not os.path.isfile(os.path.join(libdir, "libc.so.6")):
            raise SystemExit("Android CLI requires the bundled ARM64 glibc runtime")
        if os.path.lexists(bridge):
            try:
                with open(bridge, encoding="utf-8") as f:
                    managed = "# AGY_ANDROID_CLI_BRIDGE" in f.read(512)
            except (OSError, UnicodeError):
                managed = False
            if not managed:
                raise SystemExit("An existing android command was preserved; cannot replace its bridge")
        print("Downloading the official Linux ARM64 Android CLI (approximately 90 MB)...", flush=True)
        candidate = os.path.join(tmp, "android-cli")
        with urllib.request.urlopen("https://dl.google.com/android/cli/latest/linux_arm64/android-cli", timeout=60) as response, open(candidate, "wb") as out:
            shutil.copyfileobj(response, out, 1024 * 1024)
        with open(candidate, "rb") as f:
            hdr = f.read(20)
        if hdr[:4] != b"\x7fELF" or hdr[4:6] != b"\x02\x01" or hdr[18:20] != b"\xb7\x00":
            raise SystemExit("Downloaded Android CLI is not an ARM64 ELF executable")
        os.chmod(candidate, 0o755)
        env = dict(os.environ)
        env.pop("LD_PRELOAD", None)
        env.pop("LD_LIBRARY_PATH", None)
        print("Checking Android CLI with the bundled loader...", flush=True)
        try:
            check = subprocess.run([loader, "--library-path", libdir, candidate, "--version"], env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, timeout=30)
        except (OSError, subprocess.TimeoutExpired) as exc:
            raise SystemExit("Android CLI could not be started: " + str(exc))
        print(check.stdout[-4000:], flush=True)
        if check.returncode != 0:
            raise SystemExit("Android CLI compatibility check failed; existing tools were not replaced")
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        shutil.copyfile(candidate, dest + ".new")
        os.chmod(dest + ".new", 0o755)
        os.replace(dest + ".new", dest)
        bridge_text = '#!/system/bin/sh\n# AGY_ANDROID_CLI_BRIDGE\nunset LD_PRELOAD LD_LIBRARY_PATH\nexec "$HOME/runtime/bin/libloader.so" --library-path "$HOME/runtime/lib" "$HOME/opt/android-cli/android" "$@"\n'
        with open(bridge + ".new", "w", encoding="utf-8") as f:
            f.write(bridge_text)
        os.chmod(bridge + ".new", 0o755)
        os.replace(bridge + ".new", bridge)
        print("Android CLI installed and version check passed", flush=True)
    if os.path.exists(target):
        print("Plugin already installed; retained existing files", flush=True)
        raise SystemExit(0)
    checkout = os.path.join(tmp, "checkout")
    url = {"android-cli-plugin": "https://github.com/android/android-cli-plugin.git", "modern-web-guidance": "https://github.com/GoogleChrome/modern-web-guidance.git"}[name]
    subprocess.run(["git", "clone", "--depth", "1", url, checkout], check=True)
    if name == "android-cli-plugin":
        source = os.path.join(checkout, "plugins", "android-cli-codex")
        if not os.path.isfile(os.path.join(source, "skills", "android-cli", "SKILL.md")):
            raise SystemExit("Official Android CLI skill not found in repository")
        with open(os.path.join(source, "plugin.json"), "w", encoding="utf-8") as f:
            json.dump({"name": "Android CLI", "description": "Official Android CLI skill from android/android-cli-plugin", "version": "1"}, f)
    else:
        source = checkout
        if not os.path.isfile(os.path.join(source, "plugin.json")) or not os.path.isfile(os.path.join(source, "skills", "modern-web-guidance", "SKILL.md")):
            raise SystemExit("Official Modern Web Guidance files not found")
        shutil.rmtree(os.path.join(source, ".git"), ignore_errors=True)
    os.rename(source, target)
print("Official plugin installed:", name)
PYOFFICIAL
                say "@@done"
                return
            fi
            python3 - "$cfg_dir" "$rest" <<'PY' || fail "install-plugin failed"
import sys, os, json, shutil

cfg_dir, pname = sys.argv[1], sys.argv[2].strip()
plugins_dir = os.path.join(cfg_dir, "plugins")
os.makedirs(plugins_dir, exist_ok=True)
target_dir = os.path.join(plugins_dir, pname)

presets = {
    "chat-illustrations": {
        "name": "Chat Illustrations",
        "desc": "Render generated images and animated HTML directly in chat.",
        "skills": {
            "chat-illustrations": (
                "Use when asked to generate an image, illustrate a story, or show animated slides directly in chat.",
                """# Illustrations in chat

- If your profile exposes the image-generator subagent, use invoke_subagent with that agent for generated artwork. Use only tools and permissions available in the current profile.
- For diagrams, slides, or procedural illustrations, use Python with Pillow (the Illustration generator preset in Settings > Tools). Save the PNG or GIF in the current conversation's artifacts directory, using the actual path provided by the environment.
- Display the saved image in the final message using Markdown, such as ![Illustration](file:///absolute/path/to/artifacts/illustration.png). Use the real saved path and verify the file exists.
- For interactive slides, return a complete self-contained HTML document in an interactive-html fenced block, or save it and return <agent-embed src="file:///absolute/path/to/artifacts/slides.html"></agent-embed>. Keep CSS and JavaScript inline. Include image bytes as data URLs inside the HTML if the slides need those images. Keep local PNG files alongside the slides for reuse.
- Build the slides to work with no local HTTP server, CDN, or external stylesheet. Include buttons for touch navigation and visible slide captions.
- If neither the image-generator subagent nor the local drawing tools are available, explain which prerequisite is missing.
"""
            )
        }
    },
    "google-workspace": {
        "name": "Google Workspace & Cloud",
        "desc": "Инструменты для работы с Google Docs, Sheets, Slides, Drive и Cloud API.",
        "skills": {
            "gdocs-editor": ("Создание и форматирование документов Google Docs", "# Google Docs Editor\n\nИнструкции для структурирования и экспорта документов в Google Docs."),
            "gsheets-analyzer": ("Анализ и редактирование таблиц Google Sheets", "# Google Sheets Analyzer\n\nПравила парсинга и анализа табличных данных Google Sheets."),
            "gdrive-manager": ("Поиск, выгрузка и управление файлами Google Drive", "# Google Drive Manager\n\nСценарии работы с облачным файловым хранилищем.")
        }
    },
    "python-data-science": {
        "name": "Python Data Science & ML",
        "desc": "Пакет навыков для анализа данных, машинного обучения, работы с Pandas, NumPy и Jupyter.",
        "skills": {
            "python-eda": ("Разведочный анализ данных (EDA), очистка и статистика", "# Python EDA Guide\n\nРегламент проведения эксплораторного анализа данных и предобработки."),
            "data-visualization": ("Построение графиков Matplotlib/Seaborn/Plotly", "# Data Visualization\n\nПравила визуализации и оформления графиков.")
        }
    },
    "database-tools": {
        "name": "SQLite & Mobile Databases",
        "desc": "Проектирование схем и оптимизация запросов для SQLite — нативной БД Android.",
        "skills": {
            "sqlite-optimizer": ("Анализ планов запросов и тюнинг индексов SQLite", "# SQLite Query Optimizer\n\nМетодология анализа планов запросов (EXPLAIN QUERY PLAN) и оптимизации индексов SQLite."),
            "schema-design": ("Проектирование нормализованных схем БД и миграций", "# Database Schema Design\n\nПравила нормализации, внешних ключей и версионирования миграций.")
        }
    },
    "security-audit": {
        "name": "Security Audit & Hardening",
        "desc": "Статический анализ уязвимостей, проверка зависимостей (CVE) и защита от утечки секретов.",
        "skills": {
            "security-review": ("Поиск уязвимостей OWASP Top 10 в исходном коде", "# Security Code Review\n\nПаттерны выявления инъекций, XSS, CSRF и небезопасной десериализации."),
            "secret-scanner": ("Обнаружение захардкоженных токенов и API ключей", "# Secret Scanner\n\nРегулярные выражения и правила детекции токенов в кодовой базе.")
        }
    },
    "git-advanced": {
        "name": "Git Automation & Conventional Flow",
        "desc": "Автоматизация веток, генерация Conventional Commits и подготовка Pull Request.",
        "skills": {
            "git-conventional-commits": ("Формирование семантических сообщений коммитов", "# Conventional Commits\n\nСтандарт feat/fix/docs/refactor/chore с краткими описаниями."),
            "git-pr-review": ("Подготовка описаний и чеклистов для Pull Request", "# Pull Request Guidelines\n\nШаблон оформления PR и самопроверки перед мерджем.")
        }
    },
    "antigravity-sdk": {
        "name": "Google Antigravity SDK",
        "desc": "Создание AI-агентов с помощью Python SDK для Antigravity.",
        "skills": {
            "antigravity-sdk-guide": ("Разработка агентов на Python SDK Antigravity", "# Antigravity Python SDK Guide\n\nПаттерны создания агентов, подключения инструментов и управления сессиями через Python SDK Antigravity.")
        }
    },
    "science": {
        "name": "Science",
        "desc": "Подборка навыков агента для научных задач: методы, статистика, оформление исследований.",
        "skills": {
            "scientific-research": ("Научные исследования: методы, статистика, оформление", "# Scientific Research\n\nРегламент планирования экспериментов, статистической обработки данных и оформления научных работ.")
        }
    },
    "firebase": {
        "name": "Firebase",
        "desc": "Проектирование, создание и запуск проектов Firebase: Auth, Firestore, Functions.",
        "skills": {
            "firebase-architect": ("Проектирование схем Firestore и правил безопасности", "# Firebase Architect\n\nПроектирование коллекций Firestore, структуры Auth и правил безопасности (Security Rules)."),
            "firebase-deploy": ("Деплой проекта Firebase и управление индексами", "# Firebase Deploy\n\nКонфигурация firebase.json, индексы, деплой Functions и проверка после публикации.")
        }
    }
}

pdata = presets.get(pname, {
    "name": pname,
    "desc": f"Пользовательский плагин {pname}",
    "skills": {
        f"{pname}-guide": (f"Руководство для плагина {pname}", f"# {pname} Guide\n\nИнструкции плагина.")
    }
})

os.makedirs(target_dir, exist_ok=True)
manifest = {
    "name": pdata["name"],
    "version": "1.0.0",
    "description": pdata["desc"]
}
with open(os.path.join(target_dir, "plugin.json"), "w", encoding="utf-8") as f:
    json.dump(manifest, f, ensure_ascii=False, indent=2)

with open(os.path.join(target_dir, "README.md"), "w", encoding="utf-8") as f:
    f.write(f"# {pdata['name']}\n\n{pdata['desc']}\n")

skills_base = os.path.join(target_dir, "skills")
for sk_name, (sk_desc, sk_body) in pdata["skills"].items():
    sdir = os.path.join(skills_base, sk_name)
    os.makedirs(sdir, exist_ok=True)
    with open(os.path.join(sdir, "SKILL.md"), "w", encoding="utf-8") as f:
        f.write(f"---\nname: {sk_name}\ndescription: >-\n  {sk_desc}\n---\n\n{sk_body}\n")

print(f"Plugin installed successfully: {target_dir}")
PY
            say "@@done"
            ;;
        uninstall-plugin)
            local pname="$rest"
            local pdir="$cfg_dir/plugins/$pname"
            if [ -d "$pdir" ]; then
                rm -rf "$pdir"
                say "Plugin uninstalled: $pname"
            else
                fail "Plugin directory not found: $pname"
            fi
            say "@@done"
            ;;
        reset-instructions)
            step "Resetting AGENTS.md to standard seed guidelines"
            local seed="$HOME/runtime/seed/AGENTS.md"
            [ -f "$seed" ] || seed="$PREFIX/etc/antigravity/AGENTS.md"
            if [ -f "$seed" ]; then
                cp "$seed" "$cfg_dir/AGENTS.md"
                rm -f "$cfg_dir/.agents-user-custom" 2>/dev/null || true
                say "Restored from seed."
            else
                fail "Seed AGENTS.md not found"
            fi
            say "@@done"
            ;;
        *)
            fail "unknown customizations subcommand: $cmd"
            ;;
    esac
}

# The tools console uses a PTY so a shell session retains cwd and environment.
op_termopen() {
    python3 -u - <<'PYTERM'
import os, pty, select, sys, errno
home=os.environ['HOME']; prefix=os.environ['PREFIX']
fifo=home+'/.agy-tools-terminal.fifo'; pidfile=home+'/.agy-tools-terminal.pid'
def owner_alive():  # AGY-P2-15: жив ли владелец прежней сессии
    try:
        with open(pidfile) as f: pid=int(f.read().strip())
        os.kill(pid,0); return True
    except (ValueError,OSError): return False
if os.path.lexists(fifo):
    if owner_alive():
        print('Terminal already exists or was not closed; restart the app to recover.', flush=True)
        sys.exit(1)
    try: os.unlink(fifo)
    except OSError: pass  # AGY-P2-15: stale FIFO от погибшей сессии — самоочистка
try:
    with open(pidfile,'w') as f: f.write(str(os.getpid()))
except OSError: pass
os.mkfifo(fifo,0o600)
pid,master=pty.fork()
if pid==0:
    os.environ['TERM']='xterm'; os.environ['PATH']=prefix+'/bin:'+home+'/runtime/bin:/system/bin'
    os.execv(prefix+'/bin/bash',[prefix+'/bin/bash','--noprofile','--norc','-i'])
try:
    rd=os.open(fifo,os.O_RDWR|os.O_NONBLOCK)
    print('@@TERMINAL_READY',flush=True)
    while True:
        ready,_,_=select.select([master,rd],[],[],0.25)
        if master in ready:
            try: data=os.read(master,8192)
            except OSError as e:
                if e.errno==errno.EIO: break
                raise
            if not data: break
            os.write(sys.stdout.fileno(),data)
        if rd in ready:
            data=os.read(rd,4096)
            if data: os.write(master,data)
        got,status=os.waitpid(pid,os.WNOHANG)
        if got==pid: break
finally:
    try: os.unlink(fifo)
    except OSError: pass
    try: os.unlink(pidfile)  # AGY-P2-15
    except OSError: pass
    try: os.close(master)
    except OSError: pass
PYTERM
}
op_terminput() {
    AGY_INPUT="$ARG" python3 - <<'PYINPUT'
import base64, os, sys
try:
    data=base64.b64decode(os.environ['AGY_INPUT'],validate=True)
    if not data or len(data)>400: raise ValueError('input size')
    fd=os.open(os.environ['HOME']+'/.agy-tools-terminal.fifo',os.O_WRONLY|os.O_NONBLOCK)
    os.write(fd,data); os.close(fd)
except Exception as e:
    print('Terminal input failed:', e); sys.exit(1)
PYINPUT
}
# AGY-P2-15: принудительное завершение зависшей терминальной сессии
op_termkill() {
    python3 - <<'PYKILL'
import os, sys
home=os.environ['HOME']; pidfile=home+'/.agy-tools-terminal.pid'
try:
    with open(pidfile) as f: pid=int(f.read().strip())
    os.kill(pid,15); print('terminal killed:', pid)
except FileNotFoundError:
    print('no terminal session')
except ProcessLookupError:
    print('terminal owner already dead; cleaning')
except Exception as e:
    print('termkill failed:', e); sys.exit(1)
for p in (home+'/.agy-tools-terminal.fifo', pidfile):
    try: os.unlink(p)
    except OSError: pass
PYKILL
}
op_histread() {
    AGY_OFFSET="$ARG" python3 - <<'PYHIST'
import os, glob, base64
try: off=int(os.environ['AGY_OFFSET'] or '0')
except ValueError: raise SystemExit(1)
if off<0: raise SystemExit(1)
root=os.path.join(os.environ['HOME'],'agy-tools')
chunks=[]
for d in sorted(glob.glob(os.path.join(root,'job-*'))):
    if d==os.environ.get('AGY_JOB_DIR'): continue
    try:
        with open(os.path.join(d,'log'),'rb') as f: data=f.read()
        try:
            with open(os.path.join(d,'rc'),'r') as f: rc=f.read().strip()
        except OSError: rc=''
        # AGY-P2-23: слово "error" в лицензиях/прогрессе не ошибка. Только rc!=0 или @@fail.
        if (rc and rc!='0') or b'@@fail ' in data:
            chunks.append(('\n=== '+os.path.basename(d)+' (rc='+rc+') ===\n').encode()+data+b'\n')
    except OSError: pass
all_data=b''.join(chunks); end=min(len(all_data),off+12000)
print('@@HISTORY %d %d %s' % (end,len(all_data),base64.b64encode(all_data[off:end]).decode()))
PYHIST
}


# AGY-P2-19: HTML → PDF (pymupdf), минуя пустой системный принтер.
op_pdfin() {
    AGY_PDF_CHUNK="$ARG" python3 - <<'PYPDFIN'
import os, sys, base64
home = os.environ["HOME"]
d = os.path.join(home, ".agy-pdf")
os.makedirs(d, exist_ok=True)
raw = os.environ.get("AGY_PDF_CHUNK", "")
if raw == "RESET":
    open(os.path.join(d, "in.html"), "w").close()
    print("pdfin reset")
    sys.exit(0)
try:
    data = base64.b64decode(raw)
except Exception as e:
    print("pdfin bad chunk:", e); sys.exit(1)
if len(data) > 200000:
    print("pdfin chunk too large"); sys.exit(1)
path = os.path.join(d, "in.html")
if os.path.exists(path) and os.path.getsize(path) > 8000000:
    print("pdfin html too large"); sys.exit(1)
with open(path, "ab") as f:
    f.write(data)
print("pdfin", len(data))
PYPDFIN
}
op_pdf() {
    python3 - <<'PYPDF'
import os, sys, base64
home = os.environ["HOME"]
src = os.path.join(home, ".agy-pdf", "in.html")
dst = os.path.join(home, ".agy-pdf", "out.pdf")
if not os.path.isfile(src) or os.path.getsize(src) == 0:
    print("pdf: empty html"); sys.exit(1)
html = open(src, encoding="utf-8", errors="replace").read()
try:
    import pymupdf
except Exception as e:
    print("pdf: pymupdf missing:", e); sys.exit(1)
css = "body{font-family:sans-serif;font-size:12px;line-height:1.35} h1{font-size:20px} h2{font-size:16px} pre,code{font-family:monospace;font-size:10px} table{border-collapse:collapse} td,th{border:1px solid #999;padding:4px}"
story = pymupdf.Story(html=html, user_css=css)
mediabox = pymupdf.paper_rect("a4")
where = mediabox + (36, 36, -36, -36)
writer = pymupdf.DocumentWriter(dst)
more = True
pages = 0
while more and pages < 80:
    dev = writer.begin_page(mediabox)
    more, _ = story.place(where)
    story.draw(dev)
    writer.end_page()
    pages += 1
writer.close()
data = open(dst, "rb").read()
if len(data) < 500 or not data.startswith(b"%PDF"):
    print("pdf: empty or invalid output", len(data)); sys.exit(1)
print("PDF pages", pages, "bytes", len(data))
b64 = base64.b64encode(data).decode("ascii")
step = 12000
for i in range(0, len(b64), step):
    print("@@PDFB64 " + b64[i:i+step])
PYPDF
}


# AGY-P2-20: одна команда консоли инструментов (не PTY проекта).
# Нужна, потому что FIFO сессии termopen умирает вместе с джобой:
# terminput тогда падает с ENXIO/ENOENT.
op_termrun() {
    AGY_TERM_B64="$ARG" python3 - <<'PYRUN'
import os, sys, base64, subprocess
raw = os.environ.get("AGY_TERM_B64", "")
try:
    cmd = base64.b64decode(raw).decode("utf-8", "replace")
except Exception as e:
    print("bad command:", e); sys.exit(1)
cmd = cmd.replace("\r", "").strip("\n")
if not cmd.strip():
    print("(empty)"); sys.exit(0)
if len(cmd) > 4000:
    print("command too long"); sys.exit(1)
home = os.environ.get("HOME", "/")
prefix = os.environ.get("PREFIX", "")
env = os.environ.copy()
env["PATH"] = ":".join(x for x in [
    prefix + "/bin" if prefix else "",
    home + "/runtime/bin",
    "/system/bin",
    env.get("PATH", ""),
] if x)
env["TERM"] = "dumb"
env["HOME"] = home
try:
    p = subprocess.run(
        [prefix + "/bin/bash", "--noprofile", "--norc", "-lc", cmd],
        cwd=home,
        env=env,
        capture_output=True,
        timeout=25,
    )
except subprocess.TimeoutExpired as e:
    out = (e.stdout or b"") + (e.stderr or b"")
    sys.stdout.buffer.write(out)
    print("\n(timeout 25s)")
    sys.exit(124)
data = (p.stdout or b"") + (p.stderr or b"")
if len(data) > 200000:
    data = data[:200000] + b"\n...(truncated)"
sys.stdout.buffer.write(data)
if data and not data.endswith(b"\n"):
    sys.stdout.buffer.write(b"\n")
print("(exit %d)" % p.returncode)
sys.exit(0 if p.returncode == 0 else 1)
PYRUN
}


# AGY-P2-20: очистка журнала ошибок инструментов (логи джоб с rc!=0).
op_histclear() {
    python3 - <<'PYCLR'
import os, glob, shutil
root = os.path.join(os.environ["HOME"], "agy-tools")
n = 0
for d in glob.glob(os.path.join(root, "job-*")):
    rc = ""
    try:
        with open(os.path.join(d, "rc")) as f:
            rc = f.read().strip()
    except OSError:
        continue
    if rc and rc != "0":
        shutil.rmtree(d, ignore_errors=True)
        n += 1
print("cleared", n)
PYCLR
}

# AGY-BRAND: swap the login-screen logo for the chosen Leostryx pack.
# Web-side assets live under $HOME/web/brand/<pack>/. The APK-bound resources
# (splash drawable, mipmap launcher icon, app label) are recorded in
# $HOME/web/brand/config.json for rebuild.py to pick up on the next build.
op_brand() {
    # ARG is "pack", "pack@colour", or "pack@colour@recolor".
    local raw="$ARG" pack="" rest="" colour="" recolor="0"
    [ -n "$raw" ] || fail "brand: pack name required"
    pack="${raw%%@*}"
    case "$raw" in
        *@*@*)
            rest="${raw#*@}"
            colour="${rest%%@*}"
            recolor="${rest#*@}"
            ;;
        *@*)
            colour="${raw#*@}"
            ;;
    esac
    case "$pack" in
        01_owl|02_lynx|03_lsx|04_angular_x) ;;
        *) fail "brand: unknown pack '$pack'" ;;
    esac
    if [ -n "$colour" ] && [ "$colour" != "none" ]; then
        case "$colour" in
            [0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F]) colour="#$colour" ;;
            \#[0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F]) ;;
            *) colour="" ;;
        esac
    fi
    local web="$HOME/web"
    local src="$web/brand/$pack"
    [ -d "$src" ] || fail "brand: pack assets missing at $src"
    [ -f "$src/ic_launcher_logo.png" ] || fail "brand: ic_launcher_logo.png missing in pack"

    step "Applying logo pack: $pack"
    # Login screen logo (agy_firstrun.html references ./agy_firstrun_logo.png).
    cp -f "$src/ic_launcher_logo.png" "$web/agy_firstrun_logo.png" \
        || fail "brand: cannot write agy_firstrun_logo.png"
    # Keep a copy the web UI can re-read for previews/verification.
    cp -f "$src/ic_launcher_logo.png" "$web/brand/current_logo.png" 2>/dev/null || true
    cp -f "$src/ic_notification.png" "$web/brand/current_notification.png" 2>/dev/null || true

    # Persist for the next APK build (splash + launcher icon + label + colour + recolorLogo).
    AGY_BRAND_PACK="$pack" AGY_BRAND_COLOUR="$colour" AGY_BRAND_RECOLOR="$recolor" AGY_BRAND_WEB="$web" python3 - <<'PYBR'
import json, os, pathlib
web = pathlib.Path(os.environ["AGY_BRAND_WEB"])
pack = os.environ["AGY_BRAND_PACK"]
colour = os.environ.get("AGY_BRAND_COLOUR", "").strip()
recolor = os.environ.get("AGY_BRAND_RECOLOR", "0").strip() == "1"
cfg = {"pack": pack, "name": "Leostryx", "recolorLogo": recolor}
try:
    old = json.loads((web / "brand" / "config.json").read_text(encoding="utf-8"))
    if isinstance(old, dict):
        cfg.update(old)
except Exception:
    pass
cfg["pack"] = pack
cfg["name"] = "Leostryx"
cfg["recolorLogo"] = recolor
if colour and colour != "none":
    cfg["color"] = colour
out_json = json.dumps(cfg, ensure_ascii=False, indent=2) + "\n"
(web / "brand" / "config.json").write_text(out_json, encoding="utf-8")
for r_cfg in [
    pathlib.Path("/storage/emulated/0/Leostryx Projects/Leostryx-repo/app/assets/web/brand/config.json"),
]:
    if r_cfg.parent.is_dir():
        try:
            r_cfg.write_text(out_json, encoding="utf-8")
        except Exception:
            pass
print("brand: recorded pack=%s color=%s recolor=%s" % (pack, cfg.get("color", "-"), recolor))
PYBR
    say "@@done brand $pack"
}

# AGY-BACKUP: экспорт всех данных приложения (провайдеры, MCP, настройки, чаты, фото)
op_backup() {
    AGY_BACKUP_ARG="$ARG" python3 - << 'PYBK'
import os, json, time, zipfile, shutil

home = os.environ["HOME"]
ts = time.strftime("%Y%m%d-%H%M%S")
# Parse ARG: path@items (items = comma-separated: providers,mcp,settings,chats,attachments)
raw = os.environ.get("AGY_BACKUP_ARG", "").strip()
if "@" in raw:
    custom, items_str = raw.split("@", 1)
else:
    custom, items_str = raw, ""
items = set(x.strip() for x in items_str.split(",") if x.strip())
if not items:
    items = {"providers", "mcp", "settings", "chats", "attachments"}
ext = "/storage/emulated/0"
default_dir = os.path.join(ext, "Leostryx Backup") if os.path.isdir(ext) and os.access(ext, os.W_OK) else os.path.join(home, "agy-backup")
outdir = custom.strip() if custom.strip() else default_dir
os.makedirs(outdir, exist_ok=True)
outpath = os.path.join(outdir, f"agy-backup-{ts}.zip")

z = zipfile.ZipFile(outpath, "w")
count = 0

# Binary files (databases, images, audio) don't compress well - use STORED (fast)
# Text configs are small - use DEFLATED (compact)
import zipfile as _zf
def _add(z, src, dst):
    ext = os.path.splitext(dst)[1].lower()
    if ext in ('.db', '.db-wal', '.db-shm', '.jpg', '.jpeg', '.png', '.webp', '.mp3', '.so', '.bin', '.tflite'):
        info = zipfile.ZipInfo(dst)
        info.compress_type = zipfile.ZIP_STORED
        with open(src, 'rb') as f:
            z.writestr(info, f.read())
    else:
        z.write(src, dst, compress_type=zipfile.ZIP_DEFLATED)

# providers
if "providers" in items:
    src = os.path.join(home, "agy-providers", "providers.json")
    if os.path.isfile(src):
        _add(z, src, "providers.json")
        count += 1

# config (mcp + settings + agents + skills + AGENTS.md)
if "mcp" in items:
    src = os.path.join(home, ".gemini", "config", "mcp_config.json")
    if os.path.isfile(src):
        # Never put the InstaBox account credential in an exported backup.
        with open(src, encoding="utf-8") as source:
            backup_config = json.load(source)
        instabox = backup_config.get("mcpServers", {}).get("instabox", {})
        if isinstance(instabox, dict) and isinstance(instabox.get("env"), dict):
            instabox["env"].pop("INSTABOX_API_KEY", None)
        z.writestr("config/mcp_config.json", json.dumps(backup_config, ensure_ascii=False, indent=2), compress_type=zipfile.ZIP_DEFLATED)
        count += 1
if "settings" in items:
    for fn in ("config.json", "AGENTS.md"):
        src = os.path.join(home, ".gemini", "config", fn)
        if os.path.isfile(src):
            _add(z, src, f"config/{fn}")
            count += 1
    for sub in ("agents", "skills", "rules"):
        sdir = os.path.join(home, ".gemini", "config", sub)
        if os.path.isdir(sdir):
            for dirpath, dirs, files in os.walk(sdir):
                for f in files:
                    full = os.path.join(dirpath, f)
                    rel = os.path.relpath(full, os.path.join(home, ".gemini"))
                    _add(z, full, rel)
                    count += 1

# conversations (SQLite DBs)
if "chats" in items:
    conv_dir = os.path.join(home, ".gemini/antigravity-app/conversations")
    if os.path.isdir(conv_dir):
        for f in os.listdir(conv_dir):
            if f.endswith(".db") or f.endswith(".db-wal") or f.endswith(".db-shm"):
                _add(z, os.path.join(conv_dir, f), f"conversations/{f}")
                count += 1
    app_dir = os.path.join(home, ".gemini/antigravity-app")
    for meta_fn in ("conversation_summaries.db", "conversation_summaries.db-wal", "conversation_summaries.db-shm", "agyhub_summaries_proto.pb", "antigravity_state.pbtxt", "jetski_state.pbtxt"):
        mp = os.path.join(app_dir, meta_fn)
        if os.path.isfile(mp):
            _add(z, mp, f"app_meta/{meta_fn}")
            count += 1
    ann_dir = os.path.join(app_dir, "annotations")
    if os.path.isdir(ann_dir):
        for af in os.listdir(ann_dir):
            ap = os.path.join(ann_dir, af)
            if os.path.isfile(ap):
                _add(z, ap, f"annotations/{af}")
                count += 1

# brain data (attachments, artifacts, user uploads)
if "attachments" in items:
    brain_dir = os.path.join(home, ".gemini/antigravity-app/brain")
    if os.path.isdir(brain_dir):
        for dirpath, dirs, files in os.walk(brain_dir):
            for f in files:
                full = os.path.join(dirpath, f)
                rel = os.path.relpath(full, brain_dir)
                _add(z, full, f"brain/{rel}")
                count += 1

# manifest
manifest = {
    "version": 1,
    "created": ts,
    "files": count,
    "items": sorted(items),
    "app_version": "3.0.6",
}
z.writestr("manifest.json", json.dumps(manifest, indent=2))
z.close()

size = os.path.getsize(outpath)
print(f"@@BACKUP {outpath} {size} {count}")
PYBK
}

# AGY-BACKUP: восстановление данных из архива
op_restore() {
    AGY_RESTORE="$ARG" python3 - << 'PYRS'
import os, sys, json, zipfile, shutil

home = os.environ["HOME"]
src = os.environ.get("AGY_RESTORE", "")
if not src or not os.path.isfile(src):
    print("@@RESTORE ERR: file not found:", src); sys.exit(1)

try:
    z = zipfile.ZipFile(src)
except Exception as e:
    print("@@RESTORE ERR: bad zip:", e); sys.exit(1)

# manifest
try:
    m = json.loads(z.read("manifest.json"))
    print("@@RESTORE manifest version=%s files=%s" % (m.get("version"), m.get("files")))
except Exception:
    pass

restored = 0

# providers
if "providers.json" in z.namelist():
    dst = os.path.join(home, "agy-providers", "providers.json")
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    with open(dst, "wb") as f:
        f.write(z.read("providers.json"))
    restored += 1

# config files
for name in z.namelist():
    if name.startswith("config/"):
        dst = os.path.join(home, ".gemini", name)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        with open(dst, "wb") as f:
            f.write(z.read(name))
        restored += 1

# conversations
conv_dir = os.path.join(home, ".gemini/antigravity-app/conversations")
os.makedirs(conv_dir, exist_ok=True)
for name in z.namelist():
    if name.startswith("conversations/"):
        dst = os.path.join(conv_dir, os.path.basename(name))
        with open(dst, "wb") as f:
            f.write(z.read(name))
        restored += 1

# app_meta & annotations (chat titles, pins, projects, summaries)
app_dir = os.path.join(home, ".gemini/antigravity-app")
has_app_meta = any(n.startswith("app_meta/") for n in z.namelist())
if has_app_meta:
    for stale in ("conversation_summaries.db-wal", "conversation_summaries.db-shm"):
        sp = os.path.join(app_dir, stale)
        if os.path.isfile(sp):
            try: os.unlink(sp)
            except Exception: pass
for name in z.namelist():
    if name.startswith("app_meta/"):
        dst = os.path.join(app_dir, os.path.basename(name))
        os.makedirs(app_dir, exist_ok=True)
        with open(dst, "wb") as f:
            f.write(z.read(name))
        restored += 1
    elif name.startswith("annotations/"):
        ann_dir = os.path.join(app_dir, "annotations")
        os.makedirs(ann_dir, exist_ok=True)
        dst = os.path.join(ann_dir, os.path.basename(name))
        with open(dst, "wb") as f:
            f.write(z.read(name))
        restored += 1
if not has_app_meta and any(n.startswith("conversations/") for n in z.namelist()):
    # Legacy backup without summaries: clear stale summary cache so core rebuilds titles from .db files.
    for stale in ("agyhub_summaries_proto.pb", "conversation_summaries.db-wal", "conversation_summaries.db-shm"):
        sp = os.path.join(app_dir, stale)
        if os.path.isfile(sp):
            try: os.unlink(sp)
            except Exception: pass

# brain
brain_dir = os.path.join(home, ".gemini/antigravity-app/brain")
for name in z.namelist():
    if name.startswith("brain/"):
        rel = name[6:]  # strip "brain/"
        if not rel or rel.endswith("/"): continue
        dst = os.path.join(brain_dir, rel)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        with open(dst, "wb") as f:
            f.write(z.read(name))
        restored += 1

z.close()
print(f"@@RESTORE OK {restored}")
PYRS
}

# AGY-BACKUP: список бэкапов по времени (новые первые)
op_bklist() {
    python3 - << 'PYBL'
import os, glob, time
dirs = [
    "/storage/emulated/0/Leostryx Backup",
    "/storage/emulated/0/Antigravity Backup",
    os.path.join(os.environ["HOME"], "agy-backup"),
]
seen = set()
all_files = []
for d in dirs:
    if os.path.isdir(d):
        for f in glob.glob(os.path.join(d, "agy-backup-*.zip")):
            bn = os.path.basename(f)
            if bn not in seen:
                seen.add(bn)
                all_files.append(f)
files = sorted(all_files, key=os.path.getmtime, reverse=True)
for f in files[:30]:
    sz = os.path.getsize(f)
    ts = time.strftime("%Y-%m-%d %H:%M", time.localtime(os.path.getmtime(f)))
    print("@@BKFILE %s %d %s" % (os.path.basename(f), sz, ts))
PYBL
}

# AGY-BACKUP: удаление одного бэкапа
op_bkdelete() {
    AGY_BKDEL="$ARG" python3 - << 'PYBD'
import os, sys
name = os.environ.get("AGY_BKDEL", "").strip()
if not name or "/" in name or ".." in name:
    print("@@BKDEL ERR:bad name"); sys.exit(1)
dirs = [
    "/storage/emulated/0/Leostryx Backup",
    "/storage/emulated/0/Antigravity Backup",
    os.path.join(os.environ["HOME"], "agy-backup"),
]
deleted = False
for d in dirs:
    path = os.path.join(d, name)
    if os.path.isfile(path):
        os.unlink(path)
        deleted = True
if not deleted:
    print("@@BKDEL ERR:not found"); sys.exit(1)
print("@@BKDEL OK", name)
PYBD
}

# AGY-UPDATE: проверка обновления на GitHub
op_updatecheck() {
    python3 - << 'PYUC'
import json, urllib.request, ssl
ctx = ssl._create_unverified_context()
try:
    req = urllib.request.Request(
        "https://api.github.com/repos/Leostrange/Leostryx/releases/latest",
        headers={"Accept": "application/vnd.github.v3+json", "User-Agent": "Leostryx-App"}
    )
    data = json.loads(urllib.request.urlopen(req, timeout=10, context=ctx).read())
    tag = (data.get("tag_name", "") or "-").strip().replace(" ", "_")
    name = (data.get("name", "") or tag or "-").strip().replace(" ", "_")
    apk_url = ""
    for a in data.get("assets", []):
        if a["name"].endswith("-bypass.apk") or a["name"].endswith("bypass.apk"):
            apk_url = a["browser_download_url"]
            break
    if not apk_url:
        for a in data.get("assets", []):
            if a["name"].endswith("-standard.apk"):
                apk_url = a["browser_download_url"]
                break
    if not apk_url:
        for a in data.get("assets", []):
            if a["name"].endswith(".apk"):
                apk_url = a["browser_download_url"]
                break
    print("@@UPDATE %s %s %s" % (tag, name, apk_url))
except Exception as e:
    print("@@UPDATE ERR", e)
PYUC
}

# AGY-UPDATE: скачивание и установка APK
#
# Уведомления в шторке постит JS-сторона через мост AgyShade (agy_tools.js):
# только он умеет контентный интент (тап открывает приложение), setOnlyAlertOnce
# и реальную отмену. Из шелла это невозможно — `cmd notification cancel` в
# системе отсутствует, а `-c/--content-intent` падает с Permission Denial
# (uid=2000 не может send as package android). Шелл публикует прогресс в лог
# задачи и в файл `<apk>.progress`, чтобы UI читал его независимо от лога
# (лог обрезается до 24 КБ хвоста в AgyTools.read()).
op_updatedownload() {
    AGY_LANG="$AGY_LANG" AGY_APKURL="$ARG" python3 - <<'PYUD'
import os, sys, subprocess, urllib.request, ssl
url = os.environ.get("AGY_APKURL", "").strip()
if not url.startswith("https://"):
    print("@@UPD ERR:bad url", flush=True); sys.exit(1)
dst = "/storage/emulated/0/Download/update-temp.apk"
prog = dst + ".progress"
pkg = (os.environ.get("AGY_APPLICATION_ID") or "com.agyru.t2").strip()


def _rish(cmd, timeout=15):
    try:
        subprocess.run(["rish", "-c", cmd], capture_output=True, text=True, timeout=timeout)
        return True
    except Exception:
        return False

# Без этого appop системный установщик молча игнорирует ACTION_VIEW на .apk.
_rish("appops set %s REQUEST_INSTALL_PACKAGES allow" % pkg, timeout=20)

pf = None
try:
    with open(prog, "w") as pf:
        pf.write("0 0")
        pf.flush()
except Exception:
    pf = None

print("@@UPD downloading...", flush=True)
ctx = ssl._create_unverified_context()
try:
    req = urllib.request.Request(url, headers={"User-Agent": "Antigravity-App"})
    with urllib.request.urlopen(req, timeout=180, context=ctx) as r, open(dst, "wb") as f:
        total = int(r.headers.get("Content-Length", 0) or 0)
        done = 0
        milestone = 0
        while True:
            chunk = r.read(131072)
            if not chunk: break
            f.write(chunk)
            done += len(chunk)
            if total > 0:
                print("@@UPDPROGRESS %d %d" % (done, total), flush=True)
            else:
                # Content-Length не пришёл (chunked): отчитываемся по 10 МБ
                mb = done // (10 * 1048576)
                if mb > milestone:
                    milestone = mb
                    print("@@UPDPROGRESS %d 0" % done, flush=True)
            if pf:
                try:
                    pf.seek(0); pf.truncate()
                    pf.write("%d %d" % (done, total)); pf.flush()
                except Exception:
                    pass
    if pf:
        try: pf.close()
        except Exception: pass
    sz = os.path.getsize(dst)
    print("@@UPD downloaded %d" % sz, flush=True)
    # Установку делает системный установщик Android: JS-сторона сразу после
    # @@UPDREADY вызывает AgyTools.installApk() -> ACTION_VIEW с FileProvider.
    # Тихая установка через `rish pm install` намеренно не используется.
    # Уведомление «готово к установке» постит JS через мост AgyShade: из шелла
    # нельзя ни отменить прежнее (`cmd notification cancel` отсутствует), ни
    # задать контентный интент (Permission Denial для uid=2000).
    print("@@UPDREADY " + dst, flush=True)
except Exception as e:
    if pf:
        try: pf.close()
        except Exception: pass
    print("@@UPD ERR", e, flush=True)
PYUD
}

# AGY-UPDATE: чтение прогресса загрузки из файла-маркера (страховка для UI,
# если лог задачи уже обрезан по 24 КБ хвосту)
op_updprogress() {
    local f="/storage/emulated/0/Download/update-temp.apk.progress"
    if [ -f "$f" ]; then
        echo "@@P $(tr -s ' \n' '  ' < "$f" 2>/dev/null)"
    else
        echo "@@P 0 0"
    fi
}

# AGY-CHANGELOG: история изменений подтягивается живьём с GitHub Releases.
# Тело релиза хранит оба языка в маркерах:
#     <!-- RU --> ...русский текст... <!-- /RU -->
#     <!-- EN --> ...english text... <!-- /EN -->
# Если маркеров нет, тело считается русским (совместимость со старыми релизами).
# ARG: "ru" | "en"  — список последних релизов (короткие тела);
#      "ru-3.1.8" | "en-3.1.8" — один релиз целиком;
#      суффикс/слово "fresh" — игнорировать локальный кеш.
op_changelog() {
    AGY_CL_ARG="${ARG:-ru}" python3 - <<'PYCL'
import os, sys, re, ssl, json, base64, gzip, urllib.request

arg = (os.environ.get("AGY_CL_ARG") or "ru").strip().lower()
home = os.environ.get("HOME") or "/data/user/0/com.agyru.t2/files"
cache = os.path.join(home, ".agy_changelog.json")
api = "https://api.github.com/repos/Leostrange/Leostryx/releases?per_page=30"

force = "fresh" in arg
arg = arg.replace("fresh", "").strip("-") or "ru"
parts = arg.split("-", 1)
lang = "en" if parts[0].startswith("en") else "ru"
want = parts[1] if len(parts) > 1 else ""

def load_remote():
    ctx = ssl._create_unverified_context()
    req = urllib.request.Request(api, headers={
        "Accept": "application/vnd.github.v3+json",
        "User-Agent": "Leostryx-App",
    })
    raw = urllib.request.urlopen(req, timeout=15, context=ctx).read()
    data = json.loads(raw)
    out = []
    for r in data:
        if r.get("draft"):
            continue
        out.append({
            "tag": str(r.get("tag_name") or "").strip(),
            "name": str(r.get("name") or r.get("tag_name") or "").strip(),
            "date": str(r.get("published_at") or "")[:10],
            "body": str(r.get("body") or ""),
            "url": str(r.get("html_url") or ""),
        })
    return [x for x in out if x["tag"]]

def load_cache():
    try:
        with open(cache, "r", encoding="utf-8") as f:
            d = json.load(f)
        if isinstance(d, list) and d:
            return d
    except Exception:
        pass
    return []

# Всегда сначала сеть: описания релизов правятся на GitHub, и кеш
# (в т.ч. от прошлой версии приложения) показывал устаревший текст.
# Кеш — только запасной путь, когда сети нет.
try:
    rels = load_remote()
    try:
        with open(cache, "w", encoding="utf-8") as f:
            json.dump(rels, f, ensure_ascii=False)
    except Exception:
        pass
except Exception as e:
    rels = load_cache()
    if not rels:
        print("@@CLERR " + str(e).replace("\n", " ")[:110])
        sys.exit(0)

MARK = re.compile(r"^[ \t]*<!--\s*(RU|EN)\s*-->[ \t]*$(.*?)^[ \t]*<!--\s*/\1\s*-->[ \t]*$",
                  re.S | re.M | re.I)

def split_lang(body):
    got = {}
    for m in MARK.finditer(body):
        got.setdefault(m.group(1).upper(), m.group(2))
    if got:
        return (got.get("RU") or got.get("EN") or ""), (got.get("EN") or "")
    return body, ""

def plain(md):
    t = md.replace("\r\n", "\n").replace("\r", "\n")
    t = re.sub(r"<!--.*?-->", "", t, flags=re.S)
    t = re.sub(r"^```[A-Za-z0-9_+-]*\s*$", "", t, flags=re.M)
    t = re.sub(r"!\[([^\]]*)\]\([^)]*\)", r"\1", t)
    t = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", t)
    t = re.sub(r"<br\s*/?>", "\n", t, flags=re.I)
    t = re.sub(r"</?[A-Za-z][^>]*>", "", t)
    for a, b in (("&nbsp;", " "), ("&amp;", "&"), ("&lt;", "<"), ("&gt;", ">"), ("&quot;", '"'), ("&#39;", "'")):
        t = t.replace(a, b)
    t = t.replace("**", "").replace("__", "").replace("\u2192", "->")
    out = []
    for line in t.split("\n"):
        st = line.strip()
        if not st:
            if out and out[-1][0] != "E":
                out.append(("E", ""))
            continue
        m = re.match(r"^(#{1,6})\s+(.*)$", st)
        if m:
            out.append(("H", m.group(2).strip().rstrip(":")))
            continue
        m = re.match(r"^[-*+\u2022]\s+(.*)$", st)
        if m:
            out.append(("B", m.group(1).strip()))
            continue
        m = re.match(r"^\d+[.)]\s+(.*)$", st)
        if m:
            out.append(("B", m.group(1).strip()))
            continue
        out.append(("P", st))
    while out and out[-1][0] == "E":
        out.pop()
    return out

def b64(s):
    return base64.b64encode(s.encode("utf-8")).decode("ascii")

# Транспорт: JSON -> gzip -> base64 -> чанки по 6000 символов.
# AgyTools.read() отдаёт только 24 КБ хвоста лога, а сырой текст в base64
# кириллицей занимает ~2.7 байта на символ (v3.1.0 = 37 КБ) и обрезался.
# В gzip даже весь список влезает в несколько килобайт.
CHUNK = 6000
BUDGET = 20000

def pack(objs):
    raw = json.dumps(objs, ensure_ascii=False).encode("utf-8")
    return base64.b64encode(gzip.compress(raw, 6)).decode("ascii")

def emit(items, cap):
    objs = []
    for r in items:
        ru, en = split_lang(r["body"])
        txt = (en if (lang == "en" and en) else ru) or ""
        if lang == "en" and not en:
            txt = ru  # английского ещё нет в этом релизе — показываем что есть
        lines = plain(txt)
        used, kept, cut = 0, [], False
        for kind, val in lines:
            if used + len(val) > cap:
                cut = True
                break
            kept.append([kind, val])
            used += len(val)
        if cut:
            kept.append(["E", ""])
            kept.append(["P", "\u2026"])
        objs.append({"tag": r["tag"], "name": r["name"],
                     "date": r["date"] or "-", "items": kept})
        if len(objs) > 1 and len(pack(objs)) > BUDGET:
            objs.pop()
            break
    enc = pack(objs)
    if not enc:
        print("@@CLERR empty payload")
        return
    n = (len(enc) + CHUNK - 1) // CHUNK
    for i in range(n):
        print("@@CLGZ %d/%d %s" % (i + 1, n, enc[i * CHUNK:(i + 1) * CHUNK]))
    print("@@CLDONE")

if want:
    sel = [r for r in rels if r["tag"].lstrip("vV").lower() == want.lstrip("vV").lower()
           or r["tag"].lower() == want.lower()]
    if not sel:
        print("@@CLERR not found: " + want[:40])
        sys.exit(0)
    emit(sel[:1], 15000)
else:
    emit(rels[:12], 700)
PYCL
}

# ------------------------------------------------------------ power / doze
# Background sessions die when the OS suspends the app's network. On MIUI/HyperOS
# `mDozeAfterScreenOff=true`, so Doze (and its network block) starts the moment
# the screen turns off. Three independent gates decide whether the app may keep
# running; all three are set here, idempotently:
#   1. Doze / battery-optimisation whitelist   (`deviceidle whitelist`)
#   2. App-standby bucket                        (`am set-standby-bucket exempted`)
#   3. Background app-ops                        (`RUN_ANY_IN_BACKGROUND allow`)
# With Shizuku present this needs no user prompt. Without it we report `unknown`
# (never `no`) so the UI does not raise a false "battery optimisation is ON".
op_power() {
    local pkg="${AGY_APPLICATION_ID:-com.agyru.t2}"
    local rish_bin="" cand="" out="" state="unknown" bucket="" doze=""

    for cand in "$(command -v rish 2>/dev/null || true)" \
                "${PREFIX:-}/bin/rish" \
                "${HOME:-}/usr/bin/rish"; do
        if [ -n "$cand" ] && [ -x "$cand" ]; then rish_bin="$cand"; break; fi
    done

    if [ -z "$rish_bin" ]; then
        say "@@power pkg=$pkg whitelisted=unknown reason=no-rish"
        say "@@done"
        return 0
    fi

    # 1) Doze / battery-optimisation whitelist. Match the package name as a
    # substring — the whitelist prints lines like "user,$pkg,10586".
    out="$(timeout 12 "$rish_bin" -c "dumpsys deviceidle whitelist" 2>/dev/null | tr -d '\r')"
    case "$out" in
        *"$pkg"*) state="yes" ;;
        "")       state="unknown" ;;
        *)        state="no" ;;
    esac
    if [ "$state" = "no" ]; then
        timeout 12 "$rish_bin" -c "cmd deviceidle whitelist +$pkg" >/dev/null 2>&1
        out="$(timeout 12 "$rish_bin" -c "dumpsys deviceidle whitelist" 2>/dev/null | tr -d '\r')"
        case "$out" in
            *"$pkg"*) state="yes" ;;
            "")       state="unknown" ;;
            *)        state="no" ;;
        esac
    fi

    # 2) App-standby bucket: 5 == EXEMPTED.
    bucket="$(timeout 8 "$rish_bin" -c "am get-standby-bucket $pkg" 2>/dev/null | tr -dc '0-9' | head -c 3)"
    if [ -n "$bucket" ] && [ "$bucket" != "5" ]; then
        timeout 8 "$rish_bin" -c "am set-standby-bucket $pkg exempted" >/dev/null 2>&1
        bucket="$(timeout 8 "$rish_bin" -c "am get-standby-bucket $pkg" 2>/dev/null | tr -dc '0-9' | head -c 3)"
    fi

    # 3) Background app-ops (best effort; some builds reject the second name).
    timeout 8 "$rish_bin" -c "cmd appops set $pkg RUN_ANY_IN_BACKGROUND allow" >/dev/null 2>&1
    timeout 8 "$rish_bin" -c "cmd appops set $pkg RUN_IN_BACKGROUND allow" >/dev/null 2>&1

    doze="$(timeout 8 "$rish_bin" -c "dumpsys power" 2>/dev/null \
        | grep -m1 mDozeAfterScreenOff \
        | sed -n 's/.*\(mDozeAfterScreenOff=[A-Za-z0-9]*\).*/\1/p' | head -1)"

    say "@@power pkg=$pkg whitelisted=$state bucket=${bucket:-unknown}"
    [ -n "$doze" ] && say "@@power doze=$doze"
    say "@@done"
}

# Read-only recovery probe: only report an interrupted job if no process of the
# same app UID still carries its exact AGY_JOB_DIR. Never kill a process here.
op_jobprobe() {
    AGY_PROBE_ID="$ARG" python3 - <<'PYPROBE'
import os, re
job = os.environ.get("AGY_PROBE_ID", "")
print("@@PROBE_DIR " + os.path.basename(os.environ.get("AGY_JOB_DIR", "").rstrip("/")))
if not re.fullmatch(r"[A-Za-z0-9_.-]{1,128}", job):
    print("@@JOBSTATE unknown"); raise SystemExit
uid = os.getuid(); unknown = False
for pid in os.listdir("/proc"):
    if not pid.isdigit(): continue
    base = "/proc/" + pid
    try:
        if os.stat(base).st_uid != uid: continue
        with open(base + "/stat", "rb") as f:
            stat = f.read().rsplit(b") ", 1)[-1]
        if stat.startswith(b"Z "): continue
        # The Android UI process can be non-dumpable even for its own UID.
        # Only shell/interpreter processes can be the bridge job wrapper.
        with open(base + "/cmdline", "rb") as f:
            argv0 = f.read().split(b"\0", 1)[0]
        executable = os.path.basename(os.fsdecode(argv0))
        if not (executable in ("sh", "bash", "dash", "timeout", "env") or executable.startswith("python")):
            continue
        with open(base + "/environ", "rb") as f:
            env = f.read().split(b"\0")
        for entry in env:
            if entry.startswith(b"AGY_JOB_DIR="):
                name = os.path.basename(os.fsdecode(entry.split(b"=", 1)[1]).rstrip("/"))
                if name == job or name == "job-" + job:
                    print("@@JOBSTATE alive"); raise SystemExit
    except FileNotFoundError:
        continue
    except (PermissionError, OSError):
        if os.path.exists(base): unknown = True
print("@@JOBSTATE " + ("unknown" if unknown else "dead"))
PYPROBE
}

op_project() {
    # Read-only project profile inspector: detects Android/Python/Node.js/etc.,
    # checks missing tools, and reads .agy-toolchain / gradle-wrapper.properties.
    # Never modifies project files or switches toolchains.
    local dir="${ARG:-}"
    export PATH="$RB:$PREFIX/bin:/system/bin"
    if [ -z "$dir" ] || [ "$dir" = "discover" ]; then
        local root d sub
        for root in "/storage/emulated/0/Leostryx Projects" "/storage/emulated/0/Documents" "$HOME/.gemini/antigravity-app/scratch" "$HOME/home"; do
            [ -d "$root" ] || continue
            for d in "$root"/*; do
                [ -d "$d" ] || continue
                if [ -f "$d/.agy-toolchain" ] || [ -f "$d/build.gradle" ] || [ -f "$d/build.gradle.kts" ] || \
                   [ -f "$d/settings.gradle" ] || [ -f "$d/settings.gradle.kts" ] || [ -f "$d/app/AndroidManifest.xml" ] || \
                   [ -f "$d/AndroidManifest.xml" ] || [ -f "$d/package.json" ] || [ -f "$d/pyproject.toml" ] || \
                   [ -f "$d/requirements.txt" ] || [ -f "$d/pubspec.yaml" ] || [ -f "$d/Cargo.toml" ] || \
                   [ -f "$d/go.mod" ] || [ -f "$d/CMakeLists.txt" ]; then
                    say "@@project-candidate $d"
                fi
            done
        done
        say "@@done"
        return 0
    fi

    [ -d "$dir" ] || fail "project directory not found: $dir"
    local resolved
    resolved="$(cd "$dir" 2>/dev/null && pwd)" || resolved="$dir"
    say "@@project-dir $resolved"

    local types="" is_android=0 is_gradle=0 is_node=0 is_py=0 is_flutter=0 is_rust=0 is_go=0 is_cmake=0
    if [ -f "$resolved/build.gradle" ] || [ -f "$resolved/build.gradle.kts" ] || \
       [ -f "$resolved/settings.gradle" ] || [ -f "$resolved/settings.gradle.kts" ] || \
       [ -f "$resolved/gradle/wrapper/gradle-wrapper.properties" ] || [ -f "$resolved/.agy-toolchain" ]; then
        is_android=1; is_gradle=1
    fi
    if [ -f "$resolved/AndroidManifest.xml" ] || [ -f "$resolved/app/AndroidManifest.xml" ] || \
       [ -f "$resolved/app/src/main/AndroidManifest.xml" ]; then
        is_android=1
    fi
    if [ -f "$resolved/package.json" ] || [ -f "$resolved/tsconfig.json" ] || [ -f "$resolved/pnpm-lock.yaml" ]; then
        is_node=1
    fi
    if [ -f "$resolved/pyproject.toml" ] || [ -f "$resolved/requirements.txt" ] || \
       [ -f "$resolved/setup.py" ] || [ -f "$resolved/setup.cfg" ] || [ -f "$resolved/Pipfile" ]; then
        is_py=1
    fi
    [ -f "$resolved/pubspec.yaml" ] && is_flutter=1
    [ -f "$resolved/Cargo.toml" ] && is_rust=1
    [ -f "$resolved/go.mod" ] && is_go=1
    [ -f "$resolved/CMakeLists.txt" ] && is_cmake=1

    [ "$is_android" -eq 1 ] && types="${types:+$types,}android"
    [ "$is_node" -eq 1 ] && types="${types:+$types,}nodejs"
    [ "$is_py" -eq 1 ] && types="${types:+$types,}python"
    [ "$is_flutter" -eq 1 ] && types="${types:+$types,}flutter"
    [ "$is_rust" -eq 1 ] && types="${types:+$types,}rust"
    [ "$is_go" -eq 1 ] && types="${types:+$types,}go"
    [ "$is_cmake" -eq 1 ] && types="${types:+$types,}cmake"
    say "@@project-type ${types:-unknown}"

    local req_seen=" "
    req_emit() { # item_id, ok_flag(0=ok,1=missing), label
        case "$req_seen" in *" $1 "*) return 0 ;; esac
        req_seen="$req_seen$1 "
        if [ "$2" -eq 0 ]; then
            say "@@project-req $1 ok $3"
        else
            say "@@project-req $1 missing $3"
        fi
    }

    if [ "$is_android" -eq 1 ]; then
        if [ -x "$PREFIX/lib/jvm/java-17-openjdk/bin/java" ] || [ -x "$PREFIX/lib/jvm/java-21-openjdk/bin/java" ] || command -v java >/dev/null 2>&1; then
            req_emit openjdk-17 0 "OpenJDK"
        else
            req_emit openjdk-17 1 "OpenJDK"
        fi
        if [ "$is_gradle" -eq 1 ]; then
            command -v gradle >/dev/null 2>&1 && req_emit gradle-auto 0 "Gradle" || req_emit gradle-auto 1 "Gradle"
            if [ -f "$resolved/build.gradle" ] || [ -f "$resolved/build.gradle.kts" ]; then
                if [ -d "$SDK/platforms" ] && [ -n "$(ls -A "$SDK/platforms" 2>/dev/null)" ]; then
                    req_emit "platforms;android-35" 0 "Android SDK"
                else
                    req_emit "platforms;android-35" 1 "Android SDK"
                fi
            fi
        fi
        command -v aapt2 >/dev/null 2>&1 && req_emit aapt2 0 "aapt2" || req_emit aapt2 1 "aapt2"
        command -v zipalign >/dev/null 2>&1 && req_emit aapt 0 "zipalign" || req_emit aapt 1 "zipalign"
        command -v apksigner >/dev/null 2>&1 && req_emit apksigner 0 "apksigner" || req_emit apksigner 1 "apksigner"
    fi
    if [ "$is_node" -eq 1 ]; then
        command -v node >/dev/null 2>&1 && req_emit nodejs-lts 0 "Node.js" || req_emit nodejs-lts 1 "Node.js"
        if [ -f "$resolved/pnpm-lock.yaml" ]; then
            command -v pnpm >/dev/null 2>&1 && req_emit pnpm 0 "pnpm" || req_emit pnpm 1 "pnpm"
        fi
        if [ -f "$resolved/tsconfig.json" ]; then
            command -v tsc >/dev/null 2>&1 && req_emit typescript 0 "TypeScript (tsc)" || req_emit typescript 1 "TypeScript (tsc)"
        fi
    fi
    if [ "$is_py" -eq 1 ]; then
        if command -v python3 >/dev/null 2>&1 || command -v python >/dev/null 2>&1; then
            req_emit python 0 "Python 3"
        else
            req_emit python 1 "Python 3"
        fi
    fi
    if [ "$is_flutter" -eq 1 ]; then
        [ -x "$HOME/flutter_sdk/bin/flutter" ] && req_emit flutter-sdk 0 "Flutter SDK" || req_emit flutter-sdk 1 "Flutter SDK"
    fi
    if [ "$is_rust" -eq 1 ]; then
        command -v rustc >/dev/null 2>&1 && req_emit rust 0 "Rust (rustc)" || req_emit rust 1 "Rust (rustc)"
    fi
    if [ "$is_go" -eq 1 ]; then
        command -v go >/dev/null 2>&1 && req_emit golang 0 "Go" || req_emit golang 1 "Go"
    fi
    if [ "$is_cmake" -eq 1 ]; then
        command -v cmake >/dev/null 2>&1 && req_emit cmake 0 "CMake" || req_emit cmake 1 "CMake"
        command -v clang >/dev/null 2>&1 && req_emit clang 0 "Clang / LLVM" || req_emit clang 1 "Clang / LLVM"
    fi

    # Gradle & AGP pinning (priority: .agy-toolchain -> gradle-wrapper.properties)
    local req_gradle="" gradle_src="-" active_gradle="" gradle_state="none"
    if [ -r "$resolved/.agy-toolchain" ]; then
        req_gradle="$(sed -n 's/^[[:space:]]*gradle[[:space:]]*=[[:space:]]*\([^[:space:]#]*\).*/\1/p' "$resolved/.agy-toolchain" 2>/dev/null | head -n1)"
        [ -n "$req_gradle" ] && gradle_src="toolchain"
    fi
    if [ -z "$req_gradle" ] && [ -r "$resolved/gradle/wrapper/gradle-wrapper.properties" ]; then
        req_gradle="$(sed -n 's|^distributionUrl=.*gradle-\([0-9][0-9.]*\)-.*zip$|\1|p' "$resolved/gradle/wrapper/gradle-wrapper.properties" 2>/dev/null | head -n1)"
        [ -n "$req_gradle" ] && gradle_src="wrapper"
    fi
    if [ -L "$PREFIX/bin/gradle" ]; then
        active_gradle="$(readlink "$PREFIX/bin/gradle" 2>/dev/null | sed -n 's|.*/gradle-\([0-9][0-9.]*\)/bin/gradle$|\1|p')"
    fi
    if [ -n "$req_gradle" ]; then
        if [ "$req_gradle" = "$active_gradle" ]; then
            gradle_state="ok"
        elif [ -x "$GRDIST/gradle-$req_gradle/bin/gradle" ]; then
            gradle_state="cached"
        else
            gradle_state="missing"
        fi
    fi
    say "@@project-gradle ${req_gradle:--} ${active_gradle:--} $gradle_state $gradle_src"

    local req_agp="" active_agp="" agp_state="none"
    if [ -r "$resolved/.agy-toolchain" ]; then
        req_agp="$(sed -n 's/^[[:space:]]*agp[[:space:]]*=[[:space:]]*\([^[:space:]#]*\).*/\1/p' "$resolved/.agy-toolchain" 2>/dev/null | head -n1)"
    fi
    if [ -z "$req_agp" ]; then
        req_agp="$(AGY_PROJECT_DIR="$resolved" agp_pick_auto 2>/dev/null || true)"
        # Only report AGP if the project actually declares one (not global fallback)
        if [ ! -r "$resolved/build.gradle" ] && [ ! -r "$resolved/build.gradle.kts" ] && [ ! -r "$resolved/gradle/libs.versions.toml" ]; then
            req_agp=""
        fi
    fi
    active_agp="$(agp_read_state 2>/dev/null || true)"
    if [ -n "$req_agp" ]; then
        if [ "$req_agp" = "$active_agp" ]; then
            agp_state="ok"
        elif [ -d "$HOME/.gradle/caches/modules-2/files-2.1/com.android.tools.build/gradle/$req_agp" ]; then
            agp_state="cached"
        else
            agp_state="missing"
        fi
    fi
    say "@@project-agp ${req_agp:--} ${active_agp:--} $agp_state"

    case "$resolved" in
        /storage/emulated/0*|/sdcard*)
            say "@@project-note noexec" ;;
    esac
    say "@@done"
}

op_fileline() {
    # Read-only lookup for error-to-editor jump: ARG="<line>|<project_dir>|<raw_path>"
    local raw="${ARG:-}" line proj path resolved=""
    line="${raw%%|*}"
    raw="${raw#*|}"
    proj="${raw%%|*}"
    path="${raw#*|}"
    case "$line" in ''|*[!0-9]*) line=1 ;; esac
    [ "$line" -ge 1 ] 2>/dev/null || line=1
    [ -n "$path" ] || fail "missing file path"

    if [ -f "$path" ]; then
        resolved="$path"
    else
        local clean_rel="${path#./}" base root found=""
        for root in "$proj" "/storage/emulated/0/Leostryx Projects/Leostryx-repo" "/storage/emulated/0/Documents"; do
            [ -n "$root" ] && [ -d "$root" ] || continue
            if [ -f "$root/$clean_rel" ]; then
                resolved="$root/$clean_rel"
                break
            fi
        done
        if [ -z "$resolved" ]; then
            base="$(basename "$clean_rel")"
            for root in "$proj" "/storage/emulated/0/Leostryx Projects/Leostryx-repo"; do
                [ -n "$root" ] && [ -d "$root" ] || continue
                found="$(find "$root" -maxdepth 10 \( -name .git -o -name node_modules -o -name build -o -name dist \) -prune -o -type f -name "$base" -print 2>/dev/null | head -n1)"
                if [ -n "$found" ] && [ -f "$found" ]; then
                    resolved="$found"
                    break
                fi
            done
        fi
    fi

    [ -n "$resolved" ] && [ -f "$resolved" ] || fail "file not found: $path"
    resolved="$(cd "$(dirname "$resolved")" 2>/dev/null && printf '%s/%s' "$(pwd)" "$(basename "$resolved")")" || :
    local total start end
    total="$(wc -l < "$resolved" 2>/dev/null | tr -d ' \n')"
    [ -n "$total" ] || total=0
    start=$((line - 12)); [ "$start" -lt 1 ] && start=1
    end=$((line + 12))
    say "@@file-resolved $resolved"
    say "@@file-line $line"
    say "@@file-total $total"
    awk -v s="$start" -v e="$end" 'NR>=s && NR<=e { printf "@@file-ctx %d %s\n", NR, $0 }' "$resolved" 2>/dev/null || true
    say "@@done"
}

op_bincheck() {
    # Read-only binary compatibility inspector: reads headers only, NEVER executes target.
    local path="${ARG:-}"
    export PATH="$RB:$PREFIX/bin:/system/bin"
    if [ -z "$path" ] || [ "$path" = "discover" ]; then
        python3 - <<'PYDISC'
import os, pathlib
dl = pathlib.Path("/storage/emulated/0/Download")
skip_ext = {".mp4",".mkv",".avi",".mov",".mp3",".wav",".flac",".ogg",".png",".jpg",".jpeg",".webp",".gif",".pdf",".txt",".md",".json",".html",".xml",".novabackup",".docx",".xlsx",".pptx"}
cands = []
if dl.is_dir():
    items = []
    for p in dl.iterdir():
        if not p.is_file() or p.name.startswith("."):
            continue
        if p.suffix.lower() in skip_ext:
            continue
        try:
            items.append((p.stat().st_mtime, str(p)))
        except OSError:
            pass
    items.sort(reverse=True)
    for _, fp in items[:10]:
        cands.append(fp)
for fp in cands:
    print("@@bin-candidate " + fp)
print("@@done")
PYDISC
        return 0
    fi
    [ -f "$path" ] || fail "file not found: $path"
    python3 - "$path" <<'PYBIN'
import os, stat, struct, sys

path = sys.argv[1]
real = os.path.realpath(path)
st = os.stat(real)
has_exec = bool(st.st_mode & 0o111)

# Check mountpoint noexec via /proc/mounts (best match by longest mount prefix)
noexec = real.startswith("/storage/emulated/0") or real.startswith("/sdcard")
try:
    best_len = -1
    with open("/proc/mounts", "r", encoding="utf-8", errors="ignore") as mf:
        for line in mf:
            parts = line.split()
            if len(parts) < 4:
                continue
            mp, opts = parts[1], parts[3].split(",")
            if real == mp or real.startswith(mp.rstrip("/") + "/"):
                if len(mp) > best_len:
                    best_len = len(mp)
                    noexec = "noexec" in opts
except OSError:
    pass

with open(real, "rb") as f:
    head = f.read(4096)

kind = "unknown"
arch = "-"
loader = "-"
verdict = "warn"
reason = "unknown file format"

MACHINES = {
    3: "x86 (32-bit)",
    40: "ARM (32-bit)",
    62: "x86_64",
    183: "ARM64 (aarch64)",
    243: "RISC-V",
}

if head.startswith(b"\x7fELF") and len(head) >= 52:
    ei_class = head[4]  # 1=32-bit, 2=64-bit
    ei_data = head[5]   # 1=LE, 2=BE
    endian = "<" if ei_data == 1 else ">"
    kind = "ELF 64-bit" if ei_class == 2 else "ELF 32-bit"
    e_machine = struct.unpack_from(endian + "H", head, 18)[0]
    arch = MACHINES.get(e_machine, f"ELF machine {e_machine}")

    # Parse program headers to locate PT_INTERP (type == 3)
    interp = ""
    try:
        if ei_class == 2 and len(head) >= 64:
            e_phoff = struct.unpack_from(endian + "Q", head, 32)[0]
            e_phentsize = struct.unpack_from(endian + "H", head, 54)[0]
            e_phnum = struct.unpack_from(endian + "H", head, 56)[0]
            with open(real, "rb") as f:
                f.seek(e_phoff)
                ph_data = f.read(e_phentsize * min(e_phnum, 64))
                for i in range(min(e_phnum, 64)):
                    off = i * e_phentsize
                    if off + 40 > len(ph_data):
                        break
                    p_type = struct.unpack_from(endian + "I", ph_data, off)[0]
                    if p_type == 3:  # PT_INTERP
                        p_offset = struct.unpack_from(endian + "Q", ph_data, off + 8)[0]
                        p_filesz = struct.unpack_from(endian + "Q", ph_data, off + 32)[0]
                        f.seek(p_offset)
                        interp = f.read(min(p_filesz, 256)).split(b"\x00", 1)[0].decode("utf-8", "replace")
                        break
        elif ei_class == 1 and len(head) >= 52:
            e_phoff = struct.unpack_from(endian + "I", head, 28)[0]
            e_phentsize = struct.unpack_from(endian + "H", head, 42)[0]
            e_phnum = struct.unpack_from(endian + "H", head, 44)[0]
            with open(real, "rb") as f:
                f.seek(e_phoff)
                ph_data = f.read(e_phentsize * min(e_phnum, 64))
                for i in range(min(e_phnum, 64)):
                    off = i * e_phentsize
                    if off + 20 > len(ph_data):
                        break
                    p_type = struct.unpack_from(endian + "I", ph_data, off)[0]
                    if p_type == 3:
                        p_offset = struct.unpack_from(endian + "I", ph_data, off + 4)[0]
                        p_filesz = struct.unpack_from(endian + "I", ph_data, off + 16)[0]
                        f.seek(p_offset)
                        interp = f.read(min(p_filesz, 256)).split(b"\x00", 1)[0].decode("utf-8", "replace")
                        break
    except OSError:
        pass

    if not interp:
        loader = "static"
    else:
        loader = interp

    if e_machine != 183:
        verdict = "incompatible"
        reason = f"architecture {arch} does not match ARM64 (aarch64)"
    elif interp and ("ld-linux" in interp or "glibc" in interp or "ld-musl" in interp):
        verdict = "incompatible"
        reason = f"non-Android loader ({interp}); Android requires bionic (/system/bin/linker64) or static"
    elif interp and not interp.startswith("/system/bin/linker"):
        verdict = "incompatible"
        reason = f"unsupported loader ({interp})"
    elif noexec:
        verdict = "warn"
        reason = "ARM64 bionic/static binary, but shared storage is mounted noexec (copy to $HOME or $PREFIX/bin)"
    elif not has_exec:
        verdict = "warn"
        reason = "compatible ARM64 binary, but missing +x permission (chmod +x)"
    else:
        verdict = "ok"
        reason = "compatible ARM64 binary ready to run"
elif head.startswith(b"#!"):
    first = head.splitlines()[0][2:].decode("utf-8", "replace").strip()
    kind = "script"
    arch = "text/script"
    loader = first or "-"
    interp_bin = first.split()[0] if first else ""
    if interp_bin and not os.path.exists(interp_bin):
        verdict = "warn"
        reason = f"shebang interpreter not found ({interp_bin}); run via bash/python or agy-fix-paths"
    elif noexec:
        verdict = "warn"
        reason = "script on noexec storage; invoke explicitly via bash/python"
    else:
        verdict = "ok"
        reason = "script with valid interpreter"
elif head.startswith(b"MZ"):
    kind = "Windows PE"
    arch = "Windows"
    verdict = "incompatible"
    reason = "Windows executable cannot run natively on Android"
elif head.startswith(b"PK\x03\x04"):
    kind = "ZIP/APK archive"
    arch = "archive"
    verdict = "warn"
    reason = "archive file, not a direct native binary"
elif head.startswith(b"dex\n"):
    kind = "Android DEX"
    arch = "Dalvik/ART"
    verdict = "warn"
    reason = "DEX bytecode, not a native executable"

print(f"@@bin-path {real}")
print(f"@@bin-kind {kind}")
print(f"@@bin-arch {arch}")
print(f"@@bin-loader {loader}")
print(f"@@bin-noexec {'yes' if noexec else 'no'}")
print(f"@@bin-exec {'yes' if has_exec else 'no'}")
print(f"@@bin-verdict {verdict} {reason}")
print("@@done")
PYBIN
}

op_fileread() {
    # Read-only file loader for the built-in quick editor (files <= 256 KiB).
    local path="${ARG:-}"
    [ -n "$path" ] || fail "missing file path"
    [ -f "$path" ] || fail "file not found: $path"
    export PATH="$RB:$PREFIX/bin:/system/bin"
    python3 - "$path" <<'PYREAD'
import base64, os, sys
p = os.path.realpath(sys.argv[1])
sz = os.path.getsize(p)
if sz > 262144:
    print(f"@@error file too large for quick editor ({sz} bytes, max 256 KiB)")
    sys.exit(1)
with open(p, "rb") as f:
    raw = f.read()
if b"\x00" in raw[:4096]:
    print("@@error binary file cannot be opened in text editor")
    sys.exit(1)
b64 = base64.b64encode(raw).decode("ascii")
print(f"@@file-resolved {p}")
for i in range(0, len(b64), 4000):
    print("@@file-b64 " + b64[i:i+4000])
print("@@done")
PYREAD
}

op_filesave() {
    # Atomic save for the built-in quick editor: ARG="<path>|<base64>"
    local raw="${ARG:-}" path b64
    path="${raw%%|*}"
    b64="${raw#*|}"
    [ -n "$path" ] && [ "$path" != "$raw" ] || fail "invalid save payload"
    export PATH="$RB:$PREFIX/bin:/system/bin"
    python3 - "$path" "$b64" <<'PYSAVE'
import base64, os, sys, tempfile
p = os.path.realpath(sys.argv[1])
data = base64.b64decode(sys.argv[2])
d = os.path.dirname(p)
fd, tmp = tempfile.mkstemp(prefix=".agy-edit-", dir=d)
try:
    with os.fdopen(fd, "wb") as f:
        f.write(data)
    os.replace(tmp, p)
except Exception:
    try:
        os.unlink(tmp)
    except OSError:
        pass
    raise
print(f"@@file-saved {p} {len(data)}")
print("@@done")
PYSAVE
}

op_filesave_begin() {
    local raw="${ARG:-}" token path
    token="${raw%%|*}"
    path="${raw#*|}"
    case "$token" in ''|*[!A-Za-z0-9_-]*) fail "bad save token" ;; esac
    [ -n "$path" ] && [ "$path" != "$raw" ] || fail "invalid begin payload"
    mkdir -p "$PREFIX/tmp"
    : > "$PREFIX/tmp/.agy-save-$token.b64" || fail "cannot init staging file"
    say "@@file-save-begin $token"
    say "@@done"
}

op_filesave_chunk() {
    local raw="${ARG:-}" token chunk
    token="${raw%%|*}"
    chunk="${raw#*|}"
    case "$token" in ''|*[!A-Za-z0-9_-]*) fail "bad save token" ;; esac
    [ -f "$PREFIX/tmp/.agy-save-$token.b64" ] || fail "missing staging file"
    printf '%s' "$chunk" >> "$PREFIX/tmp/.agy-save-$token.b64" || fail "chunk append failed"
    say "@@done"
}

op_filesave_commit() {
    local raw="${ARG:-}" token path stage
    token="${raw%%|*}"
    path="${raw#*|}"
    case "$token" in ''|*[!A-Za-z0-9_-]*) fail "bad save token" ;; esac
    [ -n "$path" ] && [ "$path" != "$raw" ] || fail "invalid commit payload"
    stage="$PREFIX/tmp/.agy-save-$token.b64"
    [ -f "$stage" ] || fail "missing staging file"
    export PATH="$RB:$PREFIX/bin:/system/bin"
    python3 - "$path" "$stage" <<'PYSAVEC'
import base64, os, sys, tempfile
p = os.path.realpath(sys.argv[1])
stage = sys.argv[2]
try:
    with open(stage, "rb") as sf:
        data = base64.b64decode(sf.read())
    d = os.path.dirname(p)
    fd, tmp = tempfile.mkstemp(prefix=".agy-edit-", dir=d)
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(data)
        os.replace(tmp, p)
    except Exception:
        try: os.unlink(tmp)
        except OSError: pass
        raise
    print(f"@@file-saved {p} {len(data)}")
    print("@@done")
finally:
    try: os.unlink(stage)
    except OSError: pass
PYSAVEC
}

op_cleanws() {
    # Safe workspace cache scanner & cleaner: ARG="scan" (default, read-only) or "run" (clean).
    # Never touches installed packages ($PREFIX/bin, $PREFIX/lib), SDK/NDK, Gradle/AGP caches,
    # user projects, or app settings.
    local mode="${ARG:-scan}"
    case "$mode" in
        scan|run) ;;
        *) mode="scan" ;;
    esac
    export PATH="$RB:$PREFIX/bin:/system/bin"
    python3 - "$mode" "${AGY_CLEANWS_HOME:-$HOME}" "${AGY_CLEANWS_PREFIX:-$PREFIX}" "${JOB_DIR:-}" <<'PYCLEAN'
import os, shutil, sys, time

mode, home, prefix, cur_job = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
cur_job_real = os.path.realpath(cur_job) if cur_job else ""

def safe_stat_size(path):
    try:
        st = os.lstat(path)
        return st.st_size if not os.path.isdir(path) else 0
    except OSError:
        return 0

def dir_stats(path):
    total = 0
    count = 0
    if not os.path.exists(path):
        return 0, 0
    if os.path.isfile(path) or os.path.islink(path):
        return safe_stat_size(path), 1
    for root, dirs, files in os.walk(path, followlinks=False):
        for fn in files:
            fp = os.path.join(root, fn)
            total += safe_stat_size(fp)
            count += 1
    return total, count

def clear_dir_contents(path):
    if not os.path.isdir(path):
        return
    for name in os.listdir(path):
        fp = os.path.join(path, name)
        try:
            if os.path.islink(fp) or os.path.isfile(fp):
                os.unlink(fp)
            elif os.path.isdir(fp):
                shutil.rmtree(fp, ignore_errors=True)
        except OSError:
            pass

def list_old_jobs():
    base = os.path.join(home, "agy-tools")
    out = []
    if not os.path.isdir(base):
        return out
    now = time.time()
    for name in os.listdir(base):
        if not name.startswith("job-"):
            continue
        fp = os.path.join(base, name)
        if not os.path.isdir(fp):
            continue
        if cur_job_real and os.path.realpath(fp) == cur_job_real:
            continue
        # Skip jobs modified in the last 10 seconds (likely currently running)
        try:
            if (now - os.path.getmtime(fp)) < 10:
                continue
        except OSError:
            continue
        out.append(fp)
    return out

def list_pkg_archives():
    out = []
    for base in (os.path.join(prefix, "var", "cache", "apt", "archives"),
                 os.path.join(prefix, "var", "cache", "pkg")):
        if not os.path.isdir(base):
            continue
        for name in os.listdir(base):
            if name.endswith(".deb") or name.endswith(".tmp"):
                fp = os.path.join(base, name)
                if os.path.isfile(fp):
                    out.append(fp)
    return out

def measure():
    cats = []
    # 1. npm cache
    b, c = 0, 0
    for p in (os.path.join(home, ".npm", "_cacache"),
              os.path.join(home, ".npm", "_logs"),
              os.path.join(home, ".npm", "_npx")):
        sb, sc = dir_stats(p); b += sb; c += sc
    cats.append(("npm", b, c))

    # 2. pip & jadx cache
    b, c = 0, 0
    for p in (os.path.join(home, ".cache", "pip"),
              os.path.join(home, ".cache", "jadx")):
        sb, sc = dir_stats(p); b += sb; c += sc
    cats.append(("pip", b, c))

    # 3. temp dirs
    b, c = 0, 0
    for p in (os.path.join(home, "tmp"),
              os.path.join(home, "cache"),
              os.path.join(home, ".gemini", "tmp"),
              os.path.join(home, ".gemini", "antigravity-app", "brain", "tempmediaStorage"),
              os.path.join(prefix, "tmp")):
        sb, sc = dir_stats(p); b += sb; c += sc
    cats.append(("tmp", b, c))

    # 4. old tool job logs
    b, c = 0, 0
    jobs = list_old_jobs()
    for p in jobs:
        sb, sc = dir_stats(p); b += sb; c += 1
    cats.append(("jobs", b, c))

    # 5. downloaded .deb archives
    b, c = 0, 0
    debs = list_pkg_archives()
    for p in debs:
        b += safe_stat_size(p); c += 1
    cats.append(("pkg", b, c))

    return cats

before = measure()
before_total = sum(x[1] for x in before)

if mode == "run":
    for p in (os.path.join(home, ".npm", "_cacache"),
              os.path.join(home, ".npm", "_logs"),
              os.path.join(home, ".npm", "_npx"),
              os.path.join(home, ".cache", "pip"),
              os.path.join(home, ".cache", "jadx"),
              os.path.join(home, "tmp"),
              os.path.join(home, "cache"),
              os.path.join(home, ".gemini", "tmp"),
              os.path.join(home, ".gemini", "antigravity-app", "brain", "tempmediaStorage"),
              os.path.join(prefix, "tmp")):
        clear_dir_contents(p)
    for p in list_old_jobs():
        shutil.rmtree(p, ignore_errors=True)
    for p in list_pkg_archives():
        try:
            os.unlink(p)
        except OSError:
            pass
    after = measure()
    after_total = sum(x[1] for x in after)
    freed = max(0, before_total - after_total)
    print(f"@@cleanws-freed {freed}")
    for cid, b, c in after:
        print(f"@@cleanws-item {cid} {b} {c}")
    print(f"@@cleanws-total {after_total}")
else:
    for cid, b, c in before:
        print(f"@@cleanws-item {cid} {b} {c}")
    print(f"@@cleanws-total {before_total}")
print("@@done")
PYCLEAN
}

op_apkresolve() {
    # Resolve an APK filename or relative/absolute path to an existing file on disk.
    # ARG="<project_hint>|<raw_path>"
    local raw="${ARG:-}" proj target
    proj="${raw%%|*}"
    target="${raw#*|}"
    if [ "$proj" = "$raw" ]; then
        proj=""
        target="$raw"
    fi
    [ -n "$target" ] || fail "missing apk path"
    export PATH="$RB:$PREFIX/bin:/system/bin"
    python3 - "$proj" "$target" <<'PYAPK'
import os, sys

proj, raw = sys.argv[1].strip(), sys.argv[2].strip()
raw = raw.replace("file://", "")
if raw.startswith("/sdcard"):
    raw = "/storage/emulated/0" + raw[7:]

def hit(p):
    if p and os.path.isfile(p):
        rp = os.path.realpath(p)
        print(f"@@apk-resolved {rp}")
        print("@@done")
        sys.exit(0)

hit(raw)

rel = raw.lstrip("./")
base = os.path.basename(raw)
roots = []
if proj and os.path.isdir(proj):
    roots.append(proj)
    roots.append(os.path.dirname(proj))
roots.extend([
    "/storage/emulated/0/Leostryx Projects",
    "/storage/emulated/0/Leostryx Projects/Leostryx-repo/dist/signed",
    "/storage/emulated/0/Leostryx Projects/Leostryx-repo",
    "/storage/emulated/0/Download",
    "/storage/emulated/0/Documents",
    "/storage/emulated/0"
])

seen = set()
for r in roots:
    if not r or r in seen or not os.path.isdir(r):
        continue
    seen.add(r)
    hit(os.path.join(r, rel))
    hit(os.path.join(r, base))
    hit(os.path.join(r, "dist", "signed", base))

# Shallow search (max depth 3) inside primary roots by basename
for r in [p for p in roots[:5] if p and os.path.isdir(p)]:
    base_depth = r.rstrip("/").count("/")
    for cur, dirs, files in os.walk(r):
        if cur.rstrip("/").count("/") - base_depth >= 3:
            dirs[:] = []
        dirs[:] = [d for d in dirs if not d.startswith(".") and d not in ("node_modules", "build", ".gradle")]
        if base in files:
            hit(os.path.join(cur, base))

print(f"@@error APK not found: {raw}")
sys.exit(1)
PYAPK
}

op_fileresolve() {
    # Resolve a picked large file (>= 20 MB) by exact basename + size across common Android folders.
    # ARG="<project_hint>|<filename>|<size_bytes>"
    local raw="${ARG:-}"
    export PATH="$RB:$PREFIX/bin:/system/bin"
    python3 - "$raw" "$HOME" <<'PYFR'
import os, sys

raw, home = sys.argv[1], sys.argv[2]
parts = raw.split("|")
proj = parts[0].strip() if len(parts) > 0 else ""
fname = os.path.basename(parts[1].strip()) if len(parts) > 1 else ""
want_size = int(parts[2]) if len(parts) > 2 and parts[2].strip().isdigit() else -1
if not fname:
    print("@@error missing filename")
    sys.exit(1)

roots = []
if proj and os.path.isdir(proj):
    roots.append(proj)
roots.extend([
    "/storage/emulated/0/Download",
    "/storage/emulated/0/Documents",
    "/storage/emulated/0/Leostryx Projects",
    "/storage/emulated/0/DCIM",
    "/storage/emulated/0/Pictures",
    "/storage/emulated/0/Movies",
    "/storage/emulated/0/Telegram",
    "/storage/emulated/0",
    home,
])

seen = set()
fallback = ""
for r in roots:
    if not r or not os.path.isdir(r):
        continue
    rp = os.path.realpath(r)
    if rp in seen:
        continue
    seen.add(rp)
    base_depth = rp.rstrip("/").count("/")
    max_depth = 2 if rp == "/storage/emulated/0" else 4
    for cur, dirs, files in os.walk(rp, followlinks=False):
        depth = cur.rstrip("/").count("/") - base_depth
        if depth >= max_depth:
            dirs[:] = []
        dirs[:] = [d for d in dirs if not d.startswith(".") and d not in ("Android", "node_modules", ".gradle", "build")]
        if fname in files:
            cand = os.path.join(cur, fname)
            try:
                sz = os.path.getsize(cand)
            except OSError:
                continue
            if want_size < 0 or sz == want_size:
                print(f"@@file-resolved {os.path.realpath(cand)}")
                print("@@done")
                sys.exit(0)
            if not fallback:
                fallback = os.path.realpath(cand)

if fallback:
    print(f"@@file-resolved {fallback}")
    print("@@done")
    sys.exit(0)
print(f"@@error not found: {fname}")
sys.exit(1)
PYFR
}

op_openfile() {
    # Open a file in a matching Android app via ACTION_VIEW + MIME type (not its parent folder).
    # ARG="<project_hint>|<path>"
    local raw="${ARG:-}"
    export PATH="$RB:$PREFIX/bin:/system/bin"
    python3 - "$raw" "$HOME" <<'PYOF'
import mimetypes, os, shlex, shutil, subprocess, sys, urllib.parse

raw, home = sys.argv[1], sys.argv[2]
parts = raw.split("|", 1)
proj = parts[0].strip() if len(parts) > 1 else ""
target = (parts[1] if len(parts) > 1 else parts[0]).strip()
if not target:
    print("@@error empty path")
    sys.exit(1)

if target.startswith("/sdcard/"):
    target = "/storage/emulated/0/" + target[8:]
elif target == "/sdcard":
    target = "/storage/emulated/0"

p = target
if not os.path.exists(p):
    rel_try = target.lstrip("/")
    search_roots = []
    if proj and os.path.isdir(proj):
        search_roots.append(proj)
    search_roots.extend([
        "/storage/emulated/0/Leostryx Projects/Leostryx-repo",
        "/storage/emulated/0/Documents",
        "/storage/emulated/0/Download",
        "/storage/emulated/0",
        home,
    ])
    for root in search_roots:
        cand = os.path.join(root, rel_try)
        if os.path.exists(cand):
            p = cand
            break

if not os.path.exists(p):
    print(f"@@error not found: {target}")
    sys.exit(1)

p = os.path.realpath(p)
if p.startswith("/storage/emulated/0/"):
    rel = p[20:]
elif p == "/storage/emulated/0":
    rel = ""
else:
    print("@@error sandbox file: open in built-in editor")
    sys.exit(2)

EXT_MIME = {
    ".apk": "application/vnd.android.package-archive",
    ".pdf": "application/pdf",
    ".zip": "application/zip",
    ".7z": "application/x-7z-compressed",
    ".tar": "application/x-tar",
    ".gz": "application/gzip",
    ".tgz": "application/gzip",
    ".rar": "application/vnd.rar",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".svg": "image/svg+xml",
    ".mp4": "video/mp4",
    ".mkv": "video/x-matroska",
    ".webm": "video/webm",
    ".mov": "video/quicktime",
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".ogg": "audio/ogg",
    ".m4a": "audio/mp4",
    ".flac": "audio/flac",
    ".doc": "application/msword",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".xls": "application/vnd.ms-excel",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".ppt": "application/vnd.ms-powerpoint",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ".epub": "application/epub+zip",
    ".fb2": "application/x-fictionbook+xml",
    ".md": "text/plain",
    ".txt": "text/plain",
    ".log": "text/plain",
    ".json": "text/plain",
    ".xml": "text/plain",
    ".html": "text/html",
    ".htm": "text/html",
    ".css": "text/plain",
    ".js": "text/plain",
    ".mjs": "text/plain",
    ".ts": "text/plain",
    ".tsx": "text/plain",
    ".py": "text/plain",
    ".sh": "text/plain",
    ".kt": "text/plain",
    ".kts": "text/plain",
    ".java": "text/plain",
    ".gradle": "text/plain",
    ".yaml": "text/plain",
    ".yml": "text/plain",
    ".toml": "text/plain",
    ".ini": "text/plain",
    ".csv": "text/csv",
    ".sql": "text/plain",
    ".c": "text/plain",
    ".cpp": "text/plain",
    ".h": "text/plain",
    ".rs": "text/plain",
    ".go": "text/plain",
    ".smali": "text/plain",
}

if os.path.isdir(p):
    mt = "vnd.android.document/directory"
    flags = "0x10000000"
else:
    ext = os.path.splitext(p)[1].lower()
    mt = EXT_MIME.get(ext) or mimetypes.guess_type(p)[0] or "*/*"
    flags = "0x10000001"

doc_id = "primary:" + rel if rel else "primary:"
uri = "content://com.android.externalstorage.documents/document/" + urllib.parse.quote(doc_id, safe="")
am_cmd = (
    "am start -a android.intent.action.VIEW "
    + "-d " + shlex.quote(uri) + " "
    + "-t " + shlex.quote(mt) + " "
    + "-f " + flags
)

rish_bin = shutil.which("rish")
if not rish_bin:
    print("@@error rish not found")
    sys.exit(1)

try:
    res = subprocess.run([rish_bin, "-c", am_cmd], capture_output=True, text=True, timeout=8)
    out = ((res.stdout or "") + "\n" + (res.stderr or "")).strip()
    if res.returncode != 0 or "Error:" in out or "not running" in out.lower():
        print("@@error " + (out.splitlines()[0] if out else f"exit {res.returncode}"))
        sys.exit(1)
    print(f"@@file-opened {p} ({mt})")
    print("@@done")
    sys.exit(0)
except Exception as e:
    print(f"@@error {e}")
    sys.exit(1)
PYOF
}

op_filelist() {
    # List directory entries for the built-in code editor file picker.
    # ARG="<dir_path>" (optional; defaults to /storage/emulated/0/Leostryx Projects or /storage/emulated/0)
    local dir="${ARG:-}"
    export PATH="$RB:$PREFIX/bin:/system/bin"
    python3 - "$dir" "$HOME" <<'PYFL'
import os, sys

raw, home = sys.argv[1].strip(), sys.argv[2]
candidates = [
    raw,
    "/storage/emulated/0/Leostryx Projects",
    "/storage/emulated/0/Documents",
    "/storage/emulated/0",
    home
]
target = ""
for c in candidates:
    if c and os.path.isdir(c):
        target = os.path.realpath(c)
        break
if not target:
    print("@@error Directory not found")
    sys.exit(1)

print(f"@@fl-dir {target}")
parent = os.path.dirname(target)
if parent and parent != target and (parent.startswith("/storage/emulated/0") or parent.startswith(home)):
    print(f"@@fl-parent {parent}")

dirs, files = [], []
try:
    for name in os.listdir(target):
        if name in (".git", "node_modules", ".gradle", "__pycache__"):
            continue
        fp = os.path.join(target, name)
        try:
            if os.path.isdir(fp):
                dirs.append(name)
            elif os.path.isfile(fp):
                files.append((name, os.path.getsize(fp)))
        except OSError:
            pass
except OSError as e:
    print(f"@@error {e}")
    sys.exit(1)

for d in sorted(dirs, key=lambda x: x.lower()):
    print(f"@@fl-entry d 0 {d}")
for fn, sz in sorted(files, key=lambda x: x[0].lower()):
    print(f"@@fl-entry f {sz} {fn}")
print("@@done")
PYFL
}

op_exportfile() {
    # Resolve a file (absolute path, relative path or bare filename) and, when
    # needed, export a copy to Download/Leostryx/ so the file manager, the APK
    # installer and external apps can reach it (sandbox files under
    # /data/user/0/... are invisible to them).
    # ARG="<project_hint>|<path_or_name>|<mode>"
    #   mode=resolve  -> @@file-resolved <external path> (copy only if sandbox)
    #   mode=download -> @@file-exported <Download/Leostryx/...> (always copy)
    # Search roots for a bare name: project, project parent, HOME (incl.
    # brain/), Leostryx Projects, Download, Documents, /storage/emulated/0.
    local raw="${ARG:-}"
    export PATH="$RB:$PREFIX/bin:/system/bin"
    python3 - "$raw" "$HOME" <<'PYEF'
import os, shutil, sys

raw, home = sys.argv[1], sys.argv[2]
parts = raw.split("|")
proj = parts[0].strip() if len(parts) > 0 else ""
target = parts[1].strip() if len(parts) > 1 else ""
mode = parts[2].strip() if len(parts) > 2 else "resolve"
if not target:
    print("@@error missing file path")
    sys.exit(1)

target = target.replace("file://", "")
if target.startswith("/sdcard/"):
    target = "/storage/emulated/0/" + target[8:]
elif target == "/sdcard":
    target = "/storage/emulated/0"

EXT = "/storage/emulated/0"
DEST_DIR = EXT + "/Download/Leostryx"

roots = []
if proj and os.path.isdir(proj):
    roots.append(proj)
    roots.append(os.path.dirname(proj.rstrip("/")))
roots.extend([
    home,
    os.path.join(home, "brain"),
    EXT + "/Leostryx Projects",
    EXT + "/Download",
    EXT + "/Documents",
    EXT,
])

def find():
    if os.path.isfile(target):
        return os.path.realpath(target)
    rel = target.lstrip("./")
    base = os.path.basename(target)
    seen = set()
    for r in roots:
        if not r or r in seen or not os.path.isdir(r):
            continue
        seen.add(r)
        for cand in (os.path.join(r, rel), os.path.join(r, base)):
            if os.path.isfile(cand):
                return os.path.realpath(cand)
    # Walk by basename; newest match wins (agent usually means the fresh file).
    hits = []
    seen = set()
    for r in roots:
        if not r or not os.path.isdir(r):
            continue
        rp = os.path.realpath(r)
        if rp in seen:
            continue
        seen.add(rp)
        max_depth = 2 if rp == EXT else 5
        base_depth = rp.rstrip("/").count("/")
        for cur, dirs, files in os.walk(rp, followlinks=False):
            if cur.rstrip("/").count("/") - base_depth >= max_depth:
                dirs[:] = []
            dirs[:] = [d for d in dirs if d not in
                       ("Android", "node_modules", ".gradle", "build", ".git", "__pycache__")]
            if base in files:
                cand = os.path.join(cur, base)
                try:
                    hits.append((os.path.getmtime(cand), os.path.realpath(cand)))
                except OSError:
                    pass
    if hits:
        hits.sort(reverse=True)
        return hits[0][1]
    return ""

src = find()
if not src:
    print(f"@@error file not found: {target}")
    sys.exit(1)

if mode != "download" and (src == EXT or src.startswith(EXT + "/")):
    print(f"@@file-resolved {src}")
    print("@@done")
    sys.exit(0)

try:
    os.makedirs(DEST_DIR, exist_ok=True)
except OSError as e:
    print(f"@@error cannot create {DEST_DIR}: {e}")
    sys.exit(1)

if os.path.dirname(src) == DEST_DIR:
    print(f"@@file-exported {src}")
    print("@@done")
    sys.exit(0)

name = os.path.basename(src)
stem, ext = os.path.splitext(name)
dest = os.path.join(DEST_DIR, name)
n = 1
while os.path.exists(dest):
    try:
        if os.path.getsize(dest) == os.path.getsize(src):
            print(f"@@file-exported {dest}")
            print("@@done")
            sys.exit(0)
    except OSError:
        pass
    dest = os.path.join(DEST_DIR, f"{stem} ({n}){ext}")
    n += 1

try:
    shutil.copy2(src, dest)
except OSError as e:
    print(f"@@error export failed: {e}")
    sys.exit(1)
print(f"@@file-exported {dest}")
print("@@done")
PYEF
}


# ------------------------------------------------------------ plugininstall / plugincatalog
# Downloads and installs official/partner Antigravity marketplace plugins
# directly from Google's public gstatic marketplace.json into ~/.gemini/config/plugins/
# so plugins work identically in both Gemini and custom providers modes.
op_plugininstall() {
    local target="${ARG:-}"
    [ -n "$target" ] || { say "@@plugin-err missing plugin id"; fail "missing plugin id"; }
    python3 - "$HOME" "$target" <<'PYPLUG'
import hashlib, io, json, os, pathlib, shutil, ssl, sys, time, urllib.request, zipfile

home = pathlib.Path(sys.argv[1])
raw_arg = sys.argv[2].strip()
EXCLUDED_PLUGINS = {
    "human-robot-interaction", "robotics-hardware-design", "robotics-overview",
    "robotics-planning-and-control", "robotics-simulation",
    "cad", "unity", "obsidian", "atlassian-twg-cli", "structural-biology",
}
targets = [t.strip() for t in raw_arg.split(",") if t.strip() and t.strip().rstrip("/").split("/")[-1].lower() not in EXCLUDED_PLUGINS]
if not targets:
    print("@@plugin-err no eligible plugins requested", flush=True)
    sys.exit(1)
cache_dir = home / ".cache" / "agy-marketplace"
cache_dir.mkdir(parents=True, exist_ok=True)
plugins_dir = home / ".gemini" / "config" / "plugins"
plugins_dir.mkdir(parents=True, exist_ok=True)

SOURCES = [
    ("antigravity-plugins-official", "https://www.gstatic.com/antigravity/plugins/marketplace.json"),
    ("antigravity-plugins-partners", "https://www.gstatic.com/antigravity/plugins-partners/marketplace.json"),
]

def make_ssl_ctx():
    cert = os.environ.get("SSL_CERT_FILE")
    for cand in [cert, str(home / "runtime/certs/ca-certificates.crt"), str(home / "usr/etc/tls/cert.pem")]:
        if cand and os.path.isfile(cand):
            return ssl.create_default_context(cafile=cand)
    return ssl.create_default_context()

ctx = make_ssl_ctx()

def fetch_bytes(url, timeout=45):
    req = urllib.request.Request(url, headers={"User-Agent": "Antigravity/2.41.2"})
    with urllib.request.urlopen(req, timeout=timeout, context=ctx) as r:
        return r.read()

def load_catalog():
    index = {}
    by_short = {}
    for mkt, url in SOURCES:
        cfile = cache_dir / f"{mkt}.json"
        data = None
        if cfile.is_file() and (time.time() - cfile.stat().st_mtime) < 21600:
            try:
                data = json.loads(cfile.read_text("utf-8"))
            except Exception:
                data = None
        if data is None:
            try:
                raw = fetch_bytes(url, timeout=25)
                data = json.loads(raw.decode("utf-8"))
                cfile.write_bytes(raw)
            except Exception as e:
                if cfile.is_file():
                    data = json.loads(cfile.read_text("utf-8"))
                else:
                    raise RuntimeError(f"Failed to fetch {mkt}: {e}")
        for p in data.get("plugins", []):
            name = p.get("name", "")
            if not name:
                continue
            full_id = f"{mkt}/plugin/{name}"
            entry = (mkt, full_id, p)
            index[full_id] = entry
            if name not in by_short:
                by_short[name] = entry
    return index, by_short

def safe_extract_zip(zbytes, dest_dir):
    with zipfile.ZipFile(io.BytesIO(zbytes)) as zf:
        names = [n for n in zf.namelist() if n and not n.startswith("__MACOSX/")]
        top_parts = set(n.split("/", 1)[0] for n in names if "/" in n or n.endswith("/"))
        root_files = [n for n in names if "/" not in n and not n.endswith("/")]
        strip_prefix = ""
        if len(top_parts) == 1 and not root_files:
            only = next(iter(top_parts))
            if all(n == only + "/" or n.startswith(only + "/") for n in names):
                strip_prefix = only + "/"
        tmp_dir = dest_dir.parent / (".install-tmp-" + dest_dir.name + "-" + str(os.getpid()))
        if tmp_dir.exists():
            shutil.rmtree(tmp_dir, ignore_errors=True)
        tmp_dir.mkdir(parents=True, exist_ok=True)
        extracted_bytes = 0
        try:
            for info in zf.infolist():
                nm = info.filename
                if not nm or nm.startswith("__MACOSX/"):
                    continue
                if strip_prefix and nm.startswith(strip_prefix):
                    nm = nm[len(strip_prefix):]
                if not nm:
                    continue
                norm = os.path.normpath(nm)
                if norm in (".", "") or norm.startswith("..") or os.path.isabs(norm):
                    continue
                if (info.external_attr >> 16) & 0o170000 == 0o120000:
                    continue
                extracted_bytes += info.file_size
                if extracted_bytes > 250 * 1024 * 1024:
                    raise RuntimeError("Plugin archive exceeds 250 MB uncompressed limit")
                out_path = tmp_dir / norm
                if info.is_dir() or nm.endswith("/"):
                    out_path.mkdir(parents=True, exist_ok=True)
                else:
                    out_path.parent.mkdir(parents=True, exist_ok=True)
                    with zf.open(info, "r") as src, open(out_path, "wb") as dst:
                        shutil.copyfileobj(src, dst)
                    mode = (info.external_attr >> 16) & 0o111
                    if mode:
                        os.chmod(out_path, 0o644 | mode)
            if dest_dir.exists():
                shutil.rmtree(dest_dir, ignore_errors=True)
            shutil.move(str(tmp_dir), str(dest_dir))
        finally:
            if tmp_dir.exists():
                shutil.rmtree(tmp_dir, ignore_errors=True)

try:
    index, by_short = load_catalog()
    installed_dirs = []
    for tid in targets:
        rec = index.get(tid) or by_short.get(tid.split("/")[-1])
        if not rec:
            raise RuntimeError(f"Plugin not found in marketplace: {tid}")
        mkt, full_id, p = rec
        name = str(p.get("name", ""))
        if not name or "/" in name or "\\" in name or name in (".", "..") or not all(c.isalnum() or c in "._-" for c in name):
            raise RuntimeError(f"Unsafe plugin name: {name}")
        src = p.get("source") or {}
        url = src.get("url")
        if not url:
            raise RuntimeError(f"Plugin {name} has no downloadable archive URL")
        print(f"Downloading {name} from {url} ...", flush=True)
        zbytes = fetch_bytes(url, timeout=60)
        want_sha = (src.get("sha256") or "").strip().lower()
        if want_sha:
            got_sha = hashlib.sha256(zbytes).hexdigest().lower()
            if got_sha != want_sha:
                raise RuntimeError(f"SHA-256 mismatch for {name}: got {got_sha[:12]}, want {want_sha[:12]}")
        dest_dir = plugins_dir / name
        safe_extract_zip(zbytes, dest_dir)
        root_pj = dest_dir / "plugin.json"
        if not root_pj.is_file():
            meta_obj = {
                "name": p.get("displayName") or name,
                "description": p.get("description") or "",
                "version": p.get("version") or "1.0.0",
            }
            root_pj.write_text(json.dumps(meta_obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        (dest_dir / ".agy-installed-from.json").write_text(json.dumps({
            "id": full_id,
            "marketplace": mkt,
            "name": name,
            "version": p.get("version") or "",
            "installedAt": int(time.time()),
        }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        installed_dirs.append(str(dest_dir))
        print(f"Installed {name} -> {dest_dir}", flush=True)
    res = {
        "success": True,
        "installDir": installed_dirs[0] if installed_dirs else "",
        "memberInstallDirs": installed_dirs,
    }
    print("@@plugin-ok " + json.dumps(res, ensure_ascii=False), flush=True)
except Exception as e:
    print("@@plugin-err " + str(e), flush=True)
    sys.exit(1)
PYPLUG
}

op_debuginfo() {
    python3 - "$HOME" "$PREFIX" <<'PYDBG'
import hashlib, json, os, pathlib, shutil, subprocess, sys
home = pathlib.Path(sys.argv[1])
prefix = pathlib.Path(sys.argv[2])
def run_one(cmd):
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=3)
        return r.stdout.strip() if r.returncode == 0 else ""
    except Exception:
        return ""
core_bin = home / "runtime" / "bin" / "liblanguage_server.so"
core_sha16 = ""
manifest_ver = ""
mf = home / "runtime" / "manifest.json"
if mf.is_file():
    try:
        md = json.loads(mf.read_text("utf-8"))
        manifest_ver = str(md.get("version") or md.get("build") or "")
        s = str(md.get("sha256") or "")
        if s:
            core_sha16 = s[:16]
    except Exception:
        pass
if not core_sha16 and core_bin.is_file():
    try:
        h = hashlib.sha256()
        with open(core_bin, "rb") as f:
            for chunk in iter(lambda: f.read(1048576), b""):
                h.update(chunk)
        core_sha16 = h.hexdigest()[:16]
    except Exception:
        pass
gradle_active = ""
glink = prefix / "bin" / "gradle"
if glink.exists():
    gradle_active = os.path.basename(os.path.dirname(os.path.dirname(os.path.realpath(glink))))
agp_active = ""
agpf = home / ".gemini" / "config" / "agy-agp.state"
if agpf.is_file():
    try: agp_active = agpf.read_text("utf-8").strip()
    except Exception: pass
pdir = home / ".gemini" / "config" / "plugins"
plugins_cnt = 0
if pdir.is_dir():
    try: plugins_cnt = sum(1 for x in pdir.iterdir() if x.is_dir() and not x.name.startswith("."))
    except Exception: pass
free_mb = 0
try: free_mb = int(shutil.disk_usage(str(home)).free / (1024 * 1024))
except Exception: pass
info = {
    "appVersion": "3.2.9",
    "androidRelease": run_one(["getprop", "ro.build.version.release"]),
    "abi": run_one(["uname", "-m"]),
    "coreSha16": core_sha16,
    "manifestVersion": manifest_ver,
    "gradleActive": gradle_active,
    "agpActive": agp_active,
    "pluginsInstalledCount": plugins_cnt,
    "freeSpaceMb": free_mb,
}
print("@@debuginfo " + json.dumps(info, ensure_ascii=False))
print("@@done")
PYDBG
}

op_plugincatalog() {
    python3 - "$HOME" <<'PYCAT'
import json, os, pathlib, ssl, sys, urllib.request
home = pathlib.Path(sys.argv[1])
cache_dir = home / ".cache" / "agy-marketplace"
cache_dir.mkdir(parents=True, exist_ok=True)
cert = os.environ.get("SSL_CERT_FILE")
ctx = None
for cand in [cert, str(home / "runtime/certs/ca-certificates.crt"), str(home / "usr/etc/tls/cert.pem")]:
    if cand and os.path.isfile(cand):
        ctx = ssl.create_default_context(cafile=cand)
        break
if ctx is None:
    ctx = ssl.create_default_context()
total = 0
for mkt, url in [
    ("antigravity-plugins-official", "https://www.gstatic.com/antigravity/plugins/marketplace.json"),
    ("antigravity-plugins-partners", "https://www.gstatic.com/antigravity/plugins-partners/marketplace.json"),
]:
    req = urllib.request.Request(url, headers={"User-Agent": "Antigravity/2.41.2"})
    with urllib.request.urlopen(req, timeout=20, context=ctx) as r:
        raw = r.read()
    d = json.loads(raw.decode("utf-8"))
    tmp_cat = cache_dir / f".{mkt}.json.{os.getpid()}.tmp"
    tmp_cat.write_bytes(raw)
    os.replace(tmp_cat, cache_dir / f"{mkt}.json")
    total += len(d.get("plugins", []))
print(f"@@plugincatalog-ok {total}")
PYCAT
}


op_cmake3221() {
    local ver="3.22.1"
    local dst="$SDK/cmake/$ver"
    local kw="$SDK/cmake/$ver-kitware"
    local url="https://github.com/Kitware/CMake/releases/download/v$ver/cmake-$ver-linux-aarch64.tar.gz"
    local tgz="$PREFIX/tmp/cmake-$ver-linux-aarch64.tar.gz"
    local loader="$HOME/runtime/lib/ld-linux-aarch64.so.1"
    [ -x "$loader" ] || fail "missing glibc loader: $loader"
    mkdir -p "$PREFIX/tmp" "$dst/bin" "$kw" "$HOME/.gemini/config"
    if [ ! -x "$kw/bin/cmake.bin" ] && [ ! -x "$kw/bin/cmake" ]; then
        step "Downloading Kitware CMake $ver (ARM64)"
        curl -fL --retry 3 -o "$tgz" "$url" || fail "download cmake $ver"
        step "Extracting CMake $ver"
        tar -xzf "$tgz" -C "$kw" --strip-components=1 || fail "extract cmake $ver"
        rm -f "$tgz"
    else
        step "Using existing Kitware CMake $ver in $kw"
    fi
    local real_bin
    for t in cmake cpack ctest; do
        if [ -x "$kw/bin/$t.bin" ]; then
            real_bin="$kw/bin/$t.bin"
        elif [ -x "$kw/bin/$t" ]; then
            real_bin="$kw/bin/$t"
        else
            continue
        fi
        rm -f "$dst/bin/$t"
        cat > "$dst/bin/$t" <<EOF
#!/system/bin/sh
# AGY Kitware CMake $ver wrapper (real ARM64 $ver via bundled glibc loader)
unset LD_PRELOAD LD_LIBRARY_PATH
exec "$loader" --library-path "$HOME/runtime/lib" "$real_bin" "\$@"
EOF
        chmod 755 "$dst/bin/$t"
    done
    if [ -x "$PREFIX/bin/ninja" ]; then
        rm -f "$dst/bin/ninja"
        cat > "$dst/bin/ninja" <<EOF
#!/system/bin/sh
# AGY Ninja wrapper (preserves Bionic LD_LIBRARY_PATH when invoked by glibc CMake)
unset LD_PRELOAD
export LD_LIBRARY_PATH="$PREFIX/lib\${LD_LIBRARY_PATH:+:\$LD_LIBRARY_PATH}"
exec "$PREFIX/bin/ninja" "\$@"
EOF
        chmod 755 "$dst/bin/ninja"
    fi
    printf '%s\n' "$ver" > "$HOME/.gemini/config/agy-cmake.state"
    local out
    out="$("$dst/bin/cmake" --version 2>&1)" || fail "cmake $ver check failed: $(printf '%s' "$out" | head -n1)"
    out="$(printf '%s' "$out" | head -n1)"
    step "$out"
    say "@@cmake3221 $ver"
    say "@@ok cmake3221 $out"
}

op_anymd() {
    umask 077
    local node_exec="$HOME/runtime/bin/node"
    [ -x "$node_exec" ] || node_exec="$PREFIX/bin/node"
    [ -x "$node_exec" ] || fail "Node.js is required. Install it in Settings > Tools."
    local docs_dir="$HOME/web/mcp/local-docs"
    local eng_dir="$HOME/leostryx-data/anymd-engine"
    [ -f "$docs_dir/fetch-engine.py" ] || fail "Built-in local-docs module not found"
    local tmp
    tmp="$(mktemp -d "${TMPDIR:-$PREFIX/tmp}/anymd-dl.XXXXXX")" || fail "mktemp failed"
    step "Downloading anymd 8.6.0 WASM (~3.4 MB)"
    if command -v curl >/dev/null 2>&1; then
        curl -fsSL --retry 3 --max-time 120 "https://anymd.sylphx.com/wasm/anymd_wasm.js" -o "$tmp/anymd_wasm.mjs" || { rm -rf "$tmp"; fail "download anymd_wasm.js failed"; }
        curl -fsSL --retry 3 --max-time 120 "https://anymd.sylphx.com/wasm/anymd_wasm_bg.wasm" -o "$tmp/anymd_wasm_bg.wasm" || { rm -rf "$tmp"; fail "download anymd_wasm_bg.wasm failed"; }
        step "Verifying SHA-256 digests"
        python3 -B "$docs_dir/fetch-engine.py" --from-dir "$tmp" --dest "$eng_dir" || { rm -rf "$tmp"; fail "SHA-256 verification failed"; }
    else
        step "Downloading and verifying SHA-256 via Python"
        python3 -B "$docs_dir/fetch-engine.py" --download --dest "$eng_dir" || { rm -rf "$tmp"; fail "download/verify failed"; }
    fi
    rm -rf "$tmp"
    step "Probing anymd WASM in worker sandbox"
    local probe_out
    probe_out="$(LEO_ANYMD_ENGINE_DIR="$eng_dir" "$node_exec" --wasm-max-mem-pages=1536 "$docs_dir/server.mjs" --worker --probe 2>&1)" || fail "anymd probe failed: $probe_out"
    step "$probe_out"
    say "@@anymd 8.6.0"
    say "@@ok anymd 8.6.0"
}

case "$OP" in
    anymd)          op_anymd ;;
    cmake3221)      op_cmake3221 ;;
    filelist)       op_filelist ;;
    apkresolve)     op_apkresolve ;;
    fileresolve)    op_fileresolve ;;
    openfile)       op_openfile ;;
    exportfile)     op_exportfile ;;
    cleanws)        op_cleanws ;;
    project)        op_project ;;
    fileline)       op_fileline ;;
    fileread)       op_fileread ;;
    filesave)       op_filesave ;;
    filesave-begin) op_filesave_begin ;;
    filesave-chunk) op_filesave_chunk ;;
    filesave-commit) op_filesave_commit ;;
    bincheck)       op_bincheck ;;
    jobprobe)       op_jobprobe ;;
    power)          op_power ;;      # AGY-POWER
    termopen)       op_termopen ;;
    terminput)      op_terminput ;;
    termkill)       op_termkill ;;  # AGY-P2-15
    termrun)        op_termrun ;;   # AGY-P2-20
    histread)       op_histread ;;
    histclear)      op_histclear ;;  # AGY-P2-20
    brand)          op_brand ;;      # AGY-BRAND
    backup)         op_backup ;;    # AGY-BACKUP
    restore)        op_restore ;;   # AGY-BACKUP
    bklist)         op_bklist ;;    # AGY-BACKUP
    bkdelete)       op_bkdelete ;;  # AGY-BACKUP
    updatecheck)    op_updatecheck ;; # AGY-UPDATE
    updatedownload) op_updatedownload ;; # AGY-UPDATE
    updprogress)    op_updprogress ;;    # AGY-UPDATE
    changelog)      op_changelog ;;      # AGY-CHANGELOG
    setlang)        op_setlang ;;        # язык интерфейса для фоновых операций
    pdfin)          op_pdfin ;;  # AGY-P2-19
    pdf)            op_pdf ;;    # AGY-P2-19
    status)         op_status ;;
    index)          op_index ;;
    install)        op_install ;;
    remove)         op_remove ;;
    upgrade)        op_upgrade ;;
    pkgstats)       op_pkgstats ;;
    npm)            op_npm ;;
    pip)            op_pip ;;        # PyPI extras (kind: pip)
    pipremove)      op_pipremove ;;
    sdk)            op_sdk ;;
    sdkremove)      op_sdkremove ;;
    ndk)            op_ndk ;;
    java)           op_java ;;
    prof|profile|rishprof) op_prof ;;
    ndkremove)      op_ndkremove ;;
    flutter)        op_flutter ;;
    flutterremove)  op_flutterremove ;;
    policy)         op_policy ;;
    verify)         op_verify; exit $? ;;  # rc must reach the UI, not the prune below
    repairbt)       op_repairbt ;;
    gradle)         op_gradle ;;
    gradleremove)   op_gradleremove ;;
    agp)            op_agp ;;
    selfheal)       op_selfheal ;;
    mcp)            op_mcp ;;
    customizations) op_customizations ;;
    plugininstall)  op_plugininstall ;;
    plugincatalog)  op_plugincatalog ;;
    debuginfo)      op_debuginfo ;;
    *)              fail "unknown op: $OP" ;;
esac

# Автоподчистка старых журналов заданий (job-*), если накопилось > 40 каталогов:
# оставляем 20 самых свежих и все изменённые за последний час, текущий AGY_JOB_DIR не трогаем.
if [ "$OP" != "cleanws" ] && [ "$OP" != "jobcheck" ] && [ -d "$HOME/agy-tools" ]; then
    (
        set -- "$HOME/agy-tools"/job-*
        [ $# -gt 40 ] || exit 0
        cur="${AGY_JOB_DIR:-}"
        export PATH="$RB:$PREFIX/bin:/system/bin"
        python3 - "$HOME/agy-tools" "$cur" <<'PYPRUNE' 2>/dev/null || true
import os, shutil, sys, time
base, cur = sys.argv[1], sys.argv[2]
cur_real = os.path.realpath(cur) if cur else ""
now = time.time()
jobs = []
for name in os.listdir(base):
    if not name.startswith("job-"):
        continue
    fp = os.path.join(base, name)
    if not os.path.isdir(fp):
        continue
    if cur_real and os.path.realpath(fp) == cur_real:
        continue
    try:
        mt = os.path.getmtime(fp)
    except OSError:
        continue
    jobs.append((mt, fp))
jobs.sort(key=lambda x: x[0], reverse=True)
for mt, fp in jobs[20:]:
    if (now - mt) >= 3600:
        shutil.rmtree(fp, ignore_errors=True)
PYPRUNE
    ) >/dev/null 2>&1 || true
fi

