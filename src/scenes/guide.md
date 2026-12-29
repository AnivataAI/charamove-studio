A scene is a JavaScript module that draws a part of the film: behind the figures (row `backdrop`), or before them and under the words (row `front`: overlays, transitions, effects). The canvas 2D API and WebGL2 are both whole; draw anything.

```js
// What the user can set in the studio, and `values` on a segment. All optional.
export const params = {
  speed: { value: 1, min: 0, max: 4 },              // a slider; step too
  tint: '#7c9cff',                                  // a colour: #rrggbb
  shape: { value: 'round', choices: ['round', 'square'] },   // `names: { round: '圆', square: '方' }`: what the user reads for each
  glow: true,
  title: 'night',
  photo: { type: 'image' },                         // a picture of the film's, by its media id; null until one is set
  spot: { type: 'point', value: { x: .5, y: .3 } },  // a place the user puts on the picture; 'area' for one with width and height
}
// `name` in any of them is what the user reads: { name: '速度', value: 1, min: 0, max: 4 }, in the user's language

export function setup(f) { return { /* made once: positions, paths, canvases */ } }   // optional
export function step(state, f) { /* moves state on by f.dt, 1/60 s */ }                // optional: only for what builds on itself
export function draw(f, state) { /* one moment, from nothing */ }                      // needed, but for one that has only camera or light
export function camera(f) { return { x: 0, y: 0, zoom: 1 } }                           // optional: moves what is seen
export function light(f) { return { from: 90, colour: '#ffffff', strength: .5 } }     // optional: lights the figures
export const captions = false    // only where the scene shows the words itself: the film's own captions stay away while it is on
```

**A moment is always the same picture.** Frames are drawn in any order, some again, some never. So `draw` works everything out from `f.time` and never adds up from frame to frame: no counters at the top of the module, nothing changed in `state` by `draw`. Math.random() gives the same numbers in the same order for each call of setup, step and draw; Date and performance.now() are the scene's time. What must build on itself (springs, flocks, water) goes in `step`: it is called for every 1/60 s from 0, so keep it light; state of plain data (numbers, arrays, objects, typed arrays) lets it go back without starting over.

## f

Size: `width`, `height`: the film's frame. Draw in these units; a larger or smaller picture is scaled for you (`scale` = real pixels a unit).
Time, seconds: `time` from the scene's start; `duration`; `progress` 0 to 1 over the segment; `at` in the film; `dt`.
`params.speed` ...: what is set, at this moment. `sum('speed')`: what that number came to since the scene began, so how far a thing got that goes at that speed; `sum('round', v => 1 / v)`: of what is made of it. `seed`: the film's.

