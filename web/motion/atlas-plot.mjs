import {
  abs,
  art,
  box,
  clamp,
  disk,
  fade,
  lerp,
  mark,
  max,
  min,
  PI,
  round,
  sans,
  words,
  yg,
} from './canvas.mjs';
import { elevationAt, visibleTerrain } from '../terrain.mjs';
import { majorInterval } from '../plan.mjs';
import { distanceLabel } from '../workout.mjs';
import { stationColor } from './controls.mjs';
import { pinLayout, pointAt } from './course.mjs';
import { iconShot } from './equipment.mjs';

const lime = '#e2ff57',
  snow = '#f7f6e7',
  deep = '#0b231b',
  muted = '#c5dbcd';
const label = (meters) => distanceLabel(meters).split(' ')[0];

// The horizontal scale covers the plan, even if a route ends earlier. The
// uncovered part gets its own dashed distance axis, never fake altitude.
export function profilePlot(s, w, h, zoom, focus) {
  const { profile, total } = s,
    domain = s.ruler.domain;
  const left = domain
    ? max(32, 12 + 7 * String(domain.bottom).length, 12 + 7 * String(domain.top).length)
    : 26;
  const right = w - 30,
    top = min(54, h * 0.19),
    bottom = h - min(58, h * 0.23);
  const span = total / zoom,
    from = clamp(focus - span / 2, 0, total - span),
    to = from + span;
  const xAt = (at) => lerp(left, right, (at - from) / span);
  const yAt = (n) => lerp(bottom - 17, top, (n - domain.bottom) / (domain.top - domain.bottom));
  const base = (top + bottom) / 2;
  const position = (at) => {
    const elevation = elevationAt(profile, at);
    return [xAt(at), elevation == null ? base : yAt(elevation)];
  };
  const distance = (x) => lerp(from, to, clamp((x - left) / (right - left)));
  return { left, right, top, bottom, from, to, base, position, xAt, yAt, distance };
}

function grid(c, s, plot, curve) {
  const { left, right, top, bottom, base, from, to, xAt, yAt } = plot;
  const domain = s.ruler.domain;
  const cursor = xAt(s.at),
    span = to - from;
  if (domain) {
    const step = majorInterval((domain.top - domain.bottom) * (bottom - top < 155 ? 1.5 : 1));
    for (let y = Math.ceil(domain.bottom / step) * step; y <= domain.top; y += step) {
      const row = yAt(y);
      c.setLineDash([2, 5]);
      mark(
        c,
        [
          [left, row],
          [right, row],
        ],
        '#c7ebd152',
      );
      c.setLineDash([]);
      words(c, y, left - 6, row, muted, 11, sans, 550, 'right');
    }
  }
  const unit = s.total >= 1000 ? 1000 : 1;
  const step = span < 4 ? 0.5 : majorInterval(span);
  const ticks = [from];
  for (let i = Math.ceil(from / step); i * step < to; i++) {
    const x = xAt(i * step);
    if (x - xAt(ticks.at(-1)) >= 44 && x < right - 39) ticks.push(i * step);
  }
  ticks.push(to);
  for (const at of ticks) {
    const x = xAt(at);
    mark(
      c,
      [
        [x, top],
        [x, bottom],
      ],
      '#aecaae29',
    );
    if (abs(x - cursor) > 40)
      words(
        c,
        Number((at / unit).toFixed(unit === 1 || span > 1000 ? 1 : 3)),
        x,
        bottom + 15,
        muted,
        11,
        sans,
        590,
        'center',
      );
  }
  for (let i = Math.ceil((from * 10) / step); (i * step) / 10 <= to; i++) {
    const x = xAt((i * step) / 10);
    mark(
      c,
      [
        [x, bottom - 4],
        [x, bottom],
      ],
      '#d9e9d392',
    );
  }
  if (curve.length) {
    const fill = yg(c, top, bottom, '#deff5793', '#acd53d42', '#b7ef6420');
    mark(c, [...curve, [curve.at(-1)[0], bottom], [curve[0][0], bottom]], null, 0, fill, true);
    for (let i = 1; i <= 6; i++)
      mark(
        c,
        curve.map(([x, y]) => [x, lerp(y, bottom, i / 7)]),
        '#e4fe7656',
        0.85,
      );
  }
  mark(
    c,
    [
      [left, bottom],
      [right, bottom],
    ],
    '#cde9cd83',
  );
  if (to > (s.profile?.distanceMeters ?? 0)) {
    const boundary = max(left, xAt(s.profile?.distanceMeters ?? 0));
    if (s.profile) {
      c.fillStyle = '#091d1888';
      c.fillRect(boundary, top, right - boundary, bottom - top - 1);
      if (right - boundary > 74)
        words(c, '仅里程', (right + boundary) / 2, top + 10, muted, 11, sans, 600, 'center');
    }
    c.setLineDash([5, 5]);
    mark(
      c,
      [
        [boundary, base],
        [right, base],
      ],
      '#daf790',
      2,
    );
    c.setLineDash([]);
  }
}

