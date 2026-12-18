import { min, max, lerp, clamp, fade, clearCanvas, yg } from './canvas.mjs';

import { roundedMeters, distanceLabel } from '../workout.mjs';
import { nextVacancy } from './course.mjs';
import { equipment, actions, material, drawProduct } from './equipment.mjs';
import { loadingBench } from './pit.mjs';
import { reliefMap } from './atlas.mjs';
import { rehearsal } from './ride.mjs';
import { soundtrack } from './score.mjs';
import { classic } from './classic.mjs';

const scenes = { pit: loadingBench, atlas: reliefMap, ride: rehearsal, score: soundtrack };

// A view owns presentation and gestures. The ruler remains the cursor and
// all writes go through the same validation, library and undo as the list.
export function setupWorkbench(ruler, { edit, add, remove, report }) {
  const root = document.createElement('section'),
    content = document.getElementById('ride-content');
  root.id = 'ride-stage';
  const overlay = document.createElement('div');
  overlay.className = 'material-motion';
  overlay.hidden = true;
  overlay.setAttribute('aria-hidden', 'true');
  overlay.innerHTML = '<canvas></canvas><span></span>';
  document.getElementById('app').append(overlay);
  const hero = document.createElement('canvas');
  hero.setAttribute('aria-hidden', 'true');
  const detail = document.querySelector('.object-stage');
  detail.prepend(hero);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0,
    lastTime = 0,
    view = null,
    ready = false,
    started = false;
  const s = {
    root,
    ruler,
    entry: null,
    mode: null,
    at: 0,
    stop: null,
    playing: false,
    motion: null,
    get plan() {
      return this.entry.plan;
    },
    get profile() {
      return ruler.profile;
    },
    get total() {
      return this.plan.totalDistanceMeters;
    },
    get reduced() {
      return reduced.matches;
    },
    request,
    pause,
    toggle,
    seek,
    pick(value) {
      pause();
      seek(value);
    },
    jump(direction) {
      const stops = this.plan.stops;
      const target =
        direction < 0
          ? stops.findLast((p) => p.distanceMeters < this.at)
          : stops.find((p) => p.distanceMeters > this.at);
      this.pick(target?.distanceMeters ?? (direction < 0 ? 0 : this.total));
    },
    edit(kind) {
      pause();
      edit(this.stop?.id ?? null, kind);
    },
    newStop(kind) {
      pause();
      const free = nextVacancy(this.plan, this.at);
      if (free === null) {
        report('当前里程都已有补给点。');
        return;
      }
      seek(free);
      edit(null, kind);
    },
    add(kind, at = this.at, progress = 0) {
      pause();
      return add(kind, at, progress);
    },
    remove(progress = 0) {
      pause();
      if (this.stop) return remove(this.stop.id, true, progress);
    },
  };
  function seek(value) {
    ruler.transition = null;
    ruler.haptics.stop();
    ruler.layout(roundedMeters(clamp(value, 0, s.total)));
  }
  function pause() {
    if (!s.playing) return;
    s.playing = false;
    view?.sync?.();
    request();
  }
  function toggle() {
    if (s.playing) {
      pause();
      return;
    }
    s.playing = true;
    view.start?.();
    view.sync?.();
    request();
  }
  function browse(value) {
    if (!s.entry || ruler.points !== s.plan.stops) return;
    if (s.motion?.inline && s.at !== value) cancelMotion();
    s.at = value;
    s.stop = s.plan.stops.find((stop) => stop.distanceMeters === value);
    view?.sync?.();
    request();
  }
  function cancelMotion() {
    s.motion = null;
    overlay.hidden = true;
  }
  function stop() {
    pause();
    cancelMotion();
    cancelAnimationFrame(frame);
    frame = 0;
    lastTime = 0;
    view?.stop?.();
  }
  function mount() {
    stop();
    view?.destroy?.();
    view = null;
    root.remove();
    root.replaceChildren();
    root.className = '';
    root.hidden = false;
    ruler.onDraw = null;
    const factory = scenes[s.mode];
    content.closest('main').classList.toggle('has-stage', !!(factory && s.entry));
    if (!s.entry) return;
    if (!started) {
      started = true;
      equipment().then((ok) => {
        ready = ok;
        request();
      });
    }
    s.at = roundedMeters(ruler.cursor);
    s.stop = s.plan.stops.find((p) => p.distanceMeters === s.at);
    root.className = 'stage-' + s.mode;
    if (factory) content.before(root);
    else ruler.root.before(root);
    root.setAttribute('aria-label', document.getElementById('theme-name').textContent);
    view = (factory || classic)(s);
    view.sync?.();
    request();
    if (ruler.active) ruler.layout(ruler.cursor);
  }
  function setTheme(id) {
    if (s.mode === id) return;
    s.mode = id;
    if (s.entry) mount();
  }
  function update(entry, sameCourse) {
    if (!sameCourse) pause();
    s.entry = entry;
    if (!sameCourse) {
      mount();
      return;
    }
    browse(roundedMeters(ruler.cursor));
  }
  function animate(stop, removing, progress = 0, reverse = false) {
    if (reduced.matches || !s.entry || !ready) return;
    pause();
    const action = material(stop.kind, removing);
    const object = root.querySelector('.pit-object')?.getBoundingClientRect();
    const inline = object && object.top >= 0 && object.bottom < window.innerHeight && s.at === stop.distanceMeters;
    if (reverse) progress = s.motion?.id === stop.id ? s.motion.progress : 1;
    const speed = stop.kind === 'water' ? 1450 : stop.kind === 'gel' ? 1120 : 760;
    s.motion = {
      id: stop.id,
      kind: stop.kind,
      action,
      progress,
      from: progress,
      to: reverse ? 0 : 1,
      inline,
      removing: removing !== reverse,
      start: performance.now(),
      duration: max(removing && !reverse ? 530 : 220, speed * (reverse ? progress * 0.74 : 1 - progress)),
    };
    overlay.hidden = !!inline;
    overlay.lastElementChild.textContent =
      (reverse ? '撤销 · ' : '') + actions[action][0] + '　' + distanceLabel(stop.distanceMeters);
    request();
    return inline;
  }
  function paintEffect(now) {
    const f = s.motion;
    const elapsed = now - f.start,
      alpha = fade(elapsed, 0, 110),
      exit = fade(elapsed, f.duration, f.duration + 215);
    f.progress = lerp(f.from, f.to, clamp(elapsed / f.duration));
    f.exit = exit;
    if (exit === 1) {
      cancelMotion();
      return;
    }
    if (f.inline) return;
    const { c, w, h } = clearCanvas(overlay.firstElementChild);
    if (!w || !h) return;
    const pouring = f.action === 'pour';
    const height = min(h * 0.5, w * (pouring ? 0.75 : 0.85), 500);
    overlay.style.opacity = alpha * (1 - exit);
    const y = h * 0.452;
    overlay.lastElementChild.style.top = Math.min(h * 0.75, y + height * 0.62) + 'px';
    drawProduct(
      c,
      f.kind,
      w * 0.5 - (pouring ? height * 0.055 : 0),
      y,
      height * (0.92 + 0.08 * alpha - 0.23 * exit),
      { ...f, seconds: now / 1000, ground: y + height * 0.56 },
    );
    c.globalCompositeOperation = 'destination-out';
    c.fillStyle = yg(c, 0, h * 0.246, '#000', '#0000');
    c.fillRect(0, 0, w, h * 0.246);
    c.globalCompositeOperation = 'source-over';
  }
  let lastDetail = '';
  function inspector() {
    if (!ready || !hero.clientWidth) return;
    const kind = detail.dataset.kind;
    const key = kind + '/' + hero.clientWidth + '/' + hero.clientHeight;
    if (!kind || key === lastDetail) return;
    lastDetail = key;
    const { c, w, h } = clearCanvas(hero);
    if (!h) return;
    drawProduct(c, kind, w * 0.5, h * 0.51, h * 0.93, { angle: kind === 'water' ? -0.135 : 0.16 });
    detail.classList.add('painted');
  }
  function request() {
    if (!frame && s.entry && !document.hidden && ruler.active) frame = requestAnimationFrame(draw);
  }
  function draw(now) {
    frame = 0;
    if (!view || !s.entry || !ruler.active || document.hidden) return;
    const dt = lastTime ? min(0.06, (now - lastTime) / 1000) : 0;
    lastTime = now;
    if (s.playing) view.advance?.(dt);
    if (s.motion) paintEffect(now);
    inspector();
    const live = view.draw?.(now, dt);
    if (live || s.motion || s.playing) request();
    else lastTime = 0;
  }
  const resize = new ResizeObserver(request);
  resize.observe(root);
  resize.observe(detail);
  ruler.root.addEventListener('pointerdown', pause, true);
  ruler.root.addEventListener('keydown', pause, true);
  ruler.root.addEventListener('wheel', pause, { passive: true });
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : request()));
  reduced.addEventListener('change', () => {
    stop();
    request();
  });
  new MutationObserver(() => {
    if (document.documentElement.dataset.page === 'calculator') stop();
    else request();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-page'] });
  return { setTheme, update, browse, animate, pause };
}
