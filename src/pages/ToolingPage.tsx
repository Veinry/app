import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FileArchive,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type { ProjectType } from '../api/client';
import { Skin3DViewer } from '../components/Skin3DViewer';
import { inspectPackFile, type PackInspectionResult } from '../utils/packInspector';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function inferProjectTypeFromFile(name: string): ProjectType {
  const lower = name.toLowerCase();
  if (lower.endsWith('.png')) return 'skins';
  if (lower.endsWith('.mcworld')) return 'worlds';
  if (lower.endsWith('.mcstructure')) return 'schematics';
  return 'addons';
}

async function computeSha256Hex(file: File): Promise<string | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return null;
  const buf = await file.arrayBuffer();
  const hashBuf = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateUuidV4(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function ToolingPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [dragging, setDragging] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [sha256, setSha256] = useState<string | null>(null);
  const [result, setResult] = useState<PackInspectionResult | null>(null);
  const [skinPreviewUrl, setSkinPreviewUrl] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [headerUuid, setHeaderUuid] = useState('');
  const [moduleUuid, setModuleUuid] = useState('');

  useEffect(() => {
    setHeaderUuid(generateUuidV4());
    setModuleUuid(generateUuidV4());
  }, []);

  useEffect(() => {
    return () => {
      if (skinPreviewUrl) URL.revokeObjectURL(skinPreviewUrl);
    };
  }, [skinPreviewUrl]);

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
    } catch {
      // Ignore clipboard unavailability
    }
  };

  const handleInspectFile = async (file: File) => {
    if (skinPreviewUrl) {
      URL.revokeObjectURL(skinPreviewUrl);
      setSkinPreviewUrl(null);
    }
    setSelectedFile(file);
    setInspecting(true);
    setSha256(null);
    setResult(null);

    try {
      const inferredType = inferProjectTypeFromFile(file.name);
      const [inspection, digest] = await Promise.all([
        inspectPackFile(file, inferredType, []),
        computeSha256Hex(file),
      ]);
      setResult(inspection);
      setSha256(digest);
      if (inferredType === 'skins' && !inspection.warning && typeof URL.createObjectURL === 'function') {
        setSkinPreviewUrl(URL.createObjectURL(file));
      }
    } finally {
      setInspecting(false);
    }
  };

  const onFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) void handleInspectFile(file);
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleInspectFile(file);
  };

  const duplicateUuids = (() => {
    if (!result || result.manifests.length < 2) return new Set<string>();
    const seen = new Set<string>();
    const dupes = new Set<string>();
    for (const m of result.manifests) {
      const u = m.uuid.trim().toLowerCase();
      if (!u) continue;
      if (seen.has(u)) dupes.add(u);
      seen.add(u);
    }
    return dupes;
  })();

  return (
    <div className="mx-auto max-w-4xl space-y-8 py-4 sm:py-8">
      <section className="space-y-2">
        <h1 className="text-3xl font-black tracking-tight text-main">Bedrock Pack Tools</h1>
        <p className="text-base text-muted">
          Inspect <code className="text-main">.mcaddon</code>,{' '}
          <code className="text-main">.mcpack</code>, <code className="text-main">.mcworld</code>,
          or skin <code className="text-main">.png</code> files locally in your browser. Nothing is
          uploaded.
        </p>
      </section>

      {/* Local Pack & Manifest Inspector */}
      <section className="mc-panel p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-main">Manifest &amp; Checksum Inspector</h2>
            <p className="text-sm text-muted">
              Verify UUIDs, <code className="text-main">min_engine_version</code>, skin dimensions,
              and SHA-256 digests before publishing.
            </p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".mcaddon,.mcpack,.mcworld,.mcstructure,.png"
            aria-label="Select Bedrock file to inspect"
            onChange={onFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="mc-btn-accent cursor-pointer px-4 py-2 text-sm font-bold"
          >
            <Upload className="h-4 w-4 shrink-0" />
            <span>Choose File</span>
          </button>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xs border-2 border-dashed px-6 py-8 text-center transition ${
            dragging
              ? 'border-accent bg-accent/10'
              : 'border-border bg-sidebar/50 hover:border-accent/60'
          }`}
        >
          <FileArchive className="h-7 w-7 text-accent" />
          <div className="text-sm font-bold text-main">
            {selectedFile
              ? `${selectedFile.name} (${formatBytes(selectedFile.size)})`
              : 'Drop a Bedrock package or skin PNG here'}
          </div>
          <div className="font-mono text-xs text-muted">
            Supports .mcaddon, .mcpack, .mcworld, .mcstructure, .png
          </div>
        </div>

        {inspecting && (
          <div className="font-mono text-sm text-muted">Inspecting file locally...</div>
        )}

        {selectedFile && !inspecting && result && (
          <div className="space-y-4 border-t-2 border-border pt-4">
            {result.warning && (
              <div
                role="alert"
                className="flex items-start gap-2.5 border-2 border-status-exp/50 bg-status-exp/10 px-3.5 py-2.5 text-sm text-status-exp"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{result.warning}</span>
              </div>
            )}

            {duplicateUuids.size > 0 && (
              <div
                role="alert"
                className="flex items-start gap-2.5 border-2 border-status-err/50 bg-status-err/10 px-3.5 py-2.5 text-sm text-status-err"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Duplicate header UUID detected inside archive:{' '}
                  <code className="font-mono">{Array.from(duplicateUuids).join(', ')}</code>
                </span>
              </div>
            )}

            {sha256 && (
              <div className="mc-panel-muted flex flex-col gap-2 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="font-mono text-[11px] font-bold text-muted uppercase">
                    SHA-256 Digest
                  </div>
                  <div className="truncate font-mono text-xs text-main">{sha256}</div>
                </div>
                <button
                  type="button"
                  onClick={() => void copyText('sha256', sha256)}
                  className="mc-btn shrink-0 cursor-pointer px-3 py-1.5 text-xs font-bold"
                >
                  {copiedKey === 'sha256' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-status-ok" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {result.skinDimensions && (
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_220px]">
                <div className="mc-panel-muted p-4 space-y-2">
                  <div className="flex items-center gap-2 font-mono text-xs font-bold text-muted uppercase">
                    {!result.warning && (
                      <CheckCircle2 className="h-4 w-4 text-status-ok shrink-0" />
                    )}
                    <span>PNG Skin Check</span>
                  </div>
                  <div className="text-base font-extrabold text-main">
                    {result.skinDimensions.width} × {result.skinDimensions.height} px
                  </div>
                  <p className="text-sm text-muted">
                    {result.warning
                      ? 'Resize to 64×64, 64×32, or 128×128 before uploading.'
                      : 'Valid Bedrock character skin dimensions.'}
                  </p>
                </div>
                {skinPreviewUrl && (
                  <div className="mc-panel-muted p-3">
                    <Skin3DViewer skinUrl={skinPreviewUrl} alt={selectedFile.name} height={190} />
                  </div>
                )}
              </div>
            )}

            {result.manifests.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-muted uppercase">
                    Detected Manifests ({result.manifests.length})
                  </span>
                  {result.suggestedEnvironment && (
                    <span className="mc-slot inline-flex items-center gap-1.5 px-2.5 py-0.5 font-mono text-xs text-accent">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>Suggested environment: {result.suggestedEnvironment}</span>
                    </span>
                  )}
                </div>

                <div className="mc-panel-muted overflow-hidden divide-y divide-border">
                  {result.manifests.map((m, idx) => (
                    <div key={`${m.uuid}-${idx}`} className="p-4 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-base font-extrabold text-main">{m.name}</span>
                        <div className="flex flex-wrap gap-1.5">
                          {m.version && (
                            <span className="mc-slot px-2 py-0.5 font-mono text-xs text-accent">
                              v{m.version}
                            </span>
                          )}
                          {m.minEngineVersion && (
                            <span className="mc-slot px-2 py-0.5 font-mono text-xs text-muted">
                              min_engine {m.minEngineVersion}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="font-mono text-xs text-muted break-all">
                        UUID: <span className="text-main">{m.uuid || 'missing'}</span>
                      </div>
                      {m.moduleTypes.length > 0 && (
                        <div className="font-mono text-xs text-muted">
                          Modules: <span className="text-main">{m.moduleTypes.join(', ')}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* UUID v4 Pair Generator */}
      <section className="mc-panel p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-main">Manifest UUID Generator</h2>
            <p className="text-sm text-muted">
              Generate fresh UUID v4 pairs for Bedrock <code className="text-main">header</code>{' '}
              and <code className="text-main">modules</code> entries.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setHeaderUuid(generateUuidV4());
              setModuleUuid(generateUuidV4());
            }}
            className="mc-btn cursor-pointer px-3.5 py-2 text-sm font-bold"
          >
            <RefreshCw className="h-4 w-4 shrink-0" />
            <span>Regenerate</span>
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {[
            { key: 'header-uuid', label: 'Header UUID', value: headerUuid },
            { key: 'module-uuid', label: 'Module UUID', value: moduleUuid },
          ].map((entry) => (
            <div
              key={entry.key}
              className="mc-panel-muted flex items-center justify-between gap-3 p-3.5"
            >
              <div className="min-w-0">
                <div className="font-mono text-[11px] font-bold text-muted uppercase">
                  {entry.label}
                </div>
                <div className="truncate font-mono text-xs text-main">{entry.value}</div>
              </div>
              <button
                type="button"
                onClick={() => void copyText(entry.key, entry.value)}
                className="mc-btn shrink-0 cursor-pointer px-2.5 py-1.5 text-xs font-bold"
              >
                {copiedKey === entry.key ? (
                  <Check className="h-3.5 w-3.5 text-status-ok" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
