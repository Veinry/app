# Veinry App

Web hub and Thin-SSR frontend client for **Veinry**, a Minecraft: Bedrock Edition add-on and content platform.

> **Disclaimer:** Veinry is an independent project. It is not an official Minecraft product and is not approved by or associated with Mojang AB or Microsoft.

## What Is Implemented

- **Content Discovery (`/discover/{type}`)**: Browse `addons`, `resource-packs`, `behavior-packs`, `shaders`, `worlds`, `schematics`, and `skins` with search, sorting, list/grid views, pagination, and per-type filter cards (Bedrock version, environment, category).
- **Project Pages (`/{type}/{slug}`)**: Markdown overview, version/changelog tables, type-aware Download modal (including version & dependency inspection), gallery lightbox with zoom/pan, and a 2D-canvas 3D skin previewer (`Skin3DViewer`).
- **Authentication & Account Settings (`/login`, `/settings/*`)**: Password and OAuth login, TOTP two-factor authentication with recovery codes, active session management, personal access tokens, and JSON account data export.
- **Creator & Organization Workspaces (`/creator/*`, `/org/{slug}/settings/*`, `/{type}/{slug}/settings/*`)**: Multi-step publishing checklist, client-side archive/manifest inspection (`fflate`), organization roles and monetization split weights, and live creator/organization analytics dashboards.
- **Moderation Workspace (`/moderation/*`)**: Role-protected overview, project review & takedown inspector, category management, user suspension/role controls, and an audit log drawer.
- **Local Bedrock Pack Tools (`/tooling`)**: Client-side inspector for `.mcaddon`, `.mcpack`, `.mcworld`, `.mcstructure`, and PNG skin files (manifest UUID checks, SHA-256 digest, 3D skin preview) plus a UUID v4 generator.
- **Thin-SSR & SEO (`server.ts`, `src/entry-server.tsx`)**: Per-route `<title>` and meta tags, JSON-LD structured data, `/robots.txt`, dynamic `/sitemap.xml`, and `404`/`405`/`500` error views.

> **Platform note:** `src/platform/` defines a `PlatformBridge` interface for desktop/mobile capabilities, while native Tauri v2 shell packaging is not included in this repository yet.

## Tech Stack

- React 19, TypeScript, Vite 6, Tailwind CSS v4
- Bun Thin-SSR server (`server.ts`)
- `openapi-fetch` + `openapi-typescript` (types generated from `contracts/openapi.json`)
- Vitest + Testing Library + `happy-dom`

## Prerequisites

- [Bun](https://bun.sh/) (`>= 1.2`)
- A running `veinry-core` API instance (default `http://127.0.0.1:8080`) for live data

## Local Development

```bash
bun install
cp .env.example .env
```

Environment variables in `.env`:

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `http://127.0.0.1:8080` | Backend API base URL used by client fetches |
| `PORT` | `3000` | Port for the Bun Thin-SSR server (`server.ts`) |
| `API_PUBLIC_URL` | `http://127.0.0.1:8080` | Backend URL used by `server.ts` for SSR metadata and `/sitemap.xml` |
| `APP_PUBLIC_URL` | `https://veinry.com` | Canonical origin used in SSR meta tags, `/robots.txt`, and `/sitemap.xml` |

Run in development:

```bash
# Vite client dev server (SPA mode)
bun run dev

# Or Thin-SSR dev server
bun run dev:ssr
```

Build and run production SSR:

```bash
bun run build:all
bun run preview:ssr
```

## Verification & Contracts

```bash
# TypeScript check
bun run typecheck

# Unit & flow tests (Vitest)
bun run test

# Regenerate TypeScript schema from contracts/openapi.json
bun run api:gen
```

## License

Licensed under the **GNU General Public License v3.0 only** (`GPL-3.0-only`). See [LICENSE](./LICENSE).
