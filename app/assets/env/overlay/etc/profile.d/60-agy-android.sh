# Bundled cold-start Android SDK / NDK / CMake / Java / Gradle environment.
# Dynamic (uses $PREFIX / $HOME) and safe to source repeatedly from login shells,
# non-interactive bash/sh (BASH_ENV/ENV), runtime/bin bridges, and agy-daemon.
[ -n "${PREFIX:-}" ] || PREFIX="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")/../.." 2>/dev/null && pwd)"
[ -n "${HOME:-}" ] || export HOME="$(dirname "$PREFIX")"
export PREFIX
export LD_LIBRARY_PATH="${LD_LIBRARY_PATH:-$PREFIX/lib}"
_agy_sdk="$HOME/android-sdk"
export ANDROID_HOME="${ANDROID_HOME:-$_agy_sdk}"
export ANDROID_SDK_ROOT="${ANDROID_SDK_ROOT:-$_agy_sdk}"
export GRADLE_USER_HOME="${GRADLE_USER_HOME:-$HOME/.gradle}"
export BASH_ENV="$PREFIX/etc/profile.d/60-agy-android.sh"
export ENV="$PREFIX/etc/profile.d/60-agy-android.sh"
_agy_path_prepend() { case ":$PATH:" in *":$1:"*) ;; *) PATH="$1:$PATH" ;; esac; }
_agy_path_append() { case ":$PATH:" in *":$1:"*) ;; *) PATH="$PATH:$1" ;; esac; }
_agy_path_prepend "$PREFIX/bin"
_agy_path_append "/system/bin"
[ -d "$_agy_sdk/cmdline-tools/latest/bin" ] && _agy_path_append "$_agy_sdk/cmdline-tools/latest/bin"
if [ -z "${ANDROID_NDK_HOME:-}" ] || [ ! -d "${ANDROID_NDK_HOME:-}" ]; then
    _agy_ns=""
    [ -r "$HOME/.gemini/config/agy-ndk.state" ] && _agy_ns="$(tr -d '[:space:]' < "$HOME/.gemini/config/agy-ndk.state" 2>/dev/null)"
    if [ -n "$_agy_ns" ] && [ -f "$_agy_sdk/ndk/$_agy_ns/source.properties" ]; then
        export ANDROID_NDK_HOME="$_agy_sdk/ndk/$_agy_ns" ANDROID_NDK_ROOT="$_agy_sdk/ndk/$_agy_ns" ANDROID_NDK="$_agy_sdk/ndk/$_agy_ns"
    elif [ -n "$_agy_ns" ] && [ -f "$_agy_sdk/ndk/android-ndk-$_agy_ns/source.properties" ]; then
        export ANDROID_NDK_HOME="$_agy_sdk/ndk/android-ndk-$_agy_ns" ANDROID_NDK_ROOT="$_agy_sdk/ndk/android-ndk-$_agy_ns" ANDROID_NDK="$_agy_sdk/ndk/android-ndk-$_agy_ns"
    else
        for _agy_d in "$_agy_sdk"/ndk/*/; do
            [ -d "$_agy_d" ] && [ -f "${_agy_d}source.properties" ] && export ANDROID_NDK_HOME="${_agy_d%/}" ANDROID_NDK_ROOT="${_agy_d%/}" ANDROID_NDK="${_agy_d%/}"
        done
        unset _agy_d
    fi
    unset _agy_ns
fi
[ -n "${ANDROID_NDK_HOME:-}" ] && _agy_path_append "$ANDROID_NDK_HOME"
if [ -d "$_agy_sdk/cmake/3.22.1/bin" ]; then
    export ANDROID_CMAKE_HOME="$_agy_sdk/cmake/3.22.1"
elif [ -d "$_agy_sdk/cmake" ]; then
    for _agy_c in "$_agy_sdk"/cmake/*/; do
        [ -d "${_agy_c}bin" ] && export ANDROID_CMAKE_HOME="${_agy_c%/}" && break
    done
    unset _agy_c
fi
_agy_jv=""
case "${AGY_JAVA_VERSION:-}" in 17|21) _agy_jv="$AGY_JAVA_VERSION" ;; esac
if [ -z "$_agy_jv" ]; then
    for _agy_f in "$PWD/.agy-toolchain" "${AGY_PROJECT_DIR:-}/.agy-toolchain"; do
        [ -r "$_agy_f" ] || continue
        _agy_jv="$(sed -n 's/^[[:space:]]*java[[:space:]]*=[[:space:]]*\(17\|21\).*/\1/p' "$_agy_f" 2>/dev/null | head -n1)"
        [ -n "$_agy_jv" ] && break
    done
    unset _agy_f
fi
if [ -z "$_agy_jv" ] && [ -r "$HOME/.gemini/config/agy-java.state" ]; then
    _agy_jv="$(tr -d '[:space:]' < "$HOME/.gemini/config/agy-java.state" 2>/dev/null)"
    case "$_agy_jv" in 17|21) ;; *) _agy_jv="" ;; esac
fi
if [ -n "$_agy_jv" ] && [ -x "$PREFIX/lib/jvm/java-$_agy_jv-openjdk/bin/java" ]; then
    export JAVA_HOME="$PREFIX/lib/jvm/java-$_agy_jv-openjdk"
    unset AGY_JAVA_MISSING
elif [ -n "$_agy_jv" ]; then
    export AGY_JAVA_MISSING="$_agy_jv"
fi
unset _agy_jv
[ -n "${JAVA_HOME:-}" ] && [ ! -x "$JAVA_HOME/bin/java" ] && unset JAVA_HOME
[ -z "${JAVA_HOME:-}" ] && [ -x "$PREFIX/lib/jvm/java-21-openjdk/bin/java" ] && export JAVA_HOME="$PREFIX/lib/jvm/java-21-openjdk"
[ -z "${JAVA_HOME:-}" ] && [ -x "$PREFIX/lib/jvm/java-17-openjdk/bin/java" ] && export JAVA_HOME="$PREFIX/lib/jvm/java-17-openjdk"
case "${JAVA_HOME:-}" in
    */java-17-openjdk) export AGY_JAVA_ACTIVE=17 ;;
    */java-21-openjdk) export AGY_JAVA_ACTIVE=21 ;;
    *) unset AGY_JAVA_ACTIVE ;;
esac
[ -n "${JAVA_HOME:-}" ] && [ -x "$JAVA_HOME/bin/java" ] && _agy_path_prepend "$JAVA_HOME/bin"
if [ -d "$HOME/flutter_sdk/bin" ]; then
    _agy_path_prepend "$HOME/flutter_sdk/bin"
    export FLUTTER_ROOT="$HOME/flutter_sdk"
fi
export PATH
unset _agy_sdk
unset -f _agy_path_prepend _agy_path_append 2>/dev/null || true
[ -d "$PREFIX/share/tessdata" ] && export TESSDATA_PREFIX="$PREFIX/share/tessdata"
