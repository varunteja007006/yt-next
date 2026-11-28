import { VIDEO_ID_RE, removeVideoRows } from "@/lib/csv";
import { getLibrary, saveLibrary } from "@/lib/db";

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  const ids: unknown =
    id === null ? (await request.json().catch(() => null))?.ids : [id];
  if (
    !Array.isArray(ids) ||
    ids.length === 0 ||
    !ids.every((value) => typeof value === "string" && VIDEO_ID_RE.test(value))
  ) {
    return Response.json(
      { error: "valid video IDs required" },
      { status: 400 },
    );
  }

  const library = getLibrary();
  if (!library || !library.csv.trim()) {
    return Response.json({ error: "no saved library" }, { status: 404 });
  }

  const { csv, removed } = removeVideoRows(library.csv, new Set<string>(ids));
  // Skip the write when nothing matched — the delete is idempotent.
  const updated = removed > 0 ? saveLibrary(library.name, csv) : library;
  return Response.json({ ok: true, removed, library: updated });
}
