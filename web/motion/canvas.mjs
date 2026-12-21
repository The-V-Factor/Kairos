const PI = Math.PI,
  TAU = 2 * PI,
  { sin, cos, abs, pow, sqrt, min, max, floor, round } = Math;
const lerp = (a, b, t) => a + (b - a) * t,
  clamp = (v, lo = 0, hi = 1) => max(lo, min(hi, v)),
  norm = (t, a, b) => clamp((t - a) / (b - a)),
  smooth = (t) => t * t * (3 - 2 * t),
  fade = (t, a, b) => smooth(norm(t, a, b)),
  out = (t) => 1 - (1 - t) ** 3;
const mono = 'Menlo,Consolas,monospace',
  din = '"DIN Condensed","Avenir Next Condensed","Arial Narrow",Impact,sans-serif',
  wide = '"Arial Black",Arial,sans-serif',
  sans = '-apple-system,BlinkMacSystemFont,"PingFang SC",system-ui,sans-serif';
function rng(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function ctx(w, h, d = 1, read = false) {
  const el = document.createElement('canvas');
  el.width = round(w * d);
  el.height = round(h * d);
  let c = el.getContext('2d', { willReadFrequently: read });
  c.scale(d, d);
  c.lineCap = c.lineJoin = 'round';
  return c;
}
function clearCanvas(el, lim = 2) {
  const w = el.clientWidth,
    h = el.clientHeight,
    d = min(lim, window.devicePixelRatio || 1);
  if (el.width !== round(w * d) || el.height !== round(h * d)) {
    el.width = round(w * d);
    el.height = round(h * d);
  }
  const c = el.getContext('2d');
  c.setTransform(d, 0, 0, d, 0, 0);
  c.clearRect(0, 0, w, h);
  c.lineCap = c.lineJoin = 'round';
  return { c, w, h, d };
}
function gradient(g, a) {
  a.forEach((stop, i) => {
    if (typeof stop === 'string') g.addColorStop(i / (a.length - 1), stop);
    else g.addColorStop(...stop);
  });
  return g;
}
const grad = (c, x, y, X, Y, ...a) => gradient(c.createLinearGradient(x, y, X, Y), a);
const xg = (c, x, X, ...a) => grad(c, x, 0, X, 0, ...a),
  yg = (c, y, Y, ...a) => grad(c, 0, y, 0, Y, ...a);
const rad = (c, x, y, r, ...a) => gradient(c.createRadialGradient(x, y, 0, x, y, r), a);
function ink(c, fill, stroke, lw) {
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lw || 1;
    c.stroke();
  }
}
function art(c, s, f, b, l) {
  const p = typeof s === 'string' ? new Path2D(s) : s;
  if (f) {
    c.fillStyle = f;
    c.fill(p);
  }
  if (b) {
    c.strokeStyle = b;
    c.lineWidth = l || 1;
    c.stroke(p);
  }
  return p;
}
function box(c, x, y, w, h, r, f, b, l) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  ink(c, f, b, l);
}
function disk(c, x, y, r, f, b, l) {
  if (r <= 0) return;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  ink(c, f, b, l);
}
function oval(c, x, y, w, h, f, b, l) {
  if (w <= 0 || h <= 0) return;
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, TAU);
  ink(c, f, b, l);
}
function mark(c, ps, s, l = 1, f = null, close = false) {
  c.beginPath();
  ps.forEach(([x, y]) => c.lineTo(x, y));
  if (close) c.closePath();
  ink(c, f, s, l);
}
function words(c, str, x, y, color, size, font = sans, weight = 600, align = 'left', italic = false) {
  c.fillStyle = color;
  c.font = (italic ? 'italic ' : '') + weight + ' ' + size + 'px ' + font;
  c.textAlign = align;
  c.fillText(str, x, y);
}
function fitted(c, str, x, y, w, h, color, font = wide, weight = 900, skew = 0) {
  c.save();
  c.font = weight + ' 100px ' + font;
  const q = c.measureText(str);
  c.translate(x, y + h);
  c.transform(w / q.width, 0, -skew, h / (q.actualBoundingBoxAscent || 74), 0, 0);
  c.textAlign = 'left';
  c.fillStyle = color;
  c.fillText(str, 0, 0);
  c.restore();
}
const logoPath = 'M0 0H8V13L21 0H32L16 15L33 32H22L8 18V32H0Z';
function logo(c, x, y, w, body, accent = body) {
  c.save();
  c.translate(x, y);
  c.scale(w / 33, w / 33);
  art(c, logoPath, body);
  art(c, 'M8 13L21 0H32L13 18Z', accent);
  c.restore();
}
function ridges(c, x, y, w, h, step, light, shadow) {
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  for (let i = x; i <= x + w; i += step) {
    c.fillStyle = shadow;
    c.fillRect(i, y, step * 0.37, h);
    c.fillStyle = light;
    c.fillRect(i + step * 0.4, y, step * 0.22, h);
  }
  c.restore();
}
function putTexture(c, seed, amount, fx) {
  let a = c.getImageData(0, 0, c.canvas.width, c.canvas.height),
    d = a.data,
    R = rng(seed),
    w = c.canvas.width,
    h = c.canvas.height;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let k = 4 * (y * w + x);
      if (!d[k + 3]) continue;
      let n = (R() + R() - 1) * amount + (fx ? fx(x / w, y / h) : 0);
      d[k] += n;
      d[k + 1] += n;
      d[k + 2] += n;
    }
  c.putImageData(a, 0, 0);
}
function sticker(c, seed, sz) {
  const rand = rng(seed),
    v = ctx(sz, sz),
    data = v.createImageData(sz, sz);
  for (let k = 0; k < data.data.length; k += 4) {
    data.data[k] = data.data[k + 1] = data.data[k + 2] = rand() > 0.5 ? 0 : 255;
    data.data[k + 3] = rand() * 16;
  }
  v.putImageData(data, 0, 0);
  return c.createPattern(v.canvas, 'repeat');
}
function sprite(c, x, y, w, h, img) {
  c.drawImage(img, x - w / 2, y - h / 2, w, h);
}
function blobShadow(c, x, y, w, h, color, ang = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  c.scale(w, h);
  disk(c, 0, 0, 1, rad(c, 0, 0, 1, color, color.slice(0, 7) + '00'));
  c.restore();
}

