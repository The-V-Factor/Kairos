import { TAU, abs, min, max, round, lerp, clamp, fade, clearCanvas, numbered } from './canvas.mjs';
import { distanceLabel } from '../workout.mjs';
import { elevationAt } from '../terrain.mjs';
import { kinds } from '../plan.mjs';
import { icon, fuelArtwork } from '../artwork.mjs';
import { stationColor, playback, sliderKeys, altitude, transport } from './controls.mjs';
import { routePath, pointAt, nearestPoint, panOffset, routeCamera, centreAnchor, orbit, boundPan, sectionGrade } from './course.mjs';
import { terrainScene } from './relief.mjs';
import { compass } from './compass.mjs';
import { plotRoute, profilePlot } from './atlas-plot.mjs';
import { routeEnds } from './route-ends.mjs';

const maxZoom = 6.8;

function magnify(view, factor) {
  const zoom = clamp(view.zoom * factor, 1, maxZoom);
  return {
    zoom,
    profileX: panOffset(view.profileX, zoom),
  };
}
const svg = (path) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;

function showStations(s) {
  const sheet = document.getElementById('atlas-list');
  const stops = s.plan.stops,
    list = sheet.querySelector('.atlas-stations');
  const positions = new Set([0, ...stops.map((p) => p.distanceMeters), s.total]);
  list.replaceChildren();
  for (const at of positions) {
    const stop = stops.find((p) => p.distanceMeters === at);
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-current', String(at === s.at));
    button.innerHTML =
      (stop ? fuelArtwork(stop.kind) : '<i></i>') +
      '<span><b></b><small></small></span><strong></strong>' +
      icon('chevron');
    const end = at === 0 ? '起点' : at === s.total ? '终点' : '';
    button.querySelector('b').textContent = stop?.reminder ?? end;
    const type = stop?.kind === 'custom' ? stop.name : kinds[stop?.kind]?.title;
    button.querySelector('small').textContent = [stop && end, type, altitude(s.profile, at)]
      .filter(Boolean)
      .join(' · ');
    button.querySelector('strong').textContent = distanceLabel(at);
    button.onclick = () => {
      sheet.close();
      s.pick(at);
    };
    list.append(button);
  }
  s.openSheet(sheet);
  sheet.scrollTop = 0;
  list.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest' });
}

