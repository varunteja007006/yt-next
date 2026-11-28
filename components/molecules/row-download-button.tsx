import {
  Check,
  ChevronDown,
  Download,
  List,
  Loader2,
  Music,
  Video,
} from "lucide-react";
import { TooltipHint } from "@/components/atoms/tooltip-hint";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { BestMode } from "@/lib/best-format";
import type { DownloadStatus } from "@/lib/downloads";

const presets = [
  { mode: "video-best", label: "Best video", icon: Video },
  { mode: "audio-best", label: "Best audio", icon: Music },
] as const;

const statusLabels = {
  starting: "Starting…",
  queued: "Queued",
  in_progress: "Downloading…",
  done: "Downloaded",
  failed: "",
};

export function RowDownloadButton({
  title,
  defaultMode,
  videoStatus,
  audioStatus,
  formatsOpen,
  onDownload,
  onToggleFormats,
}: {
  title: string;
  defaultMode: BestMode;
  videoStatus: DownloadStatus | "starting" | undefined;
  audioStatus: DownloadStatus | "starting" | undefined;
  formatsOpen: boolean;
  onDownload: (mode: BestMode) => void;
  onToggleFormats: () => void;
}) {
  const statuses = { "video-best": videoStatus, "audio-best": audioStatus };
  const status = statuses[defaultMode];
  const statusLabel = status && statusLabels[status];
  const label = defaultMode === "audio-best" ? "Best audio" : "Best video";

  return (
    <div className="inline-flex items-stretch whitespace-nowrap">
      <Button
        size="sm"
        variant="outline"
        className="relative min-w-23 justify-start rounded-r-none focus-visible:z-10"
        aria-label={
          statusLabel
            ? `${label} for ${title}: ${statusLabel}`
            : `${label} for ${title}`
        }
        disabled={!!statusLabel}
        onClick={() => onDownload(defaultMode)}
      >
        {status === "done" ? (
          <Check aria-hidden="true" />
        ) : statusLabel ? (
          <Loader2 aria-hidden="true" className="animate-spin" />
        ) : (
          <Download aria-hidden="true" />
        )}
        {label}
      </Button>
      <DropdownMenu modal={false}>
        <TooltipHint content="Download options">
          <DropdownMenuTrigger
            aria-label={`Download options for ${title}`}
            render={
              <Button
                size="sm"
                variant="outline"
                className="relative min-w-8 rounded-l-none border-l-0 px-1.5 focus-visible:z-10"
              />
            }
          >
            <ChevronDown aria-hidden="true" />
          </DropdownMenuTrigger>
        </TooltipHint>
        <DropdownMenuContent>
          {presets.map(({ mode, label, icon: Icon }) => {
            const status = statuses[mode];
            const statusLabel = status && statusLabels[status];
            return (
              <DropdownMenuItem
                key={mode}
                label={label}
                disabled={!!statusLabel}
                onClick={() => onDownload(mode)}
              >
                <Icon aria-hidden="true" />
                {label}
                {statusLabel && (
                  <span className="ml-auto text-xs text-muted-foreground">
                    {statusLabel}
                  </span>
                )}
              </DropdownMenuItem>
            );
          })}
          <DropdownMenuItem onClick={onToggleFormats}>
            <List aria-hidden="true" />
            {formatsOpen ? "Hide specific formats" : "Specific formats"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
