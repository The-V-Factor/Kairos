import {
  PI,
  TAU,
  abs,
  min,
  max,
  floor,
  round,
  lerp,
  clamp,
  mono,
  clearCanvas,
  box,
  disk,
  mark,
  words,
  press,
  hitTest,
} from './canvas.mjs';

import { distanceLabel } from '../workout.mjs';
import { icon } from '../artwork.mjs';
import { iconShot } from './equipment.mjs';
import { stationColor, stageFooter, altitude } from './controls.mjs';
import { routePath, pointAt, nearestPoint, pinLayout, projector } from './course.mjs';
import { surface, peaks } from './relief.mjs';

function compass(c, x, y, theta, r, clr) {
  c.save();
  c.translate(x, y);
  c.rotate(theta);
  disk(c, 0, 0, r, '#0d171511', clr + '35', 1);
  for (let i = 0; i < 36; i++) {
    c.rotate(PI / 18);
    mark(
      c,
      [
        [0, -r + 2],
        [0, -r + (i % 9 === 8 ? 7 : 4)],
      ],
      clr + '8b',
      1,
    );
  }
  mark(
    c,
    [
      [0, -r * 0.75],
      [-r * 0.19, r * 0.31],
      [0, r * 0.2],
      [r * 0.19, r * 0.31],
    ],
    null,
    1,
    clr,
    true,
  );
  words(c, 'N', 0, -r - 6, clr, 10, mono, 670, 'center');
  c.restore();
}

function markers(c, pins) {
  const hits = [];
  for (const { stop, x, y, cy, active, icon } of pins) {
    const col = active ? '#e0ff58' : stationColor(stop.kind);
    if (active) disk(c, x, y, 18, '#d9ff5133', '#dcff6690', 1);
    if (icon) {
      mark(
        c,
        [
          [x, y],
          [x, cy],
        ],
        '#142418',
        3.3,
      );
      mark(
        c,
        [
          [x, y],
          [x, cy],
        ],
        col,
        1.3,
      );
    }
    disk(c, x, y, active ? 7 : icon ? 4.25 : 2.5, col, icon ? '#0a130c' : null, 1.9);
    hits.unshift({ x, y, r: 15, stop });
  }
  for (const { stop, x, cy, active, icon, r, label } of pins) {
    if (!icon) continue;
    const text = distanceLabel(stop.distanceMeters, true);
    c.save();
    c.shadowColor = '#0009';
    c.shadowBlur = 9;
    c.shadowOffsetY = 3;
    box(
      c,
      x - r,
      cy - r,
      r * 2 + (label ? 56 : 0),
      r * 2,
      r,
      active ? '#e0ff58' : '#102522f5',
      active ? '#edffa1' : '#abcfb15c',
      1.1,
    );
    c.shadowColor = 'transparent';
    iconShot(c, stop.kind, x, cy, r * 2.4, stop.kind === 'gel' ? 0.11 : -0.14);
    if (label) {
      c.fillStyle = active ? '#152318' : '#fafce7';
      c.font = '700 13px ' + mono;
      c.textAlign = 'left';
      c.fillText(text, x + r - 3, cy + 4, 51);
      hits.unshift({ x: x + r + 22, y: cy, r: 25, stop });
    }
    c.restore();
    hits.unshift({ x, y: cy, r: r + 4, stop });
  }
  return hits;
}

