import {
  PI,
  abs,
  art,
  box,
  clamp,
  clearCanvas,
  cos,
  fade,
  grad,
  lerp,
  max,
  min,
  out,
  press,
  sin,
  xg,
  yg,
} from './canvas.mjs';
import { actions, drawProduct } from './equipment.mjs';
import { upright } from './liquid.mjs';

export const confirmAt = 0.62;

// Project onto the cardinal axis. A slightly slanted stroke counts in full,
// whereas a crosswise movement must not commit, even after a long drag.
export function strokeProgress(hand, dx, dy) {
  const right = actions[hand.action].remove;
  const distance = right
    ? min(clamp(hand.w * 0.24, 70, 101), max(38, (hand.w - hand.x - 6) * 0.94))
    : min(clamp(hand.h * 0.46, 79, 122), max(46, (hand.clientY - 6) * 0.94));
  const along = right ? dx : -dy,
    across = abs(right ? dy : dx);
  return clamp(min(along, 2 * along - 1.6 * across) / distance);
}

// Timing affects the illustration only. Even on a fast flick the amount
// indicated by the grip, including a reversal, is the user's actual stroke.
const strokeTime = 600;

export function supplyStroke(hit, { action, disabled, reduced, request, sync, commit, tap }) {
  let hand = null,
    animation = null,
    progress = 0;

  function reset() {
    hand = animation = null;
    progress = 0;
  }
  function play(confirm = true) {
    if (animation || disabled()) return;
    const start = performance.now(),
      since = hand?.start;
    const left = since == null ? 0 : max(0, since + strokeTime - start);
    const from = confirm || reduced() ? progress : min(progress, 1 - left / strokeTime);
    const time = { fill: 1080, pour: 1080, tear: 840 }[action()] ?? 790;
    const duration = confirm ? max(188, (1 - from) * time, left) : max(112, from * 380);
    animation = { start, from, confirm, since: confirm ? since : null, duration: reduced() ? 1 : duration };
    hand = null;
    sync();
    request();
  }
  function tick(now) {
    if (animation) {
      const { start, duration, from, confirm } = animation;
      const t = clamp((now - start) / duration);
      progress = confirm ? lerp(from, 1, t) : from * (1 - out(t));
      if (now >= start + duration + (confirm && !reduced() ? 115 : 0)) {
        reset();
        if (confirm) commit();
        sync();
      }
    }
    const since = hand?.start ?? animation?.since;
    const shown = since == null || reduced() ? progress : min(progress, clamp((now - since) / strokeTime));
    return {
      progress,
      shown,
      dragging: !!hand,
      returning: animation?.confirm === false,
      busy: !!(hand || animation),
      live: !!animation || shown < progress,
    };
  }
  function bind(el, click) {
    press(el, {
      start(h) {
        if (animation || hand || disabled(h)) return false;
        h.action = action();
        h.start = performance.now();
        hand = h;
        sync();
        request();
      },
      move(h, dx, dy) {
        if (hand !== h) return;
        progress = strokeProgress(h, dx, dy);
        request();
      },
      end(h, cancelled, event) {
        if (hand !== h) return;
        const dx = event.clientX - h.clientX,
          dy = event.clientY - h.clientY;
        if (!cancelled) progress = strokeProgress(h, dx, dy);
        const tapped = !cancelled && !h.moved && Math.hypot(dx, dy) <= 4;
        if (!tapped && progress > 0 && !disabled()) play(!cancelled && progress >= confirmAt);
        else {
          reset();
          sync();
          request();
          if (tapped) click?.();
        }
      },
    });
    el.onclick = (event) => {
      if (!event.detail && !hand && !animation && !disabled()) click?.();
    };
  }
  bind(hit, tap);
  return {
    reset,
    play,
    tick,
    bind,
    get busy() {
      return !!(hand || animation);
    },
  };
}

const pigments = {
  water: ['#176368', '#169899', '#20c8ca', '#84faf0', '#0f6064'],
  gel: ['#9c341f', '#cf4529', '#ff6337', '#ff9a66', '#b33621'],
  custom: ['#76500b', '#c48717', '#ffbc33', '#ffe98a', '#82520f'],
  lime: ['#405819', '#8eb131', '#ceef41', '#f2ff80', '#344820'],
};
const gripShape =
  'M-2.8 -30.6Q0 -33.6 2.8 -30.6L21.4 -10.8Q24 -8 22.6 -5.6Q21.7 -3.8 19.3 -3.8H9.8V21.5Q9.8 26 5.5 26H-5.5Q-9.8 26 -9.8 21.5V-3.8H-19.3Q-22 -3.8 -22.9 -6.3Q-24 -8.3 -21.4 -10.8Z';
