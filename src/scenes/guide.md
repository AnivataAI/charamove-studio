A scene is a JavaScript module that draws a part of the film: behind the figures (row `backdrop`), or before them and under the words (row `front`: overlays, transitions, effects). The canvas 2D API and WebGL2 are both whole; draw anything.

```js
// What the user can set in the studio, and `values` on a segment. All optional.
export const params = {
  speed: { value: 1, min: 0, max: 4 },              // a slider; step too
  tint: '#7c9cff',                                  // a colour: #rrggbb
  shape: { value: 'round', choices: ['round', 'square'] },
  glow: true,
  title: 'night',
  photo: { type: 'image' },                         // a picture of the film's, by its media id; null until one is set
}
// `name` in any of them is what the user reads: { name: '速度', value: 1, min: 0, max: 4 }, in the user's language

export function setup(f) { return { /* made once: positions, paths, canvases */ } }   // optional
export function step(state, f) { /* moves state on by f.dt, 1/60 s */ }                // optional: only for what builds on itself
export function draw(f, state) { /* one moment, from nothing */ }                      // needed
export const captions = false    // only where the scene shows the words itself: the film's own captions stay away while it is on
```

**A moment is always the same picture.** Frames are drawn in any order, some again, some never. So `draw` works everything out from `f.time` and never adds up from frame to frame: no counters at the top of the module, nothing changed in `state` by `draw`. Math.random() gives the same numbers in the same order for each call of setup, step and draw; Date and performance.now() are the scene's time. What must build on itself (springs, flocks, water) goes in `step`: it is called for every 1/60 s from 0, so keep it light; state of plain data (numbers, arrays, objects, typed arrays) lets it go back without starting over.

## f

Size: `width`, `height`: the film's frame. Draw in these units; a larger or smaller picture is scaled for you (`scale` = real pixels a unit).
Time, seconds: `time` from the scene's start; `duration`; `progress` 0 to 1 over the segment; `at` in the film; `dt`.
`params.speed` ...: what is set. `seed`: the film's.

`ctx`: a 2D canvas, cleared and see-through at each draw. `fonts.sans`, `fonts.serif`: font families that are there, for `ctx.font = \`700 80px ${f.fonts.sans}\``. No other fonts can be loaded. The browser is WebKit on a Mac: `ctx.filter` does nothing there; for blur use gradients, shadowBlur, or a small OffscreenCanvas drawn large.
`shade(source, uniforms)`: a fragment shader over the whole picture. Several can follow, each over the one before by its alpha. Write only what is new:
```glsl
void main() { colour = vec4(uv, .5 + .5 * sin(time), 1.); }
```
There already (GLSL ES 3.00; no #version, no precision lines): `uv` 0 to 1 from the top left, `at` in the frame's units, `size`, `time`, `progress`, `duration`, `beat` (goes on by 1 each beat), `pulse`, `bar`, `loud`, `low`, `mid`, `high`, `voice`. Set `colour` (alpha apart, not multiplied in). These names are taken: call your own otherwise. Declare your own: `uniform vec3 tint;` with `f.shade(SRC, { tint: f.params.tint })`; numbers, lists, #rrggbb as vec3, a picture or OffscreenCanvas as sampler2D (its top at y 0). Loops end after 20000 rounds in all; a loop or a brace in a #define is refused, and so is a bracket that opens in one branch of an #if and closes in another. Plain ASCII outside comments.
`gl`: WebGL2 itself, for geometry and your own passes. Cleared at each draw; viewport in real pixels (`gl.drawingBufferWidth`). Make programs and buffers in setup. A shader that does not compile is told of by itself. What you put on the screen is taken with alpha multiplied in.
Using ctx and gl or shade together (taking `ctx` out of f is using it): the picture is the 2D one; put the other on it with `ctx.drawImage(f.gl.canvas, 0, 0, f.width, f.height)`.

`random(...keys)`: a number 0 to 1 that is always the same for these keys: `f.random(i, 1)`. `noise(x, y, z)`: smooth, 0 to 1.

`beat`: of the music. `pulse` 1 on the beat, falling to 0; `index`, `phase` 0 to 1 to the next, `since` seconds; `bar`, `inBar` (0 is the first beat), `barPhase`, `perBar`, `seconds` between beats; `loud` 0 quiet passage, 1 usual, 2 loudest; `known` false where no beats were found: pulse is 0 then. Work out what happened n beats ago from `beats` (times) rather than remembering it.
`bars`: { start, end, loud }.
`music`: `loud`, `low`, `mid`, `high`, and `bands`, 16 of them from low to high; 0 to 1. `voice.loud` likewise.
`lines`: the captions: { index, text, under, strong, start, end, letters: [{ text, start, end }] }. `line`: the one now or null, with `time`, `progress`, and `progress` of each letter: 0 before it is sung, 1 after. A letter begins when it is sung where `timed`, else evenly. When the words are the picture, draw them from these, never from a list of your own: the user may change them. Say `export const captions = false`, so that they are not there twice.
All these times are the scene's own, as `time` is.

`figures`: who is seen, back to front: { id, name, x, y, width, height, face: { x, y, width, height } or null, share (how much of them is there while they fade) }. `figure`: the first or null. In the scene's units: behind them as they stand, on `front` as the shot shows them. Only in draw; there may be none: give what goes by them a usual place.
`view`: { x, y, width, height, zoom }: what of a scene behind them the shot sees now. A backdrop is moved and cropped with the camera by itself; `front` is not. Of several on `front` the one that begins later is on top.

## So that it looks right

Leave room for the figure: she stands before the middle of a backdrop. Keep what is behind her face calm, and darker or lighter than she is. Few colours, in depth: far things small, dim and slow. Let the beat move size or light a little; not everything at once.
At `progress` 0 and 1 a segment begins and ends hard unless it has fadeIn and fadeOut. A transition on `front`: cover the picture fully at progress 0.5, over the cut, and be clear at 0 and 1.
Aim below 15 ms a picture at the film's size (the answer tells): 2D paths by the hundreds, not ten thousands; many small dots go faster as fillRect, or in a shader.
There is no net and no files: what it needs is in it, or is a picture of the film's (add_media, as image).
