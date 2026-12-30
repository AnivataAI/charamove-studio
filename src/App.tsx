// The studio's one window: the figures on the left, the figure in the middle, the four
// tools and what each changes on the right. Every change is previewed at once and saved as one edit record on the
// figure's base.

import type { BrushTool } from './Brush'
import type { Tool } from './ToolTabs'
import type { Added, Change, Draft, Motion, PieceRow, Playback, Redrawn, Step } from './edits'
import type { ExportTarget } from './exporting'
import type { Answer, Answered, Asked, FigureDesk, Lay, LayersOut, LeftOut } from './figureDesk'
import type { Part, Size } from './fitting'
import type { Copying, Dropped, Figure, ImageChosen, LayerPut, Outcome, StudioHost } from './host'
import type { Command } from './keys'
import type { Painting } from './paintings'
import type { Held } from './looking'
import type { Move } from './moves'
import type { Way as FaceWay } from './shifts'
import type { Items } from './menuItems'
import type { Looked } from './LookBar'
import type { Message } from './saying'
import type { Side } from './VersionList'
import type { Point } from './skeleton'
import type { Seeing } from './follow'
import type { SiteLink, SiteState } from './site'
import type { Stroke } from './strokes'
import type { Playing } from './playing'
import type { Posing, Reach } from './reach'
import type { Arms, Look } from './worn'
import { open } from '@tauri-apps/plugin-dialog'
import type { MouseEvent, ReactNode } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useAddedPreview } from './addedPreview'
import { AnchorMark } from './Anchor'
import { ArmBones, HangingArm } from './ArmBones'
import { ArmEditor } from './ArmEditor'
import { AT_REST, canGesture, controlsOf, driverOf, facedWith, gesturesOf, goesOn, heldWith, isAtRest, isHeadMoved, isPosed, liftsOf, lightOf, tourOf } from './looking'
import { bentBy, between, handsOf, heldOff, NO_REACH, withReach } from './reach'
import { lacking } from './accepted'
import { AddedEditor } from './AddedEditor'
import { AddPanel, PICTURES } from './AddPanel'
import { BrushOverlay, BrushPanel, RADIUS } from './Brush'
import { MAKERS } from './characters'
import { Button, HoldButton, IconButton } from './controls'
import { isGrey } from './colour'
import { ConvertSheet } from './ConvertSheet'
import { copy, language } from './copy'
import { forgetDrafts, hasDraft, keepDraft, leftDraft, leftOnSite, namedIn, namedInDrafts } from './drafts'
import { takeOver } from './left'
import { bodyReferences, carried, cutOtherwise, draftFrom, groundOf, isHair, isShift, motionFor, named, previewFrom, recordFrom, renamedTo, rowOfLayer, sameDraft, shownLayers, sizedAs, splitOff, tintOf, withChange, withLayer, withRegions, withSplit } from './edits'
import { facesOf, followed } from './faces'
import { looksOf } from './looks'
import { HealthSheet } from './HealthSheet'
import { readFrom, takeAsFigure } from './livliv/take'
import type { Given } from './project'
import { isProject, newerBy, PROJECT_FILE, takeProject } from './project'
import { ExportSheet } from './ExportSheet'
import { useHands } from './figureDesk'
import { FigureLog } from './figureLog'
import { FigureStage } from './FigureStage'
import type { Anchor } from './anchors'
import { anchorAt, anchorsOf, FACE_POINTS, lidLines, SPINE } from './anchors'
import type { ArmPoint } from './armBind'
import { drawnArms, movedArm, withArm, withoutArm } from './armBind'
import { armless, asDrawn, bindingOf, boundBy } from './binding'
import { chainsOf, isStill } from './boundSteps'
import type { FaceLook } from './BoundEditors'
import { ArmBound, FaceBones, TurnBones } from './BoundEditors'
import { TurnOverlay } from './TurnOverlay'
import type { Turned, Way } from './turnBind'
import { AS_FITTED, familyOf, stretched, turnedBox, turnKey, turnsOf, WAYS } from './turnBind'
import { useSettled } from './useSettled'
import { addedStrand, HAIR, hairOf, movedStrand, strandsOf } from './hair'
import { changed, redone, RUN_GAP, settled, startOf, throughout, undone } from './history'
import { current, shownIndex } from './host'
import type { Held as HeldJoint } from './Joints'
import type { NamedPoints } from './Joints'
import { BODY, BodyBones, BonesOverlay, HairBones, PieceBones } from './Joints'
import { BonePanel } from './BonePanel'
import type { Chain, Knot } from './chains'
import { branched, firstChain, lengthened, MOST_CHAINS, MOST_JOINTS, moved as movedKnot, shortened, within } from './chains'
import type { Boned, PieceBonesOf } from './usePieceBones'
import { usePieceBones } from './usePieceBones'
import type { Nearer } from './useView'
import { keyCaps, nudgeOf } from './keys'
import { Library } from './Library'
import { LookBar } from './LookBar'
import { Marker } from './Marker'
import { Messages } from './Messages'
import { VersionList } from './VersionList'
import { AskSheet } from './AskSheet'
import { CompareSheet } from './CompareSheet'
import { changeable } from './versionRead'
import { rowName } from './names'
import type { Arrived } from './newPiece'
import { pieceFromFigure, pieceFromPicture, withPiece } from './newPiece'
import { takenWithBones } from './takeOut'
import { listed, PickPanel } from './PickPanel'
import { PieceEditor } from './PieceEditor'
import { useLook } from './PieceThumb'
import { forgetPortraitsOf, keepPortrait, portraitOf } from './portraits'
import { layerPicture, lookOf as pictureOf } from './pictures'
import { ShortcutsSheet } from './ShortcutsSheet'
import { regionsOf, useSleeves } from './sleeveMarks'
import { nameOf, siteError, versionName } from './site'
import type { ImageLink } from './imageService'
import { imageError } from './imageService'
import { pngOf } from './png'
import { RemoveSheet } from './RemoveSheet'
import { isTintedTwice, keepPainting, paintingsOf, withPainting } from './paintings'
import { RepaintSheet } from './RepaintSheet'
import { SettingsSheet } from './SettingsSheet'
import type { Account } from './account'
import type { Updates } from './updates'
import { atWork, uncut } from './updates'
import { drawFigure } from './still'
import { bodyOf, BONES, hangingBones, hasAnchors, restOfSkeleton, skeletonOf } from './skeleton'
import { Guide, Start } from './Start'
import { PanelEdge } from './PanelEdge'
import { usePanels } from './usePanels'
import { useFinish, wantOf } from './useFinish'
import { useReshape } from './useReshape'
import type { Remark } from './remarks'
import { heldAlike, ofFigure, thereIn } from './remarks'
import type { Seen } from './RemarkStage'
import { RemarksBar, RemarksOpener, RemarksOverlay } from './RemarkStage'
import { useShortcuts } from './useShortcuts'
import type { Ground } from './redraw'
import { LINE } from './menuItems'
import { menuAt, useMenuOf } from './Menu'
import { FitSheet } from './FitSheet'
import { heldIn, layerName, takeLayers } from './redraw'
import { mac } from './system'
import { fileOf, keepTaken, layerOfFile, layersOfFiles } from './taken'
import { ToolTabs } from './ToolTabs'
import { needingTrial } from './trial'
import { maskSize } from './splitting'
import { useCut } from './useCut'
import { useTour } from './useTour'
import { finished, lookOf, outOfSight, putAt, raisedFor, STEADY, wornAs } from './worn'

/** A package as the page holds it. */
type Loaded = ExportTarget

interface Open {
  figure: Figure
  shown: Loaded
  /**
   * The package its edits are made on; the shown one when it has none, and when it was edited
   * elsewhere on a package that is not here (then it is shown, not edited).
   */
  base: Loaded
  editable: boolean
}

const NOTHING: Draft = { changes: {}, unmatched: [] }

