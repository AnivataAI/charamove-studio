// Whether what an AI sent is what a tool takes (src-tauri/src/tools.json): its program may not have
// looked, and what is not a number must not come into a film.

/** As much of JSON Schema as tools.json uses. */
export interface Schema {
  type?: string | readonly string[]
  enum?: readonly unknown[]
  properties?: Record<string, Schema>
  required?: readonly string[]
  additionalProperties?: boolean | Schema
  items?: Schema
  minItems?: number
  maxItems?: number
  minimum?: number
  maximum?: number
  maxLength?: number
}

const kindOf = (value: unknown) => (value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value)

/** What is wrong with `value`, called `name`, by `schema`; null when nothing is. */
export function against(schema: Schema, value: unknown, name = ''): string | null {
  const called = name || 'the arguments'
  if (schema.enum && !schema.enum.includes(value)) return `${called} must be one of ${schema.enum.map(String).join(', ')}`
  const kind = kindOf(value)
  const types = schema.type === undefined ? [] : [schema.type].flat()
  if (types.length > 0 && !types.some(type => (type === 'integer' ? Number.isInteger(value) : type === kind))) return `${called} must be ${types.map(type => `${/^[aeio]/.test(type) ? 'an' : 'a'} ${type}`).join(' or ')}`
  if (kind === 'number') {
    if (!Number.isFinite(value)) return `${called} must be a number`
    if (schema.minimum !== undefined && (value as number) < schema.minimum) return `${called} must be at least ${schema.minimum}`
    if (schema.maximum !== undefined && (value as number) > schema.maximum) return `${called} must be at most ${schema.maximum}`
  }
  if (kind === 'string' && schema.maxLength !== undefined && (value as string).length > schema.maxLength) return `${called} must be at most ${schema.maxLength} letters long`
  if (kind === 'array') {
    const items = value as unknown[]
    if (items.length < (schema.minItems ?? 0) || items.length > (schema.maxItems ?? Infinity)) return `${called} must have ${schema.minItems ?? 0} to ${schema.maxItems ?? 'any number of'} items`
    for (const [index, item] of items.entries()) {
      const wrong = schema.items && against(schema.items, item, `${name}[${index}]`)
      if (wrong) return wrong
    }
  }
  if (kind === 'object') {
    const [fields, known] = [value as Record<string, unknown>, schema.properties ?? {}]
    const inside = (field: string) => (name ? `${name}.${field}` : field)
    for (const field of schema.required ?? []) if (fields[field] === undefined) return `${inside(field)} is needed`
    for (const [field, each] of Object.entries(fields)) {
      const own = Object.hasOwn(known, field) ? known[field] : typeof schema.additionalProperties === 'object' ? schema.additionalProperties : null
      if (!own && schema.additionalProperties === false) return `there is no ${inside(field)}; there is ${Object.keys(known).join(', ') || 'nothing to give'}`
      const wrong = own && each !== undefined && against(own, each, inside(field))
      if (wrong) return wrong
    }
  }
  return null
}
