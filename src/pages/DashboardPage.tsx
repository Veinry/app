import {
  BarChart3,
  Building2,
  FolderKanban,
  LayoutDashboard,
  Wallet,
} from "lucide-react";
import { Link } from "../router/Router";

export type DashboardSection =
  "overview" | "projects" | "organizations" | "analytics" | "revenue";

const DASHBOARD_NAV: Array<{
  id: DashboardSection;
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
}> = [
  {
    id: "overview",
    label: "Dashboard",
    to: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    id: "projects",
    label: "Projects",
    to: "/dashboard/projects",
    icon: FolderKanban,
  },
  {
    id: "organizations",
    label: "Organizations",
    to: "/dashboard/organizations",
    icon: Building2,
  },
  {
    id: "analytics",
    label: "Analytics",
    to: "/dashboard/analytics",
    icon: BarChart3,
  },
  { id: "revenue", label: "Revenue", to: "/dashboard/revenue", icon: Wallet },
];

export function DashboardPage({ section }: { section: DashboardSection }) {
  return (
    <div className="grid w-full gap-6 md:grid-cols-[260px_1fr]">
      <aside
        className="mc-panel h-fit p-4 space-y-2"
        aria-label="Dashboard Navigation"
      >
        <h2 className="px-2 font-mono text-xs font-extrabold tracking-widest text-logo-secondary uppercase">
          Creator
        </h2>
        <nav className="mt-2 space-y-1">
          {DASHBOARD_NAV.map((item) => {
            const active = section === item.id;
            const Icon = item.icon;
            return (
              <Link
                key={item.id}
                to={item.to}
                className={`flex items-center gap-2.5 rounded-xs border-2 px-3 py-2 text-base font-bold transition ${
                  active
                    ? "border-accent/60 bg-icon-bg text-accent"
                    : "border-transparent text-muted hover:border-border hover:bg-icon-bg hover:text-main"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>

      <section className="mc-panel min-w-0 p-6">
        {section === "overview" && (
          <div className="space-y-4">
            <span className="mc-slot inline-block px-2.5 py-1 font-mono text-xs font-bold text-accent uppercase">
              Overview
            </span>
            <h1 className="text-2xl font-black text-main">Creator Dashboard</h1>
            <p className="text-base text-muted">
              Manage your published Bedrock packs, team organizations, download
              analytics, and revenue pool payouts from one workspace.
            </p>
          </div>
        )}

        {section === "projects" && (
          <div className="space-y-4">
            <span className="mc-slot inline-block px-2.5 py-1 font-mono text-xs font-bold text-accent uppercase">
              Slice #3
            </span>
            <h1 className="text-2xl font-black text-main">Projects</h1>
            <p className="text-base text-muted">
              Upload, validate (<code className="text-main">manifest.json</code>{" "}
              UUID &amp; <code className="text-main">@minecraft/server</code>{" "}
              checks), and publish <code className="text-main">.mcaddon</code> /{" "}
              <code className="text-main">.mcpack</code> releases.
            </p>
          </div>
        )}

        {section === "organizations" && (
          <div className="space-y-4">
            <span className="mc-slot inline-block px-2.5 py-1 font-mono text-xs font-bold text-logo-secondary uppercase">
              Teams
            </span>
            <h1 className="text-2xl font-black text-main">Organizations</h1>
            <p className="text-base text-muted">
              Collaborate with co-creators, manage shared project permissions,
              and configure collaborator revenue splits.
            </p>
          </div>
        )}

        {section === "analytics" && (
          <div className="space-y-4">
            <span className="mc-slot inline-block px-2.5 py-1 font-mono text-xs font-bold text-logo-secondary uppercase">
              Metrics
            </span>
            <h1 className="text-2xl font-black text-main">Analytics</h1>
            <p className="text-base text-muted">
              Deduplicated download metrics, version adoption, and platform
              breakdowns across Windows, Linux, Android, and Web.
            </p>
          </div>
        )}

        {section === "revenue" && (
          <div className="space-y-4">
            <span className="mc-slot inline-block px-2.5 py-1 font-mono text-xs font-bold text-status-ok uppercase">
              Monetization
            </span>
            <h1 className="text-2xl font-black text-main">Revenue</h1>
            <p className="text-base text-muted">
              Ad revenue pool distributions, collaborator splits, and
              double-entry ledger payout history.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
