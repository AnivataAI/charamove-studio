// Which package the stage draws, and which it is asked to. Making one ready takes seconds, and the one before is drawn
// until then, as it was: what is asked of a package (its draft's preview, where its hands are held) goes with that one.

export interface Shown<Preview, Reaching> {
  readonly manifest: Record<string, unknown>
  readonly atlasUrl: string
  preview: Preview
  reaching: Reaching
}

export class OnStage<Preview, Reaching> {
  /** The one asked for last. */
  asked: Shown<Preview, Reaching> | null = null
  /** The one drawn; null until the first is ready. */
  on: Shown<Preview, Reaching> | null = null

  /** Asks for a package; what is given back is for `took` once the stage has it. */
  ask(next: Shown<Preview, Reaching>): Shown<Preview, Reaching> {
    this.asked = next
    return next
  }

  /** The stage has taken `one`: also one no longer asked for, as one being taken when the next is asked for still is. */
  took(one: Shown<Preview, Reaching>) {
    // Asked for twice, the same package is as it was asked for last.
    if (this.asked?.manifest === one.manifest) Object.assign(one, { preview: this.asked.preview, reaching: this.asked.reaching })
    this.on = one
  }

  /** Changes what is asked of the package of `manifest`; whether that is the one drawn. */
  change(manifest: Record<string, unknown>, to: Partial<Pick<Shown<Preview, Reaching>, 'preview' | 'reaching'>>): boolean {
    // Asked for again while it is still drawn, it is both.
    for (const one of [this.asked, this.on]) if (one?.manifest === manifest) Object.assign(one, to)
    return this.on?.manifest === manifest
  }
}
