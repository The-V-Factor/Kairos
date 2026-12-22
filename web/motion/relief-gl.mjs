import { columns, rows } from './landform.mjs';

const count = columns * rows;
const vertex = `#version 300 es
layout(location=0) in vec3 p0;
layout(location=1) in vec3 c0;
layout(location=2) in vec3 p1;
layout(location=3) in vec3 c1;
uniform vec4 camera, screen;
uniform float progress;
out vec3 color, pos;
flat out int wall;
void main() {
  pos = mix(p0, p1, progress);
  color = mix(c0, c1, progress);
  wall = gl_VertexID >= ${count} ? 1 : 0;
  float depth = dot(pos.xy, vec2(-camera.y, camera.x));
  vec2 point = vec2(dot(pos.xy, camera.xy), depth * camera.z - pos.z * camera.w);
  gl_Position = vec4(screen.xy + screen.zw * point, -.5 * (depth * camera.w + pos.z * camera.z), 1.);
}`;
const fragment = `#version 300 es
precision highp float;
in vec3 color, pos;
flat in int wall;
out vec4 paint;
float line(float v) {
  float width = max(.0001, fwidth(v));
  return (1. - smoothstep(.0, width, abs(fract(v + .5) - .5))) * (1. - smoothstep(.4, 1., width));
}
void main() {
  vec3 seed = fract(floor(pos * 2400.) * vec3(.1031, .1030, .0973));
  seed += dot(seed, seed.yzx + 33.33);
  float grain = fract((seed.x + seed.y) * seed.z) - .5;
  float h = pos.z * 60.;
  vec3 ink = color + grain * .052 + vec3(1.,1.,.65) * (.105 * line(h) + .15 * line(h / 5.));
  if (wall == 1) {
    float stripe = h + .32 * sin(7. * pos.x + 8. * pos.y) + .16 * sin(23. * pos.x - 13. * pos.y);
    ink = vec3(.065, .164, .134) + .095 * color + .022 * grain + vec3(.23,.25,.12) * line(stripe);
  }
  paint = vec4(ink, 1.);
}`;

// Duplicate the perimeter for the cut sides so each face has a single material.
function geometry() {
  const edge = [];
  for (let x = 0; x < columns; x++) edge.push(x);
  for (let y = 1; y < rows; y++) edge.push((y + 1) * columns - 1);
  for (let x = columns - 2; x >= 0; x--) edge.push(count - columns + x);
  for (let y = rows - 2; y >= 0; y--) edge.push(y * columns);
  const ids = new Uint32Array(6 * ((columns - 1) * (rows - 1) + edge.length));
  let at = 0;
  function quad(a, b, c, d) {
    ids[at++] = a; ids[at++] = b; ids[at++] = c;
    ids[at++] = c; ids[at++] = b; ids[at++] = d;
  }
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < columns - 1; i++) {
    const k = j * columns + i;
    quad(k, k + 1, k + columns, k + columns + 1);
  }
  for (let i = 0; i < edge.length; i++) {
    const a = count + i * 2, b = count + ((i + 1) % edge.length) * 2;
    quad(a, b, a + 1, b + 1);
  }
  return { edge, ids };
}

export function gpuSurface(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, powerPreference: 'low-power' });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  const { edge, ids } = geometry();
  const data = new Float32Array(6 * (count + edge.length * 2));
  const index = gl.createBuffer(), slots = [gl.createBuffer(), gl.createBuffer()];
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ids, gl.STATIC_DRAW);
  const [camera, screen, progress] = ['camera', 'screen', 'progress'].map(name => gl.getUniformLocation(program, name));
  const uploaded = [];
  function bind(slot, mesh, input) {
    gl.bindBuffer(gl.ARRAY_BUFFER, slots[slot]);
    if (uploaded[slot] !== mesh) {
      data.set(mesh.vs);
      let offset = mesh.vs.length;
      for (const k of edge) {
        data.copyWithin(offset, k * 6, k * 6 + 6);
        data.copyWithin(offset + 6, k * 6, k * 6 + 6);
        data[offset + 8] = -.086;
        offset += 12;
      }
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      uploaded[slot] = mesh;
    }
    for (let i = 0; i < 2; i++) {
      const location = input * 2 + i;
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 24, i * 12);
    }
  }
  return {
    draw(w, h, d, cam, from, to, mix) {
      const width = Math.round(w * d), height = Math.round(h * d);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      if (uploaded[1] === from && uploaded[0] !== from) {
        slots.reverse();
        uploaded.reverse();
      }
      bind(0, from, 0);
      bind(to ? 1 : 0, to ?? from, 1);
      gl.viewport(0, 0, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform4f(camera, cam.ux, cam.uz, cam.down, cam.up);
      gl.uniform4f(screen, 2 * cam.cx / w - 1, 1 - 2 * cam.cy / h, 2 * cam.s / w, -2 * cam.s / h);
      gl.uniform1f(progress, mix);
      gl.drawElements(gl.TRIANGLES, ids.length, gl.UNSIGNED_INT, 0);
    },
    destroy() {
      for (const buffer of [index, ...slots]) gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
