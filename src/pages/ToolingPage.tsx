import { Code2, Cpu, FileCheck2, Layers, Palette, Terminal, Wrench } from 'lucide-react';
import { Link } from '../router/Router';

const PLANNED_TOOLS: Array<{
  title: string;
  description: string;
  status: string;
  icon: typeof Wrench;
}> = [
  {
    title: 'Manifest & Dependency Validator',
    description:
      'CLI and web diagnostics for validating Bedrock behavior/resource manifest.json headers, module UUIDs, and subpack targets before publishing.',
    status: 'In Development',
    icon: FileCheck2,
  },
  {
    title: 'Behavior & Script API Type Kit',
    description:
      'Starter templates, TypeScript build presets, and packaging helpers for @minecraft/server add-on development.',
    status: 'Planned',
    icon: Code2,
  },
  {
    title: 'Texture, PBR & Skin Asset Pipeline',
    description:
      'Batch texture atlas checks, Deferred Technical Preview / Vibrant Visuals PBR material checks, and skin geometry verification.',
    status: 'Planned',
    icon: Palette,
  },
  {
    title: 'Veinry CLI & CI Release Publisher',
    description:
      'Automate .mcaddon / .mcpack packaging, SHA-256 verification, and version uploads to Veinry from GitHub Actions.',
    status: 'Planned',
    icon: Terminal,
  },
];

export function ToolingPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <section className="mc-panel p-6 sm:p-8">
        <div className="inline-flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-accent">
          <Wrench className="h-4 w-4" />
          <span>Creator &amp; Developer Ecosystem</span>
        </div>
        <h1 className="mt-2 text-2xl font-black text-main sm:text-3xl">
          Development Tools
        </h1>
        <p className="mt-2 max-w-2xl text-base text-muted">
          Dedicated Bedrock creator utilities, CLI packaging workflows, and validation tools are
          currently in development. In the meantime, archive and manifest checks run automatically
          when you upload versions in Creator Studio.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link to="/creator" className="mc-btn-accent px-4 py-2 text-sm font-extrabold uppercase">
            <Layers className="h-4 w-4" />
            <span>Open Creator Studio</span>
          </Link>
          <Link to="/legal/content-rules" className="mc-btn px-4 py-2 text-sm font-bold">
            <span>Read Content Rules</span>
          </Link>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        {PLANNED_TOOLS.map((tool) => {
          const Icon = tool.icon;
          return (
            <div key={tool.title} className="mc-panel flex flex-col justify-between p-5 space-y-4">
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xs border-2 border-border bg-icon-bg text-accent">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="mc-slot px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase text-logo-secondary">
                    {tool.status}
                  </span>
                </div>
                <h2 className="text-lg font-extrabold text-main">{tool.title}</h2>
                <p className="text-sm leading-relaxed text-muted">{tool.description}</p>
              </div>
            </div>
          );
        })}
      </section>

      <section className="mc-panel flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="flex items-center gap-3">
          <Cpu className="h-5 w-5 shrink-0 text-logo-secondary" />
          <p className="text-sm text-muted">
            Want to contribute tooling or follow development progress? Check the Veinry repositories
            on GitHub.
          </p>
        </div>
        <a
          href="https://github.com/Veinry"
          target="_blank"
          rel="noopener noreferrer"
          className="mc-btn px-4 py-2 text-xs font-bold"
        >
          Veinry on GitHub ↗
        </a>
      </section>
    </div>
  );
}
