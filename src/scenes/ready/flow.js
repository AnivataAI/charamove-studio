export const params = {
  deep: { name: { zh: '底', ja: '下地', en: 'Base', ko: '바탕' }, value: '#1b1f4b' },
  warm: { name: { zh: '亮色', ja: '明るい色', en: 'Light', ko: '밝은 색' }, value: '#e87ba4' },
  cool: { name: { zh: '冷色', ja: '寒色', en: 'Cool', ko: '차가운 색' }, value: '#5a8dee' },
  speed: { name: { zh: '速度', ja: '速さ', en: 'Speed', ko: '속도' }, value: 1, min: 0, max: 4 },
  music: { name: { zh: '音乐', ja: '音楽', en: 'Music', ko: '음악' }, value: 0.5, min: 0, max: 1 },
  lit: { name: { zh: '角色受光', ja: 'キャラへの光', en: 'Light on character', ko: '캐릭터에 비치는 빛' }, value: 0.7, min: 0, max: 1 },
}

const FLOW = `
uniform vec3 deep, warm, cool;
uniform float gone, music;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float layers(vec2 p) {
  float sum = 0., part = .5;
  for (int i = 0; i < 4; i++) { sum += part * noise(p); p = p * 2.02 + 9.; part *= .5; }
  return sum;
}
void main() {
  vec2 p = at / size.y * 1.6;
  float t = gone * .06;
  vec2 bent = vec2(layers(p + t), layers(p + vec2(4.7, 1.3) - t));
  float flow = layers(p + 2.2 * bent + t * .7);
  vec3 c = mix(deep, cool, smoothstep(.25, .7, flow));
  c = mix(c, warm, smoothstep(.45, .85, bent.x + .25 * flow) * (.75 + music * low * .6));
  c *= .9 + .2 * flow + music * .12 * pulse;
  // Without this, slow gradients show steps.
  c += (hash(at + fract(time)) - .5) / 128.;
  colour = vec4(c, 1.);
}`

export const draw = ({ shade, params, sum }) => shade(FLOW, { ...params, gone: sum('speed') })

// Lit by its colours, more as the low notes come.
export const light = ({ params: { warm, cool, lit }, music }) => ({ from: 60, colour: warm, dark: cool, strength: (0.5 + 0.3 * music.low) * lit, shade: 0.8 * lit, rim: (0.9 + 0.4 * music.low) * lit, tint: 0.45 * lit })
