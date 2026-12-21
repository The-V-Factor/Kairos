import {
  PI,
  TAU,
  sin,
  cos,
  abs,
  pow,
  min,
  round,
  lerp,
  clamp,
  mono,
  rng,
  ctx,
  clearCanvas,
  disk,
  mark,
  words,
  numbered,
  press,
  hitTest,
} from './canvas.mjs';

import { icon } from '../artwork.mjs';
import { distanceLabel } from '../workout.mjs';
import { drawProduct } from './equipment.mjs';
import { routePath, pointAt, nearestPoint, panOffset } from './course.mjs';
import { updateSlider, stepAt } from './controls.mjs';
import { routeEnds } from './route-ends.mjs';
import { decorate } from './landscape.mjs';

export function classic(s) {
  if (s.mode === 'journal') return journal(s);
  if (s.mode === 'pocket') return pocket(s);
  if (s.mode === 'precision') return precision(s);
  return decorate(s);
}
function sketch(w, h, r) {
  const c = ctx(w, h, r),
    rg = rng(92);
  c.fillStyle = '#f3efdf';
  c.fillRect(0, 0, w, h);
  const m = w < 560 ? 4 : 5,
    nx = Math.ceil(w / m) + 1,
    ny = Math.ceil(h / m) + 1;
  const heights = Array.from({ length: nx * ny }, (_, i) => {
    let x = ((i % nx) / nx) * 13,
      y = (Math.floor(i / nx) / ny) * 7;
    return (
      4 * Math.cos(0.93 * x + 0.45 * y) +
      2 * Math.sin(y * 1.42 - x * 0.4) +
      Math.cos(x * 2.37 + y * 2.32) +
      0.42 * Math.sin(x * 4 - y * 3.2) +
      0.1 * Math.sin(x * 12 + y * 6) +
      0.055 * rg()
    );
  });
  for (let v = -8; v <= 8; v += 0.45) {
    c.beginPath();
    for (let y = 0; y < ny - 1; y++)
      for (let x = 0; x < nx - 1; x++) {
        let k = x + nx * y,
          a = heights[k],
          b = heights[k + 1],
          d = heights[k + nx],
          e = heights[k + nx + 1];
        if (a > v === b > v && a > v === d > v && a > v === e > v) continue;
        let has = false;
        const L = (u, t) => {
          c[has ? 'lineTo' : 'moveTo']((x + u) * m, (y + t) * m);
          has = !has;
        };
        if (a > v !== b > v) L((v - a) / (b - a), 0);
        if (b > v !== e > v) L(1, (v - b) / (e - b));
        if (e > v !== d > v) L((v - d) / (e - d), 1);
        if (d > v !== a > v) L(0, (v - a) / (d - a));
      }
    c.lineWidth = Math.round((v + 8) / 0.45) % 4 === 0 ? 1.18 : 0.66;
    c.strokeStyle = '#5276a043';
    c.stroke();
  }
  for (let x = 16; x < w; x += 54)
    for (let y = 15; y < h; y += 54) {
      mark(
        c,
        [
          [x - 3, y],
          [x + 3, y],
        ],
        '#25467566',
        0.8,
      );
      mark(
        c,
        [
          [x, y - 3],
          [x, y + 3],
        ],
        '#25467566',
        0.8,
      );
    }
  for (let i = 0; i < (w * h) / 15; i++) {
    c.fillStyle = rg() > 0.45 ? '#79664413' : '#fff8e749';
    c.fillRect(w * rg(), h * rg(), 1, 1);
  }
  return c.canvas;
}

