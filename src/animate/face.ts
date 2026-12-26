// What is read of a face in a video, before it is made into what she does (performance.ts).

/** A face as it was found in one picture (face.worker.ts): how it is turned, and how far each of its moves goes, 0 to 1. */
export interface Face {
  /** From the face to the camera, four columns one after another. */
  matrix: readonly number[]
  scores: Readonly<Record<string, number>>
}
/** What was found in the picture at a time; null where there was no face. */
export interface Seen { at: number, face: Face | null }

/** What of a face's moves is looked at. Left and right are the one's whose face it is. */
export const SCORES = ['eyeBlinkLeft', 'eyeBlinkRight', 'eyeLookInLeft', 'eyeLookInRight', 'eyeLookOutLeft', 'eyeLookOutRight', 'eyeLookUpLeft', 'eyeLookUpRight', 'eyeLookDownLeft', 'eyeLookDownRight', 'eyeSquintLeft', 'eyeSquintRight', 'eyeWideLeft', 'eyeWideRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight', 'browDownLeft', 'browDownRight', 'jawOpen', 'mouthSmileLeft', 'mouthSmileRight', 'mouthFrownLeft', 'mouthFrownRight', 'mouthPucker', 'mouthFunnel', 'mouthStretchLeft', 'mouthStretchRight'] as const
