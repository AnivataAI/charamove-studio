export const uses = ['behind', 'people']
export const params = {
  on: { name: { zh: '映在', ja: '映る場所', en: 'In', ko: '비치는 곳' }, value: 'water', choices: ['water', 'glass'], names: { water: { zh: '水面', ja: '水面', en: 'Water', ko: '수면' }, glass: { zh: '玻璃', ja: 'ガラス', en: 'Glass', ko: '유리' } } },
  much: { name: { zh: '清晰度', ja: '濃さ', en: 'Clearness', ko: '선명도' }, value: 0.7, min: 0, max: 1 },
  move: { name: { zh: '波动', ja: '揺らぎ', en: 'Ripple', ko: '일렁임' }, value: 0.6, min: 0, max: 2 },
  over: { name: { zh: '倒置', ja: '上下反転', en: 'Upside down', ko: '위아래 뒤집기' }, value: false },
}

// She is not there: it is her likeness in water, stirred by drops, or in a pane of glass, before what is behind it.
const MOST = 6
const LIKE = `
uniform float much, move, over, glass;
uniform vec4 faces[${MOST}];
// How much of a face is here, by the middle of each and half its size, in shares of the picture.
float facesAt(vec2 p) {
  float sum = 0.;
  for (int i = 0; i < ${MOST}; i++) if (faces[i].z > 0.) sum = max(sum, 1. - smoothstep(.75, 1.35, length((p - faces[i].xy) / faces[i].zw)));
  return sum;
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec4 her(vec2 p) { if (over > .5) p.y = 1. - p.y; return texture(people, clamp(p, 0., 1.)); }
vec4 soft(vec2 p, float far) {
  vec4 sum = vec4(0);
  for (int i = 0; i < 12; i++) { float a = float(i) * 2.39996; vec4 one = her(p + vec2(cos(a), sin(a) * size.x / size.y) * far * sqrt((float(i) + .5) / 12.)); sum += vec4(one.rgb * one.a, one.a); }
  return sum / 12.;
}
void main() {
  float wide = size.x / size.y;
  if (glass > .5) {
    vec2 p = uv + vec2(sin(uv.y * 7. + time * 1.4), 0.) * .0018 * move;
    vec3 c = texture(behind, uv).rgb;
    // A pane has two faces: the second likeness lies beside the first.
    vec4 one = soft(p, .0012), two = soft(p + vec2(.007, .002), .002);
    float light = dot(c, vec3(.299, .587, .114)), share = much * mix(1., .5, smoothstep(.35, 1., light));
    // The lights beyond the pane go round a face, not over it: there no more than their dimmest is left.
    vec2 q = over > .5 ? vec2(p.x, 1. - p.y) : p;
    float face = facesAt(q) * one.a * smoothstep(0., .35, much);
    c = mix(c, c * min(1., .1 / max(light, 1e-3)), face);
    share = mix(share, much, face);
    c *= 1. - one.a * .5 * share;
    c = 1. - (1. - c) * (1. - one.rgb * share * .9);
    c = 1. - (1. - c) * (1. - two.rgb * share * .2);
    colour = vec4(c, 1.);
    return;
  }
  // Drops fall here and there, each a ring that goes outward and dies away.
  vec2 push = vec2(0);
  for (int i = 0; i < 6; i++) {
    float turn = time * .55 + float(i) / 6., born = fract(turn), of = floor(turn) * 7. + float(i);
    vec2 from = vec2(hash(vec2(of, 1.)), hash(vec2(of, 2.))), d = (uv - from) * vec2(wide, 1.);
    float far = length(d), front = far - born * .62;
    push += d / max(far, 1e-3) * sin(front * 95.) * exp(-front * front * 420.) * (1. - born) * (1. - born) * .011;
  }
  push += vec2(sin(uv.y * 34. + time * 3.) * .0021 + sin(uv.y * 77. - time * 2.1) * .0008, sin(uv.x * 21. - time * 2.3) * .0014);
  push *= move * vec2(1. / wide, 1.);
  vec2 p = uv + push;
  vec3 c = texture(behind, clamp(uv + push * .8, 0., 1.)).rgb;
  vec4 one = soft(p, .0018);
  vec3 likeness = one.a > .001 ? one.rgb / one.a : c;
  c = mix(c, likeness * vec3(.72, .8, 1.), one.a * much);
  // Where the water stands on edge it has the light of the sky.
  colour = vec4(c + dot(push, vec2(-.6, -.8)) * 22. * vec3(.55, .65, .85), 1.);
}`

export function draw({ shade, params, figures, width, height }) {
  const faces = Array.from({ length: MOST }, (_, at) => {
    const face = figures[at]?.face
    return face ? [(face.x + face.width / 2) / width, (face.y + face.height * 0.42) / height, face.width * 0.62 / width, face.height * 0.7 / height] : [0, 0, 0, 0]
  })
  shade(LIKE, { faces, much: params.much, move: params.move, over: params.over ? 1 : 0, glass: params.on === 'glass' ? 1 : 0 })
}
