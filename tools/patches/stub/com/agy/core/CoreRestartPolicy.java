package com.agy.core;

/**
 * Compile-time stub for {@code com.agy.core.CoreRestartPolicy}.
 *
 * <p>{@code CoreRestartPolicy} ships inside {@code app/classes.dex} and is not
 * part of {@code tools/patches/src}, but {@code LocalAccount} needs its
 * {@code RESTART_MAX_MS} constant to compile. Every field below is a
 * {@code static final} primitive initialised with a literal, so {@code javac}
 * inlines the value into the call site and the stub class never reaches the
 * APK. {@code tools/build_patch_dex.py} checks the literals against the real
 * disassembled class before every build.
 */
public final class CoreRestartPolicy {
    public static final int MAX_RESTARTS = 3;
    public static final long RESTART_BASE_MS = 1000L;
    public static final long RESTART_MAX_MS = 30000L;
    public static final long SUSTAINED_READY_MS = 60000L;

    private CoreRestartPolicy() {}
}
