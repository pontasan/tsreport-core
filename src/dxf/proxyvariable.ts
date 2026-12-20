import type { DxfGroup } from './groups.js'
import type { DxfSubclass } from './sections.js'
import type { DxfProxy } from './proxy.js'
import { Fields, tag, whole } from './fields.js'
import { objectId } from './namedobjects.js'

export interface DxfProxyVariable {
  version: number
  name: string
  expression: string
  evaluator: string
  description: string
  value: { code: 90 | 40; value: number } | { code: 1; value: string }
  flags: readonly [boolean, boolean]
  dependencies: readonly { handle: string; index: number }[]
}

function flag(f: Fields) {
  const v = f.take(290)
  if (typeof v !== 'boolean') throw new SyntaxError('Invalid DXF variable flag')
  return v
}

/** Read the stored value independently of the expression and its evaluator. */
export function dxfProxyVariable(v: DxfProxy): DxfProxyVariable | undefined {
  if (v.data.storage !== 'embedded') return
  const span = v.data.subclasses.find(s => s.name === 'AcDbAssocVariable')
  if (!span) return
  const groups = [tag(100, span.name), ...span.groups]
  const f = new Fields({ type: v.type, groups, start: 0, end: groups.length }, span.name)
  const version = f.number(90), name = f.text(1), expression = f.text(1), evaluator = f.text(1), description = f.text(1)
  const code = f.number(70)
  if (code !== 1 && code !== 40 && code !== 90) throw new RangeError('Unsupported DXF variable value type ' + code)
  const value: DxfProxyVariable['value'] = code === 1 ? { code, value: f.text(1) } : { code, value: f.number(code) }
  const flags = [flag(f), flag(f)] as const
  const n = f.count(90), dependencies = []
  for (let i = 0; i < n; i++) {
    const handle = f.text(330)
    objectId(handle)
    dependencies.push({ handle, index: f.number(90) })
  }
  f.end()
  return { version, name, expression, evaluator, description, value, flags, dependencies }
}

export function dxfProxyVariableSubclass(v: DxfProxyVariable): DxfSubclass {
  const { code, value } = v.value
  if (code === 90) whole(value, -0x80000000, 0x7fffffff)
  else if (code === 40) {
    if (!Number.isFinite(value)) throw new RangeError('Invalid DXF variable number')
  } else if (code !== 1 || typeof value !== 'string') throw new RangeError('Invalid DXF variable value')
  const groups: DxfGroup[] = [tag(90, v.version), tag(1, v.name), tag(1, v.expression), tag(1, v.evaluator), tag(1, v.description),
  tag(70, code), tag(code, value), tag(290, v.flags[0]), tag(290, v.flags[1]), tag(90, v.dependencies.length)]
  for (const dep of v.dependencies) {
    objectId(dep.handle)
    groups.push(tag(330, dep.handle), tag(90, whole(dep.index, 0, 0x7fffffff)))
  }
  return { name: 'AcDbAssocVariable', groups }
}
