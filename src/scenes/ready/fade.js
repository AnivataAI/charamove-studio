export const uses = ['before', 'after']

// One picture passes over into the next, whoever is in them too: evenly, as bright all the way.
const OVER = 'void main() { colour = vec4(mix(texture(before, uv).rgb, texture(after, uv).rgb, smoothstep(0., 1., progress)), 1.); }'

export const draw = ({ shade }) => shade(OVER)
