import {
  sin, abs, sqrt, min, max, floor, round, lerp, clamp, fade, rng, ctx, grad, mark, blobShadow, field,
} from './canvas.mjs';
import { columns as nw, rows as nh, gridX, gridZ, heightAt, infer } from './landform.mjs';
import { terrainSource } from './dem.mjs';
import { gpuSurface } from './relief-gl.mjs';

// Vertical exaggeration is for the maquette only. Route metrics and
// grades always come from the original profile, never the rendered mesh.
export function meshField(meters, geo) {
  const L = nw * nh, vs = new Float32Array(L * 6), gz = new Float32Array(L), shadows = new Float32Array(L);
  let low = Infinity, high = -Infinity;
  for (const value of meters) {
    low = min(low, value);
    high = max(high, value);
  }
  const scale = min(.42 / max(150, high - low), geo ? 16 / (111320 * geo.latStep) : Infinity);
  for (let iz = 0; iz < nh; iz++)
    for (let ix = 0; ix < nw; ix++) {
      const i = iz * nw + ix, h = .014 + (meters[i] - low) * scale;
      vs[6 * i] = gridX(ix);
      vs[6 * i + 1] = gridZ(iz);
      vs[6 * i + 2] = gz[i] = h;
      const cast = max(ix > 0 ? shadows[i - 1] - 0.003 : 0, iz > 0 && ix > 0 ? shadows[i - nw - 1] - 0.004 : 0);
      shadows[i] = max(h, cast);
    }
  const R = rng(1977);
  for (let iz = 0; iz < nh; iz++)
    for (let ix = 0; ix < nw; ix++) {
      const i = iz * nw + ix, h = gz[i],
        dx = (gz[ix ? i - 1 : i] - gz[ix < nw - 1 ? i + 1 : i]) * 115,
        dz = (gz[iz ? i - nw : i] - gz[iz < nh - 1 ? i + nw : i]) * 115;
      const sun = clamp((.83 - dx - dz * .68) / sqrt((1 + dx * dx + dz * dz) * 2.15));
      const shade = clamp(1 - (shadows[i] - h) * 9, .38, 1);
      const moss = field(ix * .045, iz * .045) * .14 + R() * .09;
      const light = (.17 + sun * .83) * shade;
      const stone = fade(h + moss * .34 + .04 * min(1, abs(dx) + abs(dz)), .2, .54);
      const tint = clamp(h * 1.8 + moss);
      vs[6 * i + 3] = (7 + lerp(18 + 100 * tint, 222, stone) * light + 32 * sun ** 4) / 255;
      vs[6 * i + 4] = (25 + lerp(77 + 74 * tint, 207, stone) * light + 32 * sun ** 4) / 255;
      vs[6 * i + 5] = (24 + lerp(53 + 19 * tint, 167, stone) * light) / 255;
    }
  return { vs, gz };
}
// A software depth buffer keeps the terrain fully available offline.
function surface(w, h, R, cam, rough, frame, from, to, mix) {
  let { vs } = from;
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
      blend: new Float32Array(vs.length),
      vtx: new Float32Array((vs.length / 6) * 3),
    };
  }
  const { texture, paint, img, depths, vtx, blend } = frame;
  if (to) {
    for (let i = 0; i < vs.length; i++) blend[i] = lerp(vs[i], to.vs[i], mix);
    vs = blend;
  }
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
    for (let i = 0; i <= n; i += step) {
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
      for (let j = 0; j <= n; j += 2 * step) {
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

export function terrainScene(canvas, path, s, onLevel) {
  let mesh = meshField(infer(path, s.profile), path.geo);
  const opened = performance.now();
  let pending, target, elapsed = 0, mix = 0, lastKey, frame;
  const source = terrainSource(path.geo, s.storage, layer => {
    pending = layer;
    s.request();
  });
  let gpu = gpuSurface(canvas);
  function lost() {
    gpu = null;
    lastKey = null;
    canvas.hidden = true;
    s.request();
  }
  canvas.addEventListener('webglcontextlost', lost);
  function retry() {
    source.cancel();
    s.request();
  }
  window.addEventListener('online', retry);
  function elevation(x, z, step = 1) {
    const a = heightAt(mesh.gz, x, z, step);
    return target ? lerp(a, heightAt(target.gz, x, z, step), mix) : a;
  }
  function project(camera, rough) {
    const step = !gpu && (rough || target) ? 3 : 1;
    return path.vertices.map(([x, z]) => camera.project(x, z, elevation(x, z, step)));
  }
  // Pause both the terrain and the projected line while a finger is down.
  // Pending downloads may complete, but cannot move a hit target.
  function advance(dt) {
    if (pending && !target) {
      target = meshField(pending.heights, path.geo);
      onLevel(pending.z);
      elapsed = pending.warm && performance.now() - opened < 200 ? .72 : 0;
      pending = null;
    }
    if (!target) return false;
    elapsed += dt;
    mix = s.reduced ? 1 : fade(elapsed, 0, .72);
    if (mix === 1) {
      mesh = target;
      target = null;
      mix = 0;
    }
    lastKey = null;
    return !!(target || pending);
  }
  function draw(c, w, h, d, camera, rough, opacity) {
    const ratio = min(d, 2, 2100 / w);
    const key = [w, h, ratio, camera.cx, camera.cy, camera.s, camera.ux, camera.uz, camera.down, rough].join('/');
    if (gpu) canvas.style.opacity = opacity;
    if (!opacity) return;
    if (key !== lastKey) {
      if (gpu) gpu.draw(w, h, ratio, camera, mesh, target, mix);
      else {
        const resolution = rough || target ? min(d, 1.26, 820 / w) : ratio;
        frame = surface(w, h, resolution, camera, rough || !!target, frame, mesh, target, mix);
      }
      lastKey = key;
    }
    if (!gpu) {
      c.globalAlpha = opacity;
      c.drawImage(frame.paint.canvas, 0, 0, w, h);
      c.globalAlpha = 1;
    }
  }
  return {
    advance, draw, project, elevation,
    load: source.update,
    cancel: source.cancel,
    destroy() {
      source.cancel();
      window.removeEventListener('online', retry);
      canvas.removeEventListener('webglcontextlost', lost);
      gpu?.destroy();
    },
  };
}
