import {
  PI,
  sin,
  cos,
  abs,
  pow,
  sqrt,
  min,
  max,
  lerp,
  clamp,
  norm,
  fade,
  out,
  wide,
  rng,
  ctx,
  xg,
  yg,
  rad,
  ink,
  art,
  box,
  disk,
  oval,
  mark,
  fitted,
  logo,
  ridges,
  sprite,
  blobShadow,
} from './canvas.mjs';

import { liquidState } from './liquid.mjs';

const assets = {};
// The four 2× frames are the printed pouch, translucent back, front wall and lid.
// Keeping the walls separate lets the same stream run through the mouth into the bottle.
export function equipment() {
  if (!assets.ready) {
    const image = new Image();
    assets.ready = new Promise((resolve) => {
      image.onload = () => {
        for (const [i, name] of ['gel', 'jar', 'shell', 'lid'].entries()) {
          const w = i ? 472 : 520,
            h = i ? 1020 : 960,
            frame = ctx(w, h);
          frame.drawImage(image, 520 * i + (520 - w) / 2, (1020 - h) / 2, w, h, 0, 0, w, h);
          assets[name] = frame.canvas;
        }
        for (const kind of ['water', 'gel', 'custom']) {
          const c = ctx(280, 520);
          c.translate(140, 260);
          if (kind === 'water') drawBottle(c, 0, 'idle', 0, 0.07, 0.11);
          else if (kind === 'gel') drawGel(c, 0, 'idle');
          else tag(c, 'idle', 0);
          assets[kind + 'Pic'] = c.canvas;
        }
        resolve(true);
      };
      image.onerror = () => resolve();
      image.src = new URL('../assets/fuel-kit.webp', import.meta.url).href;
    });
  }
  return assets.ready;
}

export function material(kind, removing) {
  if (kind === 'water') return removing ? 'pour' : 'fill';
  if (kind === 'gel') return removing ? 'tear' : 'pack';
  return removing ? 'detach' : 'attach';
}

export const actions = {
  fill: { button: '装水加入', label: '装入', active: '装水' },
  pour: { button: '倒水移除', label: '倒掉', active: '倒水', remove: true },
  pack: { button: '封胶加入', label: '装入', active: '封装' },
  tear: { button: '撕开移除', label: '撕开', active: '撕开', remove: true },
  attach: { button: '挂上标签', label: '挂上', active: '挂上' },
  detach: { button: '摘下移除', label: '摘下', active: '摘下', remove: true },
};

function tag(c, action, u, angle = 0.29) {
  const move = action === 'attach' ? 1 - u : action === 'detach' ? u : 0;
  c.save();
  c.rotate(angle);
  if (action === 'detach') {
    c.translate(move * 165, 0);
    c.rotate(move * 0.38);
  } else c.translate(0, move * 153);
  c.globalAlpha *= 1 - fade(move, 0.6, 1);
  art(
    c,
    'M-96 -96L-37 -162H37L96 -96V161Q96 182 76 182H-76Q-96 182 -96Z',
    yg(c, -152, 184, '#fff9cf', '#f5b053'),
    '#774726',
    3,
  );
  disk(c, 0, -112, 13, '#543e24', '#fff5d1', 6);
  mark(
    c,
    [
      [0, -112],
      [2, -168],
      [29, -228],
    ],
    '#233631',
    6,
  );
  logo(c, -45, -55, 90, '#313a32', '#e5562e');
  fitted(c, 'KAIROS', -66, 55, 132, 32, '#313a32', wide, 800, 0.1);
  for (let i = -68; i < 70; i += 7)
    mark(
      c,
      [
        [i, 120],
        [i, 151],
      ],
      '#32392c',
      3 + 2 * sin(i),
    );
  c.restore();
}
const foilOutline =
  'M-119 -230 L119 -230 L119 -171 L106 -164 L119 -157 L118 -140 Q107 -113 108 -80 L116 166 L123 199 L123 231 L-123 231 L-123 199 L-116 162 L-108 -80 Q-107 -113 -118 -140 L-119 -157 L-105 -164 L-119 -171 Z';

