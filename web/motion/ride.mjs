import {
  PI,
  sin,
  cos,
  abs,
  min,
  max,
  floor,
  round,
  lerp,
  clamp,
  mono,
  din,
  sans,
  rng,
  ctx,
  clearCanvas,
  xg,
  yg,
  rad,
  ink,
  box,
  disk,
  mark,
  words,
  fitted,
  putTexture,
  sticker,
  field,
  numbered,
  press,
} from './canvas.mjs';

import { distanceLabel } from '../workout.mjs';
import { elevationAt, visibleTerrain } from '../terrain.mjs';
import { stageFooter, playback, altitude } from './controls.mjs';
import { iconShot } from './equipment.mjs';

const panorama = {};
function pineSprite(seed, clr) {
  const c = ctx(184, 434, 1.2),
    R = rng(seed);
  c.translate(92, 425);
  const H = 393 + 12 * R(),
    q = 0.66 + R() * 0.31;
  const trunk = '#152e2e';
  mark(
    c,
    [
      [-3, 1],
      [-1, -H],
      [1, -H],
      [6, 1],
    ],
    null,
    0,
    trunk,
    true,
  );
  for (let i = 0; i < 62; i++) {
    let u = i / 62,
      a = -H + u * H * 0.87,
      s = i % 2 ? 1 : -1,
      l = clamp((0.1 + u) * 1.2, 0.06, 0.95) * (59 + 32 * R()) * q,
      tilt = R() * 12;
    let ps = [[0, a - 23]];
    for (let j = 0; j <= 24; j++) {
      let b = j / 24;
      ps.push([s * (l * b + R() * 8), a + l * (b * 0.74 - 0.18 * b * b) + tilt - R() * 15]);
    }
    for (let j = 19; j >= 0; j--) {
      let b = j / 20;
      ps.push([s * (l * b + R() * 5), a + l * (b * 0.72 - 0.16 * b * b) + R() * 9 + 13]);
    }
    mark(c, ps, null, 1, clr[0], true);
    for (let j = 0; j < 15; j++) {
      const b = R(),
        k = l * (b * 0.72 - 0.16 * b * b),
        x = s * (l * b + R() * 8);
      mark(
        c,
        [
          [x, a + k - 15 * R()],
          [x - 5, a + k + 11],
          [x + 12 * s, a + k + 15],
          [x + 4 * s, a + k + 7],
        ],
        null,
        1,
        clr[s > 0 && R() > 0.52 ? 2 : 1],
        true,
      );
    }
    if (i % 4 === 0)
      mark(
        c,
        [
          [1, a],
          [1 + l * 0.85, a + l * 0.4 + 7],
        ],
        '#a0d09338',
        1.4,
      );
  }
  return c.canvas;
}
function pineLine(c, x, y, l, ink) {
  mark(
    c,
    [
      [x - 0.04 * l, y],
      [x, y - l],
      [x + 0.05 * l, y],
    ],
    null,
    1,
    ink,
    true,
  );
  for (let i = 0; i <= 5; i++) {
    let v = 0.4 + i * 0.105,
      a = (0.05 + 0.097 * v) * l;
    mark(
      c,
      [
        [x, y - v * l - 0.085 * l],
        [x + a, y - (v - 0.25) * l],
        [x + a * 0.23, y - (v - 0.22) * l],
        [x, y - (v - 0.27) * l],
        [x - a, y - (v - 0.23) * l],
      ],
      null,
      1,
      ink,
      true,
    );
  }
}
function luminousPeak(c, w, h, base, amp, colors, shift, detail, seed) {
  const R = rng(seed),
    ridge = (x) => {
      let u = x / w;
      let n =
        field(u * 5.2 + shift, seed * 11.3) * 0.42 +
        field(u * 14 + shift, seed * 0.33) * 0.23 +
        field(u * 33 + shift, seed * 0.32) * 0.088 +
        field(u * 88, seed) * 0.038;
      n += field(u * 277, seed) * 0.018 + field(u * 560, seed) * 0.008;
      const a = 0.98 * Math.max(0, 1 - 3.8 * abs(u - 0.48 + shift * 0.019)),
        b = 0.57 * max(0, 1 - 6.1 * abs(u - 0.73));
      return h * (base - amp * (n + max(a, b) + 0.27 * abs(u - 0.5)));
    };
  c.save();
  c.beginPath();
  c.moveTo(-2, h);
  for (let i = 0; i <= w; i++) c.lineTo(i, ridge(i));
  c.lineTo(w, h);
  c.closePath();
  ink(c, yg(c, h * (base - amp), h * 0.62, colors[0], colors[1], colors[2]));
  c.clip();
  if (detail) {
    for (let j = 0; j < w * 1.11; j++) {
      let x = R() * w,
        y = ridge(x) - 4,
        off = amp * h * (0.15 + R() * 0.82),
        gain = R();
      let a = ridge(x - 4) - ridge(x + 4);
      let snow = clamp(((base - y / h) / amp - 0.28) * 1.55);
      let tone = a > 0 ? colors[4] : colors[3];
      c.globalAlpha = 0.09 + 0.4 * gain;
      mark(
        c,
        [
          [x, y],
          [x + R() * 12, y + 5],
          [x + off * 0.33, y + off * 0.42],
          [x + off * 0.8 + R() * 61, y + off],
          [x + 28, y + off * 0.72],
          [x + off * 0.21, y + off * 0.56],
        ],
        null,
        1,
        tone,
        true,
      );
      if (snow > R() * 0.85) {
        const d = off * 0.57 * snow;
        c.globalAlpha = (a > 0 ? 0.62 : 0.32) * snow;
        mark(
          c,
          [
            [x, y],
            [x + R() * 16, y + 3],
            [x + d * 0.33, y + d * 0.28],
            [x + d * 0.35, y + d * 0.61],
            [x + d * 1.14, y + d],
            [x + d * 0.12, y + d * 0.42],
          ],
          null,
          1,
          '#fff0d8',
          true,
        );
      }
    }
  } else {
    for (let x = 0; x < w; x += 2 + R() * 1.8)
      pineLine(c, x, ridge(x) + 5, h * (0.007 + R() * 0.022), colors[0]);
  }
  c.restore();
}
function makeSky(w, h) {
  const c = ctx(w, h, 1.2),
    R = rng(1654),
    sunX = w * 0.632,
    sunY = h * 0.214,
    r = min(h * 0.095, w * 0.089);
  c.fillStyle = yg(c, 0, h * 0.56, '#74b7ce', '#a8cfce', '#ffe3b1', '#ffa77a', '#ffc093');
  c.fillRect(0, 0, w, h);
  c.fillStyle = rad(c, sunX, sunY, r * 3.4, '#ffedacff', '#ffcb6b55', '#ffdaa609');
  c.fillRect(0, 0, w, h);
  disk(c, sunX, sunY, r, '#fff1c5');
  for (let j = 0; j < 22; j++) {
    const x = R() * w,
      y = h * (0.1 + R() * 0.29),
      wt = w * (0.038 + R() * 0.19),
      ht = h * (0.004 + R() ** 3 * 0.056);
    c.beginPath();
    c.moveTo(x - wt * 0.62, y);
    for (let i = 0; i <= 34; i++) {
      const a = i / 34;
      c.lineTo(x + wt * (a - 0.52), y - ht * sin(PI * a) * (0.85 + field(a * 5, j + 0.2) * 0.47));
    }
    c.lineTo(x + wt * 0.8, y);
    c.closePath();
    ink(c, yg(c, y - ht, y, '#fff9e1bf', '#ffdaac64', '#ffeeccab'));
  }
  for (let j = 0; j < 27; j++) {
    let x = R() * w,
      y = h * (0.106 + R() * 0.25);
    mark(
      c,
      [
        [x - 55, y],
        [x + 23, y - R() * 3],
        [x + 56 + 59 * R(), y],
      ],
      null,
      1,
      '#fff4d873',
      true,
    );
  }
  for (let i = 0; i < 6; i++) {
    let x = w * (0.59 + 0.018 * i),
      y = h * (0.212 + 0.012 * sin(i * 1.69) + i * 0.004),
      r = (0.003 + R() * 0.003) * min(w, h);
    mark(
      c,
      [
        [x - r * 1.2, y - r * 0.3],
        [x, y],
        [x + r, y - r * 0.65],
      ],
      '#415460',
      max(1, r * 0.31),
    );
  }
  luminousPeak(c, w, h, 0.421, 0.11, ['#987b87', '#ee997d', '#fbc393', '#fccead', '#9b7382'], 3, true, 7);
  luminousPeak(c, w, h, 0.468, 0.17, ['#607588', '#858489', '#f2b58f', '#feab6e', '#333c63'], 0.06, true, 17);
  luminousPeak(c, w, h, 0.504, 0.12, ['#50677a', '#8d7b7b', '#dfaa8f', '#d99468', '#1b425d'], -7, true, 29);
  luminousPeak(c, w, h, 0.555, 0.061, ['#3d605e', '#49746a', '#9fa881'], 4, false, 4);
  c.fillStyle = yg(c, 0.48 * h, 0.66 * h, '#fff0cc00', '#ffc07865', '#fdb17599');
  c.fillRect(0, h * 0.45, w, h * 0.2);
  c.fillStyle = yg(c, h * 0.548, h * 0.73, '#ede1bb', '#519e9c', '#177d88', '#175e64');
  c.fillRect(0, h * 0.548, w, h * 0.51);
  for (let i = 0; i < 650; i++) {
    let x = R() * w,
      y = (0.54 + R() * 0.24) * h;
    mark(
      c,
      [
        [x, y],
        [x + R() * w * 0.05, y],
      ],
      '#fcf5c944',
      R() * 1.8 + 0.26,
    );
  }
  putTexture(c, 132, 9);
  return c.canvas;
}

