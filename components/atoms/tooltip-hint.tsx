import type { ReactElement } from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export function TooltipHint({
  content,
  children,
  side,
}: {
  content?: string;
  children: ReactElement;
  side?: "top" | "bottom";
}) {
  return (
    <Tooltip disabled={!content}>
      <TooltipTrigger render={children} />
      <TooltipContent
        side={side}
        className="max-w-[min(20rem,calc(100vw_-_2rem))] wrap-anywhere"
      >
        {content}
      </TooltipContent>
    </Tooltip>
  );
}
