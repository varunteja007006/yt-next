import {
  getRegistry,
  removeDownload,
  startDownload,
  syncRegistry,
  type DownloadEntry,
  type DownloadMode,
} from "@/lib/downloads";
import { getZipExportMeta, zipAllDownloads } from "@/lib/download-zip";
import { VIDEO_ID_RE } from "@/lib/csv";

type DownloadRequest = Partial<Parameters<typeof startDownload>[0]>;

const MODES: DownloadMode[] = [
  "audio-best",
  "audio-itag",
  "video-best",
  "video-only-itag",
  "muxed-itag",
];

async function enqueueDownload({ videoId, mode, itag, label }: DownloadRequest) {
  if (!videoId || !VIDEO_ID_RE.test(videoId)) {
    return { error: "Invalid videoId", status: 400 };
  }
  if (!mode || !MODES.includes(mode)) {
    return { error: "Invalid mode", status: 400 };
  }
  if (mode.endsWith("-itag") && !itag) {
    return { error: "itag required for this mode", status: 400 };
  }
  try {
    return { result: await startDownload({ videoId, mode, itag, label }) };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Failed to start download",
      status: 500,
    };
  }
}

export async function GET() {
  await syncRegistry();
  return Response.json({ downloads: getRegistry(), zipMeta: getZipExportMeta() });
}

export async function POST(request: Request) {
  let body: DownloadRequest & {
    action?: string;
    formatKey?: string;
    items?: Array<DownloadRequest | null>;
  };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  await syncRegistry();

  if (body.action === "zip") {
    try {
      const result = await zipAllDownloads();
      return Response.json({
        ...result,
        zipMeta: getZipExportMeta(),
        downloads: getRegistry(),
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to create zip";
      return Response.json({ error: message }, { status: 400 });
    }
  }

  if (body.action === "remove") {
    if (!body.videoId || !body.formatKey) {
      return Response.json(
        { error: "videoId and formatKey required" },
        { status: 400 }
      );
    }
    await removeDownload(body.videoId, body.formatKey);
    return Response.json({ downloads: getRegistry() });
  }

  // Batch mode: enqueue one download per item. Per-item validation failures
  // and start errors are reported individually instead of aborting the batch.
  if (body.items !== undefined) {
    if (!Array.isArray(body.items) || body.items.length === 0) {
      return Response.json(
        { error: "items must be a non-empty array" },
        { status: 400 }
      );
    }
    const results: Array<{
      videoId: string;
      skipped?: boolean;
      entry?: DownloadEntry;
      error?: string;
    }> = [];
    for (const item of body.items) {
      const { result, error } = await enqueueDownload(item ?? {});
      results.push({ videoId: item?.videoId ?? "", ...result, error });
    }
    return Response.json({ results, downloads: getRegistry() });
  }

  const { result, error, status } = await enqueueDownload(body);
  if (status !== undefined) {
    return Response.json({ error }, { status });
  }
  return Response.json({ ...result, downloads: getRegistry() });
}
