"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const modes = {
  light: { label: "Light", icon: Sun, next: "dark" },
  dark: { label: "Dark", icon: Moon, next: "system" },
  system: { label: "System", icon: Monitor, next: "light" },
} as const;

// During hydration the saved preference is only available in the browser.
const subscribe = () => () => {};

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const mode =
    ready && (theme === "light" || theme === "system") ? theme : "dark";
  const { label, icon: Icon, next } = modes[mode];

  return (
    <Tooltip>
      <TooltipTrigger
        closeOnClick={false}
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={!ready}
            aria-label={`Theme: ${label}. Switch to ${modes[next].label}.`}
            onClick={() => setTheme(next)}
          />
        }
      >
        <Icon aria-hidden="true" className="size-3.5" />
      </TooltipTrigger>
      <TooltipContent side="bottom" align="end">
        Theme: {label} · Next: {modes[next].label}
      </TooltipContent>
    </Tooltip>
  );
}
