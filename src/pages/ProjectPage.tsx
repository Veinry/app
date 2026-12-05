import { useEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Filter,
  Globe,
  Heart,
  Layers,
  Link2,
  Lock,
  MessageSquare,
  Monitor,
  RotateCcw,
  Scale,
  Server,
  Settings,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  trackProjectDownload,
  trackProjectView,
  type ProjectDetail,
  type ProjectEnvironment,
  type ProjectType,
  type ProjectVersionItem,
  type VersionChannel,
} from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { useLauncher } from "../launcher/LauncherContext";
import { usePlatform } from "../platform/context";
import type { ProfileSummary } from "../platform/types";
import {
  AvatarChip,
  SelectInput,
  type SelectOption,
} from "../components/CustomInputs";
import { MarkdownView } from "../components/MarkdownView";
import { Skin3DViewer } from "../components/Skin3DViewer";
import { StatusBadge } from "../components/StatusBadge";
import { getDiscoverCategory, getProjectTypeCapabilities } from "../constants/discover";
import { Link } from "../router/Router";
import { formatProjectSeoTitle } from "../seo/routeMeta";

const VERSIONS_PER_PAGE = 15;
const CHANGELOG_PER_PAGE = 10;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatCompactCount(count: number): string {
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}M`;
  }
  if (count >= 1_000) {
    return `${(count / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  }
  return String(count);
}

function formatDateShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatRelativeShort(iso: string): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return iso;
  const diffSeconds = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSeconds < 60) return "just now";
  const mins = Math.floor(diffSeconds / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  const years = Math.floor(days / 365);
  return `${years}y ago`;
}

function channelBadgeMeta(channel: VersionChannel): {
  letter: string;
  badgeClass: string;
  barClass: string;
  dotClass: string;
} {
  if (channel === "beta") {
    return {
      letter: "B",
      badgeClass: "bg-status-exp/20 text-status-exp border-status-exp/40",
      barClass: "bg-status-exp",
      dotClass: "bg-status-exp",
    };
  }
  if (channel === "alpha") {
    return {
      letter: "A",
      badgeClass: "bg-status-err/20 text-status-err border-status-err/40",
      barClass: "bg-status-err",
      dotClass: "bg-status-err",
    };
  }
  return {
    letter: "R",
    badgeClass: "bg-status-ok/20 text-status-ok border-status-ok/40",
    barClass: "bg-status-ok",
    dotClass: "bg-status-ok",
  };
}

function environmentLabel(env: ProjectEnvironment): string {
  switch (env) {
    case "client_or_server":
      return "Client or Server";
    case "client_only":
      return "Client Only";
    case "server_only":
      return "Server Only";
    default:
      return "Client & Server";
  }
}

function EnvironmentIcon({ env }: { env: ProjectEnvironment }) {
  if (env === "client_only")
    return <Monitor className="h-3.5 w-3.5 shrink-0" />;
  if (env === "server_only") return <Server className="h-3.5 w-3.5 shrink-0" />;
  return <Globe className="h-3.5 w-3.5 shrink-0" />;
}

function linkIcon(label: string) {
  const lower = label.toLowerCase();
  if (lower.includes("issue"))
    return <AlertTriangle className="h-4 w-4 shrink-0 text-muted" />;
  if (lower.includes("source"))
    return <Code2 className="h-4 w-4 shrink-0 text-muted" />;
  if (lower.includes("wiki"))
    return <BookOpen className="h-4 w-4 shrink-0 text-muted" />;
  if (lower.includes("discord"))
    return <MessageSquare className="h-4 w-4 shrink-0 text-muted" />;
  return <ExternalLink className="h-4 w-4 shrink-0 text-muted" />;
}

function buildAutoChangelogMarkdown(ver: ProjectVersionItem): string {
  const trimmed = ver.changelog.trim();
  if (trimmed.length > 0) return trimmed;
  const lines = [
    `- Released \`${ver.file_name}\` (${formatBytes(ver.file_size)})`,
  ];
  if (ver.game_versions.length > 0) {
    lines.push(`- Compatible with Bedrock ${ver.game_versions.join(", ")}`);
  }
  if (ver.dependencies && ver.dependencies.length > 0) {
    const depNames = ver.dependencies
      .map((d) => `${d.name} (${d.dependency_type})`)
      .join(", ");
    lines.push(`- Dependencies: ${depNames}`);
  }
  return lines.join("\n");
}

