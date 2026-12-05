# Third-Party Notices

This repository (`Veinry`, licensed under `GPL-3.0-only`) incorporates and adapts the following Apache-2.0 licensed third-party components:

## LiteLDev / LeviLauncher-Android (`:minecraft` Android wrapper module & Google Play Downloader)
- **Source**: https://github.com/LiteLDev/LeviLauncher-Android
- **License**: Apache License 2.0 (https://www.apache.org/licenses/LICENSE-2.0)
- **Location**: `src-tauri/gen/android/minecraft/`, `src-tauri/gen/android/app/src/main/java/com/veinry/app/play/`, `src-tauri/gen/android/app/src/main/java/com/veinry/app/GoogleLoginActivity.kt`, and `src-tauri/gen/android/app/src/main/jniLibs/arm64-v8a/{libPlayFabMultiplayer.so,libmaesdk.so}`
- **Modifications**:
  - Updated Gradle build configuration (`minecraft/build.gradle.kts`) to compile cleanly with JDK 17 and AGP 9 within Veinry's Tauri v2 Android project.
  - Removed LeviLauncher-specific XAL takeover storage branches in `com.microsoft.xal.crypto.Ecdsa` and `com.microsoft.xal.androidjava.Storage`.
  - Assigned `android:process=":game"` to XAL browser activities and `ImportService` in `minecraft/src/main/AndroidManifest.xml` so Xbox Live authentication runs inside Veinry's isolated `:game` process.