function jag(x) {
  return -163 + sin(x * 0.078) * 1.26 + sin(x * 0.48) * 1.07 + sin(x * 1.36) * 1.68 + sin(x * 0.013) * 3;
}
function foilPiece(c, top, tip) {
  c.save();
  const end = clamp(tip, -119, 119);
  c.beginPath();
  c.moveTo(-129, top ? -242 : 242);
  for (let x = -129; x <= 129; x += 1.75) {
    c.lineTo(x, x <= end ? jag(x) : -240);
  }
  c.lineTo(130, top ? -242 : 242);
  c.closePath();
  c.clip();
  sprite(c, 0, 0, 260, 480, assets.gel);
  if (end > -116) {
    c.beginPath();
    for (let x = -123; x <= end; x += 1.75) c.lineTo(x, jag(x) + (top ? -1.8 : 2.4));
    c.strokeStyle = top ? '#ffe5ca' : '#f8ede3';
    c.lineWidth = top ? 2 : 3.5;
    c.stroke();
  }
  c.restore();
}
function sleeve(c, p) {
  const outline = new Path2D(foilOutline);
  c.save();
  c.fillStyle = xg(c, -120, 122, '#67736b32', '#aba58e21', '#eeece42a', '#655f4930');
  c.fill(outline);
  c.strokeStyle = '#8f9488';
  c.lineWidth = 2.75;
  c.setLineDash([10, 9]);
  c.stroke(outline);
  c.setLineDash([]);
  c.clip(outline);
  for (let a = -530; a < 410; a += 17)
    mark(
      c,
      [
        [a, 238],
        [a + 265, -238],
      ],
      '#9a9f911e',
      1.7,
    );
  for (let a of [-227, 205]) ridges(c, -124, a, 248, 22, 6, '#c3c5bd4d', '#7680744a');
  mark(
    c,
    [
      [-108, -165],
      [106, -165],
    ],
    '#8c968d88',
    2,
  );
  c.globalAlpha *= 1 - fade(p, 0.24, 0.48);
  disk(c, 0, 4, 39, '#f7f7ed', '#a1a598b8', 1.5);
  for (let q of [
    [
      [-15, 4],
      [15, 4],
    ],
    [
      [0, -11],
      [0, 19],
    ],
  ])
    mark(c, q, '#233128', 3.8);
  c.restore();
}
function drawGel(c, u, act, shine = 0) {
  const add = act === 'pack',
    del = act === 'tear',
    t = clamp(u),
    f = add ? out(norm(t, 0, 0.53)) : 1;
  c.save();
  if (add) {
    const uptake = fade(t, 0, 0.444);
    if (uptake < 1) {
      sleeve(c, uptake);
      if (uptake === 0) {
        c.restore();
        return;
      }
      const y = lerp(244, -260, uptake);
      c.beginPath();
      c.moveTo(-156, y + 11);
      c.quadraticCurveTo(-20, y - 21, 156, y + 4);
      c.lineTo(156, 263);
      c.lineTo(-156, 263);
      c.closePath();
      c.clip();
    }
    const push = sin(PI * norm(t, 0.42, 0.72));
    c.translate(0, lerp(32, 0, f) + push * 6);
    c.scale(1.08 - 0.08 * f + 0.024 * push, 0.83 + 0.17 * f - 0.035 * push);
  }
  if (del && u > 0.001) {
    const p = fade(t, 0.06, 0.68),
      tip = lerp(-119, 120, p),
      fly = fade(t, 0.67, 1);
    const pull = sin(p * PI) * 11;
    c.save();
    c.translate(-pull, 4 * p + fly * 60);
    c.rotate(-0.06 * p + 0.34 * fly);
    c.scale(1 - 0.06 * fly, 1 - 0.18 * fly);
    foilPiece(c, false, tip);
    let gap = min(1, p * 4) * (1 - fly);
    if (gap > 0) {
      c.save();
      c.translate(tip, -163);
      c.globalAlpha *= gap;
      art(c, 'M0 1l-38 8 17 -7 -15 -4Z', xg(c, -35, 0, '#ffa56000', '#fff4e4', '#bc7966'));
      c.restore();
    }
    c.restore();
    c.save();
    const ang = min(p * 1.12, 0.62) + 0.94 * fly,
      dx = fly * 139,
      dy = -68 * fly;
    c.translate(tip + dx - pull, -163 + dy + 4 * p);
    c.rotate(ang - 0.06 * p);
    c.translate(-tip, 163);
    c.globalAlpha *= 1 - fade(fly, 0.32, 0.94);
    foilPiece(c, true, tip);
    c.restore();
    if (p > 0.03 && p < 1) {
      c.save();
      c.translate(tip - pull, -159);
      const g = rad(c, 0, 0, 26, '#ffeed8da', '#fff58400');
      disk(c, 0, 0, 26, g);
      c.restore();
    }
    for (let j = 0; j < 26; j++) {
      let b = (j * 0.6180339) % 1,
        a = (t - 0.08 - b * 0.51) / 0.34;
      if (a < 0 || a >= 1) continue;
      c.save();
      c.translate(-114 + 225 * b + a * (21 + 46 * sin(j * 25)), -164 - a * (48 + cos(j * 3.1) * 33) + a * a * 58);
      c.rotate(a * 11 + j);
      c.globalAlpha *= sin(a * PI);
      box(c, -3, -1, 5 + 2 * sin(j), 2.6, 0, j % 3 ? '#ff673f' : '#eaac50');
      c.restore();
    }
  } else {
    sprite(c, 0, 0, 260, 480, assets.gel);
    if (add && t < 0.92) {
      const heat = fade(t, 0.22, 0.55) - fade(t, 0.72, 0.91),
        z = lerp(-129, 129, fade(t, 0.33, 0.79));
      c.save();
      c.clip(new Path2D(foilOutline));
      c.fillStyle = yg(c, -184, -100, '#ffb57996', '#ffd5ba00');
      c.globalAlpha *= heat;
      c.fillRect(-126, -220, 252, 158);
      const lineX = rad(c, z, -205, 69, '#fff6d5f2', '#fff4a100');
      disk(c, z, -205, 69, lineX);
      c.restore();
      c.save();
      c.globalAlpha *= heat;
      c.translate(0, -210 + lerp(-22, 0, heat));
      box(
        c,
        -131,
        -14,
        262,
        26,
        8,
        yg(c, -14, 12, '#6c6d60', '#e4e7da', '#ffffff', '#a1a396', '#54574d', '#252e2c'),
        '#72796c',
        1,
      );
      ridges(c, -119, -10, 238, 17, 4, '#f1f9f050', '#33393435');
      box(c, -116, -10, clamp(z + 116, 0, 232), 4, 2, '#dfff5c');
      c.restore();
    }
    if (abs(shine) > 0.001 || add) {
      const x = add ? lerp(-230, 255, fade(t, 0.24, 0.95)) : shine * 119 - 62;
      c.save();
      c.clip(new Path2D(foilOutline));
      c.transform(1, 0, -0.21, 1, x, 0);
      c.fillStyle = xg(c, -78, 78, '#fff7ef00', '#ffefe71e', '#fff8e569', '#fff9ed29', '#fff7ef00');
      c.fillRect(-78, -250, 156, 500);
      c.restore();
    }
  }
  c.restore();
}

