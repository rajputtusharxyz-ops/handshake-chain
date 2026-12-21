import type { LinkRecord, Person } from "./types";

/**
 * RFC-4180-compatible CSV parser handling quoted fields, escaped quotes (""), and CRLF/LF.
 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(field.trim());
        field = "";
      } else if (ch === "\r" || ch === "\n") {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        row.push(field.trim());
        if (row.some((cell) => cell.length > 0)) {
          rows.push(row);
        }
        row = [];
        field = "";
      } else {
        field += ch;
      }
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) {
    rows.push(row);
  }

  return rows;
}

export function slugifyId(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export interface CsvImportResult<T> {
  items: T[];
  errors: string[];
}

export function parsePeopleCsv(csvText: string): CsvImportResult<Person> {
  const rows = parseCsv(csvText);
  if (rows.length < 2) {
    return {
      items: [],
      errors: ["CSV must have a header row and at least one data row."],
    };
  }

  const headers = rows[0].map((h) => h.toLowerCase().trim());
  const idx = (name: string) => headers.indexOf(name);

  if (idx("name") === -1) {
    return { items: [], errors: ['Missing required column "name".'] };
  }

  const items: Person[] = [];
  const errors: string[] = [];

  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r];
    const get = (col: string) => {
      const i = idx(col);
      return i >= 0 ? (cols[i] ?? "").trim() : "";
    };

    const name = get("name");
    if (!name) {
      errors.push(`Row ${r + 1}: missing name.`);
      continue;
    }

    const id = get("id") || slugifyId(name);
    const aliasesRaw = get("aliases");
    const aliases = aliasesRaw
      ? aliasesRaw
          .split(/[;|]/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    items.push({
      id,
      name,
      aliases,
      short_description: get("short_description"),
      image_url: get("image_url"),
      image_author: get("image_author"),
      image_license: get("image_license"),
      image_source_page: get("image_source_page"),
    });
  }

  return { items, errors };
}

export function parseLinksCsv(csvText: string): CsvImportResult<LinkRecord> {
  const rows = parseCsv(csvText);
  if (rows.length < 2) {
    return {
      items: [],
      errors: ["CSV must have a header row and at least one data row."],
    };
  }

  const headers = rows[0].map((h) => h.toLowerCase().trim());
  const idx = (name: string) => headers.indexOf(name);

  for (const req of ["person_a", "person_b", "source_url"]) {
    if (idx(req) === -1) {
      return { items: [], errors: [`Missing required column "${req}".`] };
    }
  }

  const items: LinkRecord[] = [];
  const errors: string[] = [];

  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r];
    const get = (col: string) => {
      const i = idx(col);
      return i >= 0 ? (cols[i] ?? "").trim() : "";
    };

    const personA = get("person_a");
    const personB = get("person_b");
    const sourceUrl = get("source_url");

    if (!personA || !personB) {
      errors.push(`Row ${r + 1}: missing person_a or person_b.`);
      continue;
    }
    if (!sourceUrl) {
      errors.push(`Row ${r + 1}: every link requires a source_url.`);
      continue;
    }

    const yearRaw = get("year");
    const parsedYear = yearRaw ? Number(yearRaw) : null;
    const year =
      parsedYear !== null && Number.isFinite(parsedYear) ? parsedYear : null;

    const verifiedRaw = get("verified").toLowerCase();
    const verified = verifiedRaw === "true" || verifiedRaw === "1" || verifiedRaw === "yes";

    const id =
      get("id") ||
      `link-${[slugifyId(personA), slugifyId(personB)].sort().join("--")}`;

    items.push({
      id,
      person_a: personA,
      person_b: personB,
      note: get("note"),
      year,
      source_url: sourceUrl,
      verified,
    });
  }

  return { items, errors };
}