export function reliefMap(s) {
  const { root } = s;
  root.innerHTML = `
  <div class="atlas-metrics">
    <div><span></span><div class="odometer"><b></b><small></small></div></div>
    <div><span></span><div class="odometer"><b></b><small></small></div></div>
    <div><span></span><div class="odometer"><b></b><small></small></div></div>
  </div>
  <div class="map-basin">
    <canvas class="atlas-surface" aria-hidden="true"></canvas>
    <canvas class="atlas-map" aria-label="沙盘，点路线选里程，拖动空白处平移"></canvas>
    <span class="map-note"></span>
    <a class="atlas-source" href="https://mapterhorn.com/attribution/" target="_blank" rel="noopener noreferrer" hidden>© Mapterhorn</a>
    <button class="atlas-home" type="button" aria-label="恢复全景和初始方向">
      <svg class="icon" viewBox="0 0 42 42" aria-hidden="true"><circle cx="21" cy="21" r="19" stroke-opacity=".4"/><path d="M21 2v3M21 37v3M2 21h3M37 21h3"/>
      <path d="M21 7 27 23 21 20 15 23Z" fill="currentColor" stroke="none"/><path d="M21 20 27 23 21 33 15 23Z" fill="currentColor" opacity=".4" stroke="none"/></svg>
      <span>全景</span>
    </button>
    <span class="atlas-tip"></span>
    <button type="button" class="atlas-compass" aria-label="旋转罗盘"><canvas aria-hidden="true"></canvas></button>
  </div>
  <div class="motion-footer">
    <div class="atlas-modes" role="group" aria-label="路线视角">
      <button type="button" data-map>${svg('m2 16 7-12 5 8 3-5 6 10H2Zm4-6 3 1 2-2M3 20h18')}沙盘</button>
      <button type="button" data-profile>${svg('M2 20h20M2 16l5-7 4 4 5-9 6 12M2 5v15')}海拔</button>
    </div>
    <div class="atlas-zoom">
      <button type="button" data-out aria-label="缩小">${svg('M5 12h14')}</button>
      <button type="button" data-in aria-label="放大">${icon('plus')}</button>
    </div>
    <div class="atlas-event"><b></b><span></span><small></small></div>
    <button type="button" class="atlas-list" aria-haspopup="dialog" aria-label="查看沿途补给">${svg('M3 6h1M8 6h13M3 12h1M8 12h13M3 18h1M8 18h13')}<span></span></button>
    <div class="motion-transport"></div>
    <button type="button" class="stage-add"><span></span><b></b></button>
  </div>`;
  const find = (selector) => root.querySelector(selector);
  const map = find('.atlas-map'),
    home = find('.atlas-home'),
    event = find('.atlas-event');
  const metrics = root.querySelectorAll('.atlas-metrics > div'),
    primary = find('.stage-add');
  const paintEnds = routeEnds(s, map);
  const path = routePath(s.entry, true);
  const { length, real } = path;
  const dial = find('.atlas-compass');
  const orientation = path.geo?.portrait ? Math.PI / 2 : 0;
  const wide = matchMedia('(min-width:900px)').matches;
  const aspect = map.clientHeight / max(1, map.clientWidth);
  const initial = { spin: wide ? -.27 : -clamp(aspect * 1.45 - .57, .18, .85),
    pitch: wide ? .92 : clamp(aspect * .97, .61, .92), zoom: 1, x: 0, y: 0, profileX: 0 };
  const renderPlay = transport(s, '播放', '沿骑行方向播放');
  const clock = playback(s);
  const fingers = new Map();
  let gesture,
    hits = [],
    points = [],
    plot,
    level = 0;
  let profile = false,
    mix = 0,
    view = { ...initial },
    lastAt = s.at,
    goal = null,
    morph = null;
  sliderKeys(map, s);
  const scene = terrainScene(find('.atlas-surface'), path, s, z => {
    level = z;
    status();
  });
  const dialControl = compass(dial, () => {
    if (gesture || morph || profile) return;
    s.pause();
    goal = null;
    const w = map.clientWidth, h = map.clientHeight;
    const anchor = (view.zoom > 1 || view.x || view.y)
      ? centreAnchor(w, h, routeCamera(w, h, view, view.spin), scene.elevation) : null;
    gesture = { type: 'rotate', view, anchor };
    return { spin: view.spin + orientation, pitch: view.pitch };
  }, (spin, pitch) => {
    gesture.moved = true;
    view = orbit(map.clientWidth, map.clientHeight, gesture.view, gesture.anchor, spin - orientation, pitch);
    status();
    s.request();
  }, () => {
    gesture = null;
    s.request();
  });

  function metric(i, label, value, unit = '') {
    const node = metrics[i];
    node.firstElementChild.textContent = label;
    node.querySelector('b').textContent = value;
    node.querySelector('small').textContent = unit;
    node.style.setProperty('--digits', max(4, String(value).length));
  }
  function sync() {
    const { at, total, stop, plan } = s;
    const next = plan.stops.find((p) => p.distanceMeters > at);
    const alt = elevationAt(s.profile, at),
      grade = sectionGrade(s.profile, at, total);
    const distance = distanceLabel(at);
    const full = distanceLabel(total).replace('.0 ', ' ');
    metric(0, '里程 / ' + full, ...distance.split(' '));
    metric(
      1,
      s.profile?.source === 'simulation' ? '模拟海拔' : '海拔',
      alt === null ? '—' : round(alt),
      alt === null ? '' : 'm',
    );
    if (grade) {
      const span = distanceLabel(grade.end - grade.start).replace('.0 ', ' ');
      const text = (grade.start < at ? '末段 ' : '前方 ') + span + ' 坡度';
      const sign = grade.percent < -0.05 ? '−' : grade.percent > 0.05 ? '+' : '';
      metric(2, text, sign + abs(grade.percent).toFixed(1), '%');
    } else metric(2, '坡度', '—');
    const label = stop ? '编辑补给' : at === 0 ? '起点补给' : at === total ? '终点补给' : '在此补给';
    if (primary.lastElementChild.textContent !== label) {
      primary.firstElementChild.innerHTML = icon(stop ? 'pencil' : 'plus');
      primary.lastElementChild.textContent = label;
    }
    event.style.setProperty('--tone', stationColor((stop || next)?.kind) || '#e2ff57');
    event.firstElementChild.textContent = stop
      ? '第 ' + numbered(plan.stops.indexOf(stop) + 1) + ' 站'
      : next
        ? '下一站'
        : '终点';
    event.querySelector('span').textContent = stop
      ? stop.reminder
      : next
        ? distanceLabel(next.distanceMeters) + ' · ' + next.reminder
        : at === total
          ? '已到终点'
          : full;
    event.lastElementChild.textContent = stop
      ? kinds[stop.kind].title
      : at === total
        ? ''
        : '还剩 ' + distanceLabel((next?.distanceMeters ?? total) - at);
    find('.atlas-list span').textContent = numbered(plan.stops.length);
    find('[data-back]').disabled = at === 0;
    find('[data-next]').disabled = at === total;
    renderPlay();
    map.setAttribute('aria-valuenow', at);
    map.setAttribute(
      'aria-valuetext',
      [distance, altitude(s.profile, at), stop?.reminder].filter(Boolean).join('，'),
    );
    if (lastAt !== at && !gesture && !goal && (view.zoom > 1 || view.x || view.y) && plot) reveal(at);
    lastAt = at;
    status();
  }

  // Explicit station navigation or playback may take us outside the window.
  // Zooming alone never follows the cursor.
  function reveal(at) {
    if (profile) {
      if (at < plot.from || at > plot.to) aim({ profileX: panOffset(0.5 - at / s.total, view.zoom) });
      return;
    }
    const point = pointAt(points, length, at);
    if (!point) return;
    const [x, y] = point,
      w = map.clientWidth,
      h = map.clientHeight;
    if (x < 23 || x > w - 23 || y < 24 || y > h - 23) {
      aim({
        x: view.x + (0.5 - x / w) / view.zoom,
        y: view.y + (0.5 - y / h) / view.zoom,
      });
    }
  }

  function status() {
    const zoom = goal?.to.zoom ?? view.zoom;
    const prompt = profile ? '海拔剖面，拖动曲线选里程' : '沙盘，点路线选里程';
    map.setAttribute(
      'aria-label',
      prompt + (profile ? '' : '，双指缩放，单指平移，底部罗盘旋转'),
    );
    const changed =
      zoom > 1 || view.x || view.y ||
      abs(Math.sin((view.spin - initial.spin) / 2)) > 0.015 ||
      abs(view.pitch - initial.pitch) > 0.015;
    find('[data-in]').disabled = zoom >= maxZoom;
    find('[data-out]').disabled = zoom <= 1;
    home.hidden = profile && zoom === 1;
    home.querySelector('span').hidden = !changed;
    const north = view.spin + orientation;
    home.querySelector('svg').style.transform =
      'rotate(' + Math.atan2(Math.sin(north), Math.cos(north) * Math.sin(view.pitch)) + 'rad)';
    const terrain = level ? '真实地形 · ' + ({ 8: '全景', 9: '中景', 11: '近景' })[level]
      : (real ? '路书轨迹' : '示意路线') + (s.profile ? ' · 沿线推算' : ' · 暂无海拔');
    find('.atlas-source').hidden = !level || profile;
    const caption = !s.profile
      ? '暂无海拔 · 里程轴'
      : s.profile.source === 'simulation'
        ? '模拟海拔 · m'
        : '路书海拔 · m';
    const beyond = profile ? s.profile && s.at > s.profile.distanceMeters : s.at > length;
    find('.map-note').textContent = beyond
      ? profile
        ? '超出海拔范围'
        : '超出路书范围'
      : profile
        ? caption + ' / ' + (s.total >= 1000 ? 'km' : 'm')
        : terrain;
    find('.atlas-tip').textContent = s.playing
      ? '沿骑行方向播放'
      : profile
        ? '左右拖动选里程 · 双指缩放'
        : '横拖罗盘旋转 · 竖拖调俯角';
  }

  function aim(changes) {
    goal = { start: performance.now(), from: view, to: { ...view, ...changes } };
    status();
    s.request();
  }
  function resize(factor) {
    s.pause();
    aim(magnify(goal?.to ?? view, factor));
  }
  function switchView(flat) {
    if (profile === flat || gesture) return;
    s.pause();
    profile = flat;
    dial.hidden = flat;
    if (flat) scene.cancel();
    morph = { start: performance.now(), from: mix };
    if (view.zoom > 1 && !goal) {
      // The map was not drawn while zooming the profile.
      if (!flat) {
        const camera = routeCamera(map.clientWidth, map.clientHeight, view, view.spin);
        points = scene.project(camera);
      }
      reveal(s.at);
    }
    find('[data-map]').setAttribute('aria-pressed', !profile);
    find('[data-profile]').setAttribute('aria-pressed', profile);
    home.setAttribute('aria-label', profile ? '恢复全程剖面' : '恢复全景和初始方向');
    status();
    s.request();
  }
  find('[data-map]').setAttribute('aria-pressed', true);
  find('[data-profile]').setAttribute('aria-pressed', false);
  find('[data-map]').onclick = () => switchView(false);
  find('[data-profile]').onclick = () => switchView(true);
  find('[data-in]').onclick = () => resize(1.62);
  find('[data-out]').onclick = () => resize(1 / 1.62);
  home.onclick = () => {
    s.pause();
    aim({ ...initial, spin: initial.spin + TAU * round((view.spin - initial.spin) / TAU) });
  };
  primary.onclick = () => s.edit();
  find('.atlas-list').onclick = () => showStations(s);

  // A tap picks a station. On the relief, a drag always pans even if it
  // starts on the route. Only the elevation profile scrubs on drag.
  function pixel(e) {
    const r = map.getBoundingClientRect();
    return [e.clientX - r.x, e.clientY - r.y];
  }
  function gap() {
    const [a, b] = fingers.values();
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
  }
  function choose(x, y, snap) {
    if (profile) {
      const at = plot.distance(x);
      const stop = snap && s.plan.stops.find((p) => abs(plot.xAt(p.distanceMeters) - x) < 4);
      s.pick(stop ? stop.distanceMeters : at);
    } else {
      const nearest = nearestPoint(points, length, x, y);
      if (nearest.distance < (snap ? 28 : 60)) s.pick(nearest.meters);
    }
  }
  // A pinch can begin on either flag. Capture both fingers on the same canvas.
  map.parentElement.onpointerdown = (e) => {
    if (e.button !== 0 || morph || !points.length || fingers.size >= 2 || gesture?.type === 'rotate'
      || e.target.closest('.atlas-home, .atlas-compass, .atlas-source')) return;
    e.preventDefault();
    s.pause();
    goal = null;
    map.setPointerCapture(e.pointerId);
    const [x, y] = pixel(e);
    fingers.set(e.pointerId, [x, y]);
    if (fingers.size === 2) {
      gesture = { type: 'pinch', span: max(1, gap()), view };
    } else {
      const end = e.target.closest('.route-end')?.dataset.end;
      const pin = end
        ? { at: end === 'start' ? 0 : s.total }
        : hits
            .filter((p) => abs(p.x - x) <= p.w / 2 && abs(p.y - y) <= p.h / 2)
            .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
      const near = profile && abs(plot.position(plot.distance(x))[1] - y) <= 25;
      gesture = { type: 'pending', x, y, pin, near, view: { ...view } };
    }
  };
  map.onpointermove = (e) => {
    if (!gesture || !fingers.has(e.pointerId)) return;
    const [x, y] = pixel(e),
      g = gesture;
    fingers.set(e.pointerId, [x, y]);
    if (g.type === 'pinch') {
      if (fingers.size === 2) {
        view = { ...g.view, ...magnify(g.view, gap() / g.span) };
        status();
        s.request();
      }
      return;
    }
    const dx = x - g.x,
      dy = y - g.y;
    if (g.type === 'pending') {
      if (Math.hypot(dx, dy) < 5) return;
      g.type = profile && (g.pin || g.near || view.zoom === 1) ? 'scrub' : 'pan';
    }
    if (g.type === 'pan') {
      if (profile) {
        view.profileX = panOffset(g.view.profileX + dx / (plot.right - plot.left) / view.zoom, view.zoom);
      } else {
        const w = map.clientWidth, h = map.clientHeight;
        const x = g.view.x + dx / w / view.zoom;
        const y = g.view.y + dy / h / view.zoom;
        view = boundPan(w, h, { ...g.view, x, y }, scene.elevation);
      }
      s.request();
    } else if (g.pin && !g.pin.anchor) {
      const p = plot.position(g.pin.at);
      choose(p[0] + dx, p[1] + dy, false);
    } else choose(x, y, false);
  };
  map.onpointerup =
    map.onpointercancel =
    map.onlostpointercapture =
      (e) => {
        if (!gesture || !fingers.delete(e.pointerId) || fingers.size) return;
        if (e.type === 'pointerup' && gesture.type === 'pending') {
          if (gesture.pin) s.pick(gesture.pin.at);
          else choose(...pixel(e), true);
        }
        gesture = null;
        status();
        s.request();
      };

  function draw(now, dt) {
    const { c, w, h, d } = clearCanvas(map);
    if (!w || !h) return;
    if (morph) {
      const t = s.reduced ? 1 : fade(now - morph.start, 0, 480);
      mix = lerp(morph.from, Number(profile), t);
      if (t === 1) {
        mix = Number(profile);
        morph = null;
      }
    }
    if (goal) {
      const t = s.reduced ? 1 : fade(now - goal.start, 0, 295);
      view = {};
      for (const key of Object.keys(goal.to)) view[key] = lerp(goal.from[key], goal.to[key], t);
      if (t === 1) {
        view = goal.to;
        goal = null;
      }
      status();
    }
    const { zoom, spin, pitch } = view;
    const camera = routeCamera(w, h, view, spin);
    const settled = !(gesture || morph || goal || profile);
    if (settled) scene.load(zoom, camera, w, h);
    const changing = settled && scene.advance(dt);
    const rough = !!(goal || gesture?.moved || gesture?.type === 'pan' || gesture?.type === 'pinch');
    if (mix !== 1) points = scene.project(camera, rough);
    scene.draw(c, w, h, d, camera, rough, 1 - fade(mix, 0, .77));
    if (!profile) dialControl.draw(spin + orientation, pitch);
    plot = profilePlot(s, w, h, zoom, (0.5 - view.profileX) * s.total);
    hits = plotRoute(c, s, points, length, plot, w, h, mix, zoom, paintEnds);
    return !!(goal || morph || changing);
  }
  return {
    draw,
    sync,
    start: clock.start,
    advance: clock.advance,
    destroy: scene.destroy,
    stop() {
      fingers.clear();
      dialControl.cancel();
      scene.cancel();
      gesture = null;
      goal = morph = null;
      mix = Number(profile);
      if (s.entry) status();
    },
  };
}
