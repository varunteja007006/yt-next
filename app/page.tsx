"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AArrowDown,
  AArrowUp,
  Archive,
  Check,
  ChevronDown,
  Clapperboard,
  Download,
  ListFilter,
  Loader2,
  Play,
  RotateCcw,
  RotateCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { OptionSelect } from "@/components/atoms/option-select";
import { ThemeToggle } from "@/components/atoms/theme-toggle";
import { TooltipHint } from "@/components/atoms/tooltip-hint";
import { ChannelFilter } from "@/components/molecules/channel-filter";
import { CsvFilePicker } from "@/components/molecules/csv-file-picker";
import { RowDownloadButton } from "@/components/molecules/row-download-button";
import { SelectionActionBar } from "@/components/molecules/selection-action-bar";
import { Button } from "@/components/ui/button";
import { VIDEO_ID_RE } from "@/lib/csv";
import { resolveBestFormat, type BestMode } from "@/lib/best-format";
import type { DownloadEntry, DownloadRegistry } from "@/lib/downloads";
import type { VideoFormatInfo } from "@/lib/formats";

const STORAGE_KEY = "yt-next:upload";
const FONT_SCALE_MIN = 0.75;
const FONT_SCALE_MAX = 1.5;
const FONT_SCALE_STEP = 0.125;
const FONT_SCALE_DEFAULT = 1;
const PAGE_SIZES = [10, 25, 50, 100];
const PAGE_SIZE_OPTIONS = PAGE_SIZES.map((size) => ({
  value: size,
  label: String(size),
}));
const DURATION_OPTIONS = [
  { value: "all", label: "Any duration" },
  { value: "short", label: "< 5 min" },
  { value: "medium", label: "5 – 20 min" },
  { value: "long", label: "> 20 min" },
] as const;
const AVAILABILITY_OPTIONS = [
  { value: "all", label: "All status" },
  { value: "found", label: "Found only" },
  { value: "notFound", label: "Not found only" },
] as const;
const DEFAULT_PAGE_SIZE = 10;
const PAGE_URL_PARAM = "page";
const PAGE_SIZE_URL_PARAM = "pageSize";
const IMPORT_STATUS = {
  restore: "Checking for a saved library…",
  read: "Reading CSV…",
  merge: "Merging CSV files…",
  metadata:
    "Fetching YouTube metadata. Large libraries may take a few minutes.",
  save: "Saving library…",
  reset: "Clearing library…",
};

function readUrlPageSize() {
  if (typeof window === "undefined") return DEFAULT_PAGE_SIZE;
  const size = Number(
    new URLSearchParams(window.location.search).get(PAGE_SIZE_URL_PARAM),
  );
  return PAGE_SIZES.includes(size) ? size : DEFAULT_PAGE_SIZE;
}

function clampFontScale(value: number): number {
  const steps = Math.round(value / FONT_SCALE_STEP);
  const snapped = steps * FONT_SCALE_STEP;
  return Math.min(FONT_SCALE_MAX, Math.max(FONT_SCALE_MIN, snapped));
}

// Initial pagination state comes from the URL so a refresh (or a shared
// link) reopens the library on the same page. On the server these fall back
// to the defaults; the client hydrates with them too because `result` is
// always null on first render, so the URL-derived values never change the
// initial markup.
function readUrlPage(): number {
  if (typeof window === "undefined") return 1;
  const value = Number(
    new URLSearchParams(window.location.search).get(PAGE_URL_PARAM),
  );
  return Number.isInteger(value) && value >= 1 ? value : 1;
}

type VideoMetadata = {
  id: string;
  title: string;
  channel: string;
  publishedAt: string;
  duration: number | null;
  viewCount: number | null;
  thumbnail: string;
  artist: string | null;
  album: string | null;
  url: string;
};

type ApiResult = {
  videos: VideoMetadata[];
  notFound: string[];
  invalid: string[];
  uniqueIds: number;
};

async function fetchLibraryMetadata(csv: string): Promise<ApiResult> {
  const response = await fetch("/api/metadata", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ csv }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "Could not fetch metadata.");
  return data;
}

async function saveLibraryCsv(csv: string, name: string) {
  const response = await fetch("/api/library", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, csv }),
  });
  if (!response.ok) throw new Error("Could not save the library. Try again.");
}

