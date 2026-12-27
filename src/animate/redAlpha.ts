// A picture that is seen as far as another is red: what a canvas has no way of its own to make. Of a page as large as the
// film for each frame, so the graphics card does it.

const VERTEX = `#version 300 es
out vec2 uv;
void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); uv=vec2(p.x*.5+.5,.5-p.y*.5); gl_Position=vec4(p,0,1); }`
const FRAGMENT = `#version 300 es
precision mediump float; uniform sampler2D page; in vec2 uv; out vec4 seen;
void main(){ seen=vec4(0,0,0,texture(page,uv).r); }`

/** Its page is let go of; it is made again where it is needed. */
export function dropAlpha(): void {
  if (gl) [gl.canvas.width, gl.canvas.height] = [1, 1]
}

let gl: WebGL2RenderingContext | null = null
/** Not to be asked for again: there is none here. */
let none = false

function ready(): WebGL2RenderingContext | null {
  if (gl && !gl.isContextLost()) return gl
  if (none) return null
  gl = new OffscreenCanvas(1, 1).getContext('webgl2', { antialias: false, depth: false })
  if (!gl) return none = true, null
  const program = gl.createProgram()!
  for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(kind)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return none = true, gl = null
  gl.useProgram(program)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, name, value)
  // As much red as is seen of it, not as red as it is where it is hardly seen.
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  return gl
}

/** `page` seen as far as it is red; to be drawn at once. */
export function redAlpha(page: OffscreenCanvasRenderingContext2D): CanvasImageSource {
  const { canvas } = page
  const { width, height } = canvas
  const on = ready()
  if (on) {
    if (on.canvas.width !== width || on.canvas.height !== height) [on.canvas.width, on.canvas.height] = [width, height]
    on.viewport(0, 0, width, height)
    on.texImage2D(on.TEXTURE_2D, 0, on.RGBA, on.RGBA, on.UNSIGNED_BYTE, canvas)
    on.drawArrays(on.TRIANGLES, 0, 3)
    if (!on.isContextLost()) return on.canvas
  }
  const pixels = page.getImageData(0, 0, width, height)
  const { data } = pixels
  for (let at = 0; at < data.length; at += 4) data[at + 3] = Math.round(data[at] * data[at + 3] / 255)
  page.putImageData(pixels, 0, 0)
  return canvas
}