function ensureRoadArt(w, h) {
  const key = w + '_' + h;
  if (panorama.key === key) return;
  const shrubs = ['#153832', '#314d38', '#607347'],
    deep = ['#162f30', '#214640', '#506038'],
    light = ['#354631', '#5a6d34', '#b6a04c'];
  if (!panorama.pines)
    panorama.pines = [1, 2, 3, 4, 5, 6, 7, 8].map((v, i) =>
      pineSprite(v * 467, i === 0 || i === 5 ? light : i % 3 === 0 ? shrubs : deep),
    );
  panorama.key = key;
  panorama.w = w + Math.ceil(w * 0.14);
  panorama.sky = makeSky(panorama.w, h);
  panorama.noise = sticker(ctx(1, 1), 100, 171);
}

function roadSign(c, x, y, width, s, idx, active) {
  const unit = width / 224,
    height = 97 * unit;
  c.save();
  c.translate(x, y);

  c.scale(unit, unit);
  mark(
    c,
    [
      [-7, -113],
      [20, 0],
      [8, 0],
      [-11, -111],
    ],
    null,
    1,
    '#11282266',
    true,
  );
  box(c, -5, -139, 10, 139, 2, xg(c, -6, 6, '#0f302c', '#dddacf', '#c6c3b0', '#222f2b'));
  box(c, -114, -166, 228, 104, 11, '#102a27');
  box(c, -112, -169, 224, 102, 9, active ? '#e3ff67' : '#175646', '#fff5d7', 3.2);
  const ink = active ? '#172821' : '#fdfeec';
  box(c, -105, -162, 210, 88, 5, null, ink, 1.3);
  c.imageSmoothingQuality = 'high';
  iconShot(c, s.kind, -73, -117, 78, -0.08);
  words(c, numbered(idx + 1) + ' / ' + distanceLabel(s.distanceMeters), -40, -129, ink, 15, mono, 650);
  let text = [...s.reminder].length > 7 ? [...s.reminder].slice(0, 6).join('') + '…' : s.reminder;
  words(c, text, -40, -93, ink, text.length < 6 ? 22 : 18, sans, 750);
  c.restore();
  return { x, y: y + -118 * unit, r: width * 0.48, p: s, w: width, h: height };
}
function viewRoad(c, w, h, fraction, s) {
  ensureRoadArt(w, h);
  const mobile = w < 670,
    t = fraction * 540,
    turn = sin((t + 7) * 0.047) * 0.5 + cos(t * 0.019) * 0.34;
  const horizon = h * (0.533 + sin(t * 0.079) * 0.015),
    extent = h - horizon;
  const lay = panorama.w;
  c.save();
  c.translate(w / 2, h * 0.5);
  c.rotate(turn * 0.014);
  c.translate(-w / 2, -h * 0.5);
  c.drawImage(panorama.sky, -(lay - w) * (0.51 + turn * 0.39), sin(t * 0.019) * 4, lay, h + 3);
  const roadHalf = min(w * 0.735, h * 1.15);
  const X = (q) =>
    w *
    (0.5 +
      turn * 0.166 * (1 - q) ** 2 +
      sin(t * 0.051 + 0.45) * 0.054 * sin(PI * clamp(q)) +
      0.086 * cos(2.99 * q + t * 0.053) * (1 - q) ** 2 -
      0.089 * sin(PI * q * 2.45) * sin(0.019 * t + 0.03) * (1 - q));
  const Y = (q) => horizon + extent * q;
  const xy = (q, u) => [X(q) + u * roadHalf * q, Y(q)];
  function band(a, b, paint, start = 0.001, end = 1.08, res = 80) {
    const pts = [];
    for (let i = 0; i <= res; i++) pts.push(xy(lerp(start, end, i / res), a));
    for (let i = res; i >= 0; i--) pts.push(xy(lerp(start, end, i / res), b));
    mark(c, pts, null, 1, paint, true);
  }
  // Hillsides, water and forest share a common perspective.
  let cliff = [
    [w * 1.04, horizon - 90],
    [w * 1.04, h * 1.1],
    [X(0.04), Y(0.04)],
  ];
  for (let i = 0; i <= 70; i++) {
    let x = lerp(X(0.04), w * 1.1, i / 70),
      v = i / 70;
    cliff.push([x, horizon - h * (0.148 * v + 0.086 * sin(v * 4.1) + 0.032 * field(v * 7, 0.8 + t * 0.008)) * v]);
  }
  mark(c, cliff, null, 1, yg(c, h * 0.37, h * 0.78, '#284136', '#6b8042', '#a3a044'), true);
  band(-1.92, -1.12, yg(c, h * 0.51, h, '#465c46', '#8a8946', '#725e35'));
  band(-29, -1, yg(c, h * 0.68, h, '#b7a16d', '#524434'), 0.35, 1.1);
  band(-1.34, 1.49, yg(c, horizon, h, '#ffe5a4', '#cdad6e', '#c37643'));
  band(-1.23, 1.21, yg(c, horizon, h, '#c8b98c', '#938877', '#655945'));
  band(-1, 1, yg(c, horizon, h, [0, '#ab9481'], [0.14, '#796e67'], [0.36, '#514e4b'], [1, '#252e34']));
  band(-0.24, 0.17, yg(c, horizon, h, '#fff1b916', '#92a9aa04'));
  band(-0.952, -0.935, '#efe8d1');
  band(0.937, 0.954, '#efe7cc');
  band(-0.016, 0.007, '#e3ac4b');
  const far = t + 193,
    near = t + 4.9,
    nearD = 5.2;
  function qAt(D) {
    return nearD / max(4.65, D - t);
  }
  for (let j = floor(far / 6); j >= floor(near / 6); j--) {
    let q = qAt(j * 6 + 2.6),
      q2 = qAt(j * 6);
    if (q2 < q || q >= 1.08) continue;
    band(0.038, 0.052, '#ffe7ab', q, q2, 4);
  }
  for (let j = floor(far / 4); j >= floor(near / 4); j--) {
    let q = qAt(j * 4),
      a = qAt(j * 4 + 1.85);
    if (q < a || q > 1.18) continue;
    band(1.01, 1.108, j % 2 ? '#ee8c52' : '#ead89d', a, q, 3);
    band(-1.12, -1.01, j % 2 ? '#e69f61' : '#fff4c6', a, q, 3);
  }
  c.save();
  c.globalAlpha = 0.57;
  c.fillStyle = panorama.noise;
  c.translate(0, (t * 11) % 171);
  c.fillRect(0, horizon - ((t * 11) % 171), w, h);
  c.restore();
  const sc = min(w * 1.06, h * 1.16);
  function pole(j, side) {
    let q = qAt(j * 5.7),
      [x, y] = xy(q, 1.18 * side),
      u = sc * q * 0.18;
    if (q > 1.14 || x < -54 || x > w + 54) return;
    box(c, x - 0.05 * u, y - u, 0.105 * u, u, 0.02 * u, '#f5ecd0', '#4545364f', 0.6);
    box(c, x - 0.05 * u, y - u * 0.88, 0.107 * u, u * 0.27, 0, '#38362e');
    box(c, x - 0.04 * u, y - u * 0.865, 0.082 * u, u * 0.108, 0, '#ff8b41');
  }
  for (let j = floor(far / 2.15); j >= floor(near / 2.15); j--) {
    const n = j * 2.15,
      q = qAt(n);
    if (q > 1.125) continue;
    const seed = rng(j * 16131);
    for (let k = 0; k < 4; k++) {
      let side = k === 0 ? -1 : 1,
        u = side * (1.42 + seed() ** 1.7 * (side < 0 ? 0.43 : 2.7)),
        [x, y] = xy(q, u);
      if ((side === -1 && j % 19 > 1) || x < -0.36 * w || x > 1.36 * w) continue;
      let ht = (0.68 + seed() ** 1.36 * 1.74) * q * sc;
      if (side === -1) ht = min(ht, (y - h * 0.346) * 0.98);
      let rise = side === 1 ? (u - 1.4) * q * sc * 0.2 : 0;
      if (x < w * 0.47) {
        rise = min(rise, h * 0.15);
        ht = min(ht, y - h * 0.34 - rise);
      }
      const idx = (j * 7 + k * 3) % panorama.pines.length;
      const tree = panorama.pines[idx];
      if (q < 0.049) {
        pineLine(c, x, y - rise, ht, '#4d6150');
        continue;
      }
      if (side === 1 && k === 2 && j % 3 === 0 && q > 0.1) {
        const Yside = Y(q);
        mark(
          c,
          [
            [X(q) - roadHalf * q * 1.2, Yside + 9 * q],
            [X(q + q * 0.21) + roadHalf * q, Y(q + 0.01)],
            [x, Yside + 17 * q],
            [X(q) + roadHalf * q * -0.3, Yside + 43 * q],
          ],
          null,
          0.8,
          '#191e252c',
          true,
        );
      }
      c.drawImage(tree, x - ht * 0.234, y - rise - ht * 0.973, ht * 0.468, ht);
    }
  }
  for (let j = floor(far / 5.7); j >= floor(near / 5.7); j--) {
    pole(j, -1);
    pole(j, 1);
  }
  // Low guard rail on the lake side.
  for (let j = 47; j >= 0; j--) {
    const n = (floor(t / 3.8) + j) * 3.8,
      q = qAt(n),
      next = qAt(n + 3.8);
    if (q >= 1.12) continue;
    const [x, y] = xy(q, -1.3),
      [xx, yy] = xy(next, -1.3);
    let r = q * sc * 0.11,
      k = next * sc * 0.11;
    mark(
      c,
      [
        [x, y],
        [x, y - r],
      ],
      '#56463b',
      max(0.8, r * 0.14),
    );
    mark(
      c,
      [
        [x, y - r],
        [xx, yy - k],
        [xx, yy - k * 0.79],
        [x, y - r * 0.79],
      ],
      null,
      1,
      '#544c43',
      true,
    );
    mark(
      c,
      [
        [x, y - r],
        [xx, yy - k],
      ],
      '#fcedbd',
      max(0.7, r * 0.039),
    );
  }
  // Depth is illustrative. The sign itself always carries the true plan distance.
  const signs = [];
  // When scrubbing backwards the scenery eases into place. Show the
  // selected reminder immediately, even before the camera catches up.
  const index = s.stop && !s.playing
    ? s.plan.stops.indexOf(s.stop)
    : s.plan.stops.findIndex((p) => p.distanceMeters / s.total >= fraction);
  if (index !== -1) {
    const stop = s.plan.stops[index];
    const distance = (stop.distanceMeters / s.total - fraction) * 540;
    const q = 5.6 / (clamp(distance, 0, 45) + 14.84),
      a = xy(q, 1.42);
    const size = min(w * (mobile ? 0.423 : 0.193), q * w * (mobile ? 1.02 : 0.51), h * 0.405);
    const x = clamp(a[0], size * 0.54, w - size * 0.54);
    signs.push(roadSign(c, x, a[1], size, stop, index, stop === s.stop));
  }
  c.restore();
  return signs;
}

