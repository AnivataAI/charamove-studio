export const uses = ['behind', 'people']
export const params = {
  blur: { name: { zh: '虚化', ja: 'ぼけ', en: 'Blur', ko: '흐림' }, value: 0.5, min: 0, max: 1 },
  bright: { name: { zh: '背景亮度', ja: '背景の明るさ', en: 'Brightness', ko: '배경 밝기' }, value: 0.95, min: 0.2, max: 1.5 },
  comes: { name: { zh: '渐入', ja: 'フェードイン', en: 'Comes in', ko: '페이드 인' }, value: 0.6, min: 0, max: 3 },
}

// What stands behind her out of focus, its lights round; she stays sharp. Twice over: the second takes the first's grain.
const SOFT = `
uniform sampler2D from;
uniform float far, bright, turned;
void main() {
  vec3 sum = vec3(0);
  float all = 0.;
  for (int i = 0; i < 48; i++) {
    float r = sqrt((float(i) + .5) / 48.), a = float(i) * 2.39996 + turned;
    vec3 c = texture(from, uv + vec2(cos(a), sin(a)) * r * far * size.y / size).rgb;
    float w = .35 + pow(max(c.r, max(c.g, c.b)), 4.) * 2.;
    sum += c * w;
    all += w;
  }
  colour = vec4(sum / all * bright, 1.);
}`
const HER = 'void main() { vec4 c = texture(people, uv); colour = c.a > 0. ? vec4(c.rgb, c.a) : vec4(0); }'

export const setup = ({ width, height, scale }) => ({ page: new OffscreenCanvas(Math.ceil(width * scale / 2), Math.ceil(height * scale / 2)) })
export function draw({ shade, gl, params, time, behind }, { page }) {
  const far = params.blur * 0.06 * Math.min(1, params.comes > 0 ? time / params.comes : 1)
  shade(SOFT, { from: behind, far: Math.max(0.0001, far), bright: params.bright, turned: 0 })
  page.getContext('2d').drawImage(gl.canvas, 0, 0, page.width, page.height)
  shade(SOFT, { from: page, far: Math.max(0.0001, far * 0.28), bright: 1, turned: 1.3 })
  shade(HER)
}
