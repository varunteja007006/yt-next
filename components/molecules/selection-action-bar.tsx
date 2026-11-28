import { Loader2, Music, Trash2, Video } from "lucide-react";
import {
  ActionBar,
  ActionBarClose,
  ActionBarGroup,
  ActionBarItem,
  ActionBarSelection,
} from "@/components/ui/action-bar";
import { Button } from "@/components/ui/button";

type SelectionActionBarProps = {
  selectedCount: number;
  disabled: boolean;
  downloading: boolean;
  deleting: boolean;
  onDownload: (mode: "video-best" | "audio-best") => void;
  onDelete: () => void;
  onClear: () => void;
};

export function SelectionActionBar({
  selectedCount,
  disabled,
  downloading,
  deleting,
  onDownload,
  onDelete,
  onClear,
}: SelectionActionBarProps) {
  return (
    <ActionBar
      open={selectedCount > 0}
      onOpenChange={(open) => {
        if (!open && !disabled) onClear();
      }}
      aria-label="Selected videos"
      className="w-max max-w-[calc(100%-1rem)] flex-wrap justify-center shadow-lg"
    >
      <ActionBarSelection>{selectedCount} selected</ActionBarSelection>
      <ActionBarGroup className="flex-wrap justify-center">
        <ActionBarItem
          variant="default"
          disabled={disabled}
          onSelect={(event) => {
            event.preventDefault();
            onDownload("video-best");
          }}
        >
          {downloading ? (
            <Loader2 aria-hidden="true" className="animate-spin" />
          ) : (
            <Video aria-hidden="true" />
          )}
          {downloading ? "Starting…" : "Download best video"}
        </ActionBarItem>
        <ActionBarItem
          disabled={disabled}
          onSelect={(event) => {
            event.preventDefault();
            onDownload("audio-best");
          }}
        >
          {downloading ? (
            <Loader2 aria-hidden="true" className="animate-spin" />
          ) : (
            <Music aria-hidden="true" />
          )}
          {downloading ? "Starting…" : "Download best audio"}
        </ActionBarItem>
        <ActionBarItem
          variant="destructive"
          disabled={disabled}
          onSelect={(event) => {
            event.preventDefault();
            onDelete();
          }}
        >
          {deleting ? (
            <Loader2 aria-hidden="true" className="animate-spin" />
          ) : (
            <Trash2 aria-hidden="true" />
          )}
          {deleting ? "Deleting…" : "Delete selected"}
        </ActionBarItem>
      </ActionBarGroup>
      <ActionBarClose
        render={<Button variant="ghost" size="sm" />}
        aria-label="Clear selection"
        disabled={disabled}
      >
        Clear
      </ActionBarClose>
    </ActionBar>
  );
}
