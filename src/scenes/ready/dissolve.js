export const uses = ['before', 'after']
export const params = {
  edge: { name: { zh: '边缘颜色', ja: '縁の色', en: 'Edge', ko: '가장자리 색' }, value: '#ffd9a0' },
  glow: { name: { zh: '边缘亮度', ja: '縁の明るさ', en: 'Edge light', ko: '가장자리 밝기' }, value: 0.8, min: 0, max: 2 },
  grain: { name: { zh: '碎度', ja: '細かさ', en: 'Grain', ko: '조각 세밀함' }, value: 5, min: 1, max: 20 },
}

// The next picture eats into the one before, along the lines of a noise. Its edge is lit only where the two differ: her
// face stays clear while she stands there in both.
const MELT = `
uniform vec3 edge;
uniform float glow, grain;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float value(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 p = at / size.y * grain;
  float n = value(p) * .55 + value(p * 2.3 + 9.) * .28 + value(p * 5.1 + 3.) * .17;
  n = smoothstep(.12, .88, n);
  float done = mix(-.08, 1.08, progress);
  float gone = smoothstep(n - .015, n + .015, done);
  vec3 one = texture(before, uv).rgb, other = texture(after, uv).rgb;
  float rim = exp(-abs(done - n) * 42.) * glow * smoothstep(.04, .3, distance(one, other)) * smoothstep(0., .08, progress) * smoothstep(1., .92, progress);
  colour = vec4(mix(one, other, gone) + edge * rim, 1.);
}`

export const draw = ({ shade, params }) => shade(MELT, params)
