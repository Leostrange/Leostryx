package com.agy.remote;

import org.json.JSONObject;

/**
 * Compile-time stub for {@code com.agy.remote.SshJobs}.
 *
 * <p>Package-private in the APK: {@code WebChannel} only needs the signature of
 * {@code run(JSONObject)} to compile. The real implementation ships inside
 * {@code app/classes6.dex} and is what actually runs.
 *
 * <p>{@code tools/build_patch_dex.py} checks this signature against the
 * disassembled app class on every build.
 */
final class SshJobs {
    static JSONObject run(JSONObject request) throws Exception {
        throw new AssertionError("stub: SshJobs.run is provided by the APK");
    }
}
