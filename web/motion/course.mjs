import { PI, sin, cos, sqrt, abs, min, max, floor, lerp, clamp } from './canvas.mjs';

import { elevationAt, routeExtent } from '../terrain.mjs';
import { roundedMeters } from '../workout.mjs';

// For plans without GPS this is an explicitly labelled schematic. Distances
// follow arc length so that dragging a station never changes its spacing.
const trailKeys = [
  [-0.96, 0.19],
  [-0.78, 0.33],
  [-0.71, 0.16],
  [-0.84, -0.061],
  [-0.67, -0.176],
  [-0.58, -0.1],
  [-0.552, 0.081],
  [-0.4, 0.29],
  [-0.26, 0.326],
  [-0.29, 0.174],
  [-0.43, 0.039],
  [-0.35, -0.035],
  [-0.22, 0.064],
  [-0.07, 0.081],
  [0.001, -0.03],
  [0.114, -0.14],
  [0.232, -0.176],
  [0.303, -0.034],
  [0.193, 0.121],
  [0.214, 0.28],
  [0.399, 0.36],
  [0.487, 0.246],
  [0.393, 0.076],
  [0.561, -0.032],
  [0.615, -0.175],
  [0.747, -0.194],
  [0.743, 0.049],
  [0.666, 0.265],
  [0.74, 0.352],
  [0.927, 0.215],
];

function sketch() {
  let samples = [],
    length = 0,
    at = (i) => trailKeys[clamp(i, 0, trailKeys.length - 1)];
  for (let j = 0; j < trailKeys.length - 1; j++) {
    let p = at(j - 1),
      a = at(j),
      b = at(j + 1),
      d = at(j + 2);
    for (let i = 0; i < 36; i++) {
      const t = i / 36,
        [x, z] = [0, 1].map(
          (k) =>
            0.5 *
            (2 * a[k] +
              (b[k] - p[k]) * t +
              (2 * p[k] - 5 * a[k] + 4 * b[k] - d[k]) * t * t +
              (-p[k] + 3 * a[k] - 3 * b[k] + d[k]) * t * t * t),
        );
      const last = samples.at(-1);
      if (last) length += Math.hypot(x - last.x, z - last.z);
      samples.push({ x, z, d: length });
    }
  }

  return samples;
}
function coordinates(points, align) {
  // A local projection preserves the aspect ratio and crosses the date line by
  // the shortest arc. Use the same provider distance convention as routeTerrain.
  const factor = cos(((points.reduce((sum, p) => sum + p.latitude, 0) / points.length) * PI) / 180);
  let minX = Infinity,
    minZ = Infinity,
    maxX = -Infinity,
    maxZ = -Infinity;
  let longitude = points[0].longitude;
  const samples = points.map((p) => {
    longitude += ((p.longitude - longitude + 540) % 360) - 180;
    const x = longitude * factor,
      z = -p.latitude;
    minX = min(minX, x);
    maxX = max(maxX, x);
    minZ = min(minZ, z);
    maxZ = max(maxZ, z);
    return { x, z, d: p.distanceMeters };
  });
  const width = maxX - minX, depth = maxZ - minZ;
  // A north/south track can use the long edge of the relief board too.
  // The paper view retains its original north-up orientation.
  const portrait = align && depth > width;
  const scale = max((portrait ? depth : width) / 1.86, (portrait ? width : depth) / 0.92, 1e-12);
  const midX = (maxX + minX) * 0.5, midZ = (maxZ + minZ) * 0.5;
  for (const p of samples) {
    const east = (p.x - midX) / scale, south = (p.z - midZ) / scale;
    p.x = portrait ? -south : east;
    p.z = portrait ? east : south;
  }
  // Invert exactly the same local projection when sampling the DEM.
  const geo = scale > 1e-12 && factor > 0.001
    ? { longitude: midX / factor, latitude: -midZ, lonStep: scale / factor, latStep: scale, portrait }
    : null;
  return { samples, geo };
}

export function routePath(entry, align = false) {
  const { route, plan } = entry,
    real = !!route?.points?.at(-1)?.distanceMeters;
  const { samples, geo } = real ? coordinates(route.points, align) : { samples: sketch(), geo: null };
  const total = plan.totalDistanceMeters,
    source = real ? routeExtent(route, total) : total;
  const length = min(source, total);
  const vertices = [];
  let j = 0;
  for (let i = 0; i <= 800; i++) {
    const at = samples.at(-1).d * (length / source) * (i / 800);
    while (j < samples.length - 2 && samples[j + 1].d <= at) j++;
    const a = samples[j],
      b = samples[j + 1],
      f = b.d > a.d ? clamp((at - a.d) / (b.d - a.d)) : 1;
    vertices.push([lerp(a.x, b.x, f), lerp(a.z, b.z, f)]);
  }
  return { vertices, length, real, geo };
}

// Interpolate *on the plotted segment*. The polyline, pins and hit tests all
// use these very same screen coordinates, including during coarse rendering.
export function pointAt(points, length, distance) {
  if (distance < 0 || distance > length) return null;
  const n = (points.length - 1) * (distance / length),
    i = min(floor(n), points.length - 2);
  return [lerp(points[i][0], points[i + 1][0], n - i), lerp(points[i][1], points[i + 1][1], n - i)];
}
export function nearestPoint(points, length, x, y) {
  let index = 0,
    distance = Infinity;
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1], dx = points[i][0] - ax, dy = points[i][1] - ay;
    const span = dx * dx + dy * dy;
    const t = span ? clamp(((x - ax) * dx + (y - ay) * dy) / span) : 0;
    const delta = (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2;
    if (delta < distance) {
      distance = delta;
      index = i - 1 + t;
    }
  }
  return { meters: (index * length) / (points.length - 1), distance: sqrt(distance) };
}