function journal(s) {
  const { root } = s;
  const { vertices, real, length } = routePath(s.entry);
  root.innerHTML = `<canvas aria-label="点选纸上路线，联动距离尺"></canvas><span></span><button type="button" class="journal-zoom" aria-label="局部放大" aria-pressed="false">${icon('zoom')}</button>`;
  const map = root.querySelector('canvas'),
    button = root.querySelector('.journal-zoom');
  const paintEnds = routeEnds(s, map);
  let zoom = 1,
    goal = 1,
    offsetX = 0,
    offsetY = 0,
    points = [],
    pins = [],
    paper,
    key;
  button.onclick = () => {
    goal = goal === 1 ? 1.4 : 1;
    button.innerHTML = icon(goal === 1 ? 'zoom' : 'minus');
    button.setAttribute('aria-label', goal === 1 ? '局部放大' : '缩回全图');
    button.setAttribute('aria-pressed', goal !== 1);
    map.setAttribute('aria-label', goal === 1 ? '点选纸上路线，联动距离尺' : '拖动平移纸图，点路线选里程');
    s.request();
  };
  function draw(t, dt) {
    const { c, w, h, d } = clearCanvas(map);
    if (!w || !h) return;
    const next = w + '/' + h + '/' + d;
    if (next !== key) {
      paper = sketch(w, h, d);
      key = next;
    }
    zoom = s.reduced || abs(zoom - goal) < 0.005 ? goal : lerp(zoom, goal, 1 - Math.exp(-dt * 10));
    const sx = real ? min(w * 0.46, h * 0.87) : w * 0.468,
      sy = real ? sx : h * 0.842;
    offsetX = panOffset(offsetX, zoom);
    offsetY = panOffset(offsetY, zoom);
    const left = w * (0.5 + (offsetX - 0.5) * zoom),
      top = h * (0.5 + (offsetY - 0.5) * zoom);
    c.drawImage(paper, left, top, w * zoom, h * zoom);
    points = vertices.map(([x, y]) => [left + (0.5 * w + x * sx) * zoom, top + (0.5 * h + y * sy) * zoom]);
    mark(c, points, '#fff9e8', w > 560 ? 9 : 6);
    mark(c, points, '#174783', w > 560 ? 4.6 : 3.3);
    pins = [];
    s.plan.stops.forEach((p, i) => {
      const here = pointAt(points, length, p.distanceMeters);
      if (!here) return;
      const [x, y] = here;
      const pin = { x, y, r: 16, stop: p, index: i };
      // A stop at a shared start/finish is drawn last and tested first when selected.
      if (p.distanceMeters === s.at) pins.unshift(pin);
      else pins.push(pin);
    });
    paintEnds(c, w, h, [points[0], pointAt(points, length, s.total)], pins);
    for (const { x, y, index } of pins.toReversed()) {
      disk(c, x, y, 10, '#fcf5e4', '#204776', 1.7);
      words(c, numbered(index + 1), x, y + 3, '#16447a', 9, mono, 650, 'center');
    }
    const cursor = pointAt(points, length, s.at);
    if (cursor) {
      const [x, y] = cursor;
      disk(c, x, y, 16, '#d24f3529', '#b73425', 2);
      if (!s.stop) disk(c, x, y, 5, '#d84c2f', '#fff9ef', 2);
    }
    root.querySelector('span').textContent =
      s.at > length ? '当前位置超出路书' : goal > 1 ? '拖动平移 · 点路线选位' : real ? '路书轨迹 · 底图示意' : '路线示意';
    return zoom !== goal;
  }
  function select(x, y) {
    const pin = hitTest(pins, x, y);
    const point = nearestPoint(points, length, x, y);
    if (pin || point.distance < 46) s.pick(pin ? pin.stop.distanceMeters : point.meters);
  }
  press(map, {
    start(h) {
      if (goal > 1) h.origin = [offsetX, offsetY];
    },
    move(h, dx, dy) {
      if (h.origin) {
        offsetX = panOffset(h.origin[0] + dx / h.w / zoom, zoom);
        offsetY = panOffset(h.origin[1] + dy / h.h / zoom, zoom);
        s.request();
      } else select(h.x + dx, h.y + dy);
    },
    end(h, cancel) {
      if (!cancel && !h.moved) select(h.x, h.y);
    },
  });
  return { draw };
}

