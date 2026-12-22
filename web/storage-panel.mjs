import { byteSize, fileKey, limit, tilePrefix, totalBytes, warning } from './storage.mjs';
import { trackKey, withoutTrack } from './library.mjs';
import { transferKey } from './generation.mjs';
import { visitSheet } from './sheets.mjs';

function size(bytes) {
  if (bytes < 1000) return bytes + ' B';
  if (bytes < 1_000_000) return (bytes / 1000).toFixed(1) + ' KB';
  return (Math.floor(bytes / 100_000) / 10).toFixed(1) + ' MB';
}

export function setupStoragePanel({ storage, current, openSheet, remove, protectedIDs }) {
  const $ = id => document.getElementById(id), dialog = $('storage-dialog');
  const descriptions = {
    history: '仅移除本机导出记录，保留计划和已导入手表的训练。',
    plans: '删除计划会一并移除其路线和补给，独立的导出历史仍保留。',
    drafts: '地形可重新下载。清理计算器草稿后，刷新将无法恢复这些草稿。',
  };
  let group, groups, selected, retry;
  const used = () => totalBytes(storage.sizes);
  function summary() {
    const bytes = used();
    $('storage-usage').textContent = storage.available ? size(bytes) + ' / 200 MB' : '存储不可用';
    $('space-used').textContent = size(bytes);
    $('space-meter').value = bytes;
    $('storage-entry').disabled = !storage.available;
    $('storage-warning').hidden = bytes < warning;
    $('storage-warning').textContent = bytes >= limit ? '已达到 200 MB 上限，请清理本机数据。' : '已用至少 80%，建议清理不再需要的记录。';
  }
  function list() {
    const items = $('space-items');
    selected = new Set();
    items.replaceChildren();
    for (const tab of $('space-groups').children) {
      const type = tab.dataset.space;
      tab.setAttribute('aria-pressed', String(group === type));
      tab.querySelector('small').textContent = size(groups[type].reduce((sum, entry) => sum + entry.bytes, 0));
    }
    $('space-description').textContent = descriptions[group];
    for (const entry of groups[group]) {
      const row = document.createElement('label'), box = document.createElement('input');
      const title = document.createElement('span'), name = document.createElement('strong'), detail = document.createElement('small');
      box.type = 'checkbox'; box.disabled = entry.locked;
      name.textContent = entry.title; detail.textContent = entry.detail;
      title.append(name, detail); row.append(box, title, size(entry.bytes)); items.append(row);
      box.onchange = () => {
        if (box.checked) selected.add(entry.key); else selected.delete(entry.key);
        selection();
      };
    }
    if (!items.childElementCount) items.textContent = '暂无可清理的记录';
    items.scrollTop = 0;
    selection();
  }
  function selection() {
    $('space-items').inert = false;
    $('space-confirm').hidden = true;
    $('space-clear').hidden = false;
    $('space-clear').disabled = !selected.size;
    $('space-clear').textContent = selected.size ? `清理所选 · ${selected.size} 项` : '请选择要清理的内容';
  }
  function manage() {
    $('space-title').textContent = '管理本机存储';
    $('space-manager').hidden = false;
    $('space-manage').hidden = true;
    const library = current(), locked = protectedIDs();
    const row = item => {
      const key = trackKey(item), editing = locked.has(item.plan.id) && !item.id;
      const state = editing ? ' · 编辑中，暂不可删' : !item.id && item.plan.id === library.activePlanID ? ' · 当前计划' : '';
      const exported = item.id ? ' · ' + new Date(item.exportedAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + (item.method === 'download' ? ' 下载' : ' 分享') : '';
      return { key, title: item.name, locked: editing,
        detail: `${item.rideDate} · ${(item.plan.totalDistanceMeters / 1000).toFixed(1)} km${state}${exported}`,
        bytes: byteSize('', JSON.stringify(withoutTrack(item))) + (storage.sizes[key] ?? 0) };
    };
    const drafts = Object.entries(storage.sizes).filter(([key]) => key.startsWith('draft/') || key === transferKey || key === fileKey)
      .map(([key, bytes], i) => ({ key, bytes, title: key === fileKey ? '临时训练文件' : `计算器草稿 ${i + 1}`, detail: '仅保存在本机' }));
    const tiles = Object.keys(storage.sizes).filter(key => key.startsWith(tilePrefix));
    if (tiles.length) drafts.push({ key: tilePrefix, title: '沙盘地形缓存', detail: '不影响计划和路书',
      bytes: tiles.reduce((sum, key) => sum + storage.sizes[key], 0) });
    groups = { history: library.history.map(row), plans: library.plans.map(row), drafts };
    for (const rows of Object.values(groups)) rows.sort((a, b) => b.bytes - a.bytes);
    group = group ?? Object.keys(groups).find(key => groups[key].length) ?? 'plans';
    list();
  }
  function open(blocked, error) {
    if (dialog.open) return;
    summary(); group = null; retry = blocked && !!error;
    $('space-notice').textContent = blocked ? error?.message ?? '已达到 200 MB 上限。清理后可继续保存。' : '';
    $('space-title').textContent = error?.browser ? '浏览器空间不足' : used() >= limit ? '本机存储已满' : '本机存储空间不足';
    $('space-done').hidden = true;
    $('space-manager').hidden = blocked;
    $('space-manage').hidden = !blocked;
    if (!blocked) manage();
    openSheet(dialog); dialog.scrollTop = 0;
  }
  storage.onFull = error => open(true, error);
  const help = $('help-dialog');
  $('storage-entry').onclick = () => visitSheet(help, () => new Promise(resolve => {
    dialog.addEventListener('close', resolve, { once: true });
    open(false);
  }), () => openSheet(help));
  $('space-manage').onclick = manage;
  $('space-done').onclick = () => dialog.close();
  for (const tab of $('space-groups').children) tab.onclick = () => { group = tab.dataset.space; list(); };
  $('space-clear').onclick = () => {
    $('space-items').inert = true;
    $('space-clear').hidden = true;
    $('space-confirm').hidden = false;
    $('space-question').textContent = `确定删除所选 ${selected.size} 项？删除后无法撤销。`;
    $('space-cancel').focus();
  };
  $('space-cancel').onclick = selection;
  $('space-delete').onclick = async () => {
    if (!selected.size || $('space-confirm').hidden) return;
    const before = used();
    $('space-manager').inert = true;
    try {
      const keys = new Set(selected);
      if (keys.delete(tilePrefix)) {
        for (const key of Object.keys(storage.sizes)) if (key.startsWith(tilePrefix)) keys.add(key);
      }
      await remove(group, keys);
      summary(); manage();
      $('space-notice').textContent = '已释放 ' + size(before - used()) + '。';
      $('space-done').hidden = !retry;
    } catch (error) { $('space-notice').textContent = error.message; selection(); }
    finally { $('space-manager').inert = false; dialog.scrollTop = 0; }
  };
  if (location.hash === '#storage') open(false);
  return { summary };
}
