import type { PageField } from './composition-source.js'

export type CellMark = Omit<PageField, 'name'> & { value: string; path: string; height: number }

const price = /^(?:(?:product|item|unit|sale|list|retail)?price(?:yen)?|amount)$/
const identifier = /^(?:product|item|model|part|productmodel)?(?:code|id|identifier|no|number|sku|model)$/
const amount = /^[+-]?(?:\d+(?:[.,' ]\d+)*|[.,]\d+)$/
const currency = /^(?:\p{Sc}\s*([+-]?[\d.,' ]+)|([+-]?[\d.,' ]+)\s*(?:\p{Sc}|円))$/u

export function textRole(value: string) {
  const text = value.normalize('NFKC').trim()
  const money = currency.exec(text.replace(/\s*\([^()]*\)$/, ''))
  if (money && amount.test((money[1] ?? money[2]!).trim())) return 'currency'
  if (amount.test(text)) return 'number'
  if (/^\d+(?:\.\d+)?\s*(?:[kmcµμ]?m|[km]?g|[km]?w|[km]?v|[km]?a|hz|lm|lx|k|l|ml)$/i.test(text)) return 'text'
  if (/\d/.test(text) && /[a-z]/i.test(text) && /^[a-z\d]+(?:[-._/ ][a-z\d]+)*$/i.test(text)) return 'identifier'
  return 'text'
}

export function equalImageBytes(a: Uint8Array, b: Uint8Array) {
  if (a === b) return true
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

// Image resource names may differ even for byte-identical artwork.
export function imageFrequencies(images: Record<string, Uint8Array>, marks: Iterable<Pick<CellMark, 'value' | 'kind'>>) {
  const groups = new Map<number, string[]>()
  const counts = new Map<string, { count: number }>()
  for (const { kind, value } of marks) {
    if (kind !== 'image') continue
    const known = counts.get(value)
    if (known) {
      known.count++
      continue
    }
    const bytes = images[value]
    const bucket = bytes && groups.get(bytes.length)
    const same = bucket?.find(id => equalImageBytes(images[id]!, bytes!))
    if (same !== undefined) {
      const group = counts.get(same)!
      group.count++
      counts.set(value, group)
    } else {
      counts.set(value, { count: 1 })
      if (bucket) bucket.push(value)
      else if (bytes) groups.set(bytes.length, [value])
    }
  }
  return counts
}

function squared(a: Pick<CellMark, 'x' | 'y'>, b: Pick<CellMark, 'x' | 'y'>) {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2
}

export function fieldRole(field: PageField) {
  if (field.kind === 'image') return 'image'
  const key = field.name.toLowerCase().replace(/_/g, '')
  if (price.test(key)) return 'price'
  if (identifier.test(key)) return 'code'
  return 'text'
}

// Same-line columns can be shifted vertically as a unit. Match their horizontal
// anchors and the actual line height, independently of the PDF paint sequence.
function bindRows(marks: CellMark[], roles: string[], fields: PageField[], reserved: Set<string>,
  names: Map<string, string>, used: Set<string>, conflicts: Set<string>) {
  const ids = fields.filter(f => fieldRole(f) === 'code')
  const prices = fields.filter(f => fieldRole(f) === 'price')
  if (ids.length !== 1 || prices.length !== 1) return
  const code = ids[0]!
  const cost = prices[0]!
  if (code.x === cost.x) return
  const codes: CellMark[] = []
  const amounts: CellMark[] = []
  for (const [i, m] of marks.entries()) {
    if (Math.abs(code.y - cost.y) > m.height / 2) continue
    const numericId = roles[i] === 'number' && /^\d+$/.test(m.value.normalize('NFKC').trim()) &&
      Math.abs(m.x - code.x) < Math.abs(cost.x - code.x) / 2 && Math.abs(m.y - code.y) <= m.height / 2
    if ((roles[i] === 'identifier' || numericId) && Math.abs(m.x - code.x) < .5) codes.push(m)
    if (roles[i] === 'currency' && Math.abs(m.x - cost.x) < .5) amounts.push(m)
  }
  if (!codes.length || !amounts.length) return
  const pairs: { id: CellMark; amount: CellMark }[] = []
  function aligned(a: CellMark, b: CellMark) {
    return Math.abs(a.y - b.y) <= Math.max(a.height, b.height) / 2
  }
  for (const id of codes) {
    const row = amounts.filter(m => aligned(id, m))
    if (!row.length) continue
    if (row.length !== 1) {
      conflicts.add(id.path)
      for (const m of row) conflicts.add(m.path)
      continue
    }
    const amount = row[0]!
    if ((amount.x - id.x) * (cost.x - code.x) <= 0 || codes.some(other => other !== id && aligned(other, amount))) {
      conflicts.add(id.path)
      conflicts.add(amount.path)
      continue
    }
    pairs.push({ id, amount })
  }
  // Never pair two incompatible lines through independent nearest neighbours.
  used.add(code.name)
  used.add(cost.name)
  pairs.sort((a, b) => a.id.y - b.id.y || a.id.x - b.id.x)
  let number = 0
  for (const { id, amount } of pairs) {
    let suffix
    do {
      suffix = ++number === 1 ? '' : '_' + number
    } while (suffix && (reserved.has(code.name + suffix) || reserved.has(cost.name + suffix)))
    names.set(id.path, code.name + suffix)
    names.set(amount.path, cost.name + suffix)
    used.add(code.name + suffix)
    used.add(cost.name + suffix)
  }
}

/** Bind each proposed role and each source mark at most once. Keep unclaimed
 * runs as independent text/image fields in the original paint order. */
export function bindCellFields(marks: CellMark[], fields: PageField[], images: ReturnType<typeof imageFrequencies>) {
  const names = new Map<string, string>()
  const roles = marks.map(m => m.kind === 'image' ? 'image' : textRole(m.value))
  const reserved = new Set(fields.map(field => field.name))
  const used = new Set<string>()
  const conflicts = new Set<string>()
  if (roles.includes('currency')) bindRows(marks, roles, fields, reserved, names, used, conflicts)
  const generic = new Map<string, { name: string; distance: number }>()
  const candidates: { mark: CellMark; name: string; rank: number; distance: number }[] = []
  for (const field of fields) {
    const kind = fieldRole(field)
    const isPrice = kind === 'price'
    const isCode = kind === 'code'
    for (const [i, mark] of marks.entries()) {
      if (field.kind !== mark.kind || names.has(mark.path) || conflicts.has(mark.path)) continue
      const distance = squared(field, mark)
      if (distance > 0.5 ** 2) continue
      const role = roles[i]!
      let rank = 2
      if (isPrice || isCode) {
        if (role === 'number') rank = 1
        else if (role === (isPrice ? 'currency' : 'identifier')) rank = 0
        else continue
      } else if (mark.kind === 'text') {
        const previous = generic.get(mark.path)
        if (!previous || previous.distance > distance) generic.set(mark.path, { name: field.name, distance })
        continue
      } else if (images.get(mark.value)!.count > 1 &&
        marks.some((other, j) => j > i && other.kind === 'image' && images.get(other.value)!.count < images.get(mark.value)!.count &&
          squared(other, mark) < 0.1 ** 2)) {
        // A repeated backplate under a distinct, concentric foreground.
        rank = 3
      }
      candidates.push({ mark, name: field.name, rank, distance })
    }
  }
  // Extra runs close to a semantic field must not displace an unrelated label.
  for (const { mark, distance } of candidates) {
    const label = generic.get(mark.path)
    if (label && label.distance >= distance) generic.delete(mark.path)
  }
  candidates.sort((a, b) => a.rank - b.rank || a.distance - b.distance)
  for (let i = 0; i < candidates.length;) {
    const first = candidates[i]!
    let end = i + 1
    while (end < candidates.length && first.rank === candidates[end]!.rank &&
      Math.abs(first.distance - candidates[end]!.distance) < 1e-12) end++
    if (end === i + 1) {
      if (!used.has(first.name) && !names.has(first.mark.path)) {
        names.set(first.mark.path, first.name)
        used.add(first.name)
      }
      i = end
      continue
    }
    const paths = new Set<string>()
    const labels = new Set<string>()
    const ambiguous = new Set<string>()
    for (let j = i; j < end; j++) {
      const { mark, name } = candidates[j]!
      if (names.has(mark.path) || used.has(name)) continue
      if (paths.has(mark.path)) ambiguous.add(mark.path)
      if (labels.has(name)) ambiguous.add(name)
      paths.add(mark.path)
      labels.add(name)
    }
    for (let j = i; j < end; j++) {
      const { mark, name } = candidates[j]!
      if (!paths.has(mark.path) || !labels.has(name)) continue
      used.add(name)
      if (!ambiguous.has(mark.path) && !ambiguous.has(name)) names.set(mark.path, name)
    }
    i = end
  }
  // Generic multi-run labels retain their source order.
  const counts = new Map<string, number>()
  for (const { path } of marks) {
    const label = generic.get(path)
    if (!label || names.has(path)) continue
    const base = label.name
    let n = counts.get(base) ?? 0
    let name
    do {
      name = ++n === 1 ? base : base + '_' + n
    } while (used.has(name) || (n > 1 && reserved.has(name)))
    counts.set(base, n)
    names.set(path, name)
  }
  return names
}
