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

  /** Хажуугийн цэсний тоо, нөөцийн төлөв */
  function updateChrome() {
    const S = App.store;
    const U = App.util;
    const active = S.projects().filter((p) => p.status === 'active');
    const activeIds = new Set(active.map((p) => p.id));
    const overdue = S.data.tasks.filter((t) => activeIds.has(t.projectId) && S.isOverdue(t)).length;
    document.querySelectorAll('[data-count="projects"]').forEach((el) => {
      el.textContent = active.length || '';
    });
    document.querySelectorAll('[data-count="overdue"]').forEach((el) => {
      el.textContent = overdue || '';
      el.title = overdue ? `${overdue} хоцорсон даалгавар` : '';
    });
    const foot = document.querySelector('[data-backup-status]');
    const C = App.cloud;
    const cloudOn = C.enabled && C.signedIn();
    if (foot) {
      if (cloudOn) {
        foot.innerHTML = App.account.footHtml();
      } else {
        const last = S.settings().lastBackupAt;
        const age = last ? U.diffDays(U.today(), last.slice(0, 10)) : null;
        const warn = S.data.meetings.length > 0 && (age === null || age >= 7);
        foot.innerHTML = `
          <div class="backup-line ${warn ? 'backup-warn' : ''}">
            <span class="dot"></span>
            <span>${last ? `Нөөцөлсөн: ${U.relDays(last.slice(0, 10))}` : 'Нөөц татаагүй'}</span>
          </div>
          <button type="button" class="link-btn" data-global="backup">Нөөц татах</button>
          <p>Тэмдэглэл зөвхөн энэ хөтөч дээр хадгалагдана.</p>
          ${C.enabled ? '<button type="button" class="btn btn-sm btn-block side-login" data-global="login">Нэвтрэх</button>' : ''}`;
      }
    }
    const pill = document.querySelector('[data-sync-pill]');
    if (pill) {
      const info = cloudOn ? App.account.statusInfo() : null;
      pill.hidden = !info;
      if (info) {
        pill.className = `sync-pill sync-${info.tone}`;
        pill.innerHTML = `<span class="dot"></span><span>${U.esc(info.short)}</span>`;
        pill.title = info.label;
      }
    }
  }
  App.updateChrome = updateChrome;

  function decorateIcons() {
    document.querySelectorAll('[data-icon]').forEach((el) => {
      if (el.querySelector(':scope > svg')) return;
      const icon = App.ui.icon[el.dataset.icon];
      if (icon) el.insertAdjacentHTML('afterbegin', icon);
    });
  }

  let lastGate = null;

  function render() {
    const { path, query, anchor } = parseHash();
    const app = document.getElementById('app');
    const gate = App.cloud.gate();
    lastGate = gate;
    document.body.classList.toggle('auth-gate', !!gate);
    if (gate) {
      const root = document.createElement('div');
      root.className = 'view';
      app.replaceChildren(root);
      App.account.renderGate(root, gate);
      return;
    }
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
    updateChrome();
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
  App.cloud.onStatus(() => {
    if (App.cloud.gate() !== lastGate) render();
    else if (!lastGate) updateChrome();
  });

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
    decorateIcons();
    document.addEventListener('click', (e) => {
      const g = e.target.closest('[data-global]');
      if (!g) return;
      if (g.dataset.global === 'new-meeting') {
        // Төслийн хуудсан дээр байвал шууд тэр төслийн уулзалт руу
        const m = /^\/p\/([^/]+)/.exec(parseHash().path);
        if (m && App.store.project(m[1])) location.hash = `#/p/${m[1]}/meeting/new`;
        else App.ui.pickProject();
      } else if (g.dataset.global === 'backup') {
        App.backupNow();
      } else if (g.dataset.global === 'login') {
        App.account.openLogin();
      } else if (g.dataset.global === 'sync') {
        App.cloud.syncNow();
      }
    });
    render();
    App.cloud.start();
  });
})(window.App);
