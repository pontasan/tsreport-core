import { fieldRole, textRole } from './composition-fields.js'
import type { PageAnalysis } from './composition-source.js'

type Mark = { kind: 'image' | 'text'; value: string; x: number; y: number; size: number }
type Listing = { code: Mark; price: Mark }

// Only an alternating sequence with a common baseline supplies evidence
// for changing the proposed grid. A lone number cannot create a detail.
function lines(marks: Mark[], plan: PageAnalysis) {
  const right = plan.left + plan.columns * plan.pitchX
  const labels: { mark: Mark; code: boolean }[] = []
  for (const mark of marks) {
    if (mark.kind !== 'text' || mark.y < plan.top || mark.x < plan.left || mark.x >= right) continue
    const role = textRole(mark.value)
    if (role === 'currency' || role === 'identifier') labels.push({ mark, code: role === 'identifier' })
  }
  labels.sort((a, b) => a.mark.y - b.mark.y)
  const result: Listing[][] = []
  for (let i = 0; i < labels.length;) {
    const first = labels[i]!.mark
    let end = i + 1
    while (end < labels.length && labels[end]!.mark.y - first.y < first.size / 2) end++
    const line = labels.slice(i, end).sort((a, b) => a.mark.x - b.mark.x)
    i = end
    if (line.length % 2) continue
    const pairs: Listing[] = []
    for (let j = 0; j < line.length; j += 2) {
      const a = line[j]!
      const b = line[j + 1]!
      if (!a.code || b.code || b.mark.x <= a.mark.x || b.mark.x - a.mark.x >= plan.pitchX ||
        Math.abs(a.mark.y - b.mark.y) >= Math.min(a.mark.size, b.mark.size) / 2) break
      pairs.push({ code: a.mark, price: b.mark })
    }
    if (pairs.length * 2 === line.length) result.push(pairs)
  }
  return result
}

function regular(line: Listing[], left: number, pitch: number, images: Mark[]) {
  const gap = line[0]!.price.x - line[0]!.code.x
  const centre = line.reduce((total, pair, i) => total + pair.code.x - i * pitch, 0) / line.length
  return line.every(({ code, price }, i) => {
    const x = left + pitch * i
    return code.x >= x && price.x < x + pitch &&
      Math.abs(price.x - code.x - gap) <= code.size && Math.abs(code.x - centre - i * pitch) <= pitch / 8 &&
      images.some(m => m.y < code.y && Math.abs(m.x - x - pitch / 2) < pitch / 6)
  })
}

/** Measure photographic rows before assigning any mark to a record. */
export function measureListings(marks: Mark[], plan: PageAnalysis, height: number): PageAnalysis {
  const { left, top, pitchX, pitchY, columns, rows, order, fields, slots } = plan
  if (plan.columnEdges || plan.rowEdges || plan.rowColumns || columns < 2) return plan
  const photos = fields.filter(f => f.kind === 'image')
  const ids = fields.filter(f => fieldRole(f) === 'code')
  const prices = fields.filter(f => fieldRole(f) === 'price')
  if (photos.length !== 1 || ids.length !== 1 || prices.length !== 1) return plan
  const id = ids[0]!
  const price = prices[0]!
  if (id.x >= price.x || id.y !== price.y) return plan
  const groups = lines(marks, plan)
  if (!groups.length) return plan
  const pictures = marks.filter(m => m.kind === 'image')
  const rowOf = (y: number) => Math.floor((y - top) / pitchY)
  const images = (row: number) => pictures.filter(m => rowOf(m.y) === row)

  // A reserved or heading slot needs independent confirmation from existing
  // details with the same arrangement of identifier, price and image.
  if (slots.includes('.') || slots.includes('H')) {
    const anchors: { slot: number; code: number; price: number; photo: number; offset: number; size: number }[] = []
    for (const line of groups) for (const pair of line) {
      const r = rowOf(pair.code.y)
      const c = Math.floor((pair.code.x - left) / pitchX)
      const x = left + c * pitchX
      if (r >= rows || rowOf(pair.price.y) !== r || pair.price.x >= x + pitchX ||
        Math.abs((pair.code.x - x) / pitchX - id.x) > .125 ||
        Math.abs((pair.price.x - x) / pitchX - price.x) > .125) continue
      for (const m of images(r)) {
        if (m.x < x || m.x >= x + pitchX || (m.y - pair.code.y) * (photos[0]!.y - id.y) <= 0) continue
        anchors.push({ slot: r * columns + c, code: pair.code.x - x, price: pair.price.x - x,
          photo: m.x - x, offset: m.y - pair.code.y, size: pair.code.size })
      }
    }
    const details = anchors.filter(a => slots[a.slot] === 'P')
    const proposed = new Set<number>()
    for (const a of anchors) {
      if (slots[a.slot] === 'P') continue
      const witnesses = new Set<number>()
      for (const b of details) {
        const tolerance = Math.max(a.size, b.size)
        if (Math.abs(a.code - b.code) <= tolerance && Math.abs(a.price - b.price) <= tolerance &&
          Math.abs(a.photo - b.photo) <= tolerance && Math.abs(a.offset - b.offset) <= tolerance) witnesses.add(b.slot)
      }
      if (witnesses.size >= 2) proposed.add(a.slot)
    }
    if (proposed.size) {
      const cells = slots.split('')
      for (const slot of proposed) cells[slot] = 'P'
      return { ...plan, slots: cells.join('') }
    }
  }
  if (order !== 'row' || !/^P+\.*$/.test(slots)) return plan
  const counts = Array<number>(rows).fill(columns)
  const used = counts.map((_, r) => slots.slice(r * columns, (r + 1) * columns).replace(/\./g, '').length)
  if (used.some((n, i) => !n || (i < rows - 1 && n !== columns))) return plan
  const width = pitchX * columns
  let confirmed = false
  for (let row = 0; row < rows; row++) {
    const bands = groups.filter(group => rowOf(group[0]!.code.y) === row)
    const photos = images(row)
    if (bands.some(line => line.length === columns && regular(line, left, pitchX, photos))) {
      confirmed = true
      continue
    }
    if (bands.length !== 1) continue
    const line = bands[0]!
    if (line.length < 2 || line.length >= columns || photos.length !== line.length ||
      !regular(line, left, width / line.length, photos)) continue
    counts[row] = used[row] = line.length
  }
  if (!confirmed) return plan
  let rowEdges: number[] | undefined
  const tail = groups.filter(line => rowOf(line[0]!.code.y) >= rows)
  if (tail.length === 1 && used[rows - 1] === columns && id.y > 0) {
    const line = tail[0]!
    const start = top + rows * pitchY
    const bottom = start + (line[0]!.code.y - start) / id.y
    const photos = pictures.filter(m => m.y >= start && m.y < bottom)
    // A partial final track can contain several smaller cards per column.
    if (line.length >= 2 && bottom <= height &&
      line.every(pair => pair.code.y < bottom && pair.price.y < bottom && pair.price.y >= start) &&
      regular(line, left, pitchX / line.length, photos)) {
      counts.push(columns * line.length)
      used.push(line.length)
      rowEdges = Array.from({ length: rows + 1 }, (_, i) => top + i * pitchY)
      rowEdges.push(bottom)
    }
  }
  if (counts.every(n => n === columns)) return plan
  const capacity = Math.max(...counts)
  return { ...plan, columns: capacity, rows: counts.length, rowColumns: counts,
    pitchX: width / capacity, rowEdges, slots: used.map(n => 'P'.repeat(n).padEnd(capacity, '.')).join('') }
}
