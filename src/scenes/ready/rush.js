export const uses = ['before', 'after']
export const params = {
  much: { name: { zh: '强度', ja: '強さ', en: 'Strength', ko: '강도' }, value: 1, min: 0.2, max: 2 },
  split: { name: { zh: '色散', ja: '色ずれ', en: 'Colour split', ko: '색 분리' }, value: 0.5, min: 0, max: 2 },
}

// Into the one picture, out of the other: both blurred toward her eyes, or the middle.
const RUSH = `
uniform vec2 middle;
uniform float near, blur, mixed, split;
vec3 seen(vec2 p) { return mix(texture(before, p).rgb, texture(after, p).rgb, mixed); }
void main() {
  vec3 sum = vec3(0);
  float jitter = fract(sin(dot(at, vec2(12.9898, 78.233))) * 43758.5453);
  vec2 from = (uv - middle) / near;
  for (int i = 0; i < 28; i++) {
    float far = 1. - blur * (float(i) + jitter) / 28.;
    sum += vec3(seen(middle + from * (far + split * blur * .12)).r, seen(middle + from * far).g, seen(middle + from * (far - split * blur * .12)).b);
  }
  colour = vec4(sum / 28., 1.);
}`

export function draw({ shade, params, progress, width, height, figure }) {
  const first = progress < 0.5
  const fast = (1 - Math.abs(progress * 2 - 1)) ** 2.4
  const face = figure?.face
  const middle = face ? [(face.x + face.width / 2) / width, (face.y + face.height * 0.4) / height] : [0.5, 0.5]
  // It goes nearer all along: the next one begins from farther off.
  const near = first ? 1 + 0.7 * fast * params.much : 1 / (1 + 0.35 * fast * params.much)
  shade(RUSH, { middle: middle.map(at => Math.min(0.8, Math.max(0.2, at))), near: Math.max(1, near), blur: Math.min(0.9, 0.42 * fast * params.much), mixed: Math.min(1, Math.max(0, (progress - 0.44) / 0.12)), split: params.split })
}
