import { evaluateScopedExpression, parseExpressionSource, resolveMemberReference, type ExpressionAstNode } from '../expression-language.js'
import type { PageRecord } from './composition.js'
import type { GridItem } from './grid.js'

type Value = string | number | boolean | null
type Values = Record<string, unknown>
export type LayoutCondition =
  | { field: string; op: 'eq' | 'ne' | 'lt' | 'le' | 'gt' | 'ge' | 'contains' | 'in' | 'between' | 'empty' | 'missing'; value?: Value | Value[] }
  | { expression: string }
  | { all: LayoutCondition[] } | { any: LayoutCondition[] } | { not: LayoutCondition }

export interface LayoutOrder {
  field: string
  descending?: boolean
  emptyLast?: boolean
  order?: Value[]
  locale?: string
}
export interface LayoutDecision {
  when: LayoutCondition
  disabled?: boolean
  name?: string
}
export interface LayoutDetail extends LayoutDecision {
  report?: string
  area?: string
  placement?: GridItem
}
export interface LayoutGroup extends LayoutOrder {
  header: string
  footer?: string
  height?: number
  breakBefore?: GridItem['breakBefore']
  keep?: number
}
export interface LayoutParameter { type: 'string' | 'boolean' | 'number'; required?: boolean }

export class LayoutConflictError extends Error {
  constructor(readonly kind: 'page'|'detail', readonly rules: number[], message: string) {
    super('Conflicting '+kind+' rules '+rules.map(i=>i+1).join(' and ')+': '+message)
  }
}

export interface LayoutFlow {
  lockPositions?: boolean
  parameterTypes?: Record<string,LayoutParameter>
  fitReports?: import('./report-fit.js').ReportFit[]
  /** Measure text at the selected cell width, after spanning and before committing its row. */
  fitText?: { field: string; fontId: string; fontSize: number; inset?: number; padding?: number; minimum?: number }
  parameters?: Record<string, Value>
  calculate?: Record<string, string>
  filter?: LayoutCondition
  sort?: LayoutOrder[]
  groups?: LayoutGroup[]
  sum?: string[]
  total?: string
  pages?: (LayoutDecision & { pattern: string })[]
  details?: LayoutDetail[]
  match?: 'exclusive' | 'first'
  insert?: { every: number; report: string; includeLast?: boolean; height?: number }
  pageFields?: string[]
  fill?: string
  balance?: boolean
  multiple?: number
}

export function ruleReports(flow: LayoutFlow): Set<string> {
  const ids = new Set<string>()
  for (const fit of flow.fitReports ?? []) {
    if (ids.has(fit.report)) throw new Error('Duplicate fit policy: '+fit.report)
    ids.add(fit.report)
  }
  for (const group of flow.groups ?? []) {
    ids.add(group.header)
    if (group.footer) ids.add(group.footer)
  }
  for (const row of flow.details ?? []) if (row.report) ids.add(row.report)
  if (flow.total) ids.add(flow.total)
  if (flow.insert) ids.add(flow.insert.report)
  if (flow.fill) ids.add(flow.fill)
  return ids
}

type Predicate = (context: Values) => boolean
type Getter = (context: Values) => unknown
const inputs = ['field', 'param']
const rowInputs = [...inputs, 'previous', 'next', 'remaining', 'position', 'page', 'side']
const cellInputs = [...rowInputs, 'columns', 'rows', 'area', 'availableHeight', 'freeCells']

function expression(text: string, names: string[], dependencies?:Set<string>): Getter {
  if (typeof text !== 'string' || text.length > 2048) throw new Error('Invalid layout expression length')
  const parsed = parseExpressionSource(text)
  let nodes = 0
  function visit(node: ExpressionAstNode): void {
    if (++nodes > 256) throw new Error('Layout expression exceeds 256 nodes')
    switch (node.type) {
      case 'literal': return
      case 'identifier':
        dependencies?.add(node.name)
        if (!names.includes(node.name)) throw new Error('Unavailable layout variable: ' + node.name)
        return
      case 'unary': return visit(node.argument)
      case 'member':
        resolveMemberReference(undefined, node.property)
        return visit(node.object)
      case 'conditional': visit(node.test); visit(node.consequent); return visit(node.alternate)
      case 'binary': visit(node.left); return visit(node.right)
      case 'call':
        if (node.callee.type !== 'identifier' || !['round', 'roundUp', 'roundDown', 'roundHalfEven', 'ceil', 'floor', 'trunc'].includes(node.callee.name))
          throw new Error('Only numeric layout functions are allowed')
        for (const arg of node.arguments) visit(arg)
        return
      default: throw new Error('Use a scalar layout expression')
    }
  }
  visit(parsed.ast)
  return context => evaluateScopedExpression(parsed, context, { strictScalars: true })
}

function compareValues(a: unknown, b: unknown) {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  if (typeof a === 'string' && typeof b === 'string') return a < b ? -1 : a > b ? 1 : 0
  throw new TypeError('Expected two numbers or two strings in layout comparison')
}

