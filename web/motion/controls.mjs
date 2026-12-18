import { abs, min, round, clearCanvas, yg, disk, mark, press } from './canvas.mjs';

import { icon } from '../artwork.mjs';
import { distanceLabel, roundedMeters } from '../workout.mjs';
import { elevationAt, visibleTerrain } from '../terrain.mjs';
import { actions, material } from './equipment.mjs';

export function altitude(profile, at) {
  const y = elevationAt(profile, at);
  if (y === null) return profile ? '超出海拔范围' : '暂无海拔';
  return (profile.source === 'simulation' ? '模拟海拔 ' : '海拔 ') + round(y) + ' m';
}

export function stationColor(kind) {
  return { water: '#4ce1f0', gel: '#ff6948', custom: '#ffc65e' }[kind];
}

export function stepAt(at, coarse = false) {
  return at >= 1000 ? (coarse ? 1000 : 100) : coarse ? 10 : 0.1;
}

export function scrub(el, s, pad = 10) {
  el.setAttribute('role', 'slider');
  el.setAttribute('aria-valuemin', 0);
  el.setAttribute('aria-valuemax', s.total);
  el.tabIndex = 0;
  el.onkeydown = (e) => {
    const step = stepAt(s.at);
    const to = {
      Home: 0,
      End: s.total,
      ArrowLeft: s.at - step,
      ArrowRight: s.at + step,
      PageDown: s.at - step * 10,
      PageUp: s.at + step * 10,
    };
    if (Object.hasOwn(to, e.key)) {
      e.preventDefault();
      s.pick(to[e.key]);
    }
  };
  function move(h, dx, snap) {
    const x = h.x + dx,
      pixels = (h.w - 2 * pad) / s.total,
      at = (x - pad) / pixels;
    const stop =
      snap &&
      s.plan.stops
        .filter((p) => abs(p.distanceMeters - at) * pixels < 10)
        .sort((a, b) => abs(a.distanceMeters - at) - abs(b.distanceMeters - at))[0];
    s.pick(stop ? stop.distanceMeters : at);
  }
  press(el, {
    start: () => s.pause(),
    move: (h, dx) => move(h, dx, false),
    end(h, cancel) {
      if (!cancel && !h.moved) move(h, 0, true);
    },
  });
}

export function updateSlider(el, at) {
  el.setAttribute('aria-valuenow', at);
  el.setAttribute('aria-valuetext', distanceLabel(at));
}

// This overview always spans the whole plan, even when the distance ruler
// is zoomed. Outside recorded terrain the rail stays flat and unfilled.
export function overview(el, s) {
  const { c, w, h } = clearCanvas(el);
  if (w < 20 || !h) return;
  const { at, profile, plan, total } = s;
  const line = '#456248', base = '#152620';
  const x = (m) => 10 + ((w - 20) * m) / total,
    b = h - 7;
  const domain = s.ruler.domain;
  const y = (m) => {
    const alt = elevationAt(profile, m);
    return alt === null
      ? profile
        ? b
        : h * 0.53
      : b - 4 - ((h - 16) * (alt - domain.bottom)) / (domain.top - domain.bottom);
  };
  c.globalAlpha = 0.38;
  mark(
    c,
    [
      [10, y(-1)],
      [w - 10, y(-1)],
    ],
    base,
    1.3,
  );
  c.globalAlpha = 1;
  if (profile) {
    const pts = visibleTerrain(profile, 0, total, [...plan.stops.map((p) => p.distanceMeters), at], 100).map(
      (p) => [x(p.distanceMeters), y(p.distanceMeters)],
    );
    if (pts.length) {
      mark(c, [[10, b], ...pts, [pts.at(-1)[0], b]], null, 1, yg(c, 0, h, line + '90', line + '0a'), true);
      mark(c, pts, line, 1.5);
    }
  }
  for (const stop of plan.stops)
    disk(
      c,
      x(stop.distanceMeters),
      y(stop.distanceMeters),
      4,
      stationColor(stop.kind),
      '#25483a',
      1.3,
    );
  const X = x(at),
    Y = y(at);
  mark(
    c,
    [
      [X, 3],
      [X, h - 2],
    ],
    base,
    1.5,
  );
  disk(c, X, Y, 6, '#dcff59', '#1b321e', 1.8);
  disk(c, X, Y, 2, '#1c2d1c');
}

export function transport(s, playText, actionText) {
  const element = s.root.querySelector('.motion-transport');
  element.innerHTML = `<button type="button" data-back aria-label="上一站">${icon('chevron')}</button>
 <button type="button" data-play></button>
 <button type="button" data-next aria-label="下一站">${icon('chevron')}</button>`;
  const play = element.querySelector('[data-play]');
  play.onclick = () => s.toggle();
  element.querySelector('[data-back]').onclick = () => s.jump(-1);
  element.querySelector('[data-next]').onclick = () => s.jump(1);
  return () => {
    play.textContent = s.playing ? 'Ⅱ 暂停' : '▶ ' + playText;
    play.setAttribute('aria-label', s.playing ? '暂停' + actionText : actionText);
    play.setAttribute('aria-pressed', s.playing);
  };
}

export function stageFooter(s, playText, actionText) {
  const footer = document.createElement('div');
  footer.className = 'motion-footer';
  footer.innerHTML = `<div class="motion-transport"></div>
 <div class="stage-actions">
   <button type="button" class="stage-edit">${icon('pencil')}<span></span></button>
   <button type="button" class="stage-remove"></button>
   <button type="button" class="stage-add" aria-label="添加补给">${icon('plus')}</button>
 </div>`;
  s.root.append(footer);
  const edit = footer.querySelector('.stage-edit'),
    del = footer.querySelector('.stage-remove'),
    add = footer.querySelector('.stage-add');
  const renderPlay = transport(s, playText, actionText);
  edit.onclick = () => s.edit();
  del.onclick = () => s.remove();
  add.onclick = () => s.newStop();
  return () => {
    renderPlay();
    edit.hidden = del.hidden = !s.stop;
    if (s.stop) {
      edit.querySelector('span').textContent = s.stop.reminder;
      edit.setAttribute('aria-label', '编辑' + s.stop.reminder);
      del.textContent = actions[material(s.stop.kind, true)][0];
    }
    add.classList.toggle('labeled', !s.stop);
  };
}

// The travel time is deliberately compressed. Stop at each actual reminder
// before resuming, even on very short plans or when frames are skipped.
export function playback(s, arrive) {
  let rolled = s.at,
    dwell = 0;
  function stopAt(stop) {
    arrive?.(stop);
    dwell = 1.45;
  }
  return {
    start() {
      dwell = 0;
      rolled = s.at === s.total ? 0 : s.at;
      s.seek(rolled);
      if (rolled === 0 && s.plan.stops[0]?.distanceMeters === 0) stopAt(s.plan.stops[0]);
    },
    advance(dt) {
      if (dwell > 0) {
        dwell -= dt;
        return;
      }
      const next = rolled + (s.total * dt) / 32;
      const stop = s.plan.stops.find((p) => p.distanceMeters > rolled && p.distanceMeters <= next);
      rolled = stop?.distanceMeters ?? min(next, s.total);
      if (stop) stopAt(stop);
      if (roundedMeters(rolled) !== s.at) s.seek(rolled);
      if (rolled >= s.total) s.pause();
    },
    get fraction() {
      return (s.playing ? rolled : s.at) / s.total;
    },
  };
}
