// What a film asks of her (sample.ts), in the words of LivLiv's player: her own ranges, the mouth by how loud and how
// wide it is, and the faces that were drawn for her whole.

import type { Params } from '@livliv-dev/player/runtime'
import type { Segment } from '../animate/document.ts'
import type { Moment } from '../animate/sample.ts'
import type { Mouth } from '../animate/mouthShapes.ts'
import { mouthOf } from '../animate/mouthShapes.ts'
import { ownId } from './toggles.ts'

/** How open her mouth is for each shape at its fullest, and whether its corners are drawn in (−1) or apart (1). */
export const MOUTHS: Record<Mouth, { open: number, wide: number }> = {
  a: { open: 0.95, wide: 0 },
  i: { open: 0.42, wide: 0.9 },
  u: { open: 0.42, wide: -0.9 },
  // Half open: drawn wide, as for i, it would hardly be seen to be open.
  e: { open: 0.45, wide: 0.5 },
  o: { open: 0.7, wide: -0.8 },
  closed: { open: 0, wide: 0 },
  narrow: { open: 0.3, wide: 0.8 },
}
/** How far her body turns beside what it goes along with her head, degrees. */
const TURNS = 10
/** Below about this her player keeps the mouth shut: what is said softly is still seen to be said. */
const SEEN = 0.2

/** The faces of a film as LivLiv's characters have them drawn, by the ids that mean the same in all of them: what they call a smile is a laugh or a beam, with its eyes shut. */
const DRAWN: Record<string, string> = { smile: 'smile', beam: 'smile', laugh: 'smile', angry: 'angry', sad: 'sad', surprised: 'surprised', blush: 'shy',
  content: 'smile', furious: 'angry', pout: 'angry', worried: 'sad', cry: 'sad', amazed: 'surprised', shock: 'surprised', shy: 'shy', blushing: 'shy' }

/** From so much on a smile is the drawn one, with its eyes shut; less of it leaves them open, or she would sing a whole song without looking at anyone. */
const LAUGHS = 0.75
const SMILES = 0.46
/** How much of its picture there is of a face that has fully come. */
export const wholeOf = ({ kind, amount }: Pick<Segment, 'kind' | 'amount'>) => (kind === 'smile' && amount < LAUGHS ? SMILES : 1)

/** A face of a character's own goes by its id, whatever the film's are called. */
const drawnAs = (kind: string): string | undefined => ownId(kind) ?? DRAWN[kind]

/** The film's faces that are drawn among `faces`, a character's own. */
export const drawnFaces = (faces: ReadonlySet<string>): ReadonlySet<string> => new Set(Object.keys(DRAWN).filter(kind => faces.has(DRAWN[kind])))

export interface Pose {
  params: Params
  /** Faces drawn whole, by id, and how much of each is there; the smile is one of `params`. */
  faces: Record<string, number>
  move: { x: number, y: number, s: number }
  /** How far she goes down in the knees, a share of her height, 0 or less. */
  crouch: number
  /** How far her body goes along with her head, degrees for a degree, how much of that is asked for, and how far it turns at most. */
  body: { yaw: number, follow: number, farthest: number }
  /** How much nearer one of the player's own moves has her come, of `move.s`; 1 without. */
  scale: number
}

const bounded = (value: number, least: number, most: number) => Math.max(least, Math.min(most, value))

/**
 * `faces`: how much of each drawn face there is; `open`: her lids in a blink, 1 when there is none; `breath`: 0 to 1.
 * `grounded`: she is drawn from head to foot, and stands: her feet stay where they are.
 * `yaw`: how much of her head's turn the player has her body go along with, degrees for a degree.
 */
export function poseOf({ driver, mouth }: Pick<Moment, 'driver' | 'mouth'>, { faces, open, breath, grounded, yaw = 0 }: { faces: ReadonlyMap<string, number>, open: number, breath: number, grounded: boolean, yaw?: number }): Pose {
  const { headYaw = 0, headPitch = 0, headRoll = 0, bodyLean = 0, bodyPitch = 0, bodyLift: lift = 0, torsoTurn = 0, torsoFollow = 1, gazeX = 0, gazeY = 0, lidL = 1, lidR = 1, browLift = 0, browLiftL = 0, browLiftR = 0, anger = 0, jaw = 0, mouthWide = 0, mouthRound = 0 } = driver
  // It rises as far as anyone, and no farther.
  const bodyLift = Math.max(-1, Math.min(1, lift))
  let [opened, wide] = [jaw, mouthWide - mouthRound]
  if (mouth) {
    const full = mouthOf(mouth, 1).jaw
    const share = full > 0 ? jaw / full : 0
    opened = share < 0.02 ? 0 : SEEN + (MOUTHS[mouth].open - SEEN) * Math.min(1, share)
    opened *= driver.mouthScale ?? 1
    wide = MOUTHS[mouth].wide
  }
  // The player adds what her body goes along with her head. Turned by itself it goes as far as it does with that.
  const [along, farthest, follow] = [headYaw * 30 * yaw, TURNS + 30 * yaw, bounded(torsoFollow, 0, 1)]
  const brow = (own: number) => bounded(browLift + own - 0.6 * anger, -1, 1)
  const { smile = 0, ...others } = [...faces].reduce<Record<string, number>>((drawn, [kind, share]) => {
    const id = drawnAs(kind)
    return id ? { ...drawn, [id]: Math.max(drawn[id] ?? 0, share) } : drawn
  }, {})
  return {
    params: {
      angleX: headYaw * 30, angleY: headPitch * 30, angleZ: headRoll * 30,
      bodyX: bounded(bounded(torsoTurn, -1, 1) * farthest + follow * along, -farthest, farthest) - along, bodyZ: bounded(bodyLean, -1, 1) * 10, breath,
      eyeLOpen: bounded(Math.min(lidL, open), 0, 1), eyeROpen: bounded(Math.min(lidR, open), 0, 1),
      // Her player looks up where a film's driver looks down.
      eyeBallX: bounded(gazeX, -1, 1), eyeBallY: bounded(-gazeY, -1, 1),
      browLY: brow(browLiftL), browRY: brow(browLiftR),
      mouthOpen: bounded(opened, 0, 1), vowel: bounded(wide, -1, 1), smile,
    },
    faces: others,
    move: { x: 0, y: grounded ? 0 : 0.015 * bodyLift, s: 1 + (grounded ? 0.012 * Math.max(0, bodyLift) + 0.015 * bodyPitch : 0.03 * bodyPitch) },
    crouch: grounded ? 0.03 * Math.min(0, bodyLift) : 0,
    body: { yaw, follow, farthest },
    scale: 1,
  }
}
