// The studio's host: where figures are kept and saved. The page talks to it only through this
// interface, so the same page can sit on another host (the site, later) with its own.

import type { EditRecord, Motion, Redrawn } from './edits'
import { invoke } from '@tauri-apps/api/core'
import { getCurrentWebview } from '@tauri-apps/api/webview'

export interface Figure {
  key: string
  name: string
  /** The packages it has been, oldest first, each once. */
  versions: string[]
  /** Which of them is shown; the last when absent. */
  shown?: number
  /** Taken off the list, to be put back. */
  aside?: boolean
  /** For a figure on the site connected to: which it is, whether she wears it, and when each version was made. */
  site?: { kind: string, worn: boolean, made: string[] }
}

/** The site connected to: its address, the kinds of change it takes and its figures. */
export interface SiteShown {
  url: string
  accepted: string[]
  figures: Figure[]
}

export type Outcome = { status: 'done' } | { status: 'skipped', reason: string }

export interface Saved {
  figure: Figure
  outcomes: Outcome[]
}

/** A record tried before saving: a package to show that is no version of any figure. */
export interface Tried {
  id: string
  outcomes: Outcome[]
}

export interface KeptImage {
  hash: string
  width: number
  height: number
}

/** A piece taken out of a package to add to a figure (docs/edit-record.md §4.8). */
export interface Taken {
  image: KeptImage
  x: number
  y: number
  role: string
  motion: Motion | null
  mount: string | null
  label: string | null
}

/** Files or folders held over the window, let go on it, or taken away again. */
export type Dropped = { kind: 'away' } | { kind: 'over' | 'drop', paths: string[] }

/** Where a layer's picture was written, its size, and the canvas rectangle it is drawn over. */
export interface LayerTaken {
  path: string
  width: number
  height: number
  x: number
  y: number
  w: number
  h: number
}

export interface LayerPut {
  /** The fingerprint of the picture the package has. */
  of: string
  /** Null when it is not the size needed, or is the picture the package has. */
  image: KeptImage | null
  /** What was split off the layer or taken off it is still in the picture. */
  again: boolean
  size: [number, number]
  needs: [number, number]
}

export interface StudioHost {
  figures(): Promise<Figure[]>
  importPackage(path: string): Promise<Figure>
  /** The manifest of package `id`, parsed. */
  manifest(id: string): Promise<Record<string, unknown>>
  /** An object URL of package `id`'s atlas; the caller revokes it. */
  atlasUrl(id: string): Promise<string>
  /**
   * The package a figure's edits are made on, for the package `id` it shows; null when it was
   * edited elsewhere and that package is not here (it can be looked at and exported, not edited).
   */
  editBase(id: string): Promise<string | null>
  /** Saves on figure `key`, here or on the site, where it is; `shown`: the package it was changed from. */
  save(key: string, shown: string, record: EditRecord): Promise<Saved>
  /** What saving `record` would make; shown, not kept. */
  tryEdits(key: string, record: EditRecord): Promise<Tried>
  /** Shows version `id` again in place of `shown`; every version stays in the list. On the site, she wears it. */
  useVersion(key: string, shown: string, id: string): Promise<Figure>
  /** Calls figure `key`, one on this computer, `name`. */
  rename(key: string, name: string): Promise<void>
  /** Takes figure `key`, one on this computer, off the list or puts it back; nothing of it is removed. */
  setAside(key: string, aside: boolean): Promise<void>
  /** The address of the site connected to, asking it nothing; null when there is none. */
  siteAddress(): Promise<string | null>
  /** Connects by the code the site gave. */
  siteConnect(code: string): Promise<SiteShown>
  /** Leaves the site; false when it could not be told, and the code still works there. */
  siteDisconnect(): Promise<boolean>
  siteFigures(): Promise<SiteShown>
  /** Fetches the site's figure `key` as it is now, to show and edit. */
  siteOpen(key: string): Promise<Figure>
  exportPackage(id: string, dir: string, name: string): Promise<string>
  beginBundleFrames(): Promise<string>
  writeBundleFrameFile(session: string, path: string, bytes: Uint8Array): Promise<void>
  cleanupBundleFrames(session: string): Promise<void>
  exportEngineBundle(id: string, dir: string, name: string, zip: boolean, framesSession?: string): Promise<string>
  /** Writes a PNG named after the figure in `dir`; gives where. */
  exportPicture(dir: string, name: string, png: Uint8Array): Promise<string>
  /** Makes the package a layer is drawn over on: `record` applied, kept until the next is made. */
  layGround(key: string, record: EditRecord): Promise<string>
  /** Writes layer `layer` of package `id` into `dir` as a PNG, whole; `drawn` instead, when that is one made from it. */
  takeLayer(id: string, layer: string, drawn: Redrawn | null, dir: string, name: string): Promise<LayerTaken>
  /** Takes in the PNG at `path` as the new picture of that layer of package `id`, which was made from `base`. */
  putLayer(base: string, id: string, layer: string, path: string): Promise<LayerPut>
  /** Takes in a picture for a new piece; `left`, `top`: where its drawn part sat in the file. */
  importImage(path: string): Promise<{ image: KeptImage, left: number, top: number }>
  /** An object URL of a kept image; the caller revokes it. */
  imageUrl(hash: string): Promise<string>
  takePiece(id: string, target: string): Promise<Taken>
  /** Keeps a picture the page made (a PNG: a mask the brush painted), cut to what is drawn; `left`, `top` as importImage's. */
  keepPicture(png: Uint8Array): Promise<{ image: KeptImage, left: number, top: number }>
  /** A kept image's straight (not premultiplied) 8-bit RGBA, rows top to bottom. */
  imagePixels(hash: string): Promise<{ width: number, height: number, pixels: Uint8ClampedArray }>
  /** Tells `told` of files dragged over the window until the function it gives is called. */
  onDropped(told: (dropped: Dropped) => void): () => void
}

