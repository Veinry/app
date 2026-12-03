const TOOLING_ITEMS = [
  {
    tag: 'DOCS',
    title: 'Creator & Pack Guidelines',
    summary:
      'Packaging rules for .mcaddon and .mcpack archives, manifest.json UUID pairing, and @minecraft/server dependency declarations.',
    status: 'Planned',
  },
  {
    tag: 'CLI',
    title: 'Veinry Manifest Validator CLI',
    summary:
      'Local command-line checker to inspect Bedrock manifests, detect UUID collisions, and compute SHA-256 digests before publishing.',
    status: 'Planned',
  },
  {
    tag: 'API',
    title: 'OpenAPI & Registry Spec',
    summary:
      'REST JSON contract powering Veinry clients, catalog search queries, and creator asset verification workflows.',
    status: 'In Progress',
  },
  {
    tag: 'SDK',
    title: 'Bedrock Scripting Reference',
    summary:
      'Version compatibility matrix for @minecraft/server, @minecraft/server-ui, and Vibrant Visuals shader manifests.',
    status: 'Planned',
  },
];

export function ToolingPage() {
  return (
    <div className="space-y-8">
      <section className="mc-panel p-6 sm:p-8">
        <span className="mc-slot inline-block px-2.5 py-1 font-mono text-[11px] font-bold tracking-wider text-logo-secondary uppercase">
          Developers & Creators
        </span>
        <h1 className="mt-3 text-3xl font-black tracking-tight text-main">
          Veinry Tooling & Docs
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
          Documentation, CLI utilities, and Bedrock validation tools built for add-on creators and
          open-source contributors.
        </p>
      </section>

      <section className="grid gap-5 md:grid-cols-2">
        {TOOLING_ITEMS.map((item) => (
          <article key={item.title} className="mc-panel flex flex-col justify-between p-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="mc-slot px-2 py-0.5 font-mono text-[10px] font-bold text-accent">
                  {item.tag}
                </span>
                <span className="font-mono text-[10px] text-muted uppercase">{item.status}</span>
              </div>
              <h2 className="mt-3 text-base font-extrabold text-main">{item.title}</h2>
              <p className="mt-2 text-xs leading-relaxed text-muted">{item.summary}</p>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
