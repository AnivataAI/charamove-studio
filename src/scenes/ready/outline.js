export const uses = ['picture', 'people']
export const params = {
  line: { name: { zh: '描边', ja: '縁取り', en: 'Line', ko: '윤곽선' }, value: '#ffffff' },
  wide: { name: { zh: '粗细', ja: '太さ', en: 'Width', ko: '굵기' }, value: 8, min: 0, max: 40, step: 1 },
  light: { name: { zh: '光晕', ja: '光', en: 'Glow', ko: '빛 번짐' }, value: '#7fd4ff' },
  much: { name: { zh: '光晕强度', ja: '光の強さ', en: 'Glow strength', ko: '빛 번짐 강도' }, value: 0.7, min: 0, max: 1.5 },
  beats: { name: { zh: '跟随拍子', ja: '拍に合わせる', en: 'With the beat', ko: '박자 따라가기' }, value: true },
}

// A line about her as a sticker has, and light that comes from behind her.
const ABOUT = `
uniform vec3 line, light;
uniform float wide, much;
void main() {
  float near = 0., lit = 0.;
  float turn = fract(sin(dot(at, vec2(12.9898, 78.233))) * 43758.5453) * 6.283;
  // By how much of her there is close by: single hairs are not gone round one by one.
  for (int i = 0; i < 40; i++) {
    float a = float(i) * 2.39996;
    near += texture(people, uv + vec2(cos(a), sin(a)) * sqrt((float(i) + .5) / 40.) * wide * 1.3 / size).a;
  }
  for (int i = 0; i < 28; i++) {
    float far = (float(i) + .5) / 28., a = float(i) * 2.39996 + turn;
    lit += texture(people, uv + vec2(cos(a), sin(a)) * far * .13 * size.y / size).a * (1. - far);
  }
  vec3 whole = texture(picture, uv).rgb, c = whole;
  c = 1. - (1. - c) * (1. - light * clamp(lit / 14. * much, 0., 1.));
  if (wide > 0.) c = mix(c, line, smoothstep(.1, .2, near / 40.));
  // None of it is on her.
  colour = vec4(mix(c, whole, texture(people, uv).a), 1.);
}`

export const draw = ({ shade, params, beat }) => shade(ABOUT, { ...params, much: params.much * (params.beats && beat.known ? 0.65 + 0.6 * beat.pulse : 1) })
