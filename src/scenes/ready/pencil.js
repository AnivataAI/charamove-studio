export const uses = ['behind', 'people']
export const params = {
  paper: { name: { zh: '纸色', ja: '紙の色', en: 'Paper', ko: '종이 색' }, value: '#f5f0e6' },
  lead: { name: { zh: '笔色', ja: '芯の色', en: 'Pencil', ko: '연필 색' }, value: '#3a3540' },
  much: { name: { zh: '线条', ja: '線の濃さ', en: 'Lines', ko: '선' }, value: 1, min: 0.2, max: 2 },
  tint: { name: { zh: '上色', ja: '彩色', en: 'Colour', ko: '채색' }, value: 0, min: 0, max: 1 },
  around: { name: { zh: '背景', ja: '背景', en: 'Backdrop', ko: '배경' }, value: 0.5, min: 0, max: 1 },
}

// Drawn with a pencil: a line where colours meet, strokes side by side where it is dark, on paper with a grain, and
// drawn anew some six times a second.
const DRAWN = `
uniform vec3 paper, lead;
uniform float much, tint, around, turn;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float value(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
vec3 her(vec2 p) { vec4 s = texture(people, p); return mix(vec3(1), s.rgb, s.a); }
vec3 far(vec2 p) { return texture(behind, p).rgb; }
void main() {
  float unit = min(size.x, size.y) / 1080.;
  // The hand is not quite steady.
  vec2 p = at + (vec2(value(at / unit * .02 + turn * 7.), value(at / unit * .02 + turn * 13. + 40.)) - .5) * 3.2 * unit;
  vec3 near = vec3(0), wide = vec3(0), nearB = vec3(0), wideB = vec3(0);
  for (int i = 0; i < 10; i++) {
    vec2 d = vec2(cos(float(i) * .62832), sin(float(i) * .62832)) * unit;
    near += her((p + d * 1.) / size); wide += her((p + d * 3.4) / size);
    nearB += far((p + d * 1.2) / size); wideB += far((p + d * 4.) / size);
  }
  near /= 10.; wide /= 10.; nearB /= 10.; wideB /= 10.;
  float on = texture(people, p / size).a;
  vec3 gap = wide - near, gapB = wideB - nearB;
  float line = smoothstep(.01, .2, max(gap.r, max(gap.g, gap.b)));
  float lineB = smoothstep(.008, .11, max(gapB.r, max(gapB.g, gapB.b))) * around * (1. - on);
  const vec3 seen = vec3(.299, .587, .114);
  float dark = 1. - dot(near, seen), darkB = 1. - dot(wideB, seen);
  float grain = value(at / unit * .8) * .55 + value(at / unit * .33 + 7.) * .45;
  vec2 q = at / unit + vec2(turn * 3., 0.);
  float bend = value(q * .012) * 9.;
  float one = .5 + .5 * sin((q.x + q.y) * .62 + bend), other = .5 + .5 * sin((q.x * .35 - q.y) * .7 + bend);
  float strokes = one * smoothstep(.1, .62, dark) * .62 + other * smoothstep(.34, .85, dark) * .6;
  float strokesB = (one * smoothstep(.45, .95, darkB) * .5 + other * smoothstep(.78, 1., darkB) * .5) * around * smoothstep(1.05, .55, length((uv - .5) * vec2(1.5, 1.7)));
  float ink = (line + strokes * on + lineB * 1.1 + strokesB * (1. - on)) * mix(.3, 1.25, grain) * much;
  vec3 page = paper * (.97 + .045 * grain);
  // Coloured pencils, laid on lightly.
  vec3 bright = mix(near, vec3(1), .12);
  page = mix(page, page * bright, tint * on * (.72 + .28 * one) * (.8 + .3 * grain));
  colour = vec4(mix(page, lead, clamp(ink, 0., .93)), 1.);
}`

export const draw = ({ shade, params, time }) => shade(DRAWN, { ...params, turn: Math.floor(time * 6) % 97 })
