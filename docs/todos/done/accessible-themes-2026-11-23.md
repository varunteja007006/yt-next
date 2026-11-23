---
model: gpt-6.2-sol
last-updated: 23-11-2026
user: varunteja
---

# Accessible themes and UI refresh

- [x] Review the existing UI states and installed Next.js guidance.
- [x] Add Light, Dark, and System themes and refresh the library surfaces.
- [x] Verify contrast, keyboard focus, responsive layouts, and project checks.
- [x] Document integration overlaps.

The pagination work also edits `app/page.tsx`. Keep its behavior and carry
over the themed classes on the pagination controls. The cleanup also touches
`app/page.tsx`, `app/globals.css`, and `docs/todos/todo.md`, and extracts UI
into `components/organisms/`. Carry the format and library styles into those
components where the markup moved. Match the button variant classes to any
changes the cleanup makes to the shared button.

## Verification

- Ran `pnpm lint`, `pnpm exec tsc --noEmit`, and `pnpm build` in order.
- Checked the production UI in Chromium at 320, 390, 700, and 1280 px
  using mocked API responses and playable sample media. Checked theme
  switching and reload, keyboard focus, filters, pagination, loading,
  download states, format errors, and audio and video controls.
- Rechecked long channel names at 320 and 390 px with normal and 150%
  text sizes. At 320 px, the batch controls stayed in the document flow
  and did not obscure keyboard focus on the library controls.
- Measured text contrast of at least 5.67:1 in Light and 5.42:1 in Dark
  across the sampled surfaces. Control borders and focus indicators reached
  at least 3.25:1 in Light and 3.60:1 in Dark against sampled backgrounds.
