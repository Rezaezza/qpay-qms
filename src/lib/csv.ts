/**
 * Small CSV helpers (no dependencies).
 * - parseCsv: handles quotes, escaped quotes (""), CRLF, BOM, blank lines,
 *   and auto-detects comma vs semicolon (spreadsheets in many locales export ";").
 * - toCsv: quotes cells when needed and neutralises spreadsheet formulas.
 * - downloadCsv: triggers a browser download (UTF-8 with BOM so Excel reads it right).
 */

function detectDelimiter(text: string): ',' | ';' {
  // Look only at the first non-empty line, ignoring anything inside quotes.
  const firstLine = text.split(/\r?\n/).find(l => l.trim() !== '') ?? ''
  let inQuotes = false
  let commas = 0
  let semis = 0
  for (const ch of firstLine) {
    if (ch === '"') inQuotes = !inQuotes
    else if (!inQuotes && ch === ',') commas++
    else if (!inQuotes && ch === ';') semis++
  }
  return semis > commas ? ';' : ','
}

export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '')
  const delimiter = detectDelimiter(text)
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false

  const pushCell = () => { row.push(cell); cell = '' }
  const pushRow = () => {
    pushCell()
    // skip rows that are completely empty
    if (row.some(c => c.trim() !== '')) rows.push(row.map(c => c.trim()))
    row = []
  }

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++ }   // escaped quote
        else inQuotes = false
      } else {
        cell += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === delimiter) {
      pushCell()
    } else if (ch === '\n') {
      pushRow()
    } else if (ch === '\r') {
      // swallow; the following \n (if any) ends the row
      if (text[i + 1] !== '\n') pushRow()
    } else {
      cell += ch
    }
  }
  // last row without trailing newline
  if (cell !== '' || row.length > 0) pushRow()
  return rows
}

/** Prefix cells that a spreadsheet would execute as a formula (CSV injection). */
function neutralise(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
}

export type CsvCell = string | number | bigint | null | undefined

function escapeCell(cell: CsvCell): string {
  if (cell === null || cell === undefined) return ''
  // Numbers are written as-is: they cannot carry a formula.
  const raw = typeof cell === 'string' ? neutralise(cell) : String(cell)
  return /[",\n\r]/.test(raw) ? `"${raw.replace(/"/g, '""')}"` : raw
}

export function toCsv(rows: CsvCell[][]): string {
  return rows.map(r => r.map(escapeCell).join(',')).join('\r\n')
}

export function downloadCsv(filename: string, rows: CsvCell[][]): void {
  const blob = new Blob(['\uFEFF' + toCsv(rows)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

/** YYYY-MM-DD of today, for file names. */
export function dateStamp(): string {
  return new Date().toISOString().slice(0, 10)
}
