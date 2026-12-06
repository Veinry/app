import { BookOpen, Copyright, FileText, Lock, Scale, ShieldCheck } from 'lucide-react';
import { Link } from '../router/Router';

export type LegalSection = 'content-rules' | 'terms' | 'privacy' | 'copyright';

const LEGAL_NAV: Array<{
  id: LegalSection;
  label: string;
  to: string;
  icon: typeof FileText;
}> = [
  { id: 'content-rules', label: 'Content Rules', to: '/legal/rules', icon: ShieldCheck },
  { id: 'terms', label: 'Terms of Use', to: '/legal/terms', icon: FileText },
  { id: 'privacy', label: 'Privacy Policy', to: '/legal/privacy', icon: Lock },
  { id: 'copyright', label: 'Copyright & DMCA', to: '/legal/copyright', icon: Copyright },
];

export function resolveLegalSection(pathname: string): LegalSection | null {
  if (pathname === '/legal' || pathname === '/legal/') return 'content-rules';
  if (pathname === '/legal/rules' || pathname === '/legal/content-rules') return 'content-rules';
  if (pathname === '/legal/terms' || pathname === '/legal/terms-of-use') return 'terms';
  if (pathname === '/legal/privacy' || pathname === '/legal/privacy-policy') return 'privacy';
  if (pathname === '/legal/copyright' || pathname === '/legal/dmca') return 'copyright';
  return null;
}

