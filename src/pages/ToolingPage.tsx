import {
  CheckCircle2,
  Code2,
  Cpu,
  ExternalLink,
  FileCheck2,
  Layers,
  Palette,
  Terminal,
  UploadCloud,
  Wrench,
} from 'lucide-react';
import { Link } from '../router/Router';

interface ToolItem {
  title: string;
  description: string;
  status: 'Available' | 'Planned';
  icon: typeof Wrench;
  meta?: string;
  href?: string;
  hrefLabel?: string;
}

const AVAILABLE_TOOLS: readonly ToolItem[] = [
  {
    title: 'Veinry CLI (vein)',
    description:
      'CLI (@veinry/cli) for Bedrock addon, behavior pack, and resource pack workflows: project scaffolding (init, add, remove), JSON/JSONC and manifest validation (validate), esbuild TypeScript bundling (build), live hot-reload over encrypted WebSocket (dev), .mcpack/.mcaddon archiving (package), and path diagnostics (doctor).',
    status: 'Available',
    icon: Terminal,
    meta: 'npm install -g @veinry/cli',
    href: 'https://github.com/Veinry/tooling',
    hrefLabel: 'Veinry/tooling on GitHub',
  },
  {
    title: 'Creator Studio Pack & Manifest Checks',
    description:
      'Built-in browser inspection when uploading versions in Creator Studio: reads manifest.json headers, detects pack type and compatible Bedrock versions, verifies PNG skin dimensions, and records SHA-256 checksums.',
    status: 'Available',
    icon: FileCheck2,
  },
];

const PLANNED_TOOLS: readonly ToolItem[] = [
  {
    title: 'CLI Hub Publishing (vein auth & vein publish)',
    description:
      'Token-based authentication and direct release uploads to Veinry from local terminals or GitHub Actions CI workflows.',
    status: 'Planned',
    icon: UploadCloud,
  },
  {
    title: 'Texture, PBR & Skin Asset Checks',
    description:
      'Local CLI validation for Bedrock texture atlas references, Vibrant Visuals / Deferred PBR texture sets, and skin PNG geometry.',
    status: 'Planned',
    icon: Palette,
  },
  {
    title: 'Script API Starter Presets',
    description:
      'Additional project templates and basic test scaffolding for @minecraft/server and @minecraft/server-ui add-ons.',
    status: 'Planned',
    icon: Code2,
  },
];

function ToolCard({ tool }: { tool: ToolItem }) {
  const Icon = tool.icon;
  const isAvailable = tool.status === 'Available';

  return (
    <div className="mc-panel flex flex-col justify-between p-5 space-y-4">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xs border-2 border-border bg-icon-bg text-accent">
            <Icon className="h-5 w-5" />
          </div>
          <span
            className={`mc-slot inline-flex items-center gap-1.5 px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase ${
              isAvailable ? 'border-status-ok/40 text-status-ok' : 'text-logo-secondary'
            }`}
          >
            {isAvailable && <CheckCircle2 className="h-3 w-3 shrink-0" />}
            <span>{tool.status}</span>
          </span>
        </div>

        <h3 className="text-lg font-extrabold text-main">{tool.title}</h3>
        <p className="text-sm leading-relaxed text-muted">{tool.description}</p>
      </div>

      {(tool.meta || tool.href) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          {tool.meta ? (
            <code className="mc-slot px-2.5 py-1 font-mono text-xs font-semibold text-accent">
              {tool.meta}
            </code>
          ) : (
            <span />
          )}
          {tool.href && (
            <a
              href={tool.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-mono text-xs font-bold text-accent hover:underline"
            >
              <span>{tool.hrefLabel ?? tool.href}</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            </a>
          )}
        </div>
      )}
    </div>
  );
}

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
          Tools available today for Minecraft: Bedrock Edition add-on development and packaging,
          alongside utilities currently planned for future releases.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <a
            href="https://github.com/Veinry/tooling"
            target="_blank"
            rel="noopener noreferrer"
            className="mc-btn-accent px-4 py-2 text-sm font-extrabold uppercase"
          >
            <Terminal className="h-4 w-4" />
            <span>Get Veinry CLI</span>
          </a>
          <Link to="/creator" className="mc-btn px-4 py-2 text-sm font-bold">
            <Layers className="h-4 w-4" />
            <span>Open Creator Studio</span>
          </Link>
          <Link to="/legal/rules" className="mc-btn px-4 py-2 text-sm font-bold">
            <span>Read Content Rules</span>
          </Link>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-black text-main">Available Now</h2>
          <span className="mc-slot px-2.5 py-0.5 font-mono text-xs font-bold text-status-ok">
            {AVAILABLE_TOOLS.length} READY
          </span>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {AVAILABLE_TOOLS.map((tool) => (
            <ToolCard key={tool.title} tool={tool} />
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-black text-main">Planned</h2>
          <span className="mc-slot px-2.5 py-0.5 font-mono text-xs font-bold text-logo-secondary">
            {PLANNED_TOOLS.length} PLANNED
          </span>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {PLANNED_TOOLS.map((tool) => (
            <ToolCard key={tool.title} tool={tool} />
          ))}
        </div>
      </section>

      <section className="mc-panel flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="flex items-center gap-3">
          <Cpu className="h-5 w-5 shrink-0 text-logo-secondary" />
          <p className="text-sm text-muted">
            Source code and issue tracking for Veinry developer tooling live in the MIT-licensed
            GitHub repository.
          </p>
        </div>
        <a
          href="https://github.com/Veinry/tooling"
          target="_blank"
          rel="noopener noreferrer"
          className="mc-btn px-4 py-2 text-xs font-bold"
        >
          Veinry/tooling on GitHub ↗
        </a>
      </section>
    </div>
  );
}
