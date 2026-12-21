import { newID, samplePlan, validateDraft } from './plan.mjs';
import { validatePlan, roundedMeters } from './workout.mjs';
import { validateGel } from './gels.mjs';
import { validateRoute } from './routes.mjs';
import { validateTerrain } from './terrain.mjs';

import { libraryKey } from './storage.mjs';
export { libraryKey };
export function today(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function validateDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) throw new Error('请选择骑行日期。');
  const date = new Date(`${value}T12:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new Error('骑行日期无效。');
  return value;
}
function name(value) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 60) throw new Error('请填写 1 至 60 字的计划名称。');
  return value.trim();
}
function timestamp(value) {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) throw new Error('计划时间格式无效。');
  return value;
}
function entry(value) {
  return { name: name(value.name), rideDate: validateDate(value.rideDate), updatedAt: timestamp(value.updatedAt), plan: validateDraft(value.plan), ...(value.route ? { route: validateRoute(value.route) } : {}), ...(value.gel ? { gel: validateGel(value.gel) } : {}), ...(value.terrain ? { terrain: validateTerrain(value.terrain) } : {}) };
}
export function validateLibrary(value) {
  if (!value || value.version !== 1 || !Array.isArray(value.plans) || !Array.isArray(value.history)) throw new Error('本机计划库格式无法识别。');
  const plans = value.plans.map(entry), ids = new Set(plans.map(item => item.plan.id));
  const activePlanID = typeof value.activePlanID === 'string' ? value.activePlanID.toUpperCase() : value.activePlanID;
  if (ids.size !== plans.length || (plans.length ? !ids.has(activePlanID) : activePlanID !== null)) throw new Error('本机计划库索引无效。');
  const historyIDs = new Set();
  const history = value.history.map(item => {
    if (typeof item.id !== 'string' || !item.id || historyIDs.has(item.id) || !['download', 'share'].includes(item.method)) throw new Error('导出历史格式无效。');
    historyIDs.add(item.id); validatePlan(item.plan);
    return { id: item.id, name: name(item.name), rideDate: validateDate(item.rideDate), exportedAt: timestamp(item.exportedAt), method: item.method, plan: validateDraft(item.plan), ...(item.route ? { route: validateRoute(item.route) } : {}), ...(item.gel ? { gel: validateGel(item.gel) } : {}), ...(item.terrain ? { terrain: validateTerrain(item.terrain) } : {}) };
  });
  return { version: 1, activePlanID, plans, history };
}
export function activeEntry(library) { return library.plans.find(item => item.plan.id === library.activePlanID) ?? null; }
const sampleName = '骑行补给';
// Sample heights in metres, one per kilometre from 0 through 75.
const sampleHeights = [
  316, 318, 321, 327, 329, 325, 314, 299, 281, 267,
  259, 264, 276, 287, 313, 345, 372, 393, 411, 426,
  445, 470, 503, 543, 588, 635, 679, 711, 727, 708,
  652, 581, 504, 441, 403, 394, 402, 408, 400, 384,
  360, 332, 299, 265, 230, 201, 178, 171, 186, 233,
  307, 380, 419, 428, 412, 380, 336, 288, 240, 202,
  184, 205, 276, 348, 403, 427, 418, 391, 349, 298,
  244, 192, 162, 159, 181, 223,
];
function initial(date, now) {
  const plan = samplePlan();
  const terrain = { version: 1, source: 'simulation', distanceMeters: plan.totalDistanceMeters,
    points: sampleHeights.map((elevationMeters, km) => ({ distanceMeters: km * 1000, elevationMeters })) };
  return validateLibrary({ version: 1, activePlanID: plan.id, plans: [{ name: sampleName, rideDate: date, updatedAt: now, plan, terrain }], history: [] });
}
export function loadLibrary(storage, date = today(), now = new Date().toISOString()) {
  try {
    const raw = storage.getItem(libraryKey);
    if (raw !== null) {
      try { return { library: validateLibrary(JSON.parse(raw)), writable: true, needsSave: false, message: '' }; }
      catch { return { library: initial(date, now), writable: false, needsSave: false, message: '本机计划库无法读取，原内容未被覆盖。当前仅可查看和下载示例。' }; }
    }
    return { library: initial(date, now), writable: true, needsSave: true, message: '' };
  } catch {
    return { library: initial(date, now), writable: false, needsSave: false, message: '浏览器无法打开本机数据库。当前仅可查看和下载示例，请允许网站存储后重试。' };
  }
}
// Keep the plan list small. Each plan and export owns its own route or simulated
// profile. An unopened entry has no geometry in memory, but still owns its record.
export const trackKey = item => item.id ? 'export/' + item.id : 'plan/' + item.plan.id;
export function withoutTrack({ route, terrain, ...details }) { return details; }
export async function loadTrack(storage, item) {
  if (!item || item.route || item.terrain || !storage.sizes[trackKey(item)]) return item;
  const data = JSON.parse(await storage.read(trackKey(item)));
  if (!data?.route && !data?.terrain) throw new Error('本机路线无法读取，请重试。');
  if (data.route) item.route = validateRoute(data.route);
  if (data.terrain) item.terrain = validateTerrain(data.terrain);
  return item;
}

function trackData(item) {
  return item?.route || item?.terrain ? JSON.stringify({ route: item.route, terrain: item.terrain }) : null;
}
export async function storeLibrary(storage, library, previous, changes = {}) {
  const next = validateLibrary(library);
  const records = { ...changes, [libraryKey]: JSON.stringify({ ...next,
    plans: next.plans.map(withoutTrack), history: next.history.map(withoutTrack) }) };
  const before = new Map(previous && [...previous.plans, ...previous.history].map(item => [trackKey(item), item]));
  for (const item of [...next.plans, ...next.history]) {
    const key = trackKey(item), old = before.get(key);
    before.delete(key);
    // Export IDs identify immutable snapshots. Re-exporting only changes the index.
    if (item.id && old) continue;
    const data = trackData(item);
    if (data !== trackData(old) || (data && !storage.sizes[key])) records[key] = data;
  }
  for (const key of before.keys()) records[key] = null;
  await storage.write(records);
}
export function createPlan(library, details, now = new Date().toISOString()) {
  const plan = { id: newID(), totalDistanceMeters: details.totalDistanceMeters, stops: [] };
  return validateLibrary({ ...library, activePlanID: plan.id, plans: [...library.plans, { ...details, plan, updatedAt: now }] });
}
export function updatePlan(library, plan, now = new Date().toISOString()) {
  if (plan.id !== library.activePlanID) throw new Error('当前计划已切换，请重新打开编辑。');
  return validateLibrary({ ...library, plans: library.plans.map(item => item.plan.id === plan.id ? { ...item, plan, updatedAt: now } : item) });
}
export function updateDetails(library, id, details, now = new Date().toISOString()) {
  if (!library.plans.some(item => item.plan.id === id)) throw new Error('这份计划已不存在。');
  return validateLibrary({ ...library, plans: library.plans.map(item => item.plan.id === id ? { ...item, name: details.name, rideDate: details.rideDate, plan: { ...item.plan, totalDistanceMeters: details.totalDistanceMeters ?? item.plan.totalDistanceMeters }, updatedAt: now } : item) });
}
export function selectPlan(library, id) { return validateLibrary({ ...library, activePlanID: id }); }
export function setRoute(library, id, value, now = new Date().toISOString()) {
  if (id !== library.activePlanID) throw new Error('当前计划已切换，请重新选择路线。');
  const route = value ? validateRoute(value) : null;
  const totalDistanceMeters = route ? roundedMeters(route.distanceMeters) : activeEntry(library).plan.totalDistanceMeters;
  if (activeEntry(library).plan.stops.some(stop => stop.distanceMeters > totalDistanceMeters)) throw new Error('路线短于已有补给点。请先调整超出终点的补给，其他点不会自动移动。');
  return validateLibrary({ ...library, plans: library.plans.map(item => {
    if (item.plan.id !== id) return item;
    const rest = { ...item }; delete rest.route; delete rest.terrain;
    return { ...rest, ...(route ? { route } : {}), plan: { ...item.plan, totalDistanceMeters }, updatedAt: now };
  }) });
}
export function duplicatePlan(library, source, details, now = new Date().toISOString()) {
  const plan = { ...validateDraft(source.plan), id: newID(), totalDistanceMeters: details.totalDistanceMeters ?? source.plan.totalDistanceMeters, stops: source.plan.stops.map(stop => ({ ...stop, id: newID() })) };
  return validateLibrary({ ...library, activePlanID: plan.id, plans: [...library.plans, { ...details, plan, updatedAt: now, ...(source.route ? { route: source.route } : {}), ...(source.gel ? { gel: source.gel } : {}), ...(source.terrain ? { terrain: source.terrain } : {}) }] });
}
export function deletePlan(library, id) {
  const plans = library.plans.filter(item => item.plan.id !== id);
  return validateLibrary({ ...library, plans, activePlanID: library.activePlanID === id ? plans[0]?.plan.id ?? null : library.activePlanID });
}
export function restorePlan(library, removed) {
  return validateLibrary({ ...library, activePlanID: removed.plan.id, plans: [...library.plans, removed] });
}
export async function recordExport(library, snapshot, method, { storage, now = new Date().toISOString() } = {}) {
  // Compare summaries first. Read at most one matching track at a time, without
  // hydrating every previous version of this ride into the in-memory library.
  const signature = item => JSON.stringify([item.name, item.rideDate, item.plan, item.gel]);
  const details = signature(snapshot), data = trackData(snapshot);
  let previous;
  for (const item of library.history) {
    if (signature(item) !== details) continue;
    const key = trackKey(item);
    const saved = trackData(item) ?? (storage?.sizes[key] ? await storage.read(key) : null);
    if (data === saved) { previous = item; break; }
  }
  const item = { id: previous?.id ?? newID(), name: snapshot.name, rideDate: snapshot.rideDate, exportedAt: now, method, plan: snapshot.plan, ...(snapshot.route ? { route: snapshot.route } : {}), ...(snapshot.gel ? { gel: snapshot.gel } : {}), ...(snapshot.terrain ? { terrain: snapshot.terrain } : {}) };
  return validateLibrary({ ...library, history: [item, ...library.history.filter(old => old.id !== item.id)] });
}
