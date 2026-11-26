// Small display helpers.
export function ago(d: string | Date): string {
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000)
  if (s < 60) return 'just now'
  const units: [number, string][] = [[60, 'minute'], [3600, 'hour'], [86400, 'day'], [604800, 'week'], [2629800, 'month'], [31557600, 'year']]
  let i = 0
  while (i + 1 < units.length && s >= units[i + 1]![0]) i++
  const [n, name] = units[i]!
  const v = Math.floor(s / n)
  return `${v} ${name}${v === 1 ? '' : 's'} ago`
}
export const dateTime = (d: string) => new Date(d).toLocaleString(undefined, { month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
export const shortDate = (d: string | null) => (d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '')
