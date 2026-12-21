import { PI, sin, cos, abs, sqrt, min, floor, clamp, fade } from './canvas.mjs';
const fullFraction = 0.785;
const layers = new Float32Array(545);
// In bottle coordinates one grid point represents a vertical chord through
// the round body. Weight by chord length, so the waist holds less water per mm.
const sections = (() => {
  const list = [];
  for (let y = -173; y < 232; y += 5) {
    const neck = 67 + 34 * fade(y, -153, -121);
    const waist = 101 - 23 * (1 - fade(abs(y + 34), 2, 49));
    const radius = min(neck, waist, 102 - 20 * fade(y, 207, 234));
    for (let x = -radius + 2.5; x < radius; x += 5) list.push([x, y, sqrt(radius * radius - x * x)]);
  }
  return list;
})();
export const upright = (angle, t) => angle * (1 - fade(t, 0.015, 0.24));

export function liquidState(t, action, angle = 0) {
  const fill = action === 'fill',
    pour = action === 'pour';
  const tip = (p) =>
    1.08 * fade(p, 0.068, 0.346) +
    0.79 * fade(p, 0.245, 0.78) +
    0.36 * fade(p, 0.69, 0.875) -
    0.07 * fade(p, 0.86, 0.94);
  const a = (pour ? tip(t) : 0) + upright(angle, t);
  const s = sin(a),
    c = cos(a),
    lag = tip(t - 0.136),
    ls = sin(lag),
    lc = cos(lag);
  // The delayed angle allows the pour to drain through the lower lip over time.
  const lip = -175 * lc + 65 * ls;
  let total = 0,
    retained = 0;
  layers.fill(0);
  for (const [x, y, weight] of sections) {
    const h = x * s + y * c + 272,
      i = floor(h);
    layers[i] += (1 - h + i) * weight;
    layers[i + 1] += (h - i) * weight;
    total += weight;
    if (pour) retained += weight * clamp((x * ls + y * lc - lip) * 0.18 + 0.5);
  }
  // Integrate volume from the lowest world-space layer up to the free surface.
  const f = fill
    ? fullFraction * fade(t, 0.254, 0.795)
    : pour
      ? min(fullFraction, retained / total) * (1 - fade(t, 0.737, 0.882))
      : fullFraction;
  let volume = total * f,
    surface = 240;
  for (let i = layers.length - 1; i >= 0; i--) {
    if (layers[i] && volume <= layers[i]) {
      surface = i - 271.5 - volume / layers[i];
      break;
    }
    volume -= layers[i];
  }
  const head = clamp((-175 * c + 64 * s - surface) / 42);
  const flux = pour
    ? fade(t, 0.247, 0.423) * sqrt(head) * (0.8 + 0.2 * sin(t * PI)) * (1 - fade(t, 0.688, 0.883))
    : fill
      ? fade(t, 0.088, 0.2) * (1 - fade(t, 0.66, 0.814))
      : 0;
  return { a, f, surface, flux };
}
