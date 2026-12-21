import { kinds, newID, parseDistance, saveStop } from '../plan.mjs';
import { distanceLabel, roundedMeters } from '../workout.mjs';
import { clamp, numbered, round } from './canvas.mjs';
import { stepAt } from './controls.mjs';
import { actions, equipment, material } from './equipment.mjs';
import { confirmAt, supplyStroke, supplySurface } from './supply.mjs';

export function setupComposer({ openSheet, save, remove }) {
  const get = (id) => document.getElementById(id);
  const sheet = get('composer'),
    form = get('fuel-form'),
    canvas = get('supply-object');
  const distance = get('stop-distance'),
    unit = get('stop-unit');
  const name = get('stop-name'),
    reminder = get('stop-reminder');
  const types = form.querySelectorAll('[data-kind]'),
    [back, forward] = form.querySelectorAll('.supply-steps button');
  const error = get('fuel-error'),
    hint = get('supply-hint'),
    submit = get('save-stop'),
    del = get('delete-stop');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const paint = supplySurface(canvas);
  let plan,
    original,
    draft,
    previousUnit,
    valid,
    dirty,
    touched,
    frame = 0;
  const editing = () => original?.kind === draft.kind;
  const action = () => material(draft.kind, editing());
  const disabled = (hand) =>
    !sheet.open || !valid || (editing() && dirty) || (!!hand && hand.x < hand.w / 3);
  const stroke = supplyStroke(canvas, {
    action,
    disabled,
    request,
    sync,
    reduced: () => reduced.matches,
    commit: () => finish(editing()),
  });

  function request() {
    if (!frame && sheet.open && !document.hidden) frame = requestAnimationFrame(draw);
  }
  function draw(now) {
    frame = 0;
    if (!sheet.open) return;
    const state = stroke.tick(now);
    if (!sheet.open) return;
    const { busy, progress, dragging, returning } = state,
      act = action();
    const ready = dragging && progress >= confirmAt;
    let button = actions[act].button;
    if (editing() && !busy) button = '保存修改';
    if (original && !editing()) button = button.slice(0, 2) + '并替换';
    if (ready) button = editing() ? '松手移除' : original ? '松手替换' : '松手加入';
    if (returning) button = '已取消';
    hint.textContent = ready ? '拖回取消' : dragging ? '正在' + actions[act].active : '';
    submit.firstElementChild.textContent = button;
    submit.lastElementChild.textContent = busy ? round(progress * 100) + '%' : '';
    submit.style.setProperty('--completion', progress * 100 + '%');
    paint(now, draft.kind, act, state, { hideCue: disabled(), reduced: reduced.matches });
    if (state.live) request();
  }
  function sync() {
    if (!sheet.open) return;
    let meters;
    valid = false;
    try {
      meters = parseDistance(distance.value, unit.value);
      draft.distanceMeters = meters;
      draft.reminder = reminder.value.trim();
      draft.name = draft.kind === 'custom' ? name.value.trim() : '';
      saveStop(plan, draft);
      valid = true;
    } catch (e) {
      error.textContent = e.message;
    }
    error.hidden = valid || (!touched && draft.kind === 'custom' && !name.value && !reminder.value);
    dirty =
      !editing() ||
      !valid ||
      meters !== original.distanceMeters ||
      draft.reminder !== original.reminder ||
      draft.name !== original.name;
    const busy = stroke.busy,
      act = action();
    for (const b of types) {
      b.setAttribute('aria-pressed', String(b.dataset.kind === draft.kind));
      b.disabled = busy;
    }
    back.disabled = busy || !meters;
    forward.disabled = busy || meters == null || meters >= plan.totalDistanceMeters;
    name.readOnly = reminder.readOnly = distance.readOnly = unit.disabled = busy;
    get('custom-name-field').hidden = draft.kind !== 'custom';
    submit.disabled = busy || !valid || !dirty;
    del.hidden = busy || dirty;
    del.textContent = actions[act].button;
    distance.style.setProperty('--digits', Math.max(4, distance.value.length));
    const desc = disabled()
      ? ''
      : (editing() ? '，向右拖动' : '，向上拖动') + actions[act].label + '，也可点按下方按钮';
    canvas.setAttribute('aria-label', kinds[draft.kind].title + desc);
    canvas.dataset.action = act;
    canvas.classList.toggle('inactive', disabled());
    request();
  }
  async function finish(removing) {
    if (!sheet.open) return;
    sync();
    if (!valid || (removing && dirty)) return;
    form.inert = true;
    try {
      if (removing) await remove(original);
      else await save(draft, original);
      sheet.close();
    } catch (e) {
      error.textContent = e.message;
      error.hidden = false;
    } finally {
      form.inert = false;
    }
  }
  function setDistance(meters) {
    [distance.value, unit.value] = distanceLabel(meters).split(' ');
    previousUnit = unit.value;
  }
  function step(direction) {
    const at = draft.distanceMeters;
    setDistance(roundedMeters(clamp(at + direction * stepAt(at), 0, plan.totalDistanceMeters)));
    sync();
  }
  function choose(kind) {
    if (draft.kind === kind || stroke.busy) return;
    if (reminder.value === kinds[draft.kind].reminder || reminder.value === original?.reminder) {
      reminder.value = original?.kind === kind ? original.reminder : kinds[kind].reminder;
    }
    touched = false;
    draft.kind = kind;
    sync();
  }
  for (const button of types) button.onclick = () => choose(button.dataset.kind);
  back.onclick = () => step(-1);
  forward.onclick = () => step(1);
  unit.onchange = () => {
    try {
      const meters = parseDistance(distance.value, previousUnit);
      distance.value = String(meters / (unit.value === 'km' ? 1000 : 1));
    } catch {
      /* Keep incomplete input for correction. */
    }
    previousUnit = unit.value;
    sync();
  };
  form.oninput = (e) => {
    touched = true;
    if (e.target !== unit) sync();
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    if (stroke.busy) return;
    sync();
    if (!valid || !dirty) return;
    if (editing()) finish(false);
    else stroke.play();
  };
  del.onclick = () => {
    if (!dirty && !stroke.busy) stroke.play();
  };
  function cancel() {
    cancelAnimationFrame(frame);
    frame = 0;
    stroke.reset();
  }
  sheet.addEventListener('close', () => {
    if (!sheet.open) cancel();
  });
  document.addEventListener('visibilitychange', () => {
    if (!sheet.open) return;
    if (document.hidden) cancel();
    else sync();
  });
  new ResizeObserver(request).observe(canvas);

  return (current, stop, kind, at) => {
    cancel();
    touched = false;
    plan = current;
    original = stop;
    draft = original
      ? { ...original }
      : { id: newID(), distanceMeters: at, kind, name: '', reminder: kinds[kind].reminder };
    get('composer-title').textContent = original
      ? '编辑补给 · 第 ' + numbered(plan.stops.indexOf(original) + 1) + ' 站'
      : '添加补给';
    setDistance(draft.distanceMeters);
    name.value = draft.name;
    reminder.value = draft.reminder;
    openSheet(sheet);
    sheet.scrollTop = 0;
    if (kind && draft.kind !== kind) choose(kind);
    else sync();
    equipment().then(request);
  };
}
