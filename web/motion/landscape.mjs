import {
  TAU,
  sin,
  cos,
  abs,
  lerp,
  clamp,
  rng,
  ctx,
  clearCanvas,
  grad,
  disk,
  mark,
} from './canvas.mjs';
function mesh(c, points, b, yMin, w, active, depth) {
  const left = points[0][0],
    right = points.at(-1)[0],
    span = right - left;
  if (!(span > 0)) return;
  let shading = grad(
    c,
    0,
    yMin,
    0,
    b,
    ...[
      [0, '#e8ff6d9a'],
      [0.35, '#8ecd4e4c'],
      [1, '#5ab22603'],
    ],
  );
  c.beginPath();
  c.moveTo(left, b);
  for (let [x, y] of points) c.lineTo(x, y);
  c.lineTo(right, b);
  c.closePath();
  c.fillStyle = shading;
  c.fill();
  if (depth < 0.01) return;
  c.save();
  c.clip();
  let N = 32,
    paths = [],
    columns = Math.ceil(w / 6);
  const count = points.length - 1;
  const q = clamp((active - left) / span),
    pad = (b - yMin) * 0.26;
  for (let i = 0; i <= N; i++) {
    const f = (i / N) * depth,
      lift = Math.pow(1 - f, 1.12),
      row = [];
    let j0 = 0;
    for (let k = 0; k <= columns; k++) {
      let v = k / columns,
        u = clamp(v + f * 0.045 * Math.sin(6 * v + 3 * q) + f * 0.07 * (q - 0.5));
      const x = left + u * span;
      while (j0 < count - 1 && points[j0 + 1][0] < x) j0++;
      while (j0 && points[j0][0] > x) j0--;
      const a = points[j0],
        d = points[j0 + 1];
      const y = lerp(a[1], d[1], (x - a[0]) / (d[0] - a[0] || 1)),
        z =
          lerp(y, b, 1 - lift) +
          Math.sin(Math.PI * f) *
            pad *
            (0.28 * Math.sin(v * 15 + q * 5 - f * 4) + 0.18 * Math.sin(v * 38 - 7 * f) + 0.15);
      row.push([left + v * span, z]);
    }
    paths.push(row);
    c.globalAlpha = depth * (0.64 - 0.47 * f);
    mark(c, row, '#bce964', i % 5 === 0 ? 1.12 : 0.72);
  }
  for (let k = 0; k <= columns; k++) {
    c.globalAlpha = depth * (0.1 + 0.28 * Math.exp(-(((k / columns - q) * 9) ** 2)));
    mark(
      c,
      paths.map((row, i) => [row[k][0] + (i / N) * (row[k][0] - w * 0.5) * 0.26, row[k][1]]),
      '#c4f16e',
      0.7,
    );
  }
  c.globalAlpha = depth;
  const lamp = grad(
    c,
    active - w * 0.19,
    0,
    active + w * 0.19,
    0,
    ...[
      [0, '#dfff6000'],
      [0.43, '#cdff442b'],
      [0.5, '#ecff864a'],
      [0.57, '#cdff442b'],
      [1, '#dfff6000'],
    ],
  );
  c.fillStyle = lamp;
  c.fillRect(left, yMin, span, b - yMin);
  c.restore();
}
const light = [
  '#b9d7cf',
  '#f2efd3',
  '#fffbdb',
  '#adc6ad',
  '#77a393',
  '#598573',
  '#406d58',
  '#234b3e',
  '#153c31',
  '#e67437',
];
const warm = [
  '#d6886d',
  '#ffe0a5',
  '#ffe3a3',
  '#e6ae79',
  '#c87e5a',
  '#a45942',
  '#743e37',
  '#49362f',
  '#302b29',
  '#f5cf49',
];
function fir(c, x, y, s, rng) {
  c.beginPath();
  c.moveTo(x, y - s);
  for (let sgn of [1, -1]) {
    for (let i = 1; i <= 7; i++) {
      const t = sgn === 1 ? i : 8 - i;
      c.lineTo(x + sgn * s * (0.033 + 0.023 * t) * (0.72 + 0.35 * rng()), y - s * (1 - t / 7.8));
      c.lineTo(x + sgn * s * (0.009 + 0.015 * t), y - s * (1 - t / 7.8 + 0.05 * sgn));
    }
    if (sgn === 1) {
      c.lineTo(x, y);
      c.lineTo(x - 0.04 * s, y - 0.09 * s);
    }
  }
  c.closePath();
  c.fill();
}
let artKey = '',
  stages = [],
  grain;