function arrows(c, points, cursor, pins, at) {
  let distance = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    distance += Math.hypot(x - points[i - 1][0], y - points[i - 1][1]);
    if (distance < 67 || pins.some((p) => Math.hypot(p.x - x, p.y - y) < 27)) continue;
    if (cursor && Math.hypot(cursor[0] - x, cursor[1] - y) < 22) continue;
    distance = 0;
    const a = points[max(0, i - 5)],
      b = points[min(points.length - 1, i + 5)];
    c.save();
    c.translate(x, y);
    c.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]));
    art(c, 'M-4 -4 3 0 -4 4', null, deep, 5.3);
    art(c, 'M-4 -4 3 0 -4 4', null, i <= at ? snow : lime, 2.6);
    c.restore();
  }
}

function markers(c, s, pins, w, h, mix, zoom, plot, cursor) {
  const hits = [],
    blocked = [];
  const first = pins.find((p) => p.stop.distanceMeters === 0),
    last = pins.find((p) => p.stop.distanceMeters === s.total);
  const loop = first && last && Math.hypot(first.x - last.x, first.y - last.y) < 22;
  // Place a caption away from the centre, then try the other sides.
  // Its box can disappear at high density. The object always stays put.
  for (const pin of pins.toReversed()) {
    const { stop, x, y, active, r } = pin,
      at = stop.distanceMeters;
    if (!pin.icon || (mix > 0.15 && mix < 0.87)) continue;
    const end = at === 0 || at === s.total;
    const alt = elevationAt(s.profile, at);
    const detail = !end && zoom >= 1.28 && alt !== null;
    const text = end
      ? loop
        ? '起终点'
        : at
          ? '终点'
          : '起点'
      : detail || at < 1000
        ? distanceLabel(at)
        : label(at);
    const W = max(detail ? 60 : end && loop ? 52 : 40, text.length * 7 + 11),
      H = detail ? 39 : 22;
    const sx = x < w / 2 ? -1 : 1,
      sy = y < h / 2 ? -1 : 1;
    for (const [dx, dy] of [
      [sx, 0],
      [0, sy],
      [0, -sy],
      [-sx, 0],
    ]) {
      const X = x + dx * (W / 2 + r - 1),
        Y = y + dy * (H / 2 + r + 2);
      if (
        X < W / 2 + 3 ||
        X > w - W / 2 - 3 ||
        Y < H / 2 + 3 ||
        Y > (mix > 0.87 ? plot.bottom - 4 : h - 2) - H / 2
      )
        continue;
      if ((Y < H / 2 + 28 && X < W / 2 + 146) || (Y < H / 2 + 57 && X > w - W / 2 - 58)) continue;
      if (Y > h - H / 2 - 24 && X < W / 2 + 216) continue;
      if (blocked.some((b) => abs(X - b.x) < (W + b.w) / 2 + 3 && abs(Y - b.y) < (H + b.h) / 2 + 3))
        continue;
      if (
        pins.some(
          (p) => p.icon && p !== pin && abs(p.x - X) < W / 2 + p.r + 2 && abs(p.y - Y) < H / 2 + p.r + 2,
        )
      )
        continue;
      if (!s.stop && cursor && abs(cursor[0] - X) < W / 2 + 16 && abs(cursor[1] - Y) < H / 2 + 16) continue;
      const bg = active ? lime : end ? snow : '#0b251ff7',
        ink = active || end ? deep : snow;
      box(c, X - W / 2, Y - H / 2, W, H, detail ? 10 : 8, bg);
      words(c, text, X, Y + (detail ? -7 : 0.6), ink, 12, sans, 710, 'center');
      if (detail)
        words(
          c,
          round(alt) + ' m',
          X,
          Y + 8,
          active ? deep : stationColor(stop.kind),
          11,
          sans,
          640,
          'center',
        );
      const hit = { x: X, y: Y, w: W, h: H, at };
      hits.push(hit);
      blocked.push(hit);
      break;
    }
  }
  for (const { stop, x, y, active, icon, r, covered } of pins) {
    if (covered) continue;
    const at = stop.distanceMeters,
      end = stop.kind === 'endpoint';
    const tone = end ? snow : stationColor(stop.kind);
    if (!icon) disk(c, x, y, 3, tone, deep, 1.5);
    else {
      if (active) disk(c, x, y, r + 8, '#ddff583e', '#e6ff6990', 1.2);
      disk(c, x, y, r + 2, deep);
      disk(c, x, y, r, end ? snow : '#0c2d24', active ? lime : tone, active ? 3 : 1.45);
      if (!end) iconShot(c, stop.kind, x, y, 1.78 * r, stop.kind === 'gel' ? 0.1 : -0.074);
      else if (!at)
        mark(
          c,
          [
            [x - 3, y - 5],
            [x + 5, y],
            [x - 3, y + 5],
          ],
          null,
          1,
          deep,
          true,
        );
      else {
        mark(
          c,
          [
            [x - 5, y + 6],
            [x - 5, y - 5],
            [x + 5, y - 5],
            [x + 5, y + 2],
            [x - 5, y + 2],
          ],
          deep,
          1.3,
        );
        c.fillStyle = deep;
        for (let i = 0; i < 3; i++) c.fillRect(x - 5 + i * 3.3, y - 5 + (i % 2) * 3.5, 3.4, 3.5);
      }
    }
    hits.unshift({ x, y, w: icon ? 44 : 14, h: icon ? 44 : 14, at, anchor: true });
  }
  return hits;
}