export function LegalPage({ section }: { section: LegalSection }) {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="mc-panel p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-accent">
              <Scale className="h-4 w-4" />
              <span>Veinry Legal &amp; Platform Policies</span>
            </div>
            <h1 className="mt-1 text-2xl font-black text-main sm:text-3xl">
              {section === 'content-rules' && 'Content Rules'}
              {section === 'terms' && 'Terms of Use'}
              {section === 'privacy' && 'Privacy Policy'}
              {section === 'copyright' && 'Copyright & DMCA Policy'}
            </h1>
            <p className="mt-1 text-sm text-muted">
              Last updated: December 2026
            </p>
          </div>
          <Link to="/discover/addons" className="mc-btn px-4 py-2 text-xs font-bold">
            <BookOpen className="h-4 w-4" />
            <span>Browse Projects</span>
          </Link>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-[240px_1fr]">
        <aside className="mc-panel h-fit p-3">
          <nav aria-label="Legal Navigation" className="space-y-1">
            {LEGAL_NAV.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <Link
                  key={item.id}
                  to={item.to}
                  className={`flex items-center gap-2.5 rounded-xs border-2 px-3 py-2 text-sm font-bold transition ${
                    active
                      ? 'border-accent/60 bg-icon-bg text-accent'
                      : 'border-transparent text-muted hover:border-border hover:bg-icon-bg hover:text-main'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </aside>

        <article className="mc-panel p-6 space-y-6 text-base leading-relaxed text-muted">
          {section === 'content-rules' && (
            <>
              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">1. Supported Bedrock Content</h2>
                <p>
                  Veinry hosts community-created content strictly for Minecraft: Bedrock Edition,
                  including add-ons, resource packs, behavior packs, shaders, worlds, schematics
                  (<code className="font-mono text-sm text-main">.mcstructure</code>), and PNG skins.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">2. Prohibited Submissions</h2>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    Pirated, cracked, or modified Minecraft APK/APPX/GDK binaries, license
                    bypassers, or copyrighted game assets extracted directly from Mojang/Microsoft.
                  </li>
                  <li>
                    Malware, obfuscated scripts designed to steal tokens or credentials, or
                    unauthorized executables.
                  </li>
                  <li>
                    Stolen or re-uploaded packs, textures, worlds, or skins without permission from
                    the original creator or a compatible open license.
                  </li>
                  <li>
                    Explicit NSFW/adult content, hate speech, harassment, doxxing, or deceptive
                    download links and spam.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">3. Quality &amp; Metadata Accuracy</h2>
                <p>
                  Uploaded archives must match their declared project category, include accurate
                  Bedrock compatibility tags, declare dependencies truthfully, and accurately state
                  the project license. Misleading titles, fake screenshots, or duplicate spam
                  submissions may be rejected or taken down by moderators.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">4. Moderation Enforcement</h2>
                <p>
                  Moderators review submissions and may reject, take down, or remove specific
                  versions or media assets that violate these rules. Repeated or severe violations
                  can result in account suspension.
                </p>
              </section>
            </>
          )}

          {section === 'terms' && (
            <>
              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">1. Acceptance of Terms</h2>
                <p>
                  By accessing Veinry Web or using the Veinry Launcher, you agree to these Terms of
                  Use and our <Link to="/legal/rules" className="text-accent hover:underline">Content Rules</Link>.
                  If you do not agree, do not use the service.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">2. Accounts &amp; Conduct</h2>
                <p>
                  You are responsible for safeguarding your account credentials, API tokens, and
                  two-factor recovery codes. Impersonation of Veinry staff, Mojang AB, Microsoft, or
                  other creators, as well as automated abuse or bypassing rate/verification controls,
                  is prohibited.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">3. Creator Content &amp; License</h2>
                <p>
                  You retain ownership of the original projects and media you upload to Veinry. By
                  publishing a project, you grant Veinry a non-exclusive, worldwide, royalty-free
                  license to host, validate, convert preview thumbnails, and distribute your
                  submitted files to users according to the project&apos;s visibility settings.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">4. Minecraft Ownership &amp; Launcher Use</h2>
                <p>
                  The Veinry Launcher requires a legitimate copy of Minecraft: Bedrock Edition
                  purchased through the official store for your platform (Microsoft Store / Xbox on
                  Windows &amp; Linux, or Google Play Store / licensed Google Play account on
                  Android). Veinry does not provide or distribute Minecraft game files.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">5. Disclaimer &amp; Liability</h2>
                <p>
                  Veinry is provided &ldquo;as is&rdquo; without warranties of uninterrupted
                  availability. Veinry is not responsible for third-party add-ons, world
                  corruption, or third-party service outages.
                </p>
              </section>
            </>
          )}

          {section === 'privacy' && (
            <>
              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">1. Data We Collect</h2>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    <strong className="text-main">Account Data:</strong> Username, email address,
                    hashed password (Argon2id), optional bio, avatar image, and linked OAuth
                    provider identifiers (Google, GitHub, or Discord).
                  </li>
                  <li>
                    <strong className="text-main">Security &amp; Session Data:</strong> Active
                    refresh session metadata (User-Agent, timestamps), 2FA status, API token
                    metadata, and Cloudflare Turnstile verification tokens during form submissions.
                  </li>
                  <li>
                    <strong className="text-main">Aggregated Usage Metrics:</strong> Deduplicated
                    daily project view and download counts without third-party ad-tracking cookies.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">2. Local Launcher Credentials</h2>
                <p>
                  On desktop and Android, your Xbox Live / Microsoft Store tokens and Google Play
                  session tokens used to launch or switch your legitimately owned Minecraft versions
                  are stored locally on your device (encrypted via Android KeyStore on Android or
                  local launcher storage on desktop) and are never uploaded to Veinry servers.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">3. Storage &amp; Infrastructure</h2>
                <p>
                  Uploaded packs and media are stored on Cloudflare R2 and served through our CDN.
                  Account and project records are stored in PostgreSQL and Redis/Valkey.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">4. Your Rights (Export &amp; Deletion)</h2>
                <p>
                  You can export a JSON copy of your account data or permanently delete your Veinry
                  account at any time from{' '}
                  <Link to="/settings/security" className="text-accent hover:underline">
                    Account Security Settings
                  </Link>
                  .
                </p>
              </section>
            </>
          )}

          {section === 'copyright' && (
            <>
              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">1. Creator Copyright &amp; Open Source</h2>
                <p>
                  Veinry respects the intellectual property rights of creators and open-source
                  authors. The Veinry Launcher and web frontend are licensed under the{' '}
                  <strong className="text-main">GNU General Public License v3.0 only (GPL-3.0-only)</strong>,
                  and third-party Apache-2.0 Android components are documented in{' '}
                  <code className="font-mono text-sm text-main">THIRD_PARTY_NOTICES.md</code>.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">2. Brand &amp; Trademark Notice</h2>
                <p>
                  Veinry is an independent community project. It is not an official Minecraft
                  product and is not approved by, endorsed by, or associated with Mojang AB or
                  Microsoft Corporation. &ldquo;Minecraft&rdquo; is a trademark of Mojang AB.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">3. Reporting Copyright Infringement (DMCA)</h2>
                <p>
                  If you believe a project or asset hosted on Veinry infringes your copyright,
                  please report the specific project URL, proof of original authorship or licensing
                  authority, and contact details to the Veinry moderation team via our{' '}
                  <a
                    href="https://github.com/Veinry"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-accent hover:underline"
                  >
                    GitHub organization
                  </a>
                  . Verified infringing content will be removed promptly.
                </p>
              </section>
            </>
          )}
        </article>
      </div>
    </div>
  );
}
