import { Download, Loader2, RotateCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { resolveBestFormat } from "@/lib/best-format";
import type { DownloadEntry, DownloadMode } from "@/lib/downloads";
import type { VideoFormatInfo } from "@/lib/formats";
import type { VideoMetadata } from "@/lib/youtube";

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

const FORMAT_MODES = {
  audio: "audio-itag",
  video: "video-only-itag",
  muxed: "muxed-itag",
} as const satisfies Record<VideoFormatInfo["kind"], DownloadMode>;

export function FormatPanel({
  video,
  formats,
  loading,
  error,
  entries,
  pending,
  onDownload,
}: {
  video: Pick<VideoMetadata, "id" | "duration">;
  formats?: VideoFormatInfo[];
  loading: boolean;
  error?: string;
  entries: Record<string, DownloadEntry>;
  pending: Set<string>;
  onDownload: (
    videoId: string,
    mode: DownloadMode,
    itag?: string,
    label?: string,
  ) => void;
}) {
  const audioFormats = (formats ?? []).filter((f) => f.kind === "audio");
  const videoFormats = (formats ?? []).filter(
    (f) => f.kind !== "audio" && (f.height ?? 0) > 0,
  );

  // Best-mode requests are registered server-side under the resolved itag
  // key, so look the entry up the same way (falling back to the legacy
  // mode-named key while formats are unknown or resolution failed).
  const bestEntry = (
    mode: "video-best" | "audio-best",
  ): DownloadEntry | undefined => {
    if (formats) {
      const resolved = resolveBestFormat(mode, formats);
      if (resolved) return entries[`itag-${resolved.itag}`] ?? entries[mode];
    }
    return entries[mode];
  };
  const bestVideoEntry = bestEntry("video-best");
  const bestAudioEntry = bestEntry("audio-best");
  const bestVideoPending = pending.has(`${video.id}:video-best`);
  const bestAudioPending = pending.has(`${video.id}:audio-best`);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          onClick={() =>
            onDownload(
              video.id,
              "video-best",
              undefined,
              "Best video (max quality)",
            )
          }
          disabled={
            bestVideoEntry?.status === "done" ||
            bestVideoEntry?.status === "in_progress" ||
            bestVideoPending
          }
        >
          {bestVideoPending ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Download className="size-3.5" />
          )}
          {bestVideoEntry?.status === "done"
            ? `Video ✓ ${formatSize(bestVideoEntry.sizeBytes ?? null, false)}`
            : bestVideoPending
              ? "Starting…"
              : bestVideoEntry
                ? "Downloading…"
                : "Best video (max)"}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() =>
            onDownload(video.id, "audio-best", undefined, "Best audio")
          }
          disabled={
            bestAudioEntry?.status === "done" ||
            bestAudioEntry?.status === "in_progress" ||
            bestAudioPending
          }
        >
          {bestAudioPending ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Download className="size-3.5" />
          )}
          {bestAudioEntry?.status === "done"
            ? `Audio ✓ ${formatSize(bestAudioEntry.sizeBytes ?? null, false)}`
            : bestAudioPending
              ? "Starting…"
              : bestAudioEntry
                ? "Downloading…"
                : "Best audio"}
        </Button>
        <span className="text-xs text-slate-500">
          Saved to <code>downloads/{video.id}/</code>
        </span>
      </div>

      {loading && (
        <div className="flex flex-col gap-4">
          {[0, 1].map((group) => (
            <div key={group}>
              <p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">
                {group === 0 ? "Video" : "Audio"}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {Array.from({ length: group === 0 ? 4 : 3 }, (_, i) => (
                  <div
                    key={i}
                    className={`h-6 animate-pulse rounded-lg bg-slate-800 ${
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
      {error && <p className="text-sm text-rose-300">{error}</p>}

      {formats && formats.length === 0 && (
        <p className="text-sm text-slate-400">No downloadable formats found.</p>
      )}

      {[
        { title: "Video", formats: videoFormats },
        { title: "Audio", formats: audioFormats },
      ].map(({ title, formats }) => formats.length > 0 && (
        <div key={title}>
          <p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">
            {title}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {formats.map((f) => {
              const formatKey = `itag-${f.itag}`;
              const entry = entries[formatKey];
              const pendingDownload = pending.has(`${video.id}:${formatKey}`);
              const busy =
                pendingDownload ||
                entry?.status === "in_progress" ||
                entry?.status === "queued";
              return (
                <button
                  key={f.itag}
                  disabled={busy || entry?.status === "done"}
                  onClick={() =>
                    onDownload(
                      video.id,
                      FORMAT_MODES[f.kind],
                      f.itag,
                      f.kind === "audio" ? f.label : `${f.label} ${f.ext.toUpperCase()}`,
                    )
                  }
                  title={entry?.error}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                    entry?.status === "done"
                      ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200"
                      : busy
                        ? "border-red-500/40 bg-red-500/10 text-red-200"
                        : entry?.status === "failed"
                          ? "border-rose-400/40 bg-rose-400/10 text-rose-200 hover:bg-rose-400/20"
                          : "border-slate-700 bg-slate-950/40 text-slate-200 hover:border-slate-500 hover:bg-slate-800"
                  }`}
                >
                  {entry?.status === "failed" &&
                    (pendingDownload ? (
                      <Loader2 className="size-3 animate-spin" />
                    ) : (
                      <RotateCw className="size-3" />
                    ))}
                  <strong>{f.label}</strong>
                  <span className="text-slate-500">
                    {f.ext} · {formatFormatSize(f, video.duration)}
                    {f.kind !== "audio" && f.fps && f.fps > 30 ? ` · ${f.fps}fps` : ""}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
