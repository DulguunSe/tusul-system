/* Чиглүүлэгч (hash router) ба эхлүүлэх */
(function (App) {
  'use strict';
  const V = App.views;

  const routes = [
    [/^\/?$/, () => ['dashboard', V.dashboard, {}]],
    [/^\/projects$/, (m, q) => ['projects', V.projects, { sort: q.get('sort') }]],
    [/^\/project\/new$/, () => ['projects', V.projectEdit, {}]],
    [/^\/import$/, () => ['projects', V.import, {}]],
    [/^\/p\/([^/]+)\/edit$/, (m) => ['projects', V.projectEdit, { id: m[1] }]],
    [/^\/p\/([^/]+)\/report$/, (m) => ['projects', V.report, { id: m[1] }]],
    [/^\/p\/([^/]+)\/meeting\/new$/, (m) => ['projects', V.meeting, { id: m[1] }]],
    [/^\/p\/([^/]+)\/meeting\/([^/]+)$/, (m) => ['projects', V.meeting, { id: m[1], mid: m[2] }]],
    [/^\/p\/([^/]+)(?:\/(meetings|tasks|members|info))?$/, (m) => ['projects', V.project, { id: m[1], tab: m[2] }]],
    [/^\/tasks$/, (m, q) => ['tasks', V.tasks, { f: q.get('f') }]],
    [/^\/settings$/, () => ['settings', V.settings, {}]],
  ];

  function parseHash() {
    const raw = decodeURIComponent(location.hash.replace(/^#/, ''));
    const [pathAndQuery, anchor] = raw.split('#');
    const [path, query] = (pathAndQuery || '/').split('?');
    return { path: path || '/', query: new URLSearchParams(query || ''), anchor };
  }

  let lastPath = null;

  function render() {
    const { path, query, anchor } = parseHash();
    const app = document.getElementById('app');
    let match = null;
    for (const [re, fn] of routes) {
      const m = re.exec(path);
      if (m) {
        match = fn(m, query);
        break;
      }
    }
    const root = document.createElement('div');
    root.className = 'view';
    app.replaceChildren(root);
    if (!match) {
      root.innerHTML = App.ui.empty('Хуудас олдсонгүй', '', '<a class="btn" href="#/">Хянах самбар руу очих</a>');
      return;
    }
    const [section, view, params] = match;
    document.querySelectorAll('[data-nav]').forEach((a) => {
      if (a.dataset.nav === section) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    try {
      view(root, params);
    } catch (e) {
      console.error(e);
      root.innerHTML = App.ui.empty('Алдаа гарлаа', `Хуудсыг харуулж чадсангүй: ${e.message}`, '<a class="btn" href="#/">Хянах самбар руу очих</a>');
    }
    const pathChanged = path !== lastPath;
    lastPath = path;
    if (anchor) {
      const el = document.getElementById(anchor);
      if (el) {
        el.scrollIntoView({ block: 'start' });
        el.classList.add('flash');
        setTimeout(() => el.classList.remove('flash'), 1600);
      }
    } else if (pathChanged) {
      window.scrollTo(0, 0);
    }
  }

  /** Одоогийн хуудсыг гүйлгэлтийн байрлалаа алдалгүй дахин зурна */
  App.rerender = () => {
    const y = window.scrollY;
    const { path, query } = parseHash();
    const keepHash = `#${path}${query.toString() ? `?${query}` : ''}`;
    if (location.hash !== keepHash && parseHash().anchor) {
      history.replaceState(null, '', keepHash);
    }
    render();
    window.scrollTo(0, y);
  };

  window.addEventListener('hashchange', render);
  App.store.onChange(() => App.rerender());

  document.addEventListener('DOMContentLoaded', () => {
    if (App.storageUnavailable) {
      App.ui.toast('Хөтөч өгөгдөл хадгалахыг хориглосон байна (хувийн цонх?). Тэмдэглэл хадгалагдахгүй.', 'error');
    }
    if (App.loadError) {
      App.ui.toast('Хадгалсан өгөгдлийг уншиж чадсангүй. Нөөцөөс сэргээнэ үү.', 'error');
    }
    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().catch(() => {});
    }
    render();
  });
})(window.App);
