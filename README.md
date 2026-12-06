# Veinry App

Web hub (Thin-SSR / Cloudflare Pages) and Tauri v2 cross-platform Minecraft: Bedrock Edition launcher for **Veinry**.

> **Disclaimer:** Veinry is an independent project. It is not an official Minecraft product and is not approved by or associated with Mojang AB or Microsoft.

## Implemented Features

### Web Hub & Shared UI (`src/`)
- **Content Discovery (`/discover/{type}`)**: Browse `addons`, `resource-packs`, `behavior-packs`, `shaders`, `worlds`, `schematics`, and `skins` with search, sorting, list/grid views, pagination, and per-type filters (Bedrock version, environment, category).
- **Project Pages (`/{type}/{slug}`)**: Markdown overview, version/changelog tables, type-aware download modal with dependency checks, gallery lightbox with zoom/pan, and a 2D-canvas 3D skin viewer (`Skin3DViewer`).
- **Authentication & Account Settings (`/login`, `/settings/*`)**: Password and OAuth login (`Google`, `GitHub`, `Discord`), native browser handoff for Tauri (`127.0.0.1` loopback on desktop and `veinry://auth/callback` on Android), TOTP two-factor authentication with recovery codes, active session management, personal access tokens, and JSON account export.
- **Creator & Organization Workspaces (`/creator/*`, `/org/{slug}/settings/*`, `/{type}/{slug}/settings/*`)**: Multi-step publishing checklist, client-side archive/manifest inspection (`fflate`), organization roles and monetization split weights, and creator/organization analytics dashboards.
- **Moderation Workspace (`/moderation/*`)**: Role-protected overview, project review and takedown inspector, category management, user suspension/role controls, and audit log viewer.
- **Local Bedrock Pack Tools (`/tooling`)**: Client-side inspector for `.mcaddon`, `.mcpack`, `.mcworld`, `.mcstructure`, and PNG skin files (manifest UUID checks, SHA-256 digest, 3D skin preview) plus a UUID v4 generator.
- **Thin-SSR & Cloudflare Pages (`server.ts`, `functions/[[path]].ts`, `src/entry-server.tsx`)**: Per-route `<title>`, Open Graph/canonical meta tags, JSON-LD structured data, `/robots.txt`, dynamic `/sitemap.xml`, and `404`/`405`/`500` error responses.

### Native Launcher (`src-tauri/`)
- **Isolated Instances & Pack Management**: Per-instance `com.mojang` directories backed by local SQLite (`veinry-launcher.db`), conflict detection on pack UUIDs, PNG skin-to-skin-pack conversion, and local pack library management.
- **Windows**: Detects Microsoft Store GDK and legacy UWP Bedrock installations, supports version snapshots and catalog-based downloads/switching, Xbox Device Code sign-in, and Discord Rich Presence.
- **Linux**: Launches Windows GDK Bedrock builds through `LinuxWineGdk` (`Wine` + `Xodus` Microsoft Store authentication + GameInput/HID registry setup) and Discord Rich Presence.
- **Android**:
  - Launches Play Store `com.mojang.minecraftpe` or cached/downloaded official APKs in an isolated `:game` process (`MinecraftActivity`) with Xbox Live authentication (`XAL`), Play Games Services v2, and OreUI/Cohtml navigation support.
  - Built-in Google Play Version Downloader (`PlayClient`, encrypted `PlayAccountStore`) for switching Bedrock versions.
  - Verifies the official Mojang AB APK signing certificate SHA-256 on installed and imported/cached APKs, and verifies Google Play Minecraft ownership when `com.mojang.minecraftpe` is not installed on the device.
  - Exposes Veinry's internal data and instance folders to the Android Files app (`VeinryDocumentsProvider`).
- **In-App Updates**: Desktop self-updates via `tauri-plugin-updater` (`AppImage` and Windows `.exe` with Ed25519 signature verification) and manifest-driven Android APK update checks/downloads via `FileProvider`.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4, `openapi-fetch` + `openapi-typescript`
- **Web SSR**: Bun (`server.ts`) and Cloudflare Pages Functions (`functions/[[path]].ts`)
- **Native Shell**: Tauri v2 (Rust `edition = "2024"`, `rusqlite`, `reqwest`) + Android Kotlin/Java companion (`VeinryCompanionPlugin`, `:minecraft` module)
- **Tests**: Vitest + Testing Library + `happy-dom` (frontend), `cargo test` (Rust)

## Prerequisites

- [Bun](https://bun.sh/) (`>= 1.2`)
- Rust toolchain (`edition = "2024"`) for Tauri desktop/Android builds
- Android SDK (API 36, build-tools `35.0.0`, NDK `27.2.12479018`) and JDK 17 for Android builds
- Running `veinry-core` API instance (default `http://127.0.0.1:8080`) for live hub data

## Local Development

```bash
bun install
cp .env.example .env
```

Environment variables:

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `http://127.0.0.1:8080` | Backend API base URL baked into client and SSR bundles |
| `VITE_APP_PUBLIC_URL` | `https://veinry.com` | Public web origin used for native OAuth redirect resolution |
| `PORT` | `3000` | Port for the local Bun Thin-SSR server (`server.ts`) |
| `API_PUBLIC_URL` | `http://127.0.0.1:8080` | Backend URL used by `server.ts` / Cloudflare Pages Functions for SSR SEO & `/sitemap.xml` |
| `APP_PUBLIC_URL` | `https://veinry.com` | Canonical origin used in SSR meta tags, `/robots.txt`, and `/sitemap.xml` |

Run in development:

```bash
# Vite client dev server (SPA)
bun run dev

# Thin-SSR dev server
bun run dev:ssr

# Desktop Tauri dev window
bun run tauri:dev
```

Build commands:

```bash
# Web client + SSR bundles (dist/client and dist/server)
bun run build:all

# Local production SSR preview
bun run preview:ssr

# Desktop Tauri bundle
bun run tauri:build

# Android debug APK (arm64-v8a)
bunx tauri android build --target aarch64 --apk --debug
```

## Verification & Contracts

```bash
# TypeScript check
bun run typecheck

# Frontend unit & flow tests
bun run test

# Rust unit & integration tests
cargo test --manifest-path src-tauri/Cargo.toml

# Regenerate TypeScript schema from contracts/openapi.json
bun run api:gen

# Sync OpenAPI spec from ../core/openapi/openapi.json and regenerate schema
bun run api:sync
```

## CI/CD Workflows

- `.github/workflows/deploy-web.yml`: Typechecks, runs tests, builds `dist/client` + `dist/server`, and deploys to Cloudflare Pages on pushes to `main`.
- `.github/workflows/release.yml`: Triggered by `v*` tags on `main`; builds Linux (`.AppImage`, `.deb`, `.rpm`), Arch Linux (`.pkg.tar.zst`), Windows (`.exe`, `.msi`), and Android (`.apk`) artifacts along with `latest.json`.

## License & Third-Party Notices

Licensed under the **GNU General Public License v3.0 only** (`GPL-3.0-only`). See [LICENSE](./LICENSE).

Third-party components and runtime references (including Apache-2.0 Android components adapted from `LiteLDev/LeviLauncher-Android` and MIT-licensed Linux Wine GDK references/runtime downloads from `Wyze3306/BedrockOnLinux`) are documented in [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
