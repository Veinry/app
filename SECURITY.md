# Security Policy

## Supported Versions

Security updates are applied to the latest release on `main` (`releases/latest`). Older releases and development (`dev`) snapshots are not backported.

## Security Boundaries & Design Notes

- **Official Game Verification**: Veinry does not distribute Minecraft game files. On Android, Veinry verifies the official Mojang AB APK signing certificate SHA-256 on installed, imported, and cached APKs, and verifies Google Play ownership when `com.mojang.minecraftpe` is not installed on the device.
- **Local Platform Credentials**: Desktop Xbox Live / Microsoft Store tokens and Android Google Play session tokens (`PlayAccountStore`, encrypted via Android KeyStore) are stored locally on the user's device and are not sent to Veinry servers.
- **In-App Updates**: Desktop self-updates (`AppImage` and Windows `.exe`) verify Ed25519 signatures against `latest.json`. Android in-app update downloads verify SHA-256 digests before opening the system package installer.
- **Web & Bot Protection**: Forms for registration, login, project creation, and organization creation support Cloudflare Turnstile verification when configured on the backend.

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Report suspected security issues privately via **GitHub Private Vulnerability Reporting** (`Security -> Advisories -> Report a vulnerability`) on this repository, or contact the maintainers directly, including:

- Description of the issue and affected component or route
- Reproduction steps or a minimal proof of concept
- Potential impact

Do not disclose exploit details publicly until a fix has been released.
