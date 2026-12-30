export const uses = ['behind', 'people']
export const params = {
  much: { name: { zh: '浓淡', ja: '濃さ', en: 'Clearness', ko: '농도' }, value: 0.65, min: 0, max: 1 },
  veil: { name: { zh: '云雾', ja: '雲', en: 'Cloud', ko: '구름' }, value: 0.6, min: 0, max: 1 },
  air: { name: { zh: '天色', ja: '空の色', en: 'Air', ko: '하늘 색' }, value: '#cfe2f7' },
  ends: { name: { zh: '下沿', ja: '下端', en: 'Fades at', ko: '아래쪽 끝' }, value: 0.8, min: 0.2, max: 1.2 },
}

// She as large as the sky and as far: seen through its air, clouds before her, and nothing of her below `ends`.
const SKY = `
uniform float much, veil, ends;
uniform vec3 air;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float value(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float clouds(vec2 p) { float sum = 0., share = .5; for (int i = 0; i < 5; i++) { sum += value(p) * share; p = p * 2.03 + vec2(17., 9.); share *= .5; } return sum; }
vec4 soft(vec2 p, float far) {
  vec4 sum = vec4(0);
  for (int i = 0; i < 14; i++) { float a = float(i) * 2.39996; vec4 one = texture(people, clamp(p + vec2(cos(a), sin(a) * size.x / size.y) * far * sqrt((float(i) + .5) / 14.), 0., 1.)); sum += vec4(one.rgb * one.a, one.a); }
  return sum / 14.;
}
void main() {
  vec3 sky = texture(behind, uv).rgb;
  vec4 one = soft(uv, .0016), wide = soft(uv, .024);
  float drift = clouds(vec2(uv.x * size.x / size.y * 1.6 - time * .05, uv.y * 3.4));
  float before = smoothstep(.42, .74, drift) * veil;
  float low = 1. - smoothstep(ends - .34, ends, uv.y + (drift - .5) * .3);
  vec3 her = one.a > .001 ? one.rgb / one.a : sky;
  // The farther, the more of the air's colour, and the less dark.
  her = mix(her, air, .3) * .9 + .1 * air;
  vec3 c = mix(sky, her, one.a * much * (1. - before * .85) * low);
  c += (vec3(1) - c) * max(0., wide.a - one.a) * .45 * low * much;
  colour = vec4(c, 1.);
}`

export const draw = ({ shade, params }) => shade(SKY, params)