function formatDuration(seconds: number | null): string {
  if (seconds === null) return "-";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

function formatCount(n: number | null): string {
  if (n === null) return "-";
  return new Intl.NumberFormat("en-US", { notation: "compact" }).format(n);
}

function formatSize(bytes: number | null, approx: boolean): string {
  if (bytes === null) return "?";
  const mb = bytes / 1e6;
  return `${approx ? "~" : ""}${mb >= 1024 ? (mb / 1024).toFixed(2) + " GB" : mb.toFixed(1) + " MB"}`;
}

function formatFormatSize(
  f: VideoFormatInfo,
  durationSeconds: number | null,
): string {
  if (f.sizeBytes !== null) return formatSize(f.sizeBytes, f.approx);
  if (f.tbr && durationSeconds)
    return formatSize(f.tbr * 125 * durationSeconds, true);
  return "?";
}

function formatKeyFor(itag: string): string {
  return `itag-${itag}`;
}

// Client-side key for a download request that is still in flight, before
// the registry poll reflects it. itag requests key on the itag; best modes
// key on the mode because the server resolves the itag.
function downloadKey(videoId: string, mode: string, itag?: string): string {
  return itag ? `${videoId}:itag-${itag}` : `${videoId}:${mode}`;
}

function presetStatus(
  videoId: string,
  mode: BestMode,
  entries: Record<string, DownloadEntry>,
  formats: VideoFormatInfo[] | undefined,
  pending: Set<string>,
) {
  if (pending.has(downloadKey(videoId, mode))) return "starting";

  const resolved = formats && resolveBestFormat(mode, formats);
  if (resolved)
    return (entries[formatKeyFor(resolved.itag)] ?? entries[mode])?.status;

  // Resolved presets keep their original labels when the server re-keys them.
  // Recognize them before the detailed formats have been loaded in this tab.
  const label = mode === "audio-best" ? "Best audio" : "Best video";
  return (
    entries[mode] ??
    Object.values(entries).find(
      (entry) =>
        entry.label === label ||
        (mode === "video-best" && entry.label === "Best video (max quality)"),
    )
  )?.status;
}

function FormatPanel({
  video,
  formats,
  loading,
  error,
  entries,
  pending,
  onDownload,
}: {
  video: VideoMetadata;
  formats?: VideoFormatInfo[];
  loading: boolean;
  error?: string;
  entries: Record<string, DownloadEntry>;
  pending: Set<string>;
  onDownload: (
    videoId: string,
    mode: string,
    itag?: string,
    label?: string,
  ) => void;
}) {
  const audioFormats = (formats ?? []).filter((f) => f.kind === "audio");
  const videoFormats = (formats ?? []).filter(
    (f) => f.kind !== "audio" && (f.height ?? 0) > 0,
  );

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-muted-foreground">
        Saved to <code>downloads/{video.id}/</code>
      </p>

      {loading && (
        <div className="flex flex-col gap-4">
          {[0, 1].map((group) => (
            <div key={group}>
              <p className="mb-1 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                {group === 0 ? "Video" : "Audio"}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {Array.from({ length: group === 0 ? 4 : 3 }, (_, i) => (
                  <div
                    key={i}
                    className={`h-6 animate-pulse rounded-lg bg-muted ${
                      group === 0
                        ? i % 2
                          ? "w-20"
                          : "w-24"
                        : i % 2
                          ? "w-16"
                          : "w-20"
                    }`}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}

      {formats && formats.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No downloadable formats found.
        </p>
      )}

      {videoFormats.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-bold uppercase tracking-wide text-muted-foreground">
            Video
          </p>
          <div className="flex flex-wrap gap-1.5">
            {videoFormats.map((f) => {
              const entry = entries[formatKeyFor(f.itag)];
              const pendingDownload = pending.has(
                downloadKey(video.id, "", f.itag),
              );
              const busy =
                pendingDownload ||
                entry?.status === "in_progress" ||
                entry?.status === "queued";
              return (
                <TooltipHint key={f.itag} content={entry?.error}>
                  <button
                    disabled={busy || entry?.status === "done"}
                    onClick={() =>
                      onDownload(
                        video.id,
                        f.kind === "muxed" ? "muxed-itag" : "video-only-itag",
                        f.itag,
                        `${f.label} ${f.ext.toUpperCase()}`,
                      )
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                      entry?.status === "done"
                        ? "border-success/40 bg-success/10 text-success"
                        : busy
                          ? "border-primary/40 bg-primary/10 text-primary"
                          : entry?.status === "failed"
                            ? "border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/20"
                            : "border-border bg-background text-foreground hover:border-ring hover:bg-muted"
                    }`}
                  >
                    {entry?.status === "failed" &&
                      (pendingDownload ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <RotateCw className="size-3" />
                      ))}
                    <strong>{f.label}</strong>
                    <span className="text-muted-foreground">
                      {f.ext} · {formatFormatSize(f, video.duration)}
                      {f.fps && f.fps > 30 ? ` · ${f.fps}fps` : ""}
                    </span>
                  </button>
                </TooltipHint>
              );
            })}
          </div>
        </div>
      )}

      {audioFormats.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-bold uppercase tracking-wide text-muted-foreground">
            Audio
          </p>
          <div className="flex flex-wrap gap-1.5">
            {audioFormats.map((f) => {
              const entry = entries[formatKeyFor(f.itag)];
              const pendingDownload = pending.has(
                downloadKey(video.id, "", f.itag),
              );
              const busy =
                pendingDownload ||
                entry?.status === "in_progress" ||
                entry?.status === "queued";
              return (
                <TooltipHint key={f.itag} content={entry?.error}>
                  <button
                    disabled={busy || entry?.status === "done"}
                    onClick={() =>
                      onDownload(video.id, "audio-itag", f.itag, f.label)
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                      entry?.status === "done"
                        ? "border-success/40 bg-success/10 text-success"
                        : busy
                          ? "border-primary/40 bg-primary/10 text-primary"
                          : entry?.status === "failed"
                            ? "border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/20"
                            : "border-border bg-background text-foreground hover:border-ring hover:bg-muted"
                    }`}
                  >
                    {entry?.status === "failed" &&
                      (pendingDownload ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <RotateCw className="size-3" />
                      ))}
                    <strong>{f.label}</strong>
                    <span className="text-muted-foreground">
                      {f.ext} · {formatFormatSize(f, video.duration)}
                    </span>
                  </button>
                </TooltipHint>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

type Filters = {
  query: string;
  channel: string;
  duration: "all" | "short" | "medium" | "long";
  minViews: string;
  musicOnly: boolean;
  status: "all" | "found" | "notFound";
  downloadedOnly: boolean;
};

const DEFAULT_FILTERS: Filters = {
  query: "",
  channel: "all",
  duration: "all",
  minViews: "",
  musicOnly: false,
  status: "all",
  downloadedOnly: false,
};

function durationBucket(seconds: number | null): "short" | "medium" | "long" {
  if (seconds === null) return "short";
  if (seconds < 300) return "short";
  if (seconds <= 1200) return "medium";
  return "long";
}

function applyFilters(
  videos: VideoMetadata[],
  notFound: string[],
  f: Filters,
  downloadedIds: Set<string>,
) {
  const q = f.query.trim().toLowerCase();
  const minViews = Number(f.minViews) || 0;

  const matchedVideos = videos.filter((v) => {
    if (
      q &&
      !`${v.title} ${v.channel} ${v.artist ?? ""} ${v.album ?? ""}`
        .toLowerCase()
        .includes(q)
    )
      return false;
    if (f.channel !== "all" && v.channel !== f.channel) return false;
    if (f.duration !== "all" && durationBucket(v.duration) !== f.duration)
      return false;
    if (minViews > 0 && (v.viewCount ?? 0) < minViews) return false;
    if (f.musicOnly && !v.artist) return false;
    if (f.status === "notFound") return false;
    if (f.downloadedOnly && !downloadedIds.has(v.id)) return false;
    return true;
  });

  const matchedNotFound =
    f.status === "found"
      ? []
      : notFound.filter((id) => q && id.toLowerCase().includes(q));

  return { matchedVideos, matchedNotFound };
}

export default function Home() {
  const [fileName, setFileName] = useState<string | null>(null);
  const [mergeNote, setMergeNote] = useState<string | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const loadingRef = useRef(true);
  const [importPhase, setImportPhase] = useState<
    keyof typeof IMPORT_STATUS | null
  >("restore");
  const loading = importPhase !== null;
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ApiResult | null>(null);
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [page, setPage] = useState(readUrlPage);
  const [pageSize, setPageSize] = useState(readUrlPageSize);
  const [registry, setRegistry] = useState<DownloadRegistry>({});
  const [formatsByVideo, setFormatsByVideo] = useState<
    Record<string, VideoFormatInfo[]>
  >({});
  const [formatsLoading, setFormatsLoading] = useState<Record<string, boolean>>(
    {},
  );
  const [formatsError, setFormatsError] = useState<Record<string, string>>({});
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [batchLoading, setBatchLoading] = useState(false);
  const [zipLoading, setZipLoading] = useState(false);
  const [zipNote, setZipNote] = useState<string | null>(null);
  const [zipMeta, setZipMeta] = useState<{
    count: number;
    sizeBytes: number;
    builtAt: string;
  } | null>(null);
  const [pendingDownloads, setPendingDownloads] = useState<Set<string>>(
    new Set(),
  );
  const [removingKey, setRemovingKey] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<{
    ids: ReadonlySet<string>;
    batch: boolean;
  } | null>(null);
  const [playing, setPlaying] = useState<{
    videoId: string;
    formatKey: string;
  } | null>(null);
  const [fontScale, setFontScale] = useState(FONT_SCALE_DEFAULT);
  const fontScaleLoadedRef = useRef(false);
  const headerCheckboxRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const pendingRef = useRef<Set<string>>(new Set());

  const channelOptions = useMemo(() => {
    const channels = new Set(
      result?.videos.map((v) => v.channel).filter(Boolean),
    );
    return [
      { value: "all", label: "All channels" },
      ...[...channels]
        .sort()
        .map((channel) => ({ value: channel, label: channel })),
    ];
  }, [result]);

  const downloadedIds = useMemo(
    () =>
      new Set(
        Object.entries(registry)
          .filter(([, entries]) =>
            Object.values(entries).some((e) => e.status === "done"),
          )
          .map(([id]) => id),
      ),
    [registry],
  );

  const downloadedCount = useMemo(
    () =>
      Object.values(registry).reduce(
        (sum, entries) =>
          sum +
          Object.values(entries).filter((e) => e.status === "done").length,
        0,
      ),
    [registry],
  );

  const { matchedVideos, matchedNotFound } = useMemo(
    () =>
      result
        ? applyFilters(result.videos, result.notFound, filters, downloadedIds)
        : { matchedVideos: [], matchedNotFound: [] },
    [result, filters, downloadedIds],
  );

  const totalItems = matchedVideos.length + matchedNotFound.length;
  const pageCount = Math.max(1, Math.ceil(totalItems / pageSize));
  // Clamp without an effect: the stored page may exceed pageCount when the
  // list shrinks (e.g. a row deletion); the derived value is what's rendered.
  const currentPage = Math.min(page, pageCount);
  const { pageVideos, pageNotFound } = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    const end = start + pageSize;
    const videosUpTo = matchedVideos.length;
    const sliceVideos = matchedVideos.slice(
      Math.min(start, videosUpTo),
      Math.min(end, videosUpTo),
    );
    const sliceNotFound =
      end > videosUpTo
        ? matchedNotFound.slice(
            Math.max(0, start - videosUpTo),
            end - videosUpTo,
          )
        : [];
    return { pageVideos: sliceVideos, pageNotFound: sliceNotFound };
  }, [matchedVideos, matchedNotFound, currentPage, pageSize]);

  useLayoutEffect(() => {
    const results = resultsRef.current;
    if (!results) return;
    results.scrollTop = 0;
    window.scrollTo({ top: 0 });
  }, [currentPage, pageSize]);

  function setFilter<K extends keyof Filters>(key: K, value: Filters[K]) {
    setPage(1);
    setFilters((f) => ({ ...f, [key]: value }));
  }

  function isFiltered() {
    return JSON.stringify(filters) !== JSON.stringify(DEFAULT_FILTERS);
  }

  const allSelected =
    pageVideos.length > 0 && pageVideos.every((v) => selected.has(v.id));
  const someSelected = pageVideos.some((v) => selected.has(v.id));

  useEffect(() => {
    if (headerCheckboxRef.current) {
      headerCheckboxRef.current.indeterminate = someSelected && !allSelected;
    }
  }, [someSelected, allSelected]);

  function toggleSelect(videoId: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(videoId)) next.delete(videoId);
      else next.add(videoId);
      return next;
    });
  }

  function toggleSelectAll() {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        pageVideos.forEach((v) => next.delete(v.id));
      } else {
        pageVideos.forEach((v) => next.add(v.id));
      }
      return next;
    });
  }

  const refreshDownloads = useCallback(async () => {
    try {
      const res = await fetch("/api/downloads");
      if (res.ok) {
        const data = await res.json();
        setRegistry(data.downloads ?? {});
        if (data.zipMeta) setZipMeta(data.zipMeta);
      }
    } catch {
      // ignore transient polling errors
    }
  }, []);

  useEffect(() => {
    if (!result) return;
    const initial = setTimeout(refreshDownloads, 0);
    const interval = setInterval(refreshDownloads, 3000);
    return () => {
      clearTimeout(initial);
      clearInterval(interval);
    };
  }, [result, refreshDownloads]);

  async function toggleFormats(videoId: string) {
    if (expandedId === videoId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(videoId);
    if (formatsByVideo[videoId] || formatsLoading[videoId]) return;

    setFormatsError((s) => ({ ...s, [videoId]: "" }));
    setFormatsLoading((s) => ({ ...s, [videoId]: true }));
    try {
      const res = await fetch(`/api/formats?videoId=${videoId}`);
      const data = await res.json();
      if (!res.ok) {
        setFormatsError((s) => ({
          ...s,
          [videoId]: data?.error ?? `Failed (${res.status})`,
        }));
      } else {
        setFormatsByVideo((s) => ({ ...s, [videoId]: data.formats ?? [] }));
      }
    } catch {
      setFormatsError((s) => ({ ...s, [videoId]: "Network error" }));
    } finally {
      setFormatsLoading((s) => ({ ...s, [videoId]: false }));
    }
  }

  async function requestDownload(
    videoId: string,
    mode: string,
    itag?: string,
    label?: string,
  ) {
    const key = downloadKey(videoId, mode, itag);
    if (pendingRef.current.has(key)) return;
    pendingRef.current.add(key);
    setPendingDownloads((prev) => new Set(prev).add(key));
    setError(null);
    try {
      const res = await fetch("/api/downloads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoId, mode, itag, label }),
      });
      const data = await res.json();
      if (res.ok) {
        if (data.downloads) setRegistry(data.downloads);
        if (!data.skipped) refreshDownloads();
      } else {
        setError(data.error ?? "Could not start download.");
      }
    } catch {
      setError(
        "Could not start download. Check your connection and try again.",
      );
    } finally {
      pendingRef.current.delete(key);
      setPendingDownloads((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  }

  async function removeDownloadEntry(videoId: string, formatKey: string) {
    const key = `${videoId}:${formatKey}`;
    if (removingKey) return;
    setRemovingKey(key);
    try {
      const res = await fetch("/api/downloads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "remove", videoId, formatKey }),
      });
      const data = await res.json();
      if (res.ok && data.downloads) setRegistry(data.downloads);
    } catch {
      // registry catches up via polling
    } finally {
      setRemovingKey(null);
    }
  }

  async function deleteVideoRows(ids: ReadonlySet<string>, batch = false) {
    if (ids.size === 0 || deleting || batchLoading || loadingRef.current)
      return;
    if (
      batch &&
      !window.confirm(
        `Delete ${ids.size} selected ${ids.size === 1 ? "video" : "videos"} from the library?`,
      )
    ) {
      return;
    }
    setDeleting({ ids, batch });
    setError(null);
    try {
      const res = await fetch("/api/library/videos", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [...ids] }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? `Request failed (${res.status})`);
        return;
      }
      setResult((prev) => {
        if (!prev) return prev;
        const videos = prev.videos.filter((v) => !ids.has(v.id));
        const notFound = prev.notFound.filter((id) => !ids.has(id));
        const removed =
          prev.videos.length -
          videos.length +
          (prev.notFound.length - notFound.length);
        return {
          ...prev,
          videos,
          notFound,
          uniqueIds: Math.max(0, prev.uniqueIds - removed),
        };
      });
      setSelected((prev) => new Set([...prev].filter((id) => !ids.has(id))));
    } catch {
      setError("Something went wrong. Check your connection and try again.");
    } finally {
      setDeleting(null);
    }
  }

  async function redownloadEntry(videoId: string, entry: DownloadEntry) {
    if (!entry.mode || removingKey) return;
    const key = `${videoId}:${entry.formatKey}`;
    setRemovingKey(key);
    try {
      const removeRes = await fetch("/api/downloads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "remove",
          videoId,
          formatKey: entry.formatKey,
        }),
      });
      const removeData = await removeRes.json();
      if (removeRes.ok && removeData.downloads)
        setRegistry(removeData.downloads);

      const startRes = await fetch("/api/downloads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId,
          mode: entry.mode,
          itag: entry.itag,
          label: entry.label,
        }),
      });
      const startData = await startRes.json();
      if (startRes.ok && startData.downloads) setRegistry(startData.downloads);
    } catch {
      // registry catches up via polling
    } finally {
      setRemovingKey(null);
    }
  }

  async function requestBatchDownload(mode: "video-best" | "audio-best") {
    if (selected.size === 0 || batchLoading || deleting || loadingRef.current) {
      return;
    }
    setBatchLoading(true);
    try {
      const res = await fetch("/api/downloads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: [...selected].map((videoId) => ({ videoId, mode })),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        if (data.downloads) setRegistry(data.downloads);
        setSelected(new Set());
      } else {
        setError(data?.error ?? `Request failed (${res.status})`);
      }
    } catch {
      setError("Something went wrong. Check your connection and try again.");
    } finally {
      setBatchLoading(false);
    }
  }

  async function zipAllDownloads() {
    if (zipLoading) return;
    setZipLoading(true);
    setZipNote(null);
    try {
      const res = await fetch("/api/downloads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "zip" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? `Request failed (${res.status})`);
      } else {
        // The archive is built on disk; hand it to the browser so it saves to
        // the user's Downloads folder no matter where the server runs.
        const a = document.createElement("a");
        a.href = "/api/downloads/zip";
        a.download = "yt-next-downloads.zip";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setZipNote(
          `Zipped ${data.count} file${data.count === 1 ? "" : "s"} — download starting (${(data.sizeBytes / 1024 / 1024).toFixed(1)} MB)`,
        );
        if (data.zipMeta) setZipMeta(data.zipMeta);
        if (data.downloads) setRegistry(data.downloads);
      }
    } catch {
      setError("Something went wrong. Check your connection and try again.");
    } finally {
      setZipLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loadingRef.current || deleting) return;
    if (files.length === 0) {
      setError("Choose a CSV file first");
      return;
    }

    loadingRef.current = true;
    setImportPhase(files.length === 1 ? "read" : "merge");
    setError(null);
    setMergeNote(null);
    try {
      let csv: string;
      let name: string;
      let note: string | null = null;
      if (files.length === 1) {
        csv = await files[0].text();
        name = files[0].name;
      } else {
        const body = new FormData();
        files.forEach((file) => body.append("files", file));
        const response = await fetch("/api/library/merge", {
          method: "POST",
          body,
        });
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error ?? "Could not merge the CSV files.");
        }
        csv = data.csv;
        name = data.name;
        const stats = data.stats;
        note = `Merged ${stats.files} files — ${stats.uniqueVideos} videos, ${stats.duplicates} duplicates, ${stats.invalid} skipped`;
      }

      setImportPhase("metadata");
      const nextResult = await fetchLibraryMetadata(csv);
      setImportPhase("save");
      await saveLibraryCsv(csv, name);
      setResult(nextResult);
      setPage(1);
      setFilters(DEFAULT_FILTERS);
      setSelected(new Set());
      setFileName(name);
      setFiles([]);
      setMergeNote(note);
    } catch (error) {
      setError(
        error instanceof Error && !(error instanceof TypeError)
          ? error.message
          : "Could not import the CSV files. Try again.",
      );
    } finally {
      loadingRef.current = false;
      setImportPhase(null);
    }
  }

  async function clearSaved() {
    if (loadingRef.current || deleting) return;
    loadingRef.current = true;
    setImportPhase("reset");
    setError(null);
    try {
      const response = await fetch("/api/library", { method: "DELETE" });
      if (!response.ok) throw new Error();
      setResult(null);
      setPage(1);
      setFileName(null);
      setFiles([]);
      setMergeNote(null);
      setFilters(DEFAULT_FILTERS);
      setSelected(new Set());
    } catch {
      setError("Could not clear the saved library. Try again.");
    } finally {
      loadingRef.current = false;
      setImportPhase(null);
    }
  }

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/library");
        if (!response.ok) throw new Error();
        const data = await response.json();
        let library = data.library;
        const legacy = !library?.csv;
        if (legacy) {
          // Migrate the legacy copy only after the server confirms the save.
          const raw = localStorage.getItem(STORAGE_KEY);
          library = raw ? JSON.parse(raw) : null;
        }
        if (
          cancelled ||
          typeof library?.csv !== "string" ||
          !library.csv.trim()
        ) {
          return;
        }

        setImportPhase("metadata");
        const nextResult = await fetchLibraryMetadata(library.csv);
        if (cancelled) return;
        const name = library.name ?? "saved library";
        if (legacy) {
          setImportPhase("save");
          await saveLibraryCsv(library.csv, name);
          if (cancelled) return;
          localStorage.removeItem(STORAGE_KEY);
        }
        setResult(nextResult);
        setFileName(name);
      } catch {
        if (!cancelled) setError("Could not load the saved library.");
      } finally {
        if (!cancelled) {
          loadingRef.current = false;
          setImportPhase(null);
        }
      }
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    // Load after mount only — initial render uses the default to avoid a
    // hydration mismatch from the stored value.
    const timer = setTimeout(() => {
      fetch("/api/settings")
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { fontScale?: number | null } | null) => {
          if (
            data &&
            typeof data.fontScale === "number" &&
            Number.isFinite(data.fontScale)
          ) {
            setFontScale(clampFontScale(data.fontScale));
          }
        })
        .catch(() => {})
        .finally(() => {
          fontScaleLoadedRef.current = true;
        });
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    document.documentElement.style.fontSize = `${16 * fontScale}px`;
    // Skip until the initial load attempt resolves so we don't clobber the
    // saved value with the default before it is read.
    if (!fontScaleLoadedRef.current) return;
    fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fontScale }),
    }).catch(() => {});
  }, [fontScale]);

  useEffect(() => {
    // Keep pagination in the URL so it survives a refresh.
    // Only written once data is loaded so an empty app doesn't grow a noisy
    // query string.
    if (!result) return;
    const params = new URLSearchParams(window.location.search);
    params.set(PAGE_URL_PARAM, String(currentPage));
    params.set(PAGE_SIZE_URL_PARAM, String(pageSize));
    window.history.replaceState(
      null,
      "",
      `?${params.toString()}${window.location.hash}`,
    );
  }, [result, currentPage, pageSize]);

  function changeFontScale(delta: number) {
    setFontScale((scale) => clampFontScale(scale + delta));
  }

  return (
    <div className="grid min-h-dvh w-full grid-rows-[auto_1fr] items-start gap-3 p-3 lg:h-dvh lg:grid-cols-[clamp(17rem,24vw,21rem)_minmax(0,1fr)] lg:grid-rows-1 lg:overflow-hidden">
      <aside
        aria-label="Library tools"
        className="flex min-w-0 flex-col divide-y divide-sidebar-border/35 rounded-xl border border-sidebar-border bg-sidebar text-sidebar-foreground shadow-xs lg:max-h-full lg:overflow-y-auto lg:scrollbar-thin lg:scrollbar-gutter-stable"
      >
        <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-sidebar-border bg-sidebar-accent text-sidebar-accent-foreground">
              <Clapperboard aria-hidden="true" className="size-4" />
            </span>
            <h1 className="text-lg leading-tight font-semibold tracking-tight">
              Cliproom
            </h1>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <TooltipHint content="Decrease font size" side="bottom">
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Decrease font size"
                className="aria-disabled:opacity-50"
                onClick={() => changeFontScale(-FONT_SCALE_STEP)}
                disabled={fontScale <= FONT_SCALE_MIN}
                focusableWhenDisabled
              >
                <AArrowDown className="size-3.5" />
              </Button>
            </TooltipHint>
            <TooltipHint content="Reset font size" side="bottom">
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Reset font size"
                className="aria-disabled:opacity-50"
                onClick={() => setFontScale(FONT_SCALE_DEFAULT)}
                disabled={fontScale === FONT_SCALE_DEFAULT}
                focusableWhenDisabled
              >
                <RotateCcw className="size-3.5" />
              </Button>
            </TooltipHint>
            <TooltipHint content="Increase font size" side="bottom">
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Increase font size"
                className="aria-disabled:opacity-50"
                onClick={() => changeFontScale(FONT_SCALE_STEP)}
                disabled={fontScale >= FONT_SCALE_MAX}
                focusableWhenDisabled
              >
                <AArrowUp className="size-3.5" />
              </Button>
            </TooltipHint>
            <ThemeToggle />
          </div>
        </header>

        {result && (
          <section aria-label="Library controls" className="px-4 py-3">
            <dl
              aria-label="Library totals"
              className="grid grid-cols-[repeat(auto-fit,minmax(3.25rem,1fr))] gap-x-2 gap-y-2 text-xs text-muted-foreground"
            >
              <div className="flex flex-col">
                <dt>Videos loaded</dt>
                <dd className="order-first text-base font-semibold tabular-nums text-primary">
                  {result.videos.length.toLocaleString()}
                </dd>
              </div>
              <div className="flex flex-col">
                <dt>
                  <TooltipHint content="Unique video IDs in the CSV">
                    <span
                      className="rounded-sm focus-visible:outline-2"
                      tabIndex={0}
                    >
                      CSV IDs
                    </span>
                  </TooltipHint>
                </dt>
                <dd className="order-first text-base font-semibold tabular-nums text-foreground">
                  {result.uniqueIds.toLocaleString()}
                </dd>
              </div>
              {result.notFound.length > 0 && (
                <div className="flex flex-col">
                  <dt>Not found</dt>
                  <dd className="order-first text-base font-semibold tabular-nums text-foreground">
                    {result.notFound.length.toLocaleString()}
                  </dd>
                </div>
              )}
              {result.invalid.length > 0 && (
                <div className="flex flex-col">
                  <dt>Invalid IDs</dt>
                  <dd className="order-first text-base font-semibold tabular-nums text-foreground">
                    {result.invalid.length.toLocaleString()}
                  </dd>
                </div>
              )}
            </dl>
          </section>
        )}

        {result && (
          <nav
            aria-label="Library pagination"
            className="grid gap-2.5 px-4 py-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 text-xs">
              <p className="text-muted-foreground" role="status">
                {totalItems === 0 ? (
                  "No matching videos"
                ) : (
                  <>
                    Showing{" "}
                    <span className="font-semibold tabular-nums text-foreground">
                      {((currentPage - 1) * pageSize + 1).toLocaleString()}–
                      {Math.min(
                        currentPage * pageSize,
                        totalItems,
                      ).toLocaleString()}
                    </span>{" "}
                    of {totalItems.toLocaleString()}
                  </>
                )}
              </p>
              <div className="flex items-center gap-2 whitespace-nowrap text-muted-foreground">
                <span>Rows per page</span>
                <OptionSelect
                  label="Rows per page"
                  options={PAGE_SIZE_OPTIONS}
                  value={pageSize}
                  onValueChange={(size) => {
                    setPageSize(size);
                    setPage(1);
                  }}
                  className="min-w-16 text-foreground tabular-nums"
                />
              </div>
            </div>
            {pageCount > 1 && (
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="justify-self-start"
                  onClick={() => setPage(currentPage - 1)}
                  disabled={currentPage <= 1}
                >
                  Prev
                </Button>
                <span className="text-center text-xs tabular-nums text-muted-foreground">
                  Page{" "}
                  <strong className="font-semibold text-foreground">
                    {currentPage.toLocaleString()}
                  </strong>{" "}
                  of {pageCount.toLocaleString()}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  className="justify-self-end"
                  onClick={() => setPage(currentPage + 1)}
                  disabled={currentPage >= pageCount}
                >
                  Next
                </Button>
              </div>
            )}
          </nav>
        )}

        {result && (
          <section
            aria-label="Search and filters"
            className="grid min-w-0 gap-2 px-4 py-3"
          >
            <label className="relative block min-w-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                aria-label="Search library"
                placeholder="Search titles, channels, artists…"
                value={filters.query}
                onChange={(e) => setFilter("query", e.target.value)}
                className="h-10 w-full rounded-lg border border-input bg-muted/60 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary"
              />
            </label>
            <details className="group">
              <summary className="flex h-9 w-full cursor-pointer list-none items-center gap-2 rounded-lg px-2.5 text-xs font-semibold text-foreground group-open:bg-muted hover:bg-muted [&::-webkit-details-marker]:hidden">
                <ListFilter className="size-3.5 text-primary" />
                Filters
                {isFiltered() && (
                  <span className="rounded-full bg-primary/15 px-1.5 text-primary">
                    active
                  </span>
                )}
                <ChevronDown className="ml-auto size-3.5 transition-transform group-open:rotate-180" />
              </summary>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <ChannelFilter
                  options={channelOptions}
                  value={filters.channel}
                  onValueChange={(value) => setFilter("channel", value)}
                />
                <OptionSelect
                  label="Duration"
                  options={DURATION_OPTIONS}
                  value={filters.duration}
                  onValueChange={(value) => setFilter("duration", value)}
                  className="w-full"
                />
                <input
                  type="number"
                  aria-label="Minimum views"
                  min={0}
                  placeholder="Min views"
                  value={filters.minViews}
                  onChange={(e) => setFilter("minViews", e.target.value)}
                  className="no-spinner h-8 w-full rounded-lg border border-input bg-muted/60 px-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary"
                />
                <OptionSelect
                  label="Availability"
                  options={AVAILABILITY_OPTIONS}
                  value={filters.status}
                  onValueChange={(value) => setFilter("status", value)}
                  className="w-full"
                />
                <label className="flex min-h-7 items-center gap-1 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={filters.musicOnly}
                    onChange={(e) => setFilter("musicOnly", e.target.checked)}
                    className="size-3.5 accent-primary"
                  />
                  Music only
                </label>
                <label className="flex min-h-7 items-center gap-1 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={filters.downloadedOnly}
                    onChange={(e) =>
                      setFilter("downloadedOnly", e.target.checked)
                    }
                    className="size-3.5 accent-primary"
                  />
                  <span>Downloaded ({downloadedIds.size})</span>
                </label>
                {isFiltered() && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="col-span-2 justify-self-start"
                    onClick={() => {
                      setPage(1);
                      setFilters(DEFAULT_FILTERS);
                    }}
                  >
                    Clear
                  </Button>
                )}
              </div>
            </details>
          </section>
        )}

        <form onSubmit={handleSubmit} className="grid gap-2.5 px-4 py-3">
          <div className="grid gap-2">
            <h2 className="text-sm font-semibold text-foreground">
              Load a library
            </h2>
            <div
              id="library-upload-help"
              className="grid gap-2 rounded-lg border border-sidebar-border/60 bg-muted/55 px-3 py-2.5 text-xs leading-relaxed wrap-anywhere text-muted-foreground"
            >
              <p>
                <strong className="font-medium text-foreground">
                  Single CSV.
                </strong>{" "}
                Use a <code>Video ID</code>, <code>VideoId</code>, or{" "}
                <code>video_id</code> header and one 11-character YouTube ID per
                row.
              </p>
              <p>
                <strong className="font-medium text-foreground">
                  Google Takeout.
                </strong>{" "}
                Extract the archive and select the playlist CSVs together, such
                as <code>Fav videos.csv</code> or <code>*-videos.csv</code>.
                Include <code>music library songs.csv</code> if available.
              </p>
            </div>
          </div>
          <CsvFilePicker
            files={files}
            disabled={loading}
            onFilesChange={(nextFiles) => {
              setFiles(nextFiles);
              setMergeNote(null);
            }}
            onFileReject={(file, message) =>
              setError(`${file.name} — ${message}`)
            }
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" size="sm" disabled={loading || !!deleting}>
              {loading ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Working…
                </>
              ) : (
                "Fetch metadata"
              )}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={clearSaved}
              disabled={loading || !!deleting}
            >
              Reset
            </Button>
          </div>
          <div
            role="status"
            className={
              importPhase ? "text-xs text-muted-foreground" : "sr-only"
            }
          >
            {importPhase && IMPORT_STATUS[importPhase]}
          </div>
          {fileName && (
            <p className="text-xs break-words text-muted-foreground">
              Loaded: {fileName}
            </p>
          )}
          {mergeNote && (
            <p className="text-xs break-words text-success">{mergeNote}</p>
          )}
        </form>

        {error && (
          <p
            className="bg-destructive/10 px-4 py-3 text-sm text-destructive"
            role="alert"
          >
            {error}
          </p>
        )}

        {(downloadedCount > 0 || zipMeta || zipNote) && (
          <section
            aria-label="Download archive"
            className="grid gap-2 px-4 py-3"
          >
            {downloadedCount > 0 && (
              <TooltipHint content="Zip all downloaded files and save the archive via your browser">
                <Button
                  size="sm"
                  variant="outline"
                  className="justify-self-start"
                  onClick={zipAllDownloads}
                  disabled={zipLoading}
                >
                  {zipLoading ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Archive className="size-3.5" />
                  )}
                  {zipLoading
                    ? "Zipping…"
                    : `Zip all (${downloadedCount.toLocaleString()})`}
                </Button>
              </TooltipHint>
            )}
            {zipMeta && (
              <p className="text-xs text-muted-foreground">
                Last export{" "}
                <span className="font-semibold tabular-nums text-foreground">
                  {zipMeta.count.toLocaleString()} file
                  {zipMeta.count === 1 ? "" : "s"} ·{" "}
                  {zipMeta.sizeBytes >= 1e9
                    ? `${(zipMeta.sizeBytes / 1024 ** 3).toFixed(2)} GB`
                    : `${(zipMeta.sizeBytes / 1024 ** 2).toFixed(1)} MB`}
                </span>
                <span className="block">
                  {new Date(zipMeta.builtAt).toLocaleString(undefined, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </span>
              </p>
            )}
            {zipNote && <p className="text-xs text-success">{zipNote}</p>}
          </section>
        )}
      </aside>

      <main className="flex min-w-0 flex-col lg:max-h-full">
        {importPhase === "metadata" && !result && (
          <div className="overflow-auto rounded-xl border border-border bg-card text-card-foreground shadow-xs scrollbar-thin lg:min-h-0 lg:scrollbar-gutter-stable">
            <table className="w-full min-w-[30rem] text-left text-xs sm:text-sm">
              <thead className="sticky top-0 z-10 border-b border-border bg-muted text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="w-10 px-3 py-2.5">
                    <span className="sr-only">Select</span>
                  </th>
                  <th className="w-full px-3 py-2.5 font-medium">Video</th>
                  <th className="hidden px-3 py-2.5 font-medium lg:table-cell">
                    Channel
                  </th>
                  <th className="px-3 py-2.5 font-medium">Duration</th>
                  <th className="px-3 py-2.5 font-medium">Views</th>
                  <th className="hidden px-3 py-2.5 font-medium xl:table-cell">
                    Published
                  </th>
                  <th className="px-3 py-2.5">
                    <span className="sr-only">Remove</span>
                  </th>
                  <th className="px-3 py-2.5 font-medium">Download</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {Array.from({ length: DEFAULT_PAGE_SIZE }, (_, i) => (
                  <tr key={i}>
                    <td className="px-3 py-2">
                      <div className="size-4 animate-pulse rounded bg-muted" />
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-3">
                        <div className="aspect-video w-16 shrink-0 animate-pulse rounded-md bg-muted sm:w-20" />
                        <div className="h-3 w-2/5 animate-pulse rounded bg-muted" />
                      </div>
                    </td>
                    <td className="hidden px-3 py-2 lg:table-cell">
                      <div className="h-3 w-24 animate-pulse rounded bg-muted" />
                    </td>
                    <td className="px-3 py-2">
                      <div className="h-3 w-12 animate-pulse rounded bg-muted" />
                    </td>
                    <td className="px-3 py-2">
                      <div className="h-3 w-10 animate-pulse rounded bg-muted" />
                    </td>
                    <td className="hidden px-3 py-2 xl:table-cell">
                      <div className="h-3 w-20 animate-pulse rounded bg-muted" />
                    </td>
                    <td className="px-3 py-2">
                      <div className="size-4 animate-pulse rounded bg-muted" />
                    </td>
                    <td className="px-3 py-2">
                      <div className="h-7 w-24 animate-pulse rounded-lg bg-muted" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {result && (
          <div
            ref={resultsRef}
            role="region"
            aria-label="Library results"
            tabIndex={0}
            className="overflow-auto rounded-xl border border-border bg-card text-card-foreground shadow-xs scrollbar-thin focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring lg:min-h-0 lg:scrollbar-gutter-stable"
          >
            <table className="w-full min-w-[30rem] text-left text-xs sm:text-sm">
              <thead className="sticky top-0 z-10 border-b border-border bg-muted text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="w-10 px-3 py-2.5">
                    <input
                      ref={headerCheckboxRef}
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleSelectAll}
                      aria-label="Select all videos on this page"
                      className="block size-4 accent-primary"
                    />
                  </th>
                  <th className="w-full px-3 py-2.5 font-medium">Video</th>
                  <th className="hidden px-3 py-2.5 font-medium lg:table-cell">
                    Channel
                  </th>
                  <th className="px-3 py-2.5 font-medium">Duration</th>
                  <th className="px-3 py-2.5 font-medium">Views</th>
                  <th className="hidden px-3 py-2.5 font-medium xl:table-cell">
                    Published
                  </th>
                  <th className="px-3 py-2.5">
                    <span className="sr-only">Remove</span>
                  </th>
                  <th className="px-3 py-2.5 font-medium">Download</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {pageVideos.map((v) => {
                  const entries = registry[v.id] ?? {};
                  const allEntries = Object.values(entries);
                  const doneEntries = allEntries.filter(
                    (e) => e.status === "done",
                  );
                  const activeEntries = allEntries.filter(
                    (e) => e.status === "queued" || e.status === "in_progress",
                  );
                  const failedEntries = allEntries.filter(
                    (e) => e.status === "failed",
                  );
                  const isExpanded = expandedId === v.id;
                  const playingEntry =
                    playing?.videoId === v.id
                      ? doneEntries.find(
                          (e) => e.formatKey === playing.formatKey,
                        )
                      : undefined;
                  return (
                    <Fragment key={v.id}>
                      <tr
                        className={
                          isExpanded ? "bg-muted" : "hover:bg-muted/55"
                        }
                      >
                        <td className="px-3 py-2">
                          <input
                            type="checkbox"
                            checked={selected.has(v.id)}
                            onChange={() => toggleSelect(v.id)}
                            aria-label={`Select ${v.title}`}
                            className="block size-4 accent-primary"
                          />
                        </td>
                        <td className="max-w-0 px-3 py-2">
                          <div
                            className={
                              v.thumbnail
                                ? "relative flex min-h-9 flex-col justify-center pl-19 sm:min-h-12 sm:pl-23"
                                : undefined
                            }
                          >
                            <TooltipHint content={v.title}>
                              <a
                                href={v.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="group block"
                              >
                                {v.thumbnail && (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={v.thumbnail}
                                    alt=""
                                    className="absolute top-1/2 left-0 aspect-video w-16 -translate-y-1/2 rounded-md object-cover sm:w-20"
                                  />
                                )}
                                <span className="block truncate font-medium text-foreground group-hover:underline">
                                  {v.title}
                                </span>
                                {v.artist && (
                                  <span className="block truncate text-xs text-muted-foreground">
                                    {v.artist}
                                    {v.album ? ` — ${v.album}` : ""}
                                  </span>
                                )}
                              </a>
                            </TooltipHint>
                            {allEntries.length > 0 && (
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                {doneEntries.map((e) => (
                                  <span
                                    key={e.formatKey}
                                    className="inline-flex items-center gap-1.5 rounded-md bg-success/10 px-2 py-0.5 text-xs text-success"
                                  >
                                    <TooltipHint content={e.file}>
                                      <span
                                        className="inline-flex items-center gap-1 rounded-sm focus-visible:outline-2"
                                        tabIndex={e.file ? 0 : undefined}
                                      >
                                        <Check className="size-2.5" />
                                        {e.label}
                                      </span>
                                    </TooltipHint>
                                    <TooltipHint content="Play">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPlaying(
                                            playing?.videoId === v.id &&
                                              playing.formatKey === e.formatKey
                                              ? null
                                              : {
                                                  videoId: v.id,
                                                  formatKey: e.formatKey,
                                                },
                                          )
                                        }
                                        aria-label={`Play ${e.label}`}
                                        className="text-success hover:text-success/80"
                                      >
                                        <Play className="size-2.5" />
                                      </button>
                                    </TooltipHint>
                                    {e.mode && (
                                      <TooltipHint content="Redownload">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            redownloadEntry(v.id, e)
                                          }
                                          disabled={
                                            removingKey ===
                                            `${v.id}:${e.formatKey}`
                                          }
                                          aria-label={`Redownload ${e.label}`}
                                          className="text-success hover:text-success/80 disabled:opacity-50"
                                        >
                                          {removingKey ===
                                          `${v.id}:${e.formatKey}` ? (
                                            <Loader2 className="size-2.5 animate-spin" />
                                          ) : (
                                            <RotateCcw className="size-2.5" />
                                          )}
                                        </button>
                                      </TooltipHint>
                                    )}
                                    <TooltipHint content="Delete">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          removeDownloadEntry(v.id, e.formatKey)
                                        }
                                        disabled={
                                          removingKey ===
                                          `${v.id}:${e.formatKey}`
                                        }
                                        aria-label={`Delete ${e.label}`}
                                        className="text-success hover:text-destructive disabled:opacity-50"
                                      >
                                        {removingKey ===
                                        `${v.id}:${e.formatKey}` ? (
                                          <Loader2 className="size-2.5 animate-spin" />
                                        ) : (
                                          <Trash2 className="size-2.5" />
                                        )}
                                      </button>
                                    </TooltipHint>
                                  </span>
                                ))}
                                {activeEntries.map((e) => (
                                  <span
                                    key={e.formatKey}
                                    className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground"
                                  >
                                    <Download className="size-2.5 animate-pulse" />
                                    {e.label}
                                  </span>
                                ))}
                                {failedEntries.map((e) => {
                                  const key = `${v.id}:${e.formatKey}`;
                                  const removing = removingKey === key;
                                  return (
                                    <span
                                      key={e.formatKey}
                                      className="inline-flex items-center gap-1.5 rounded-md bg-destructive/10 px-2 py-0.5 text-xs text-destructive"
                                    >
                                      <TooltipHint content={e.error}>
                                        <span
                                          className="inline-flex items-center gap-0.5 rounded-sm focus-visible:outline-2"
                                          tabIndex={e.error ? 0 : undefined}
                                        >
                                          <RotateCw className="size-2.5" />
                                          {e.label}
                                        </span>
                                      </TooltipHint>
                                      {e.mode && (
                                        <TooltipHint content="Retry">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              redownloadEntry(v.id, e)
                                            }
                                            disabled={removing}
                                            aria-label={`Retry ${e.label}`}
                                            className="text-destructive hover:text-destructive/80 disabled:opacity-50"
                                          >
                                            {removing ? (
                                              <Loader2 className="size-2.5 animate-spin" />
                                            ) : (
                                              <RotateCcw className="size-2.5" />
                                            )}
                                          </button>
                                        </TooltipHint>
                                      )}
                                      <TooltipHint content="Delete">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            removeDownloadEntry(
                                              v.id,
                                              e.formatKey,
                                            )
                                          }
                                          disabled={removing}
                                          aria-label={`Delete ${e.label}`}
                                          className="text-destructive hover:text-destructive/80 disabled:opacity-50"
                                        >
                                          {removing ? (
                                            <Loader2 className="size-2.5 animate-spin" />
                                          ) : (
                                            <Trash2 className="size-2.5" />
                                          )}
                                        </button>
                                      </TooltipHint>
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                          {playingEntry && (
                            <div className="mt-1.5 flex items-center gap-1.5">
                              {/\.(m4a|mp3|opus|ogg|weba)$/i.test(
                                playingEntry.file ?? "",
                              ) ? (
                                <audio
                                  key={playingEntry.formatKey}
                                  controls
                                  autoPlay
                                  src={`/api/downloads/file?videoId=${v.id}&formatKey=${encodeURIComponent(playingEntry.formatKey)}`}
                                  className="h-8 w-full max-w-md"
                                />
                              ) : (
                                <video
                                  key={playingEntry.formatKey}
                                  controls
                                  autoPlay
                                  src={`/api/downloads/file?videoId=${v.id}&formatKey=${encodeURIComponent(playingEntry.formatKey)}`}
                                  className="w-full max-w-md rounded-lg"
                                />
                              )}
                              <TooltipHint content="Close player">
                                <button
                                  type="button"
                                  onClick={() => setPlaying(null)}
                                  aria-label="Close player"
                                  className="text-muted-foreground hover:text-foreground"
                                >
                                  <X className="size-3.5" />
                                </button>
                              </TooltipHint>
                            </div>
                          )}
                        </td>
                        <td className="hidden max-w-32 px-3 py-2 text-muted-foreground lg:table-cell">
                          <TooltipHint content={v.channel}>
                            <span
                              className="block truncate rounded-sm focus-visible:outline-2"
                              tabIndex={v.channel ? 0 : undefined}
                            >
                              {v.channel || "-"}
                            </span>
                          </TooltipHint>
                        </td>
                        <td className="px-3 py-2 tabular-nums text-muted-foreground">
                          {formatDuration(v.duration)}
                        </td>
                        <td className="px-3 py-2 tabular-nums text-muted-foreground">
                          {formatCount(v.viewCount)}
                        </td>
                        <td className="hidden px-3 py-2 whitespace-nowrap text-muted-foreground xl:table-cell">
                          {v.publishedAt
                            ? new Date(v.publishedAt).toLocaleDateString()
                            : "-"}
                        </td>
                        <td className="px-3 py-2">
                          <TooltipHint content="Remove from library">
                            <button
                              type="button"
                              onClick={() => deleteVideoRows(new Set([v.id]))}
                              disabled={loading || batchLoading || !!deleting}
                              aria-label={`Remove ${v.title} from library`}
                              className="inline-flex text-muted-foreground hover:text-destructive disabled:opacity-50"
                            >
                              {deleting?.ids.has(v.id) ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="size-3.5" />
                              )}
                            </button>
                          </TooltipHint>
                        </td>
                        <td className="px-3 py-2">
                          <RowDownloadButton
                            title={v.title}
                            defaultMode={v.artist ? "audio-best" : "video-best"}
                            videoStatus={presetStatus(
                              v.id,
                              "video-best",
                              entries,
                              formatsByVideo[v.id],
                              pendingDownloads,
                            )}
                            audioStatus={presetStatus(
                              v.id,
                              "audio-best",
                              entries,
                              formatsByVideo[v.id],
                              pendingDownloads,
                            )}
                            formatsOpen={isExpanded}
                            onDownload={(mode) => requestDownload(v.id, mode)}
                            onToggleFormats={() => toggleFormats(v.id)}
                          />
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-background">
                          <td colSpan={8} className="px-4 py-3 sm:px-6">
                            <FormatPanel
                              video={v}
                              formats={formatsByVideo[v.id]}
                              loading={!!formatsLoading[v.id]}
                              error={formatsError[v.id]}
                              entries={entries}
                              pending={pendingDownloads}
                              onDownload={requestDownload}
                            />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
                {pageNotFound.map((id) => (
                  <tr key={id} className="bg-accent/15">
                    <td />
                    <td colSpan={5} className="px-3 py-2 text-foreground">
                      Not found: <code>{id}</code>
                    </td>
                    <td className="px-3 py-2">
                      {VIDEO_ID_RE.test(id) && (
                        <TooltipHint content="Remove from library">
                          <button
                            type="button"
                            onClick={() => deleteVideoRows(new Set([id]))}
                            disabled={loading || batchLoading || !!deleting}
                            aria-label={`Remove ${id} from library`}
                            className="inline-flex text-muted-foreground hover:text-destructive disabled:opacity-50"
                          >
                            {deleting?.ids.has(id) ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="size-3.5" />
                            )}
                          </button>
                        </TooltipHint>
                      )}
                    </td>
                    <td />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {result && (
          <SelectionActionBar
            selectedCount={selected.size}
            disabled={loading || batchLoading || !!deleting}
            downloading={batchLoading}
            deleting={deleting?.batch ?? false}
            onDownload={requestBatchDownload}
            onDelete={() => deleteVideoRows(selected, true)}
            onClear={() => setSelected(new Set())}
          />
        )}

        {!result && !loading && (
          <p className="rounded-xl border border-border bg-card text-card-foreground shadow-xs p-3 text-sm text-muted-foreground">
            Import a CSV to see your videos here.
          </p>
        )}
      </main>
    </div>
  );
}
