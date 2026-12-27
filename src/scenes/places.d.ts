import type { Box } from './room.ts'

/** A point, or with `width` and `height` an area, `x` and `y` its upper left corner: in shares of the picture, or `with` a figure in heights of their face, from its middle on. */
export interface Place { readonly x: number, readonly y: number, readonly width?: number, readonly height?: number, readonly with?: string }
export interface Shot { x: number, y: number, cos: number, sin: number, by: number }
export type Faces = Readonly<Record<string, Box | null>>
/** Where it is in a scene, in its units; `scale`: how many times larger what is filmed is seen there. */
export interface PlaceOn { x: number, y: number, width?: number, height?: number, scale: number }
export function isPlace(value: unknown, kind?: 'point' | 'area'): value is Place
export function placeOn(value: Place, size: { width: number, height: number }, shot?: Shot | null, faces?: Faces | null): PlaceOn | null
export declare const BESIDE: number
export declare const isWithin: (value: Pick<Place, 'x' | 'y' | 'width' | 'height'>, beside?: number) => boolean
