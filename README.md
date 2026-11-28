# yt-next

A local YouTube library and downloader for one user on one machine. Import a CSV
of video IDs or merge Google Takeout CSVs, browse the library, and queue video or
audio downloads.

## Quick start

Use Node.js 24 LTS or Node.js 22.13 or later in the 22.x line, and install pnpm.
Install `yt-dlp` for formats and downloads, `ffmpeg` for audio extraction and
stream merging, and `zip` for bulk export. See the [setup guide](SETUP.md) for
installation, usage, and troubleshooting.

```bash
pnpm install
pnpm dev --hostname localhost
```

Open [http://localhost:3000](http://localhost:3000). Keep the server on localhost
because the app has no authentication.

## Library and downloads

- Search by title, channel, artist, or album. Filter results and select videos
  across pages for a batch download.
- Open **Formats** to choose best video, best audio, or a specific format.
  Play completed media in the library, redownload it, or delete the file.
- Select **Zip all** to export completed downloads as `yt-next-downloads.zip`
  through your browser.

The app stores the saved library, download registry, caches, and settings in
`data/yt-next.db`. Media files live in `downloads/`. The server keeps a copy
of the last ZIP export at `downloads-export.zip`. Git ignores all three paths.

## Development

```bash
pnpm lint
pnpm exec tsc --noEmit
pnpm build
pnpm start --hostname localhost
```

See the [repository guide](AGENTS.md) and [project todo index](docs/todos/todo.md).
