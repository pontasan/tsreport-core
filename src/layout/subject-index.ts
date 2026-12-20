/** A displayed heading or subentry, with an optional reading for sorting. */
export interface IndexTerm {
  label: string
  sortKey?: string
}

/** Inclusive page interval in the numbering used by the caller. */
export interface IndexPageRange {
  start: number
  end: number
}

export interface IndexMarker {
  path: readonly (string | IndexTerm)[]
  reference: number | IndexPageRange | { see: string } | { seeAlso: string }
}

export interface SubjectIndexOptions {
  /** Compares readings at each level and the labels of cross-references. */
  compare?: (a: string, b: string) => number
  /** Combine adjoining page intervals in addition to overlapping intervals. */
  mergeConsecutive?: boolean
}

export interface SubjectIndexEntry extends IndexTerm {
  pages: IndexPageRange[]
  see: string[]
  seeAlso: string[]
  children: SubjectIndexEntry[]
}

interface Branch extends IndexTerm {
  pages: IndexPageRange[]
  see: Set<string>
  seeAlso: Set<string>
  children: Map<string, Branch>
}

function lexical(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

function pageOrder(a: IndexPageRange, b: IndexPageRange): number {
  return a.start - b.start || a.end - b.end
}

function addReference(branch: Branch, ref: IndexMarker['reference']): void {
  if (typeof ref !== 'number' && 'see' in ref) {
    if (!ref.see) throw new Error('Empty index cross-reference')
    branch.see.add(ref.see)
  } else if (typeof ref !== 'number' && 'seeAlso' in ref) {
    if (!ref.seeAlso) throw new Error('Empty index cross-reference')
    branch.seeAlso.add(ref.seeAlso)
  } else {
    const start = typeof ref === 'number' ? ref : ref.start
    const end = typeof ref === 'number' ? ref : ref.end
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 1 || end < start) {
      throw new RangeError('Invalid index page range for ' + branch.label)
    }
    branch.pages.push({ start, end })
  }
}

/** Build a sorted subject index from markers collected after pagination. */
export function buildSubjectIndex(markers: Iterable<IndexMarker>, options: SubjectIndexOptions = {}): SubjectIndexEntry[] {
  const root = new Map<string, Branch>()
  for (const marker of markers) {
    let children = root
    let branch: Branch | undefined
    for (const term of marker.path) {
      const label = typeof term === 'string' ? term : term.label
      if (!label) throw new Error('Empty index label')
      branch = children.get(label)
      if (!branch) {
        branch = { label, pages: [], see: new Set(), seeAlso: new Set(), children: new Map() }
        children.set(label, branch)
      }
      if (typeof term !== 'string' && term.sortKey !== undefined) {
        if (branch.sortKey !== undefined && branch.sortKey !== term.sortKey) {
          throw new Error('Conflicting index sort keys for ' + label)
        }
        branch.sortKey = term.sortKey
      }
      children = branch.children
    }
    if (!branch) throw new Error('Empty index path')
    addReference(branch, marker.reference)
  }

  const compare = options.compare ?? lexical
  const gap = options.mergeConsecutive ? 1 : 0
  function byLabel(a: string, b: string): number {
    return compare(a, b) || lexical(a, b)
  }
  function byKey(a: SubjectIndexEntry, b: SubjectIndexEntry): number {
    return compare(a.sortKey ?? a.label, b.sortKey ?? b.label) || byLabel(a.label, b.label)
  }
  function collect(children: Map<string, Branch>): SubjectIndexEntry[] {
    const entries: SubjectIndexEntry[] = []
    for (const branch of children.values()) {
      const pages: IndexPageRange[] = []
      for (const range of branch.pages.sort(pageOrder)) {
        const previous = pages[pages.length - 1]
        if (previous && range.start - previous.end <= gap) previous.end = Math.max(previous.end, range.end)
        else pages.push(range)
      }
      const entry: SubjectIndexEntry = {
        label: branch.label, pages, see: Array.from(branch.see).sort(byLabel),
        seeAlso: Array.from(branch.seeAlso).sort(byLabel), children: collect(branch.children),
      }
      if (branch.sortKey !== undefined) entry.sortKey = branch.sortKey
      entries.push(entry)
    }
    return entries.sort(byKey)
  }
  return collect(root)
}
