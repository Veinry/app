import { ExternalLink, Monitor, Smartphone, Terminal } from 'lucide-react';
import { usePlatform } from '../platform/context';

const PLATFORMS = [
  {
    id: 'windows',
    name: 'Windows',
    format: 'x64 • .msi / .exe',
    description:
      'Isolated Bedrock profile folders, direct game launching, and automatic .mcaddon / .mcpack installation.',
    icon: Monitor,
  },
  {
    id: 'linux',
    name: 'Linux',
    format: 'x64 • AppImage / .deb / Flatpak',
    description:
      'Native desktop launcher with runtime orchestration and per-profile add-on management.',
    icon: Terminal,
  },
  {
    id: 'android',
    name: 'Android',
    format: 'arm64 • Companion APK',
    description:
      'Verify SHA-256 checksums locally and import packs straight into official Minecraft.',
    icon: Smartphone,
  },
] as const;

export function DownloadPage() {
  const { capabilities } = usePlatform();

  return (
    <div className="mx-auto max-w-4xl space-y-10 py-4 sm:py-10">
      <section className="mx-auto max-w-2xl space-y-5 text-center">
        <h1 className="text-3xl font-black tracking-tight text-main sm:text-4xl">
          Get the Veinry App
        </h1>

        <p className="text-base leading-relaxed text-muted">
          Manage isolated Bedrock profiles, install packs in one click, and launch Minecraft
          directly across desktop and mobile.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <a
            href="https://github.com/Veinry/app/releases"
            target="_blank"
            rel="noopener noreferrer"
            className="mc-btn-accent px-5 py-2.5 text-base font-bold"
          >
            <span>GitHub Releases</span>
            <ExternalLink className="h-4 w-4 shrink-0" />
          </a>
        </div>
      </section>

      <section className="mc-panel overflow-hidden divide-y divide-border">
        {PLATFORMS.map((item) => {
          const Icon = item.icon;
          const isCurrentOs = capabilities.platform === item.id;
          return (
            <div
              key={item.id}
              className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-4 min-w-0">
                <div className="mc-slot flex h-11 w-11 shrink-0 items-center justify-center">
                  <Icon className="h-5 w-5 text-accent" />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-extrabold text-main">{item.name}</h2>
                    <span className="font-mono text-xs text-muted">{item.format}</span>
                    {isCurrentOs && (
                      <span className="mc-slot px-2 py-0.5 font-mono text-[10px] font-bold text-accent uppercase">
                        This device
                      </span>
                    )}
                  </div>
                  <p className="text-sm leading-relaxed text-muted">{item.description}</p>
                </div>
              </div>

              <div className="shrink-0 sm:pl-4">
                <a
                  href="https://github.com/Veinry/app/releases"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mc-btn px-4 py-2 text-sm font-bold text-muted hover:text-main"
                >
                  <span>Releases</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </a>
              </div>
            </div>
          );
        })}
      </section>

      <p className="text-center text-sm text-muted">
        Open source under GPL-3.0. Source code and build instructions live on{' '}
        <a
          href="https://github.com/Veinry"
          target="_blank"
          rel="noopener noreferrer"
          className="font-bold text-accent hover:underline"
        >
          GitHub
        </a>
        .
      </p>
    </div>
  );
}
