import {
  PI,
  sin,
  abs,
  min,
  max,
  floor,
  round,
  lerp,
  clamp,
  fade,
  mono,
  din,
  ctx,
  clearCanvas,
  xg,
  yg,
  ink,
  disk,
  oval,
  mark,
  words,
  logo,
  numbered,
} from './canvas.mjs';

import { icon } from '../artwork.mjs';
import { distanceLabel } from '../workout.mjs';
import { confirmAt, supplyStroke, supplySurface } from './supply.mjs';
import { altitude, overview, scrub, stationColor, stepAt, updateSlider } from './controls.mjs';
import { actions, iconShot, material } from './equipment.mjs';

function fabric(c) {
  let p = ctx(9, 7, 2);
  for (let y = 0; y < 2; y++)
    for (let x = 0; x < 3; x++) {
      const a = 4.5 * x + y * 2.25,
        b = 3.5 * y;
      oval(p, a, b, 1.1, 1.4, '#04080896');
      mark(
        p,
        [
          [a - 1, b + 1],
          [a, b + 1.6],
          [a + 1, b + 1],
        ],
        '#c2d5c73a',
        0.54,
      );
    }
  const fabric = c.createPattern(p.canvas, 'repeat');
  fabric.setTransform(new DOMMatrix().scale(0.34));
  return fabric;
}
function stitch(c, ps, color, l = 1, cycle = [4, 3]) {
  c.setLineDash(cycle);
  mark(c, ps, color, l);
  c.setLineDash([]);
}
function sew(c, ps) {
  mark(c, ps, '#101712cc', 8);
  mark(c, ps, '#59615e87', 5.5);
  mark(c, ps, '#212422', 3.6);
  stitch(c, ps, '#93988bce', 0.96, [2.7, 3.5]);
}
function cloth(c, w, h, s, slots, x0, size, spawn, from, textile) {
  const small = w < 780,
    deep = h * 0.43;
  c.save();
  c.beginPath();
  c.moveTo(0, h * 0.32);
  c.quadraticCurveTo(w * 0.55, h * 0.18, w, h * 0.31);
  c.lineTo(w, h);
  c.lineTo(0, h);
  c.closePath();
  c.shadowColor = '#181e135c';
  c.shadowBlur = 17;
  c.shadowOffsetY = 8;
  ink(c, yg(c, 0, h, '#111714', '#4c554d', '#111713'), '#19211b', 3);
  c.shadowColor = 'transparent';
  ink(c, textile);
  const yEdge = (x) => h * 0.29 - 0.04 * h * sin((PI * x) / w);
  for (let j of [0, 5])
    stitch(
      c,
      Array.from({ length: 42 }, (_, i) => [(w * i) / 41, yEdge((w * i) / 41) + 4 + j]),
      '#bdbbaa7e',
      1.2,
    );
  const active = (v) => (v ? s.stop?.id === v.id : !s.stop),
    N = slots.length,
    fx = s.motion;
  for (let i = 0; i < N; i++) {
    const target = x0 + size * (i + 0.5),
      p = slots[i];
    if (!p) continue;
    const mid = spawn && from.has(p.id) ? lerp(target, from.get(p.id) * w, spawn ** 3) : target;
    let selected = active(p);
    let a = (i % 2 ? 0.081 : -0.072) * (1 + 0.34 * sin(i * 23)) + 0.13 * clamp((target - mid) / size, -1, 1);
    let H = min(h * 1.38, size * 1.54),
      up = selected && spawn ? h * (0.48 * spawn ** 3 - 0.116 * sin(spawn * PI)) : 0;
    const y = h * 0.45 - min(h * 0.308, H * 0.41) - (selected ? h * 0.102 : 0) + up;
    c.save();
    c.globalAlpha = selected ? 1 : 0.97;
    const cy = y + H * 0.5;
    c.translate(mid + size * 0.04, cy);
    c.rotate(a);
    let lift = selected && fx?.removing ? 1 - fade(fx.progress, 0.62, 0.98) : 1;
    c.globalAlpha *= lift;
    iconShot(c, p.kind, -size * 0.04, 0, H, 0, true);
    c.restore();
  }
  c.save();
  c.beginPath();
  c.moveTo(0, h * 0.46);
  for (let i = 0; i <= N; i++) {
    const x = x0 + i * size;
    c.lineTo(x, deep);
    if (i < N) c.quadraticCurveTo(x + size * 0.5, deep + h * 0.08, x + size, deep);
  }
  c.lineTo(w, h * 0.46);
  c.lineTo(w, h);
  c.lineTo(0, h);
  c.closePath();
  c.shadowColor = '#05150b8f';
  c.shadowOffsetY = -4;
  c.shadowBlur = 15;
  ink(c, '#252927');
  c.shadowColor = 'transparent';
  c.clip();
  for (let i = -1; i <= N; i++) {
    let x = x0 + i * size;
    c.fillStyle = xg(c, x, x + size, '#131713', '#343937', '#343937', '#2a302d', '#202523', '#2c3230', '#131916');
    c.fillRect(x - 1, 0, size + 2, h);
    let lit = slots[i] !== undefined && active(slots[i]);
    if (lit) {
      c.fillStyle = yg(c, deep, h, '#6c785f9e', '#3641346b', '#1a221f22');
      c.fillRect(x, 0, size, h);
    }
  }
  c.fillStyle = textile;
  c.fillRect(0, 0, w, h);
  c.fillStyle = yg(c, deep, h, '#10180e5c', '#fafcf20a', '#10170f14', '#04100c33');
  c.fillRect(0, deep, w, h);
  for (let i = 0; i <= N; i++) {
    const x = x0 + i * size;
    sew(c, [
      [x, deep],
      [x + 1, h + 0.3],
    ]);
    if (i === N) continue;
    let top = Array.from({ length: 41 }, (_, j) => [
      x + (size * j) / 40,
      deep + h * 0.16 * (j / 40) * (1 - j / 40),
    ]);
    let p = slots[i],
      selected = active(p),
      lit = selected ? '#dfff5c' : '#eef0dc';
    mark(c, top, '#0d1312', 12);
    mark(
      c,
      top.map(([a, b]) => [a, b + 1]),
      selected ? '#cada59' : '#545c59',
      6.7,
    );
    mark(
      c,
      top.map(([a, b]) => [a, b + 4]),
      '#0c100ed9',
      2,
    );
    stitch(
      c,
      top.map(([a, b]) => [a, b + 9]),
      '#b8bfaa9f',
      1.12,
      [2.5, 3],
    );
    stitch(
      c,
      top.map(([a, b]) => [a, b + 13]),
      '#0b1011',
      1.2,
      [2, 3],
    );
    const mx = x + size * 0.5,
      y = h * 0.763,
      nh = min(h * 0.22, size * 0.3);
    if (p) {
      const [distance, unit] = distanceLabel(p.distanceMeters).split(' ');
      c.font = '700 ' + nh + 'px ' + din;
      c.fillStyle = lit;
      c.textAlign = 'center';
      c.fillText(distance, mx, y + nh * 0.24, size * 0.82);
      if (h > 140 && size > 124) {
        const t = { water: 'WATER', gel: 'GEL', custom: 'TAG' }[p.kind];
        words(
          c,
          numbered(s.plan.stops.indexOf(p) + 1) + ' · ' + t + ' / ' + unit,
          mx,
          y + nh * 0.68,
          selected ? '#dcff7d' : '#c1ccc6',
          10.5,
          mono,
          500,
          'center',
        );
      } else {
        words(c, unit, mx, y + nh * 0.92, stationColor(p.kind), 10, mono, 600, 'center');
      }
    } else {
      const d = min(size * 0.57, h * 0.27);
      c.setLineDash([3, 4]);
      disk(c, mx, y, d / 2, '#0924180a', lit, 1.1);
      c.setLineDash([]);
      mark(
        c,
        [
          [mx - d * 0.17, y],
          [mx + d * 0.17, y],
        ],
        lit,
        2,
      );
      mark(
        c,
        [
          [mx, y - d * 0.17],
          [mx, y + d * 0.17],
        ],
        lit,
        2,
      );
    }
  }
  if (!small) {
    c.save();
    c.translate(x0 * 0.52, h * 0.78);
    c.rotate(-0.08);
    logo(c, -15, -17, 31, '#e0e4d78c');
    c.restore();
    for (let i = 0; i < 4; i++)
      mark(
        c,
        [
          [w - x0 * 0.79 + 8 * i, h * 0.86],
          [w - x0 * 0.65 + 8 * i, h * 0.69],
        ],
        '#afbbb18f',
        3.75,
      );
  }
  c.restore();
  c.restore();
}

