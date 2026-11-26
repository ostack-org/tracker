// Stable colours for things without one of their own (epics, labels).
const palette = ['--c-purple', '--c-blue', '--c-green', '--c-orange', '--c-cyan', '--c-pink', '--c-teal', '--c-yellow'].map((v) => `var(${v})`)
export function colorFor(s: string): string {
  return palette[[...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 11) % palette.length]!
}