`ctx`: a 2D canvas, cleared and see-through at each draw. `fonts.sans`, `fonts.serif`: font families that are there, for `ctx.font = \`700 80px ${f.fonts.sans}\``. No other fonts can be loaded. The browser is WebKit on a Mac: `ctx.filter` does nothing there; for blur use gradients, shadowBlur, or a small OffscreenCanvas drawn large.
`shade(source, uniforms)`: a fragment shader over the whole picture. Several can follow, each over the one before by its alpha. Write only what is new:
```glsl
void main() { colour = vec4(uv, .5 + .5 * sin(time), 1.); }
```
There already (GLSL ES 3.00; no #version, no precision lines): `uv` 0 to 1 from the top left, `at` in the frame's units, `size`, `time`, `progress`, `duration`, `beat` (goes on by 1 each beat), `pulse`, `bar`, `loud`, `low`, `mid`, `high`, `voice`. Set `colour` (alpha apart, not multiplied in). These names are taken, and so are GLSL’s own words (flat, sample, smooth, input): call your own otherwise. Declare your own: `uniform vec3 tint;` with `f.shade(SRC, { tint: f.params.tint })`; numbers, lists (for `uniform vec4 all[6]` one list of up to 24 numbers), #rrggbb as vec3, a picture or OffscreenCanvas as sampler2D (its top at y 0). Loops end after 20000 rounds in all; a loop or a brace in a #define is refused, and so is a bracket that opens in one branch of an #if and closes in another. Plain ASCII outside comments.
`gl`: WebGL2 itself, for geometry and your own passes. Cleared at each draw; viewport in real pixels (`gl.drawingBufferWidth`). Make programs and buffers in setup. A shader that does not compile is told of by itself. What you put on the screen is taken with alpha multiplied in.
Using ctx and gl or shade together (taking `ctx` out of f is using it): the picture is the 2D one; put the other on it with `ctx.drawImage(f.gl.canvas, 0, 0, f.width, f.height)`.

`random(...keys)`: a number 0 to 1 that is always the same for these keys: `f.random(i, 1)`. `noise(x, y, z)`: smooth, 0 to 1.

`beat`: of the music. `pulse` 1 on the beat, falling to 0; `index`, `phase` 0 to 1 to the next, `since` seconds; `bar`, `inBar` (0 is the first beat), `barPhase`, `perBar`, `seconds` between beats; `loud` 0 quiet passage, 1 usual, 2 loudest; `known` false where no beats were found: pulse is 0 then. Work out what happened n beats ago from `beats` (times) rather than remembering it.
`bars`: { start, end, loud }.
`music`: `loud`, `low`, `mid`, `high`, and `bands`, 16 of them from low to high; 0 to 1. `voice.loud` likewise.
`lines`: the captions: { index, text, under, strong, start, end, letters: [{ text, start, end }] }. `line`: the one now or null, with `time`, `progress`, and `progress` of each letter: 0 before it is sung, 1 after. A letter begins when it is sung where `timed`, else evenly; a kanji goes by how it is read, so give the words their `readings`. When the words are the picture, draw them from these, never from a list of your own: the user may change them. Say `export const captions = false`, so that they are not there twice.

### Words set in type

`type(what, { x, y, width, height, room, size, font, weight, down, align, leading, gap, rows })` sets a line (`f.line`, one of `f.lines`) or any text: parted into rows between words, never before a mark that ends or after one that opens, as large as fits. You only move the letters. All of it is optional: `x`, `y` the middle (the frame's), `width`, `height` the room it has, or `room` for all four; `size` the largest a letter may be; `font` 'sans' or 'serif', `weight` 800, by the language of the words; `down: true` written downwards, columns from the right, marks and Latin turned as they should be; `align` 'start', 'middle', 'end'; `leading` from one row to the next, 1.25 of the size (downwards 1.4; under 1 they touch); `gap` besides between letters, 0; `rows` at most. It gives { letters, rows, size, x, y, width, height }.
Each of `letters`: { text, x, y (its middle), width, height, size, index, word, row, column, start, end, progress 0 to 1 as it is sung, since: seconds since it began, negative before }. Of a plain text progress is 1 and since 0.
`write(letters, { x, y, scale, turn, alpha, fill, stroke, line, glow, spread, ctx })` draws them, or one, where they are, moved by x, y, about its middle; `scale` a number or [across, up]; `fill` null for none; `line` how wide the stroke is, in shares of the size; `glow` a colour that shines around them, `spread` 0.3 how far. (Of your own, `ctx.shadowBlur` is in pixels: times `f.scale`.)
`rooms`: where words go beside her, one to each side of her, or in a tall frame above and below: [{ x, y (the middle), width, height, side }]. They stay the same all through the film, so words by them do not tremble as she moves.
```js
export const captions = false
export function draw(f) {
  if (!f.line) return
  const set = f.type(f.line, { room: f.rooms[f.line.index % f.rooms.length], down: true, font: 'serif' })
  for (const letter of set.letters) f.write(letter, { alpha: Math.max(0, letter.since * 3), y: Math.max(0, 1 - letter.since * 3) * -40 })
}
```
Strokes under all letters: write all with fill null and stroke first, then all with fill. Words behind her: `export const uses = ['picture', 'people']`: draw picture, the words, then people over them. It goes with a scene under it that uses `behind`. The user picks these like any other scene.
One style for all of the film reads best, the words still where the picture moves and the picture still where the words do; make much of one word in a verse, not of each. A line may be read for half a second after its last letter came.
Another style for some lines: end the one scene where the other begins, both by `segment`, so that no two show the same line. `f.lines` has all lines of the film: skip those whose `start` is past `f.duration`.
Where your picture is to change with a cut of the film, end the segment there and begin another, or set a param at that moment. A time written in the code that is a frame off shows as a flash.

All these times are the scene's own, as `time` is.

`figures`: who is seen, back to front: { id, name, x, y, width, height, face: { x, y, width, height }, forehead to chin (a fringe hangs into it), or null, share (how much of them is there while they fade), foot (how far down the lowest of them is: where they stand, when they are drawn from head to foot) }. `figure`: the first or null. In the scene's units: behind them as they stand, on `front` as the shot shows them. Only in draw; there may be none: give what goes by them a usual place.
`view`: { x, y, width, height, zoom }: what of a scene behind them the shot sees now. A backdrop is moved and cropped with the camera by itself; `front` is not, and has the whole frame here, zoom 1. Of several on `front` the one on the higher layer is on top, of one layer the one that begins later.

## What changes as it goes on

Any number, colour, point or area of `params` may be another from moment to moment, set by the user in the studio (a diamond beside the control, marks on the segment) or by you, in `values`: a list in place of the value.
```json
{ "glow": [{ "at": 0, "value": 0 }, { "at": 1.2, "value": 1, "ease": "hold" }, { "at": 4, "value": 0.2 }], "tint": "#7c9cff" }
```
`at`: seconds of the scene's own time, as `f.time`: 0 where the segment begins, or `into` where it has one (after it was cut in two). `ease`: how it goes on from there to the next: soft (as usual, slow at both ends), crisp, even, hold (stays, then leaps). Before the first and after the last it stays. Up to 200, in order. A list you give takes the place of the whole list; one value makes it steady again. A number that says `step: 1` (or another whole step) from a whole `min` on is a whole one on its way too: say so for how many of something there are, and leave it out for what is to go smoothly. Text, choices, switches and pictures do not change.
In the code there is nothing to do: `params.glow` is what it is at this moment, in draw, step, camera and light alike. Two things to mind. What goes on at a speed goes by `f.sum('speed')`, never `f.time * f.params.speed`: that leaps to and fro as soon as the speed changes; in a shader give it in as a uniform of your own. And what is made in `setup` of a param stays as it was at the beginning: read there only what cannot change, or make enough for the most there can be.
So write a scene plainly, with a slider for what should rise and fall, and set its course in `values`: the user can then move it by hand. Work it out in the code only where it goes by the music or the words.

## Places in the picture

Where something is, or how far it reaches, is best a param of its own: the user drags it on the picture, and you set it by coordinates.
```js
export const params = {
  lamp: { type: 'point', value: { x: .7, y: .25 }, name: 'Lamp' },
  pane: { type: 'area', value: { x: .1, y: .1, width: .3, height: .4 }, name: 'Window' },
}
export const draw = ({ ctx, params: { lamp, pane } }) => { glow(ctx, lamp.x, lamp.y, 90 * lamp.scale); ctx.strokeRect(pane.x, pane.y, pane.width, pane.height) }
```
`type` must be written so. In `value`, and wherever one is set, it is in shares of the picture, 0 to 1 from its left and top (an area by its upper left corner), and at most half a picture beside it. In `f.params` it is where that is now, in the scene's units: { x, y } or { x, y, width, height }, with `scale`, how many times larger the picture is seen there (multiply sizes by it on `front`), and `seen`.
It stays on what it was put on. On `backdrop` that moves with the camera by itself; on `front` the place is worked out anew for each moment, as the shot pans, comes nearer or leans, and you do nothing for it. There it is of what stands where the figures do: in a shot with depth, or one that goes around, what is farther behind moves apart from it, so what is to stay on something in the backdrop goes on `backdrop`. In step, camera and light it is where it is in the picture, whatever the shot shows.
It can go with someone: `{ "x": 0, "y": -0.9, "with": "c1" }` is, in heights of their face, from the middle of it: here just over the head; an area `{ "x": -0.6, "y": -0.7, "width": 1.2, "height": 1.4, "with": "c1" }` is about the face. It follows as they move, in draw alone. While they are not there, and in step, camera and light, it is where the code has it, and `seen` is false: draw nothing there then, if it makes no sense without them. (Between two moments of which only one is with someone missing, it is where the other has it.) Hands are not told of.
To set one by what you see: read x and y off a frame `look` showed (view whole), in shares of that frame, and give the time of it: `{ "x": .62, "y": .3, "seen_at": 2.5 }`. The studio makes a place of the picture of it, by the shot at that time; read_scene then says what it came to.

## Moving the camera

`camera(f)` gives where the picture is looked at from, on top of the shots and all the while the scene is on: { x, y, zoom }, each optional. `x`, `y`: aside and down, in shares of what is seen, within 0.3; `zoom`: so many times nearer than the shot, 0.5 to 3; under 1 goes farther out than the shot, down to the whole picture, where it stops. It moves the backdrop and the figures; `front` scenes and words stay. A scene with no `draw` goes on `front`: on `backdrop` it would take the place of the backdrop.
```js
export function camera({ beat, noise, time }) { return { x: (noise(time * .4) - .5) * .02, zoom: 1 + beat.pulse * .03 } }
```
It is worked out for the whole segment beforehand, 60 times a second: by `time`, the music, the words, `params`, `random`, `noise`, and so without state, `ctx`, `figure` and `view`. Going aside needs room: where a shot shows the whole picture it comes nearer throughout, by twice the farthest it goes aside; a nearer shot has that room already. Where the segment begins or ends within the film it comes and goes over 0.4 s by itself, at the film's own ends not. The notes on what you wrote say how far it goes at most, and look how near it is at each moment (`camera 1.43x`: so many times the whole picture, the shot counted in).
Keep it light. What shakes or beats: 0.01 aside, 1.03 nearer; slow and round rather than jerky, and nearer on the beat rather than aside. A slow way over several seconds may go farther, 0.8 to 1.2. The shots under it go on: take their `move` away first, and have none pass over (`fadeIn`) where you push. Several cameras at once add up: one is enough.
`lines` and `bars` are heard apart: the bar a line begins on may start some hundredths before it. Compare with 0.2 s to spare.

## Lighting the figures

`light(f)` gives the light the scene throws on the figures while it is on, so that they stand in the picture and not before it:
```js
export function light({ params, beat, bars, lines }) {
  return {
    from: 160,           // degrees: 0 from the right, 90 from above, 180 from the left, 270 from below
    colour: '#ffb27a',   // of the light
    strength: .5,        // how much brighter the side toward it is
    shade: .4,           // how much darker the far side is
    dark: '#5a5aa0',     // what the far side goes toward: a middle tone like this hardly darkens it, #1f1a52 clearly does
    rim: .5 + .3 * beat.pulse,  // along the outline
    around: .2,          // how much of the rim goes all round the outline, not only where the light comes from
    tint: .2,            // all of them toward the colour, no darker
  }
}
```
All but `from` and the colours go from 0 to 1, and more counts as 1. What you leave out is as written here (`from` 90, `colour` white, `rim` .5); give nothing back and there is no light.
Soft: strength and shade .3. To see which side a lamp is on: strength .7, shade .6, a dark `dark`; over .8 the edges between locks of hair and sleeves show. From behind: `from: 90`, strength .2, shade .6 with a dark `dark`, rim 1, around 1. It is laid over their own colours, and one opposite to them (cyan on pink hair) goes toward grey: take it deeper than the lamp in the picture. A light darkens her far side only. For all of her to be as dark as the night she stands in: a scene on `front` that is one colour (#6070a8 or so), its segment with `blend: multiply` and `mask: figures`, on a higher layer than words behind her, which draw her anew.
It is told beforehand as `camera` is: by `time`, `beat`, `bars`, `lines`, `music`, `params`, `random`, `noise`. There is one light at a time. To go from one lamp to another, let `from` pass over 90 in some tenths of a second and mix the colour meanwhile, by the same numbers as the picture.
Give a backdrop the light that fits what it shows: from where its brightest part is, in that colour, with a slider for how much. Of backdrops that lie over each other the topmost with a light counts, by its opacity; one without `light`, or whose light is 0 all along, leaves that of the one under it (a picture or a video hides it, unless blended or masked; its own, by where it is bright, is on them where its segment has `lights`). The light of a `front` scene goes over the backdrop's: all in its place from .5 in any of strength, shade, rim and tint, and with less the backdrop's is seen through it. A light the user put on a figure (part `light` in the timeline) is seen in place of all of them while it is on. Characters of other makers' formats are not lit.

## Working on the picture itself

A scene on `front` can take the film's picture and give it back changed. Say which parts, in one plain line:
```js
export const uses = ['before', 'after']
```
`picture`: all that is under it: backdrop, figures, and what lies lower on `front`. `behind`: what stands behind the figures, alone. `people`: the figures alone, see-through where they are not. (Where something of the backdrop stands before them, `covers` on its segment, they are not there either, and `behind` has all of the backdrop: the two over each other are the picture.) `each`: every one of them by themself, as far as those nearer leave them free: not a name of its own but `picture` on each of `f.figures`. `before`, `after`: the film on either side of the cut under it, as its shot sees it; they go on moving in both, while on the side that is not on the backdrop, the shot and what lies on `front` stand as they are at the cut.
Each named is then a picture on f (`f.before`), for `ctx.drawImage(f.before, 0, 0, f.width, f.height)`, and a sampler2D of the same name in every shader of `f.shade`, declared already: `texture(before, uv)`, colour and alpha apart. It has as many pixels as the picture drawn (`f.before.width`), which matters where you cut pieces out of it with drawImage. Only in draw; not in setup or step. Take only what is needed: each costs time.
```js
export const uses = ['before', 'after']
export const draw = f => f.shade('void main() { colour = mix(texture(before, uv), texture(after, uv), smoothstep(0., 1., progress)); }')
```
**One figure alone.** A segment on `front` can be for one of them: `only: 'c2'` on it (`write_scene` place, `edit_timeline`), which the user picks in the studio too. The scene is then where that one stands: `figures` has that one alone, `people` is that one as far as those nearer leave them free, `behind` has those farther back too, and those nearer stand before all it draws. So what is written for everyone does for one, unchanged: a line about one of two, words that go round one and behind the other. One that uses `picture` alone (a look) is seen on that figure only; with `mask: 'around'` everywhere else. `light` lights that one alone; `camera` moves all of it. What goes over a cut is always for everyone. To treat several at once, each otherwise, leave `only` out and take `each`:
```js
export const uses = ['picture', 'each']
export const draw = f => {
  for (const [i, one] of f.figures.entries()) f.shade('uniform sampler2D her; uniform float turn; void main() { vec4 c = texture(her, uv); float g = dot(c.rgb, vec3(.3, .59, .11)); colour = vec4(turn > .5 ? vec3(g) : c.rgb, c.a); }', { her: one.picture, turn: i })
}
```
**Hair, clothes and other parts.** `parts` in `uses` is where which part of the figures is seen: red is the first you name, green the second, blue the third, black the rest of them. Each colour is how much of that part is seen there, 0 to 1: on its edge, and while they come and go, less. It is to go by, not to be shown.
```js
export const uses = ['picture', 'parts']
export const parts = ['hair', 'topwear+bottomwear']
export const draw = f => f.shade('void main() { vec4 p = texture(parts, uv); vec3 c = texture(picture, uv).rgb; c = mix(c, c * vec3(1., .6, .8), p.r); c = mix(c, 1. - c, p.g); colour = vec4(c, 1.); }')
```
Up to 3, each `hair`, `face`, `clothes`, `arms`, `accessories` (on head, ears and eyes), or a figure's own kinds of layers, several with + between; `get_figure` lists those, in `roles`. With no line `parts` they are hair, face, clothes. They hold on edges and while she moves, and what a hand or the hair covers is not in what is under it. With `each`, `parts` is on each of `f.figures` too. What cannot be told apart: a sleeve and its hand (both `arms`, or `handwear`), stockings and the leg (`legwear`), skin that is drawn on the clothes. Figures made in other programs may have none: all of one is black then. Each figure is drawn twice more for it.
Where a scene, any at all, is simply to be on one part alone, it needs none of this: `mask: 'hair'` on its segment, or face, clothes, arms, accessories. With `only`, on that figure's.
What the scene leaves free stays as it was: see-through is the picture under it. So to move, blur or hide the picture cover all of it with what is new. The words are laid over it afterwards and are never in it.
The cut is where a shot or a backdrop begins, or someone comes or goes, that which is nearest the segment's middle; `f.cut` is its time in the scene's own, the middle where there is none. A transition is all `before` at progress 0 and all `after` at 1, or it jumps there. The cut may be anywhere under it: half before and half after is usual, 0.3 to 1.2 s in all; what should burst on the beat goes by `f.cut`, with most of it after. Backdrops under it need no fade, and the shot that begins there no `fadeIn`: with one both sides look almost alike.
Effects lie over each other: each works on what those under it made, in `picture`. By the segment's `layer` where one is given: the higher lies over all that is lower, also over what it does away with (one that uses `behind` paints over what is under it). So of two that use `behind`, each for another figure, only the upper is seen where both paint: give the two what they need in one scene, with `each`. Of one layer the lowest are those that use `behind`, which make the picture anew from its parts; then those that use `people`, `each` or `parts`, and what is masked by the figures (`mask` figures, around or a part) or for one of them; then those that use `before` or `after` (both sides have the ones so far on them); then all others, in the order they begin: a look (colour, grain) is so on everything, transitions too. One look that spares her by `people` lies under them: a transition then moves what it drew. On a higher layer than a transition a mask by the figures goes by where they are at that moment, and is off on one of the two sides. So use `behind` only to change what is behind her, and `picture` with `people` to put something about her. On `backdrop` there is nothing to take: all of them are null.

## So that it looks right

Leave room for the figure: she stands before the middle of a backdrop. Keep what is behind her face calm, and darker or lighter than she is. Few colours, in depth: far things small, dim and slow. Let the beat move size or light a little; not everything at once.
At `progress` 0 and 1 a segment begins and ends hard unless it has fadeIn and fadeOut. A transition on `front` that only draws over a cut: cover the picture fully at progress 0.5, and be clear at 0 and 1.
Aim below 15 ms a picture at the film's size (the answer tells): 2D paths by the hundreds, not ten thousands; many small dots go faster as fillRect, or in a shader.
There is no net and no files: what it needs is in it, or is a picture of the film's (add_media, as image).
