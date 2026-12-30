export const uses = ['behind', 'people']
export const params = {
  border: { name: { zh: '白边', ja: '白フチ', en: 'Border', ko: '흰 테두리' }, value: 18, min: 0, max: 60, step: 1 },
  paper: { name: { zh: '纸色', ja: '紙の色', en: 'Paper', ko: '종이 색' }, value: '#fbf7ee' },
  shadow: { name: { zh: '影子', ja: '影', en: 'Shadow', ko: '그림자' }, value: 0.45, min: 0, max: 1 },
  tilt: { name: { zh: '摆动', ja: '揺れ', en: 'Sway', ko: '흔들림' }, value: 0.5, min: 0, max: 2 },
}

// She as a figure cut out of paper: a border left about her, the paper's edge, its shadow on what is behind, and moved
// by hand, some eight times a second.
const CUT = `
uniform vec3 paper;
uniform float border, shadow, angle;
uniform vec2 foot, off;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float value(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
// Where of the picture of her a place on the sheet is.
vec2 turned(vec2 p) { vec2 d = p - foot - off; float c = cos(angle), s = sin(angle); return (foot + vec2(c * d.x + s * d.y, c * d.y - s * d.x)) / size; }
float there(vec2 p) { vec2 q = turned(p); return any(lessThan(q, vec2(0))) || any(greaterThan(q, vec2(1))) ? 0. : texture(people, q).a; }
// By how much of her is near: scissors go round a lock of hair, not every hair.
float cut(vec2 p, float wide) { float sum = 0.; for (int i = 0; i < 36; i++) { float a = float(i) * 2.39996; sum += there(p + vec2(cos(a), sin(a)) * sqrt((float(i) + .5) / 36.) * wide); } return sum / 36.; }
void main() {
  float unit = min(size.x, size.y) / 1080., wide = max(1.5, border * 1.35 * unit);
  float card = smoothstep(.08, .16, cut(at, wide));
  float edge = smoothstep(.08, .16, cut(at - vec2(2.2, 2.6) * unit, wide));
  float under = 0.;
  if (shadow > 0.) under = smoothstep(.02, .7, cut(at - vec2(13., 16.) * unit, wide + 16. * unit));
  vec3 c = texture(behind, uv).rgb * (1. - under * shadow);
  c = mix(c, paper * .72, edge);
  vec2 q = turned(at);
  vec4 her = texture(people, clamp(q, 0., 1.));
  float grain = value(q * size / unit * .9) * .5 + value(q * size / unit * .31) * .5;
  vec3 sheet = mix(paper, her.rgb, her.a) * (.955 + .07 * grain);
  // The paper is not quite flat.
  sheet *= 1. + .05 * sin((q.x * 1.7 + q.y * 2.3) * 3.1);
  colour = vec4(mix(c, sheet, card), 1.);
}`

export function draw({ shade, params, time, width, height, noise }) {
  const step = Math.floor(time * 8) / 8
  const { border, paper, shadow, tilt } = params
  /** To one side and the other. */
  const sway = (at, seed) => (noise(at, seed) * 2 - 1) * tilt
  const unit = Math.min(width, height) / 1080
  shade(CUT, { border, paper, shadow, foot: [width / 2, height], angle: sway(step * 0.9, 1) * 0.02, off: [sway(step * 1.1, 5) * 6 * unit, sway(step * 1.3, 9) * 4 * unit] })
}