export function ProjectPage({
  projectType,
  slug,
  projectRouteFetcher,
}: {
  projectType: ProjectType;
  slug: string;
  projectRouteFetcher?: (
    projectType: ProjectType,
    slug: string,
  ) => Promise<ProjectDetail>;
}) {
  const { bridge, capabilities } = usePlatform();
  const { activeProfileId, refreshLauncher } = useLauncher();
  const {
    status: authStatus,
    getProjectByRoute,
    followProject,
    unfollowProject,
  } = useAuth();
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const trackedViewProjectIdRef = useRef<string | null>(null);
  const [activeTab, setActiveTab] = useState<
    "description" | "changelog" | "versions" | "gallery"
  >("description");
  const [channelFilter, setChannelFilter] = useState<"all" | VersionChannel>(
    "all",
  );
  const [gameVersionFilter, setGameVersionFilter] = useState<string>("all");
  const [versionsPage, setVersionsPage] = useState(1);
  const [changelogPage, setChangelogPage] = useState(1);
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [downloadModalClosing, setDownloadModalClosing] = useState(false);
  const [downloadBedrockVersion, setDownloadBedrockVersion] =
    useState<string>("all");
  const [downloadChannel, setDownloadChannel] = useState<
    "all" | VersionChannel
  >("all");
  const [selectedMatchedVersionId, setSelectedMatchedVersionId] =
    useState<string>("");
  const [galleryPreviewIndex, setGalleryPreviewIndex] = useState<number | null>(
    null,
  );
  const [galleryZoom, setGalleryZoom] = useState<number>(1);
  const [galleryPan, setGalleryPan] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const [isDraggingPan, setIsDraggingPan] = useState(false);
  const dragOriginRef = useRef<{
    pointerX: number;
    pointerY: number;
    panX: number;
    panY: number;
    moved: boolean;
  } | null>(null);
  const lightboxRef = useRef<HTMLDivElement | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);
  const [showStickyBar, setShowStickyBar] = useState(false);
  const [showAllBedrockVersions, setShowAllBedrockVersions] = useState(false);
  const [skinModel, setSkinModel] = useState<"classic" | "slim">("classic");
  const [showOuterLayer, setShowOuterLayer] = useState(true);
  const [skinViewPreset, setSkinViewPreset] = useState<{
    yaw: number;
    pitch: number;
    nonce: number;
  }>({ yaw: -26, pitch: 12, nonce: 0 });
  const [copiedShaId, setCopiedShaId] = useState<string | null>(null);
  const [openDepsVersionId, setOpenDepsVersionId] = useState<string | null>(null);
  const [launcherProfiles, setLauncherProfiles] = useState<ProfileSummary[]>([]);
  const [selectedInstallProfileId, setSelectedInstallProfileId] = useState<string>("");
  const [installingToProfile, setInstallingToProfile] = useState(false);
  const [installFeedback, setInstallFeedback] = useState<{
    tone: "ok" | "warn" | "err";
    text: string;
  } | null>(null);
  const [togglingFollow, setTogglingFollow] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setActiveTab("description");
    setChannelFilter("all");
    setGameVersionFilter("all");
    setVersionsPage(1);
    setChangelogPage(1);
    setDownloadModalOpen(false);
    setDownloadModalClosing(false);
    setGalleryPreviewIndex(null);
    setGalleryZoom(1);
    setGalleryPan({ x: 0, y: 0 });
    setShowAllBedrockVersions(false);
    setShowStickyBar(false);
    setSkinModel("classic");
    setShowOuterLayer(true);
    setSkinViewPreset({ yaw: -26, pitch: 12, nonce: 0 });
    setOpenDepsVersionId(null);

    const loader =
      projectRouteFetcher ??
      ((t: ProjectType, s: string) => getProjectByRoute(t, s));

    loader(projectType, slug)
      .then((data) => {
        if (active) setProject(data);
      })
      .catch((err) => {
        if (active) {
          setProject(null);
          setError(err instanceof Error ? err.message : "Project not found");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [getProjectByRoute, projectRouteFetcher, projectType, slug]);

  useEffect(() => {
    if (!project || typeof document === "undefined") return;
    document.title = formatProjectSeoTitle(project.name, project.project_type);
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl && project.summary.trim()) {
      descEl.setAttribute("content", project.summary.trim());
    }
    if (
      !projectRouteFetcher &&
      project.status === "published" &&
      trackedViewProjectIdRef.current !== project.id
    ) {
      trackedViewProjectIdRef.current = project.id;
      trackProjectView(project.id, capabilities.platform);
    }
  }, [capabilities.platform, project, projectRouteFetcher]);

  const allGameVersions = useMemo(() => {
    if (!project) return [];
    const seen = new Set<string>();
    const list: string[] = [];
    for (const ver of project.versions) {
      for (const gv of ver.game_versions) {
        if (!seen.has(gv)) {
          seen.add(gv);
          list.push(gv);
        }
      }
    }
    return list;
  }, [project]);

  const filteredVersions = useMemo(() => {
    if (!project) return [];
    return project.versions.filter((ver) => {
      if (channelFilter !== "all" && ver.channel !== channelFilter)
        return false;
      if (
        gameVersionFilter !== "all" &&
        !ver.game_versions.includes(gameVersionFilter)
      ) {
        return false;
      }
      return true;
    });
  }, [project, channelFilter, gameVersionFilter]);

  const downloadMatchedVersions = useMemo(() => {
    if (!project) return [];
    const supportsChannels = getProjectTypeCapabilities(project.project_type).supportsChannels;
    return project.versions.filter((ver) => {
      if (supportsChannels && downloadChannel !== "all" && ver.channel !== downloadChannel)
        return false;
      if (
        downloadBedrockVersion !== "all" &&
        !ver.game_versions.includes(downloadBedrockVersion)
      ) {
        return false;
      }
      return true;
    });
  }, [project, downloadChannel, downloadBedrockVersion]);

  const activeMatchedVersion = useMemo(() => {
    if (downloadMatchedVersions.length === 0) return null;
    return (
      downloadMatchedVersions.find((v) => v.id === selectedMatchedVersionId) ??
      downloadMatchedVersions[0]
    );
  }, [downloadMatchedVersions, selectedMatchedVersionId]);

  const closeDownloadModal = () => {
    setDownloadModalClosing(true);
    window.setTimeout(() => {
      setDownloadModalOpen(false);
      setDownloadModalClosing(false);
    }, 150);
  };

  const handleDirectFileDownload = async (
    e: MouseEvent<HTMLAnchorElement>,
    versionId: string,
    fileUrl: string,
    fileName: string,
  ) => {
    if (project && !projectRouteFetcher && project.status === "published") {
      trackProjectDownload(project.id, versionId, capabilities.platform);
    }
    if (!fileName.toLowerCase().endsWith(".png")) return;
    e.preventDefault();
    try {
      const res = await fetch(fileUrl);
      if (!res.ok) throw new Error("Failed to fetch asset");
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      window.location.assign(fileUrl);
    }
  };

  const openGalleryImage = (index: number) => {
    setGalleryPreviewIndex(index);
    setGalleryZoom(1);
    setGalleryPan({ x: 0, y: 0 });
  };

  const updateGalleryZoom = (computeNext: (prev: number) => number) => {
    setGalleryZoom((prev) => {
      const next = Math.min(4, Math.max(0.5, Number(computeNext(prev).toFixed(2))));
      if (next <= 1) {
        setGalleryPan({ x: 0, y: 0 });
      }
      return next;
    });
  };

  useEffect(() => {
    if (typeof document === "undefined") return;
    if (!downloadModalOpen && galleryPreviewIndex === null) return;
    const htmlEl = document.documentElement;
    const bodyEl = document.body;
    const prevHtmlOverflow = htmlEl.style.overflow;
    const prevBodyOverflow = bodyEl.style.overflow;
    const prevHtmlOverscroll = htmlEl.style.overscrollBehavior;
    const prevBodyOverscroll = bodyEl.style.overscrollBehavior;
    htmlEl.style.overflow = "hidden";
    bodyEl.style.overflow = "hidden";
    htmlEl.style.overscrollBehavior = "none";
    bodyEl.style.overscrollBehavior = "none";
    return () => {
      htmlEl.style.overflow = prevHtmlOverflow;
      bodyEl.style.overflow = prevBodyOverflow;
      htmlEl.style.overscrollBehavior = prevHtmlOverscroll;
      bodyEl.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, [downloadModalOpen, galleryPreviewIndex]);

  useEffect(() => {
    if (!downloadModalOpen && galleryPreviewIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (downloadModalOpen) closeDownloadModal();
        setGalleryPreviewIndex(null);
        return;
      }
      if (
        galleryPreviewIndex !== null &&
        project &&
        project.gallery.length > 0
      ) {
        if (e.key === "ArrowLeft") {
          setGalleryPreviewIndex((idx) =>
            idx === null
              ? null
              : (idx - 1 + project.gallery.length) % project.gallery.length,
          );
          setGalleryZoom(1);
          setGalleryPan({ x: 0, y: 0 });
        } else if (e.key === "ArrowRight") {
          setGalleryPreviewIndex((idx) =>
            idx === null ? null : (idx + 1) % project.gallery.length,
          );
          setGalleryZoom(1);
          setGalleryPan({ x: 0, y: 0 });
        } else if (e.key === "+" || e.key === "=") {
          updateGalleryZoom((z) => z + 0.25);
        } else if (e.key === "-") {
          updateGalleryZoom((z) => z - 0.25);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [downloadModalOpen, galleryPreviewIndex, project]);

  useEffect(() => {
    const el = lightboxRef.current;
    if (!el || galleryPreviewIndex === null) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.15 : -0.15;
      updateGalleryZoom((z) => z + delta);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [galleryPreviewIndex]);

  useEffect(() => {
    const heroEl = heroRef.current;
    if (!heroEl || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowStickyBar(!entry.isIntersecting);
      },
      { threshold: 0, rootMargin: "-64px 0px 0px 0px" },
    );
    observer.observe(heroEl);
    return () => observer.disconnect();
  }, [project]);

  if (loading) {
    return (
      <div className="mc-panel w-full p-6">
        <div className="flex items-center gap-3">
          <span className="h-3 w-3 animate-pulse bg-accent" />
          <span className="font-mono text-base font-bold text-muted">
            Loading /{projectType}/{slug}...
          </span>
        </div>
      </div>
    );
  }

  if (error || !project) {
    return (
      <section className="mc-panel w-full p-6">
        <span className="mc-slot px-2.5 py-1 font-mono text-xs font-bold text-status-err uppercase">
          404 • Not Found
        </span>
        <h1 className="mt-3 text-xl font-black text-main">Project Not Found</h1>
        <p className="mt-2 text-base text-muted">
          No Veinry project is available at{" "}
          <code className="text-main">
            /{projectType}/{slug}
          </code>
          .
        </p>
        <Link
          to="/"
          className="mc-btn-accent mt-4 px-4 py-2 text-base font-extrabold uppercase"
        >
          Back to Home
        </Link>
      </section>
    );
  }

  const category = getDiscoverCategory(project.project_type);
  const typeCaps = getProjectTypeCapabilities(project.project_type);
  const ownerUrl =
    project.owner.owner_type === "organization"
      ? `/org/${project.owner.slug}`
      : `/user/${project.owner.slug}`;

  const visibilityIcon =
    project.visibility === "private" ? (
      <Lock className="h-3.5 w-3.5" />
    ) : project.visibility === "unlisted" ? (
      <Eye className="h-3.5 w-3.5" />
    ) : (
      <Globe className="h-3.5 w-3.5" />
    );

  const latestVersion = project.versions[0] ?? null;
  const externalLinks = [
    { label: "Issues", url: project.issues_url },
    { label: "Source", url: project.source_url },
    { label: "Wiki", url: project.wiki_url },
    { label: "Discord", url: project.discord_url },
    ...(project.custom_links ?? []),
  ].filter((l): l is { label: string; url: string } => Boolean(l.url));

  const channelOptions: SelectOption<"all" | VersionChannel>[] = [
    { value: "all", label: "All channels" },
    { value: "release", label: "Release" },
    { value: "beta", label: "Beta" },
    { value: "alpha", label: "Alpha" },
  ];

  const gameVersionOptions: SelectOption<string>[] = [
    { value: "all", label: "All game versions" },
    ...allGameVersions.map((gv) => ({ value: gv, label: gv })),
  ];

  const totalVersionPages = Math.max(
    1,
    Math.ceil(filteredVersions.length / VERSIONS_PER_PAGE),
  );
  const safeVersionsPage = Math.min(versionsPage, totalVersionPages);
  const pagedVersions = filteredVersions.slice(
    (safeVersionsPage - 1) * VERSIONS_PER_PAGE,
    safeVersionsPage * VERSIONS_PER_PAGE,
  );

  const totalChangelogPages = Math.max(
    1,
    Math.ceil(filteredVersions.length / CHANGELOG_PER_PAGE),
  );
  const safeChangelogPage = Math.min(changelogPage, totalChangelogPages);
  const pagedChangelog = filteredVersions.slice(
    (safeChangelogPage - 1) * CHANGELOG_PER_PAGE,
    safeChangelogPage * CHANGELOG_PER_PAGE,
  );

  const renderFilterAndPaginationBar = (
    currentPage: number,
    totalPages: number,
    onPageChange: (nextPage: number) => void,
  ) => (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <Filter className="h-4 w-4 text-muted shrink-0" />
        {typeCaps.supportsChannels && (
          <div className="w-40">
            <SelectInput
              ariaLabel="Channel"
              value={channelFilter}
              options={channelOptions}
              onChange={(val) => {
                setChannelFilter(val);
                setVersionsPage(1);
                setChangelogPage(1);
              }}
            />
          </div>
        )}
        <div className="w-44">
          <SelectInput
            ariaLabel="Game version"
            value={gameVersionFilter}
            options={gameVersionOptions}
            onChange={(val) => {
              setGameVersionFilter(val);
              setVersionsPage(1);
              setChangelogPage(1);
            }}
          />
        </div>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={currentPage <= 1}
            aria-label="Previous page"
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            className="mc-btn cursor-pointer p-1.5 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="px-2 font-mono text-xs font-bold text-muted">
            {currentPage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={currentPage >= totalPages}
            aria-label="Next page"
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
            className="mc-btn cursor-pointer p-1.5 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );

  const isLauncherMode = capabilities.canManageProfiles && Boolean(bridge.launcher);

  const openDownloadModal = () => {
    const defaultBedrock = allGameVersions[0] ?? "all";
    setDownloadBedrockVersion(defaultBedrock);
    setDownloadChannel("all");
    setSelectedMatchedVersionId("");
    setInstallFeedback(null);
    setDownloadModalOpen(true);
    if (isLauncherMode && bridge.launcher) {
      void bridge.launcher
        .listProfiles()
        .then((profs) => {
          setLauncherProfiles(profs);
          if (profs.length > 0 && !selectedInstallProfileId) {
            const preferred =
              activeProfileId && profs.some((p) => p.id === activeProfileId)
                ? activeProfileId
                : profs[0].id;
            setSelectedInstallProfileId(preferred);
          }
        })
        .catch(() => {
          setLauncherProfiles([]);
        });
    }
  };

  const openInstallModalForVersion = (ver: ProjectVersionItem) => {
    setDownloadBedrockVersion("all");
    setDownloadChannel("all");
    setSelectedMatchedVersionId(ver.id);
    setInstallFeedback(null);
    setDownloadModalOpen(true);
    if (isLauncherMode && bridge.launcher) {
      void bridge.launcher
        .listProfiles()
        .then((profs) => {
          setLauncherProfiles(profs);
          if (profs.length > 0 && !selectedInstallProfileId) {
            const preferred =
              activeProfileId && profs.some((p) => p.id === activeProfileId)
                ? activeProfileId
                : profs[0].id;
            setSelectedInstallProfileId(preferred);
          }
        })
        .catch(() => {
          setLauncherProfiles([]);
        });
    }
  };

  const handleInstallToProfile = async (ver: ProjectVersionItem) => {
    if (!project || !bridge.launcher || !selectedInstallProfileId) return;
    setInstallingToProfile(true);
    setInstallFeedback(null);
    try {
      await bridge.launcher.downloadAndInstallPack({
        profile_id: selectedInstallProfileId,
        file_url: ver.file_url,
        file_name: ver.file_name,
        expected_sha256: ver.sha256,
        project_id: project.id,
        project_slug: project.slug,
        project_name: project.name,
        project_type: project.project_type,
        version_id: ver.id,
        version_number: ver.version_number,
        icon_url: project.icon_url,
        skin_model: project.project_type === "skins" ? skinModel : null,
        dependencies: ver.dependencies ?? [],
      });
      if (!projectRouteFetcher && project.status === "published") {
        trackProjectDownload(project.id, ver.id, capabilities.platform);
      }
      const conflicts = await bridge.launcher.inspectProfileConflicts(selectedInstallProfileId);
      await refreshLauncher();
      const targetName =
        launcherProfiles.find((p) => p.id === selectedInstallProfileId)?.name ?? "instance";
      if (conflicts.duplicate_uuids.length > 0) {
        setInstallFeedback({
          tone: "warn",
          text: `Installed to "${targetName}", but ${conflicts.duplicate_uuids.length} UUID conflict(s) were detected. Review in Instances before launching.`,
        });
      } else if (
        conflicts.missing_manifest_dependencies.length > 0 ||
        conflicts.missing_project_dependencies.length > 0
      ) {
        setInstallFeedback({
          tone: "warn",
          text: `Installed to "${targetName}" (SHA-256 verified), but missing dependencies were detected.`,
        });
      } else {
        setInstallFeedback({
          tone: "ok",
          text:
            project.project_type === "skins"
              ? `Verified SHA-256 & packaged ${project.name} (${skinModel}) as a Bedrock skin pack in "${targetName}".`
              : `Verified SHA-256 & installed ${ver.version_number} into "${targetName}".`,
        });
      }
    } catch (err) {
      setInstallFeedback({
        tone: "err",
        text: err instanceof Error ? err.message : "Failed to install pack to instance.",
      });
    } finally {
      setInstallingToProfile(false);
    }
  };

  const handleCopySha256 = (versionId: string, sha256: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(sha256);
    }
    setCopiedShaId(versionId);
    window.setTimeout(() => {
      setCopiedShaId((curr) => (curr === versionId ? null : curr));
    }, 1800);
  };

  const visibleBedrockVersions = showAllBedrockVersions
    ? allGameVersions
    : allGameVersions.slice(0, 8);

  return (
    <>
      <div className="@container w-full space-y-4">
      {/* Sticky Compact Action Bar when scrolled past hero */}
      {showStickyBar && (
        <div
          className={`sticky top-2 z-20 mc-panel flex items-center justify-between gap-2.5 px-3.5 py-2 shadow-xl ${
            isLauncherMode ? '' : 'md:top-16 md:px-4 md:py-2.5'
          }`}
        >
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            {project.icon_url ? (
              <img
                src={project.icon_url}
                alt={project.name}
                className="mc-slot h-8 w-8 shrink-0 object-cover"
              />
            ) : (
              <div className="mc-slot flex h-8 w-8 shrink-0 items-center justify-center font-mono text-xs font-black text-accent uppercase">
                {project.name.slice(0, 2)}
              </div>
            )}
            <div className="min-w-0">
              <div className="truncate text-sm font-extrabold text-main">
                {project.name}
              </div>
              {latestVersion && (
                <div className="truncate font-mono text-xs text-muted">
                  {typeCaps.isSingleAsset
                    ? latestVersion.file_name
                    : `Latest ${latestVersion.version_number}`}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {authStatus === "authenticated" && (
              <button
                type="button"
                disabled={togglingFollow}
                aria-label={project.is_following ? "Following" : "Follow"}
                onClick={() => {
                  setTogglingFollow(true);
                  const op = project.is_following
                    ? unfollowProject(project.id)
                    : followProject(project.id);
                  void op
                    .then((updated) => setProject(updated))
                    .finally(() => setTogglingFollow(false));
                }}
                className={`mc-btn cursor-pointer p-2 disabled:opacity-60 ${
                  project.is_following ? "border-accent/60 text-accent" : ""
                }`}
              >
                <Heart
                  className={`h-4 w-4 ${project.is_following ? "fill-accent text-accent" : ""}`}
                />
              </button>
            )}
            {latestVersion &&
              (isLauncherMode ? (
                <button
                  type="button"
                  onClick={openDownloadModal}
                  className="mc-btn-accent cursor-pointer px-3.5 py-1.5 text-sm font-extrabold md:px-4"
                >
                  <Download className="h-4 w-4 shrink-0" />
                  <span>Install</span>
                </button>
              ) : typeCaps.supportsVersions ? (
                <button
                  type="button"
                  onClick={openDownloadModal}
                  className="mc-btn-accent cursor-pointer px-3.5 py-1.5 text-sm font-extrabold md:px-4"
                >
                  <Download className="h-4 w-4 shrink-0" />
                  <span>Download</span>
                </button>
              ) : (
                <a
                  href={latestVersion.file_url}
                  download={latestVersion.file_name}
                  onClick={(e) =>
                    void handleDirectFileDownload(
                      e,
                      latestVersion.id,
                      latestVersion.file_url,
                      latestVersion.file_name,
                    )
                  }
                  className="mc-btn-accent px-3.5 py-1.5 text-sm font-extrabold md:px-4"
                >
                  <Download className="h-4 w-4 shrink-0" />
                  <span>Download</span>
                </a>
              ))}
          </div>
        </div>
      )}

      {/* Frost Cobalt Bedrock Hero Card */}
      <header ref={heroRef} className="mc-panel p-4 @lg:p-6">
        <div className="flex flex-col gap-4 @2xl:flex-row @2xl:items-start @2xl:justify-between">
          <div className="flex min-w-0 flex-col gap-3.5 @md:flex-row @md:items-start">
            {project.icon_url ? (
              <img
                src={project.icon_url}
                alt={project.name}
                className="mc-slot h-16 w-16 shrink-0 object-cover @lg:h-24 @lg:w-24"
              />
            ) : (
              <div className="mc-slot flex h-16 w-16 shrink-0 items-center justify-center font-mono text-2xl font-black text-accent uppercase @lg:h-24 @lg:w-24 @lg:text-3xl">
                {project.name.slice(0, 2)}
              </div>
            )}

            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-black tracking-tight text-main @lg:text-3xl">
                  {project.name}
                </h1>
                {project.status !== "published" && (
                  <StatusBadge
                    status={
                      project.status === "rejected" || project.status === "taken_down"
                        ? "down"
                        : "degraded"
                    }
                    label={project.status.replace("_", " ")}
                  />
                )}
              </div>

              <p className="max-w-3xl text-base leading-relaxed text-muted">
                {project.summary}
              </p>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-0.5 text-sm text-muted">
                <span
                  className="inline-flex items-center gap-1.5 font-mono"
                  title={`${project.total_downloads.toLocaleString()} downloads`}
                >
                  <Download className="h-4 w-4 text-accent" />
                  <span>
                    {formatCompactCount(project.total_downloads)} downloads
                  </span>
                </span>
                <span>•</span>
                <span
                  className="inline-flex items-center gap-1.5 font-mono"
                  title={`${project.total_follows.toLocaleString()} followers`}
                >
                  <Heart className="h-4 w-4 text-accent" />
                  <span>
                    {formatCompactCount(project.total_follows)} followers
                  </span>
                </span>
                {project.categories.length > 0 && (
                  <>
                    <span>•</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {project.categories.map((catSlug) => (
                        <Link
                          key={catSlug}
                          to={`/discover/${project.project_type}?category=${encodeURIComponent(catSlug)}`}
                          className="mc-slot px-2 py-0.5 font-mono text-xs font-semibold text-accent transition hover:border-accent"
                        >
                          {catSlug}
                        </Link>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Primary Actions: Install (Launcher) / Download (Web) + Follow */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {latestVersion &&
              (isLauncherMode ? (
                <button
                  type="button"
                  onClick={openDownloadModal}
                  className="mc-btn-accent cursor-pointer px-5 py-2.5 text-sm font-extrabold"
                >
                  <Download className="h-4 w-4 shrink-0" />
                  <span>Install</span>
                </button>
              ) : typeCaps.supportsVersions ? (
                <button
                  type="button"
                  onClick={openDownloadModal}
                  className="mc-btn-accent cursor-pointer px-5 py-2.5 text-sm font-extrabold"
                >
                  <Download className="h-4 w-4 shrink-0" />
                  <span>Download</span>
                </button>
              ) : (
                <a
                  href={latestVersion.file_url}
                  download={latestVersion.file_name}
                  onClick={(e) =>
                    void handleDirectFileDownload(
                      e,
                      latestVersion.id,
                      latestVersion.file_url,
                      latestVersion.file_name,
                    )
                  }
                  className="mc-btn-accent px-5 py-2.5 text-sm font-extrabold"
                >
                  <Download className="h-4 w-4 shrink-0" />
                  <span>Download</span>
                </a>
              ))}
            {authStatus === "authenticated" && (
              <button
                type="button"
                disabled={togglingFollow}
                aria-label={project.is_following ? "Following" : "Follow"}
                title={project.is_following ? "Following" : "Follow"}
                onClick={() => {
                  setTogglingFollow(true);
                  const op = project.is_following
                    ? unfollowProject(project.id)
                    : followProject(project.id);
                  void op
                    .then((updated) => setProject(updated))
                    .finally(() => setTogglingFollow(false));
                }}
                className={`mc-btn cursor-pointer p-2.5 disabled:opacity-60 ${
                  project.is_following ? "border-accent/60 text-accent" : ""
                }`}
              >
                <Heart
                  className={`h-4 w-4 shrink-0 ${project.is_following ? "fill-accent text-accent" : ""}`}
                />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Two-Column Showcase-First Body + Right Rail */}
      <div className="grid gap-5 @3xl:grid-cols-[minmax(0,1fr)_300px]">
        {/* Left Content Column */}
        <div className="min-w-0 space-y-4">
          {/* Square Frost Cobalt OreUI Tab Bar (hidden for Skins since 3D Showcase is the sole main view) */}
          {project.project_type !== "skins" && (
            <div className="mc-panel-muted flex flex-wrap items-center gap-1.5 p-1.5">
              <button
                type="button"
                onClick={() => setActiveTab("description")}
                className={`cursor-pointer rounded-xs border-2 px-4 py-1.5 text-sm font-bold transition ${
                  activeTab === "description"
                    ? "border-accent/60 bg-icon-bg text-accent"
                    : "border-transparent text-muted hover:bg-surface/60 hover:text-main"
                }`}
              >
                Description
              </button>
              {typeCaps.supportsVersions && (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveTab("changelog")}
                    className={`cursor-pointer rounded-xs border-2 px-4 py-1.5 text-sm font-bold transition ${
                      activeTab === "changelog"
                        ? "border-accent/60 bg-icon-bg text-accent"
                        : "border-transparent text-muted hover:bg-surface/60 hover:text-main"
                    }`}
                  >
                    Changelog
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("versions")}
                    className={`cursor-pointer rounded-xs border-2 px-4 py-1.5 text-sm font-bold transition ${
                      activeTab === "versions"
                        ? "border-accent/60 bg-icon-bg text-accent"
                        : "border-transparent text-muted hover:bg-surface/60 hover:text-main"
                    }`}
                  >
                    Versions ({project.versions.length})
                  </button>
                </>
              )}
              {project.gallery.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab("gallery")}
                  className={`cursor-pointer rounded-xs border-2 px-4 py-1.5 text-sm font-bold transition ${
                    activeTab === "gallery"
                      ? "border-accent/60 bg-icon-bg text-accent"
                      : "border-transparent text-muted hover:bg-surface/60 hover:text-main"
                  }`}
                >
                  Gallery ({project.gallery.length})
                </button>
              )}
            </div>
          )}

          {activeTab === "description" && project.project_type === "skins" && (
            <section className="mc-panel p-4 @lg:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <h2 className="text-base font-black text-main">3D Skin Preview</h2>
                <span className="font-mono text-xs text-muted">
                  Drag to rotate 360°
                </span>
              </div>

              {latestVersion ? (
                <>
                  <div className="mc-slot flex items-center justify-center overflow-hidden px-3 py-4 @lg:px-4 @lg:py-8">
                    <Skin3DViewer
                      skinUrl={latestVersion.file_url}
                      alt={project.name}
                      width={260}
                      height={320}
                      interactive
                      slim={skinModel === "slim"}
                      showOuterLayer={showOuterLayer}
                      viewPreset={skinViewPreset}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-xs font-bold">
                    <div className="flex flex-wrap items-center gap-2">
                      <div
                        role="group"
                        aria-label="Skin model"
                        className="mc-slot inline-flex items-center gap-1 p-1"
                      >
                        <button
                          type="button"
                          aria-pressed={skinModel === "classic"}
                          onClick={() => setSkinModel("classic")}
                          className={`cursor-pointer rounded-xs px-3 py-1 transition ${
                            skinModel === "classic"
                              ? "bg-accent text-accent-text"
                              : "text-muted hover:text-main"
                          }`}
                        >
                          Classic
                        </button>
                        <button
                          type="button"
                          aria-pressed={skinModel === "slim"}
                          onClick={() => setSkinModel("slim")}
                          className={`cursor-pointer rounded-xs px-3 py-1 transition ${
                            skinModel === "slim"
                              ? "bg-accent text-accent-text"
                              : "text-muted hover:text-main"
                          }`}
                        >
                          Slim
                        </button>
                      </div>

                      <button
                        type="button"
                        aria-pressed={showOuterLayer}
                        onClick={() => setShowOuterLayer((v) => !v)}
                        className={`mc-btn cursor-pointer px-3 py-1.5 text-xs font-bold ${
                          showOuterLayer ? "border-accent/60 text-accent" : "text-muted"
                        }`}
                      >
                        <Layers className="h-3.5 w-3.5 shrink-0" />
                        <span>Outer Layer</span>
                      </button>
                    </div>

                    <div
                      role="group"
                      aria-label="Camera angle"
                      className="mc-slot inline-flex items-center gap-1 p-1"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setSkinViewPreset((p) => ({ yaw: 0, pitch: 8, nonce: p.nonce + 1 }))
                        }
                        className="cursor-pointer rounded-xs px-2.5 py-1 text-muted transition hover:bg-surface hover:text-main"
                      >
                        Front
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSkinViewPreset((p) => ({ yaw: 180, pitch: 8, nonce: p.nonce + 1 }))
                        }
                        className="cursor-pointer rounded-xs px-2.5 py-1 text-muted transition hover:bg-surface hover:text-main"
                      >
                        Back
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSkinViewPreset((p) => ({ yaw: -26, pitch: 12, nonce: p.nonce + 1 }))
                        }
                        className="inline-flex cursor-pointer items-center gap-1 rounded-xs px-2.5 py-1 text-muted transition hover:bg-surface hover:text-main"
                      >
                        <RotateCcw className="h-3 w-3 shrink-0" />
                        <span>Reset</span>
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="mc-slot p-10 text-center text-sm text-muted">
                  No skin file uploaded yet.
                </div>
              )}
            </section>
          )}

          {activeTab === "description" && project.project_type !== "skins" && (
            <section className="mc-panel p-6 sm:p-8">
              {project.description.trim().length > 0 ? (
                <MarkdownView content={project.description} />
              ) : (
                <p className="text-base text-muted">
                  {project.status === "draft"
                    ? "This project is currently a draft. Complete the publishing checklist in settings to submit for review."
                    : "No description provided yet."}
                </p>
              )}
            </section>
          )}

          {typeCaps.supportsVersions && activeTab === "changelog" && (
            <div className="space-y-4">
              {project.versions.length > 0 &&
                renderFilterAndPaginationBar(
                  safeChangelogPage,
                  totalChangelogPages,
                  setChangelogPage,
                )}

              {pagedChangelog.length === 0 ? (
                <div className="mc-panel p-8 text-center text-base text-muted">
                  {project.versions.length === 0
                    ? "No release versions have been published yet."
                    : "No changelog entries match the selected filters."}
                </div>
              ) : (
                <section className="mc-panel p-5 sm:p-6 space-y-6">
                  {pagedChangelog.map((ver) => {
                    const meta = channelBadgeMeta(ver.channel);
                    const authorName =
                      project.owner.owner_type === "organization"
                        ? project.owner.name
                        : project.owner.slug;
                    const gameVersionPrefix =
                      ver.game_versions.length > 0
                        ? `[${ver.game_versions[0]}] `
                        : "";

                    return (
                      <article key={ver.id} className="relative flex gap-4">
                        {/* Left colored timeline rail */}
                        <div className="flex flex-col items-center pt-1.5">
                          <span
                            className={`h-3 w-3 shrink-0 rounded-full ${meta.dotClass}`}
                          />
                          <span
                            className={`mt-1.5 w-0.5 flex-1 rounded-full ${meta.barClass}`}
                          />
                        </div>

                        {/* Version changelog entry */}
                        <div className="min-w-0 flex-1 pb-2 space-y-2.5">
                          <div className="flex flex-wrap items-baseline justify-between gap-3">
                            <div className="min-w-0 space-x-1.5">
                              <span className="text-base font-extrabold text-main">
                                {gameVersionPrefix}
                                {project.name} {ver.version_number}
                              </span>
                              <span className="text-sm text-muted">
                                by{" "}
                                <Link
                                  to={ownerUrl}
                                  className="font-semibold text-accent hover:underline"
                                >
                                  {authorName}
                                </Link>{" "}
                                on {formatDateShort(ver.created_at)}
                              </span>
                            </div>

                            {isLauncherMode ? (
                              <button
                                type="button"
                                onClick={() => openInstallModalForVersion(ver)}
                                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 font-mono text-sm font-bold text-accent hover:underline"
                              >
                                <Download className="h-4 w-4 shrink-0" />
                                <span>Install</span>
                              </button>
                            ) : (
                              <a
                                href={ver.file_url}
                                download={ver.file_name}
                                onClick={(e) =>
                                  void handleDirectFileDownload(e, ver.id, ver.file_url, ver.file_name)
                                }
                                className="inline-flex shrink-0 items-center gap-1.5 font-mono text-sm font-bold text-accent hover:underline"
                              >
                                <Download className="h-4 w-4 shrink-0" />
                                <span>Download</span>
                              </a>
                            )}
                          </div>

                          <div className="text-sm text-muted">
                            <MarkdownView
                              content={buildAutoChangelogMarkdown(ver)}
                            />
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </section>
              )}
            </div>
          )}

          {typeCaps.supportsVersions && activeTab === "versions" && (
            <div className="space-y-4">
              {project.versions.length > 0 &&
                renderFilterAndPaginationBar(
                  safeVersionsPage,
                  totalVersionPages,
                  setVersionsPage,
                )}

              {pagedVersions.length === 0 ? (
                <div className="mc-panel p-8 text-center text-base text-muted">
                  {project.versions.length === 0
                    ? "No release files have been uploaded yet."
                    : "No versions match the selected filters."}
                </div>
              ) : (
                <section className="mc-panel">
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b-2 border-border bg-sidebar text-xs font-extrabold uppercase tracking-wider text-muted">
                          {typeCaps.supportsChannels && (
                            <th
                              className="py-3 pl-4 pr-2 w-10"
                              aria-label="Channel"
                            />
                          )}
                          <th className={`py-3 ${typeCaps.supportsChannels ? "px-3" : "pl-4 pr-3"}`}>
                            Version
                          </th>
                          <th className="py-3 px-3">Game version</th>
                          <th className="py-3 px-3">Type</th>
                          <th className="py-3 px-3">Published</th>
                          <th className="py-3 px-3">Downloads</th>
                          <th className="py-3 pl-2 pr-4 text-right">File</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {pagedVersions.map((ver) => {
                          const meta = channelBadgeMeta(ver.channel);
                          return (
                            <tr
                              key={ver.id}
                              className="transition hover:bg-sidebar/60"
                            >
                              {typeCaps.supportsChannels && (
                                <td className="py-3.5 pl-4 pr-2 align-middle">
                                  <span
                                    title={ver.channel}
                                    className={`inline-flex h-7 w-7 items-center justify-center rounded-xs border-2 font-mono text-xs font-black ${meta.badgeClass}`}
                                  >
                                    {meta.letter}
                                  </span>
                                </td>
                              )}
                              <td
                                className={`py-3.5 align-middle ${typeCaps.supportsChannels ? "px-3" : "pl-4 pr-3"}`}
                              >
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono font-bold text-main">
                                    {ver.version_number}
                                  </span>
                                  {typeCaps.supportsDependencies &&
                                    ver.dependencies &&
                                    ver.dependencies.length > 0 && (() => {
                                      const depsOpen = openDepsVersionId === ver.id;
                                      const depCount = ver.dependencies.length;
                                      return (
                                        <div className="group/deps relative inline-block">
                                          <button
                                            type="button"
                                            aria-expanded={depsOpen}
                                            aria-label={`${depCount} ${depCount === 1 ? "dependency" : "dependencies"} for ${ver.version_number}`}
                                            onClick={() =>
                                              setOpenDepsVersionId((curr) =>
                                                curr === ver.id ? null : ver.id,
                                              )
                                            }
                                            className={`mc-slot inline-flex cursor-pointer items-center gap-1 px-2 py-0.5 font-mono text-[11px] font-bold transition ${
                                              depsOpen
                                                ? "border-accent text-accent"
                                                : "text-logo-secondary hover:border-accent hover:text-accent"
                                            }`}
                                          >
                                            <Link2 className="h-3 w-3 shrink-0" />
                                            <span>
                                              {depCount} {depCount === 1 ? "dep" : "deps"}
                                            </span>
                                          </button>

                                          <div
                                            role="tooltip"
                                            className={`mc-panel absolute left-0 top-full z-30 mt-1.5 w-64 space-y-1.5 p-2.5 shadow-2xl transition-all duration-150 ${
                                              depsOpen
                                                ? "visible pointer-events-auto translate-y-0 opacity-100"
                                                : "invisible pointer-events-none -translate-y-1 opacity-0 group-hover/deps:visible group-hover/deps:pointer-events-auto group-hover/deps:translate-y-0 group-hover/deps:opacity-100 group-focus-within/deps:visible group-focus-within/deps:pointer-events-auto group-focus-within/deps:translate-y-0 group-focus-within/deps:opacity-100"
                                            }`}
                                          >
                                            <div className="font-mono text-[10px] font-extrabold uppercase tracking-wider text-muted">
                                              Dependencies
                                            </div>
                                            <div className="space-y-1">
                                              {ver.dependencies.map((dep) => (
                                                <Link
                                                  key={dep.id}
                                                  to={`/${dep.project_type}/${dep.slug}`}
                                                  className="mc-slot flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs transition hover:border-accent"
                                                >
                                                  <span className="truncate font-bold text-main">
                                                    {dep.name}
                                                  </span>
                                                  <span className="shrink-0 font-mono text-[10px] uppercase text-accent">
                                                    {dep.dependency_type}
                                                  </span>
                                                </Link>
                                              ))}
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    })()}
                                </div>
                              </td>
                              <td className="py-3.5 px-3 align-middle">
                                <div className="flex flex-wrap items-center gap-1">
                                  {ver.game_versions.map((gv) => (
                                    <span
                                      key={gv}
                                      className="mc-slot px-2 py-0.5 font-mono text-xs text-logo-secondary"
                                    >
                                      {gv}
                                    </span>
                                  ))}
                                </div>
                              </td>
                              <td className="py-3.5 px-3 align-middle">
                                <span className="mc-slot inline-flex items-center gap-1 px-2 py-0.5 font-mono text-xs font-semibold text-muted">
                                  <Layers className="h-3 w-3 text-accent" />
                                  <span>
                                    {category?.label ?? project.project_type}
                                  </span>
                                </span>
                              </td>
                              <td
                                className="py-3.5 px-3 align-middle font-mono text-xs text-muted whitespace-nowrap"
                                title={formatDateShort(ver.created_at)}
                              >
                                {formatRelativeShort(ver.created_at)}
                              </td>
                              <td className="py-3.5 px-3 align-middle font-mono text-xs text-main">
                                {formatCompactCount(ver.downloads)}
                              </td>
                              <td className="py-3.5 pl-2 pr-4 align-middle text-right">
                                <div className="inline-flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    aria-label={`Copy SHA-256 for ${ver.version_number}`}
                                    title={`Copy SHA-256: ${ver.sha256}`}
                                    onClick={() =>
                                      handleCopySha256(ver.id, ver.sha256)
                                    }
                                    className="cursor-pointer rounded-xs p-1 text-muted transition hover:bg-icon-bg hover:text-accent"
                                  >
                                    {copiedShaId === ver.id ? (
                                      <Check className="h-3.5 w-3.5 text-status-ok" />
                                    ) : (
                                      <Copy className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                  {isLauncherMode ? (
                                    <button
                                      type="button"
                                      onClick={() => openInstallModalForVersion(ver)}
                                      title={`Install ${ver.file_name} (${formatBytes(ver.file_size)})`}
                                      aria-label={`Install ${ver.version_number}`}
                                      className="inline-flex cursor-pointer items-center justify-center font-mono text-xs font-bold text-accent hover:underline"
                                    >
                                      <Download className="h-4 w-4" />
                                    </button>
                                  ) : (
                                    <a
                                      href={ver.file_url}
                                      download={ver.file_name}
                                      onClick={(e) =>
                                        void handleDirectFileDownload(
                                          e,
                                          ver.id,
                                          ver.file_url,
                                          ver.file_name,
                                        )
                                      }
                                      title={`Download ${ver.file_name} (${formatBytes(ver.file_size)})`}
                                      aria-label={`Download ${ver.version_number}`}
                                      className="inline-flex items-center justify-center font-mono text-xs font-bold text-accent hover:underline"
                                    >
                                      <Download className="h-4 w-4" />
                                    </a>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </div>
          )}

          {project.project_type !== "skins" && activeTab === "gallery" && (
            <div className="grid gap-4 sm:grid-cols-2">
              {project.gallery.map((img, idx) => (
                <article
                  key={img.id}
                  className="mc-panel overflow-hidden flex flex-col transition hover:border-accent/70"
                >
                  <button
                    type="button"
                    aria-label={`Preview ${img.caption || `${project.name} screenshot ${idx + 1}`}`}
                    onClick={() => openGalleryImage(idx)}
                    className="group relative block w-full cursor-zoom-in overflow-hidden bg-icon-bg text-left"
                  >
                    <img
                      src={img.image_url}
                      alt={img.caption || project.name}
                      className="aspect-video w-full object-cover transition duration-200 group-hover:scale-[1.02]"
                    />
                    <span className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-xs border border-border bg-canvas/85 px-2.5 py-1 font-mono text-xs font-bold text-main opacity-0 transition group-hover:opacity-100">
                      <ZoomIn className="h-3.5 w-3.5 text-accent" />
                      <span>Preview</span>
                    </span>
                  </button>
                  {img.caption && (
                    <div className="border-t border-border px-4 py-3 text-sm text-muted">
                      {img.caption}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>

        {/* Right Sidebar Rail (Compatibility / File Details, Links, Creators/Details, Categories) */}
        <aside className="space-y-4 h-fit">
          {/* File Details (for single assets) / Compatibility (for Packs & Worlds) */}
          {/* Compatibility & Pack Info */}
          <section className="mc-panel p-5 space-y-4">
            <h2 className="text-base font-black text-main">Compatibility</h2>

            {typeCaps.supportsGameVersions && (
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-muted">
                  Minecraft: Bedrock Edition
                </div>
                {allGameVersions.length === 0 ? (
                  <p className="text-xs text-muted">
                    No supported versions listed yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-1.5">
                      {visibleBedrockVersions.map((gv) => (
                        <span
                          key={gv}
                          className="mc-slot px-2 py-0.5 font-mono text-xs font-semibold text-logo-secondary"
                        >
                          {gv}
                        </span>
                      ))}
                    </div>
                    {allGameVersions.length > 8 && (
                      <button
                        type="button"
                        onClick={() => setShowAllBedrockVersions((v) => !v)}
                        className="cursor-pointer font-mono text-xs font-bold text-accent hover:underline"
                      >
                        {showAllBedrockVersions
                          ? "Show fewer"
                          : `Show all (${allGameVersions.length})`}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="text-xs font-bold text-muted">
                {typeCaps.isSingleAsset ? "Format" : "Pack Format"}
              </div>
              <div className="flex flex-wrap gap-1.5">
                <span className="mc-slot inline-flex items-center gap-1.5 px-2.5 py-0.5 font-mono text-xs font-semibold text-accent">
                  <Layers className="h-3 w-3" />
                  <span>{category?.label ?? project.project_type}</span>
                  {category?.ext && (
                    <span className="text-logo-secondary">
                      ({category.ext})
                    </span>
                  )}
                </span>
              </div>
            </div>

            {typeCaps.supportsEnvironment && (
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-muted">
                  Supported environments
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <span className="mc-slot inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-semibold text-muted">
                    <EnvironmentIcon env={project.environment} />
                    <span>{environmentLabel(project.environment)}</span>
                  </span>
                </div>
              </div>
            )}

            {latestVersion && (
              <div className="space-y-2 border-t border-border pt-3">
                {project.project_type === "skins" &&
                  (() => {
                    const m = latestVersion.manifest_json as
                      | { width?: number; height?: number }
                      | null
                      | undefined;
                    if (m && typeof m.width === "number" && typeof m.height === "number") {
                      return (
                        <div className="flex items-center justify-between gap-3 text-sm">
                          <span className="text-muted">Dimensions</span>
                          <span className="font-mono text-xs font-bold text-main">
                            {m.width} × {m.height} px
                          </span>
                        </div>
                      );
                    }
                    return null;
                  })()}
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-muted">Updated</span>
                  <span
                    title={formatDateShort(latestVersion.created_at)}
                    className="font-mono text-xs font-bold text-main"
                  >
                    {formatRelativeShort(latestVersion.created_at)}
                  </span>
                </div>
              </div>
            )}
          </section>

          {/* Links */}
          {externalLinks.length > 0 && (
            <section className="mc-panel p-5 space-y-3">
              <h2 className="text-base font-black text-main">Links</h2>
              <ul className="space-y-2">
                {externalLinks.map((link) => (
                  <li key={`${link.label}-${link.url}`}>
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 text-sm font-semibold text-main transition hover:text-accent"
                    >
                      {linkIcon(link.label)}
                      <span>{link.label}</span>
                      <ExternalLink className="h-3 w-3 text-muted" />
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Creators & Details */}
          <section className="mc-panel p-5 space-y-3">
            <h2 className="text-base font-black text-main">Details</h2>

            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="text-muted">Owner</span>
              <Link
                to={ownerUrl}
                className="inline-flex items-center gap-2 font-mono font-bold text-main hover:text-accent"
              >
                <AvatarChip
                  name={project.owner.name}
                  avatarUrl={project.owner.avatar_url}
                  size={22}
                />
                <span>
                  {project.owner.owner_type === "organization"
                    ? project.owner.name
                    : `@${project.owner.slug}`}
                </span>
              </Link>
            </div>

            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="text-muted">Visibility</span>
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-logo-secondary uppercase">
                {visibilityIcon}
                <span>{project.visibility}</span>
              </span>
            </div>

            {project.license_id && (
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="text-muted">License</span>
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-main">
                  <Scale className="h-3.5 w-3.5 text-accent" />
                  {project.license_id === "custom" && project.license_url ? (
                    <a
                      href={project.license_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-accent hover:underline"
                    >
                      Custom License
                    </a>
                  ) : (
                    <span>{project.license_id}</span>
                  )}
                </span>
              </div>
            )}

            {project.can_edit && (
              <div className="border-t border-border pt-3">
                {capabilities.isNative ? (
                  <button
                    type="button"
                    onClick={() =>
                      void bridge.openExternalUrl(
                        `https://veinry.com/${project.project_type}/${project.slug}/settings`,
                      )
                    }
                    className="mc-btn w-full cursor-pointer py-2 text-sm font-bold text-accent"
                  >
                    <Settings className="h-4 w-4 shrink-0" />
                    <span>Manage on Web</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                  </button>
                ) : (
                  <Link
                    to={`/${project.project_type}/${project.slug}/settings`}
                    className="mc-btn w-full py-2 text-sm font-bold text-accent"
                  >
                    <Settings className="h-4 w-4 shrink-0" />
                    <span>Manage Project</span>
                  </Link>
                )}
              </div>
            )}
          </section>

          {/* Categories */}
          {project.categories.length > 0 && (
            <section className="mc-panel p-5 space-y-3">
              <h2 className="text-base font-black text-main">Categories</h2>
              <div className="flex flex-wrap gap-1.5">
                {project.categories.map((catSlug) => (
                  <Link
                    key={catSlug}
                    to={`/discover/${project.project_type}?category=${encodeURIComponent(catSlug)}`}
                    className="mc-slot px-2.5 py-0.5 font-mono text-xs font-semibold text-accent transition hover:border-accent"
                  >
                    {catSlug}
                  </Link>
                ))}
              </div>
            </section>
          )}
        </aside>
      </div>
      </div>

      {/* Download Version Selector Modal (TwoFactor modal style, no project icon) */}
      {downloadModalOpen && (
        <div
          className={`fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs ${
            downloadModalClosing
              ? "mc-modal-backdrop-out"
              : "mc-modal-backdrop-in"
          }`}
          onClick={closeDownloadModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="download-modal-title"
            onClick={(e) => e.stopPropagation()}
            className={`mc-panel max-h-[calc(100vh-2rem)] w-full max-w-lg overflow-y-auto p-5 sm:p-6 space-y-5 ${
              downloadModalClosing ? "mc-modal-panel-out" : "mc-modal-panel-in"
            }`}
          >
            <div className="flex items-start justify-between gap-4 border-b-2 border-border pb-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <Download className="h-5 w-5 text-accent shrink-0" />
                <h2
                  id="download-modal-title"
                  className="truncate text-xl font-black text-main"
                >
                  {isLauncherMode ? `Install ${project.name}` : `Download ${project.name}`}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={closeDownloadModal}
                className="cursor-pointer rounded-xs border-2 border-transparent p-1 text-muted hover:border-border hover:text-main"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              {typeCaps.supportsVersions && (
                <div
                  className={`grid gap-3 ${typeCaps.supportsChannels ? "sm:grid-cols-2" : ""}`}
                >
                  <div>
                    <SelectInput
                      ariaLabel="Bedrock version"
                      value={downloadBedrockVersion}
                      options={[
                        ...allGameVersions.map((gv) => ({
                          value: gv,
                          label: gv,
                        })),
                        { value: "all", label: "All Bedrock versions" },
                      ]}
                      onChange={(val) => {
                        setDownloadBedrockVersion(val);
                        setSelectedMatchedVersionId("");
                      }}
                    />
                  </div>
                  {typeCaps.supportsChannels && (
                    <div>
                      <SelectInput
                        ariaLabel="Release channel"
                        value={downloadChannel}
                        options={channelOptions}
                        onChange={(val) => {
                          setDownloadChannel(val);
                          setSelectedMatchedVersionId("");
                        }}
                      />
                    </div>
                  )}
                </div>
              )}

              {typeCaps.supportsVersions && downloadMatchedVersions.length > 1 && (
                <div>
                  <SelectInput
                    ariaLabel="Matching version"
                    value={activeMatchedVersion?.id ?? ""}
                    options={downloadMatchedVersions.map((ver) => ({
                      value: ver.id,
                      label: typeCaps.supportsChannels
                        ? `${ver.version_number} (${ver.channel})`
                        : ver.version_number,
                    }))}
                    onChange={(val) => setSelectedMatchedVersionId(val)}
                  />
                </div>
              )}

              {activeMatchedVersion ? (
                <div className="space-y-4">
                  <div className="mc-panel-muted flex items-center justify-between gap-4 p-4">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-base font-black text-main">
                          {project.project_type === "skins"
                            ? activeMatchedVersion.file_name
                            : activeMatchedVersion.version_number}
                        </span>
                        {project.project_type === "skins" && (
                          <span className="mc-slot px-2 py-0.5 font-mono text-[11px] font-bold text-logo-secondary uppercase">
                            {skinModel}
                          </span>
                        )}
                        {typeCaps.supportsChannels && (
                          <span
                            className={`rounded-xs border px-2 py-0.5 font-mono text-[11px] font-bold uppercase ${
                              channelBadgeMeta(activeMatchedVersion.channel)
                                .badgeClass
                            }`}
                          >
                            {activeMatchedVersion.channel}
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-xs text-muted">
                        {formatRelativeShort(activeMatchedVersion.created_at)} •{" "}
                        {formatBytes(activeMatchedVersion.file_size)}
                      </div>
                    </div>

                    {!isLauncherMode && (
                      <a
                        href={activeMatchedVersion.file_url}
                        download={activeMatchedVersion.file_name}
                        onClick={(e) =>
                          void handleDirectFileDownload(
                            e,
                            activeMatchedVersion.id,
                            activeMatchedVersion.file_url,
                            activeMatchedVersion.file_name,
                          )
                        }
                        aria-label={`Download file ${activeMatchedVersion.version_number}`}
                        title={activeMatchedVersion.file_name}
                        className="mc-btn p-2.5 text-accent shrink-0"
                      >
                        <Download className="h-4 w-4" />
                      </a>
                    )}
                  </div>

                  {activeMatchedVersion.dependencies &&
                    activeMatchedVersion.dependencies.length > 0 && (
                      <div className="space-y-2">
                        <h3 className="text-sm font-extrabold text-main">
                          Dependencies
                        </h3>
                        <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                          {activeMatchedVersion.dependencies.map((dep) => (
                            <Link
                              key={dep.id}
                              to={`/${dep.project_type}/${dep.slug}`}
                              onClick={closeDownloadModal}
                              className="mc-panel-muted flex items-center justify-between gap-3 p-3 transition hover:border-accent/70"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                {dep.icon_url ? (
                                  <img
                                    src={dep.icon_url}
                                    alt={dep.name}
                                    className="mc-slot h-8 w-8 shrink-0 object-cover"
                                  />
                                ) : (
                                  <div className="mc-slot flex h-8 w-8 shrink-0 items-center justify-center font-mono text-xs font-black text-accent uppercase">
                                    {dep.name.slice(0, 2)}
                                  </div>
                                )}
                                <div className="min-w-0 flex flex-wrap items-baseline gap-2">
                                  <span className="truncate text-sm font-bold text-main">
                                    {dep.name}
                                  </span>
                                  <span className="font-mono text-xs text-muted capitalize">
                                    {dep.dependency_type}
                                  </span>
                                </div>
                              </div>
                              <ArrowRight className="h-4 w-4 shrink-0 text-muted" />
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}
                </div>
              ) : (
                <div className="mc-slot p-5 text-center text-sm text-muted">
                  No version matches the selected Bedrock version and channel.
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                {isLauncherMode && activeMatchedVersion && (
                  <div className="w-full space-y-2.5 rounded-xs border-2 border-border bg-sidebar/60 p-3.5">
                    {launcherProfiles.length > 0 ? (
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <div className="flex-1">
                          <SelectInput
                            ariaLabel="Target Bedrock instance"
                            value={selectedInstallProfileId}
                            options={launcherProfiles.map((prof) => ({
                              value: prof.id,
                              label: `${prof.name} (v${prof.bedrock_version})`,
                            }))}
                            onChange={(val) => setSelectedInstallProfileId(val)}
                          />
                        </div>
                        <button
                          type="button"
                          disabled={installingToProfile || !selectedInstallProfileId}
                          onClick={() => void handleInstallToProfile(activeMatchedVersion)}
                          className="mc-btn-accent cursor-pointer px-4 py-2 text-sm font-extrabold disabled:opacity-60"
                        >
                          {installingToProfile
                            ? "Verifying & Installing..."
                            : "Install to Instance"}
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2 text-xs text-muted">
                        <span>Create an Instance first to install content.</span>
                        <Link
                          to="/instances"
                          onClick={closeDownloadModal}
                          className="mc-btn-accent px-3 py-1.5 text-xs font-extrabold uppercase"
                        >
                          Create Instance
                        </Link>
                      </div>
                    )}

                    {installFeedback && (
                      <div
                        role={installFeedback.tone === "err" ? "alert" : "status"}
                        className={`rounded-xs border px-3 py-2 text-xs ${
                          installFeedback.tone === "err"
                            ? "border-status-err/45 bg-status-err/10 text-status-err"
                            : installFeedback.tone === "warn"
                              ? "border-status-exp/45 bg-status-exp/10 text-status-exp"
                              : "border-status-ok/45 bg-status-ok/10 text-status-ok"
                        }`}
                      >
                        {installFeedback.text}{" "}
                        <Link
                          to="/instances"
                          onClick={closeDownloadModal}
                          className="font-bold underline"
                        >
                          Open Instances
                        </Link>
                      </div>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={closeDownloadModal}
                  className="mc-btn cursor-pointer px-4 py-2 text-base font-bold"
                >
                  Close
                </button>
                {!isLauncherMode && activeMatchedVersion && (
                  <a
                    href={activeMatchedVersion.file_url}
                    download={activeMatchedVersion.file_name}
                    onClick={(e) =>
                      void handleDirectFileDownload(
                        e,
                        activeMatchedVersion.id,
                        activeMatchedVersion.file_url,
                        activeMatchedVersion.file_name,
                      )
                    }
                    aria-label={`Download ${activeMatchedVersion.version_number}`}
                    className="mc-btn-accent px-5 py-2 text-base font-extrabold"
                  >
                    <Download className="h-4 w-4 shrink-0" />
                    <span>Download {activeMatchedVersion.version_number}</span>
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Gallery Preview Lightbox (transform zoom + drag-to-pan, no scrollbars) */}
      {galleryPreviewIndex !== null && project.gallery[galleryPreviewIndex] && (
        <div
          ref={lightboxRef}
          className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-black/92 backdrop-blur-sm mc-modal-backdrop-in"
          role="dialog"
          aria-modal="true"
          aria-label="Image preview"
          onClick={() => setGalleryPreviewIndex(null)}
        >
          {/* Full-screen zoom & pan viewport (overflow-hidden so no scrollbars appear) */}
          <div
            className="relative flex min-h-0 flex-1 touch-none items-center justify-center overflow-hidden p-4 sm:p-8 select-none"
            onPointerMove={(e: PointerEvent<HTMLDivElement>) => {
              const origin = dragOriginRef.current;
              if (!origin) return;
              const dx = e.clientX - origin.pointerX;
              const dy = e.clientY - origin.pointerY;
              if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
                origin.moved = true;
              }
              setGalleryPan({
                x: origin.panX + dx,
                y: origin.panY + dy,
              });
            }}
            onPointerUp={() => {
              dragOriginRef.current = null;
              setIsDraggingPan(false);
            }}
            onPointerCancel={() => {
              dragOriginRef.current = null;
              setIsDraggingPan(false);
            }}
          >
            <img
              src={project.gallery[galleryPreviewIndex].image_url}
              alt={
                project.gallery[galleryPreviewIndex].caption || project.name
              }
              draggable={false}
              onPointerDown={(e: PointerEvent<HTMLImageElement>) => {
                e.stopPropagation();
                if (galleryZoom <= 1) return;
                dragOriginRef.current = {
                  pointerX: e.clientX,
                  pointerY: e.clientY,
                  panX: galleryPan.x,
                  panY: galleryPan.y,
                  moved: false,
                };
                setIsDraggingPan(true);
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (dragOriginRef.current?.moved) return;
                updateGalleryZoom((z) => (z === 1 ? 1.75 : 1));
              }}
              style={{
                transform: `translate(${galleryPan.x}px, ${galleryPan.y}px) scale(${galleryZoom})`,
              }}
              className={`max-h-full max-w-full rounded-xs border-2 border-border object-contain shadow-2xl ${
                isDraggingPan
                  ? "cursor-grabbing transition-none"
                  : `${
                      galleryZoom > 1 ? "cursor-grab" : "cursor-zoom-in"
                    } transition-transform duration-150 ease-out`
              }`}
            />
          </div>

          {/* Dedicated bottom floating toolbar slot (prevents image overlap) */}
          <div
            className="relative z-10 shrink-0 flex flex-col items-center gap-2 px-4 pb-5 pt-2"
            onClick={(e) => e.stopPropagation()}
          >
            {project.gallery[galleryPreviewIndex].caption && (
              <div className="mc-panel-muted max-w-md truncate px-3.5 py-1 text-xs font-semibold text-main">
                {project.gallery[galleryPreviewIndex].caption}
              </div>
            )}

            <div className="mc-panel flex flex-wrap items-center justify-center gap-1.5 px-3 py-1.5 shadow-2xl">
              {project.gallery.length > 1 && (
                <button
                  type="button"
                  aria-label="Previous image"
                  onClick={() =>
                    openGalleryImage(
                      (galleryPreviewIndex - 1 + project.gallery.length) %
                        project.gallery.length,
                    )
                  }
                  className="cursor-pointer rounded-xs p-1.5 text-muted hover:bg-icon-bg hover:text-main"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              )}

              <span className="px-1.5 font-mono text-xs font-bold text-accent">
                {galleryPreviewIndex + 1} / {project.gallery.length}
              </span>

              {project.gallery.length > 1 && (
                <button
                  type="button"
                  aria-label="Next image"
                  onClick={() =>
                    openGalleryImage(
                      (galleryPreviewIndex + 1) % project.gallery.length,
                    )
                  }
                  className="cursor-pointer rounded-xs p-1.5 text-muted hover:bg-icon-bg hover:text-main"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              )}

              <span className="mx-1 h-4 w-px bg-border" />

              <button
                type="button"
                aria-label="Zoom out"
                disabled={galleryZoom <= 0.5}
                onClick={() => updateGalleryZoom((z) => z - 0.25)}
                className="cursor-pointer rounded-xs p-1.5 text-muted hover:bg-icon-bg hover:text-main disabled:opacity-40"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <span className="w-12 text-center font-mono text-xs font-bold text-main">
                {Math.round(galleryZoom * 100)}%
              </span>
              <button
                type="button"
                aria-label="Zoom in"
                disabled={galleryZoom >= 4}
                onClick={() => updateGalleryZoom((z) => z + 0.25)}
                className="cursor-pointer rounded-xs p-1.5 text-muted hover:bg-icon-bg hover:text-main disabled:opacity-40"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Reset zoom"
                onClick={() => {
                  setGalleryZoom(1);
                  setGalleryPan({ x: 0, y: 0 });
                }}
                className="cursor-pointer rounded-xs p-1.5 text-muted hover:bg-icon-bg hover:text-main"
              >
                <RotateCcw className="h-4 w-4" />
              </button>

              <span className="mx-1 h-4 w-px bg-border" />

              <button
                type="button"
                aria-label="Close image preview"
                onClick={() => setGalleryPreviewIndex(null)}
                className="cursor-pointer rounded-xs p-1.5 text-status-err hover:bg-status-err/15"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
