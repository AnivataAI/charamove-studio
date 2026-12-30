export const params = {
  sky: { name: { zh: '天空', ja: '空', en: 'Sky', ko: '하늘' }, value: '#12062b' },
  horizon: { name: { zh: '地平线', ja: '地平線', en: 'Horizon', ko: '지평선' }, value: '#ff5fa2' },
  line: { name: { zh: '线条', ja: '線', en: 'Lines', ko: '선' }, value: '#47e0ff' },
  speed: { name: { zh: '速度', ja: '速さ', en: 'Speed', ko: '속도' }, value: 1, min: 0, max: 4 },
  sun: { name: { zh: '太阳', ja: '太陽', en: 'Sun', ko: '태양' }, value: true },
  side: { name: { zh: '太阳位置', ja: '太陽の位置', en: 'Sun position', ko: '태양 위치' }, value: 0.2, min: 0, max: 1 },
  lit: { name: { zh: '角色受光', ja: 'キャラへの光', en: 'Light on character', ko: '캐릭터에 비치는 빛' }, value: 0.7, min: 0, max: 1 },
}

const GRID = `
uniform vec3 sky, horizon, line;
uniform float gone, side;
uniform bool sun;
void main() {
  float far = .58;
  vec2 p = vec2((at.x - size.x * .5) / size.y, uv.y);
  vec3 c = mix(sky, horizon, pow(clamp(1. - abs(p.y - far) * 1.9, 0., 1.), 3.) * .8);
  if (p.y > far) {
    float deep = .22 / (p.y - far);
    vec2 ground = vec2(p.x * deep * 5., deep * 5. + gone * 2.);
    vec2 soft = fwidth(ground) * 1.4 + .012;
    vec2 near = abs(fract(ground - .5) - .5);
    float lines = max(1. - smoothstep(0., soft.x, near.x), 1. - smoothstep(0., soft.y, near.y));
    c = mix(sky * .5, line, lines * exp(-deep * .35) * (.7 + .5 * pulse + .3 * low));
    c += horizon * exp(-(p.y - far) * 26.) * .7;
  } else if (sun) {
    vec2 q = p - vec2((side - .5) * size.x / size.y, far - .16);
    float disc = smoothstep(.25, .247, length(q) - .012 * pulse);
    float cut = step(.5 * smoothstep(-.02, .2, q.y), fract(q.y * 26. - time * .15));
    c = mix(c, mix(vec3(1., .82, .35), horizon, smoothstep(-.2, .16, q.y)), disc * max(cut, step(q.y, -.02)));
  }
  colour = vec4(c, 1.);
}`

export const draw = ({ shade, params, sum }) => shade(GRID, { ...params, gone: sum('speed') })

// Lit from where the sun stands.
export const light = ({ params: { sun, side, horizon, lit }, beat }) => ({ from: sun ? 170 - 160 * side : 90, colour: horizon, dark: '#5a45b0', strength: (sun ? 0.8 : 0.3) * lit, shade: 0.9 * lit, rim: (1.1 + 0.3 * beat.pulse) * lit, tint: 0.4 * lit })
