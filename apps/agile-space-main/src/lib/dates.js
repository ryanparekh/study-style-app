// Dates are stored as 'YYYY-MM-DD' (days) and 'HH:MM' (times), in the student's own time zone.
let pinned = null
// ?mock only: fix "today" so the sample project looks as it does in the design.
export function pinToday(iso) { pinned = iso }

const pad = n => String(n).padStart(2, '0')
export function todayISO() {
  if (pinned) return pinned
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
// The student's own date for a moment saved by the database.
export const dateOf = stamp => { const d = new Date(stamp); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const at = iso => new Date(iso + 'T12:00')

// 'Thu 14 Jan'
export function dayLabel(iso) {
  if (!iso) return ''
  return at(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '')
}
// '14:00' -> '2pm', '09:30' -> '9.30am'
export function clockLabel(hhmm) {
  if (!hhmm) return ''
  const [h, m] = hhmm.split(':').map(Number)
  return (h % 12 || 12) + (m ? '.' + pad(m) : '') + (h < 12 ? 'am' : 'pm')
}
export function daysBetween(a, b) { return Math.round((at(b) - at(a)) / 864e5) }

// How many days late a task is (0 if it isn't).
export function daysLate(task) {
  if (!task.due_on || task.col === 'done' || task.handed) return 0 // handed: the whole project has been handed in
  return Math.max(0, daysBetween(task.due_on, todayISO()))
}
export const lateText = n => (n === 1 ? '1 day late' : `${n} days late`)