function predicate(test: LayoutCondition, names: string[], depth = 0, dependencies?:Set<string>): Predicate {
  if (depth > 32) throw new Error('Too many nested layout conditions')
  if ('all' in test || 'any' in test) {
    const items = ('all' in test ? test.all : test.any).map(c => predicate(c, names, depth + 1, dependencies))
    if (!items.length) throw new Error('Empty layout condition')
    return 'all' in test ? ctx => items.every(f => f(ctx)) : ctx => items.some(f => f(ctx))
  }
  if ('not' in test) {
    const f = predicate(test.not, names, depth + 1, dependencies)
    return ctx => !f(ctx)
  }
  if ('expression' in test) {
    const f = expression(test.expression, names, dependencies)
    return ctx => {
      const result = f(ctx)
      if (typeof result !== 'boolean') throw new TypeError('Expected a boolean: ' + test.expression)
      return result
    }
  }
  const { field, op, value } = test
  if (!field || !['eq','ne','lt','le','gt','ge','contains','in','between','empty','missing'].includes(op)) throw new Error('Invalid field condition: ' + field)
  if (op === 'in' || op === 'between') {
    if (!Array.isArray(value) || !value.length || (op === 'between' && (value.length !== 2 || compareValues(value[0], value[1]) > 0)))
      throw new TypeError('Invalid list or bounds: ' + field)
  } else if (op !== 'empty' && op !== 'missing' && (value === undefined || Array.isArray(value)))
    throw new TypeError('Expected a condition value: ' + field)
  return ctx => {
    const input = resolveMemberReference(ctx.field, field)
    switch (op) {
      case 'eq': return input === value
      case 'ne': return input !== value
      case 'empty': return input === ''
      case 'missing': return input === undefined
      case 'in': return (value as unknown[]).includes(input)
      case 'contains': return typeof input === 'string' && typeof value === 'string' && input.includes(value)
      case 'between': return compareValues(input, (value as Value[])[0]) >= 0 && compareValues(input, (value as Value[])[1]) <= 0
      case 'lt': return compareValues(input, value) < 0
      case 'le': return compareValues(input, value) <= 0
      case 'gt': return compareValues(input, value) > 0
      case 'ge': return compareValues(input, value) >= 0
    }
  }
}

function orderBy(key: LayoutOrder) {
  if (!key.field) throw new Error('Missing sort field')
  const collator = new Intl.Collator(key.locale ?? 'ja', { numeric: true })
  const rank = new Map<unknown, number>(key.order?.map((v, i) => [v, i]))
  if (key.order && key.order.length !== rank.size) throw new Error('Duplicate sort value: ' + key.field)
  return (x: PageRecord, y: PageRecord) => {
    const a = resolveMemberReference(x.values, key.field)
    const b = resolveMemberReference(y.values, key.field)
    if (a === b) return 0
    const blank = Number(a == null || a === '') - Number(b == null || b === '')
    if (blank) return key.emptyLast === false ? -blank : blank
    const priority = (rank.get(a) ?? rank.size) - (rank.get(b) ?? rank.size)
    if (priority) return priority
    const result = typeof a === 'number' && typeof b === 'number' ? a - b :
      collator.compare(String(a), String(b)) || compareValues(String(a), String(b)) || compareValues(typeof a, typeof b)
    return key.descending ? -result : result
  }
}

export function layoutInput(flow: LayoutFlow) {
  if (flow.match !== undefined && !['first','exclusive'].includes(flow.match)) throw new Error('Invalid layout match policy')
  for (const [name, value] of Object.entries(flow.parameters ?? {})) {
    if (!name || !(value === null || typeof value === 'boolean' || typeof value === 'string' || Number.isFinite(value)))
      throw new Error('Invalid layout parameter: ' + name)
  }
  for (const [key,spec] of Object.entries(flow.parameterTypes ?? {})) {
    if (!key || !['number','string','boolean'].includes(spec.type)) throw new Error('Invalid parameter type: '+key)
    const value = resolveMemberReference(flow.parameters,key)
    if (value == null ? spec.required : typeof value !== spec.type)
      throw new Error('Expected '+spec.type+' layout parameter: '+key)
  }
  const compute = Object.entries(flow.calculate ?? {}).map(([key, text]) => ({ key, get: expression(text, inputs) }))
  const matches = flow.filter && predicate(flow.filter, inputs)
  return (row: PageRecord) => {
    const field = compute.length ? { ...row.values } : row.values
    const ctx = { field, param: flow.parameters }
    for (const { key, get } of compute) {
      if (!key || key in field) throw new Error('Conflicting calculated field: ' + key)
      const value = get(ctx)
      if (typeof value === 'number' && !Number.isFinite(value)) throw new Error('Non-finite field: ' + key)
      if (value !== null && !['number','string','boolean'].includes(typeof value)) throw new Error('Invalid calculated field: ' + key)
      field[key] = value
    }
    if (matches && !matches(ctx)) return
    return compute.length ? { ...row, values: field, sourceValues: row.sourceValues ?? row.values } : row
  }
}