export function plotRoute(c, s, points, length, plot, w, h, mix, zoom) {
  c.textBaseline = 'middle';
  const { at, total, plan, profile } = s;
  const flat = mix === 1;
  const position = (m) => {
    if (flat) return m < plot.from || m > plot.to ? null : plot.position(m);
    const map = pointAt(points, length, m);
    if (!mix || !map) return map;
    const [x, y] = plot.position(m);
    return [lerp(map[0], x, mix), lerp(map[1], y, mix)];
  };
  const stops = [...plan.stops];
  for (const distanceMeters of [0, total]) {
    if (!stops.some((p) => p.distanceMeters === distanceMeters))
      stops.push({ distanceMeters, kind: 'endpoint' });
  }
  const cursor = position(at);
  const pins = pinLayout(stops, position, at, w, h);
  let path = points,
    index = ((points.length - 1) * min(at, length)) / length;
  if (mix) {
    const anchors = [...stops.map((p) => p.distanceMeters), at];
    const series = visibleTerrain(profile, plot.from, plot.to, anchors);
    const curve = series.map((p) => [plot.xAt(p.distanceMeters), plot.yAt(p.elevationMeters)]);
    c.save();
    c.globalAlpha = fade(mix, 0.41, 1);
    grid(c, s, plot, curve);
    c.restore();
    if (flat) {
      path = curve;
      index = series.findLastIndex((p) => p.distanceMeters <= at);
    } else {
      const meters = points.map((_, i) => (length * i) / (points.length - 1));
      meters.push(
        ...anchors.filter((m) => m <= length),
        ...series.map((p) => p.distanceMeters).filter((m) => m <= length),
      );
      meters.sort((a, b) => a - b);
      path = meters.map(position);
      index = meters.findLastIndex((m) => m <= at);
    }
  }
  c.save();
  if (path.length) {
    c.globalAlpha = 1 - 0.33 * Math.sin(PI * mix);
    mark(c, path, '#072316d9', lerp(6.6, 4.6, mix));
    c.shadowColor = '#baff4d98';
    c.shadowBlur = 8;
    mark(c, path, lime, lerp(3.35, 2.3, mix));
    c.shadowBlur = 0;
    const completed = path.slice(0, index + 1);
    if (cursor && !flat) completed.push(cursor);
    if (completed.length > 1) mark(c, completed, '#fffee5', lerp(2.6, 2.1, mix));
  }
  if (mix < 0.58) {
    c.globalAlpha = 1 - fade(mix, 0, 0.58);
    arrows(c, path, cursor, pins, index);
  }
  c.restore();
  const close =
    cursor &&
    !s.stop &&
    at !== 0 &&
    at !== total &&
    pins.some((p) => Math.hypot(p.x - cursor[0], p.y - cursor[1]) < 28);
  if (cursor) {
    const [x, y] = cursor;
    if (flat) {
      c.setLineDash([3, 4]);
      mark(
        c,
        [
          [x, plot.top - 6],
          [x, plot.bottom],
        ],
        snow,
        1.2,
      );
      if (elevationAt(profile, at) !== null) mark(c, [[plot.left, y], cursor], '#f1faee9a');
      c.setLineDash([]);
      const text = distanceLabel(at),
        width = text.length * 7 + 14;
      const tx = clamp(x, width / 2 + 3, w - width / 2 - 3);
      box(c, tx - width / 2, plot.bottom + 4, width, 22, 6, lime);
      words(c, text, tx, plot.bottom + 15, deep, 12, sans, 750, 'center');
    }
    if (!close && !s.stop && at !== 0 && at !== total) {
      const r = lerp(13, 7, mix);
      disk(c, x, y, r + 7, '#dfff561e', '#f1ff9a82', 1);
      disk(c, x, y, r, lime, deep, 2.2);
      if (mix < 0.8) {
        const a = pointAt(points, length, max(0, at - length * 0.007)),
          b = pointAt(points, length, min(length, at + length * 0.007));
        c.save();
        c.translate(x, y);
        c.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]));
        art(c, 'M-5 -6.8 8 0 -5 6.8 -2.6 0Z', deep);
        c.restore();
      }
    }
  }
  const hits = markers(c, s, pins, w, h, mix, zoom, plot, cursor);
  if (close) {
    disk(c, ...cursor, 11, null, deep, 3.5);
    disk(c, ...cursor, 11, null, lime, 1.7);
    disk(c, ...cursor, 3.5, lime, deep, 1.6);
  }
  return hits;
}