export function shownIndex(figure: Figure): number {
  const { shown, versions } = figure
  return shown !== undefined && shown < versions.length ? shown : versions.length - 1
}

export function current(figure: Figure): string {
  return figure.versions[shownIndex(figure)]
}

/** The desktop shell's host (src-tauri). */
export const desktopHost: StudioHost = {
  figures: () => invoke('figures'),
  importPackage: path => invoke('import_package', { path }),
  manifest: async id => JSON.parse(await invoke<string>('package_manifest', { id })),
  atlasUrl: async id => {
    const bytes = await invoke<ArrayBuffer>('package_atlas', { id })
    return URL.createObjectURL(new Blob([bytes], { type: 'image/png' }))
  },
  editBase: id => invoke('edit_base', { id }),
  save: (key, shown, record) => invoke('save_edits', { key, shown, record }),
  tryEdits: (key, record) => invoke('try_edits', { key, record }),
  useVersion: (key, shown, id) => invoke('use_version', { key, shown, id }),
  rename: (key, name) => invoke('rename_figure', { key, name }),
  setAside: (key, aside) => invoke('set_aside', { key, aside }),
  siteAddress: () => invoke('site_address'),
  siteConnect: code => invoke('site_connect', { code }),
  siteDisconnect: () => invoke('site_disconnect'),
  siteFigures: () => invoke('site_figures'),
  siteOpen: key => invoke('site_open', { key }),
  exportPackage: (id, dir, name) => invoke('export_package', { id, dir, name }),
  beginBundleFrames: () => invoke('begin_bundle_frames'),
  writeBundleFrameFile: (session, path, bytes) => invoke('write_bundle_frame_file', bytes, {
    headers: { 'x-frame-session': session, 'x-frame-path': path },
  }),
  cleanupBundleFrames: session => invoke('cleanup_bundle_frames', { session }),
  exportEngineBundle: (id, dir, name, zip, framesSession) => invoke('export_engine_bundle', { id, dir, name, zip, framesSession }),
  exportPicture: (dir, name, png) => invoke('export_picture', png, {
    // A header holds ASCII only.
    headers: { 'x-picture': JSON.stringify([dir, name]).replace(/[^ -~]/g, char => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`) },
  }),
  layGround: (key, record) => invoke('lay_ground', { key, record }),
  takeLayer: (id, layer, drawn, dir, name) => invoke('take_layer', { id, layer, drawn, dir, name }),
  putLayer: (base, id, layer, path) => invoke('put_layer', { base, id, layer, path }),
  importImage: path => invoke('import_image', { path }),
  imageUrl: async hash => {
    const bytes = await invoke<ArrayBuffer>('image_bytes', { hash })
    return URL.createObjectURL(new Blob([bytes], { type: 'image/png' }))
  },
  takePiece: (id, target) => invoke('take_piece', { id, target }),
  keepPicture: png => invoke('keep_picture', { bytes: Array.from(png) }),
  imagePixels: async hash => {
    const bytes = await invoke<ArrayBuffer>('image_rgba', { hash })
    const size = new DataView(bytes, 0, 8)
    return { width: size.getUint32(0, true), height: size.getUint32(4, true), pixels: new Uint8ClampedArray(bytes, 8) }
  },
  onDropped: told => {
    const listening = getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (payload.type === 'drop') told({ kind: 'drop', paths: payload.paths })
      else if (payload.type === 'enter') told({ kind: 'over', paths: payload.paths })
      else if (payload.type === 'leave') told({ kind: 'away' })
    })
    return () => { listening.then(stop => stop(), () => {}) }
  },
}