export function totals(rows: PageRecord[], fields: string[] = []) {
  const sum: Record<string, number> = Object.create(null)
  for (const field of fields) {
    let total = 0
    for (const row of rows) {
      const value = row.values[field]
      if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('Expected a number for total: ' + field)
      total += value
    }
    if (!Number.isFinite(total)) throw new Error('Total out of range: ' + field)
    sum[field] = total
  }
  return { count: rows.length, sum }
}

function extra(report: string, values: Values, height?: number): PageRecord {
  return { design: 'blank', report, generated: true, values, placement: { columnSpan: 'all', height } }
}

export function flowRecords(records: PageRecord[], flow: LayoutFlow): PageRecord[] {
  const groups = flow.groups ?? []
  const keys = [...groups, ...flow.sort ?? []].map(orderBy)
  const insert = flow.insert
  if (insert && (!Number.isSafeInteger(insert.every) || insert.every < 1)) throw new Error('Expected a positive insertion interval')
  const details = records.filter(r => !r.heading && !r.vacant)
  const out: PageRecord[] = []
  let count = 0
  function group(rows: PageRecord[], depth: number) {
    const level = groups[depth]
    if (!level) {
      for (const row of rows) {
        out.push(row)
        if (insert && ++count % insert.every === 0 && (count < details.length || insert.includeLast))
          out.push(extra(insert.report, { ...row.values, count }, insert.height))
      }
      return
    }
    const keep = level.keep ?? 1
    if (!Number.isSafeInteger(keep) || keep < 1) throw new Error('Invalid group keep')
    for (let i = 0, end = 0; i < rows.length; i = end) {
      const field = level.field
      const key = rows[i]!.values[field]
      if (key == null || key === '') throw new Error('Missing group field: ' + field)
      end = i + 1
      while (end < rows.length && rows[end]!.values[field] === key) end++
      const members = rows.slice(i, end)
      const values = { ...rows[i]!.values, group: { field, key, depth, continued: false, ...totals(members, flow.sum) } }
      const header = extra(level.header, values, level.height)
      header.placement!.breakBefore = level.breakBefore
      header.placement!.repeatHeader = depth === groups.length - 1
      const start = out.length
      out.push(header)
      group(members, depth + 1)
      // A nested group can start with its parent, never between the two headings.
      const child = out[start + 1]?.placement
      if (child?.breakBefore) {
        if (header.placement!.breakBefore && header.placement!.breakBefore !== child.breakBefore)
          throw new Error('Conflicting group breaks at ' + field)
        header.placement!.breakBefore = child.breakBefore
        delete child.breakBefore
      }
      let left = Math.min(keep, members.length)
      for (let j = start; left && j + 1 < out.length; j++) {
        const current = out[j]!
        current.placement = { ...current.placement, keepWithNext: 'page' }
        if (!out[j + 1]!.generated) left--
      }
      if (level.footer) {
        const footer = extra(level.footer, values, level.height)
        footer.placement!.repeatHeader = false
        out.push(footer)
      }
    }
  }
  let buffer: PageRecord[] = []
  function flush() {
    if (keys.length) buffer.sort((a, b) => {
      for (const compare of keys) {
        const delta = compare(a, b)
        if (delta) return delta
      }
      return 0
    })
    group(buffer, 0)
    buffer = []
  }
  for (const row of records) {
    if (row.heading || row.vacant) {
      flush()
      out.push(row)
    } else buffer.push({ ...row })
  }
  flush()
  if (flow.total && details.length) out.push(extra(flow.total, { group: totals(details, flow.sum) }))
  return out
}

/** Exclude unreachable templates before resolving images or measuring detail bands. */
export function measurementReports(flow:LayoutFlow, bindings:Record<string,string>) {
  const areas = Object.entries(bindings).map(([key,report])=>({key,area:JSON.parse(key)[1]??undefined,report}))
  const decisions = (flow.details??[]).flatMap(rule=>{
    if (!rule.report || rule.disabled) return []
    const dependencies=new Set<string>()
    const matches=predicate(rule.when,cellInputs,0,dependencies)
    const dynamic=Array.from(dependencies).some(key=>!inputs.includes(key)&&key!=='area')
    return [{matches,dynamic,area:rule.area,report:rule.report}]
  })
  return (field:Values) => {
    const possible=new Map<string,string[]>()
    function add(report:string,key:string) {
      const slots=possible.get(report)
      if (slots) slots.push(key)
      else possible.set(report,[key])
    }
    for (const slot of areas) {
      let useDefault=true
      for (const decision of decisions) {
        if (decision.area!==undefined && decision.area!==slot.area) continue
        if (decision.dynamic) add(decision.report,slot.key)
        else if (decision.matches({field,param:flow.parameters,area:slot.area})) {
          add(decision.report,slot.key)
          useDefault=false
          break
        }
      }
      if (useDefault && slot.report) add(slot.report,slot.key)
    }
    return possible
  }
}

export function compileDecisions<T extends LayoutDecision>(rules: T[], page: boolean) {
  return rules.flatMap((rule, index) => rule.disabled ? [] : [{
    rule, index, matches: predicate(rule.when, page ? rowInputs : cellInputs),
  }])
}
