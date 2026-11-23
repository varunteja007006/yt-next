---
model: gpt-6.2-sol
last-updated: 23-11-2026
user: varunteja
---

# Repository cleanup

- [x] Audit tracked source, configuration, scripts, assets, and file-based routes.
- [x] Apply verified simplifications while preserving API, pagination, and storage behavior.
- [x] Run lint, typecheck, build, and focused regression checks with isolated runtime data.

## Verification

- Passed `pnpm lint`, `pnpm exec tsc --noEmit`, and `pnpm build` in order after generating Next.js route types.
- Compared format panel markup and download action arguments with the baseline across six states.
- Compared CSV parsing, ID extraction, row deletion, and Takeout merge output with the baseline, including the tracked sample CSV.
- Exercised the production APIs with a temporary SQLite database and a stubbed `yt-dlp`. Covered single and batch validation, format and metadata caches, successful and failed downloads, byte-range playback, ZIP reuse and rebuild, and legacy registry import and restart.

Run this CSV regression check from the project root with Node.js 24.

```sh
node --input-type=module <<'NODE'
import assert from "node:assert/strict";
import { extractVideoIds, parseCsv, removeVideoRows } from "./lib/csv.ts";

const csv = 'VideoId,Title\r\nabcdefghijk,"one, two"\r\nabcdefghijk,again\r\ninvalid,skip\r\n';
assert.deepEqual(extractVideoIds(parseCsv(csv)), {
  ids: ["abcdefghijk"],
  invalid: ["invalid"],
});
assert.deepEqual(removeVideoRows(csv, "abcdefghijk"), {
  csv: "VideoId,Title\ninvalid,skip\n",
  removed: 2,
});
assert.deepEqual(removeVideoRows(csv, "-abcdefghij"), { csv, removed: 0 });
NODE
```
