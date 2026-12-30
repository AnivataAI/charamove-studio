export const uses = ['behind', 'people']
export const params = {
  shadow: { name: { zh: '影子', ja: '影', en: 'Shadow', ko: '그림자' }, value: 0.6, min: 0, max: 1 },
  aside: { name: { zh: '影子朝向', ja: '影の向き', en: 'Falls to', ko: '그림자 방향' }, value: 0.5, min: -1.5, max: 1.5 },
  long: { name: { zh: '影子长度', ja: '影の長さ', en: 'Length', ko: '그림자 길이' }, value: 0.35, min: 0.05, max: 0.8 },
  wet: { name: { zh: '湿地', ja: '濡れた地面', en: 'Wet ground', ko: '젖은 바닥' }, value: 0, min: 0, max: 1 },
}

// Each stands on the ground: where their feet meet it is dark, their shadow lies along it, and wet ground has their
// likeness. `who`: for each the middle, how far down they stand, how high they are and how much of them is there.
const [MOST, GONE] = [4, 1.12]
const GROUND = `
uniform vec4 who[${MOST}];
uniform float across[${MOST}], there[${MOST}];
uniform float shadow, aside, reach, wet;
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  #define H(v) fract(sin(dot(v, vec2(127.1, 311.7))) * 43758.5453)
  return mix(mix(H(i), H(i + vec2(1, 0)), f.x), mix(H(i + vec2(0, 1)), H(i + vec2(1, 1)), f.x), f.y); }
/** What of them is at p, of the one who is so far across; \`low\`: where that one ends. */
vec4 seen(vec2 p, float middle, float broad, float low) { return p.y < 0. || p.y > min(1., low) || p.x < 0. || p.x > 1. || abs(p.x - middle) > broad ? vec4(0) : texture(people, p); }
void main() {
  vec4 own = texture(people, uv);
  vec3 c = texture(behind, uv).rgb;
  float wide = size.x / size.y, dark = 0.;
  float turn = fract(sin(dot(at, vec2(12.9898, 78.233))) * 43758.5453) * 6.2832;
  for (int n = 0; n < ${MOST}; n++) {
    float middle = who[n].x, foot = who[n].y, tall = who[n].z;
    if (who[n].w <= 0.) continue;
    // Their likeness in wet ground, upside down from their feet on, drawn out and broken up by what is uneven.
    if (wet > 0. && uv.y > foot && abs(uv.x - middle) < across[n] * 1.2) {
      float down = uv.y - foot;
      vec2 by = vec2((noise(vec2(uv.x * 46., uv.y * 210.)) - .5) * .010, (noise(uv * vec2(18., 120.)) - .5) * .02) * (1. + down * 5.);
      vec4 sum = vec4(0);
      for (int i = -4; i <= 4; i++) { vec4 one = seen(vec2(uv.x + by.x, foot - down * 1.03 + by.y + float(i) * (.0016 + down * .012)), middle, across[n], foot); sum += vec4(one.rgb * one.a, one.a); }
      sum /= 9.;
      float pools = mix(.55, 1., smoothstep(.3, .62, noise(uv * vec2(7. * wide, 26.) + 3.)));
      c = mix(c, c * .55 + (sum.a > .001 ? sum.rgb / sum.a : c) * .5, sum.a * there[n] * wet * .62 * pools * exp(-down / tall * 1.1));
    }
    // The shadow of what is so high up lies so far along; the farther, the softer.
    float up = (foot - uv.y) / reach, much = 0.;
    if (up > -.03 && up < tall * 1.05) {
      float far = .0015 + .022 * clamp(up / tall, 0., 1.);
      for (int i = 0; i < 20; i++) { float a = float(i) * 2.39996 + turn; vec2 off = vec2(cos(a), sin(a) * wide) * far * sqrt((float(i) + .5) / 20.);
        much += seen(vec2(uv.x - aside * (foot - uv.y) / wide, foot - max(up, 0.)) + off, middle, across[n], foot).a; }
      much = much / 20. * (1. - .6 * clamp(up / tall, 0., 1.)) * smoothstep(-.03, .0, up);
    }
    // Under their feet, where no light comes.
    vec2 near = vec2((uv.x - middle) * wide / (.075 * tall), (uv.y - foot + .004) / (.05 * tall));
    dark = max(dark, there[n] * max(much * .75, exp(-dot(near, near) * 1.6) * .95 * who[n].w));
  }
  c *= 1. - shadow * dark * vec3(.86, .82, .72);
  colour = vec4(mix(c, own.rgb, own.a), 1.);
}`

export function draw({ shade, params, figures, width, height }) {
  // Those whose feet are far out of the picture have no ground in it: it goes as they leave.
  const all = figures.filter(({ foot, share }) => share > 0 && foot > 0 && foot < height * GONE).slice(-MOST)
  if (all.length === 0) return
  const of = (each, none) => Array.from({ length: MOST }, (_, at) => (all[at] ? each(all[at]) : none))
  shade(GROUND, {
    who: of(({ x, y, width: across, foot, share }) => [(x + across / 2) / width, foot / height, (foot - y) / height, share], [0, 0, 1, 0]),
    across: of(({ width: across }) => across / 2 / width, 0),
    there: of(({ foot }) => Math.min(1, (GONE - foot / height) / (GONE - 1.02)), 0),
    shadow: params.shadow, aside: params.aside, reach: params.long, wet: params.wet,
  })
}
