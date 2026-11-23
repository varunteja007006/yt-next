"use client";

import { useEffect, useRef } from "react";
import { THEME_STORAGE_KEY } from "@/lib/theme";

export function ThemeSelect() {
  const selectRef = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    if (selectRef.current) {
      selectRef.current.value = document.documentElement.dataset.theme ?? "system";
    }
  }, []);

  return (
    <div className="flex items-center gap-2 text-xs font-semibold text-muted">
      <label htmlFor="theme-select">Theme</label>
      <select
        id="theme-select"
        ref={selectRef}
        defaultValue="system"
        className="field h-8 rounded-lg px-2 text-xs"
        onChange={(event) => {
          const theme = event.currentTarget.value;
          const root = document.documentElement;
          if (theme === "system") delete root.dataset.theme;
          else root.dataset.theme = theme;

          try {
            localStorage.setItem(THEME_STORAGE_KEY, theme);
          } catch {
            // The selection still applies when browser storage is unavailable.
          }
        }}
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </div>
  );
}