function pocket(s) {
  const { root } = s;
  root.innerHTML = `<canvas aria-hidden="true"></canvas>
  <button type="button" class="fan-back" aria-label="上一站">${icon('chevron')}</button>
  <button type="button" class="fan-focus"><span></span></button>
  <button type="button" class="fan-next" aria-label="下一站">${icon('chevron')}</button>
  <button type="button" class="fan-spread" aria-pressed="false">展开</button>`;
  const canvas = root.querySelector('canvas'),
    focus = root.querySelector('.fan-focus'),
    toggle = root.querySelector('.fan-spread');
  let shown = 0,
    target = 0,
    selected = 0,
    spread = 1,
    width = 1,
    drag = false;
  function sync() {
    const stops = s.plan.stops;
    selected = stops.reduce(
      (idx, stop, i) => (abs(stop.distanceMeters - s.at) < abs(stops[idx].distanceMeters - s.at) ? i : idx),
      0,
    );
    target = selected;
    const stop = stops[selected];
    focus.querySelector('span').textContent = stop
      ? distanceLabel(stop.distanceMeters) + ' · ' + stop.reminder
      : '＋ 添加补给';
    focus.setAttribute('aria-label', stop ? '编辑 ' + stop.reminder : '添加补给');
    toggle.hidden = stops.length < 2;
    root.querySelector('.fan-back').disabled = selected === 0;
    root.querySelector('.fan-next').disabled = selected >= stops.length - 1;
  }
  sync();
  shown = target;
  function choose(i) {
    const stop = s.plan.stops[i];
    if (stop) s.pick(stop.distanceMeters);
  }
  function edit() {
    s.edit(undefined, s.plan.stops[selected]?.distanceMeters);
  }
  toggle.onclick = () => {
    width = width === 1 ? 1.34 : 1;
    toggle.textContent = width === 1 ? '展开' : '收拢';
    toggle.setAttribute('aria-pressed', width > 1);
    s.request();
  };
  root.querySelector('.fan-back').onclick = () => choose(selected - 1);
  root.querySelector('.fan-next').onclick = () => choose(selected + 1);
  focus.onclick = (e) => {
    if (!e.detail) edit();
  };
  const spacing = () => min(0.246 * canvas.clientWidth, canvas.clientHeight * 0.72) * spread;
  for (const el of [focus, canvas])
    press(el, {
      start(h) {
        // Start from the selected station, even during the previous slide.
        h.origin = target;
        h.spacing = spacing();
        h.offset = h.clientX - canvas.getBoundingClientRect().left - canvas.clientWidth / 2;
        drag = true;
      },
      move(h, dx) {
        if (!s.plan.stops.length) return;
        shown = clamp(h.origin - dx / h.spacing, 0, s.plan.stops.length - 1);
        s.request();
      },
      end(h, cancel) {
        drag = false;
        if (!cancel) {
          if (h.moved) choose(round(shown));
          else if (abs(h.offset) <= h.spacing / 2 || !s.plan.stops.length) edit();
          else choose(selected + Math.sign(h.offset));
        }
        s.request();
      },
    });
  function draw(t, dt) {
    const { c, w, h } = clearCanvas(canvas);
    if (!w || !h) return;
    const tween = (a, b) => (s.reduced || abs(a - b) < 0.001 ? b : lerp(a, b, 1 - Math.exp(-dt * 14)));
    if (!drag) shown = tween(shown, target);
    spread = tween(spread, width);
    const stops = s.plan.stops;
    const packets = stops.length ? stops : [{ kind: 'gel' }];
    const list = packets
      .map((p, i) => ({ p, delta: i - shown }))
      .filter((a) => abs(a.delta) < 2)
      .sort((a, b) => abs(b.delta) - abs(a.delta));
    const step = spacing();
    for (const { p, delta } of list) {
      const dist = abs(delta),
        size = clamp(1 - dist * 0.245, 0.5, 1);
      const x = w * 0.5 + Math.sign(delta) * min(w * 0.72, pow(dist, 0.9) * step);
      const spin = ((delta * 18 - 7 * clamp(1 - dist)) * PI) / 180;
      drawProduct(c, p.kind, x, h * 0.45 + dist * h * 0.082, h * 0.836 * size, {
        angle: spin,
        sway: delta,
        action: stops.length ? 'idle' : 'pack',
        alpha: clamp(1.01 - (dist - 1) * 1.18),
      });
    }
    return (!drag && shown !== target) || spread !== width;
  }
  return { sync, draw };
}

function precision(s) {
  const { root } = s;
  root.innerHTML = `
  <button type="button" class="dial-minus" aria-label="减少里程">−</button>
  <div class="dial" role="slider" aria-label="旋转选里程" tabindex="0" aria-valuemin="0">
    <i></i><strong></strong>
  </div>
  <button type="button" class="dial-plus" aria-label="增加里程">+</button>
  <button type="button" class="dial-range" aria-pressed="false">微调</button>`;
  const wheel = root.querySelector('.dial'),
    button = root.querySelector('.dial-range');
  wheel.setAttribute('aria-valuemax', s.total);
  let coarse = false,
    turn = 0;
  const step = () => stepAt(s.at, coarse);
  function sync() {
    const unit = step();
    wheel.querySelector('strong').textContent = unit >= 100 ? unit / 1000 + ' KM' : unit + ' M';
    wheel.querySelector('i').style.transform = 'rotate(' + turn + 'rad)';
    updateSlider(wheel, s.at);
    button.textContent = coarse ? '粗调' : '微调';
    button.setAttribute('aria-pressed', coarse);
    button.setAttribute('aria-label', coarse ? '改用微调' : '改用粗调');
  }
  function nudge(n) {
    const value = clamp(s.at + n * step(), 0, s.total);
    if (value !== s.at) turn += (n * TAU) / 40;
    s.pick(value);
  }
  button.onclick = () => {
    coarse = !coarse;
    sync();
  };
  root.querySelector('.dial-minus').onclick = () => nudge(-1);
  root.querySelector('.dial-plus').onclick = () => nudge(1);
  wheel.onkeydown = (e) => {
    const n = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 };
    if (Object.hasOwn(n, e.key)) {
      e.preventDefault();
      nudge(n[e.key]);
    }
    if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      s.pick(e.key === 'Home' ? 0 : s.total);
    }
  };
  press(wheel, {
    start(h) {
      h.prev = Math.atan2(h.y - h.h / 2, h.x - h.w / 2);
      h.rest = 0;
    },
    move(h, dx, dy) {
      const a = Math.atan2(h.y + dy - h.h / 2, h.x + dx - h.w / 2);
      h.rest += (Math.atan2(sin(a - h.prev), cos(a - h.prev)) * 40) / TAU;
      h.prev = a;
      const ticks = Math.trunc(h.rest);
      if (ticks) {
        h.rest -= ticks;
        nudge(ticks);
      }
    },
  });
  return { sync };
}
