import { PI, abs, clamp, clearCanvas, mark, min, mono, round, sans } from './canvas.mjs';

const rad = PI / 180, arc = 125, lime = '#e2ff57';
const names = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
const wrap = n => (n % 360 + 360) % 360;

export function compass(button, begin, change, end) {
  let turn;
  button.onpointerdown = e => {
    if (turn || e.button !== 0) return;
    const origin = begin();
    if (!origin) return;
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
    turn = { id: e.pointerId, x: e.clientX, y: e.clientY, origin };
  };
  button.onpointermove = e => {
    if (turn?.id !== e.pointerId) return;
    const dx = e.clientX - turn.x, dy = e.clientY - turn.y;
    if (!turn.axis && Math.hypot(dx, dy) > 3) turn.axis = abs(dx) >= abs(dy) ? 'spin' : 'tilt';
    const { spin, pitch } = turn.origin;
    if (turn.axis === 'spin') change(spin + dx / button.clientWidth * arc * rad, pitch);
    if (turn.axis === 'tilt') change(spin, clamp(pitch - dy * .0065, .45, 1.36));
  };
  button.onpointerup = button.onpointercancel = button.onlostpointercapture = e => {
    if (turn?.id !== e.pointerId) return;
    const { spin, pitch } = turn.origin;
    if (e.type === 'pointerup' && !turn.axis) {
      const x = e.clientX - button.getBoundingClientRect().left;
      change(spin - (x / button.clientWidth - .5) * arc * rad, pitch);
    } else if (e.type !== 'pointerup') change(spin, pitch);
    turn = null;
    end();
  };
  button.onkeydown = e => {
    if (turn || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home'].includes(e.key)) return;
    e.preventDefault();
    const origin = begin();
    if (!origin) return;
    const dx = e.key === 'ArrowRight' ? -1 : e.key === 'ArrowLeft' ? 1 : 0;
    const dy = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
    change(e.key === 'Home' ? 0 : origin.spin + dx * 5 * rad, clamp(origin.pitch + dy * 5 * rad, .45, 1.36));
    end();
  };
  button.onclick = e => {
    if (e.detail !== 0 || turn) return;
    const origin = begin();
    if (origin) { change(0, origin.pitch); end(); }
  };
  return {
    cancel() { turn = null; },
    draw(spin, pitch) {
      const { c, w, h } = clearCanvas(button.firstElementChild);
      if (!w || !h) return;
      const yaw = wrap(-spin / rad), center = w / 2, unit = w / arc;
      const label = String(round(yaw) % 360).padStart(3, '0') + '°';
      button.setAttribute('aria-label', '旋转罗盘，朝向 ' + label + '，俯角 ' + round(pitch / rad) +
        '°。横拖旋转，竖拖调俯角，方向键微调，回车朝北');
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      for (let deg = Math.floor((yaw - arc / 2) / 2.5) * 2.5; deg <= yaw + arc / 2; deg += 2.5) {
        const a = wrap(deg), x = center + (deg - yaw) * unit;
        const main = a % 45 === 0, sub = a % 15 === 0, tick = a % 5 === 0;
        const top = main ? .31 : sub ? .38 : tick ? .45 : .51;
        c.globalAlpha = clamp(min(x, w - x) / 36, .12, 1);
        mark(c, [[x, h * top], [x, h * .62]], main ? lime : sub ? '#e6edd9' : tick ? '#8ba797' : '#537367', main ? 2 : sub ? 1.5 : 1);
        if (sub) {
          c.font = main ? '750 11px ' + sans : '500 10px ' + mono;
          c.fillStyle = main ? lime : '#b6cdbe';
          c.fillText(main ? names[a / 45] : String(a), x, h * .16);
        }
      }
      c.globalAlpha = 1;
      const y = h * .62;
      mark(c, [[center, h * .34], [center, y]], lime, 1.8);
      mark(c, [[center - 4, y + 4], [center, y - 2], [center + 4, y + 4]], null, 0, lime, true);
      c.font = '750 13px ' + mono;
      c.fillStyle = lime;
      c.fillText(label, center, h - 8);
      for (const side of [-1, 1]) {
        const x = center + side * 36;
        mark(c, [[x, h - 11], [x + side * 4, h - 8], [x, h - 5]], '#abc6b7', 1.25);
      }
    },
  };
}