// Pan is a fraction of the unscaled viewport. Zoom changes its scale,
// never its origin. Limit the offset when zooming back to the full view.
export function panOffset(offset, zoom) {
  const limit = (1 - 1 / zoom) / 2;
  return clamp(offset, -limit, limit);
}

// Scale the entire projection about the viewport centre, including the
// small vertical bias that makes room for the terrain summit.
export function routeCamera(w, h, { x, y, pitch, zoom }, spin) {
  const spanX = abs(cos(spin)) + abs(sin(spin)) * 0.585;
  const spanY = sin(pitch) * (abs(sin(spin)) + abs(cos(spin)) * 0.585) + 0.078;
  const scale = min((w - 30) / 2 / spanX, (h - 48) / 2 / spanY, w * 0.564);
  const cx = w / 2 + x * w * zoom;
  const cy = h / 2 + (0.023 + y) * h * zoom;
  return projector(cx, cy, scale * zoom, spin, pitch);
}

// Intersect the screen centre with the visible terrain, so turning the
// compass after a pan rotates the spot under the camera, not the entire board.
export function centreAnchor(w, h, camera, elevation) {
  const { cx, cy, s, ux, uz, vx, vz, up, down } = camera;
  const u = (w / 2 - cx) / s;
  function at(height) {
    const v = ((h / 2 - cy) / s + up * height) / down;
    return [ux * u + vx * v, uz * u + vz * v, height];
  }
  const below = ([x, z, height]) => abs(x) <= 1 && abs(z) <= .585 && height <= elevation(x, z);
  for (let high = .45; high > 0; high -= .005) {
    if (!below(at(high - .005))) continue;
    let low = high - .005;
    for (let n = 0; n < 12; n++) {
      const mid = (low + high) / 2;
      if (below(at(mid))) low = mid;
      else high = mid;
    }
    return at(low);
  }
  return at(0);
}

export function orbit(w, h, view, anchor, spin, pitch) {
  const next = { ...view, spin, pitch };
  if (!anchor) return next;
  const [x, y] = routeCamera(w, h, next, spin).project(...anchor);
  next.x += (.5 - x / w) / view.zoom;
  next.y += (.5 - y / h) / view.zoom;
  return next;
}

// Screen-axis limits alone allow a diagonal pan to miss the entire board.
// Only constrain a drag once its centre ray has passed the terrain edge.
export function boundPan(w, h, view, elevation) {
  const { spin, pitch } = view;
  const [x, z, height] = centreAnchor(w, h, routeCamera(w, h, view, spin), elevation);
  if (height > 0) return view;
  const u = clamp(x, -.99, .99), v = clamp(z, -.575, .575);
  return orbit(w, h, view, [u, v, elevation(u, v)], spin, pitch);
}

export function projector(cx, cy, s, spin, pitch) {
  const ux = cos(spin),
    uz = -sin(spin),
    vx = -uz,
    vz = ux,
    down = sin(pitch),
    up = cos(pitch);
  function project(x, z, h) {
    return [cx + (x * ux + z * uz) * s, cy + (down * (vx * x + vz * z) - up * h) * s];
  }
  return { ux, uz, vx, vz, down, up, cx, cy, s, project };
}

// One anchor for the illustration, halo, touch target and route. Only text
// may move to avoid a collision. Very close stations keep a dot on the line.
export function pinLayout(stops, position, at, width, height) {
  const pins = [];
  for (const stop of stops) {
    const point = position(stop.distanceMeters);
    if (!point) continue;
    const [x, y] = point;
    if (x < -18 || y < -18 || x > width + 18 || y > height + 18) continue;
    const r = width < 700 ? 14 : 16;
    pins.push({ stop, x, y, r, active: stop.distanceMeters === at });
  }
  pins.sort((a, b) => Number(b.active) - Number(a.active));
  const icons = [];
  for (const pin of pins) {
    pin.icon = !icons.some((p) => Math.hypot(p.x - pin.x, p.y - pin.y) < p.r + pin.r + 3);
    if (pin.icon) icons.push(pin);
  }
  // A dot hidden under an icon must not steal that icon's touch target.
  for (const pin of pins) {
    pin.covered = !pin.icon && icons.some((p) => Math.hypot(p.x - pin.x, p.y - pin.y) < p.r + 4);
  }
  return pins.reverse();
}

export function sectionGrade(profile, at, total) {
  if (!profile || at > profile.distanceMeters) return null;
  const end = min(at + 1000, total, profile.distanceMeters);
  const start = max(0, end - 1000);
  const rise = elevationAt(profile, end) - elevationAt(profile, start);
  return { start, end, percent: (100 * rise) / (end - start) };
}

export function nextVacancy(plan, meters) {
  const { stops, totalDistanceMeters: total } = plan;
  if (!stops.some((s) => s.distanceMeters === meters)) return meters;
  const bounds = [0, ...stops.map((s) => s.distanceMeters), total];
  const gaps = bounds.slice(1).map((right, i) => ({ left: bounds[i], right }));
  gaps.sort(
    (a, b) => Number(b.left === meters) - Number(a.left === meters) || b.right - b.left - (a.right - a.left),
  );
  const free = (d) => !stops.some((s) => s.distanceMeters === d);
  for (const { left, right } of gaps) {
    const mid = roundedMeters((left + right) / 2);
    if (free(mid)) return mid;
  }
  return free(total) ? total : free(0) ? 0 : null;
}
