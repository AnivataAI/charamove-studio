export const uses = ['picture']
export const params = {
  warm: { name: { zh: '冷暖', ja: '色温', en: 'Warmth', ko: '색온도' }, value: 0.25, min: -1, max: 1 },
  contrast: { name: { zh: '对比', ja: 'コントラスト', en: 'Contrast', ko: '대비' }, value: 0.15, min: -0.5, max: 1 },
  colourful: { name: { zh: '鲜艳', ja: '彩度', en: 'Saturation', ko: '채도' }, value: 1, min: 0, max: 2 },
  grain: { name: { zh: '颗粒', ja: '粒子', en: 'Grain', ko: '입자' }, value: 0.4, min: 0, max: 1 },
  dark: { name: { zh: '暗角', ja: '周辺減光', en: 'Vignette', ko: '비네트' }, value: 0.5, min: 0, max: 1 },
  bloom: { name: { zh: '柔光', ja: 'にじみ', en: 'Bloom', ko: '번짐' }, value: 0.4, min: 0, max: 1 },
}

const FILM = `
uniform float warm, contrast, colourful, grain, dark, bloom, tick;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 c = texture(picture, uv).rgb;
  if (bloom > 0.) {
    vec3 lit = vec3(0);
    float turn = hash(at) * 6.283;
    for (int i = 0; i < 32; i++) {
      float far = sqrt((float(i) + .5) / 32.), a = float(i) * 2.39996 + turn;
      vec3 there = texture(picture, uv + vec2(cos(a), sin(a)) * far * .035 * size.y / size).rgb;
      lit += there * smoothstep(.72, 1., dot(there, vec3(.299, .587, .114)));
    }
    c = 1. - (1. - c) * (1. - lit / 32. * bloom * .7);
  }
  c = mix(vec3(dot(c, vec3(.299, .587, .114))), c, colourful);
  c *= 1. + warm * vec3(.12, .02, -.14);
  c = mix(c, smoothstep(0., 1., c), contrast);
  // Its darkest is not black, and what is dark goes a little to blue.
  c = mix(c, c * .94 + vec3(.02, .024, .034), .7);
  vec2 q = (uv - .5) * vec2(1., .9);
  c *= 1. - dark * .75 * smoothstep(.12, .62, dot(q, q) * 1.6);
  float g = hash(floor(at / 1.5) + tick * 17.) + hash(floor(at / 1.5) + tick * 31.) - 1.;
  c += g * grain * .11 * (1. - .6 * dot(c, vec3(.333)));
  colour = vec4(c, 1.);
}`

export const draw = ({ shade, params, time }) => shade(FILM, { ...params, tick: Math.floor(time * 24) % 97 })
