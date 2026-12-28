// Keep about one quarter of the strip as played context. At either end the
// cursor can run to the edge, so the first and last measures fill the view.
export function scoreWindow(measure: number, total: number, capacity: number, paged: boolean) {
  const size = Math.min(total, capacity)
  const offset = paged ? Math.floor(measure / size) * size : measure - size * 0.25
  const position = Math.max(0, Math.min(total - size, offset))
  const start = Math.floor(position)
  return {
    start,
    size,
    shift: ((position - start) / size) * 100,
    end: Math.min(total, start + size + 1),
  }
}
