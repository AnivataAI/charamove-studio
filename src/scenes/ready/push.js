export const uses = ['before', 'after']
export const params = {
  way: { name: { zh: '方向', ja: '方向', en: 'Direction', ko: '방향' }, value: 'left', choices: ['left', 'right', 'up', 'down'], names: { left: { zh: '左', ja: '左', en: 'Left', ko: '왼쪽' }, right: { zh: '右', ja: '右', en: 'Right', ko: '오른쪽' }, up: { zh: '上', ja: '上', en: 'Up', ko: '위' }, down: { zh: '下', ja: '下', en: 'Down', ko: '아래' } } },
  blur: { name: { zh: '拖影', ja: 'ブレ', en: 'Blur', ko: '잔상' }, value: 1, min: 0, max: 2 },
}

// The next picture pushes the one before out, blurred along the way while it is fast.
const PUSH = `
uniform vec2 way;
uniform float gone, speed;
vec3 seen(vec2 p) {
  vec2 q = p + way * gone;
  bool next = max(abs(q.x - .5), abs(q.y - .5)) > .5 && gone > 0.;
  return next ? texture(after, q - way).rgb : texture(before, q).rgb;
}
void main() {
  vec3 sum = vec3(0);
  float jitter = fract(sin(dot(at, vec2(12.9898, 78.233))) * 43758.5453) - .5;
  for (int i = 0; i < 24; i++) sum += seen(uv + way * speed * ((float(i) + jitter) / 23. - .5));
  colour = vec4(sum / 24., 1.);
}`
const WAYS = { left: [1, 0], right: [-1, 0], up: [0, 1], down: [0, -1] }
const soft = x => (x < 0.5 ? 16 * x ** 5 : 1 - (2 - 2 * x) ** 5 / 2)

export function draw({ shade, params, progress }) {
  const speed = (soft(Math.min(1, progress + 0.02)) - soft(Math.max(0, progress - 0.02))) / 0.04
  shade(PUSH, { way: WAYS[params.way], gone: soft(progress), speed: speed * 0.035 * params.blur })
}
