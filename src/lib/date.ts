const pad = (n: number) => String(n).padStart(2, '0')

export function dayKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function endOfToday(): number {
  const d = new Date()
  d.setHours(23, 59, 59, 999)
  return d.getTime()
}

/** Monday 00:00 of the current week. */
export function startOfWeek(): number {
  const d = new Date()
  const day = d.getDay() // 0 = Sunday
  const offset = day === 0 ? 6 : day - 1
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - offset)
  return d.getTime()
}

export function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export function formatRelativeDue(due: number): string {
  const diff = due - Date.now()
  if (diff <= 0) return 'Due now'
  const days = Math.ceil(diff / 86_400_000)
  if (days <= 1) return 'Due today'
  if (days < 30) return `Due in ${days} days`
  const months = Math.round(days / 30)
  return `Due in ${months} month${months === 1 ? '' : 's'}`
}
