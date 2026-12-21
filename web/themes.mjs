export const themeKey = 'kairos.web.theme.v1';
export const themes = [
  { id: 'trail', title: '沿途', caption: '骑行剪影与晨昏山林' },
  { id: 'rhythm', title: '节奏', caption: '流光刻度与立体等高线' },
  { id: 'journal', title: '路书', caption: '纸上路线与局部放大' },
  { id: 'pocket', title: '口袋补给', caption: '拨动包装选一站' },
  { id: 'precision', title: '精密刻度', caption: '用双速旋钮选里程' },
  { id: 'pit', title: '装车台', caption: '装水、封胶，整理骑行口袋' },
  { id: 'atlas', title: '云上沙盘', caption: '在沙盘和海拔剖面间选点' },
  { id: 'ride', title: '骑行预演', caption: '从车把上预演沿途提醒' },
  { id: 'score', title: '里程乐谱', caption: '用磁带回放补给节奏' },
];

export function loadTheme(storage) {
  try {
    const id = storage.getItem(themeKey);
    return themes.some(theme => theme.id === id) ? id : 'rhythm';
  } catch { return 'rhythm'; }
}

export async function storeTheme(storage, id) {
  if (!themes.some(theme => theme.id === id)) return '无法识别这个骑行视图。';
  try { await storage.setItem(themeKey, id); return ''; }
  catch { return '视图已切换，但未能保存到本机。'; }
}