function cockpit(c, w, h, k, readout, image) {
  const s = min((w * 0.94) / 1144, (h * 0.396) / 348, 1.55),
    sy = min(s * (w < 700 ? 1.29 : 1.05), (h * 0.435) / 350);
  c.save();
  c.translate(w / 2 + sin(k * 0.436) * w * 0.007, h + 5 * sy);
  c.rotate(-0.018 * sin(k * 0.42));
  c.scale(s, sy);
  c.drawImage(image, -590, -362, 1180, 408);
  const { value, label, points, cursor } = readout;
  words(c, label, 0, -304, '#c4d6d3', 16, mono, 650, 'center');
  fitted(c, value, -min(58, 15 * value.length), -290, min(116, 30 * value.length), 65, '#f3ffef', din, 750);
  mark(
    c,
    [
      [-67, -214],
      [67, -214],
    ],
    '#65847c',
    1,
  );
  if (points.length > 1) {
    const line = points.map(([x, y]) => [-63 + x * 126, -165 - 40 * y]);
    mark(c, [[line[0][0], -165], ...line, [line.at(-1)[0], -165]], null, 0, '#64842daa', true);
    mark(c, line, '#ddfd61', 2.1);
  }
  const x = -63 + 126 * cursor;
  mark(
    c,
    [
      [x, -206],
      [x, -163],
    ],
    '#f7fcfb',
    2.6,
  );
  if (!points.length) {
    box(c, -64, -188, 128, 9, 4, '#435255');
    box(c, -64, -188, cursor * 128, 9, 4, '#deff53');
  }
  c.restore();
}

