import {
  sin,
  abs,
  pow,
  sqrt,
  min,
  max,
  floor,
  round,
  lerp,
  clamp,
  fade,
  rng,
  ctx,
  grad,
  mark,
  blobShadow,
  field,
} from './canvas.mjs';
export function peaks(x, z) {
  let q = x + field(x * 3.8 + 60, z * 4.1) * 0.058,
    r = z + field(x * 4.1, z * 3.5 + 24) * 0.07;
  function crag(u, v, h, s, t) {
    let a = (q - u) / s,
      b = (r - v) / t;
    return h * max(0, 1 - Math.hypot(a, b)) ** 1.42;
  }
  let mass = max(
    crag(-0.02, -0.169, 0.584, 0.8, 0.88),
    crag(-0.51, -0.23, 0.373, 0.58, 0.74),
    crag(0.43, -0.29, 0.446, 0.58, 0.74),
    crag(0.8, 0.05, 0.301, 0.49, 0.59),
    crag(-0.76, 0.22, 0.213, 0.6, 0.4),
    crag(0.09, 0.28, 0.19, 0.6, 0.33),
  );
  let f = 0,
    scale = 0.127,
    a = q * 4 + 3.1,
    b = r * 4 - 11,
    prev = 1;
  for (let i = 0; i < 7; i++) {
    let raw = abs(field(a, b)),
      d = pow(1 - raw, 2.3) * prev;
    f += (d - 0.42) * scale;
    prev = clamp(d * 1.72 + 0.17);
    scale *= 0.51;
    let t = a * 0.81 - b * 1.87;
    a = a * 1.87 + b * 0.81 + 13;
    b = t - 6;
  }
  let rim = min((1 - abs(x)) * 3.6, (0.585 - abs(z)) * 4.1);
  return max(0.009, 0.036 + (mass + f * min(0.97, 0.47 + mass * 1.07)) * (0.72 + 0.28 * fade(rim, 0, 0.98)));
}
function meshField() {
  const nw = 421,
    nh = 247,
    L = nw * nh,
    vs = new Float32Array(L * 6),
    gz = new Float32Array(L),
    shadows = new Float32Array(L);
  for (let iz = 0; iz < nh; iz++)
    for (let ix = 0; ix < nw; ix++) {
      const i = iz * nw + ix,
        x = (ix / (nw - 1) - 0.5) * 2,
        z = (iz / (nh - 1) - 0.5) * 1.17,
        h = peaks(x, z);
      vs[6 * i] = x;
      vs[6 * i + 1] = z;
      vs[6 * i + 2] = gz[i] = h;
      const cast = max(ix > 0 ? shadows[i - 1] - 0.0045 : 0, iz > 0 && ix > 0 ? shadows[i - nw - 1] - 0.0066 : 0);
      shadows[i] = max(h, cast);
    }
  const R = rng(1977);
  for (let iz = 0; iz < nh; iz++)
    for (let ix = 0; ix < nw; ix++) {
      const i = iz * nw + ix,
        h = gz[i],
        dx = (gz[ix ? i - 1 : i] - gz[ix < nw - 1 ? i + 1 : i]) * 95,
        dz = (gz[iz ? i - nw : i] - gz[iz < nh - 1 ? i + nw : i]) * 95;
      let sun = clamp((1.05 - dx * 0.94 - dz * 0.63) / sqrt((1 + dx * dx + dz * dz) * 2.385));
      let ao = clamp(0.98 - (shadows[i] - h) * 6.3, 0.44, 1),
        ramp = clamp(0.19 + sun * 0.9) * ao;
      let moss = clamp(0.33 + field(ix * 0.055, iz * 0.047) * 0.21 + R() * 0.35);
      let shade = [22 + 42 * moss, 63 + 45 * moss, 49 + 34 * moss];
      let rock = fade(h * 1.04 + field(ix * 0.12, iz * 0.12) * 0.025 + R() * 0.016, 0.12, 0.39);
      let snow = fade(h + R() * 0.032 + sun * 0.047, 0.34, 0.54);
      for (let j = 0; j < 3; j++) {
        let body = lerp(shade[j], [142, 154, 132][j], rock);
        body = lerp(body, [245, 242, 210][j], snow);
        vs[6 * i + 3 + j] = (body * ramp + 0.095 * body + [4, 12, 16][j] + R() * 5) / 255;
      }
    }
  return { nw, nh, vs };
}
let topography = null;