const fluidShape =
  'M-67 -175H67L71 -148 Q72 -142 91 -130 Q100 -124 100 -110V-75 Q100 -67 91 -60 Q78 -52 78 -32 Q78 -6 94 5 Q102 11 102 26V203 Q102 226 81 229 Q0 236 -81 229 Q-102 226 -102 203 V26 Q-102 11 -94 5 Q-78 -6 -78 -32 Q-78 -52 -91 -60 Q-100 -67 -100 -75 V-110 Q-100 -124 -91 -130 Q-72 -142 -71 -148Z';

function waterLevel(c, angle, y, slosh, T, stream) {
  c.save();
  c.clip(new Path2D(fluidShape));
  c.rotate(-angle);
  const height = (x) =>
    y +
    (3.1 + sin(T * 5)) * sin(x * 0.029 + T * 8) * slosh +
    2 * slosh * cos(x * 0.09 - T * 21) +
    slosh * (x / 17) +
    stream * (-14 * pow(max(0, 1 - abs(x - 14) / 26), 2) + 7 * cos(x * 0.055));
  c.beginPath();
  c.moveTo(-291, 283);
  for (let i = -291; i <= 291; i += 3) c.lineTo(i, height(i));
  c.lineTo(291, 283);
  c.closePath();
  ink(c, yg(c, y - 6, 245, '#a2ffff', '#39e4ed', '#11cbd5', '#12b3c8', '#039caa'), '#d3ffff', 3);
  c.clip();
  c.fillStyle = xg(c, -109, 109, '#015362ce', '#b9ffff38', '#e9ffff39', '#afffff0c', '#0080942d', '#063b4c84');
  c.fillRect(-260, y - 18, 520, 445);
  c.beginPath();
  for (let i = -281; i < 281; i += 3) c.lineTo(i, height(i) + 6 + sin(0.041 * i + T) * 2);
  c.strokeStyle = '#03667c8b';
  c.lineWidth = 2;
  c.stroke();
  const R = rng(94);
  for (let i = 0; i < 96; i++) {
    let r = R() ** 4 * 3.9 + 0.45,
      x = R() * 230 - 115,
      z = (R() * 440 + T * (28 + r * 12)) % 460,
      py = 251 - z;
    if (py < y - 10) continue;
    disk(c, x + slosh * sin(i + T) * 7, py, r, '#c5ffff48', '#eaffffc7', 0.62);
  }
  c.restore();
}

