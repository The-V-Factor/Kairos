// Runs after the stylesheets and before either page's body can be painted.
(() => {
  const root = document.documentElement;
  const url = new URL(location.href);
  if (/\/calculator(?:\.html)?\/?$/.test(url.pathname)) root.dataset.page = 'calculator';
  if (url.searchParams.get('generate') === 'preview') root.dataset.loadingPreview = '';
  root.dataset.loadingStorage = '';
  root.dataset.theme = 'rhythm';
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--canvas').trim();
})();
