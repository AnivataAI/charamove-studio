export const uses = ['before', 'after']
export const params = {
  hold: { name: { zh: '闭合时长', ja: '閉じる長さ', en: 'Shut for', ko: '감는 시간' }, value: 0.12, min: 0, max: 1, step: 0.01 },
  from: { name: { zh: '闭合位置', ja: '閉じる高さ', en: 'Shuts at', ko: '감는 위치' }, value: 0.46, min: 0, max: 1, step: 0.01 },
  to: { name: { zh: '睁开位置', ja: '開く高さ', en: 'Opens at', ko: '뜨는 위치' }, value: 0.46, min: 0, max: 1, step: 0.01 },
  colour: { name: { zh: '颜色', ja: '色', en: 'Colour', ko: '색' }, value: '#150d13' },
}

// The film is what someone sees, and they blink: both lids come down out of focus, the cut is while they are shut, and
// they open on the next. `hold`: how long (s) they stay shut; `from`, `to`: how high up the picture the slit is.
const LIDS = `
uniform float open, slit, later;
uniform vec3 lid;
vec3 seen(vec2 p) { return mix(texture(before, p).rgb, texture(after, p).rgb, later); }
void main() {
  float shut = 1. - open, wide = size.x / size.y;
  // Out of focus as they shut: over a disc of points, each turned by where it is, so that no rings show.
  float turn = fract(sin(dot(at, vec2(12.9898, 78.233))) * 43758.5453) * 6.2832, far = .016 * shut * shut;
  vec3 sum = vec3(0);
  for (int i = 0; i < 24; i++) {
    float angle = float(i) * 2.39996 + turn;
    sum += seen(clamp(uv + vec2(cos(angle), sin(angle) * wide) * far * sqrt((float(i) + .5) / 24.), 0., 1.));
  }
  // The upper lid comes most of the way and is the more bent; the lower one meets it.
  float x = (uv.x - .5) * 2., bend = x * x * (.3 + .7 * open);
  float upper = mix(slit, -.35, open) + .22 * bend, lower = mix(slit, 1.25, open) - .1 * bend;
  float soft = mix(.03, .12, open);
  float between = smoothstep(upper - soft, upper + soft, uv.y) * (1. - smoothstep(lower - soft, lower + soft, uv.y)) * smoothstep(0., .08, open);
  float edge = (uv.y - upper - soft) / .06, lashes = exp(-edge * edge) * .4 * shut;
  colour = vec4(mix(lid, sum / 24. * (1. - lashes), between), 1.);
}`

export function draw({ shade, params, time, cut, duration }) {
  const { hold, from, to, colour } = params
  const half = Math.min(hold / 2, 0.45 * Math.min(cut, duration - cut))
  const first = time < cut
  const share = Math.min(1, Math.max(0, first ? (cut - half - time) / (cut - half) : (time - cut - half) / (duration - cut - half)))
  // Shut faster than they open.
  const open = first ? 1 - (1 - share) ** 2.2 : share * share * (3 - 2 * share)
  shade(LIDS, { open, slit: first ? from : to, later: first ? 0 : 1, lid: colour })
}