function splash(c, x, y, t, f) {
  c.save();
  c.translate(x, y);
  c.globalAlpha *= f;
  c.scale(0.67 + 0.59 * f, 0.82 + 0.64 * f);
  blobShadow(c, 0, 5, 121, 13, '#01273245');
  oval(c, 0, 0, 78, 6.7, '#1c9ca8a1', '#e4fdf7cc', 1.2);
  for (let i = 0; i < 3; i++) {
    let u = (t * 2.45 + i / 3) % 1;
    c.save();
    c.globalAlpha *= 1 - u;
    oval(c, 0, -1, u * 97 + 16, 1.8 + u * 8, '#8efffa4f', '#0994a6c4', 2);
    c.restore();
  }
  for (let i = 0; i < 29; i++) {
    let p = (i * 0.628 + t * 2.7) % 1,
      dx = (i % 2 ? -1 : 1) * (46 + 57 * (0.5 + 0.5 * sin(17 * i))),
      dy = 22 + 23 * (1 + cos(96 * i)),
      z = -dy * 4 * p * (1 - p);
    if (p < 0.33)
      mark(
        c,
        [
          [0, 0],
          [p * dx * 0.72, z * 0.8],
          [p * dx, z],
        ],
        '#71ecf5b7',
        2.7,
      );
    c.save();
    c.globalAlpha *= 1 - p * 0.61;
    oval(c, p * dx, z + sin(i) * 3, 2.4 + cos(i * 42), 3.7 + 1.4 * sin(i * 32), '#3cd9d9', '#d4fffc', 0.9);
    c.restore();
  }
  c.restore();
}
// Every strand follows the same continuous centreline, including inside the neck.
// Construct both edges in the local normal direction so the jet turns under gravity.
function jet(c, position, radius, start, end, seconds, speed, seed, freeEnd) {
  if (end - start < 0.001) return;
  const phase = seconds * speed;
  const thickness = (q) =>
    radius(q) * sqrt((freeEnd ? fade(end - q, 0, 0.055) : 1) * (start > 0 ? fade(q - start, 0, 0.043) : 1));
  const samples = [];
  for (let i = 0; i <= 66; i++) {
    const q = lerp(start, end, i / 66),
      [x, y] = position(q),
      [x2, y2] = position(q + 0.002);
    const d = Math.hypot(x2 - x, y2 - y) || 1,
      dx = (y2 - y) / d,
      dy = (x - x2) / d;
    const r =
      thickness(q) *
      (1 + 0.047 * sin(q * 36 - phase) + 0.062 * cos(q * 23 - phase * 0.56) + 0.02 * sin(q * 84 - phase * 1.5));
    samples.push([x, y, dx * r, dy * r, q]);
  }
  function edge(n, gain = 0) {
    return samples.map(([x, y, a, b, q]) => {
      const f = n + gain * (0.46 * sin(q * 25 - phase + n * 6) + 0.53 * cos(q * 43 - phase * 1.34 + n));
      return [x + a * f, y + b * f];
    });
  }
  c.save();
  mark(c, [...edge(-1), ...edge(1).reverse()], '#077588bd', 1.1, '#40dfe7b8', true);
  for (const [left, right, col] of [
    [-0.98, -0.72, '#087f92a6'],
    [-0.73, -0.32, '#ecffff83'],
    [-0.34, 0.38, '#66edff82'],
    [0.21, 0.68, '#048dab96'],
    [0.62, 0.94, '#86faff97'],
  ]) {
    mark(c, [...edge(left, 0.06), ...edge(right, 0.06).reverse()], null, 1, col, true);
  }
  mark(c, edge(-0.91, 0.05), '#e4ffffe6', 2.5);
  mark(c, edge(0.86, 0.08), '#baf7ff', 2.2);
  const R = rng(seed);
  for (let i = 0; i < 56; i++) {
    const q = (R() + seconds * (0.84 + 0.58 * R())) % 1,
      from = q - 0.014 - R() * 0.109,
      w = 0.8 + 3 * R();
    let n = (R() - 0.5) * 1.84;
    if (q < start || from > end) continue;
    const strand = [];
    for (let j = 0; j <= 6; j++) {
      const t = lerp(max(start, from), min(end, q), j / 6),
        [x, y] = position(t),
        [a, b] = position(t + 0.001);
      const dist = Math.hypot(a - x, b - y) || 1,
        d = (n + 0.075 * sin(t * 39 - phase + i)) * thickness(t);
      strand.push([x + (d * (b - y)) / dist, y + (d * (x - a)) / dist]);
    }
    mark(c, strand, i % 4 ? '#f0ffff91' : '#00577371', w);
  }
  c.restore();
}
function incoming(c, t, surface, flow, T) {
  const top = -732,
    bottom = surface + 13;
  const end = fade(t, 0.086, 0.264),
    start = fade(t, 0.685, 0.812);
  if (end <= start) return;
  const pos = (q) => [sin(q * 14 - T * 5) * 2.4 + sin(q * 39 - T * 13) * 0.97, lerp(top, bottom, q)];
  const size = (q) => lerp(30, 16, q) * (1 + 0.35 * fade(q, 0.92, 1)) * sqrt(flow);
  jet(c, pos, size, start, end, T, 25, 320, end < 1);
  if (end < 0.999) return;
  c.save();
  c.clip(new Path2D(fluidShape));
  for (let i = 0; i < 48; i++) {
    const age = (T * 1.43 + i * 0.61803) % 1,
      dx = sin(351 * i),
      r = (0.6 + 3.8 * (0.5 + 0.5 * cos(i * 27))) * (1 - 0.56 * age);
    disk(c, dx * (14 + age * 47), surface + 7 + age * (54 + 40 * cos(i * 14)), r, '#cbffff86', '#fffefa9e', 0.68);
  }
  c.restore();
  for (let i = 0; i < 21; i++) {
    const p = (i * 0.72 + T * 2.7) % 1,
      x = (i % 2 ? -1 : 1) * p * (26 + 43 * (0.5 + 0.5 * sin(i * 75)));
    const y = surface - 4 * p * (1 - p) * (23 + 16 * sin(i * 36));
    oval(c, x, y, 2 + cos(i), 1 + 2 * p, '#bdffffb4', '#2095a793', 0.7);
  }
}
function outgoing(c, t, a, flow, T, ground) {
  if (flow <= 0.0001) return;
  // A trickle leaves at the lower lip. Under pressure the stream widens
  // inwards, rather than starting above the free surface.
  const outlet = 65 - 31 * sqrt(flow);
  const x = sin(a) * 172 + outlet * cos(a),
    y = -172 * cos(a) + outlet * sin(a);
  const dx = sin(a) * (74 + 48 * flow),
    dy = 27 - 72 * cos(a),
    g = 368;
  const floorY = Number.isFinite(ground) ? ground : y + 430;
  const hit = (sqrt(max(0, dy * dy + 4 * g * (floorY - y))) - dy) / (2 * g);
  const pos = (q) => [x + dx * q + sin(q * 21 - T * 14) * q * 2.6, y + dy * q + g * q * q];
  const size = (q) =>
    (29 + 15 * fade(q, 0, 0.19) - 20 * fade(q, 0.22, 1.12)) * sqrt(flow) * (1 + 0.039 * cos(46 * t + q));
  const end = min(hit, 1.43 * fade(t, 0.29, 0.456)),
    start = 1.35 * fade(t, 0.749, 0.9);
  const impact = fade(end, hit - 0.1, hit) * (1 - fade(start, hit - 0.1, hit + 0.02));
  if (impact > 0) splash(c, pos(hit)[0], floorY, T, impact * sqrt(flow));
  if (end <= start) return;
  jet(c, pos, size, start, end, T, 31, 22, end < hit);
  for (let i = 0; i < 34; i++) {
    const q = (i * 0.38197 + T * 1.58) % 1.35;
    if (q < start || q > end) continue;
    const [X, Y] = pos(q),
      r = (1.6 + 1.4 * cos(i * 24)) * sqrt(flow);
    oval(
      c,
      X + (i % 2 ? -1 : 1) * (size(q) + q * (26 + sin(i * 3) * 19)),
      Y,
      r,
      r * 1.9,
      '#b0f7faef',
      '#1593a9a3',
      0.73,
    );
  }
}
function drawBottle(c, t, act, angle = 0, slosh = 0.08, T = 0, ground = Infinity) {
  const add = act === 'fill',
    remove = act === 'pour';
  const lift = add ? fade(t, 0.008, 0.215) - fade(t, 0.805, 0.995) : remove ? fade(t, 0, 0.155) : 0;
  const { a, f, surface, flux } = liquidState(t, act, angle);
  const sx = remove ? -76 * fade(t, 0.19, 0.55) : 0,
    sy = remove ? -26 * fade(t, 0.19, 0.64) : 0;
  const wobble = clamp(slosh + sin(t * 36) * flux * 0.92, -1.25, 1.25);
  c.save();
  c.translate(sx, sy);
  c.rotate(a);
  sprite(c, 0, 0, 236, 510, assets.jar);
  if (f > 0.00035) waterLevel(c, a, surface, wobble, T, add ? flux : 0);
  if (add && flux > 0) {
    c.save();
    c.rotate(-a);
    incoming(c, t, surface, flux, T);
    c.restore();
  }
  sprite(c, 0, 0, 236, 510, assets.shell);
  if (remove && flux > 0.0001) {
    c.save();
    c.rotate(-a);
    outgoing(c, t, a, flux, T, ground - sy);
    c.restore();
  }
  c.save();
  if (remove) {
    c.rotate(-a * lift);
    c.translate(-sx * lift, -sy * lift);
    c.globalAlpha *= 1 - fade(t, 0.19, 0.345);
  }
  c.translate(lift * (remove ? 150 : 133), -209 - lift * 47 - sin(lift * PI) * 48);
  c.rotate(lift * 0.46);
  c.translate(0, 209);
  sprite(c, 0, 0, 236, 510, assets.lid);
  c.restore();
  c.restore();
}

