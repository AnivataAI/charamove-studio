// Keeps what runs in a worker from sending anything out of this computer. What reads faces tells its makers of its
// use when it is let: a page's own policy stops that, but in the shell a worker has none (tauri.conf.json's is sent
// with pages alone), so it is refused here before it is asked for.

/** What of a worker's surroundings can send something. */
export interface Outlets {
  location: { href: string }
  fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
  XMLHttpRequest?: { prototype: { open: (...args: never[]) => unknown } }
  WebSocket?: unknown
  EventSource?: unknown
  WebTransport?: unknown
  navigator?: { sendBeacon?: unknown }
}

/** From here on nothing in `scope` reaches any place but the one it was loaded from. */
export function staysHere(scope: Outlets): void {
  const own = new URL(scope.location.href)
  const isHere = (asked: unknown) => {
    const { protocol, host } = new URL(asked instanceof Request ? asked.url : String(asked), own)
    return protocol === 'blob:' || protocol === 'data:' || (protocol === own.protocol && host === own.host)
  }
  const { fetch } = scope
  scope.fetch = async (input, init) => {
    if (!isHere(input)) throw new TypeError('refused')
    // Nor by way of one that sends it on.
    return fetch.call(scope, input, { ...init, redirect: 'error' })
  }
  const requests = scope.XMLHttpRequest?.prototype
  if (requests) {
    const { open } = requests
    requests.open = function (this: unknown, ...args: never[]) {
      if (!isHere(args[1])) throw new TypeError('refused')
      return open.apply(this as never, args)
    }
  }
  const none = function () { throw new TypeError('refused') }
  for (const name of ['WebSocket', 'EventSource', 'WebTransport'] as const) if (name in scope) Object.defineProperty(scope, name, { value: none, configurable: true })
  // It is the worker's own navigator's, or that of all of its kind.
  if (scope.navigator && 'sendBeacon' in scope.navigator) Object.defineProperty(scope.navigator, 'sendBeacon', { value: () => false, configurable: true })
}
