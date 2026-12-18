import {
  PI,
  sin,
  sqrt,
  min,
  floor,
  round,
  lerp,
  wide,
  clearCanvas,
  grad,
  box,
  disk,
  mark,
  fitted,
  numbered,
} from './canvas.mjs';

import { distanceLabel, roundedMeters } from '../workout.mjs';
import { actions, material } from './equipment.mjs';
import { playback, scrub, transport, updateSlider } from './controls.mjs';

function tapeDisplay(canvas, u, live, phase, tapeFrame, count) {
  const { c, w, h } = clearCanvas(canvas);
  if (!w || !h) return;
  if (!tapeFrame.naturalWidth) return;
  c.scale(w / 660, h / 400);
  c.drawImage(tapeFrame, 0, 0, 660, 400);
  fitted(c, numbered(count), 471, 53, 71, 40, '#192222', wide, 920);
  c.save();
  c.beginPath();
  c.roundRect(85, 124, 490, 122, 62);
  c.clip();
  for (let i = 0; i < 2; i++) {
    const x = i ? 500 : 160,
      y = 185,
      r = lerp(62, 181, sqrt(i ? u : 1 - u));
    disk(c, x, y, r + 3, '#090a08');
    for (let j = round(r); j > 49; j -= 2.2) disk(c, x, y, j, null, j % 3 > 1 ? '#4e3525' : '#2f271d', 2.8);
    disk(c, x, y, 51, '#16181b', '#5d5d46', 3);
    disk(c, x, y, 46, '#e5e2ca', '#fffadc', 1.8);
    c.save();
    c.translate(x, y);
    c.rotate(u * PI * (i ? 17 : 22));
    for (let j = 0; j < 6; j++) {
      c.rotate(PI / 3);
      box(c, -6, -40, 12, 32, 3, '#46493d');
      box(c, -9, -42, 18, 23, 4, '#252924');
    }
    disk(c, 0, 0, 24, '#0d100e', '#2e312e', 2);
    for (let j = 0; j < 6; j++) {
      c.rotate(PI / 3);
      box(c, -3, -26, 6, 11, 1.5, '#c8c8ae');
    }
    disk(c, 0, 0, 10, '#a5a896', '#53534c', 2);
    disk(c, 0, 0, 6, '#1e261f');
    c.restore();
  }
  for (let j = 0; j < 21; j++) {
    let x = 252 + j * 7.8,
      y = 195 - (j % 5 === 0 ? 24 : 10);
    mark(
      c,
      [
        [x, y],
        [x, 196],
      ],
      '#f7f4e79e',
      1.6,
    );
  }
  let x = 251 + 156 * u;
  mark(
    c,
    [
      [x, 164],
      [x, 201],
    ],
    '#ff5f2a',
    4,
  );
  for (let j = 0; j < 10; j++) {
    let gain = live ? (sin(phase * 0.017 + j * 1.37) + 1) * 0.48 : 0;
    box(c, 285 + j * 9, 222 - gain * 16, 6, 3 + gain * 16, 1, j > 7 ? '#ff612f' : '#cdf255');
  }
  c.restore();
  box(
    c,
    27,
    28,
    605,
    343,
    17,
    grad(
      c,
      80,
      23,
      540,
      361,
      [0, '#fcffe012'],
      [0.25, '#fff8de0a'],
      [0.36, '#f4fff130'],
      [0.37, '#fdfbf717'],
      [0.48, '#0000000d'],
      [0.64, '#e7ecda0b'],
      [0.68, '#ffffff18'],
      [1, '#ffffff00'],
    ),
  );
}