export function drawProduct(
  c,
  kind,
  x,
  y,
  h,
  {
    angle: a = 0,
    alpha = 1,
    shadow = true,
    action: act = 'idle',
    progress: t = 0,
    sway = 0,
    seconds: tick = 0,
    ground = Infinity,
  } = {},
) {
  if (!assets.gel) return;
  c.save();
  c.translate(x, y);
  let z = h / 500;
  c.scale(z, z);
  c.globalAlpha *= alpha;
  if (shadow) {
    c.save();
    if (act === 'pack') c.globalAlpha *= 0.085 + 0.915 * fade(t, 0.02, 0.43);
    if (act === 'pour') {
      c.translate(-76 * fade(t, 0.19, 0.55), 48 * fade(t, 0.12, 0.4));
      c.rotate(1.6 * fade(t, 0.08, 0.55));
      c.globalAlpha *= 1 - 0.55 * fade(t, 0.1, 0.42);
    }
    blobShadow(c, 23, 48, 177, 294, '#2c1b1254', a - 0.04);
    blobShadow(c, 11, 71, 133, 244, '#2d181059', a);
    blobShadow(c, 12, 215, 122, 64, '#38261b48', a - 0.03);
    c.restore();
  }
  if (kind === 'gel') {
    c.rotate(a);
    drawGel(c, t, act, sway);
  } else if (kind === 'water') drawBottle(c, t, act, a, sway, tick, (ground - y) / z);
  else tag(c, act, t, act === 'idle' ? 0.29 : a);
  c.restore();
}
export function iconShot(c, kind, x, y, h, a = 0, shadow = false) {
  if (!assets.gel) return;
  c.save();
  c.translate(x, y);
  c.rotate(a);
  if (shadow) blobShadow(c, h * 0.03, h * 0.08, h * 0.39, h * 0.65, '#07180e75');
  sprite(c, 0, 0, (h * 280) / 520, h, assets[kind + 'Pic']);
  c.restore();
}