/** What an error says, as the shell or the page threw it. */
function saidBy(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

async function load(host: StudioHost, id: string): Promise<Loaded> {
  const [manifest, atlas] = await Promise.allSettled([host.manifest(id), host.atlasUrl(id)])
  if (manifest.status === 'rejected') {
    if (atlas.status === 'fulfilled') URL.revokeObjectURL(atlas.value)
    throw manifest.reason
  }
  if (atlas.status === 'rejected') throw atlas.reason
  return { id, manifest: manifest.value, playback: manifest.value.anime25dPlayback as Playback, atlasUrl: atlas.value }
}

/** What the shell says of a file that is neither a package folder nor its manifest or atlas. */
const NOT_A_PACKAGE = 'not-a-package'

/** The steps that were not done, for an AI. */
function leftOutOf(outcomes: readonly Outcome[], steps: readonly Step[]): LeftOut[] {
  return outcomes.flatMap((outcome, index) => (outcome.status === 'skipped' ? [{ do: steps[index].op, piece: steps[index].target, why: outcome.reason, step: steps[index] }] : []))
}

/** What a path dropped on the window is: a package (a .chara file, or its folder, manifest or atlas), a picture to add, a character to convert, or one there is no converting of. */
function dropKind(path: string): 'package' | 'picture' | 'character' | 'film' {
  const name = path.split(/[\\/]/).pop()!
  const extension = name.includes('.') ? name.split('.').pop()!.toLowerCase() : ''
  if (extension === MAKERS.livliv.ending) return 'character'
  if (extension === MAKERS.catchlight.ending) return 'film'
  // The atlas by its own name, as the shell takes it.
  return PICTURES.includes(extension) && name !== 'atlas.png' ? 'picture' : 'package'
}

/** Keeps what is unsaved on the figure open (null: nothing is); false when there is no room for it. */
function keepUnsaved({ figure, shown, base }: Open, draft: Draft | null): boolean {
  return keepDraft(figure, base.id, draft && figure.site ? { shown: shown.id, master: base.manifest.sourceMasterAssetId, draft } : draft)
}

/** How long (ms) a draft like what is saved rests before the saved figure is shown. */
const CLEAN_MS = 600

/** What of `draft` is made into the package, the same until that changes. */
function useBinding({ hair, anchors, arms, turns }: Draft) {
  return useMemo(() => bindingOf({ changes: {}, unmatched: [], hair, anchors, arms, turns }), [hair, anchors, arms, turns])
}

/** What she was bound by that is no piece, as it is chosen among the bones. */
const FACE = 'bound:face'
const TURN = 'bound:turn'
const ARMS = 'bound:arms'
const NONE_UP: { hand: ReturnType<typeof handsOf>[number], by: typeof NO_REACH }[] = []

/** The figure's workspace. */
interface Asking { going: boolean, /** Why what the service drew last came to nothing. */ wrong?: string, /** By which words what is on her was drawn. */ words?: string, end: (answered: Answer | { held: string[] }) => void }

export function App({ host, desk, updates, account, shown: onScreen, covered, settings, switcher, agents, onConnect, onSettings, onFigures, onKnown, handed, onFilmProject }: {
  host: StudioHost
  /** Where an AI finds the figure that is open. */
  desk: FigureDesk
  updates: Updates
  account: Account
  /** Not when the other workspace is: it stays as it is, and does not listen. */
  shown: boolean
  /** Something lies over the window. */
  covered: boolean
  /** The settings are open, over whichever workspace is shown. */
  settings: boolean
  switcher: ReactNode
  /** The AIs that are connected, if any. */
  agents: ReactNode
  /** Connects an AI, while none is. */
  onConnect: (() => void) | null
  onSettings: (open: boolean) => void
  onFigures: () => void
  /** Told of the figures there are, here and on the site. */
  onKnown: (known: { figures: Figure[], site: SiteState }) => void
  /** The file of a figure's project, opened in the other workspace. */
  handed: Given | null
  /** Has a film's project opened where films are. */
  onFilmProject: (path: string) => void
}) {
  const [figures, setFigures] = useState<Figure[]>([])
  const [openedAs, setOpened] = useState<Open | null>(null)
  const [history, setHistory] = useState(() => startOf(NOTHING))
  const draft = history.present
  const { ground, cut, settle: settleCut } = useCut(host, load, openedAs?.editable ? openedAs.figure.key : undefined, openedAs?.base, draft)
  /** She as she is changed: on her base with what was split off cut out. What is made of her is made of `made`, the base itself. */
  const opened = useMemo(() => (openedAs && ground ? { ...openedAs, base: ground, made: openedAs.base } : null), [openedAs, ground])
  const [showing, setShowing] = useState<'saved' | 'draft' | 'trial'>('saved')
  /** Held down to see how she was last saved. */
  const [comparing, setComparing] = useState(false)
  /** What saving or trying left undone, by the package it made. */
  const [leftOut, setLeftOut] = useState<Record<string, string[]>>({})
  /** The package a trial made, until the draft changes. */
  const [trial, setTrial] = useState<Loaded | null>(null)
  const [tool, setTool] = useState<Tool>('pick')
  /** The piece chosen to change, one of hers or one added. */
  const [selected, setSelected] = useState<string | null>(null)
  /** How she is held while she is looked over, and what of it is being chosen. */
  const [heldAsked, setHeld] = useState(AT_REST)
  const [looked, setLooked] = useState<Looked | null>(null)
  const [shakes, setShakes] = useState(0)
  /** The small move she was last told to do, and how she gets from one face to the next. */
  const [doing, setDoing] = useState<{ move: Move } | null>(null)
  const [faceWay, setFaceWay] = useState<FaceWay>({ shift: 'ease' })
  /** Goes up by one each time the face she makes is to be gone to once more, to see the way. */
  const [again, setAgain] = useState(0)
  /** Places are marked for an AI to change, and which of them is chosen. */
  const [marking, setMarking] = useState(false)
  const [marked, setMarked] = useState<number | null>(null)
  const seenAt = useRef<((x: number, y: number) => { added: string } | { layer: string } | null) | null>(null)
  /** What the page waits for; nothing else is started meanwhile. */
  const [busy, setBusy] = useState<'working' | 'saving' | 'trying' | 'splitting' | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [brush, setBrush] = useState<BrushTool>({ radius: 12, erase: false })
  const [strokes, setStrokes] = useState(() => startOf<readonly Stroke[]>([]))
  const [joint, setJoint] = useState<HeldJoint | null>(null)
  const [sheet, setSheet] = useState<'export' | 'health' | 'keys' | null>(null)
  /** The list of versions is open, and the two of them that are compared. */
  const [listing, setListing] = useState(false)
  const [compared, setCompared] = useState<readonly [Side, Side] | null>(null)
  /** The figure it is asked whether to remove. */
  const [removing, setRemoving] = useState<Figure | null>(null)
  /** A LivLiv character is being made a figure of; `path`: its file, where that is known already. */
  const [converting, setConverting] = useState<{ path: string | null } | null>(null)
  /** The layer an image service is to draw, and what was changed of its piece before. */
  const [painted, setPainted] = useState<{ row: PieceRow, layer: string, was: Change | undefined, tint: ReturnType<typeof tintOf>, /** The layer's own picture; null when it could not be told. */ of: string | null, asked?: { who: string, words: string } } | null>(null)
  /** A picture of another size for a layer, to be put in its place; `from`: the layer its file was written for. */
  const [fitting, setFitting] = useState<{ row: PieceRow, layer: string, from: string | undefined, picture: string, part: Part, size: Size, needs: Size, now: string } | null>(null)
  /** Every one drawn is told of here, for those kept to be read again. */
  const [, setDrawn] = useState(0)
  const nowPainted = useRef(painted)
  nowPainted.current = painted
  /** It has the piece drawn anew by now. */
  const repainted = useRef(false)
  /** What an AI has the studio ask the user. */
  const [question, setQuestion] = useState<{ who: string, asked: Asked } | null>(null)
  /** What tells it their answer, one at a time; `going`: they have said yes, and it is being done. */
  const asking = useRef<Asking | null>(null)
  /** How she and that piece's layers looked then, once it was asked. */
  const seenAs = useRef<{ of: object, figure: Uint8Array, redrawn: Record<string, Redrawn> } | null>(null)
  /** Something lies over the workspace: its keys, what is dropped on it and an AI's changes wait. */
  const over = sheet !== null || compared !== null || painted !== null || fitting !== null || removing !== null || question !== null || converting !== null
  const [painter, setPainter] = useState<ImageChosen | null>(null)
  useEffect(() => { host.imageService().then(setPainter, console.error) }, [host])
  const [site, setSite] = useState<SiteState>({ state: 'none' })
  /** What letting go of what is dragged over the window would do. */
  const [dropping, setDropping] = useState<string | null>(null)
  /** Counts portraits taken, so the list shows a new one. */
  const [, setPortraits] = useState(0)
  /** What her face is held at, which way her head is turned and which part of it is out, and which arm is up, while their bones are. */
  const [faceLook, setFaceLook] = useState<FaceLook>('rest')
  const [turning, setTurning] = useState<{ way: Way, family: string | null }>({ way: 'plus', family: null })
  const [armUp, setArmUp] = useState<string | null>(null)
  /** The package the stage has drawn last: what is read of the stage is of that one. */
  const [drawnOf, setDrawnOf] = useState<Playback | null>(null)
  /** The one it has drawn since it was last asked for another; what it is shown with reaches it only then. */
  const [landed, setLanded] = useState<Record<string, unknown> | null>(null)
  /** How many times the stage was made anew, its graphics taken. */
  const [anew, setAnew] = useState(0)
  /** The hand being dragged, and where to: the draft is changed once it is let go. */
  const [dragged, setDragged] = useState<{ key: string, reach: Partial<Reach> } | null>(null)
  const panels = usePanels()

  const shake = useCallback(() => setShakes(count => count + 1), [])

  const say = useCallback((text: string, stays = false) => setMessages([{ text, stays }]), [])
  /** What went wrong last, as it was told. */
  const wrong = useRef<string | undefined>(undefined)
  const fail = useCallback((error: unknown) => {
    const said = saidBy(error)
    const newer = newerBy(said)
    if (newer !== null) void updates.look(true)
    const { state, version } = updates.snapshot()
    wrong.current = newer !== null ? copy.newerStudio(newer, state === 'there' ? version : '') : said === NOT_A_PACKAGE ? copy.notPackage : said === 'no-master' ? copy.noMaster : copy.charaErrors[said] ?? siteError(said) ?? copy.failed(said)
    setMessages([{ text: wrong.current, bad: true }])
  }, [updates])

  useEffect(() => { host.figures().then(setFigures, fail) }, [host, fail])
  desk.came = async (came) => {
    for (const { key } of came) desk.gone.delete(key)
    setFigures(await host.figures())
  }
  // One opened again is there again.
  useEffect(() => { for (const { key } of figures) desk.gone.delete(key) }, [figures, desk])

  /** Counts what is asked of the site, so an answer that comes after a later question is dropped. */
  const asked = useRef(0)
  /** What the site last said it takes, to go by while it is not answering. */
  const accepted = useRef<string[] | null>(null)
  const seeSite = useCallback((next: SiteState) => {
    asked.current += 1
    if (next.state === 'there') accepted.current = next.shown.accepted
    setSite(next)
  }, [])

  /** Asks the site connected to for its figures; one that does not answer is told in the list. */
  const lookAtSite = useCallback(async () => {
    const turn = ++asked.current
    const address = await host.siteAddress()
    let next: SiteState = address === null ? { state: 'none' } : { state: 'looking', address }
    if (turn !== asked.current) return next
    if (address === null) return setSite(next), next
    // Those there stay in the list until it answers.
    setSite(site => (site.state === 'there' ? site : { state: 'looking', address }))
    try {
      next = { state: 'there', shown: await host.siteFigures() }
    } catch (error) {
      next = { state: 'failed', address, why: saidBy(error) }
    }
    if (turn === asked.current) seeSite(next)
    return next
  }, [host, seeSite])
  useEffect(() => { lookAtSite().catch(fail) }, [lookAtSite, fail])

  useEffect(() => () => { if (trial) URL.revokeObjectURL(trial.atlasUrl) }, [trial])

  // Every opening loads its own atlases; they go when another is opened or the window closes.
  useEffect(() => () => {
    for (const url of new Set([openedAs?.shown.atlasUrl, openedAs?.base.atlasUrl])) if (url) URL.revokeObjectURL(url)
  }, [openedAs])

  const basePieces = useMemo(() => (openedAs ? changeable(openedAs.base.playback) : []), [openedAs])
  const pieces = useMemo(() => {
    if (!opened || opened.base === opened.made) return withSplit(basePieces, draft.assigned)
    // One put back a moment ago may still be cut out there.
    const own = new Set([...basePieces, ...splitOff(draft)].map(({ target }) => target))
    return withSplit(changeable(opened.base.playback).filter(({ target }) => own.has(target)), draft.assigned)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened, basePieces, draft.assigned])
  const skeleton = useMemo(() => (opened ? skeletonOf(opened.base.playback) : {}), [opened])
  const size = useMemo(() => maskSize(opened?.base.playback ?? { layers: [] }), [opened])
  const saved = useMemo(() => draftFrom(openedAs?.shown.playback.editRecord, basePieces), [openedAs, basePieces])
  const sourceMasterAssetId = opened?.base.manifest.sourceMasterAssetId
  const rows = useMemo(() => named(pieces, draft.changes), [pieces, draft.changes])
  const record = opened?.editable && typeof sourceMasterAssetId === 'string' ? recordFrom(draft, rows, sourceMasterAssetId) : null
  const dirty = record !== null && !sameDraft(saved, draft, rows)
  const canJoint = opened !== null && hasAnchors(opened.base.playback)
  /** Whether there are bones to show at all: the body's, or a piece's own. */
  const canBone = canJoint || pieces.some(row => !row.arms && !row.holdsSkin)
  /** Those of this computer's in the list. */
  const here = useMemo(() => figures.filter(figure => !figure.aside), [figures])
  /** The figure open, by the name it has now. */
  const shownFigure = opened && (figures.find(({ key }) => key === opened.figure.key) ?? opened.figure)
  const added = draft.added ?? []
  const chosen = rows.find(row => row.target === selected) ?? null
  const chosenAdded = added.find(piece => piece.target === selected) ?? null

  const { sleeves, find: findSleeves } = useSleeves(host, opened?.editable ? opened.base : null, pieces, draft, selected)
  /** The same once what was split off is cut out (`settle`), for work begun before that. */
  const onCut = useRef({ rows, findSleeves })
  onCut.current = { rows, findSleeves }

  /** The latest draft, for work that ends after it may have changed. */
  const latest = useRef(draft)
  latest.current = draft
  const historyNow = useRef(history)
  historyNow.current = history

  // An unsaved draft stays on this computer until it is saved or discarded.
  useEffect(() => {
    if (!openedAs?.editable) return
    if (keepUnsaved(openedAs, dirty ? draft : null) || !dirty) return
    setMessages(messages => (messages.some(message => message.text === copy.draftNotKept) ? messages : [...messages, { text: copy.draftNotKept, bad: true }]))
  }, [openedAs, draft, dirty])

  /** Changes the draft, a step to undo; `key`: what was changed, for one that goes on (a slider dragged). */
  const edit = useCallback((next: (draft: Draft) => Draft, key?: string) => {
    // Nothing changed: no step, and the trial looked at stays.
    if (JSON.stringify(next(latest.current)) === JSON.stringify(latest.current)) return
    const now = performance.now()
    setHistory(history => changed(history, carried(history.present, next(history.present)), key, now))
    setTrial(null)
    setShowing('draft')
    setMessages([])
  }, [])

  /** Changes the draft for an AI; the piece chosen stays chosen when that gives it another name. */
  const editFollowed = (next: (draft: Draft) => Draft) => {
    const before = latest.current
    const { added } = next(before)
    edit(next)
    setSelected(selected => (selected === null ? null : renamedTo(before.added, added, selected) ?? selected))
  }

  /** The arms of the figure on the stage. */
  const arms = useRef<Arms & Posing & Boned & Seeing & Playing | null>(null)
  const looks = useRef<((how: Nearer) => boolean) | null>(null)

  const reshape = useReshape(host, (target, drawn, key) => flushSync(() => edit(draft => ({
    ...draft,
    added: draft.added?.map(piece => (piece.target === target ? finished(arms.current, piece, drawn) : piece)),
  }), key && `${target} ${key}`)), fail)
  /** Who changed what of her: what an AI does with her is done on the draft on the screen. */
  const [log] = useState(() => new FigureLog())
  /** Learnt of the pieces added, and no change of anyone's. */
  const learnt = (each: (draft: Draft) => Draft) => {
    const once = log.through(each)
    setHistory(history => throughout(history, once))
  }
  const finish = useFinish(host, draft.added, () => latest.current.added, (want, drawn) => flushSync(() => learnt(draft => (
    draft.added?.some(piece => wantOf(piece) === want)
      ? carried(draft, { ...draft, added: draft.added.map(piece => (wantOf(piece) === want ? finished(arms.current, piece, drawn) : piece)) })
      : draft
  ))), fail)
  const sizeKnown = (image: string, width: number, height: number) => learnt(draft => (
    draft.added?.some(piece => piece.image === image && piece.width !== width) ? { ...draft, added: draft.added.map(piece => (piece.image === image ? { ...piece, width, height } : piece)) } : draft
  ))
  /** Until every picture asked for is drawn and in the draft. */
  const settle = async () => {
    await reshape.settle()
    await finish()
    await settleCut(latest.current)
  }
  const { forget } = reshape

  /**
   * Shows `figure`; `resume`: with the draft left unsaved on it, when it is opened. Another version of
   * the figure open is one more step on its draft, so what was unsaved can be undone back to. `refused`: the
   * site did not take that draft, as the figure was changed there. Cut off by `signal`, nothing is otherwise than it was.
   */
  const show = useCallback(async (figure: Figure, resume: boolean, refused = false, signal?: AbortSignal): Promise<Open> => {
    const id = current(figure)
    const baseId = await host.editBase(id)
    const shown = await load(host, id)
    let base = shown
    if (baseId !== null && baseId !== id) {
      try {
        base = await load(host, baseId)
      } catch (error) {
        URL.revokeObjectURL(shown.atlasUrl)
        throw error
      }
    }
    if (signal?.aborted) {
      for (const url of new Set([shown.atlasUrl, base.atlasUrl])) URL.revokeObjectURL(url)
      throw new Error('cut')
    }
    const next: Open = { figure, shown, base, editable: baseId !== null }
    const baseRows = changeable(base.playback)
    const saved = draftFrom(shown.playback.editRecord, baseRows)
    const same = opened?.figure.key === figure.key && opened.made.id === base.id
    let left: Draft | null = null
    const told: Message[] = []
    if (resume && next.editable && figure.site) {
      // The one on the screen, if it is open: it may be one that could not be kept.
      const mine = opened?.editable && opened.figure.key === figure.key && dirty
        ? { shown: opened.shown.id, master: opened.base.manifest.sourceMasterAssetId, draft: latest.current }
        : leftOnSite(figure)
      const taken = mine && takeOver(mine, { shown: id, master: base.manifest.sourceMasterAssetId, saved }, baseRows)
      if (taken?.state === 'left') {
        left = taken.draft
        told.push(refused ? { text: copy.siteChanged, bad: true } : taken.changed ? { text: copy.siteChangedSince, bad: true } : { text: copy.draftLeft })
        if (taken.lost > 0) told.push({ text: copy.siteLost(taken.lost), bad: true })
      } else if (taken?.state === 'unfit') {
        told.push({ text: copy.siteUnfit, bad: true })
      } else if (taken && refused) {
        told.push({ text: copy.siteHasIt, good: true })
      }
    } else if (refused && figure.site) {
      // It cannot be edited any more: what was not saved stays on this computer.
      told.push({ text: copy.siteCannotEdit, bad: true })
    } else if (resume && next.editable) {
      left = leftDraft(figure, base.id, baseRows)
      try {
        if (left && sameDraft(left, saved, baseRows)) left = null
      } catch {
        left = null
      }
      if (left) told.push({ text: copy.draftLeft })
    }
    forget()
    setOpened(next)
    setTrial(null)
    setShowing(left ? 'draft' : 'saved')
    setMessages(told)
    if (same) {
      // Opened again from its folder with a draft on it: that draft is the one here.
      // What is changed next is a step of its own, not more of what was saved.
      if (!left) setHistory(history => settled(sameDraft(history.present, saved, baseRows) ? history : changed(history, saved)))
      // Nothing was unsaved: what is came with her project.
      else if (!dirty && !figure.site) setHistory(history => settled(changed(history, left!)))
    } else {
      setHistory(startOf(left ?? saved))
      setStrokes(startOf([]))
      setSelected(null)
      setHeld(AT_REST)
      setLooked(null)
    }
    setTool('pick')
    return next
  }, [host, opened, dirty, forget])

  /** Does `work` with nothing else started meanwhile; what goes wrong is told, and null given. */
  const run = useCallback(async <T,>(what: NonNullable<typeof busy>, work: () => Promise<T>): Promise<T | null> => {
    setBusy(what)
    try {
      return await work()
    } catch (error) {
      fail(error)
      return null
    } finally {
      setBusy(null)
    }
  }, [fail])

  /** Takes in the project in the file at `path`: a figure's own, not a film's. */
  const bringProject = async (path: string, signal?: AbortSignal) => {
    // What is unsaved here is kept as it is now, and stays.
    if (opened) await settle()
    const taken = await takeProject(host, path, { onShare: () => {}, signal: signal ?? new AbortController().signal })
    await desk.came(taken.figures)
    return taken
  }

  const received = (figure: Figure) => {
    onSettings(false)
    onFigures()
    void run('working', async () => {
      // In the list first: it was sent once only.
      setFigures(await host.figures())
      if (opened) await settle()
      await show(figure, true)
    })
  }

  const openFrom = (path: string) => run('working', async () => {
    if (isProject(path)) {
      if (await host.projectHasFilm(path)) return onFilmProject(path)
      const { figures: [figure], draftsLeft } = await bringProject(path)
      await show(figure, true)
      for (const { why } of draftsLeft) setMessages(messages => [...messages, { text: copy.projectDraftLeft[why], bad: true }])
      return
    }
    const figure = await host.importPackage(path)
    setFigures(await host.figures())
    await show(figure, true)
  })

  const openPackage = async () => {
    const path = await open({ title: copy.openHint, filters: [{ name: copy.charaFile, extensions: ['chara', PROJECT_FILE] }] }).catch(fail)
    if (typeof path === 'string') await openFrom(path)
  }

  /** Writes the figure open as a project into `dir`, with what is unsaved. */
  const writeProject = async (dir: string, how: Copying): Promise<{ path: string, left: number }> => {
    if (!opened) throw new Error('figure-closed')
    await settle()
    const { shown, made, editable } = opened
    const figure = shownFigure ?? opened.figure
    // The site's are fetched one by one, as they are looked at: all of them are to be in it.
    let left = 0
    if (figure.site) {
      for (const id of figure.versions) {
        if (how.signal.aborted) throw new Error('stopped')
        await host.fetchVersion(figure.key, id).catch((error) => {
          // The site has it no more, or it is of a kind that cannot be opened: she goes without it.
          if (!/^(?:site-gone|site-not-one|package-)/.test(saidBy(error))) throw error
          left += 1
        })
      }
    }
    const called = nameOf(figure)
    const path = await host.saveProject({ name: called, figures: [{ key: figure.key, name: called, versions: figure.versions, shown: shown.id, unsaved: editable && dirty ? { base: made.id, draft: latest.current } : null }] }, dir, how)
    return { path, left }
  }

  const openFolder = async () => {
    const path = await open({ directory: true, title: copy.openFolderHint }).catch(fail)
    if (typeof path === 'string') await openFrom(path)
  }

  /** Opens a figure; one of the site's as it is there now. */
  const openFigure = (figure: Figure) => run('working', async () => {
    if (!figure.site) return void await show(figure, true)
    if (figure.key === opened?.figure.key) await settle()
    const now = await host.siteOpen(figure.key)
    await show(now, true)
    keepOnSite(now)
  })

  /** Closes the figure open; its draft stays on this computer, for when it is opened again. */
  const putAway = () => {
    forget()
    setOpened(null)
    setTrial(null)
    setHistory(startOf(NOTHING))
    setMessages([])
  }

  /** Calls a figure on this computer otherwise. */
  const renameNow = async (figure: Figure, name: string) => {
    await host.rename(figure.key, name)
    setFigures(await host.figures())
  }
  const rename = (figure: Figure, name: string) => run('working', () => renameNow(figure, name))

  /** Takes a figure off the list, closing it if it is open, or puts it back; its draft stays too. */
  const asideNow = async (figure: Figure, aside: boolean) => {
    if (aside && figure.key === opened?.figure.key) {
      await settle()
      // A draft there is no room to keep would go with it.
      if (dirty && !keepDraft(figure, opened.made.id, latest.current)) throw new Error('draft-not-kept')
    }
    await host.setAside(figure.key, aside)
    setFigures(await host.figures())
    if (aside && figure.key === opened?.figure.key) putAway()
  }
  const setAside = (figure: Figure, aside: boolean) => run('working', () => asideNow(figure, aside).catch(error => {
    if (saidBy(error) !== 'draft-not-kept') throw error
    setMessages([{ text: copy.asideDraftNotKept, bad: true }])
  }))

  /** Removes a figure from this computer for good; what a film, another figure or a step back still needs stays. */
  const remove = (figure: Figure) => run('working', async () => {
    const isOpen = figure.key === opened?.figure.key
    // A picture that cannot be drawn is no reason to keep it.
    if (isOpen) await settle().catch(() => {})
    desk.gone.add(figure.key)
    const { own, others } = namedInDrafts(figure)
    const steps = namedIn(historyNow.current)
    const { packages, whole } = await host.removeFigure(figure.key, [...others, ...desk.filmed(), ...isOpen ? [] : steps], [...own, ...isOpen ? steps : []]).catch(error => {
      desk.gone.delete(figure.key)
      throw error
    })
    if (isOpen) putAway()
    forgetDrafts(figure)
    setFigures(await host.figures())
    forgetPortraitsOf(packages)
    if (!whole) say(copy.removeLeft, true)
    return true
  })

  /** The site's list with `figure` as it is now. */
  const keepOnSite = (figure: Figure) => setSite(site => (site.state === 'there'
    ? { ...site, shown: { ...site.shown, figures: site.shown.figures.map(known => (known.key === figure.key ? figure : known)) } }
    : site))

  /** The site's figure open was changed there meanwhile: it is shown as it is now, with the draft still on it. */
  const meetSite = async (key: string) => {
    const now = await host.siteOpen(key)
    await show(now, true, true)
    keepOnSite(now)
  }

  /** The same, of one on this computer. */
  const wearHere = async (id: string) => {
    const figure = await host.useVersion(opened!.figure.key, opened!.shown.id, id)
    setFigures(await host.figures())
    await show(figure, false)
  }

  /** Shows version `id` of the figure open again. */
  const wear = (id: string) => run('working', async () => {
    if (!opened) return false
    const { figure: { key, site: onSite }, shown } = opened
    if (!onSite) return await wearHere(id), true
    // Its versions need not be made on one package, so what is unsaved could not be undone back to.
    if (dirty) return setMessages([{ text: copy.siteVersionDirty, bad: true }]), false
    let figure
    try {
      figure = await host.useVersion(key, shown.id, id)
    } catch (error) {
      if (saidBy(error) !== 'site-changed') throw error
      await meetSite(key)
      return setMessages([{ text: copy.siteErrors['site-changed'], bad: true }]), false
    }
    keepOnSite(figure)
    await show(figure, false)
    return true
  })

  /** What of `outcomes` was not done, by the piece it was for. */
  const skipped = (outcomes: Outcome[], steps: Step[]): Message[] => [...new Set(outcomes.flatMap((outcome, index) => {
    if (outcome.status !== 'skipped') return []
    const step = steps[index]
    const { op, target } = step
    const why = copy.reasons[outcome.reason] ?? outcome.reason
    if (step.op === 'hold' || step.op === 'arm') return [copy.skipped(`${copy.gestures[target] ?? target}（${copy.hands[step.side]}）${step.op === 'arm' ? copy.boundNames[step.joint] : ''}`, why)]
    if (step.op === 'anchor') return [copy.skipped(copy.boundNames[target] ?? target, why)]
    if (step.op === 'turn') return [copy.skipped(`${copy.turnName(target)}（${copy.boundWays[step.way]}）`, why)]
    const row = rows.find(row => row.target === target) ?? rowOfLayer(rows, target)
    const name = row ? rowName(row) : draft.added?.find(piece => piece.target === target)?.label ?? draft.assigned?.find(each => each.target === target)?.label ?? target
    return [copy.skipped(op === 'region' ? copy.sleeves(name) : name, copy.reasons[op === 'replace' && outcome.reason === 'target-missing' ? 'layer-missing' : outcome.reason] ?? outcome.reason)]
  }))].map(text => ({ text, bad: true }))

  /**
   * The record of the draft once every picture asked for is drawn, and what is to be said of it; null when that is
   * what was saved. The sleeves of what is recoloured are marked in it, unless what takes it does not know how (`takes`).
   */
  const recordNow = async (takes: readonly string[] | null) => {
    await settle()
    const now = latest.current
    const { rows, findSleeves } = onCut.current
    if (!opened?.editable || typeof sourceMasterAssetId !== 'string' || sameDraft(saved, now, rows)) return null
    const record = recordFrom(now, rows, sourceMasterAssetId)
    const recoloured = new Set(record.steps.flatMap(step => (step.op === 'recolor' ? [step.target] : [])))
    if (recoloured.size === 0) return { record, notes: [] }
    try {
      const found = (await findSleeves(now)).filter(sleeve => recoloured.has(sleeve.target))
      if (found.length > 0 && takes && !takes.includes('region')) return { record, notes: [{ text: copy.siteNoSleeves, bad: true }] }
      return { record: withRegions(record, await regionsOf(host, found)), notes: [] }
    } catch {
      return { record, notes: [{ text: copy.sleevesFailed, bad: true }] }
    }
  }

  const save = () => run('saving', async () => {
    const onSite = opened?.figure.site !== undefined
    const made = await recordNow(onSite ? accepted.current : null)
    if (!opened || !made) return null
    const { record, notes } = made
    if (onSite && accepted.current) {
      const kinds = lacking(record.steps, accepted.current)
      if (kinds.length > 0) return setMessages([{ text: copy.siteLacks(kinds.map(kind => copy.siteEdits[kind] ?? kind).join(copy.comma)), bad: true }]), null
    }
    let saved
    try {
      saved = await host.save(opened.figure.key, opened.shown.id, record)
    } catch (error) {
      if (saidBy(error) !== 'site-changed') throw error
      return await meetSite(opened.figure.key), null
    }
    const { figure, outcomes } = saved
    if (onSite) keepOnSite(figure)
    else setFigures(await host.figures())
    const next = await show(figure, false)
    const left = [...notes, ...skipped(outcomes, record.steps)]
    if (next) setLeftOut(all => ({ ...all, [next.shown.id]: left.map(message => message.text) }))
    setMessages([{ text: onSite ? copy.savedToSite : copy.saved(shownIndex(figure) + 1), good: true }, ...left])
    return next
  })

  const tryIt = () => run('trying', async () => {
    const asked = await recordNow(null)
    if (!opened || !asked) return
    const { record, notes } = asked
    const made = latest.current
    const tried = await host.tryEdits(opened.figure.key, record)
    const loaded = await load(host, tried.id)
    if (!sameDraft(made, latest.current, rows)) return URL.revokeObjectURL(loaded.atlasUrl)
    setTrial(loaded)
    setShowing('trial')
    const left = [...notes, ...skipped(tried.outcomes, record.steps)]
    setLeftOut(all => ({ ...all, [loaded.id]: left.map(message => message.text) }))
    setMessages(left)
  })

  /** Does `work` with what lays the package a layer is drawn over on for a draft: one at a time, gone once it is done. */
  const withGround = async <T,>(work: (lay: Lay) => Promise<T>): Promise<T> => {
    await settle()
    if (!opened) throw new Error('figure-closed')
    let laid: { of: string, ground: Ground } | null = null
    const lift = () => { if (laid && laid.ground !== opened.made) URL.revokeObjectURL(laid.ground.atlasUrl) }
    try {
      return await work(async draft => {
        if (typeof sourceMasterAssetId !== 'string') throw new Error('no-master')
        const record = groundOf(draft, onCut.current.rows, sourceMasterAssetId)
        const of = JSON.stringify(record.steps)
        if (laid?.of !== of) {
          const ground = record.steps.length === 0 ? opened.made : await load(host, await host.layGround(opened.figure.key, record))
          lift()
          laid = { of, ground }
        }
        return { ground: laid.ground, base: opened.made.id }
      })
    } finally {
      lift()
    }
  }

  /** Does `work` on the package a layer is drawn over on, for the draft as it is now. */
  const onGround = <T,>(work: (ground: Ground, base: string) => Promise<T>): Promise<T> => withGround(async lay => {
    const { ground, base } = await lay(latest.current)
    return work(ground, base)
  })

  /** Saves the pictures of `layers`, to be drawn over in another program. */
  const takeOut = (row: PieceRow, layers: readonly string[]) => run('working', () => onGround(async (ground, base) => {
    const free = layers.filter(layer => heldIn(ground.playback, layer).length === 0)
    const stuck = heldBy(ground, layers)
    if (free.length === 0) return setMessages(stuck)
    const dir = await open({ directory: true, title: copy.redrawTo })
    if (typeof dir !== 'string') return
    const written = await writeLayers(ground, base, row, free, dir)
    setMessages([{ text: written.length === 1 ? copy.redrawTaken(written[0].path) : copy.redrawTakenAll(written.length, dir), good: true, stays: true }, ...stuck])
  }))

  /** Writes the pictures of `layers` into `dir`, each remembered by its file. */
  const writeLayers = async (ground: Ground, base: string, row: PieceRow, layers: readonly string[], dir: string, signal?: AbortSignal) => {
    const redrawn = latest.current.changes[row.target]?.redrawn
    const written: LayersOut['written'] = []
    await takeLayers(host, ground, layers.map(layer => ({ layer, drawn: redrawn?.[layer], name: layerName(row, layer) })), dir, (layer, path, guide) => {
      keepTaken({ base, layer: '', path: guide })
      keepTaken({ base, layer, path })
      written.push({ layer, path, guide })
      if (signal?.aborted) throw new Error('cut')
    })
    return written
  }

  /** Why `layers` cannot be drawn over on `ground`, for those that hold part of another piece. */
  const heldBy = (ground: Ground, layers: readonly string[]): Message[] => {
    const held = [...new Set(layers.flatMap(layer => heldIn(ground.playback, layer)))]
    if (held.length === 0) return []
    const others = held.map(id => rows.find(row => row.target === id))
    const names = held.map((id, index) => (others[index] ? rowName(others[index]) : ground.playback.pieces?.pieces?.find(piece => piece.id === id)?.label ?? id)).join(copy.comma)
    // One with no layer of its own is not in the list to be taken off.
    return [{ text: others.every(Boolean) ? copy.redrawHeld(names) : copy.redrawStuck(names), bad: true }]
  }

  /** Opens the sheet to have `layer` drawn by words; `asked`: by an AI, and then `front` says at last whether it still may be. */
  const layPaint = async (ground: Ground, base: string, row: PieceRow, layer: string, asked?: { who: string, words: string }, front?: () => void) => {
    const { changes } = latest.current
    const sleeves = Object.values(changes).some(({ recolor }) => isShift(recolor)) ? await onCut.current.findSleeves(latest.current).catch(() => null) : []
    const [own] = await host.layersAsMade(base, ground.id, ground.id, [layer]).catch(() => [])
    front?.()
    repainted.current = false
    setPainted({ row, layer, was: changes[row.target], tint: tintOf(row, changes, ground.playback, sleeves), of: own?.of ?? null, asked })
  }
  const askToPaint = (row: PieceRow, layer: string) => run('working', () => onGround(async (ground, base) => {
    const stuck = heldBy(ground, [layer])
    setMessages(stuck)
    if (stuck.length === 0) await layPaint(ground, base, row, layer)
  }))

  /** Has the image service draw the layer by `words`: that, which is kept from then on, or what went wrong. */
  const paint = async (words: string, given: () => boolean): Promise<Painting | string> => {
    const { row, layer, was, tint } = painted!
    const { key } = opened!.figure
    try {
      let made: Painting | string = copy.redrawSame
      await onGround(async (ground, base) => {
        // Drawn from what is on the screen: every change made so far is in the layer and in the picture beside it. A
        // colour that stays a change is put on what comes, so both are without it.
        const seen = seenAs.current?.of === painted ? seenAs.current : seenAs.current = await (async () => {
          const { id } = tint === 'stays' ? ground : await madeNow()
          const look = id === ground.id ? ground : await load(host, id)
          try {
            // An arm drawn for a gesture is there only while that is made.
            const up = look.playback.layers.find(({ name }) => name === layer)
            const figure = await drawFigure(look.manifest, look.atlasUrl, up?.armVariant ? { ...AT_REST, gesture: up.armVariant.gesture as Held['gesture'], hand: up.side as Held['hand'] } : AT_REST)
            const redrawn = { ...was?.redrawn }
            const asked = tint === 'folds' ? row.layers : [layer]
            const puts = id === ground.id ? [] : await host.layersAsMade(base, ground.id, id, asked)
            puts.forEach((put, index) => {
              // Its colour would be lost with no word of it.
              if (tint === 'folds' && (!put || String(put.size) !== String(put.needs))) throw new Error(asked[index])
              if (put?.image) redrawn[asked[index]] = { of: put.of, image: put.image.hash }
            })
            return { of: painted!, figure: pngOf(figure), redrawn }
          } finally {
            if (look !== ground) URL.revokeObjectURL(look.atlasUrl)
          }
        })()
        // Given up before anything was sent: nothing is to be paid for.
        if (given()) return
        const { of, image } = await uncut(() => host.repaintLayer(base, ground.id, layer, seen.redrawn[layer] ?? null, words, seen.figure))
        if (!image) return
        made = { layer, of, image: image.hash, words, ...(tint === 'folds' && was?.recolor ? { baked: { recolor: was.recolor, from: was.redrawn ?? {}, redrawn: seen.redrawn } } : {}) }
        // It is paid for: whether anyone still waits for it or not, it can be had.
        if (!desk.gone.has(key)) keepPainting(key, made)
        setDrawn(count => count + 1)
        if (given() && nowPainted.current !== painted && now.current?.figure.key === key) setMessages(messages => [...messages, { text: copy.repaintLate(layerName(row, layer)), good: true }])
      })
      return made
    } catch (error) {
      return imageError(saidBy(error)) ?? copy.failed(saidBy(error))
    }
  }

  /** Takes in the pictures of a piece's layers together, each known by its file. */
  const putAllBack = (row: PieceRow) => run('working', async () => {
    const paths = await open({ multiple: true, filters: [{ name: 'PNG', extensions: ['png'] }], title: copy.redrawFrom })
    if (!Array.isArray(paths) || paths.length === 0) return
    await onGround(async (ground, base) => {
      const { found, twice, unknown } = layersOfFiles(base, paths, row.layers)
      const put: { layer: string, drawn: Redrawn | undefined }[] = []
      const off: string[] = []
      const unread: string[] = []
      let again = false
      for (const [layer, path] of found) {
        const made = await host.putLayer(base, ground.id, layer, path).catch(() => null)
        if (!made) {
          unread.push(fileOf(path))
          continue
        }
        if (made.size[0] !== made.needs[0] || made.size[1] !== made.needs[1]) off.push(layerName(row, layer))
        else put.push({ layer, drawn: made.image ? { of: made.of, image: made.image.hash } : undefined })
        again ||= made.again
      }
      edit(draft => withChange(draft, row.target, put.reduce<Change | undefined>((change, { layer, drawn }) => withLayer(change, layer, drawn), draft.changes[row.target])))
      const changed = put.filter(({ drawn }) => drawn).length
      setMessages([
        ...(changed > 0 ? [{ text: copy.redrawPutAll(changed) }] : put.length > 0 ? [{ text: copy.redrawSame }] : []),
        ...(paths.length > 0 && found.size + twice.length + unknown.length === 0 ? [{ text: copy.redrawGuides, bad: true }] : []),
        ...(twice.length > 0 ? [{ text: copy.redrawTwice(twice.map(layer => layerName(row, layer)).join(copy.comma)), bad: true }] : []),
        ...(unread.length > 0 ? [{ text: copy.redrawUnread(unread.join(copy.comma)), bad: true }] : []),
        ...(off.length > 0 ? [{ text: copy.redrawOff(off.join(copy.comma)), bad: true }] : []),
        ...(unknown.length > 0 ? [{ text: copy.redrawUnknown(unknown.join(copy.comma)), bad: true }] : []),
        ...(again ? [{ text: copy.redrawAgain, bad: true }] : []),
      ])
    })
  })

  const putBack = (row: PieceRow, layer: string) => run('working', async () => {
    const path = await open({ filters: [{ name: 'PNG', extensions: ['png'] }], title: copy.redrawFrom })
    if (typeof path !== 'string') return
    await onGround(async (ground, base) => {
      const put = await host.putLayer(base, ground.id, layer, path)
      const from = layerOfFile(base, path)
      if (String(put.size) === String(put.needs)) return takeIn(row, layer, from, put)
      // Of another size: put in its place by hand.
      const read = await host.readPicture(path).catch(console.error)
      if (!read) return setMessages([{ text: copy.redrawSize(...put.size, ...put.needs), bad: true }])
      const needs = { width: put.needs[0], height: put.needs[1] }
      const redrawn = latest.current.changes[row.target]?.redrawn?.[layer]
      const now = redrawn?.of === put.of ? await host.imageUrl(redrawn.image) : await layerPicture(ground.playback, ground.atlasUrl, layer, needs)
      setMessages([])
      setFitting({ row, layer, from, picture: URL.createObjectURL(new Blob([read.png], { type: 'image/png' })), part: read.part, size: read.size, needs, now })
    })
  })
  /** Has `layer` drawn as `put`, a picture taken in for it; `from`: the layer its file was written for. */
  const takeIn = (row: PieceRow, layer: string, from: string | undefined, { of, image, again, size, needs }: LayerPut) => {
    if (String(size) !== String(needs)) return setMessages([{ text: copy.redrawSize(...size, ...needs), bad: true }])
    edit(draft => withChange(draft, row.target, withLayer(draft.changes[row.target], layer, image ? { of, image: image.hash } : undefined)))
    const other = from === undefined || from === layer ? undefined : rowOfLayer(rows, from)
    setMessages([
      { text: image ? copy.redrawPut : copy.redrawSame },
      ...(other ? [{ text: copy.redrawOther(layerName(other, from!)), bad: true }] : again ? [{ text: copy.redrawAgain, bad: true }] : []),
    ])
  }
  const endFitting = () => {
    if (!fitting) return
    URL.revokeObjectURL(fitting.picture)
    URL.revokeObjectURL(fitting.now)
    setFitting(null)
  }

  /** Does `work` for an AI with nothing else started meanwhile. */
  const withBusy = async <T,>(work: () => Promise<T>): Promise<T> => {
    setBusy('working')
    try {
      return await work()
    } finally {
      setBusy(null)
    }
  }
  const byAgent = (who: string | undefined, how: (who: string) => string) => setMessages(messages => [{ text: how(who ?? 'AI') }, ...messages.filter(({ bad }) => bad)])
  /** Until the page has her as `there` says. */
  const arrived = async (there: (now: Open | null) => boolean) => {
    for (let turn = 0; turn < 200 && !there(now.current); turn += 1) await new Promise(rested => setTimeout(rested, 10))
  }
  /** What an AI looked at last, which is kept until it looks at something else. */
  const lookedAt = useRef<{ what: string, made: Promise<{ id: string, outcomes: Outcome[] }> } | null>(null)
  /** The package of the draft as it is now, made to be looked at: the one shown, when nothing is unsaved. */
  const madeNow = async () => {
    const asked = await recordNow(null)
    if (!opened) throw new Error('figure-closed')
    if (!asked) return { id: opened.shown.id, leftOut: [], notes: [] }
    // Looked at from another side, she is as she was made the last time.
    const what = JSON.stringify([opened.figure.key, opened.shown.id, asked.record])
    let looked = lookedAt.current
    if (looked?.what !== what) {
      // One at a time: the next one made takes the place of the last.
      const before = looked?.made.catch(() => {})
      const made = (async () => {
        await before
        return host.lookEdits(opened.figure.key, opened.shown.id, asked.record)
      })()
      lookedAt.current = looked = { what, made }
      made.catch(() => { if (lookedAt.current?.made === made) lookedAt.current = null })
    }
    const { id, outcomes } = await looked.made
    return { id, leftOut: leftOutOf(outcomes, asked.record.steps), notes: asked.notes.map(({ text }) => text) }
  }
  const now = useRef(opened)
  now.current = opened
  useHands(desk, {
    log,
    read: () => opened && {
      figure: shownFigure ?? opened.figure,
      name: nameOf(shownFigure ?? opened.figure),
      version: opened.shown.id,
      editable: opened.editable,
      unsaved: dirty,
      rows,
      called: rowName,
      nameless: copy.addedName,
      colourOf: async ({ layers }) => {
        const look = await pictureOf(opened.base.playback, opened.base.atlasUrl, layers)
        return look && !isGrey(look.colour) ? `#${look.colour.map(value => value.toString(16).padStart(2, '0')).join('')}` : null
      },
      whereOf: layers => pictureOf(opened.base.playback, opened.base.atlasUrl, layers).then(look => look?.box ?? null, () => null),
      onScreen: { chosen: selected, bones: tool !== 'joint' ? undefined : selected === FACE ? 'face' : selected === TURN ? 'turns' : selected === ARMS ? 'arms' : undefined, tool, showing, held: still ? resting : held, messages: messages.map(({ text }) => text) },
      leftOut: leftOut[opened.shown.id] ?? [],
      references: [...rows.filter(row => !row.arms && !isHair(row)).map(({ target }) => target), ...bodyReferences(opened.base.playback)],
      draft,
      saved,
      playback: opened.base.playback,
      base: opened.made.id,
      ground: opened.base.id,
    },
    busy: other => (busy !== null || dragged !== null || Object.keys(reshape.asked).length > 0 ? 'moving' : over || settings ? 'under-a-sheet' : strokes.present.length > 0 && (other || tool === 'brush') ? 'painting' : null),
    open: async (figure, signal) => {
      setBusy('working')
      try {
        await settle()
        if (openedAs?.editable && dirty && !keepUnsaved(openedAs, latest.current)) throw new Error('draft-not-kept')
        const next = figure.site ? await host.siteOpen(figure.key) : figure
        if (signal?.aborted) throw new Error('cut')
        await show(next, true, false, signal)
        if (next.site) keepOnSite(next)
      } finally {
        setBusy(null)
      }
      await arrived(now => now?.figure.key === figure.key)
    },
    ready: async () => {
      // One whose picture is gone stays as it is: that is said where it is looked at.
      await settle().catch(() => {})
      for (const image of new Set(latest.current.added?.flatMap(piece => (piece.width > 0 ? [] : [piece.image])))) {
        await host.imagePixels(image).then(({ width, height }) => flushSync(() => sizeKnown(image, width, height)), () => {})
      }
    },
    change: (by, label, make) => {
      log.as(by, label, () => flushSync(() => editFollowed(make)))
      byAgent(by.name, who => copy.aiDid(who, label))
    },
    back: (by, label, make) => {
      log.as(by, label, () => flushSync(() => editFollowed(make)), true)
      byAgent(by.name, who => copy.aiTookBack(who, label))
    },
    takeLayers: (row, layers, dir, signal) => withBusy(() => onGround(async (ground, base) => {
      const held = layers.flatMap(layer => { const pieces = heldIn(ground.playback, layer); return pieces.length > 0 ? [{ layer, pieces }] : [] })
      return { held, written: await writeLayers(ground, base, row, layers.filter(layer => !held.some(each => each.layer === layer)), dir, signal) }
    })),
    onGround: work => withBusy(() => withGround(work)),
    made: madeNow,
    manage: async (by, label, what) => {
      const figure = await withBusy(async () => {
        switch (what.do) {
          case 'rename': return void await renameNow(what.figure, what.name)
          case 'aside': return void await asideNow(what.figure, what.aside)
          case 'use': return void await log.during(by, label, async () => {
            await wearHere(what.version)
            await arrived(now => now?.shown.id === what.version)
          })
          case 'discard':
            forget()
            log.as(by, label, () => flushSync(() => edit(() => sizedAs(saved, latest.current))))
            return setShowing('saved')
          case 'import': {
            if (isProject(what.path)) {
              if (await host.projectHasFilm(what.path)) throw new Error('project-film')
              const { figures: [figure], draftsLeft: [left] } = await bringProject(what.path, by.signal)
              if (opened?.figure.key === figure.key) {
                await log.during(by, label, async () => {
                  await show(figure, true, false, by.signal)
                  await arrived(now => now?.shown.id === current(figure))
                })
              }
              return { ...figure, ...(left ? { draftLeft: left.why } : {}) }
            }
            const figure = await host.importPackage(what.path)
            setFigures(await host.figures())
            return figure
          }
          case 'convert': {
            const { figure } = await takeAsFigure(host, await readFrom(host, what.whence), by.signal)
            setFigures(await host.figures())
            return figure
          }
        }
      })
      byAgent(by.name, who => copy.aiDid(who, label))
      return figure ?? null
    },
    refresh: () => withBusy(lookAtSite),
    project: (dir, how) => withBusy(() => writeProject(dir, how)),
    painter: () => painter !== null,
    unsavedOn: figure => unsavedOn(figure),
    choose: piece => flushSync(() => {
      setTool('pick')
      setLooked(null)
      setSelected(piece)
      setShowing(showing => (showing === 'saved' && dirty ? 'draft' : showing))
      panels.openRight()
    }),
    ask: (by, asked) => new Promise((resolve, reject) => {
      if (asking.current) throw new Error('asked-already')
      const over = () => {
        if (asking.current === mine) asking.current = null
        by.signal?.removeEventListener('abort', stopped)
      }
      const mine: Asking = {
        going: false,
        end: answered => {
          over()
          resolve(answered)
        },
      }
      const failed = (error: unknown) => {
        if (asking.current !== mine) return
        over()
        reject(error)
      }
      const stopped = () => {
        // What the user has said yes to is theirs, and goes on.
        if (mine.going) return
        failed(new Error('stopped'))
        setQuestion(null)
        setPainted(null)
      }
      /** At the last moment: nothing may be open over it, or it would hold the window unseen. */
      const front = () => {
        if (asking.current !== mine) throw new Error('stopped')
        if (!desk.onShow()) throw new Error('covered')
      }
      if (by.signal?.aborted) throw new Error('stopped')
      if (asked.what === 'repaint' && !painter) throw new Error('no-image-service')
      asking.current = mine
      by.signal?.addEventListener('abort', stopped)
      const who = by.name ?? 'AI'
      if (asked.what === 'repaint') {
        withBusy(() => onGround(async (ground, base) => {
          const held = heldIn(ground.playback, asked.layer)
          if (held.length > 0) mine.end({ held })
          else await layPaint(ground, base, asked.row, asked.layer, { who, words: asked.words }, front)
        })).catch(failed)
        return
      }
      try {
        front()
        setQuestion({ who, asked })
      } catch (error) {
        failed(error)
      }
    }),
    save: async (by, name) => {
      setBusy('saving')
      try {
        const made = await recordNow(null)
        if (by.signal?.aborted) throw new Error('cut')
        if (!opened || !made) return null
        const { record, notes } = made
        const kept = opened.figure.site !== undefined
        const { figure, outcomes } = kept ? await host.saveHere(opened.figure.key, opened.shown.id, name?.trim() || nameOf(opened.figure), record) : await host.save(opened.figure.key, opened.shown.id, record)
        const known = figures.some(({ key }) => key === figure.key)
        setFigures(await host.figures())
        const left = [...notes, ...skipped(outcomes, record.steps)]
        setLeftOut(all => ({ ...all, [current(figure)]: left.map(message => message.text) }))
        if (!kept) {
          await show(figure, false)
          await arrived(now => now?.shown.id === current(figure))
        }
        const who = by.name ?? 'AI'
        setMessages([{ text: kept ? copy.aiSavedHere(who, nameOf(figure)) : copy.aiSaved(who, shownIndex(figure) + 1), good: true }, ...left])
        return { figure, leftOut: leftOutOf(outcomes, record.steps), notes: notes.map(({ text }) => text), known }
      } finally {
        setBusy(null)
      }
    },
  }, opened && `${opened.figure.key} ${opened.made.id}`, draft, onScreen)

  const unsavedOn = (figure: Figure) => (figure.key === opened?.figure.key ? dirty : hasDraft(figure))

  /** Closes what an AI had asked and tells it; `work`: what the user said yes to, which gives nothing when it could not be done. */
  const answer = async (answered: Answered, work?: () => Promise<unknown>, why?: string) => {
    const mine = asking.current
    if (mine) mine.going = true
    setQuestion(null)
    wrong.current = why
    const done = answered !== 'yes' || !work || await work()
    mine?.end({ answered: done ? answered : 'failed', why: done && answered === 'yes' ? undefined : wrong.current, words: mine.words })
  }

  // Another AI may put her away in the same moment: what was asked of her could never be answered.
  useEffect(() => {
    if (opened || !asking.current || !(painted || (question && question.asked.what !== 'remove'))) return
    setQuestion(null)
    setPainted(null)
    asking.current.end({ answered: 'failed' })
  }, [opened, painted, question])

  const look = (at: typeof showing) => {
    if (at === 'trial' && !trial) tryIt()
    else setShowing(at)
  }

  /** A picture is of one pose: going through them all stops at the one shown. */
  const openExport = () => {
    tour.stop()
    setSheet('export')
  }

  const discard = () => {
    forget()
    edit(() => sizedAs(saved, latest.current))
    setShowing('saved')
    say(copy.discarded)
  }

  /** Strokes painted are undone first while they are on the figure. */
  const strokesShown = tool === 'brush' && showing === 'draft'
  /** A joint is held by its place among the others, which may be another one's now. */
  const letGo = () => setJoint(joint => (typeof joint === 'string' ? joint : null))
  const undo = () => {
    if (strokesShown && strokes.past.length > 0) return setStrokes(undone)
    // What is not drawn yet is what is undone first.
    if (Object.keys(reshape.asked).length > 0) return forget()
    if (history.past.length === 0) return
    const made = log.byAgent(history.present)
    setHistory(undone)
    letGo()
    setTrial(null)
    setShowing('draft')
    setMessages(made ? [{ text: copy.aiUndone(made.name, made.label) }] : [])
  }
  const redo = () => {
    if (strokesShown && strokes.future.length > 0) return setStrokes(redone)
    if (history.future.length === 0) return
    forget()
    setHistory(redone)
    letGo()
    setTrial(null)
    setShowing('draft')
    setMessages([])
  }
  const canUndo = history.past.length > 0 || Object.keys(reshape.asked).length > 0 || (strokesShown && strokes.past.length > 0)
  const canRedo = history.future.length > 0 || (strokesShown && strokes.future.length > 0)

  /** Takes tool `next` out; its panel is opened, as that is where it is used. */
  const take = (next: Tool) => {
    if (!opened?.editable || busy !== null || (next === 'joint' && !canBone)) return
    setTool(next)
    setJoint(null)
    setLooked(null)
    panels.openRight()
    if (next !== 'pick') setShowing('draft')
  }

  const mark = (on: boolean) => {
    setMarking(on)
    setMarked(null)
    setLooked(null)
  }

  const setAdded = (next: (added: Added[]) => Added[], key?: string) => edit(draft => {
    const added = next(draft.added ?? [])
    return { ...draft, added: added.length > 0 ? added : undefined }
  }, key)

  const dropAdded = (target: string) => {
    reshape.forget(target)
    setAdded(added => added.filter(piece => piece.target !== target))
  }

  /** Puts a new piece in the draft, and it is the one chosen. */
  const addPiece = (make: (added: Added[]) => Arrived | null) => {
    const came = make(latest.current.added ?? [])
    if (!came) throw new Error(copy.noMount)
    edit(draft => withPiece(draft, came))
    setSelected(came.piece.target)
    setTool('pick')
    panels.openRight()
  }

  const addPicture = (path: string) => run('working', async () => {
    if (!opened) return
    const { image } = await host.importImage(path)
    addPiece(added => {
      const piece = pieceFromPicture(opened.base.playback, added, image, copy.addedName)
      return piece && { piece }
    })
  })

  const pickPicture = async () => {
    const path = await open({ multiple: false, filters: [{ name: copy.picture, extensions: PICTURES }] }).catch(fail)
    if (typeof path === 'string') await addPicture(path)
  }

  const takeFrom = (from: Figure, target: string, name: string) => run('working', async () => {
    if (!opened) return
    const id = current(from)
    const manifest = await host.manifest(id)
    const taken = await takenWithBones(host, id, manifest, target)
    addPiece(added => pieceFromFigure(opened.base.playback, added, manifest.anime25dPlayback as Playback, taken, name))
    if (taken.whole) say(copy.bonesLeft, true)
  })

  /** The package on the stage. */
  /** What of the bones is out, of what she was bound by. */
  const inBones = tool === 'joint' && showing === 'draft' && opened !== null
  const [boundNow, boundSaved] = [useBinding(draft), useBinding(saved)]
  const binding = comparing && JSON.stringify(boundNow) !== JSON.stringify(boundSaved) ? boundSaved : boundNow
  /** Not at every step of a slider: each takes the stage a second or more to make ready. */
  const asBound = useSettled(binding, 250, opened?.base.id)
  const armsOut = inBones && selected === ARMS
  const bound = useMemo(() => {
    if (!opened) return null
    const { playback } = opened.base
    const holds = armsOut && playback.layers.some(layer => layer.armVariant?.held)
    if (!asBound && !holds) return opened.base
    let made = asBound ? boundBy(playback, asBound) : playback
    if (holds) made = asDrawn(made)
    else if (inBones && !armsOut) made = armless(made)
    return { ...opened.base, playback: made, manifest: { ...opened.base.manifest, anime25dPlayback: made } }
  }, [opened, asBound, armsOut, inBones])
  // A piece changed in what is saved cannot be shown so where other parts of it are split off.
  const comparesSaved = comparing && cutOtherwise(saved, draft, basePieces)
  const stagePackage = opened ? (showing === 'trial' && trial ? trial : showing === 'draft' && !comparesSaved ? bound! : opened.shown) : null
  // Asked for another meanwhile, one asked for again is taken in again.
  useEffect(() => { setLanded(was => (was === stagePackage?.manifest ? was : null)) }, [stagePackage?.manifest])
  const gestures = useMemo(() => stagePackage ? gesturesOf(stagePackage.playback) : { L: [], R: [] }, [stagePackage])
  const faceLooks = useMemo(() => stagePackage ? looksOf(stagePackage.playback) : [], [stagePackage])
  const held = useMemo(() => facedWith(heldWith(heldAsked, gestures), faceLooks), [heldAsked, gestures, faceLooks])
  const lifts = useMemo(() => stagePackage ? liftsOf(stagePackage.playback) : [], [stagePackage])
  const controls = useMemo(() => stagePackage ? controlsOf(stagePackage.playback) : [], [stagePackage])
  const stops = useMemo(() => tourOf(gestures, faceLooks), [gestures, faceLooks])
  const tour = useTour(stops, !((tool === 'brush' || tool === 'joint') && showing === 'draft'), opened?.figure.key, setHeld, shake)

  /** Holds her as asked. The hand chosen to change goes with the hand held up. */
  const hold = (asked: Held) => {
    tour.stop()
    const mine = chosen?.arms && chosen.side as 'L' | 'R'
    // Raised from rest, it is the hand chosen, where that one can.
    const next = mine && held.gesture === 'rest' && asked.gesture !== 'rest' && asked.hand !== 'both' && canGesture(gestures, asked.gesture, mine) ? { ...asked, hand: mine } : asked
    setHeld(next)
    if (chosen?.arms && next.gesture !== 'rest' && next.hand !== 'both' && next.hand !== chosen.side) {
      const other = rows.find(row => row.arms && row.side === next.hand)
      if (other) setSelected(other.target)
    }
  }

  /** Chooses a piece to change, one of hers or one added. */
  const choose = (target: string) => {
    tour.stop()
    setSelected(target)
    const row = rows.find(row => row.target === target)
    // An added one is moved on the figure, which only the draft has it on.
    if (!row) return setShowing('draft')
    // The gesture one hand holds up is held with the one chosen, where it can.
    const side = row.arms && row.side as 'L' | 'R'
    if (side && held.gesture !== 'rest' && held.hand !== 'both' && canGesture(gestures, held.gesture, side)) setHeld({ ...held, hand: side })
  }

  /** Puts what became of piece `was` in the draft; what a control asked for it is in what it asks for itself, if it does. */
  const putPiece = (was: string, piece: Added, key?: string) => {
    setAdded(added => added.map(each => (each.target === was ? piece : each)), key)
    if (piece.asks) reshape.forget(was)
    else reshape.rename(was, piece.target)
  }

  /** The piece being dragged, as it was seen when it was taken hold of. */
  const grip = useRef<{ target: string, look: Look } | null>(null)
  const takeHold = (target: string) => {
    const piece = latest.current.added?.find(piece => piece.target === target)
    grip.current = piece ? { target, look: lookOf(arms.current, piece, reshape.asked[target]?.shape) } : null
  }
  /** Moves it to (`dx`, `dy`) from there, as it is seen. */
  const dragTo = (target: string, dx: number, dy: number) => {
    const held = grip.current?.target === target ? grip.current.look : null
    const piece = held && latest.current.added?.find(piece => piece.target === target)
    // Its arm went down, or up, meanwhile: it is somewhere else.
    if (!piece || lookOf(arms.current, piece).up !== held.up) return
    putPiece(target, putAt(arms.current, piece, { ...held, at: [held.at[0] + dx, held.at[1] + dy] }, reshape.asked[target]?.shape, STEADY), `move ${target}`)
  }

  /** What the last arrow key was to move a piece beyond where whole pixels put it, for the next of a run to make good. */
  const owed = useRef<{ target: string, x: number, y: number, by: Point, at: number } | null>(null)
  const nudge = (piece: Added, [dx, dy]: readonly [number, number]) => {
    const last = owed.current
    const [ox, oy] = last && last.target === piece.target && last.x === piece.x && last.y === piece.y && performance.now() - last.at < RUN_GAP ? last.by : [0, 0]
    const asked = reshape.asked[piece.target]?.shape
    const look = lookOf(arms.current, piece, asked)
    const to: Point = [look.at[0] + ox + dx, look.at[1] + oy + dy]
    const next = putAt(arms.current, piece, { ...look, at: to }, asked, STEADY)
    const [x, y] = lookOf(arms.current, next).at
    owed.current = { target: piece.target, x: next.x, y: next.y, by: [to[0] - x, to[1] - y], at: performance.now() }
    putPiece(piece.target, next, `move ${piece.target}`)
  }

  const chooseBones = (target: string) => {
    setSelected(target === BODY ? null : target)
    setJoint(null)
  }
  /** Puts joint `name` at `point`, or back where the package has it (null). */
  const putJoint = (name: string, point: Point | null) => edit(draft => {
    const joints = { ...draft.joints }
    if (point) joints[name] = point
    else delete joints[name]
    return { ...draft, joints: Object.keys(joints).length > 0 ? joints : undefined }
  })

  /** The joints that are missing, where they would all be put at once. */
  const missingJoints = tool === 'joint' && opened && size ? restOfSkeleton({ ...skeleton, ...draft.joints }, bodyOf(opened.base.playback, size.exact)) : {}

  // (The stage has them by the time it is asked: it is a child, whose effects run first.)
  const given = useMemo(() => chainsOf(comparing ? saved : draft, rows), [comparing, saved, draft, rows])
  const boned = usePieceBones(tool === 'joint' && opened !== null && showing === 'draft' && drawnOf === opened.base.playback, arms, host, opened?.base.playback, opened?.base.atlasUrl, rows, draft, showing === 'draft' && drawnOf === opened?.base.playback && landed === stagePackage?.manifest, given)
  /** What the bones shown are of: the piece chosen, else the body, else the first piece. */
  const hair = useMemo(() => (tool === 'joint' && opened
    ? HAIR.map(role => ({ target: role, name: copy.hair[role], parts: hairOf(opened.base.playback, role, draft.hair) }))
        .filter(({ parts }) => parts.length > 0)
        .map(each => ({ ...each, hair: true, layers: each.parts.map(part => part.layer), chains: each.parts.flatMap(part => part.chains), changed: each.parts.some(part => part.changed) }))
    : []), [tool, opened, draft.hair, language])
  const hairHeld = hair.find(each => each.target === selected)
  const face = inBones && selected === FACE
  const turns = useMemo(() => (tool === 'joint' && opened ? turnsOf(opened.base.playback) : []), [tool, opened])
  const turnOut = inBones && selected === TURN && turns.length > 0
  const arms3d = useMemo(() => (tool === 'joint' && opened ? drawnArms(opened.base.playback, draft.arms) : []), [tool, opened, draft.arms])
  const armOut = armsOut ? arms3d.find(arm => arm.layer === armUp) ?? arms3d[0] : undefined
  const armAsMade = armOut && drawnArms(opened!.base.playback).find(arm => arm.layer === armOut.layer)
  const anchors = useMemo(() => (tool === 'joint' && opened ? anchorsOf(opened.base.playback, draft.anchors) : {}), [tool, opened, draft.anchors])
  const putAnchors = (put: Partial<Record<Anchor, Point | null>>) => edit(draft => {
    const next = { ...draft.anchors }
    for (const [name, point] of Object.entries(put) as [Anchor, Point | null][]) {
      if (point) next[name] = point
      else delete next[name]
    }
    return { ...draft, anchors: Object.keys(next).length > 0 ? next : undefined }
  })
  const anchorPoints = (names: readonly Anchor[]) => Object.fromEntries(names.flatMap(name => (anchors[name] ? [[name, anchors[name]]] : []))) as Record<string, Point>
  const isAnchor = (name: string): name is Anchor => name in anchors
  const anchorMoved = (name: Anchor, point: Point) => anchorsOf(opened!.base.playback, { ...draft.anchors, [name]: anchorAt(opened!.base.playback, anchors, name, point) })
  const boundPoints: NamedPoints[] = !inBones || turnOut
    ? []
    : armOut
      ? [{
          target: ARMS, name: copy.boundArms, points: armOut.arm, bones: [['shoulder', 'elbow'], ['elbow', 'wrist']],
          put: (name, point) => movedArm(armOut, name as ArmPoint, point), moved: new Set(Object.entries(armOut.arm).filter(([name, at]) => at.some((value, index) => value !== armAsMade?.arm[name as ArmPoint][index])).map(([name]) => name)), called: copy.jointName,
        }]
      : [
          ...(canJoint
            ? [{
                target: BODY, name: copy.boneBody, points: { ...anchorPoints(SPINE), ...skeleton, ...draft.joints } as Record<string, Point>, bones: BONES,
                put: (name: string, point: Point) => ({ ...skeleton, ...draft.joints, ...(isAnchor(name) ? Object.fromEntries(SPINE.map(each => [each, anchorMoved(name, point)[each]!])) : { ...anchorPoints(SPINE), [name]: point }) }) as Record<string, Point>,
                moved: new Set([...Object.keys(draft.joints ?? {}), ...Object.keys(draft.anchors ?? {})]), called: copy.jointName,
              }]
            : []),
          // On the face it would be lost among the rest: shown once it is out.
          ...(face
            ? [{
                target: FACE, name: copy.boundFace, points: anchorPoints(FACE_POINTS), lines: (points: Readonly<Record<string, Point>>) => lidLines(opened.base.playback, points),
                put: (name: string, point: Point) => { const now = anchorMoved(name as Anchor, point); return Object.fromEntries(FACE_POINTS.flatMap(each => (now[each] ? [[each, now[each]]] : []))) as Record<string, Point> },
                moved: new Set(Object.keys(draft.anchors ?? {})), called: copy.jointName,
              }]
            : []),
        ]
  const moveNamed = (name: string, point: Point) => {
    if (armOut) return edit(draft => ({ ...draft, arms: withArm(opened!.base.playback, draft.arms ?? {}, { ...armOut, arm: movedArm(armOut, name as ArmPoint, point) }) }))
    if (isAnchor(name)) return putAnchors({ [name]: anchorAt(opened!.base.playback, anchors, name, point) })
    putJoint(name, point)
  }
  /** The part of her head that is out, turned all the way: among those keyed that way. */
  const turnWays = WAYS.filter(way => turns.some(({ ways }) => ways.includes(way)))
  const turnParts = turns.filter(({ ways }) => ways.includes(turning.way))
  const turnFamily = turnParts.find(({ family }) => family === turning.family)?.family ?? turnParts.find(({ family }) => family === 'face')?.family ?? turnParts[0]?.family ?? ''
  const turnedNow = draft.turns?.[turnKey(turnFamily, turning.way)] ?? AS_FITTED
  const putTurn = (by: Partial<Turned> | null, key?: string) => turnFamily && edit(draft => {
    const next = { ...draft.turns }
    const at = turnKey(turnFamily, turning.way)
    const now = { ...AS_FITTED, ...next[at], ...by }
    if (by === null || (now.x === 0 && now.y === 0 && now.wide === 1 && now.high === 1)) delete next[at]
    else next[at] = now
    return { ...draft, turns: Object.keys(next).length > 0 ? next : undefined }
  }, key && `turn ${turnFamily} ${turning.way} ${key}`)
  const turnBox = useMemo(() => (turnOut && turnFamily ? turnedBox(opened.base.playback, turnFamily, turning.way, turnedNow) : null), [turnOut, opened, turnFamily, turning.way, turnedNow])
  const pickTurned = (clientX: number, clientY: number) => {
    const taken = turnParts.map(({ family }) => family)
    const family = (name: string) => { const layer = opened?.base.playback.layers.find(layer => layer.name === name); return layer ? familyOf(opened!.base.playback, layer) : null }
    const layer = arms.current?.pickPackageLayer(clientX, clientY, layer => taken.includes(family(layer.name) ?? ''))
    const picked = layer && family(layer.name)
    if (picked) setTurning(turning => ({ ...turning, family: picked }))
  }
  const boundTiles = tool === 'joint' && opened
    ? [
        ...(FACE_POINTS.some(name => anchors[name]) ? [{ target: FACE, name: copy.boundFace, icon: 'face' as const, group: 'head' as const, changed: FACE_POINTS.some(name => draft.anchors?.[name]) }] : []),
        ...(turns.length > 0 ? [{ target: TURN, name: copy.boundTurn, icon: 'head' as const, group: 'head' as const, changed: draft.turns !== undefined }] : []),
        ...(arms3d.length > 0 ? [{ target: ARMS, name: copy.boundArms, icon: 'arm' as const, group: 'arms' as const, changed: draft.arms !== undefined }] : []),
      ]
    : []
  const boundOut = boundTiles.find(({ target }) => target === selected)?.target
  const bonesOf = hairHeld || boundOut ? undefined : boned.find(piece => piece.target === selected) ?? (canJoint ? undefined : boned[0])
  const knot = typeof joint === 'string' ? null : joint
  /** Puts chains in layers of a piece, or back as the player has them (null). */
  const putChains = (put: Readonly<Record<string, readonly Chain[] | null>>) => edit(draft => {
    const next = { ...draft.chains }
    for (const [layer, chains] of Object.entries(put)) {
      // With none left she swings it her own way again.
      if (chains?.length) next[layer] = [...chains]
      else delete next[layer]
    }
    return { ...draft, chains: Object.keys(next).length > 0 ? next : undefined }
  })
  /** Puts the first chain in `piece`, which swings by it from now on: also one that was made still. */
  const putFirst = ({ target, row, points, parts }: PieceBonesOf) => edit(draft => {
    const still = draft.changes[target]
    const free = still && isStill(still) ? withChange(draft, target, { ...still, motion: undefined }) : draft
    const added = draft.added?.map(piece => (piece.target === target && isStill(piece) ? { ...piece, motion: motionFor(row, 'flutter') } : piece))
    return { ...free, ...(added ? { added } : {}), chains: { ...draft.chains, [parts[0].layer]: firstChain(row, points) } }
  })
  /** Changes the chains of the layer `at` is in, and holds the joint that gives. */
  const changeBones = (at: Knot | null, how: (chains: readonly Chain[], knot: Knot) => { chains: readonly Chain[], knot: Knot | null } | null) => {
    const found = at && bonesOf && within(bonesOf.parts, at)
    const made = found && how(found.part.chains, found.knot)
    if (!made) return
    putChains({ [found.part.layer]: made.chains })
    setJoint(made.knot && { chain: made.knot.chain + found.start, joint: made.knot.joint })
  }
  /** Binds layers of her hair so, or back as the package has them (null). */
  const putHair = (put: Readonly<Record<string, readonly Chain[] | null>>) => edit(draft => {
    const next = { ...draft.hair }
    for (const [layer, chains] of Object.entries(put)) {
      if (chains) next[layer] = strandsOf(chains)
      else delete next[layer]
    }
    return { ...draft, hair: Object.keys(next).length > 0 ? next : undefined }
  })
  const heldStrand = hairHeld && knot ? within(hairHeld.parts, knot) : null
  const moreHair = heldStrand && addedStrand(heldStrand.part.chains, heldStrand.knot, opened!.base.playback.layers.find(layer => layer.name === heldStrand.part.layer)!)
  const moveHair = (at: Knot, point: Point) => {
    const found = hairHeld && within(hairHeld.parts, at)
    if (found) putHair({ [found.part.layer]: movedStrand(found.part.chains, found.knot, point) })
  }
  const dropHair = heldStrand && heldStrand.part.chains.length > 1
    ? () => { putHair({ [heldStrand.part.layer]: heldStrand.part.chains.filter((_, index) => index !== heldStrand.knot.chain) }); setJoint(null) }
    : undefined
  const growHair = heldStrand && moreHair ? () => { putHair({ [heldStrand.part.layer]: moreHair.chains }); setJoint({ chain: moreHair.knot.chain + heldStrand.start, joint: moreHair.knot.joint }) } : undefined
  const restoreHair = () => { if (hairHeld) putHair(Object.fromEntries(hairHeld.layers.map(layer => [layer, null]))); setJoint(null) }
  const branchKnot = () => { if (bonesOf) changeBones(knot, (chains, knot) => branched(chains, knot, bonesOf.points)) }
  const restoreBones = () => { if (bonesOf) putChains(Object.fromEntries(bonesOf.parts.map(part => [part.layer, null]))); setJoint(null) }
  const restoreJoint = (name: string) => {
    if (isAnchor(name)) return putAnchors({ [name]: null })
    putJoint(name, null)
    if (!skeleton[name]) setJoint(null)
  }
  const cutKnot = () => { if (knot && knot.joint > 0) changeBones(knot, (chains, knot) => ({ chains: shortened(chains, knot), knot: null })) }

  /** The hands held up that can be moved: on the draft, and on what is saved while the draft is the same. */
  const reachable = showing === 'draft' || (showing === 'saved' && !dirty)
  const hands = useMemo(() => bound && reachable ? handsOf(bound.playback, held) : [], [bound, reachable, held])
  const makeSplit = useRef<(() => void) | null>(null)

  const free = busy === null
  useEffect(() => atWork('figure', !free), [free])
  const usable = free && opened?.editable === true
  const drawing = showing === 'draft' && usable && !comparing

  /** What a right click on a piece offers: what its editor has, a press away. */
  const pieceMenu = (target: string): Items => {
    const bones = { name: copy.joint, command: 'joint', disabled: !canBone, run: () => take('joint') } as const
    const row = rows.find(row => row.target === target)
    if (!row) return [bones, LINE, { name: copy.remove, command: 'remove', run: () => dropAdded(target) }]
    const change = draft.changes[target]
    const put = (change: Change | undefined) => edit(draft => withChange(draft, target, change))
    if (change?.removed) return [{ name: copy.restore, command: 'remove', run: () => put({ ...change, removed: false }) }]
    return [
      // A piece of several pictures has them listed beside it.
      row.layers.length === 1 && { name: copy.menuRepaint, run: () => void askToPaint(row, row.layers[0]) },
      !row.arms && { name: copy.brush, command: 'brush', run: () => take('brush') },
      bones,
      LINE,
      change && !row.arms && { name: copy.menuReset, run: () => put(undefined) },
      !row.holdsSkin && { name: copy.remove, command: 'remove', run: () => put({ ...change, removed: true }) },
    ]
  }
  /** What one on the joint held offers. */
  const jointMenu = (): Items => {
    if (typeof joint === 'string') {
      if (armOut || turnOut) return []
      const found = isAnchor(joint) || skeleton[joint] !== undefined
      return [{ name: found ? copy.jointRestore : copy.jointDrop, disabled: draft.joints?.[joint] === undefined && draft.anchors?.[joint as Anchor] === undefined, run: () => restoreJoint(joint) }]
    }
    if (hairHeld) {
      return [
        { name: copy.hairMore, disabled: !growHair, run: () => growHair?.() },
        { name: copy.hairDrop, command: 'remove', disabled: !dropHair, run: () => dropHair?.() },
        LINE,
        { name: copy.hairRestore, disabled: !hairHeld.changed, run: restoreHair },
      ]
    }
    if (!bonesOf || !knot) return []
    const own = bonesOf.chains[knot.chain]
    return [
      { name: copy.boneLonger, disabled: !own || own.length >= MOST_JOINTS, run: () => changeBones(knot, lengthened) },
      { name: copy.boneBranch, disabled: bonesOf.chains.length >= MOST_CHAINS, run: branchKnot },
      { name: copy.boneShorter, command: 'remove', disabled: knot.joint === 0, run: cutKnot },
      LINE,
      { name: copy.boneAutomatic, disabled: !bonesOf.changed, run: restoreBones },
    ]
  }
  /** What one beside everything offers. */
  const stageMenu = (): Items => [
    { name: copy.undo, command: 'undo', disabled: !canUndo, run: undo },
    { name: copy.redo, command: 'redo', disabled: !canRedo, run: redo },
    LINE,
    { name: copy.zoomWhole, command: 'whole', run: () => looks.current?.('whole') },
    opened?.editable && { name: copy.remarks, command: 'remark', run: () => mark(!marking) },
    !still && { name: copy.shake, run: () => { tour.stop(); shake() } },
    LINE,
    opened?.editable && { name: copy.save, command: 'save', disabled: !dirty, run: () => void save() },
    { name: `${copy.exportShort}…`, command: 'export', run: openExport },
  ]
  /** What is pressed on is chosen first; the menu is then of what is there with it chosen. */
  useMenuOf([draft, opened, busy, onScreen, tool, comparing])
  const menus = useRef({ pieceMenu, jointMenu })
  menus.current = { pieceMenu, jointMenu }
  const openPieceMenu = (event: MouseEvent<HTMLElement>, target: string) => {
    // Where it cannot be changed, what there is of the whole figure opens.
    if (!usable || comparing) return
    flushSync(() => choose(target))
    menuAt(event, menus.current.pieceMenu(target), event.currentTarget)
  }

  /** Does what a shortcut stands for; false when it means nothing now. */
  const command = (what: Command, press: KeyboardEvent): boolean => {
    // Held down to compare: nothing is changed unseen.
    if (comparing) return true
    if (what === 'keys') return setSheet('keys'), true
    if (what === 'settings') return onSettings(true), true
    if (what === 'left') return panels.toggleLeft(), true
    if (what === 'right') return panels.toggleRight(), true
    if (what === 'both') return panels.toggleBoth(), true
    if (what === 'closer' || what === 'farther' || what === 'whole') return looks.current?.(what) ?? false
    if (what === 'leave' && listing) return setListing(false), true
    if (what === 'leave' && looked) return setLooked(null), true
    if (what === 'leave' && marking) return mark(false), true
    if (!free) return false
    if (what === 'open') return void openPackage(), true
    if (!opened) return false
    if (what === 'export') return openExport(), true
    if (!opened.editable) return false
    switch (what) {
      case 'remark': return mark(!marking), true
      case 'save':
        if (dirty || Object.keys(reshape.asked).length > 0) void save()
        return true
      case 'try':
        if (showing === 'trial') look('draft')
        else if (dirty || Object.keys(reshape.asked).length > 0) look('trial')
        return true
      case 'undo': return undo(), true
      case 'redo': return redo(), true
      case 'pick': case 'brush': case 'add': case 'joint': return take(what), true
      case 'done':
        if (tool === 'brush') makeSplit.current?.()
        else if (tool !== 'pick') take('pick')
        else return false
        return true
      case 'leave':
        if (tool === 'pick') {
          if (!selected) return false
          setSelected(null)
        } else {
          take('pick')
        }
        return true
      case 'remove':
        if (tool === 'pick' && chosen && !chosen.holdsSkin) {
          const now = draft.changes[chosen.target]
          return edit(draft => withChange(draft, chosen.target, { ...now, removed: !now?.removed })), true
        }
        if (tool === 'pick' && chosenAdded) return dropAdded(chosenAdded.target), true
        if (tool === 'joint' && dropHair) return dropHair(), true
        if (tool === 'joint' && bonesOf && knot && knot.joint > 0) return cutKnot(), true
        return false
      case 'previous': case 'next': {
        const order = listed(rows)
        // The arrows move an added one.
        if (tool !== 'pick' || chosenAdded || order.length === 0) return false
        const index = order.findIndex(row => row.target === selected)
        const next = index < 0 ? (what === 'next' ? 0 : order.length - 1) : Math.min(order.length - 1, Math.max(0, index + (what === 'next' ? 1 : -1)))
        return choose(order[next].target), true
      }
      case 'nudge': {
        const by = nudgeOf(press)
        if (tool !== 'pick' || !chosenAdded || !by) return false
        return nudge(chosenAdded, by), true
      }
      case 'erase':
        if (tool !== 'brush') return false
        return setBrush(brush => ({ ...brush, erase: !brush.erase })), true
      case 'smaller': case 'larger':
        if (tool !== 'brush') return false
        // A tenth at a time, at least one: as even at 60 as at 5.
        return setBrush(({ radius, erase }) => ({ erase, radius: Math.min(RADIUS.max, Math.max(RADIUS.min, what === 'larger' ? Math.max(radius + 1, Math.round(radius * 1.15)) : Math.min(radius - 1, Math.round(radius / 1.15)))) })), true
      default: return false
    }
  }
  useEffect(() => setMarked(null), [opened?.figure.key])
  useShortcuts(command, onScreen && !covered && !settings && !over)
  useEffect(() => onKnown({ figures, site }), [figures, site, onKnown])

  const took = useRef<Given | null>(null)
  useEffect(() => {
    if (!handed || took.current === handed || !free) return
    took.current = handed
    void openFrom(handed.path)
  }, [handed, free])

  const onDropped = useRef<(dropped: Dropped) => void>(() => {})
  onDropped.current = dropped => {
    if (!onScreen) return
    const [path] = dropped.kind === 'away' ? [] : dropped.paths
    const kind = path === undefined ? null : dropKind(path)
    const takes = free && !settings && !over && kind !== null
    const picture = kind === 'picture' && opened?.editable
    setDropping(dropped.kind === 'over' && takes ? (kind === 'package' ? copy.drop : kind === 'character' ? copy.livliv.drop : kind === 'film' ? copy.dropFilmsOnly : picture ? copy.dropAdd : copy.dropNeedsFigure) : null)
    if (dropped.kind !== 'drop' || !takes || path === undefined) return
    if (kind === 'package') return void openFrom(path)
    if (kind === 'character') return setConverting({ path })
    if (kind === 'film') return say(copy.dropFilmsOnly)
    if (picture) void addPicture(path)
    else say(copy.dropNeedsFigure)
  }
  useEffect(() => host.onDropped(dropped => onDropped.current(dropped)), [host])

  /** What is looked over: the trial while it is shown, else the version. */
  const examined = opened && (showing === 'trial' && trial ? trial : opened.shown)
  const additions = useAddedPreview(host, draft.added, fail)
  const savedAdditions = useAddedPreview(host, saved.added, fail)
  // How she was saved is shown on the package she is changed on: taking the saved one in takes seconds.
  const [seen, seenAdditions] = comparing ? [saved, savedAdditions] : [draft, additions]
  const preview = useMemo(() => (showing === 'draft' && !comparesSaved ? { ...previewFrom(seen, rows, null, sleeves), added: seenAdditions } : null), [seen, rows, showing, comparesSaved, seenAdditions, sleeves])
  const pickable = useCallback((layer: string) => rowOfLayer(rows, layer) !== undefined, [rows])
  const chosenLayers = useMemo(() => chosen ? shownLayers(chosen) : undefined, [chosen])
  const chosenLook = useLook(opened?.base.playback, opened?.base.atlasUrl, chosenLayers)

  // The head is held straight while a tool draws on the figure: what it draws is on the package's canvas, which is the figure at rest.
  const still = (tool === 'brush' || tool === 'joint') && showing === 'draft'
  /** How she is held for the bones that are out: her head turned, her eyes half shut, an arm up. */
  const [upGesture, upSide] = [armOut?.gesture, armOut?.side]
  const forBones = useMemo((): Held => {
    if (turnOut) return { ...AT_REST, headYaw: turning.way === 'plus' ? 1 : turning.way === 'minus' ? -1 : 0, headPitch: turning.way === 'up' ? 1 : turning.way === 'down' ? -1 : 0 }
    if (face && faceLook === 'half') return { ...AT_REST, lids: 0.5 }
    if (face && faceLook === 'open') return { ...AT_REST, mouth: 'a' }
    return upGesture ? { ...AT_REST, gesture: upGesture as Held['gesture'], hand: upSide! } : AT_REST
  }, [turnOut, turning.way, face, faceLook, upGesture, upSide])
  /** At rest under the light she is in: what the tools that draw on her have her held as. */
  const resting = useMemo((): Held => ({ ...AT_REST, light: held.light }), [held.light])
  /** How she is held in what is seen now. */
  const heldNow = still ? { ...forBones, light: held.light } : held
  /** Where the places marked on her are kept, while more are. */
  const remarking = marking && opened?.editable && !comparing ? ofFigure(opened.figure.key) : null
  /** What a place marked on her is of. */
  const markOf = (box: DOMRect): Seen => {
    try {
      const pieces = thereIn((x, y) => {
        const there = seenAt.current?.(box.left + x * box.width, box.top + y * box.height)
        return !there ? null : 'added' in there ? there.added : rowOfLayer(rows, there.layer)?.target ?? null
      })
      return { held: heldNow, pieces }
    } catch {
      // The picture shows it without.
      return { held: heldNow }
    }
  }
  /** Chooses one, with her held as she was when it was made. */
  const goToMark = ({ id, area, held: asked = AT_REST }: Remark) => {
    const was = heldWith(asked, gestures)
    tour.stop()
    // Looked at nearer, it may be past the stage's edge.
    const [stage, picture] = ['.stage', '.figure-canvas'].map(part => document.querySelector(`.studio:not([inert]) ${part}`)?.getBoundingClientRect())
    if (stage && picture) {
      const [x, y] = [picture.left + (area.x + area.w / 2) * picture.width, picture.top + (area.y + area.h / 2) * picture.height]
      if (x < stage.left || x > stage.right || y < stage.top || y > stage.bottom) looks.current?.('whole')
    }
    if (!heldAlike(was, heldNow)) {
      if (still) take('pick')
      setHeld(was)
    }
    setMarked(marked === id ? null : id)
  }
  const posed = !still && isPosed(held)
  /** Something is painted, put or marked on her: she does not sway, breathe or blink by herself, nor the wind blow, or it would not be where she is seen. */
  const quiet = still || remarking !== null
  const playbackHeld = opened?.base.playback
  const poseOf = useCallback((held: Held) => ({ ...(still || !playbackHeld ? driverOf(still ? forBones : held) : followed(playbackHeld, driverOf(held, facesOf(playbackHeld)))), ...(quiet ? { idleSway: false, breathing: false, autoBlink: false, hairWind: false } : {}) }), [still, playbackHeld, quiet, forBones])
  const pose = useMemo(() => poseOf(held), [poseOf, held])
  /** She goes on moving in a face that lives, unless something is done on her. */
  const living = useMemo(() => (quiet || !playbackHeld || !goesOn(held) ? null : { face: held.face, at: (seconds: number) => followed(playbackHeld, driverOf(held, facesOf(playbackHeld), seconds)) }), [quiet, held, playbackHeld])
  /** Gone through one after another, or held for a tool, she is in each face at once. */
  const worn = useMemo(() => ({ face: held.face, again, way: quiet || tour.at !== null ? null : faceWay, plain: poseOf({ ...held, face: 'rest' }) }), [held, again, faceWay, quiet, tour.at, poseOf])
  /** That hand, held still where it is drawn: it waves. */
  const upStill = useMemo(() => (upGesture && opened ? handsOf(opened.base.playback, { gesture: upGesture as Held['gesture'], hand: upSide! }).map(hand => ({ hand, by: NO_REACH })) : NONE_UP), [upGesture, upSide, opened])
  /** Whether the hands up are held still, for a place to be marked or the added piece chosen to be put on them: they wave. Not as she goes through her gestures. */
  const steady = (remarking !== null || (tool === 'pick' && chosenAdded !== null && showing === 'draft' && opened?.editable === true)) && tour.at === null
  /** Those up that cannot be moved now (on a trial): only held still. */
  const waving = steady && !reachable && stagePackage ? handsOf(stagePackage.playback, held) : []
  const reaching = still ? upStill : reachable ? hands.flatMap(hand => {
    const kept = seen.reaches?.[hand.key]
    const reach = dragged?.key === hand.key ? { ...NO_REACH, ...kept, ...dragged.reach } : kept
    // The package on the stage may hold the hand off itself: only what is more than that is asked of it.
    const by = stagePackage && between(heldOff(stagePackage.playback, hand.key), reach)
    return by ? [{ hand, by }] : steady ? [{ hand, by: NO_REACH }] : []
  }) : waving.map(hand => ({ hand, by: NO_REACH }))
  const light = useMemo(() => lightOf(held), [held])
  const untried = dirty && showing !== 'trial' ? needingTrial(draft, cut) : []
  // Nothing changed is left and no tool is out: she is shown as she was saved, with what the draft cannot show of it.
  // Not at once, as a slider dragged back over where it was is about to change her again.
  const clean = opened?.editable === true && showing === 'draft' && free && !dirty && Object.keys(reshape.asked).length === 0 && tool === 'pick' && !chosenAdded && needingTrial(saved, cut).length > 0
  useEffect(() => {
    if (!clean) return
    const rested = setTimeout(() => setShowing('saved'), CLEAN_MS)
    return () => clearTimeout(rested)
  }, [clean, draft])
  /** The hands to take hold of: those up, while nothing goes through her gestures, no tool is on her and no added piece is being put. */
  const grips = usable && tool === 'pick' && !chosenAdded && tour.at === null ? hands : []
  // A hand let go of as its point went (a tool taken out, a save) is where the draft has it.
  const noGrips = grips.length === 0
  useEffect(() => { if (noGrips) setDragged(null) }, [noGrips])
  const unseen = opened && chosenAdded && tour.at === null ? outOfSight(opened.base.playback, held, chosenAdded, size.exact.height) : null
  /** What the hand chosen to change does, and the hand itself where it can be moved. */
  const side = chosen?.arms ? chosen.side as 'L' | 'R' : null
  const gesture = side && (held.hand === 'both' || held.hand === side) ? held.gesture : 'rest'
  const chosenHand = opened && side ? handsOf(opened.base.playback, held).find(hand => hand.side === side) : undefined

  /** The arm chosen that hangs: its bones are where the portrait has them, so only while the head is straight. */
  const hangingArm = usable && tool === 'pick' && tour.at === null && gesture === 'rest' && !isHeadMoved(held) ? side : null

  /** Where the chosen piece is as she rests, so only while the head is straight. */
  const marker = posed || !usable || showing === 'trial'
    ? null
    : tool === 'pick' && chosen && chosenLook && !draft.changes[chosen.target]?.removed
      ? { box: chosenLook.box, layers: chosenLayers!, label: rowName(chosen), dashed: false }
      : tool === 'pick' && drawing && chosenAdded && chosenAdded.width > 0
        ? { box: { x: chosenAdded.x, y: chosenAdded.y, w: chosenAdded.width, h: chosenAdded.height }, layers: [chosenAdded.target], label: copy.dragHere, dashed: true }
        : null

  /** Where the chosen moving piece hangs from, to drag on the figure; none when it does not swing, or swings by bones, held at their first joint. */
  const hanging = ((): { at: Motion['anchor'], layers: readonly string[], put: (anchor: Motion['anchor']) => void } | null => {
    if (posed || !usable || showing !== 'draft') return null
    const swings = (motion: Motion | null | undefined): motion is Motion => motion != null && motion.motion !== 'rigid'
    if (tool === 'pick' && chosen && !chosen.mixedParts && !draft.changes[chosen.target]?.removed) {
      const change = draft.changes[chosen.target]
      const motion = change?.motion !== undefined ? change.motion : chosen.motion
      if (!swings(motion) || (chosen.swinging ?? chosen.layers).every(layer => given[layer] || chosen.boned?.includes(layer))) return null
      return { at: motion.anchor, layers: chosenLayers!, put: anchor => edit(draft => withChange(draft, chosen.target, { ...draft.changes[chosen.target], motion: { ...motion, anchor } })) }
    }
    if (tool === 'pick' && drawing && chosenAdded && swings(chosenAdded.motion) && !given[chosenAdded.target]) {
      const { target, motion } = chosenAdded
      return { at: motion.anchor, layers: [target], put: anchor => setAdded(added => added.map(piece => (piece.target === target ? { ...piece, motion: { ...motion, anchor } } : piece))) }
    }
    return null
  })()

  const references = opened
    ? [
        ...rows.filter(row => !row.arms && !isHair(row) && row !== chosen).map(row => ({ target: row.target, name: rowName(row) })),
        ...bodyReferences(opened.base.playback).map(name => ({ target: name, name: copy.hair[name] ?? name })),
      ]
    : []

  /** Everything that can be changed of the piece chosen. */
  const editor = () => {
    if (!opened) return null
    const { base: { playback, atlasUrl } } = opened
    if (chosen && side) {
      return (
        <ArmEditor
          key={chosen.target}
          host={host}
          playback={playback}
          atlasUrl={atlasUrl}
          row={{ ...chosen, side }}
          change={draft.changes[chosen.target]}
          gestures={gestures}
          gesture={gesture}
          hand={chosenHand}
          boneless={canJoint && hangingBones({ ...skeleton, ...draft.joints }, side).length < 2}
          reaches={draft.reaches}
          redraw={{ take: takeOut, put: putBack, putAll: putAllBack, paint: askToPaint }}
          // Both up, both change, where both can; otherwise the one chosen.
          onGesture={gesture => hold({ ...held, gesture, hand: held.gesture !== 'rest' && held.hand === 'both' && canGesture(gestures, gesture, 'both') ? 'both' : side })}
          onBend={(hand, bend) => edit(draft => ({ ...draft, reaches: withReach(draft.reaches, hand.key, bentBy(hand, bend)) }), `bend ${hand.key} ${Object.keys(bend)}`)}
          onPutBack={hand => edit(draft => ({ ...draft, reaches: withReach(draft.reaches, hand.key, undefined) }))}
          onJoints={() => take('joint')}
          onChange={change => edit(draft => withChange(draft, chosen.target, change))}
        />
      )
    }
    if (chosen) {
      return (
        <PieceEditor
          key={chosen.target}
          host={host}
          playback={playback}
          atlasUrl={atlasUrl}
          row={chosen}
          change={draft.changes[chosen.target]}
          references={references}
          redraw={{ take: takeOut, put: putBack, putAll: putAllBack, paint: askToPaint }}
          onSplit={() => take('brush')}
          onChange={(change, key) => edit(draft => withChange(draft, chosen.target, change), key && `${chosen.target} ${key}`)}
        />
      )
    }
    if (!chosenAdded) return null
    const { target } = chosenAdded
    return (
      <AddedEditor
        key={added.indexOf(chosenAdded)}
        piece={chosenAdded}
        playback={playback}
        others={added.filter(piece => piece !== chosenAdded)}
        references={references.filter(({ target }) => !rows.find(row => row.target === target)?.split)}
        asked={reshape.asked[target]?.shape ?? chosenAdded.asks?.shape}
        unseen={unseen}
        onRaise={() => { const up = raisedFor(playback, chosenAdded.mount); if (up) hold({ ...held, ...up }) }}
        onChange={(next, key) => {
          // Put on a hand held up, or taken off it, it stays where and as it is seen.
          putPiece(target, wornAs(arms.current, chosenAdded, next, reshape.asked[target]?.shape), key && `${target} ${key}`)
          setSelected(next.target)
        }}
        onShape={(shape, key) => reshape.ask(target, shape, key)}
        onDrop={() => dropAdded(target)}
        onError={fail}
      />
    )
  }
  const version = opened ? versionName(opened.figure, shownIndex(opened.figure)) : ''
  const name = shownFigure ? nameOf(shownFigure) : ''
  const inTool = tool === 'brush' || tool === 'add' || tool === 'joint'

  const link: SiteLink = {
    address: site.state === 'none' ? null : site.state === 'there' ? site.shown.url : site.address,
    problem: site.state === 'failed' ? siteError(site.why) ?? site.why : null,
    connect: async code => {
      try {
        const shown = await host.siteConnect(code)
        seeSite({ state: 'there', shown })
        // One of another site's cannot be saved any more.
        if (opened?.figure.site && !opened.figure.key.startsWith(`site:${shown.url}:`)) putAway()
        return null
      } catch (error) {
        return siteError(saidBy(error)) ?? copy.failed(saidBy(error))
      }
    },
    disconnect: async () => {
      try {
        const told = await host.siteDisconnect()
        seeSite({ state: 'none' })
        if (opened?.figure.site) putAway()
        return told ? null : copy.siteUntold
      } catch (error) {
        console.error(error)
        return copy.failed(saidBy(error))
      }
    },
  }

  const image: ImageLink = (() => {
    const during = async (work: () => Promise<ImageChosen | null>) => {
      try {
        setPainter(await work())
        return null
      } catch (error) {
        return imageError(saidBy(error)) ?? copy.failed(saidBy(error))
      }
    }
    return {
      chosen: painter,
      connect: (chosen, key) => during(() => host.imageServiceConnect(chosen, key)),
      model: model => during(() => host.imageServiceModel(model)),
      disconnect: () => during(async () => {
        await host.imageServiceDisconnect()
        return null
      }),
    }
  })()

  return (
    <>
    <div className={`studio${panels.left ? '' : ' no-left'}${panels.right ? '' : ' no-right'}`} inert={!onScreen}>
      <header className="top" data-tauri-drag-region>
        <div data-tauri-drag-region>
          <IconButton icon="left" name={copy.foldLeft} command="left" pressed={panels.left} tipAt="start" onClick={panels.toggleLeft} />
          {switcher}
          {shownFigure && <h1 data-tauri-drag-region>{name}</h1>}
          {opened && <span className="hint" data-tauri-drag-region>{version}</span>}
          {dirty && <span className="unsaved" data-tauri-drag-region>{copy.unsaved}</span>}
        </div>
        <div data-tauri-drag-region>
          {agents}
          {opened && (
            <>
              {opened.editable && (
                <>
                  <IconButton icon="undo" name={copy.undo} command="undo" disabled={!free || !canUndo} onClick={undo} />
                  <IconButton icon="redo" name={copy.redo} command="redo" disabled={!free || !canRedo} onClick={redo} />
                  {dirty && <HoldButton tip={copy.compareTip} disabled={!free || showing !== 'draft'} held={comparing} onHold={setComparing}>{copy.compare}</HoldButton>}
                  {dirty && <Button quiet tip={copy.discardTip} disabled={!free} onClick={discard}>{copy.discard}</Button>}
                </>
              )}
              <Button quiet tip={copy.healthTip} disabled={!free} onClick={() => setSheet('health')}>{copy.health}</Button>
              <Button tip={copy.exportTip} command="export" disabled={!free} onClick={openExport}>{copy.exportShort}</Button>
              {opened.editable && (
                <Button main={dirty && !inTool} tip={opened.figure.site ? copy.saveToSiteTip : copy.saveTip} command="save" busy={busy === 'saving'} disabled={!free || !dirty} onClick={() => void save()}>
                  {busy === 'saving' ? copy.saving : opened.figure.site ? copy.saveToSite : dirty ? copy.saveAs(opened.figure.versions.length + 1) : copy.save}
                </Button>
              )}
            </>
          )}
          <IconButton icon="settings" name={copy.settings} command="settings" onClick={() => onSettings(true)} />
          <IconButton icon="right" name={copy.foldRight} command="right" pressed={panels.right} onClick={panels.toggleRight} />
        </div>
      </header>

      {panels.left && (
        <Library
          figures={figures}
          site={site}
          opened={shownFigure}
          hasDraft={unsavedOn}
          busy={!free}
          onOpen={openPackage}
          onOpenFolder={openFolder}
          onConvert={() => setConverting({ path: null })}
          onShow={figure => { if (figure.site || figure.key !== opened?.figure.key) void openFigure(figure) }}
          onRename={(figure, name) => void rename(figure, name)}
          onAside={(figure, aside) => void setAside(figure, aside)}
          onRemove={setRemoving}
          onSite={() => onSettings(true)}
          onRefresh={() => void run('working', lookAtSite)}
        />
      )}

      {!opened || !stagePackage
        ? <Start any={here.length > 0 || (site.state === 'there' && site.shown.figures.length > 0)} listed={panels.left} busy={!free} onList={panels.toggleLeft} onOpen={openPackage} onConvert={() => setConverting({ path: null })} />
        : (
            <main className="stage" onContextMenu={event => menuAt(event, free && !comparing ? stageMenu() : [], event.currentTarget)}>
              <FigureStage
                key={`${opened.figure.key} ${anew}`}
                manifest={stagePackage.manifest}
                atlasUrl={stagePackage.atlasUrl}
                preview={preview}
                pose={pose}
                living={living}
                says={!still && (held.mouth !== 'rest' || (held.talks === true && !quiet))}
                reaching={reaching}
                light={light}
                doing={doing}
                worn={worn}
                follows={held.follows === true && !quiet}
                shakes={shakes}
                arms={arms}
                looks={looks}
                seenAt={seenAt}
                pickable={pickable}
                stands={'groundY' in bodyOf(opened.base.playback, size.exact)}
                onPick={tool === 'pick' ? layer => { const row = layer === null ? undefined : rowOfLayer(rows, layer); if (row) choose(row.target); else setSelected(null) } : undefined}
                onMenu={tool === 'pick' ? (event, on) => { const target = 'added' in on ? on.added : rowOfLayer(rows, on.layer)?.target; if (target) openPieceMenu(event, target) } : undefined}
                onPickAddition={target => {
                  takeHold(target)
                  if (!free) return
                  if (tool !== 'pick') take('pick')
                  choose(target)
                }}
                onMoveAddition={drawing ? dragTo : undefined}
                onError={fail}
                onLost={() => {
                  setLanded(null)
                  setAnew(times => times + 1)
                }}
                onShown={canvas => {
                  setLanded(stagePackage.manifest)
                  setDrawnOf(showing === 'draft' && !comparesSaved ? opened.base.playback : stagePackage.playback)
                  // As it was saved: not a draft on it, nor a trial.
                  const id = opened.shown.id
                  try {
                    if (showing === 'saved' && isAtRest(held) && !portraitOf(id) && keepPortrait(id, canvas)) setPortraits(count => count + 1)
                  } catch {
                    // No portrait: its place stays empty.
                  }
                }}
                marks={onScreen && !comparing && (marker || hanging || hangingArm || grips.length > 0) && (
                  <>
                    {marker && <Marker size={size.exact} stage={arms} {...marker} />}
                    {hanging && <AnchorMark key={selected} size={size.exact} stage={arms} layers={hanging.layers} at={hanging.at} onMove={hanging.put} />}
                    {hangingArm && <HangingArm size={size.exact} stage={arms} layers={chosenLayers ?? []} joints={{ ...skeleton, ...draft.joints }} side={hangingArm} />}
                    {grips.map(hand => (
                      <ArmBones
                        key={hand.key}
                        size={size.exact}
                        arms={arms}
                        hand={hand}
                        reach={draft.reaches?.[hand.key]}
                        holds={stagePackage ? heldOff(stagePackage.playback, hand.key) : undefined}
                        faint={side !== null && side !== hand.side}
                        onTake={() => { const row = rows.find(row => row.arms && row.side === hand.side); if (row) setSelected(row.target) }}
                        onDrag={reach => setDragged(reach && { key: hand.key, reach })}
                        onMove={reach => edit(draft => ({ ...draft, reaches: withReach(draft.reaches, hand.key, reach) }))}
                      />
                    ))}
                  </>
                )}
                overlayStays={remarking !== null}
                overlay={remarking
                  ? <RemarksOverlay about={remarking} seen={({ held: was = AT_REST }) => heldAlike(heldWith(was, gestures), heldNow)} chosen={marked} onChoose={setMarked} onBegin={tour.stop} onBox={markOf} />
                  : tool === 'brush' && drawing
                  ? <BrushOverlay size={size} tool={brush} strokes={strokes.present} onStroke={stroke => setStrokes(history => changed(history, [...history.present, stroke]))} />
                  : turnOut && drawing
                    ? <TurnOverlay size={size.exact} box={turnBox} name={copy.turnName(turnFamily)} by={turnedNow} onPick={pickTurned} onChange={({ wide, high, ...by }) => putTurn(turnBox && wide !== undefined && high !== undefined ? stretched(opened!.base.playback, turnFamily, turning.way, turnedNow, turnBox, { wide, high }) : by)} />
                    : tool === 'joint' && drawing
                    ? (
                        <BonesOverlay
                          size={size.exact}
                          named={boundPoints}
                          parts={boundOut ? [] : [...hair, ...boned]}
                          chosen={boundOut ?? hairHeld?.target ?? bonesOf?.target ?? BODY}
                          held={joint}
                          onChoose={chooseBones}
                          onHold={setJoint}
                          onMenu={(event, joint) => {
                            flushSync(() => setJoint(joint))
                            menuAt(event, menus.current.jointMenu(), event.currentTarget)
                          }}
                          onMove={(joint, point) => (typeof joint === 'string' ? moveNamed(joint, point) : hairHeld ? moveHair(joint, point) : changeBones(joint, (chains, knot) => ({ chains: movedKnot(chains, knot, point), knot })))}
                          onAdd={knot => changeBones(knot, lengthened)}
                        />
                      )
                    : undefined}
              />
              {remarking && <RemarksBar about={remarking} chosen={marked} onChoose={goToMark} onLeave={() => mark(false)} onConnect={onConnect} />}
              <div className="stage-foot">
                <LookBar lightOnly={still} quiet={quiet} held={held} gestures={gestures} looks={faceLooks} stops={stops} touring={tour.at} open={looked} onOpen={setLooked} onHold={still ? setHeld : hold} lifts={lifts} controls={controls} driver={pose} way={faceWay} onWay={next => { setFaceWay(next); setAgain(times => times + 1) }} onDo={move => { tour.stop(); setDoing({ move }) }} onShake={() => { tour.stop(); shake() }} onTour={() => { setLooked(null); tour.start() }} onStop={tour.stop} />
                <VersionList
                  host={host}
                  figure={shownFigure!}
                  base={opened.made.id}
                  rows={pieces}
                  saved={saved}
                  draft={draft}
                  dirty={dirty}
                  busy={!free}
                  open={listing}
                  onOpen={setListing}
                  onUse={id => void wear(id)}
                  onCompare={(a, b) => {
                    tour.stop()
                    setCompared([a, b])
                  }}
                  beside={opened.editable && <RemarksOpener about={ofFigure(opened.figure.key)} open={marking} onOpen={() => mark(!marking)} />}
                />
              </div>
            </main>
          )}

      {panels.left && <PanelEdge side="left" />}
      {panels.right && <PanelEdge side="right" />}
      {panels.right && !opened && <Guide />}
      {panels.right && opened && (
        <aside className="panel" aria-label={copy[tool]} inert={!free} onPointerDownCapture={() => { if (tour.at !== null) tour.stop() }}>
          {opened.editable && <ToolTabs tool={tool} unavailable={canBone ? {} : { joint: copy.jointsNone }} onTool={take} />}
          {!opened.editable
            ? <div className="panel-body alone"><p className="hint">{copy.editedElsewhere}</p></div>
            : tool === 'pick'
              ? (
                  <PickPanel
                    host={host}
                    playback={opened.base.playback}
                    atlasUrl={opened.base.atlasUrl}
                    rows={rows}
                    draft={draft}
                    chosen={selected}
                    canJoint={canJoint}
                    onChoose={choose}
                    onMenu={openPieceMenu}
                    onSize={sizeKnown}
                    onClearUnmatched={() => edit(draft => ({ ...draft, unmatched: [] }))}
                    onTool={take}
                  >
                    {editor()}
                  </PickPanel>
                )
              : tool === 'brush'
                ? (
                    <BrushPanel
                      key={`${opened.figure.key} ${opened.made.id}`}
                      host={host}
                      playback={opened.base.playback}
                      atlasUrl={opened.base.atlasUrl}
                      rows={rows}
                      hidden={rows.flatMap(row => (draft.changes[row.target]?.removed ? row.layers : []))}
                      assigned={draft.assigned ?? []}
                      taken={[...added, ...(draft.assigned ?? [])]}
                      strokes={strokes.present}
                      tool={brush}
                      make={makeSplit}
                      onTool={setBrush}
                      onMade={assigned => {
                        edit(draft => ({ ...draft, assigned: [...(draft.assigned ?? []), assigned] }))
                        setStrokes(startOf([]))
                        setBrush(brush => ({ ...brush, erase: false }))
                      }}
                      onClear={() => {
                        setStrokes(history => changed(history, []))
                        setBrush(brush => ({ ...brush, erase: false }))
                      }}
                      onCancel={() => {
                        setStrokes(startOf([]))
                        setBrush(brush => ({ ...brush, erase: false }))
                        take('pick')
                      }}
                      onDrop={index => edit(draft => {
                        const left = (draft.assigned ?? []).filter((_, other) => other !== index)
                        return { ...draft, assigned: left.length > 0 ? left : undefined }
                      })}
                      onBusy={working => setBusy(working ? 'splitting' : null)}
                      onError={fail}
                    />
                  )
                : tool === 'add'
                  ? (
                      <AddPanel
                        key={`${opened.figure.key} ${opened.made.id}`}
                        host={host}
                        // The site's has itself to take from, as one opened here has.
                        figures={opened.figure.site ? [...here, opened.figure] : here}
                        figure={opened.figure}
                        onto={opened.base.playback}
                        onTake={takeFrom}
                        onPicture={pickPicture}
                        onError={fail}
                      />
                    )
                  : (
                      <BonePanel
                        host={host}
                        playback={opened.base.playback}
                        atlasUrl={opened.base.atlasUrl}
                        body={canJoint}
                        bound={boundTiles}
                        hair={hair}
                        pieces={boned}
                        chosen={boundOut ?? hairHeld?.target ?? bonesOf?.target ?? BODY}
                        onChoose={chooseBones}
                        onDone={() => take('pick')}
                      >
                        {boundOut === FACE
                          ? (
                              <FaceBones
                                look={faceLook}
                                held={typeof joint === 'string' ? joint : null}
                                moved={typeof joint === 'string' && draft.anchors?.[joint as Anchor] !== undefined}
                                changed={FACE_POINTS.some(name => draft.anchors?.[name])}
                                onLook={setFaceLook}
                                onRestore={() => { if (typeof joint === 'string') putAnchors({ [joint]: null }) }}
                                onRestoreAll={() => putAnchors(Object.fromEntries(FACE_POINTS.map(name => [name, null])))}
                              />
                            )
                          : boundOut === TURN
                          ? (
                              <TurnBones
                                way={turning.way}
                                family={turnFamily}
                                families={turnParts.map(({ family }) => ({ family, changed: draft.turns?.[turnKey(family, turning.way)] !== undefined }))}
                                by={turnedNow}
                                most={Math.round(size.exact.width / 10)}
                                ways={turnWays}
                                changedWays={new Set(WAYS.filter(way => Object.keys(draft.turns ?? {}).some(key => key.endsWith(` ${way}`))))}
                                onWay={way => setTurning(turning => ({ ...turning, way }))}
                                onFamily={family => setTurning(turning => ({ ...turning, family }))}
                                onChange={putTurn}
                                onRestore={turnedNow === AS_FITTED ? undefined : () => putTurn(null)}
                              />
                            )
                          : armOut
                          ? (
                              <ArmBound
                                side={armOut.side}
                                gesture={armOut.gesture}
                                arms={arms3d.map(({ side, gesture, layer }) => ({ side, gesture, changed: draft.arms?.[layer] !== undefined }))}
                                held={typeof joint === 'string' ? joint : null}
                                moved={draft.arms?.[armOut.layer] !== undefined}
                                onPick={(side, gesture) => { setArmUp(arms3d.find(arm => arm.side === side && arm.gesture === gesture)?.layer ?? null); setJoint(null) }}
                                onRestore={() => { edit(draft => { const left = withoutArm(opened.base.playback, draft.arms ?? {}, armOut.layer); return { ...draft, arms: Object.keys(left).length > 0 ? left : undefined } }); setJoint(null) }}
                              />
                            )
                          : hairHeld
                          ? (
                              <HairBones
                                name={hairHeld.name}
                                strands={hairHeld.chains.length}
                                held={knot}
                                changed={hairHeld.changed}
                                onMore={growHair}
                                onDrop={dropHair}
                                onRestore={restoreHair}
                                onShake={shake}
                              />
                            )
                          : bonesOf
                          ? (
                              <PieceBones
                                name={bonesOf.name}
                                chains={bonesOf.chains}
                                held={knot}
                                changed={bonesOf.changed}
                                none={bonesOf.none}
                                onSplit={() => take('brush')}
                                onFirst={bonesOf.points.length > 0 ? () => putFirst(bonesOf) : undefined}
                                onLonger={() => changeBones(knot, lengthened)}
                                onBranch={branchKnot}
                                onShorter={cutKnot}
                                onRestore={restoreBones}
                              />
                            )
                          : (
                              <BodyBones
                                held={typeof joint === 'string' ? joint : null}
                                found={typeof joint === 'string' && (isAnchor(joint) || skeleton[joint] !== undefined)}
                                moved={typeof joint === 'string' && (draft.joints?.[joint] !== undefined || draft.anchors?.[joint as Anchor] !== undefined)}
                                any={Object.keys({ ...skeleton, ...draft.joints }).length > 0}
                                onPlaceAll={Object.keys(missingJoints).length > 0 ? () => edit(draft => ({ ...draft, joints: { ...draft.joints, ...missingJoints } })) : undefined}
                                onShake={shake}
                                onRestore={() => { if (typeof joint === 'string') restoreJoint(joint) }}
                              />
                            )}
                      </BonePanel>
                    )}
          {showing === 'trial' && (
            <div className="untried">
              <span>{copy.inTrial}</span>
              <Button onClick={() => look('draft')}>{copy.toDraft}</Button>
            </div>
          )}
          {untried.length > 0 && (
            <div className="untried">
              <span>{copy.untried(untried)}</span>
              <Button busy={busy === 'trying'} onClick={() => look('trial')}>{copy.showTrial}</Button>
            </div>
          )}
        </aside>
      )}

      <Messages messages={messages} shown={onScreen} onGone={gone => setMessages(messages => messages.filter(message => message !== gone))}>
        {showing === 'trial' && !panels.right && (
          <div className="float message">
            <span>{copy.inTrial}</span>
            <Button quiet onClick={() => look('draft')}>{copy.toDraft}</Button>
          </div>
        )}
      </Messages>
      {dropping !== null && <div className="dropping">{dropping}</div>}
      {sheet === 'keys' && <ShortcutsSheet onClose={() => setSheet(null)} />}
      {sheet === 'health' && examined && opened && (
        <HealthSheet
          name={name}
          playback={examined.playback}
          atlasUrl={examined.atlasUrl}
          skipped={leftOut[examined.id] ?? []}
          looking={examined === trial ? copy.healthTrial : dirty ? copy.healthUnsaved(version, keyCaps('try', mac).join(mac ? '' : '+')) : version}
          stage={() => arms.current}
          draft={showing === 'draft' && !comparesSaved && (dirty || opened.base.id !== opened.shown.id)}
          onClose={() => setSheet(null)}
        />
      )}
      {compared && opened && (
        <CompareSheet
          host={host}
          figure={shownFigure!}
          held={still ? resting : held}
          base={opened.made.id}
          rows={pieces}
          dirty={dirty}
          first={compared}
          made={async () => ({ id: (await madeNow()).id, draft: latest.current })}
          onError={error => siteError(saidBy(error)) ?? copy.failed(saidBy(error))}
          onClose={() => setCompared(null)}
        />
      )}
      {converting && (
        <ConvertSheet
          host={host}
          path={converting.path}
          onMade={async () => setFigures(await host.figures())}
          onOpen={figure => {
            setConverting(null)
            void openFigure(figure)
          }}
          onClose={() => setConverting(null)}
        />
      )}
      {removing && (
        <RemoveSheet
          figure={removing}
          dirty={unsavedOn(removing)}
          onRemove={() => {
            setRemoving(null)
            void remove(removing)
          }}
          onClose={() => setRemoving(null)}
        />
      )}
      {question?.asked.what === 'remove' && (
        <RemoveSheet
          who={question.who}
          figure={question.asked.figure}
          dirty={unsavedOn(question.asked.figure)}
          onRemove={() => void answer('yes', async () => {
            const { figure } = question.asked as { figure: Figure }
            if (!await remove(figure)) return false
            await arrived(now => now?.figure.key !== figure.key)
            return true
          })}
          onClose={() => void answer('no')}
        />
      )}
      {question && opened && (question.asked.what === 'save-to-site' || question.asked.what === 'use-on-site') && (
        <AskSheet
          who={question.who}
          title={question.asked.what === 'use-on-site' ? copy.askUse : copy.saveToSite}
          how={question.asked.what === 'use-on-site' ? copy.askUseHow(nameOf(opened.figure), opened.figure.versions.indexOf(question.asked.version) + 1) : copy.askSaveHow(nameOf(opened.figure))}
          go={question.asked.what === 'use-on-site' ? copy.askUseGo : copy.saveToSite}
          onGo={() => void answer('yes', async () => {
            const { asked } = question
            const id = asked.what !== 'use-on-site' ? (await save())?.shown.id : await wear(asked.version) ? asked.version : undefined
            if (id === undefined) return false
            // The AI is told of her as she is now.
            await arrived(now => now?.shown.id === id)
            return true
          })}
          onClose={() => void answer('no')}
        />
      )}
      {/* Not from behind the other workspace: it would hold the window unseen. */}
      {painted && opened && onScreen && (
        <RepaintSheet
          host={host}
          name={layerName(painted.row, painted.layer)}
          layer={painted.layer}
          playback={opened.base.playback}
          atlasUrl={opened.base.atlasUrl}
          first={painted.was?.redrawn?.[painted.layer]}
          recolor={painted.tint === 'folds' ? painted.was?.recolor : undefined}
          tint={painted.tint}
          chosen={painter}
          kept={paintingsOf(opened.figure.key).filter(({ layer, of }) => layer === painted.layer && of === painted.of)}
          onPaint={async (words, given) => {
            // From here on it costs the user: the AI does not close it any more.
            const mine = asking.current
            if (mine) {
              mine.going = true
              mine.wrong = undefined
            }
            const came = await paint(words, given)
            // Given up, it is neither on her nor told.
            if (mine && !given()) {
              if (typeof came === 'string') mine.wrong = came
              else mine.words = words
            }
            return came
          }}
          asked={painted.asked}
          isTintedTwice={painting => isTintedTwice(painted.was, painting)}
          onPut={painting => {
            repainted.current = painting !== null
            if (painting && asking.current) Object.assign(asking.current, { going: true, words: painting.words })
            edit(draft => withChange(draft, painted.row.target, painting ? withPainting(painted.was, painting) : painted.was))
          }}
          onSettings={() => {
            setPainted(null)
            void answer('no')
            onSettings(true)
          }}
          onClose={() => {
            setPainted(null)
            const why = asking.current?.wrong
            void answer(repainted.current ? 'yes' : why ? 'failed' : 'no', undefined, why)
          }}
        />
      )}
      {fitting && opened && onScreen && (
        <FitSheet
          name={layerName(fitting.row, fitting.layer)}
          picture={fitting.picture}
          part={fitting.part}
          size={fitting.size}
          needs={fitting.needs}
          now={fitting.now}
          onPut={async drawn => {
            const { row, layer, from } = fitting
            await run('working', () => onGround(async (ground, base) => takeIn(row, layer, from, await host.putLayerPicture(base, ground.id, layer, pngOf(drawn)))))
            endFitting()
          }}
          onClose={endFitting}
        />
      )}
      {sheet === 'export' && opened && (
        <ExportSheet
          host={host}
          name={name}
          target={opened.shown}
          held={still ? resting : held}
          version={version}
          editable={opened.editable}
          dirty={dirty}
          onSave={async () => (await save())?.shown ?? null}
          onProject={writeProject}
          onExported={(path, savedFirst, left = 0) => setMessages(messages => [...(savedFirst ? messages : []), { text: copy.exported(path), good: true, stays: true }, ...(left > 0 ? [{ text: copy.projectVersionsLeft(left), bad: true }] : [])])}
          onError={(error, savedFirst) => {
            if (!savedFirst) return fail(error)
            const said = { text: copy.failed(error instanceof Error ? error.message : String(error)), bad: true }
            setMessages(messages => [...messages, said])
          }}
          onClose={() => setSheet(null)}
        />
      )}
    </div>
    {/* Beside the workspace, not in it: it opens over the other one too. */}
    {settings && <SettingsSheet account={account} link={link} image={image} busy={!free} version={host.version} updates={updates} onClose={() => onSettings(false)} onReceived={received} />}
    </>
  )
}
