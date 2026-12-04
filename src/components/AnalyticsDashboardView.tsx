import { useMemo, useState } from 'react';
import {
  BarChart3,
  Download,
  ExternalLink,
  Eye,
  Heart,
  Monitor,
  Settings,
  Smartphone,
  Terminal,
  Globe,
} from 'lucide-react';
import type { AnalyticsOverviewResponse } from '../api/client';
import { SelectInput, type SelectOption } from './CustomInputs';
import { getDiscoverCategory } from '../constants/discover';
import { Link } from '../router/Router';

export type AnalyticsDaysOption = 7 | 30 | 90;

export function AnalyticsDashboardView({
  data,
  loading,
  error,
  days,
  onDaysChange,
  projectOptions,
  selectedProjectId,
  onProjectChange,
}: {
  data: AnalyticsOverviewResponse | null;
  loading: boolean;
  error: string | null;
  days: AnalyticsDaysOption;
  onDaysChange: (days: AnalyticsDaysOption) => void;
  projectOptions?: readonly SelectOption<string>[];
  selectedProjectId?: string;
  onProjectChange?: (projectId: string) => void;
}) {
  const [chartMetric, setChartMetric] = useState<'downloads' | 'views'>('downloads');

  const maxChartValue = useMemo(() => {
    if (!data || data.daily_series.length === 0) return 1;
    let maxVal = 0;
    for (const pt of data.daily_series) {
      const val = chartMetric === 'downloads' ? pt.downloads : pt.views;
      if (val > maxVal) maxVal = val;
    }
    return Math.max(1, maxVal);
  }, [chartMetric, data]);

  const totalPlatformDownloads = useMemo(() => {
    if (!data) return 0;
    const p = data.platform_breakdown;
    return p.web + p.windows + p.linux + p.android;
  }, [data]);

  const platformRows = useMemo(() => {
    const p = data?.platform_breakdown ?? { web: 0, windows: 0, linux: 0, android: 0 };
    return [
      { id: 'web', label: 'Web', count: p.web, icon: Globe },
      { id: 'windows', label: 'Windows', count: p.windows, icon: Monitor },
      { id: 'linux', label: 'Linux', count: p.linux, icon: Terminal },
      { id: 'android', label: 'Android', count: p.android, icon: Smartphone },
    ] as const;
  }, [data]);

  return (
    <div className="space-y-6">
      {/* Filter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {projectOptions && onProjectChange ? (
          <div className="w-full sm:w-64">
            <SelectInput
              ariaLabel="Filter analytics by project"
              value={selectedProjectId ?? 'all'}
              options={projectOptions}
              onChange={onProjectChange}
            />
          </div>
        ) : (
          <div />
        )}

        <div
          role="group"
          aria-label="Analytics time range"
          className="mc-slot inline-flex items-center gap-1 p-1"
        >
          {([7, 30, 90] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => onDaysChange(opt)}
              className={`cursor-pointer rounded-xs px-3 py-1 font-mono text-xs font-bold transition ${
                days === opt
                  ? 'bg-accent text-accent-text'
                  : 'text-muted hover:bg-surface hover:text-main'
              }`}
            >
              {opt}d
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="border-2 border-status-err/45 bg-status-err/10 px-3 py-2 text-base text-status-err"
        >
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="mc-slot h-24 animate-pulse" />
            ))}
          </div>
          <div className="mc-panel-muted h-52 animate-pulse" />
        </div>
      ) : data ? (
        <>
          {/* KPI Summary Row */}
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="mc-slot px-4 py-3">
              <dt className="flex items-center gap-1.5 font-mono text-xs font-bold text-muted uppercase">
                <Eye className="h-3.5 w-3.5 text-accent" />
                <span>{data.days}d Views</span>
              </dt>
              <dd className="mt-1 font-mono text-2xl font-black text-main">
                {data.period_views.toLocaleString()}
              </dd>
              <p className="mt-1 font-mono text-xs text-muted">
                {data.period_unique_views.toLocaleString()} unique visitors
              </p>
            </div>

            <div className="mc-slot px-4 py-3">
              <dt className="flex items-center gap-1.5 font-mono text-xs font-bold text-muted uppercase">
                <Download className="h-3.5 w-3.5 text-accent" />
                <span>{data.days}d Downloads</span>
              </dt>
              <dd className="mt-1 font-mono text-2xl font-black text-accent">
                {data.period_downloads.toLocaleString()}
              </dd>
              <p className="mt-1 font-mono text-xs text-muted">
                {data.period_unique_downloads.toLocaleString()} unique •{' '}
                {data.total_downloads.toLocaleString()} all-time
              </p>
            </div>

            <div className="mc-slot px-4 py-3">
              <dt className="flex items-center gap-1.5 font-mono text-xs font-bold text-muted uppercase">
                <BarChart3 className="h-3.5 w-3.5 text-logo-secondary" />
                <span>Top Bedrock</span>
              </dt>
              <dd className="mt-1 truncate font-mono text-2xl font-black text-logo-secondary">
                {data.top_bedrock_versions[0]?.version ?? '—'}
              </dd>
              <p className="mt-1 font-mono text-xs text-muted">
                {data.top_bedrock_versions[0]
                  ? `${data.top_bedrock_versions[0].downloads.toLocaleString()} downloads`
                  : 'No versioned downloads yet'}
              </p>
            </div>

            <div className="mc-slot px-4 py-3">
              <dt className="flex items-center gap-1.5 font-mono text-xs font-bold text-muted uppercase">
                <Heart className="h-3.5 w-3.5 text-accent" />
                <span>Followers</span>
              </dt>
              <dd className="mt-1 font-mono text-2xl font-black text-main">
                {data.total_follows.toLocaleString()}
              </dd>
              <p className="mt-1 font-mono text-xs text-muted">
                {data.total_views.toLocaleString()} all-time views
              </p>
            </div>
          </dl>

          {/* Daily Activity Chart */}
          <div className="mc-panel-muted p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-main">
                  Daily {chartMetric === 'downloads' ? 'Downloads' : 'Views'} ({data.days}d)
                </h2>
                <p className="text-xs text-muted">
                  Deduplicated daily activity across your published releases.
                </p>
              </div>
              <div className="mc-slot inline-flex items-center gap-1 p-1">
                <button
                  type="button"
                  onClick={() => setChartMetric('downloads')}
                  className={`cursor-pointer rounded-xs px-2.5 py-1 font-mono text-xs font-bold transition ${
                    chartMetric === 'downloads'
                      ? 'bg-accent text-accent-text'
                      : 'text-muted hover:text-main'
                  }`}
                >
                  Downloads
                </button>
                <button
                  type="button"
                  onClick={() => setChartMetric('views')}
                  className={`cursor-pointer rounded-xs px-2.5 py-1 font-mono text-xs font-bold transition ${
                    chartMetric === 'views'
                      ? 'bg-accent text-accent-text'
                      : 'text-muted hover:text-main'
                  }`}
                >
                  Views
                </button>
              </div>
            </div>

            <div
              role="img"
              aria-label={`Daily ${chartMetric} bar chart over ${data.days} days`}
              className="flex h-40 items-end gap-1 rounded-xs border border-border bg-icon-bg p-3"
            >
              {data.daily_series.map((pt) => {
                const value = chartMetric === 'downloads' ? pt.downloads : pt.views;
                const pct = value === 0 ? 4 : Math.max(8, Math.round((value / maxChartValue) * 100));
                return (
                  <div
                    key={pt.date}
                    title={`${pt.date}: ${pt.downloads} downloads (${pt.unique_downloads} unique) • ${pt.views} views (${pt.unique_views} unique)`}
                    className="group flex h-full flex-1 flex-col justify-end"
                  >
                    <div
                      style={{ height: `${pct}%` }}
                      className={`w-full rounded-xs transition ${
                        value > 0
                          ? 'bg-accent/80 group-hover:bg-accent'
                          : 'bg-surface/60 group-hover:bg-surface'
                      }`}
                    />
                  </div>
                );
              })}
            </div>

            {data.daily_series.length > 0 && (
              <div className="flex items-center justify-between font-mono text-[11px] text-muted">
                <span>{data.daily_series[0].date}</span>
                <span>
                  {data.daily_series[Math.floor(data.daily_series.length / 2)].date}
                </span>
                <span>{data.daily_series[data.daily_series.length - 1].date}</span>
              </div>
            )}
          </div>

          {/* Platform Breakdown + Top Bedrock Versions */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="mc-panel-muted p-5 space-y-3">
              <h2 className="text-base font-extrabold text-main">Platform Breakdown ({data.days}d)</h2>
              <div className="space-y-2.5">
                {platformRows.map((row) => {
                  const Icon = row.icon;
                  const pct =
                    totalPlatformDownloads > 0
                      ? Math.round((row.count / totalPlatformDownloads) * 100)
                      : 0;
                  return (
                    <div key={row.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className="inline-flex items-center gap-2 font-bold text-main">
                          <Icon className="h-3.5 w-3.5 text-accent" />
                          <span>{row.label}</span>
                        </span>
                        <span className="text-muted">
                          {row.count.toLocaleString()} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-xs border border-border bg-icon-bg">
                        <div
                          className="h-full bg-accent transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mc-panel-muted p-5 space-y-3">
              <h2 className="text-base font-extrabold text-main">Top Bedrock Versions</h2>
              {data.top_bedrock_versions.length === 0 ? (
                <p className="text-sm text-muted">
                  No versioned Bedrock compatibility telemetry recorded yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {data.top_bedrock_versions.map((ver) => (
                    <div
                      key={ver.version}
                      className="mc-slot flex items-center justify-between gap-3 px-3 py-2 font-mono text-xs"
                    >
                      <span className="font-bold text-main">{ver.version}</span>
                      <span className="text-muted">
                        {ver.downloads.toLocaleString()} downloads • {ver.project_count} project(s)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Top Projects */}
          <div className="mc-panel-muted p-5 space-y-3">
            <h2 className="text-base font-extrabold text-main">Project Performance ({data.days}d)</h2>
            {data.top_projects.length === 0 ? (
              <p className="text-sm text-muted">No projects found in this scope.</p>
            ) : (
              <div className="overflow-hidden rounded-xs border border-border bg-sidebar/50 divide-y divide-border">
                {data.top_projects.map((proj) => (
                  <div
                    key={proj.id}
                    className="flex flex-col gap-3 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {proj.icon_url ? (
                        <img
                          src={proj.icon_url}
                          alt={proj.name}
                          className="mc-slot h-10 w-10 shrink-0 object-cover"
                        />
                      ) : (
                        <div className="mc-slot flex h-10 w-10 shrink-0 items-center justify-center font-mono text-xs font-black text-accent uppercase">
                          {proj.name.slice(0, 2)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/${proj.project_type}/${proj.slug}`}
                            className="truncate text-sm font-extrabold text-main hover:text-accent"
                          >
                            {proj.name}
                          </Link>
                          <span className="mc-slot px-1.5 py-0.5 font-mono text-[10px] text-muted uppercase">
                            {getDiscoverCategory(proj.project_type)?.label ?? proj.project_type}
                          </span>
                        </div>
                        <div className="font-mono text-xs text-muted">
                          {proj.period_views.toLocaleString()} views •{' '}
                          {proj.period_downloads.toLocaleString()} downloads (
                          {proj.period_unique_downloads.toLocaleString()} unique) •{' '}
                          {proj.total_follows.toLocaleString()} follows
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <Link
                        to={`/${proj.project_type}/${proj.slug}`}
                        className="mc-btn px-2.5 py-1 text-xs font-bold text-muted hover:text-main"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>View</span>
                      </Link>
                      <Link
                        to={`/${proj.project_type}/${proj.slug}/settings`}
                        className="mc-btn px-2.5 py-1 text-xs font-bold text-accent"
                      >
                        <Settings className="h-3.5 w-3.5" />
                        <span>Manage</span>
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