function poster(w, h, r, colors) {
  const rand = rng(179),
    out = [],
    b = w + 200;
  const sky = ctx(b, h, r);
  sky.fillStyle = grad(
    sky,
    0,
    0,
    0,
    h * 0.7,
    ...[
      [0, colors[0]],
      [0.65, colors[1]],
      [1, colors[2]],
    ],
  );
  sky.fillRect(0, 0, b, h);
  let sunX = w * 0.747 + 100,
    sunY = h * 0.24,
    R = Math.min(w * 0.095, h * 0.141);
  let halo = sky.createRadialGradient(sunX, sunY, 0, sunX, sunY, R * 2.4);
  halo.addColorStop(0, '#fffebcff');
  halo.addColorStop(1, '#ffedb800');
  sky.fillStyle = halo;
  sky.fillRect(0, 0, b, h);
  disk(sky, sunX, sunY, R, colors === light ? '#f7b953' : '#ffefac');
  for (let i = 0; i < 28; i++) {
    let x = rand() * b,
      y = h * (0.1 + rand() * 0.32);
    sky.fillStyle = '#fffbe86b';
    sky.beginPath();
    sky.moveTo(x - 35, y);
    sky.quadraticCurveTo(x + 50, y - 1 - rand() * 4, x + 50 + rand() * 100, y);
    sky.fill();
  }
  out.push(sky.canvas);
  for (let j = 0; j < 4; j++) {
    const a = ctx(b, h, r),
      f = j / 3,
      ink = colors[3 + j];
    const ridge = (x) => {
      let p = (x - 100) / w;
      return (
        h *
        (0.33 +
          f * 0.29 +
          0.072 * Math.sin(p * 8 + 2.2 * j) +
          0.039 * Math.cos(p * 15 + 2 * j) +
          0.021 * Math.sin(p * 36 + 0.2 * j) +
          0.014 * Math.sin(p * 61 + 1.2 * j) +
          0.007 * Math.cos(p * 120) +
          0.003 * Math.sin(p * 322))
      );
    };
    a.beginPath();
    a.moveTo(0, h);
    for (let x = 0; x <= b; x++) a.lineTo(x, ridge(x) + rand() * 2);
    a.lineTo(b, h);
    a.closePath();
    a.fillStyle = grad(
      a,
      0,
      h * 0.29 + f * h * 0.3,
      0,
      h * (0.73 + 0.15 * f),
      ...[
        [0, ink],
        [1, colors[1]],
      ],
    );
    a.fill();
    a.save();
    a.clip();
    for (let i = 0; i < b * 0.75; i++) {
      let x = rand() * b,
        y = ridge(x),
        d = h * rand() * 0.47;
      a.fillStyle = rand() > 0.5 ? '#fffeeb12' : '#17342809';
      a.beginPath();
      a.moveTo(x, y);
      a.lineTo(x + 4, y - 7);
      a.lineTo(x + d * 0.85, y + d);
      a.closePath();
      a.fill();
    }
    a.restore();
    a.fillStyle = ink;
    for (let x = 0; x < b; x += 1 + rand() * 2.6) fir(a, x, ridge(x) + 5, (4 + rand() * 9) * (f + 0.36), rand);
    out.push(a.canvas);
  }
  let front = ctx(b, h, r);
  for (let i = 0; i < 450; i++) {
    let x = rand() * b;
    front.fillStyle = rand() > 0.5 ? colors[7] : colors[8];
    fir(
      front,
      x,
      h - 29,
      h * (0.05 + 0.32 * Math.pow(Math.abs((2 * (x - 100)) / w - 1), 3)) * (0.18 + rand() * 0.8),
      rand,
    );
  }
  out.push(front.canvas);
  return out;
}
function land(c, w, h, points, b, r, day, progress, reduced) {
  const key = [w, h, r].join(':');
  if (artKey !== key) {
    artKey = key;
    stages = [poster(w, h, r, light), poster(w, h, r, warm)];
    let g = ctx(w, h),
      rand = rng(82),
      pixels = g.createImageData(w, h);
    for (let i = 0; i < pixels.data.length; i += 4) {
      let a = rand() > 0.48 ? 255 : 0;
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = a;
      pixels.data[i + 3] = rand() * 19;
    }
    g.putImageData(pixels, 0, 0);
    grain = g.canvas;
  }
  const mix = (a, b) =>
    '#' +
    [1, 3, 5]
      .map((i) =>
        Math.round(lerp(parseInt(a.slice(i, i + 2), 16), parseInt(b.slice(i, i + 2), 16), day))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('');
  const palette = day === 0 ? light : day === 1 ? warm : light.map((c, n) => mix(c, warm[n]));

  function layer(i) {
    for (let t = 0; t < 2; t++) {
      if ((t === 1 && day === 0) || (t === 0 && day === 1)) continue;
      const shift = reduced ? 0 : (0.5 - progress) * [8, 19, 39, 66, 98, 170][i];
      c.globalAlpha = t ? day : 1;
      c.drawImage(stages[t][i], shift - 100, 0, w + 200, h);
    }
    c.globalAlpha = 1;
  }
  for (let j = 0; j < 5; j++) layer(j);
  for (let i = 0; i < 5; i++) {
    const u = w * (0.52 + 0.034 * i) + (reduced ? 0 : progress * 15),
      v = h * (0.146 - 0.041 * Math.sin(i * 0.8) + i * 0.008),
      a = 3 + 1.5 * Math.sin(i * 6.8),
      d = 2.4 + 0.95 * Math.sin(i * 3 + progress * 70);
    mark(
      c,
      [
        [u - a, v - d],
        [u, v],
        [u + a, v - d * 0.9],
      ],
      '#24473bc9',
      1.2,
    );
  }
  c.save();
  c.beginPath();
  c.moveTo(0, b + 7);
  c.lineTo(0, points[0][1]);
  for (const [x, y] of points) c.lineTo(x, y);
  c.lineTo(w, points.at(-1)[1]);
  c.lineTo(w, h);
  c.lineTo(0, h);
  c.closePath();
  c.clip();
  c.fillStyle = grad(
    c,
    0,
    h * 0.36,
    0,
    h,
    ...[
      [0, palette[6]],
      [1, palette[7]],
    ],
  );
  c.fillRect(0, 0, w, h);
  for (let j = 1; j <= 13; j++)
    mark(
      c,
      points.map(([px, py]) => [px, lerp(py, h - 30, j / 14) + 7 * Math.sin(j * 0.45 + px * 0.019)]),
      '#f9fce423',
      0.7,
    );
  layer(5);
  c.restore();
  c.drawImage(grain, 0, 0);
  mark(c, points, palette[8], 7);
  mark(c, points, '#faf0cc', 3.5);
  c.fillStyle = grad(
    c,
    0,
    b + 1,
    0,
    h,
    ...[
      [0, palette[8] + '00'],
      [0.35, palette[8]],
      [1, palette[8]],
    ],
  );
  c.fillRect(0, b, w, h - b);
}
// A peak can fall between the wheels. Find the highest contact under each
// tyre, then pivot the bicycle around the midpoint of its axles.
function axleHeight(road, x, radius) {
  let y = Infinity;
  for (let i = 1; i < road.length; i++) {
    const [ax, ay] = road[i - 1], [bx, by] = road[i];
    if (ax > x + radius) break;
    if (bx < x - radius || ax === bx) continue;
    const slope = (by - ay) / (bx - ax);
    const t = clamp(x - radius * slope / Math.hypot(1, slope), ax, bx);
    const rim = Math.sqrt(Math.max(0, radius ** 2 - (t - x) ** 2));
    y = Math.min(y, ay + (t - ax) * slope - rim);
  }
  if (Number.isFinite(y)) return y;
  return (x < road[0][0] ? road[0][1] : road.at(-1)[1]) - radius;
}

function rider(c, road, x, s, legTravel) {
  let angle = 0, y;
  for (let i = 0; i < 4; i++) {
    const span = 19 * s * cos(angle);
    const rear = axleHeight(road, x - span, 12.8 * s);
    const front = axleHeight(road, x + span, 12.8 * s);
    angle = clamp(Math.atan2(front - rear, span * 2), -0.68, 0.68);
    y = Math.min(rear + 19 * s * sin(angle), front - 19 * s * sin(angle));
  }
  c.save();
  c.translate(x, y - 2);
  c.scale(s, s);
  c.rotate(angle);
  c.translate(0, 12.8);
  const ink = '#102b26',
    cream = '#fff9da',
    tire = '#152f2a',
    accent = '#ff6439',
    a = legTravel,
    r = 12.8;
  let back = [-19, -r],
    front = [19, -r],
    hub = [-1, -r + 1],
    saddle = [-7, -34],
    head = [12, -29];
  for (let p of [back, front]) {
    disk(c, ...p, r, null, tire, 2.8);
    disk(c, ...p, r - 1, null, '#f4f4dd', 0.75);
    disk(c, ...p, 1.8, ink);
    for (let i = 0; i < 6; i++) {
      let t = a * 0.47 + (i * Math.PI) / 3;
      mark(c, [p, [p[0] + r * Math.cos(t), p[1] + r * Math.sin(t)]], '#263e3470', 0.64);
    }
  }
  function leg(phase, color) {
    const hip = [-7, -35 + Math.cos(phase * 2) * 0.55],
      p = [hub[0] + 6 * Math.cos(phase), hub[1] + 6 * Math.sin(phase)];
    const ankle = [p[0] - 2, p[1] - 2],
      dx = ankle[0] - hip[0],
      dy = ankle[1] - hip[1],
      hyp = Math.hypot(dx, dy),
      f = Math.sqrt(Math.max(0, 15 * 15 - (hyp * hyp) / 4)) / hyp;
    let knee = [hip[0] + dx / 2 + dy * f, hip[1] + dy / 2 - dx * f];
    mark(c, [hub, p], ink, 1.6);
    mark(c, [hip, knee, ankle], color, 3.7);
    mark(c, [hip, [lerp(hip[0], knee[0], 0.65), lerp(hip[1], knee[1], 0.65)]], ink, 6.5);
    mark(c, [ankle, [p[0] + 3, p[1] - 1]], cream, 3.2);
  }
  leg(a + Math.PI, '#945b41');
  mark(c, [back, hub, head, saddle, back], cream, 2.2);
  mark(c, [saddle, hub], cream, 2.1);
  mark(c, [front, head, [12, -34], [18, -34], [19, -31], [16, -29]], ink, 1.9);
  mark(
    c,
    [
      [-12, -34],
      [-3, -34],
    ],
    ink,
    2.7,
  );
  disk(c, ...hub, 3.5, null, ink, 1.6);
  leg(a, '#d58a60');
  mark(
    c,
    [
      [-7, -36],
      [0, -44],
      [8, -46],
    ],
    accent,
    9,
  );
  mark(
    c,
    [
      [-4, -39],
      [-3, -41],
    ],
    cream,
    2,
  );
  mark(
    c,
    [
      [8, -45],
      [10, -37],
      [17, -34],
    ],
    '#bb6b4c',
    3.8,
  );
  mark(
    c,
    [
      [7, -46],
      [9, -42],
    ],
    accent,
    6,
  );
  disk(c, 12, -50, 4.8, '#da8a62');
  mark(
    c,
    [
      [12, -50],
      [17, -50],
    ],
    ink,
    2.4,
  );
  c.beginPath();
  c.ellipse(11, -53, 7, 4.7, -0.14, Math.PI * 0.84, 2 * Math.PI);
  c.fillStyle = cream;
  c.fill();
  mark(
    c,
    [
      [6, -52],
      [11, -54],
    ],
    ink,
    1.1,
  );
  c.restore();
}

// No profile means no altitude curve. A flowing band is a visual response
// to the distance dial only and has no altitude labels or plotted stops.
function ribbons(c, w, h, u, energy, depth) {
  const b = h * 0.42;
  c.save();
  c.globalCompositeOperation = 'lighter';
  const count = depth > 0.01 ? 32 : 4;
  for (let k = 0; k < count; k++) {
    const f = k / (count - 1);
    c.beginPath();
    for (let x = 0; x <= w + 3; x += 3) {
      const t = x / w,
        p = TAU * t;
      const spread = sin(p * 1.5 + u * 14 + f * 2.9) + 0.52 * cos(p * 2.4 + f * 1.7 - u * 8);
      const wave = sin(p * 1.02 + u * 12) * h * 0.074;
      const y = b + wave + spread * h * (0.097 + 0.038 * energy) + depth * (f - 0.5) * h * 0.144;
      c.lineTo(x, y);
    }
    c.lineWidth = k % 8 === 0 ? 1.25 : 0.65;
    c.globalAlpha = (0.25 + f * 0.36) * (depth * 0.78 + 0.22);
    c.strokeStyle = k % 8 === 0 ? '#d7f749' : f < 0.55 ? '#58ba7b' : '#a7dd49';
    c.stroke();
  }
  c.restore();
}

export function decorate(s) {
  const { ruler } = s,
    forest = s.mode === 'trail';
  const canvas = document.createElement('canvas');
  canvas.className = 'course-art';
  canvas.setAttribute('aria-hidden', 'true');
  ruler.viewport.prepend(canvas);
  const button = document.createElement('button');
  button.className = 'style-switch';
  button.type = 'button';
  ruler.root.closest('.ruler-section').querySelector('h2').after(button);
  s.root.hidden = true;
  let amount = forest ? 0 : 1,
    target = amount,
    layout;
  const update = () => {
    button.textContent = forest ? (target ? '看晨光' : '看夕照') : target ? '立体' : '平面';
    button.setAttribute(
      'aria-label',
      forest ? (target ? '切到晨光' : '切到夕照') : target ? '切到平面' : '切到立体',
    );
    button.setAttribute('aria-pressed', !!target);
  };
  update();
  button.onclick = () => {
    target = 1 - target;
    update();
    s.request();
  };
  function paint() {
    if (!layout) return;
    const { c, w, h, d } = clearCanvas(canvas, 1.6);
    if (!w || !h) return;
    const progress = s.reduced ? 0.5 : ruler.cursor / s.total;
    const { terrainPoints: points, baseline, bottom, anchorY } = layout;
    if (forest) {
      const road = points.length
        ? points
        : [
            [0, baseline - 51],
            [w, baseline - 51],
          ];
      land(c, w, h, road, baseline + 6, d, amount, progress, s.reduced);
      const x = w * 0.5;
      if (x >= road[0][0] && x <= road.at(-1)[0]) {
        const y = points.length ? anchorY({ distanceMeters: ruler.cursor }) : baseline - 51;
        rider(c, road, x, Math.min(1.14, w / 390, (y - 44) / 62), progress * 182);
      }
    } else if (!s.profile) ribbons(c, w, h, progress, ruler.wave, amount);
    else if (points.length > 1) mesh(c, points, bottom, 64, w, w / 2, amount);
  }
  ruler.onDraw = (next) => {
    layout = next;
    paint();
  };
  return {
    draw(now, dt) {
      if (target === amount) return;
      amount = s.reduced || abs(amount - target) < 0.008 ? target : lerp(amount, target, 1 - Math.exp(-dt * 9));
      paint();
      return amount !== target;
    },
    destroy() {
      button.remove();
      canvas.remove();
      stages = [];
      grain = null;
      artKey = '';
    },
  };
}