export function loadingBench(s) {
  const { root } = s;
  root.innerHTML = `
   <div class="pit-desk">
    <div class="pit-details">
      <div class="pit-metrics"><span>全程 <b></b></span><span></span></div>
      <canvas class="pit-strip" aria-label="全程海拔与补给，拖动选里程"></canvas>
      <div class="odometer"><b></b><small></small></div>
      <button type="button" class="pit-edit"><span></span>${icon('pencil')}</button>
      <div class="pit-step"><button type="button" aria-label="减少里程">−</button><button type="button" aria-label="增加里程">+</button></div>
    </div>
    <canvas class="pit-product" aria-hidden="true"></canvas>
    <button type="button" class="pit-object"></button>
    <div class="pit-tools">
     <div class="pit-line"><b></b><span></span></div>
     <button type="button" class="pit-action"><i>→</i><strong></strong></button>
     <div class="pit-type">
      <button type="button" data-fuel="water">水壶</button><button type="button" data-fuel="gel">能量胶</button>
      <button type="button" aria-label="自定义补给">${icon('pencil')}</button>
     </div>
    </div>
   </div>
   <div class="jersey"><canvas aria-hidden="true"></canvas><div role="group" aria-label="骑行口袋"></div></div>`;
  const find = (x) => root.querySelector(x),
    product = find('.pit-product'),
    object = find('.pit-object'),
    action = find('.pit-action'),
    hint = find('.pit-line span'),
    track = find('.pit-strip'),
    bag = find('.jersey canvas'),
    textile = fabric(bag.getContext('2d')),
    buttons = find('.jersey div');
  let selected = 'water',
    currentAt,
    currentStop,
    lean = 0,
    target = 0,
    positions = new Map(),
    from = new Map(),
    arrived = 0,
    items = [],
    pad = 0;
  const kind = () => s.stop?.kind ?? selected;
  const command = () => material(kind(), !!s.stop);
  const paint = supplySurface(product);
  const edit = () => s.edit(s.stop ? undefined : selected);
  const stroke = supplyStroke(object, {
    action: command, disabled: () => !!s.motion, reduced: () => s.reduced,
    request: s.request, sync, tap: edit,
    commit() {
      if (s.stop && s.stop.kind !== 'custom') selected = s.stop.kind;
      s.load(selected);
    },
  });
  stroke.bind(action, () => stroke.play());
  stroke.bind(find('.supply-cue'), edit);
  function choose(k) {
    if (s.motion || stroke.busy) return;
    if (s.stop || k === 'custom') {
      s.edit(k);
      return;
    }
    selected = k;
    sync();
    s.request();
  }
  function sync() {
    const label = distanceLabel(s.at),
      [d, u] = label.split(' '),
      act = command();
    if (s.at !== currentAt || currentStop !== s.stop || s.motion) stroke.reset();
    currentAt = s.at;
    currentStop = s.stop;
    find('.pit-metrics b').textContent = distanceLabel(s.total);
    find('.pit-metrics span:last-child').textContent = altitude(s.profile, s.at);
    find('.odometer b').textContent = d;
    find('.odometer small').textContent = u;
    find('.odometer').style.setProperty('--digits', max(d.length, 4));
    find('.pit-edit span').textContent = s.stop?.reminder ?? '新补给点';
    find('.pit-edit').setAttribute('aria-label', s.stop ? '编辑提醒，' + s.stop.reminder : '编辑新补给点');
    find('.pit-line b').textContent = { water: '水壶', gel: s.entry.gel?.name ?? '能量胶', custom: s.stop?.name }[
      kind()
    ];
    hint.textContent = '';
    action.dataset.action = act;
    action.querySelector('strong').textContent = actions[act].button;
    object.setAttribute('aria-label', '点按编辑补给，' + (s.stop ? '向右拖动' : '向上拖动') + actions[act].label);
    for (const b of root.querySelectorAll('[data-fuel]')) {
      b.setAttribute('aria-pressed', b.dataset.fuel === kind());
    }
    action.setAttribute('aria-disabled', !!s.motion || stroke.busy);
    s.pending(stroke.busy);
    updateSlider(track, s.at);
  }
  object.addEventListener('pointermove', (e) => {
    if (s.reduced || s.motion || stroke.busy || e.buttons || e.pointerType !== 'mouse') return;
    target = clamp(e.offsetX / object.clientWidth - 0.5, -0.5, 0.5);
    s.request();
  });
  object.onpointerleave = () => {
    target = 0;
    s.request();
  };
  find('.pit-edit').onclick = edit;
  find('.pit-step button').onclick = () => s.pick(s.at - stepAt(s.at));
  find('.pit-step button:last-child').onclick = () => s.pick(s.at + stepAt(s.at));
  for (const b of root.querySelectorAll('[data-fuel]')) b.onclick = () => choose(b.dataset.fuel);
  find('.pit-type button:last-child').onclick = () => choose('custom');
  scrub(track, s);

  function pockets(now) {
    const { c, w, h } = clearCanvas(bag);
    const count = clamp(floor((w - 18) / 58), 3, 6) - 1;
    const stops = s.plan.stops,
      idx = stops.findIndex((p) => p.distanceMeters >= s.at);
    const first = clamp((idx < 0 ? stops.length : idx) - floor(count * 0.5), 0, max(0, stops.length - count));
    const visible = stops.slice(first, first + count).concat(null);
    pad = w < 700 ? 0.026 : 0.082;
    if (items.length !== visible.length || visible.some((p, i) => p !== items[i])) {
      items = visible;
      from = positions;
      positions = new Map();
      arrived = now;
      const nodes = items.map((p, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('aria-label', p ? distanceLabel(p.distanceMeters) + ' ' + p.reminder : '选下一个空位');
        b.onclick = () => (p ? s.pick(p.distanceMeters) : s.vacancy());
        if (p) positions.set(p.id, pad + ((1 - 2 * pad) * (i + 0.5)) / items.length);
        return b;
      });
      buttons.replaceChildren(...nodes);
    }
    buttons.style.insetInline = pad * 100 + '%';
    for (const [i, b] of [...buttons.children].entries())
      b.setAttribute('aria-pressed', items[i] === (s.stop ?? null));
    const spawn = s.reduced ? 0 : 1 - clamp((now - arrived) / 365);
    cloth(c, w, h, s, items, pad * w, (w * (1 - pad * 2)) / items.length, spawn, from, textile);
    return spawn > 0;
  }
  let animating = false;
  function draw(now, dt) {
    const state = stroke.tick(now);
    overview(track, s);
    const moving = pockets(now);
    const effect = s.motion?.inline ? s.motion : null;
    if (!!s.motion !== animating) {
      animating = !!s.motion;
      sync();
    }
    const busy = !!effect || state.busy;
    const act = effect?.action ?? command();
    const progress = effect?.progress ?? state.progress;
    if (busy) {
      const ready = state.dragging && progress >= confirmAt;
      hint.textContent = state.returning ? '已取消' : ready ? '拖回取消'
        : effect?.to === 0 ? '正在撤销' : '正在' + actions[act].active;
      action.dataset.action = act;
      const button = ready ? s.stop ? '松手移除' : '松手加入' : actions[act].button;
      action.querySelector('strong').textContent = button + ' ' + round(progress * 100) + '%';
    }
    action.style.setProperty('--completion', progress * 100 + '%');
    lean = s.reduced || busy ? 0 : lerp(lean, target, 1 - Math.exp(-dt * 16));
    paint(now, effect?.kind ?? kind(), act, state, { target: object, lean, reduced: s.reduced, effect });
    return moving || state.live || (abs(lean - target) > 0.002 && !busy && !s.reduced);
  }
  return {
    sync,
    draw,
    stop() {
      stroke.reset();
      target = 0;
      if (s.entry) sync();
      else s.pending(false);
    },
  };
}
