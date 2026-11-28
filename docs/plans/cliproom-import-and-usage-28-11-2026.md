---
model: gpt-6.2-sol
last-updated: 28-11-2026
user: varunteja
---

# Cliproom imports and daily use

Cliproom currently saves one CSV in SQLite. A successful import replaces that
record, even when the next upload contains a different playlist. Multiple files
selected together merge into one CSV and the library shows each video ID once.

## 1. Keep previous imports by default

- Preview selected filenames and show new videos, already-known videos, and
  skipped rows before applying the import. Show both Takeout `*-videos.csv`
  and `* videos.csv` filename examples and validate the CSV headers.
- Make **Add to library** the default. Offer **Replace library** as a separate
  confirmed action with the current video count and a way to restore the
  previous library. Explain what Reset clears before it runs.
- Commit the library and its import record in one SQLite transaction. Give each
  record a timestamp, source filenames, and row counts. Reuse existing metadata
  and keep the original source memberships for a video that spans playlists.
- Migrate the saved CSV as the starting import. Preserve its source columns
  when present and label its provenance as partial if earlier imports are
  unavailable. Check that retrying the same files adds zero duplicate videos
  and that a failed import leaves the saved library usable.

## 2. Make playlists easier to browse

- Add a source filter so users can browse Fav, Ringtones, Music Library, or the
  whole library. A video can appear in multiple source filters while keeping a
  single row in the combined view.
- Show a short import history with filenames, dates, counts, and warnings. Keep
  the existing search, selection, and download controls available while a source
  filter is active.
- Verify refresh restores the library and that filtering by source still works
  alongside search and download status.

## 3. Make the library portable

- Add **Export library CSV** with the video IDs and source columns needed to
  restore the library. Keep the existing **Zip all** action for downloaded media.
- Document how to back up SQLite and `downloads/` and restore them after moving
  to another machine. Use synthetic data for the Git-tracked sample and put
  personal exports in a Git-ignored location.
- Verify that an exported CSV imported into a fresh library restores the same
  video IDs and playlist memberships.

## 4. Improve import and download reliability

- Extend CSV coverage to quoted commas and newlines, invalid headers, duplicate
  IDs, and Takeout artist credits beyond nine. Cover failed saves, simultaneous
  imports, and Reset during metadata fetch using a temporary database.
- Give failed downloads a clear cause and retry action. Reuse an active job for
  the same video and format, then capture the final file path from `yt-dlp`.
  Build on the existing [local reliability todo](../todos/local-app-improvements-2026-09-27.md).

## Usage today

Import the merged sample as one CSV to load the combined library. Keep the
original Takeout exports and source CSVs for future imports. The current
importer replaces the saved library with each new batch.