const field = (() => {
  const R = rng(25),
    n = 256,
    b = new Float32Array(n * n);
  for (let i = 0; i < b.length; i++) b[i] = R() * 2 - 1;
  return (x, z) => {
    const ix = floor(x),
      iz = floor(z),
      u = smooth(x - ix),
      v = smooth(z - iz),
      i = ix & 255,
      j = (ix + 1) & 255,
      s = (iz & 255) * 256,
      t = ((iz + 1) & 255) * 256;
    return lerp(lerp(b[s + i], b[s + j], u), lerp(b[t + i], b[t + j], u), v);
  };
})();

const numbered = (n) => String(n).padStart(2, '0');
function hitTest(arr, x, y) {
  let m = Infinity,
    target;
  for (let obj of arr) {
    let d = Math.hypot(x - obj.x, y - obj.y);
    if (d < obj.r && d < m) {
      m = d;
      target = obj;
    }
  }
  return target;
}

// A captured pointer remains relative to the same drawing surface until release.
// A cancelled drag must never commit a material change.
function press(el, { start, move, end }) {
  let drag = null;
  el.onpointerdown = (event) => {
    if (drag || !event.isPrimary || event.button !== 0) return;
    const { left, top, width: w, height: h } = el.getBoundingClientRect();
    const { clientX, clientY, pointerId } = event;
    const point = { id: pointerId, x: clientX - left, y: clientY - top, w, h, clientX, clientY, moved: false };
    if (start?.(point) === false) return;
    drag = point;
    el.setPointerCapture(pointerId);
  };
  el.onpointermove = (e) => {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.clientX,
      dy = e.clientY - drag.clientY;
    if (Math.hypot(dx, dy) > 4) drag.moved = true;
    if (drag.moved) move?.(drag, dx, dy);
  };
  el.onpointerup =
    el.onpointercancel =
    el.onlostpointercapture =
      (e) => {
        if (drag?.id !== e.pointerId) return;
        const point = drag;
        drag = null;
        end?.(point, e.type !== 'pointerup', e);
      };
}
export {
  PI,
  TAU,
  sin,
  cos,
  abs,
  pow,
  sqrt,
  min,
  max,
  floor,
  round,
  lerp,
  clamp,
  norm,
  fade,
  out,
  mono,
  din,
  wide,
  sans,
  rng,
  ctx,
  clearCanvas,
  grad,
  xg,
  yg,
  rad,
  ink,
  art,
  box,
  disk,
  oval,
  mark,
  words,
  fitted,
  logo,
  ridges,
  putTexture,
  sticker,
  sprite,
  blobShadow,
  field,
  numbered,
  press,
  hitTest,
};
