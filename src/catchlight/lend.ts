/** While `run` goes on, `target` has `values` in place of its own; then what it had is there again, however it ends. */
export function lend<T>(target: object, values: Readonly<Record<string, unknown>>, run: () => T): T {
  const had = Object.keys(values).map(name => [name, Object.getOwnPropertyDescriptor(target, name)] as const)
  const back = () => {
    for (const [name, own] of had) {
      if (own) Object.defineProperty(target, name, own)
      else Reflect.deleteProperty(target, name)
    }
  }
  let result: T
  try {
    for (const [name, value] of Object.entries(values)) Object.defineProperty(target, name, { value, configurable: true })
    result = run()
  } catch (error) {
    back()
    throw error
  }
  if (result instanceof Promise) return result.finally(back) as T
  back()
  return result
}