export function rehearsal(s) {
  const { root } = s;
  root.innerHTML = `<div class="road-window">
   <canvas aria-label="点击播放或暂停预演，拖动选里程，点路牌选站"></canvas>
   <div class="stage-readout">
    <span>模拟预演</span>
    <div class="odometer"><b></b><small></small></div>
    <span class="ride-here"></span>
   </div>
 </div>`;
  const road = root.querySelector('canvas'),
    syncFooter = stageFooter(s, '出发', '骑行预演');
  const image = new Image();
  image.onload = () => s.request();
  image.src = new URL('../assets/cockpit.webp', import.meta.url).href;
  const clock = playback(s);
  const terrain = s.ruler.domain;
  const points = visibleTerrain(s.profile, 0, s.total, [], 70).map((p) => [
    p.distanceMeters / s.total,
    (p.elevationMeters - terrain.bottom) / (terrain.top - terrain.bottom),
  ]);
  let shown = s.at / s.total,
    signs = [];
  function sync() {
    const [d, u] = distanceLabel(s.at).split(' ');
    root.querySelector('.odometer b').textContent = d;
    root.querySelector('.odometer small').textContent = u;
    root.querySelector('.ride-here').textContent = altitude(s.profile, s.at);
    syncFooter();
  }
  function draw(t, dt) {
    const { c, w, h } = clearCanvas(road, 1.65);
    if (!w || !h) return;
    const next = clock.fraction;
    if (s.reduced || s.playing || abs(next - shown) < 0.00012) shown = next;
    else shown = lerp(shown, next, 1 - Math.exp(-dt * 9));
    signs = viewRoad(c, w, h, shown, s);
    if (image.naturalWidth) {
      const alt = elevationAt(s.profile, s.at),
        [num, unit] = distanceLabel(s.at).split(' ');
      cockpit(
        c,
        w,
        h,
        shown * 75,
        {
          label:
            alt === null
              ? 'DST   ' + unit.toUpperCase()
              : s.profile.source === 'simulation'
                ? 'SIM   M'
                : 'ALT   M',
          value: alt === null ? num : String(round(alt)),
          points,
          cursor: s.at / s.total,
        },
        image,
      );
    }
    return shown !== next;
  }
  press(road, {
    start(h) {
      h.start = s.at;
      h.play = s.playing;
      s.pause();
    },
    move(h, dx) {
      s.pick(h.start + (dx / h.w) * s.total * 0.32);
    },
    end(h, cancel) {
      if (cancel || h.moved) return;
      const sign = signs.find((i) => abs(h.x - i.x) < i.w * 0.55 && abs(h.y - i.y) < i.h * 0.6);
      if (sign) s.pick(sign.p.distanceMeters);
      else if (!h.play) s.toggle();
    },
  });
  return {
    sync,
    draw,
    start: clock.start,
    advance: clock.advance,
    destroy() {
      image.onload = null;
      panorama.sky = null;
      panorama.key = null;
    },
  };
}
