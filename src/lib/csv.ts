/** A CSV column: its heading and the plain text of each row. */
export type CsvColumn<T> = [label: string, value: (row: T) => string | number | null | undefined];

const cell = (value: string | number | null | undefined) => {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/**
 * Team review (18 Dec): lists the backend has no export for (inventory, users, deleted items, currency rates) are
 * saved as CSV from what is on screen. The BOM lets Excel read Arabic and other non-Latin text.
 */
export function downloadCsv<T>(fileName: string, rows: T[], columns: CsvColumn<T>[]) {
  const lines = [columns.map(([label]) => cell(label)), ...rows.map((row) => columns.map(([, value]) => cell(value(row))))].map((line) => line.join(","));
  const url = URL.createObjectURL(new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: `${fileName}.csv` });
  link.click();
  URL.revokeObjectURL(url);
}
