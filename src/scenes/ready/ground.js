export const uses = ['behind', 'people']
export const params = {
  shadow: { name: { zh: '影子', ja: '影', en: 'Shadow' }, value: 0.6, min: 0, max: 1 },
  aside: { name: { zh: '影子朝向', ja: '影の向き', en: 'Falls to' }, value: 0.5, min: -1.5, max: 1.5 },
  long: { name: { zh: '影子长度', ja: '影の長さ', en: 'Length' }, value: 0.35, min: 0.05, max: 0.8 },
  wet: { name: { zh: '湿地', ja: '濡れた地面', en: 'Wet ground' }, value: 0, min: 0, max: 1 },
}

// She stands on the ground: where her feet meet it is dark, her shadow lies along it, and wet ground has her likeness.
const GROUND = `
uniform float shadow, aside, reach, wet, foot, tall, middle, across;
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  #define H(v) fract(sin(dot(v, vec2(127.1, 311.7))) * 43758.5453)
  return mix(mix(H(i), H(i + vec2(1, 0)), f.x), mix(H(i + vec2(0, 1)), H(i + vec2(1, 1)), f.x), f.y); }
float there(vec2 p) { return p.y < 0. || p.y > 1. || p.x < 0. || p.x > 1. ? 0. : texture(people, p).a; }
void main() {
  vec4 own = texture(people, uv);
  vec3 c = texture(behind, uv).rgb;
  float wide = size.x / size.y;
  // Her likeness in wet ground, upside down from her feet on, drawn out and broken up by what is uneven.
  if (wet > 0. && uv.y > foot) {
    float down = uv.y - foot;
    vec2 by = vec2((noise(vec2(uv.x * 46., uv.y * 210.)) - .5) * .010, (noise(uv * vec2(18., 120.)) - .5) * .02) * (1. + down * 5.);
    vec4 sum = vec4(0);
    for (int i = -4; i <= 4; i++) { vec4 one = texture(people, vec2(uv.x + by.x, clamp(foot - down * 1.03 + by.y + float(i) * (.0016 + down * .012), 0., 1.))); sum += vec4(one.rgb * one.a, one.a); }
    sum /= 9.;
    float pools = mix(.55, 1., smoothstep(.3, .62, noise(uv * vec2(7. * wide, 26.) + 3.)));
    float seen = wet * .62 * pools * exp(-down / tall * 1.1);
    c = mix(c, c * .55 + (sum.a > .001 ? sum.rgb / sum.a : c) * .5, sum.a * seen);
  }
  // The shadow of what is so high up lies so far along; the farther, the softer.
  float up = (foot - uv.y) / max(reach, .01), dark = 0.;
  if (up > -.03 && up < tall * 1.05) {
    float far = .0015 + .022 * clamp(up / tall, 0., 1.);
    float turn = fract(sin(dot(at, vec2(12.9898, 78.233))) * 43758.5453) * 6.2832;
    for (int i = 0; i < 20; i++) { float a = float(i) * 2.39996 + turn; vec2 off = vec2(cos(a), sin(a) * wide) * far * sqrt((float(i) + .5) / 20.);
      dark += there(vec2(uv.x - aside * (foot - uv.y) / wide, foot - max(up, 0.)) + off); }
    dark = dark / 20. * (1. - .6 * clamp(up / tall, 0., 1.)) * smoothstep(-.03, .0, up);
  }
  // Under her feet, where no light comes.
  vec2 near = vec2((uv.x - middle) / across, (uv.y - foot + .004) / (.05 * tall));
  dark = max(dark * .75, exp(-dot(near, near) * 1.6) * .95);
  c *= 1. - shadow * dark * vec3(.86, .82, .72);
  colour = vec4(mix(c, own.rgb, own.a), 1.);
}`

/** Where their feet are, in shares of the height they are drawn with. */
const FEET = 0.985

export function draw({ shade, params, figure, width, height }) {
  if (!figure) return
  const foot = (figure.y + figure.height * FEET) / height
  shade(GROUND, { shadow: params.shadow, aside: params.aside, reach: params.long, wet: params.wet, foot, tall: figure.height / height, middle: (figure.x + figure.width / 2) / width, across: figure.height * 0.075 / width })
}
