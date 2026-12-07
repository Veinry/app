<p align="center">
  <a href="https://veinry.com">
    <img src="https://cdn.veinry.com/brand/app/desktop-128x128.png" width="128px" alt="Veinry" style="border-radius: 15px;">
  </a>
</p>

<h1 align="center">Veinry</h1>

<p align="center">Web hub and cross-platform Minecraft: Bedrock Edition launcher for <strong>Veinry</strong> (Windows, Linux, and Android), built with React, TypeScript, and Tauri v2.</p>

<p align="center">
  <img src="https://img.shields.io/github/downloads/Veinry/app/total?style=flat-square&color=blue&label=Downloads">
  <img src="https://img.shields.io/github/v/release/Veinry/app?style=flat-square&color=blue&label=Release">
  <img src="https://img.shields.io/discord/1334815648534102076?style=flat-square&color=blue&label=Discord&logo=Discord&logoColor=white">
</p>

> **Disclaimer:** Veinry is an independent project. It is not an official Minecraft product and is not approved by or associated with Mojang AB or Microsoft.

## Overview
![Instance Preview](https://cdn.veinry.com/brand/preview/view-instance.png)

- **Web Hub (`src/`)**: Content discovery (`addons`, `resource-packs`, `behavior-packs`, `shaders`, `worlds`, `schematics`, `skins`), project pages, account and security settings (password, Google/GitHub/Discord OAuth, TOTP 2FA), creator/organization workspaces, moderation tools, legal policy pages (`/legal/*`), and SSR/edge rendering (`server.ts`, `functions/[[path]].ts`).
- **Native Launcher (`src-tauri/`)**: Isolated Bedrock instance management backed by local SQLite, pack conflict checks and syncing, and platform runtime launching:
  - **Windows**: Microsoft Store GDK and legacy UWP installations, version switching, Xbox Device Code sign-in, and Discord Rich Presence.
  - **Linux**: Windows GDK execution via `GDK-Proton` and `Xodus` (`BedrockOnLinux` compatibility stack), GameInput/HID registry setup, and Discord Rich Presence.
  - **Android**: Runs official Play Store or Mojang-signed APKs in an isolated `:game` process with Xbox Live (`XAL`), Play Games v2, a built-in Google Play version downloader, Mojang APK signature & Play ownership checks, and `DocumentsProvider` folder access.
- **Updates & CI**: Desktop updates via `tauri-plugin-updater` and Android APK update checks via GitHub Releases (`latest.json`), with workflows in `.github/workflows/`.

## Prerequisites

- [Bun](https://bun.sh/) (`>= 1.2`)
- Rust toolchain (`edition = "2024"`) for Tauri desktop/Android builds
- Android SDK (API 36, build-tools `35.0.0`, NDK `27.2.12479018`) and JDK 17 for Android builds
- Running `veinry-core` API instance (default `http://127.0.0.1:8080`) for live hub features

## Development & Build

```bash
bun install
cp .env.example .env

# Web SPA / Thin-SSR dev
bun run dev
bun run dev:ssr

# Desktop Tauri dev
bun run tauri:dev

# Production web bundles (client + SSR)
bun run build:all

# Checks
bun run typecheck
bun run test
cargo test --manifest-path src-tauri/Cargo.toml

# Sync OpenAPI schema from ../core/openapi/openapi.json
bun run api:sync
```

Key environment variables: `VITE_API_BASE_URL`, `VITE_APP_PUBLIC_URL`, `VITE_TURNSTILE_SITE_KEY`, `PORT`, `API_PUBLIC_URL`, and `APP_PUBLIC_URL`.

## Documentation & Policies

- [License (GPL-3.0-only)](./LICENSE)
- [Security Policy](./SECURITY.md)
- [Contributing Guide](./CONTRIBUTING.md)
- [Third-Party Notices](./THIRD_PARTY_NOTICES.md)
