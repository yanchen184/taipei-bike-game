/** 影格間隔（毫秒）→ FPS 中位數與最慢 1% 的平均 FPS */
export function frameStats(intervals: readonly number[]): { median: number; low1: number } {
  if (intervals.length === 0) return { median: 0, low1: 0 }
  const sorted = [...intervals].sort((a, b) => a - b)
  const mid = sorted.length / 2
  const median = sorted.length % 2 ? sorted[Math.floor(mid)]! : (sorted[mid - 1]! + sorted[mid]!) / 2
  const slow = sorted.slice(-Math.max(1, Math.round(sorted.length / 100)))
  const fps = (ms: number) => Math.round(10_000 / ms) / 10
  return { median: fps(median), low1: fps(slow.reduce((a, b) => a + b, 0) / slow.length) }
}