function mouldedArrow(grip, right, tint) {
  const key = [right, tint].join('-');
  if (grip.dataset.key === key) return;
  grip.dataset.key = key;
  const [edge, mid, body, light, engraving] = pigments[tint];
  const c = grip.getContext('2d');
  c.setTransform(3, 0, 0, 3, 0, 0);
  c.clearRect(0, 0, 86, 96);
  c.translate(43, 46);
  c.lineJoin = c.lineCap = 'round';
  const path = new Path2D();
  path.addPath(new Path2D(gripShape), new DOMMatrix().rotate(right ? 90 : 0));
  c.save();
  c.translate(0, 4);
  c.shadowOffsetY = 13;
  c.shadowBlur = 23;
  c.shadowColor = '#1d251f47';
  art(c, path, edge, edge, 1);
  c.restore();
  for (let j = 4; j >= 0; j--) {
    c.save();
    c.translate(0.16 * j, j);
    art(c, path, xg(c, -23, 23, edge, mid, edge, mid, edge), edge, 0.95);
    c.restore();
  }
  art(c, path, grad(c, -19, -26, 14, 29, light, body, body, mid), edge, 0.94);
  c.save();
  c.clip(path);
  c.translate(0, 1.15);
  art(c, path, null, yg(c, -30, 30, '#ffffffba', '#ffffff2a'), 2.8);
  c.translate(0, -2.8);
  art(c, path, null, yg(c, -27, 27, '#132a2200', '#092b2b45'), 2);
  c.restore();
  const a = right ? PI / 2 : 0;
  c.save();
  c.rotate(a);
  for (let v of [6.5, 11.5, 16.5]) {
    box(c, -5.6, v + 0.9, 11.2, 1.9, 1, '#ffffff83');
    box(c, -5.6, v, 11.2, 1.9, 1, engraving);
  }
  c.restore();
}

// The arrow shares the product's local axes. On removal its tip follows
// the line through the bottle mouth, tear notch or tag fastener.
export function supplySurface(canvas) {
  const cue = document.createElement('div');
  cue.className = 'supply-cue';
  cue.setAttribute('aria-hidden', 'true');
  cue.innerHTML = '<div><canvas width="258" height="288"></canvas><i></i></div><b></b>';
  canvas.after(cue);
  const grip = cue.querySelector('canvas');

  return function paint(now, kind, action, state, { target, lean = 0, reduced, hideCue, effect } = {}) {
    const { c, w, h } = clearCanvas(canvas);
    if (!w || !h) return;
    const bounds = canvas.getBoundingClientRect(),
      r = target?.getBoundingClientRect();
    const x = r ? r.x - bounds.x + r.width / 2 : w * 0.707;
    const y = r ? r.y - bounds.y + r.height / 2 : h * 0.518;
    const H = r ? min(r.height * 0.9, r.width * 1.55, 610) : min(h * 0.864, w * 0.695);
    const p = effect?.progress ?? state.shown;
    const angle = (kind === 'water' ? -PI : PI) / 18 + lean * 0.24;
    const pour = action === 'pour';
    cue.hidden = !!(hideCue || effect);
    if (!cue.hidden) {
      const right = actions[action].remove;
      const approved = state.progress >= confirmAt && !state.returning;
      cue.dataset.dir = right ? 'right' : 'up';
      cue.classList.toggle('moving', state.busy);
      cue.lastElementChild.textContent = state.busy ? '' : actions[action].label;
      mouldedArrow(grip, right, approved ? 'lime' : kind);
      const left = r ? x - H * 0.33 - 24 : w * (pour ? 0.416 : w < 350 ? 0.457 : 0.447);
      const offset = pour ? 0.35 : action === 'tear' ? 0.328 : 0.22;
      const seam = y + ((left - x) * sin(angle) - H * offset) / cos(angle);
      const top = right ? max(min(w * 0.095, 40), seam) : y + h * 0.092;
      const d = reduced ? 0 : p * (right ? min(19, w * 0.05) : min(114, top - 35));
      cue.style.setProperty('--pose', (action === 'fill' ? upright(angle, p) : angle) + 'rad');
      cue.style.left = left + (right ? cos(angle) : sin(angle)) * d + 'px';
      cue.style.top = top + (right ? sin(angle) : -cos(angle)) * d + 'px';
    }
    const amount = fade(p, 0, 0.17) * (1 - fade(p, 0.83, 1));
    const turn = pour ? fade(p, 0, 0.31) : 0,
      follow = turn * fade(p, 0.49, 0.9);
    const shift = turn * min(0, w - x - H * 0.477 - 7) + follow * H * 0.11;
    const size = H * (1 - 0.28 * turn - (pour ? 0 : action === 'tear' ? 0.15 : 0.065) * amount);
    const drop = effect?.removing ? effect.exit : 0;
    drawProduct(c, kind, x + shift, y + H * (0.04 * amount + 0.145 * follow), size * (1 - 0.16 * drop), {
      angle,
      action,
      progress: action === 'attach' ? 0.62 + p * 0.38 : p,
      alpha: 1 - drop,
      seconds: now / 1000,
      sway: state.dragging ? 0.65 * sin(p * 11) : lean * 2,
      ground: h - 12,
    });
    if (action === 'fill' && p > 0) {
      c.globalCompositeOperation = 'destination-out';
      c.fillStyle = yg(c, 0, h * 0.08, '#000', '#0000');
      c.fillRect(0, 0, w, h * 0.08);
      c.globalCompositeOperation = 'source-over';
    }
  };
}
