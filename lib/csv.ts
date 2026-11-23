type CsvRow = Record<string, string>;

function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === "," || char === "\t") {
      fields.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  fields.push(current);
  return fields;
}

function readCsv(text: string): { header: string[]; rows: CsvRow[] } {
  const [firstLine, ...lines] = text
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0);

  const header = firstLine === undefined ? [] : splitCsvLine(firstLine).map((h) => h.trim());

  const rows = lines.map((line) => {
    const values = splitCsvLine(line);
    const row: CsvRow = {};
    header.forEach((name, i) => {
      row[name] = (values[i] ?? "").trim();
    });
    return row;
  });

  return { header, rows };
}

export function parseCsv(text: string): CsvRow[] {
  return readCsv(text).rows;
}

export const VIDEO_ID_RE = /^[\w-]{11}$/;

// Quote only when the field would break the row: comma, quote or newline.
function csvField(value: string): string {
  return /[,\r\n"]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function csvLine(fields: string[]): string {
  return fields.map(csvField).join(",");
}

// Drop every row whose video-id column matches videoId and re-serialize.
// Header order comes from the first line; output keeps the trailing newline
// (header-only when no rows remain). Returns the original string untouched
// when nothing matched.
export function removeVideoRows(
  csv: string,
  videoId: string,
): { csv: string; removed: number } {
  const { header, rows } = readCsv(csv);
  const idHeader = header.find(
    (h) => h === "Video ID" || h === "VideoId" || h === "video_id",
  );
  if (!idHeader) return { csv, removed: 0 };

  const kept = rows.filter((row) => row[idHeader] !== videoId);
  const removed = rows.length - kept.length;
  if (removed === 0) return { csv, removed: 0 };

  const out = [
    csvLine(header),
    ...kept.map((row) => csvLine(header.map((h) => row[h] ?? ""))),
  ];
  return { csv: `${out.join("\n")}\n`, removed };
}

export function extractVideoIds(rows: CsvRow[]): {
  ids: string[];
  invalid: string[];
} {
  const ids = new Set<string>();
  const invalid = new Set<string>();

  for (const row of rows) {
    const raw = row["Video ID"] ?? row["VideoId"] ?? row["video_id"] ?? "";
    if (!raw) continue;
    (VIDEO_ID_RE.test(raw) ? ids : invalid).add(raw);
  }

  return { ids: [...ids], invalid: [...invalid] };
}
