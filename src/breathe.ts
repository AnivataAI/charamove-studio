// Turns until the page has had a go at everything else, between two pieces of long work; not slowed
// in a window that is covered, as timers are.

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