export function soundtrack(s) {
  const { root } = s;
  root.innerHTML = `<div class="tape-deck">
   <div class="tape-heading"><strong>KI–15</strong><span>RIDE SEQUENCER</span><i></i></div>
   <canvas class="tape-cassette" aria-label="拖动磁带选择里程"></canvas>
   <div class="tape-display"><div class="odometer"><b></b><small></small></div><button type="button" data-edit></button><button type="button" data-remove></button></div>
   <div class="tape-keys"><button type="button" data-sound aria-pressed="false">声音关</button><div class="motion-transport"></div></div>
   <div class="tape-pads" role="group" aria-label="分段补给键"></div>
   <div class="tape-type"><span>空键添加，彩键选站</span><button type="button" data-fuel="water" aria-pressed="true">水壶</button><button type="button" data-fuel="gel" aria-pressed="false">能量胶</button></div>
 </div>`;
  let audioCtx = null,
    soundOn = false,
    instrument = 'water';
  function tone(kind, gain = 1) {
    if (!soundOn || !audioCtx) return;
    const a = audioCtx,
      t = a.currentTime;
    function note(at, freq, to, dur, volume, wave) {
      const o = a.createOscillator(),
        env = a.createGain();
      o.type = wave;
      o.frequency.setValueAtTime(freq, at);
      o.frequency.exponentialRampToValueAtTime(to, at + min(dur, 0.12));
      env.gain.setValueAtTime(0.0001, at);
      env.gain.linearRampToValueAtTime(volume * gain, at + 0.009);
      env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(env).connect(a.destination);
      o.start(at);
      o.stop(at + dur + 0.02);
    }
    if (kind === 'water') {
      note(t, 296, 659, 0.38, 0.104, 'sine');
      note(t + 0.09, 492, 988, 0.48, 0.057, 'sine');
    } else if (kind === 'gel') {
      note(t, 164, 91, 0.19, 0.089, 'triangle');
      note(t + 0.033, 1046, 880, 0.09, 0.046, 'triangle');
      note(t + 0.084, 659, 590, 0.136, 0.055, 'sine');
    } else note(t, 147, 78, 0.072, 0.041, 'sine');
  }

  const tape = root.querySelector('canvas'),
    image = new Image(),
    sound = root.querySelector('[data-sound]');
  image.onload = s.request;
  image.src = new URL('../assets/cassette.webp', import.meta.url).href;
  const Audio = window.AudioContext || window.webkitAudioContext;
  sound.disabled = !Audio;
  sound.onclick = async () => {
    soundOn = !soundOn;
    if (soundOn) {
      try {
        audioCtx ??= new Audio();
        await audioCtx.resume();
        tone('water', 0.35);
      } catch {
        soundOn = false;
        sound.disabled = true;
      }
    } else audioCtx?.suspend();
    sound.setAttribute('aria-pressed', soundOn);
    sound.textContent = soundOn ? '声音开' : '声音关';
  };
  const clock = playback(s, (stop) => tone(stop.kind)),
    play = transport(s, '播放', '播放乐谱');
  const edit = root.querySelector('[data-edit]'),
    remove = root.querySelector('[data-remove]');
  edit.onclick = () => s.edit();
  remove.onclick = () => s.remove();
  scrub(tape, s);
  const pads = root.querySelector('.tape-pads');
  const count = min(15, round(s.total * 10) + 1);
  const key = (at) => min(count - 1, floor((at * count) / s.total));
  const atKey = (i) => roundedMeters(s.total < 1.5 ? i / 10 : ((i + 0.5) * s.total) / count);
  const keys = Array.from({ length: count }, (_, i) => {
    const node = document.createElement('button');
    node.type = 'button';
    node.innerHTML = '<i></i><b></b><span></span>';
    node.onclick = () => {
      const group = s.plan.stops.filter((p) => key(p.distanceMeters) === i);
      if (group.length) {
        const p = group[(group.indexOf(s.stop) + 1) % group.length];
        s.pick(p.distanceMeters);
        tone(p.kind);
      } else {
        const at = atKey(i);
        s.pick(at);
        if (s.add(instrument, at)) tone(instrument);
      }
    };
    pads.append(node);
    return node;
  });
  for (const b of root.querySelectorAll('[data-fuel]'))
    b.onclick = () => {
      instrument = b.dataset.fuel;
      for (const other of root.querySelectorAll('[data-fuel]')) other.setAttribute('aria-pressed', other === b);
    };
  let lastStops, lastStop;
  function sync() {
    const [d, u] = distanceLabel(s.at).split(' ');
    root.querySelector('.odometer b').textContent = d;
    root.querySelector('.odometer small').textContent = u;
    edit.textContent = s.stop ? s.stop.reminder + ' ↗' : '＋ 添加补给';
    remove.hidden = !s.stop;
    if (s.stop) remove.textContent = actions[material(s.stop.kind, true)][0];
    play();
    updateSlider(tape, s.at);
    keys.forEach((b, i) => {
      b.setAttribute('aria-pressed', i === key(s.at));
      if (lastStops === s.plan.stops && lastStop === s.stop) return;
      const group = s.plan.stops.filter((p) => key(p.distanceMeters) === i),
        stop = group.includes(s.stop) ? s.stop : group[0];
      const label = distanceLabel(stop?.distanceMeters ?? atKey(i));
      b.dataset.slot = stop?.kind ?? 'empty';
      b.querySelector('b').textContent = label.replace(' km', '').replace(' m', 'm');
      b.querySelector('span').textContent =
        group.length > 1
          ? '轮选 ' + group.length
          : stop
            ? { water: '水', gel: '胶', custom: '自定' }[stop.kind]
            : '＋';
      b.setAttribute('aria-label', label + (stop ? '，选站 ' + stop.reminder : '，添加补给'));
    });
    lastStops = s.plan.stops;
    lastStop = s.stop;
  }
  return {
    sync,
    start: clock.start,
    advance: clock.advance,
    draw(now) {
      tapeDisplay(tape, clock.fraction, s.playing && !s.reduced, now, image, s.plan.stops.length);
    },
    destroy() {
      image.onload = null;
      audioCtx?.close();
    },
  };
}
