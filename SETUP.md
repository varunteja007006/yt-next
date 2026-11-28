# Setup Guide

yt-next runs on the machine that stores the library and downloads. It uses
embedded SQLite and requires internet access to fetch YouTube metadata and media.

## Install prerequisites

| Tool | Used for |
| --- | --- |
| Node.js | Run Next.js and access the built-in `node:sqlite` module. Use Node.js 24 LTS or Node.js 22.13 or later in the 22.x line. |
| pnpm | Install dependencies from the repository lockfile and run scripts. |
| `yt-dlp` | List formats and download media. The app enables Node.js as a JavaScript runtime for yt-dlp. |
| `ffmpeg` | Extract audio and merge separate video and audio streams. |
| `zip` | Export completed downloads. Install the Info-ZIP command-line tool. |

Node.js 22.5 through 22.12 require an experimental flag to load SQLite.
[Node.js SQLite documentation](https://nodejs.org/download/release/v22.23.0/docs/api/sqlite.html)

Install Node.js and pnpm using your preferred version manager or the official
installation instructions. [Node.js downloads](https://nodejs.org/en/download/)
and [pnpm installation](https://pnpm.io/installation)

Install yt-dlp with its YouTube JavaScript components. Official executables
bundle them. If you use a distribution package, check whether it includes the
compatible `yt-dlp-ejs` components. [yt-dlp installation](https://github.com/yt-dlp/yt-dlp/wiki/Installation)
and [JavaScript components setup](https://github.com/yt-dlp/yt-dlp/wiki/EJS)

On Fedora, install `zip` and use `ffmpeg-free` if you do not already have
FFmpeg. Fedora's build supports a limited set of codecs.
[Fedora ZIP package](https://packages.fedoraproject.org/pkgs/zip/zip/) and
[Fedora FFmpeg package](https://packages.fedoraproject.org/pkgs/ffmpeg/ffmpeg-free/)

```bash
sudo dnf install zip
sudo dnf install ffmpeg-free
```

For macOS, Homebrew provides `ffmpeg` and macOS typically includes `zip`. On
Ubuntu or Debian, install the `ffmpeg` and `zip` packages. On Windows, keep the
project and tools in the same environment. For example, use Ubuntu in WSL with
the Linux tools.

Verify the tools from the same terminal that will run the app.

```bash
node --version
node -e "require('node:sqlite')"
pnpm --version
yt-dlp --version
ffmpeg -version
zip -v
```

## Start the app

Run from the project directory.

```bash
pnpm install
pnpm dev --hostname localhost
```

Open [http://localhost:3000](http://localhost:3000). Keep both development and
production servers bound to localhost. The app has no authentication or
multi-user isolation.

For a local production run, run the checks and build before starting the server.

```bash
pnpm lint
pnpm exec tsc --noEmit
pnpm build
pnpm start --hostname localhost
```

## Import a library

- **One CSV.** Include a header named `Video ID`, `VideoId`, or `video_id`
  and one 11-character YouTube ID per row. The app looks up each unique valid
  ID once. The repository includes a
  [sample merged CSV](youtube-music-video-ids-merged.csv).
- **Google Takeout.** Choose or drop playlist CSVs such as `Fav videos.csv`
  and, if available, `music library songs.csv` together. The merge accepts up
  to 50 CSVs at 5 MiB per file and reports counts for unique IDs, IDs appearing
  more than once, and invalid IDs. The merged result also has to fit the
  metadata import limit of 5,242,880 characters.

Select **Fetch metadata** to start processing. The sidebar shows the current
step while Cliproom reads or merges the CSVs, fetches metadata, and saves the
library. A successful import replaces the saved library, which the app reloads
on startup. **Remove from library**
drops every CSV row for that video and keeps downloaded media. **Reset**
clears the saved library and keeps downloaded media.

## Browse and download

1. Use the sidebar to search by title, channel, artist, or album. Open **Filters** for channel,
   duration, minimum views, availability, music, and download status.
   Unavailable videos appear when their IDs match the search.
2. Open **Formats** on a row to choose best video, best audio, or an individual
   format. For a batch, select rows across pages and choose **Download best
   video** or **Download best audio** from the selection bar. The table header
   checkbox selects videos on the current page.
3. Downloads run one at a time. Use **Play** to preview completed files in
   the row, **Redownload** to replace a download, or **Delete** to remove its
   file.

Use **Rows per page** to show 10, 25, 50, or 100 items, then use **Prev** and
**Next** to browse. The page number and size are restored from the URL on
refresh or when you follow a pagination link. Page sizes outside these choices
use 10. Invalid page numbers and values below 1 open page 1. Values above the
last page open the last page. Changing the page size or importing a CSV opens
page 1.

### Download age-restricted videos

Sign in to YouTube in a browser profile on the machine running the app. Confirm
that the account can play the video. Add the browser to `.env.local` in the
project directory. For example, use:

```dotenv
YTDLP_COOKIES_FROM_BROWSER=firefox
```

Restart the app and retry the download. While this setting is enabled, yt-dlp
reads that profile's cookies for format lookups and downloads. You can use
`chrome` or specify a profile such as `firefox:your-profile`. For Flatpak and
other profile locations, see the
[yt-dlp browser cookie guide](https://github.com/yt-dlp/yt-dlp/wiki/FAQ#how-do-i-pass-cookies-to-yt-dlp).

If the Linux package reports that `secretstorage` is missing, use the official
standalone Linux executable, which bundles that dependency. Set `YTDLP_BIN`
in `.env.local` to the absolute path to that executable.
[yt-dlp release downloads](https://github.com/yt-dlp/yt-dlp/releases/latest)

## Export a ZIP

When downloads are complete, choose **Zip all** to build a flat archive of
completed files in the local download registry. The archive includes files
outside the current page, filters, and selection. The browser saves
`yt-next-downloads.zip` using its download settings. **Last export** shows the
file count, archive size, and build time.

The button rebuilds `downloads-export.zip` at the project root. The download
endpoint reuses the server copy when its file list matches the current completed
downloads. It rebuilds the archive when the copy is missing or the file list
changes.

## Local storage

The app creates its runtime files in the project directory. The server user
needs write access there.

| Path | Contents |
| --- | --- |
| `data/yt-next.db` | Saved CSV, download registry, metadata and format caches, font-size preference, and last ZIP export details. |
| `downloads/<video-id>/` | Downloaded audio and video. |
| `downloads-export.zip` | Server copy of the most recently built ZIP. |

For a backup, stop the server and copy `data/` and `downloads/`. The download
registry is reconciled with files on disk when the downloads endpoint runs.

## Troubleshooting

- **Formats are missing or yt-dlp cannot find a JavaScript runtime.** Check
  that `yt-dlp` and `node` are on the server's `PATH` and that yt-dlp has the
  [matching JavaScript components](https://github.com/yt-dlp/yt-dlp/wiki/EJS).
- **Audio extraction or video merging fails.** Verify `ffmpeg -version` from the
  server terminal.
- **A format lookup or download is slow.** Format lookups time out after 90
  seconds. Each download process can run for up to 30 minutes after it starts.
- **Zip all fails to start.** Verify `zip -v` from the server terminal and check
  that the project directory is writable.
