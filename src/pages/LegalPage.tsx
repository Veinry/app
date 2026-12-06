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
                <h2 className="text-lg font-extrabold text-main">1. Supported Content &amp; File Limits</h2>
                <p>
                  Veinry hosts community-created content for Minecraft: Bedrock Edition across
                  seven categories: <strong className="text-main">addons</strong>,{' '}
                  <strong className="text-main">resource-packs</strong>,{' '}
                  <strong className="text-main">behavior-packs</strong>,{' '}
                  <strong className="text-main">shaders</strong>,{' '}
                  <strong className="text-main">worlds</strong>,{' '}
                  <strong className="text-main">schematics</strong>, and{' '}
                  <strong className="text-main">skins</strong>.
                </p>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    Accepted release formats: <code className="font-mono text-sm text-main">.mcaddon</code>,{' '}
                    <code className="font-mono text-sm text-main">.mcpack</code>,{' '}
                    <code className="font-mono text-sm text-main">.mcworld</code>,{' '}
                    <code className="font-mono text-sm text-main">.mcstructure</code>, and{' '}
                    <code className="font-mono text-sm text-main">.png</code> skin textures (up to
                    50 MB per uploaded version file).
                  </li>
                  <li>
                    Project icons and user/organization avatars accept PNG, JPEG, or WebP images up
                    to 2 MB; gallery screenshots accept PNG, JPEG, or WebP images up to 5 MB.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">2. Prohibited Content &amp; Security</h2>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    <strong className="text-main">Piracy &amp; Game Binaries:</strong> Do not upload
                    Minecraft APK, APPX, MSIXVC, or GDK game binaries, license bypassers, cracked
                    clients, or unmodified base game assets extracted from Mojang/Microsoft.
                  </li>
                  <li>
                    <strong className="text-main">Malware &amp; Deceptive Scripts:</strong> Do not
                    upload executables, obfuscated scripts intended to harvest credentials or tokens,
                    or packs that exploit client or server vulnerabilities maliciously.
                  </li>
                  <li>
                    <strong className="text-main">Uncredited Re-uploads:</strong> Do not re-upload
                    another creator&apos;s pack, texture, world, schematic, or skin unless the
                    original license explicitly permits redistribution and required attribution is
                    included.
                  </li>
                  <li>
                    <strong className="text-main">Harmful or Abusive Material:</strong> Explicit
                    sexual/NSFW content, hate speech, targeted harassment, doxxing, and spam or
                    misleading external redirect links are prohibited.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">3. Metadata, Dependencies &amp; Licensing</h2>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    Projects must use an accurate project type, honest summary and description,
                    authentic screenshots, and tested Minecraft: Bedrock Edition compatibility
                    versions.
                  </li>
                  <li>
                    Required or optional pack dependencies must be declared accurately so users and
                    the Veinry Launcher can resolve conflicts and prerequisites cleanly.
                  </li>
                  <li>
                    Every published project must specify a valid license identifier (such as MIT,
                    GPL-3.0-only, CC-BY-4.0, or All Rights Reserved) and honor any upstream license
                    terms for derivative works, ports, or translations.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">4. Review &amp; Moderation Actions</h2>
                <p>
                  Submitted projects are reviewed by Veinry moderators before public listing.
                  Moderators may reject submissions with feedback, take down published projects,
                  remove non-compliant version artifacts or gallery images, or suspend accounts for
                  repeated or severe violations. All moderation actions are recorded in the
                  platform moderation log.
                </p>
              </section>
            </>
          )}

          {section === 'terms' && (
            <>
              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">1. Scope &amp; Acceptance</h2>
                <p>
                  These Terms of Use govern your use of the Veinry website and the Veinry Launcher
                  (Windows, Linux, and Android). By creating an account, uploading content, or using
                  the launcher, you agree to these terms and the{' '}
                  <Link to="/legal/rules" className="text-accent hover:underline">
                    Content Rules
                  </Link>
                  . Veinry is an independent community project and is not affiliated with Mojang AB
                  or Microsoft Corporation.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">2. Accounts, Usernames &amp; Security</h2>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    You must provide accurate registration details and maintain the confidentiality of
                    your password, two-factor authentication secrets, recovery codes, and{' '}
                    <code className="font-mono text-sm text-main">vr_...</code> personal access
                    tokens.
                  </li>
                  <li>
                    Usernames must not impersonate Veinry staff, moderators, Mojang AB, Microsoft,
                    or other creators. Reserved administrative and system usernames are blocked.
                  </li>
                  <li>
                    Automated account creation, credential stuffing, scraping, or attempting to
                    bypass Cloudflare Turnstile verification or access controls is prohibited.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">3. Organizations &amp; Collaborators</h2>
                <p>
                  If you create or participate in an organization workspace, organization owners
                  are responsible for managing member permissions, project access, and internal
                  monetization weight settings. Veinry does not arbitrate private revenue or
                  ownership disputes between organization members.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">4. Content Ownership &amp; License to Veinry</h2>
                <p>
                  You retain all ownership rights to the original content you submit. By uploading
                  or publishing content on Veinry, you grant Veinry a non-exclusive, worldwide,
                  royalty-free license strictly to store, inspect manifests/archives, convert icons
                  and gallery thumbnails to WebP, and distribute your files to users in accordance
                  with your chosen visibility and moderation status. This license ends when you
                  delete the project or your account, subject to normal CDN cache expiration.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">5. Minecraft Ownership &amp; Launcher Usage</h2>
                <p>
                  The Veinry Launcher is a tool for managing isolated Bedrock profiles, packs, and
                  officially licensed Minecraft: Bedrock Edition installations. Launching Minecraft
                  requires a valid license owned by you through Microsoft Store / Xbox Live
                  (Windows and Linux) or Google Play Store / Mojang-signed official APKs verified
                  against your Google Play account (Android). Veinry does not distribute Minecraft
                  game binaries.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">6. Availability, Termination &amp; Disclaimer</h2>
                <p>
                  Veinry is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis
                  without warranties of uninterrupted uptime or fitness for a particular purpose. You
                  are advised to back up worlds before installing third-party add-ons or switching
                  versions. Veinry may suspend or terminate access for accounts that violate these
                  terms or applicable law.
                </p>
              </section>
            </>
          )}

          {section === 'privacy' && (
            <>
              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">1. Data Processed by Veinry Servers</h2>
                <p>
                  When you use Veinry Web or sign in to your Veinry Hub account inside the
                  launcher, the Veinry backend processes only the data required to operate accounts,
                  security, publishing, and moderation:
                </p>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    <strong className="text-main">Account &amp; Profile Data:</strong> Username,
                    email address, Argon2id password hash (when using password login), optional bio,
                    avatar URL, role, and username change cooldown timestamps.
                  </li>
                  <li>
                    <strong className="text-main">Linked OAuth Identities:</strong> Provider name
                    (Google, GitHub, or Discord), provider user ID, and provider email returned
                    during OAuth sign-in.
                  </li>
                  <li>
                    <strong className="text-main">Sessions &amp; Security:</strong> Active refresh
                    session IDs, User-Agent header strings, session creation times, two-factor
                    authentication status, personal access token hashes, and Cloudflare Turnstile
                    verification checks.
                  </li>
                  <li>
                    <strong className="text-main">Project &amp; Moderation Records:</strong>{' '}
                    Uploaded packs, images, metadata, project follows, and moderation audit logs.
                  </li>
                  <li>
                    <strong className="text-main">Aggregated Metrics:</strong> Redis-deduplicated
                    daily view and download counts per project. Veinry does not use third-party
                    advertising trackers or sell user data.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">2. Data Stored Locally on Your Device</h2>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    The Veinry Launcher stores your local profiles, version paths, pack links, and
                    preferences in a local SQLite database (
                    <code className="font-mono text-sm text-main">veinry-launcher.db</code>).
                  </li>
                  <li>
                    Xbox Live / Microsoft Store sessions (desktop) and Google Play sessions
                    (Android, encrypted via Android KeyStore in{' '}
                    <code className="font-mono text-sm text-main">PlayAccountStore</code>) remain
                    on your device and are never transmitted to Veinry servers.
                  </li>
                  <li>
                    If Discord Rich Presence is enabled in desktop settings, only your active
                    profile/game status is sent locally to the Discord desktop client.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">3. Infrastructure &amp; Third-Party Services</h2>
                <p>
                  Veinry Web runs on Cloudflare Pages, uploaded media and packs are stored on
                  Cloudflare R2 and delivered through Cloudflare Edge Cache, and account/project
                  data is stored in PostgreSQL and Redis/Valkey. Requests to OAuth providers
                  (Google, GitHub, Discord), Cloudflare Turnstile, Microsoft/Xbox Live, or Google
                  Play are subject to each provider&apos;s own privacy policy.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">4. Data Retention, Export &amp; Deletion</h2>
                <p>
                  You can inspect and revoke individual active sessions, download a JSON export of
                  your account data, or permanently delete your Veinry account at any time in{' '}
                  <Link to="/settings/security" className="text-accent hover:underline">
                    Account Security Settings
                  </Link>
                  . Immutable CDN object caches for previously public assets expire according to
                  cache TTL policies.
                </p>
              </section>
            </>
          )}

          {section === 'copyright' && (
            <>
              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">1. Veinry Software Licensing</h2>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    The Veinry web frontend and Tauri cross-platform launcher are open-source
                    software licensed under the{' '}
                    <strong className="text-main">
                      GNU General Public License v3.0 only (GPL-3.0-only)
                    </strong>
                    .
                  </li>
                  <li>
                    Adapted Apache-2.0 Android compatibility components from{' '}
                    <code className="font-mono text-sm text-main">LiteLDev/LeviLauncher-Android</code>{' '}
                    and MIT-referenced Linux Wine GDK compatibility tooling from{' '}
                    <code className="font-mono text-sm text-main">Wyze3306/BedrockOnLinux</code>{' '}
                    are credited in{' '}
                    <code className="font-mono text-sm text-main">THIRD_PARTY_NOTICES.md</code>.
                  </li>
                  <li>
                    The <code className="font-mono text-sm text-main">veinry-core</code> backend API
                    is proprietary software with all rights reserved.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">2. Creator Intellectual Property</h2>
                <p>
                  Creators retain copyright over their original add-ons, textures, shaders, worlds,
                  schematics, and skins. Uploading content you do not own or lack permission to
                  redistribute is strictly prohibited under our{' '}
                  <Link to="/legal/rules" className="text-accent hover:underline">
                    Content Rules
                  </Link>
                  .
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">3. Trademark &amp; Non-Affiliation</h2>
                <p>
                  Veinry is an independent project. It is not an official Minecraft product and is
                  not approved by, endorsed by, or associated with Mojang AB or Microsoft
                  Corporation. &ldquo;Minecraft&rdquo; and &ldquo;Minecraft: Bedrock Edition&rdquo;
                  are trademarks of Mojang AB.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-extrabold text-main">4. Copyright &amp; DMCA Takedown Requests</h2>
                <p>
                  If you are a copyright owner (or authorized agent) and believe content hosted on
                  Veinry infringes your copyright, please submit a report through the official{' '}
                  <a
                    href="https://github.com/Veinry"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-accent hover:underline"
                  >
                    Veinry GitHub organization
                  </a>{' '}
                  containing:
                </p>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>The exact Veinry project URL(s) or version file(s) at issue.</li>
                  <li>
                    Identification of the original copyrighted work and evidence of ownership or
                    license authority.
                  </li>
                  <li>
                    Your contact details and a good-faith statement that the disputed use is not
                    authorized by the copyright owner, its agent, or the law.
                  </li>
                </ul>
                <p>
                  Verified infringing projects or files will be taken down and logged by moderation.
                </p>
              </section>
            </>
          )}
        </article>
      </div>
    </div>
  );
}
