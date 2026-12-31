// Turns until the page has had a go at everything else, between two pieces of long work; not slowed
// in a window that is covered, as timers are. And waiting for something, but not for long.

const turns: (() => void)[] = []
let channel: MessageChannel | null = null

export const breathe = () => new Promise<void>(resolve => {
  if (!channel) {
    channel = new MessageChannel()
    channel.port1.onmessage = () => turns.shift()?.()
  }
  turns.push(resolve)
  channel.port2.postMessage(0)
})

/** Whether `going` came to an end, well or not, within so many ms. */
export async function settledWithin(going: Promise<unknown>, within: number): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const settled = await Promise.race([going.then(() => true, () => true), new Promise<false>(resolve => { timer = setTimeout(resolve, within, false) })])
  clearTimeout(timer)
  return settled
}