// A software depth buffer keeps the terrain fully available offline.
export function surface(w, h, R, cam, rough, frame) {
  const { nw, nh, vs } = topography ??= meshField();
  const { ux, uz, vx, vz, down, up, cx, cy, s, project } = cam;
  const W = round(w * R),
    H = round(h * R);
  if (W <= 0 || H <= 0) return;
  // Reuse both canvases and the depth/vertex buffers for the whole orbit.
  if (!frame || frame.w !== w || frame.h !== h || frame.R !== R) {
    const texture = ctx(W, H);
    frame = {
      w, h, R, texture,
      paint: ctx(w, h, R),
      img: texture.createImageData(W, H),
      depths: new Float32Array(W * H),
      vtx: new Float32Array((vs.length / 6) * 3),
    };
  }
  const { texture, paint, img, depths, vtx } = frame;
  const data = img.data;
  data.fill(0);
  depths.fill(-20);
  const step = rough ? 3 : 1,
    S = s * R;
  function push(i) {
    let a = i * 6,
      x = vs[a],
      z = vs[a + 1],
      y = vs[a + 2],
      deep = vx * x + vz * z;
    vtx[i * 3] = cx * R + (ux * x + uz * z) * S;
    vtx[i * 3 + 1] = cy * R + (deep * down - y * up) * S;
    vtx[i * 3 + 2] = deep * up + y * down;
  }
  for (let z = 0; z < nh; z += step) for (let x = 0; x < nw; x += step) push(z * nw + x);
  function tri(a, b, d) {
    const A = a * 3,
      B = b * 3,
      D = d * 3,
      x = vtx[A],
      y = vtx[A + 1],
      bx = vtx[B],
      by = vtx[B + 1],
      dx = vtx[D],
      dy = vtx[D + 1];
    const u = bx - x,
      v = by - y,
      f = dx - x,
      g = dy - y,
      area = u * g - f * v;
    if (area <= 0.00001) return;
    let inv = 1 / area;
    const x0 = max(0, Math.ceil(min(x, bx, dx))),
      x1 = min(W - 1, floor(max(x, bx, dx)));
    const y0 = max(0, Math.ceil(min(y, by, dy))),
      y1 = min(H - 1, floor(max(y, by, dy)));
    if (x0 > x1 || y0 > y1) return;
    const a6 = a * 6,
      b6 = b * 6,
      d6 = d * 6;
    for (let j = y0; j <= y1; j++) {
      let yy = j - y;
      for (let i = x0; i <= x1; i++) {
        const xx = i - x;
        let l = (xx * g - yy * f) * inv,
          k = (yy * u - xx * v) * inv,
          m = 1 - l - k;
        if (m < -0.00002 || l < -0.00002 || k < -0.00002) continue;
        let idx = j * W + i,
          deep = vtx[A + 2] * m + vtx[B + 2] * l + vtx[D + 2] * k;
        if (deep < depths[idx]) continue;
        depths[idx] = deep;
        idx *= 4;
        let altitude = vs[a6 + 2] * m + vs[b6 + 2] * l + vs[d6 + 2] * k;
        let line = altitude * 58.4;
        const topo = max(0, 1 - abs(line - round(line)) * 7.3) * (round(line) % 5 === 0 ? 36 : 17);
        const glint = ((i * 293 + 341 * j + i * j * 79) & 31) * 0.34 - 5;
        for (let q = 0; q < 3; q++) {
          const col = vs[a6 + 3 + q] * m + vs[b6 + 3 + q] * l + vs[d6 + 3 + q] * k;
          data[idx + q] = 255 * col + topo + glint;
        }
        data[idx + 3] = 255;
      }
    }
  }
  for (let iz = 0; iz < nh - 1; iz += step)
    for (let ix = 0; ix < nw - 1; ix += step) {
      const a = iz * nw + ix,
        b = a + step,
        c = a + nw * step,
        d = c + step;
      tri(a, b, c);
      tri(c, b, d);
    }
  texture.putImageData(img, 0, 0);
  paint.clearRect(0, 0, w, h);
  blobShadow(paint, cx, cy + 0.327 * s, s * 1.32, s * 0.36, '#000c099f');
  let corners = [
    [-1, -0.585],
    [1, -0.585],
    [1, 0.585],
    [-1, 0.585],
  ];
  for (let e = 0; e < 4; e++) {
    let a = corners[e],
      b = corners[(e + 1) % 4];
    if ((a[0] + b[0]) * vx + (a[1] + b[1]) * vz < 0) continue;
    const n = e % 2 === 0 ? nw - 1 : nh - 1;
    let lip = [],
      base = [];
    for (let i = 0; i <= n; i++) {
      let x = lerp(a[0], b[0], i / n),
        z = lerp(a[1], b[1], i / n),
        k = round((x + 1) * 0.5 * (nw - 1)) + nw * round((z / 1.17 + 0.5) * (nh - 1));
      lip.push(project(x, z, vs[k * 6 + 2]));
      base.push(project(x, z, -0.086));
    }
    paint.save();
    const p0 = base[0],
      p1 = base.at(-1),
      a0 = e % 2 ? '#192b26' : '#223934';
    let grad0 = grad(paint, p0[0], p0[1], p1[0], p1[1], a0, '#2a463b', a0);
    mark(paint, [...lip, ...base.slice().reverse()], '#93b59370', 0.8, grad0, true);
    paint.clip();
    for (let i = -5; i < 21; i++) {
      let line = [];
      for (let j = 0; j <= n; j += 2) {
        const x = lerp(a[0], b[0], j / n),
          z = lerp(a[1], b[1], j / n);
        line.push(project(x, z, 0.015 * i + sin(j * 0.012 + e) * 0.008 + field(j * 0.11, i * 0.087) * 0.005));
      }
      mark(paint, line, i % 3 === 0 ? '#77897098' : '#9ac8b035', i % 3 === 0 ? 1 : 0.66);
    }
    mark(paint, base, '#a7cc875a', 2);
    paint.restore();
  }
  paint.drawImage(texture.canvas, 0, 0, w, h);
  return frame;
}