export function reliefMap(s) {
  const { root } = s;
  root.innerHTML = `<div class="map-basin">
   <canvas class="atlas-map" aria-label="拖动旋转沙盘，点路线选择里程"></canvas>
   <div class="stage-readout"><div class="odometer"><b></b><small></small></div><span></span></div>
   <div class="atlas-tools">
     <button type="button" aria-label="放大地形">${icon('zoom')}</button>
     <button type="button" aria-label="缩小地形">${icon('minus')}</button>
     <button type="button" aria-label="重置视角">↺</button>
   </div>
   <span class="map-note"></span>
 </div>`;
  const map = root.querySelector('canvas'),
    note = root.querySelector('.map-note'),
    syncFooter = stageFooter(s, '环绕', '环绕沙盘');
  const { vertices, length, real } = routePath(s.entry);
  const model = vertices.map(([x, z]) => [x, z, peaks(x, z) + 0.004]);
  const [zoomIn, zoomOut, reset] = root.querySelectorAll('.atlas-tools button');
  let angle = -0.275,
    pitch = 0.653,
    zoom = 1,
    cachedKey = '',
    cache,
    points = [],
    hits = [],
    grab = false,
    coast = 0,
    goal = null;
  function sync() {
    const [d, u] = distanceLabel(s.at).split(' ');
    root.querySelector('.odometer b').textContent = d;
    root.querySelector('.odometer small').textContent = u;
    root.querySelector('.stage-readout span').textContent = altitude(s.profile, s.at);
    note.textContent =
      s.at > length ? '当前位置已超出路书范围' : (real ? '路书轨迹 · 地形示意' : '示意路线与地形') + '\n拖动旋转';
    syncFooter();
  }
  const nearest = (x, y) => nearestPoint(points, length, x, y);
  press(map, {
    start(h) {
      if (!points.length) return false;
      s.pause();
      h.spin = angle;
      h.pitch = pitch;
      h.last = 0;
      coast = 0;
      goal = null;
      h.pick = hitTest(hits, h.x, h.y);
      h.on = nearest(h.x, h.y).distance < 10;
      grab = !h.on;
    },
    move(h, dx, dy) {
      if (h.on) s.pick(nearest(h.x + dx, h.y + dy).meters);
      else {
        coast = clamp((dx - h.last) * 0.0011, -0.023, 0.023);
        h.last = dx;
        angle = h.spin + (5.14 * dx) / h.w;
        pitch = clamp(h.pitch + dy / h.h, 0.36, 1.19);
        s.request();
      }
    },
    end(h, cancel) {
      grab = false;
      if (s.reduced || cancel) coast = 0;
      s.request();
      if (cancel || h.moved) return;
      if (h.pick) s.pick(h.pick.stop.distanceMeters);
      else {
        const point = nearest(h.x, h.y);
        if (point.distance < 30) s.pick(point.meters);
      }
    },
  });
  function aim(target) {
    s.pause();
    coast = 0;
    goal = target;
    s.request();
  }
  zoomIn.onclick = () => aim({ angle, pitch, zoom: min(2.2, (goal?.zoom ?? zoom) * 1.25) });
  zoomOut.onclick = () => aim({ angle, pitch, zoom: max(0.6, (goal?.zoom ?? zoom) / 1.25) });
  reset.onclick = map.ondblclick = () =>
    aim({ angle: -0.275 + TAU * round((angle + 0.275) / TAU), pitch: 0.653, zoom: 1 });
  function draw(now, dt) {
    const { c, w, h, d } = clearCanvas(map);
    if (!h || !w) return;
    if (!grab && abs(coast) > 0.0008) {
      angle += coast;
      coast *= 0.81;
    }
    if (goal) {
      const p = s.reduced ? 1 : 1 - Math.exp(-12 * dt);
      angle = lerp(angle, goal.angle, p);
      pitch = lerp(pitch, goal.pitch, p);
      zoom = lerp(zoom, goal.zoom, p);
      if (abs(angle - goal.angle) + abs(pitch - goal.pitch) + abs(zoom - goal.zoom) < 0.005) {
        ({ angle, pitch, zoom } = goal);
        goal = null;
      }
    }
    const small = w < 720,
      live = grab || abs(coast) > 0.0008 || !!goal || s.playing,
      tilt = small ? angle - 0.78 : angle;
    const scale = zoom * min(w * (small ? 0.426 : 0.39), h * (small ? 0.44 : 0.63)),
      cx = w * (small ? 0.5 : 0.526),
      cy = h * (small ? 0.553 : 0.54),
      cam = projector(cx, cy, scale, tilt, pitch + (small ? 0.17 : 0));
    const key = [w, h, scale, angle, pitch, d, live].join('/');
    if (!cache || cachedKey !== key) {
      cache = surface(w, h, live ? min(d, 760 / w) : min(2, 2100 / w, max(1.5, d)), cam, live, cache);
      cachedKey = key;
      points = model.map((p) => cam.project(...p));
    }
    if (cache) c.drawImage(cache.paint.canvas, 0, 0, w, h);
    const hi = '#daff61',
      cursor = pointAt(points, length, s.at);
    c.save();
    mark(c, points, '#03231ddb', small ? 5.2 : 7.6);
    c.shadowColor = '#bcff41';
    c.shadowBlur = 8;
    mark(c, points, '#d5fb968a', small ? 2.7 : 4.2);
    c.shadowBlur = 0;
    mark(c, points, '#f6fedc', small ? 1.9 : 2.8);
    if (cursor)
      mark(c, [...points.slice(0, floor(((points.length - 1) * s.at) / length) + 1), cursor], hi, small ? 2.8 : 4);
    if (s.playing && !s.reduced) {
      for (let j = 0; j < 18; j++) {
        let i = floor((now * 0.132 + points.length - j * 2) % points.length);
        c.globalAlpha = (1 - j / 18) * 0.85;
        disk(c, ...points[i], (1 - j / 18) * 4.3, '#e8ff60');
      }
    }
    c.restore();
    for (const [x, y] of [points[0], points.at(-1)]) {
      disk(c, x, y, 7, '#0a211d', '#ffffff', 1.4);
      disk(c, x, y, 3, hi);
    }
    hits = markers(c, pinLayout(points, length, s.plan.stops, s.at, w, h));
    if (!s.stop && cursor) {
      const [x, y] = cursor;
      disk(c, x, y, 8, hi, '#071b12', 2);
      disk(c, x, y, 17, null, hi, 1.6);
      mark(
        c,
        [
          [x - 23, y],
          [x + 23, y],
        ],
        hi,
        1,
      );
      mark(
        c,
        [
          [x, y - 23],
          [x, y + 23],
        ],
        hi,
        1,
      );
    }
    if (real)
      compass(
        c,
        w - (small ? 37 : 55),
        small ? 46 : 62,
        Math.atan2(cam.vx, cam.vz * cam.down),
        small ? 18 : 26,
        '#d0e3d3',
      );
    return live && !grab;
  }
  function stop() {
    coast = 0;
    goal = null;
    grab = false;
  }
  return {
    draw,
    sync,
    stop,
    start: stop,
    advance(dt) {
      angle += dt * 0.31;
    },
  };
}
