# Third-Party Notices

This repository (`Veinry`, licensed under `GPL-3.0-only`) incorporates, adapts, references, or downloads at runtime the following third-party components and data sources.

---

## 1. LiteLDev / LeviLauncher-Android (Incorporated & Adapted — Apache-2.0)
- **Source**: https://github.com/LiteLDev/LeviLauncher-Android
- **License**: Apache License 2.0 (https://www.apache.org/licenses/LICENSE-2.0)
- **Location**:
  - `src-tauri/gen/android/minecraft/` (`:minecraft` Android wrapper module)
  - `src-tauri/gen/android/app/src/main/java/com/veinry/app/play/` (Google Play downloader & encrypted token store)
  - `src-tauri/gen/android/app/src/main/java/com/veinry/app/GoogleLoginActivity.kt`
  - `src-tauri/gen/android/app/src/main/jniLibs/arm64-v8a/{libPlayFabMultiplayer.so,libmaesdk.so}`
- **Modifications**:
  - Updated Gradle build configuration (`minecraft/build.gradle.kts`) to compile with JDK 17 and AGP 9 within Veinry's Tauri v2 Android project.
  - Removed LeviLauncher-specific XAL takeover storage branches in `com.microsoft.xal.crypto.Ecdsa` and `com.microsoft.xal.androidjava.Storage`.
  - Assigned `android:process=":game"` to XAL browser activities and `ImportService` in `minecraft/src/main/AndroidManifest.xml` so Xbox Live authentication runs inside Veinry's isolated `:game` process.
  - Added Mojang AB APK certificate SHA-256 verification, Play ownership verification (`verifyMinecraftOwnership`), and process restart handling in `VeinryCompanionPlugin.kt` / `MinecraftActivity.kt`.

---

## 2. Wyze3306 / BedrockOnLinux (Referenced & Runtime Binaries — MIT / Upstream Licenses)
- **Source**: https://github.com/Wyze3306/BedrockOnLinux
- **License**: MIT License (Copyright (c) 2026 BedrockOnLinux contributors)
- **Usage in Veinry (`src-tauri/src/bedrock/linux.rs`, `linux_preauth.rs`, `linux_gameinput.rs`)**:
  - Veinry's Linux GDK engine references BedrockOnLinux's Wine GDK compatibility architecture (prefix directory layout, GameInput/HID controller registry setup, and SISU pre-authentication flow).
  - Neither `GDK-Proton` nor `xodus-cli` binaries are bundled in this repository; when a user sets up the Linux Engine in Veinry, `GDK-Proton` and `xodus-cli` (`Xodus`) archives are downloaded directly at runtime from the official `Wyze3306/BedrockOnLinux` GitHub release artifacts and remain subject to their respective upstream licenses (Wine/Proton LGPL-2.1+ and component licenses).

---

## 3. Public Version Catalogs (Runtime Metadata Only)
Veinry queries public community version metadata JSON feeds at runtime in `src-tauri/src/bedrock/catalog.rs` (no game binaries are hosted or bundled by Veinry):
- `LiteLDev/minecraft-windows-gdk-version-db` (https://github.com/LiteLDev/minecraft-windows-gdk-version-db)
- `MCMrARM/mc-w10-versiondb` (https://github.com/MCMrARM/mc-w10-versiondb)
- `minecraft-linux/mcpelauncher-versiondb` (https://github.com/minecraft-linux/mcpelauncher-versiondb)
- `MinecraftBedrockArchiver/GdkLinks` (https://github.com/MinecraftBedrockArchiver/GdkLinks)

---

## 4. Ecosystem Libraries
Frontend (`package.json`), Rust (`src-tauri/Cargo.toml`), and Android Gradle (`src-tauri/gen/android/app/build.gradle.kts`) dependencies—including Tauri, React, Vite, Tailwind CSS, Lucide Icons, `fflate`, `rusqlite`, `reqwest`, `okhttp`, `gson`, `conscrypt-android`, and `androidx.*`—remain under their respective open-source licenses.
