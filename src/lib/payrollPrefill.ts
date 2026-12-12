/**
 * In-memory handoff of "Repeat payroll" entries from History to Create Payroll.
 * Intentionally NOT persisted (no localStorage): it only lives until the page is
 * refreshed, and Create Payroll clears it as soon as it has read it.
 */
export interface PrefillRow {
  name:        string
  wallet:      string
  amount:      string
  tokenSymbol: 'USDT' | 'USDC'
  startDate:   string   // YYYY-MM-DD
}

const MAX_PREFILL = 20
let pending: PrefillRow[] = []

export function setPrefill(rows: PrefillRow[]): void {
  pending = rows.slice(0, MAX_PREFILL)
}

/** Non-destructive read, safe to call from a lazy state initializer. */
export function peekPrefill(): PrefillRow[] {
  return pending
}

export function clearPrefill(): void {
  pending = []
}

/** Same day-of-month next month; clamps to the last day (Jan 31 -> Feb 28/29). */
export function addOneMonth(date: Date): Date {
  const d = new Date(date.getTime())
  const day = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + 1)
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  d.setDate(Math.min(day, lastDay))
  return d
}

export function toDateInput(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}
