<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Repository Guide

## Commands

- Use `pnpm`; `pnpm-lock.yaml` is the authoritative lockfile.
- Start local development with `pnpm dev --hostname localhost` and open `http://localhost:3000`.
- After a production build, run `pnpm start --hostname localhost`.
- Run checks in this order: `pnpm lint`, `pnpm exec tsc --noEmit`, then `pnpm build`.
- There is no test script or test suite currently configured; do not claim tests passed when only lint, typecheck, or build ran.

## Architecture

- This is a single-package Next App Router application, not a monorepo.
- `app/page.tsx` contains the client UI and upload/filter/download interactions.
- `app/api/**/route.ts` contains metadata, format, download, library, and settings endpoints.
- `lib/csv.ts` parses libraries and `lib/takeout.ts` merges Takeout exports. `lib/youtube.ts` fetches metadata and `lib/formats.ts` invokes `yt-dlp` for format data.
- `lib/downloads.ts` manages the in-process serial queue, download registry, and ZIP export. `lib/db.ts` manages the SQLite store for the library, registry, caches, and settings.
- Git ignores `data/`, `downloads/`, and the last server-side ZIP at `downloads-export.zip`. If the download registry is empty, the app can import the legacy `.cache/downloads.json` and rename it to `downloads.json.imported`.
- The app serves one user on one machine and has no authentication or multi-user isolation. Keep it bound to `localhost`.
- Formats and downloads require `yt-dlp`. Audio extraction and video merging require `ffmpeg`, and bulk export requires `zip`. See [SETUP.md](SETUP.md) for the Node.js and tool requirements.

## Workflow

- Preserve the generated Next.js instruction block above; `next dev` may regenerate it.
- Before changing Next.js behavior or APIs, read the relevant guide under `node_modules/next/dist/docs/` as required by the generated block.
- Keep API validation and client behavior aligned when changing request or response shapes; shared API schemas/types do not currently exist.
- For a new work item, create `docs/todos/<title>-<YYYY-MM-DD>.md` and add its link, description, status, and completion percentage to [the todo index](docs/todos/todo.md).
- Update the `model`, `last-updated` (`DD-MM-YYYY`), and `user` metadata when editing a todo. Move completed items to `docs/todos/done/` and update their index links.
