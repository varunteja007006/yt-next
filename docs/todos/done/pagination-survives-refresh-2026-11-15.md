---
model: gpt-6.2-sol
last-updated: 23-11-2026
user: varunteja
---

# Pagination survives refresh via URL params

Persist `page` and `pageSize` in the URL query string so a refresh or direct link
reopens the saved library at the requested page and page size.

- Initial `page` / `pageSize` state is read from `?page=` / `?pageSize=` in
  lazy `useState` initializers (server render falls back to defaults; no
  hydration mismatch because `result` is always null on first render).
- A `useEffect` mirrors the clamped `currentPage` and `pageSize` back into the
  URL with `history.replaceState` (no navigation, no scroll jump) once data is
  loaded, so an empty app never grows a query string.
- `useSearchParams` was deliberately avoided: on a statically prerendered page
  it requires a `Suspense` boundary or the production build fails.

## Verified behavior

- [x] Restore the page number and rows per page on refresh, direct URL opens,
  and legacy saved-library migration.
- [x] Use page 1 for invalid or too-low page numbers and the last page for
  oversized page numbers. **Prev** works immediately after clamping.
- [x] Start fresh CSV and merged Takeout imports on page 1 while keeping the
  current rows per page.

Verified in headless Chrome against a production build with a disposable SQLite
library. `pnpm lint`, `pnpm exec tsc --noEmit`, and `pnpm build` passed.
