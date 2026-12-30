export const uses = ['before', 'after']
export const params = {
  much: { name: { zh: '强度', ja: '強さ', en: 'Strength', ko: '강도' }, value: 1, min: 0.2, max: 2 },
  rate: { name: { zh: '跳动', ja: '刻み', en: 'Rate', ko: '변화 속도' }, value: 14, min: 4, max: 30, step: 1 },
}

// Bands torn aside and colours apart, most of all at the cut; it changes so many times a second.
const TORN = `
uniform float much, tick, near;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 seen(vec2 p, float next) { p = fract(p); return next > .5 ? texture(after, p).rgb : texture(before, p).rgb; }
void main() {
  float bands = 5. + floor(hash(vec2(tick, 1.)) * 14.);
  float band = floor(uv.y * bands + hash(vec2(tick, 2.)));
  float torn = step(1. - .75 * near, hash(vec2(band, tick)));
  float by = (hash(vec2(band, tick + 7.)) - .5) * .35 * near * torn * much;
  float next = step(.5, progress + (hash(vec2(band, tick + 3.)) - .5) * .7 * near);
  float apart = .018 * near * much * (hash(vec2(tick, 5.)) * 1.6 - .3);
  vec2 p = uv + vec2(by, 0);
  vec3 c = vec3(seen(p + vec2(apart, 0), next).r, seen(p, next).g, seen(p - vec2(apart, 0), next).b);
  vec2 block = floor(vec2(uv.x * 22., uv.y * 12.));
  float spoilt = step(1. - .05 * near * near * much, hash(block + tick));
  c = mix(c, seen(p + (vec2(hash(block + 3.), hash(block + 8.)) - .5) * .5, 1. - next).brg, spoilt);
  c += (hash(at + tick) - .5) * .16 * near * much;
  c *= 1. - .22 * near * step(.5, fract(at.y / 6.));
  colour = vec4(c, 1.);
}`

export function draw({ shade, params, progress, sum }) {
  const near = Math.max(0, 1.12 - Math.abs(progress * 2 - 1) * 1.24) ** 0.8
  shade(TORN, { much: params.much, tick: Math.floor(sum('rate')) + 1, near })
}
