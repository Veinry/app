import { VeinryLogo } from '../components/VeinryLogo';
import { usePlatform } from '../platform/context';

const PLATFORMS = [
  {
    id: 'windows',
    name: 'Windows',
    arch: 'x64 • Installer (.msi / .exe)',
    summary:
      'Direct Bedrock launching, isolated profile directories, and automatic .mcaddon/.mcpack installation using your legitimate Microsoft/Xbox installation.',
    badge: 'Launcher',
    status: 'Planned Build',
  },
  {
    id: 'linux',
    name: 'Linux',
    arch: 'x64 • AppImage / .deb / Flatpak',
    summary:
      'Microsoft-authenticated Bedrock launching with prefix/runtime orchestration and per-profile add-on conflict management.',
    badge: 'Launcher',
    status: 'Planned Build',
  },
  {
    id: 'android',
    name: 'Android',
    arch: 'arm64 • Companion APK',
    summary:
      'One-tap FileProvider ACTION_VIEW pack import within Scoped Storage limits, SHA-256 verification, and quick launch to official Minecraft.',
    badge: 'Companion',
    status: 'Planned Build',
  },
];

export function DownloadPage() {
  const { capabilities } = usePlatform();

  return (
    <div className="space-y-8">
      <section className="mc-panel p-6 sm:p-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl space-y-3">
            <span className="mc-slot inline-block px-2.5 py-1 font-mono text-[11px] font-bold tracking-wider text-accent uppercase">
              Veinry Client • Tauri v2
            </span>
            <h1 className="text-3xl font-black tracking-tight text-main">
              Get the Veinry App
            </h1>
            <p className="text-sm leading-relaxed text-muted">
              Install Veinry on Windows, Linux, or Android for local SHA-256 verification,{' '}
              <code className="text-main">manifest.json</code> UUID conflict checks, isolated
              Bedrock profiles, and direct game launching—or download mirror builds from GitHub
              Releases.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <a
                href="https://github.com/Veinry/app/releases"
                target="_blank"
                rel="noopener noreferrer"
                className="mc-btn px-4 py-2 text-xs font-extrabold uppercase tracking-wide"
              >
                View Releases on GitHub ↗
              </a>
              <span className="mc-slot px-3 py-1.5 font-mono text-[11px] text-logo-secondary">
                Detected OS: {capabilities.platform.toUpperCase()}
              </span>
            </div>
          </div>

          <div className="mc-panel-muted flex flex-col items-center gap-3 p-5 shrink-0">
            <VeinryLogo size={72} />
            <div className="font-mono text-[11px] font-bold text-main uppercase">
              Open Source • GPL-3.0
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-5 md:grid-cols-3">
        {PLATFORMS.map((item) => (
          <article key={item.id} className="mc-panel flex flex-col justify-between p-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="mc-slot px-2 py-0.5 font-mono text-[10px] font-bold text-accent uppercase">
                  {item.badge}
                </span>
                <span className="font-mono text-[10px] text-muted">{item.status}</span>
              </div>
              <h2 className="mt-3 text-lg font-black text-main">{item.name}</h2>
              <p className="mt-0.5 font-mono text-[11px] text-logo-secondary">{item.arch}</p>
              <p className="mt-3 text-xs leading-relaxed text-muted">{item.summary}</p>
            </div>

            <div className="mt-5 pt-4 border-t-2 border-border">
              <button
                type="button"
                disabled
                className="mc-btn-accent w-full cursor-not-allowed px-4 py-2 text-xs font-extrabold uppercase opacity-65"
              >
                {item.name} Build Coming Soon
              </button>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
