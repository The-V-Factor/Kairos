import { abs, clamp, disk, mark } from './canvas.mjs';
import { distanceLabel } from '../workout.mjs';

// A loop has two independent actions at one geographic point. Offset only
// their flags, never the course or any station that shares this location.
export function routeEnds(s, canvas) {
  const paper = s.mode === 'journal';
  const tip = canvas.parentElement.querySelector('.atlas-tip');
  const buttons = ['起点', '终点'].map((name, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'route-end';
    button.dataset.end = i ? 'finish' : 'start';
    button.innerHTML = `<b>${name}</b>`;
    button.hidden = true;
    button.onclick = () => s.pick(i ? s.total : 0);
    canvas.parentElement.append(button);
    return button;
  });
  return (c, w, h, ends, pins, bottom = h) => {
    const foot = paper || tip?.offsetHeight || canvas.parentElement.querySelector('.atlas-source:not([hidden])') ? h - 31 : h;
    const visible = [];
    buttons.forEach((button, i) => {
      const point = ends[i];
      button.hidden = !point || point[0] < 0 || point[0] > w || point[1] < 0 || point[1] > h;
      if (!button.hidden) visible.push(i);
    });
    const [a, b] = ends;
    const close = visible.length === 2 && Math.hypot(a[0] - b[0], a[1] - b[1]) < 54;
    const groups = close ? [visible] : visible.map((i) => [i]);
    const flags = [];
    for (const group of groups) {
      const pair = group.length === 2;
      const [x, y] = ends[group[0]];
      const cx = pair ? (a[0] + b[0]) / 2 : x,
        cy = pair ? (a[1] + b[1]) / 2 : y;
      let best,
        score = Infinity;
      // Try adjacent positions first, then reach past crowded stations on narrow screens.
      for (const reach of [0, 32, 64]) {
        for (const [dx, dy, row = !dx] of [
          [0, -46 - reach],
          [0, 46 + reach],
          [-56 - reach, 0],
          [56 + reach, 0],
          [-90 - reach, 0, true],
          [90 + reach, 0, true],
        ]) {
          const halfW = pair && row ? 64 : 32,
            halfH = pair && !row ? 46 : 22;
          const X = clamp(cx + dx, halfW + 2, w - halfW - 2);
          const top = X + halfW > w - (paper ? 58 : 82) ? 59 : !paper && X - halfW < 152 ? 29 : 0;
          const base = !paper || X - halfW < 153 ? Math.min(bottom, foot) : bottom;
          const Y = clamp(cy + dy, top + halfH + 2, base - halfH - 2);
          const overlaps = (x, y, r) => abs(X - x) < halfW + r && abs(Y - y) < halfH + r;
          let cost = reach + (dx && row ? 34 : 0) + abs(X - cx - dx) + abs(Y - cy - dy);
          if (flags.some((f) => overlaps(f.x, f.y, 32))) cost += 2000;
          for (const i of visible) if (overlaps(...ends[i], 12)) cost += 500;
          for (const p of pins) if (!p.covered && overlaps(p.x, p.y, p.r + 2)) cost += 200;
          if (cost < score) {
            score = cost;
            best = group.map((i, j) => ({
              i,
              x: X + (pair && row ? (j ? 32 : -32) : 0),
              y: Y + (pair && !row ? (j ? 23 : -23) : 0),
              w: 60,
              h: 44,
            }));
          }
        }
        if (score <= reach + 32) break;
      }
      // Where the pair would cover another station, place the two flags separately.
      if (pair && score >= 200) groups.push([0], [1]);
      else flags.push(...best);
    }
    const ink = paper ? '#184777' : '#0a241a';
    for (const { i, x, y } of flags) {
      const at = i ? s.total : 0,
        active = s.at === at;
      const color = paper ? '#fffae8' : i ? '#f8f6e8' : '#dfff54';
      const line = [ends[i], [x, y]];
      mark(c, line, ink, 3.6);
      mark(c, line, color, 1.5);
      disk(c, ...ends[i], active ? 8 : 5, color, ink, 2);
      const button = buttons[i];
      button.style.left = x + 'px';
      button.style.top = y + 'px';
      button.setAttribute('aria-label', button.textContent + '，' + distanceLabel(at));
      button.setAttribute('aria-pressed', active);
    }
    return flags;
  };
}
