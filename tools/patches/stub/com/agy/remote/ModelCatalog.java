package com.agy.remote;

/**
 * Compile-time stub for {@code com.agy.remote.ModelCatalog}.
 *
 * <p>The real class is package-private and lives only inside
 * {@code app/classes6.dex}. {@code javac} needs the symbol to compile
 * {@code LocalAccount}; the emitted bytecode calls the real implementation that
 * is already in the APK. The body here is never executed.
 *
 * <p>{@code tools/build_patch_dex.py} verifies that every member declared in
 * this file exists in the disassembled app class, so a signature change on the
 * app side fails the build instead of producing a {@code NoSuchMethodError} at
 * run time.
 */
final class ModelCatalog {
    static boolean valid(String id) {
        throw new AssertionError("stub: ModelCatalog.valid is provided by the APK");
    }
}
