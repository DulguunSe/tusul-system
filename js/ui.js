/* Дахин ашиглагдах UI: мэдэгдэл, цонх, тэмдэглэгээ, даалгаврын мөр */
(function (App) {
  'use strict';
  const U = App.util;
  const S = App.store;
  const ui = (App.ui = {});

  /* ---------- Мэдэгдэл ---------- */
  ui.toast = (msg, type, action) => {
    const root = document.getElementById('toast-root');
    const el = document.createElement('div');
    el.className = `toast ${type === 'error' ? 'toast-error' : ''}`;
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.innerHTML = `<span>${U.esc(msg)}</span>`;
    if (action) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'toast-action';
      b.textContent = action.label;
      b.addEventListener('click', () => {
        action.fn();
        el.remove();
      });
      el.appendChild(b);
    }
    root.appendChild(el);
    setTimeout(() => el.remove(), type === 'error' ? 8000 : 5000);
  };

  /* ---------- Цонх (modal) ---------- */
  ui.modal = ({ title, body, actions = [], onOpen, onClose, wide }) => {
    const root = document.getElementById('modal-root');
    const prevFocus = document.activeElement;
    const wrap = document.createElement('div');
    wrap.className = 'modal-backdrop';
    wrap.innerHTML = `
      <div class="modal ${wide ? 'modal-wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div class="modal-head">
          <h2 id="modal-title">${U.esc(title)}</h2>
          <button type="button" class="icon-btn" data-close aria-label="Хаах" title="Хаах (Esc)">✕</button>
        </div>
        <div class="modal-body">${body}</div>
        ${
          actions.length
            ? `<div class="modal-foot">${actions
                .map((a, i) => `<button type="button" class="btn ${a.kind ? `btn-${a.kind}` : ''}" data-act="${i}">${U.esc(a.label)}</button>`)
                .join('')}</div>`
            : ''
        }
      </div>`;
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      wrap.remove();
      document.removeEventListener('keydown', onKey, true);
      if (prevFocus && prevFocus.focus && document.contains(prevFocus)) prevFocus.focus();
      if (onClose) onClose();
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      } else if (e.key === 'Tab') {
        const f = Array.from(wrap.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter(
          (x) => !x.disabled && x.offsetParent !== null
        );
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    wrap.addEventListener('mousedown', (e) => {
      if (e.target === wrap) close();
    });
    wrap.querySelector('[data-close]').addEventListener('click', close);
    wrap.querySelectorAll('[data-act]').forEach((b) =>
      b.addEventListener('click', () => {
        const a = actions[Number(b.dataset.act)];
        if (a.fn && a.fn(wrap.querySelector('.modal')) === false) return;
        close();
      })
    );
    document.addEventListener('keydown', onKey, true);
    root.appendChild(wrap);
    const modalEl = wrap.querySelector('.modal');
    if (onOpen) onOpen(modalEl, close);
    const auto = modalEl.querySelector('[autofocus]') || modalEl.querySelector('input, select, textarea') || modalEl.querySelector('.modal-foot .btn-primary, .modal-foot .btn-danger');
    if (auto) auto.focus();
    return close;
  };

  ui.confirm = ({ title, message, confirmLabel, danger }) =>
    new Promise((resolve) => {
      let answer = false;
      ui.modal({
        title,
        body: `<p>${U.esc(message)}</p>`,
        actions: [
          { label: 'Болих' },
          { label: confirmLabel, kind: danger ? 'danger' : 'primary', fn: () => (answer = true) },
        ],
        onClose: () => resolve(answer),
      });
    });

  /* ---------- Дүрс ---------- */
  const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  ui.icon = {
    edit: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>'),
    trash: svg('<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/>'),
    home: svg('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>'),
    folder: svg('<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5Z"/>'),
    check: svg('<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m8 12 3 3 5-6"/>'),
    gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    calendar: svg('<rect x="3" y="4.5" width="18" height="16.5" rx="2"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>'),
    alert: svg('<path d="M12 3 2 20h20Z"/><path d="M12 10v4M12 17.5v.01"/>'),
    clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    users: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M21.5 20a6.5 6.5 0 0 0-4-6"/>'),
    grid: svg('<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/>'),
    list: svg('<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>'),
    note: svg('<path d="M6 3h9l4 4v14H6Z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>'),
  };

  /* ---------- Аватар ---------- */
  const AV_COLORS = ['#5a3fc0', '#1b7a6e', '#b4541a', '#2563a8', '#9b2c6f', '#4d7c0f', '#7c4a1e'];
  ui.initials = (name) => {
    const clean = String(name || '').replace(/^[А-ЯӨҮЁA-Z]\.\s*/u, '').trim() || String(name || '?');
    const parts = clean.split(/\s+/).filter(Boolean);
    return (parts.length > 1 ? parts[0][0] + parts[1][0] : clean.slice(0, 2)).toUpperCase();
  };
  ui.avatar = (name, size) => {
    let h = 0;
    for (const ch of String(name || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const c = AV_COLORS[h % AV_COLORS.length];
    return `<span class="avatar${size ? ` avatar-${size}` : ''}" style="--av:${c}" title="${U.esc(name)}" aria-hidden="true">${U.esc(ui.initials(name))}</span>`;
  };
  ui.avatars = (members, max = 4) => {
    if (!members.length) return '<span class="muted small">Гишүүн бүртгээгүй</span>';
    const shown = members.slice(0, max).map((m) => ui.avatar(m.name)).join('');
    const more = members.length > max ? `<span class="avatar avatar-more">+${members.length - max}</span>` : '';
    return `<span class="avatar-stack" aria-label="${U.esc(members.map((m) => m.name).join(', '))}">${shown}${more}</span>`;
  };

  /** Үе шатын хэрчмэл шугам */
  ui.stageBar = (current) => {
    const st = S.stages();
    const idx = Math.min(Math.max(0, current || 0), st.length - 1);
    return `<div class="stage-bar" role="img" aria-label="Үе шат ${idx + 1}/${st.length}: ${U.esc(st[idx])}">${st
      .map((_, i) => `<span class="${i < idx ? 'seg-past' : i === idx ? 'seg-cur' : ''}"></span>`)
      .join('')}</div>`;
  };

  /* ---------- Тэмдэглэгээ ---------- */
  ui.healthBadge = (h) => {
    const cls = h.level === 2 ? 'bad' : h.level === 1 ? 'warn' : h.level === 0 && !h.fresh ? 'ok' : 'neutral';
    const title = h.reasons.length ? ` title="${U.esc(h.reasons.join(', '))}"` : '';
    return `<span class="badge badge-${cls}"${title}>${U.esc(h.label)}</span>`;
  };

  ui.statusBadge = (status) => {
    if (status === 'active') return '';
    return `<span class="badge badge-neutral">${U.esc(S.PROJECT_STATUS[status] || status)}</span>`;
  };

  ui.stageLabel = (i) => {
    const st = S.stages();
    const idx = Math.min(Math.max(0, i || 0), st.length - 1);
    return `${idx + 1}/${st.length} · ${st[idx]}`;
  };

  ui.stageCell = (i) => {
    const st = S.stages();
    const idx = Math.min(Math.max(0, i || 0), st.length - 1);
    return `<span class="stage-cell" title="${U.esc(ui.stageLabel(idx))}"><span class="stage-num">${idx + 1}</span><span class="clamp">${U.esc(st[idx])}</span></span>`;
  };

  ui.outcomeBadge = (o) => {
    const cls = { done: 'ok', partial: 'warn', missed: 'bad', cancelled: 'neutral', reopen: 'accent' }[o] || 'neutral';
    return `<span class="badge badge-${cls}">${U.esc(S.OUTCOMES[o] || o)}</span>`;
  };

  ui.pctBar = (ratio) => {
    if (ratio == null) return '<span class="muted">—</span>';
    const p = Math.round(ratio * 100);
    const cls = p >= 75 ? 'ok' : p >= 50 ? 'warn' : 'bad';
    return `<span class="pct"><span class="pct-bar"><span class="pct-fill pct-${cls}" style="width:${p}%"></span></span><span class="pct-num">${p}%</span></span>`;
  };

  ui.progressBar = (p) => {
    if (p == null || p === '') return '<span class="muted">—</span>';
    return `<span class="pct"><span class="pct-bar"><span class="pct-fill pct-accent" style="width:${Math.min(100, Math.max(0, p))}%"></span></span><span class="pct-num">${p}%</span></span>`;
  };

  ui.stepper = (current, clickable) => {
    const st = S.stages();
    return `<ol class="stepper" aria-label="Үе шат">${st
      .map((name, i) => {
        const state = i < current ? 'past' : i === current ? 'current' : 'future';
        const inner = `<span class="step-num">${i + 1}</span><span class="step-name">${U.esc(name)}</span>`;
        return `<li class="step step-${state}">${
          clickable
            ? `<button type="button" data-action="set-stage" data-stage="${i}" ${i === current ? 'aria-current="step"' : ''} title="Үе шатыг өөрчлөх">${inner}</button>`
            : `<span>${inner}</span>`
        }</li>`;
      })
      .join('')}</ol>`;
  };

  ui.empty = (title, text, actionsHtml) =>
    `<div class="empty"><h3>${U.esc(title)}</h3>${text ? `<p>${U.esc(text)}</p>` : ''}${actionsHtml ? `<div class="empty-actions">${actionsHtml}</div>` : ''}</div>`;

  /* ---------- Даалгаврын мөр ---------- */
  ui.taskRow = (t, opts = {}) => {
    const p = S.project(t.projectId);
    const st = S.taskStatus(t);
    const od = S.isOverdue(t);
    const hist = S.sortedHistory(t);
    const origin = S.taskOriginDate(t);
    const statusHtml =
      st === 'done'
        ? '<span class="badge badge-ok">Хийсэн</span>'
        : st === 'cancelled'
          ? '<span class="badge badge-neutral">Цуцалсан</span>'
          : od
            ? '<span class="badge badge-bad">Хоцорсон</span>'
            : '<span class="badge badge-accent">Нээлттэй</span>';
    const actions =
      st === 'open'
        ? `<button type="button" class="btn btn-sm" data-action="task-done" data-id="${t.id}">✓ Хийсэн</button>`
        : `<button type="button" class="btn btn-sm btn-ghost" data-action="task-reopen" data-id="${t.id}">Дахин нээх</button>`;
    return `
      <li class="task-row task-${st}${od ? ' task-overdue' : ''}">
        <div class="task-main">
          <div class="task-title">${U.esc(t.title)}</div>
          <div class="task-meta">
            ${statusHtml}
            ${opts.showProject && p ? `<a href="#/p/${p.id}/tasks" class="task-project">${U.esc(p.name)}</a>` : ''}
            <span>Хариуцагч: ${U.esc(S.assigneeName(p, t.assignee))}</span>
            ${t.due ? `<span class="${od ? 'text-bad' : ''}">Хугацаа: ${U.fmtDate(t.due)}${st === 'open' ? ` (${U.relDays(t.due)})` : ''}</span>` : ''}
            ${origin ? `<span class="muted">Өгсөн: ${U.fmtDate(origin)}</span>` : ''}
          </div>
          ${
            hist.length
              ? `<div class="task-history">${hist
                  .map(
                    (h) =>
                      `<span class="hist">${U.fmtShort(h.date)} ${ui.outcomeBadge(h.outcome)}${h.note ? ` <span class="muted">${U.esc(h.note)}</span>` : ''}</span>`
                  )
                  .join('')}</div>`
              : ''
          }
        </div>
        <div class="task-actions">
          ${actions}
          <button type="button" class="icon-btn" data-action="task-edit" data-id="${t.id}" aria-label="Даалгавар засах" title="Засах">${ui.icon.edit}</button>
        </div>
      </li>`;
  };

  /** Даалгаврын мөрийн товчнуудыг root дээр холбоно */
  ui.bindTaskActions = (root, rerender) => {
    root.addEventListener('click', (e) => {
      const el = e.target.closest('[data-action]');
      if (!el || !root.contains(el)) return;
      const id = el.dataset.id;
      const act = el.dataset.action;
      if (act === 'task-done') {
        const entry = S.markTask(id, 'done');
        rerender();
        ui.toast('Даалгаврыг хийсэн гэж тэмдэглэлээ.', null, {
          label: 'Буцаах',
          fn: () => {
            S.removeHistoryEntry(id, entry.id);
            rerender();
          },
        });
      } else if (act === 'task-reopen') {
        const entry = S.markTask(id, 'reopen');
        rerender();
        ui.toast('Даалгаврыг дахин нээлээ.', null, {
          label: 'Буцаах',
          fn: () => {
            S.removeHistoryEntry(id, entry.id);
            rerender();
          },
        });
      } else if (act === 'task-edit') {
        ui.taskDialog({ taskId: id, onDone: rerender });
      }
    });
  };

  ui.assigneeOptions = (p, selected) =>
    `<option value="team"${!selected || selected === 'team' ? ' selected' : ''}>Бүх баг</option>` +
    (p ? p.members : [])
      .map((m) => `<option value="${m.id}"${selected === m.id ? ' selected' : ''}>${U.esc(m.name)}</option>`)
      .join('');

  /** Даалгавар нэмэх/засах цонх */
  ui.taskDialog = ({ taskId, projectId, onDone }) => {
    const t = taskId ? S.task(taskId) : null;
    const p = S.project(t ? t.projectId : projectId);
    if (!p) return;
    const st = t ? S.taskStatus(t) : 'open';
    const body = `
      <form class="form-grid" data-task-form>
        <label class="field field-full"><span>Даалгавар</span>
          <input name="title" required value="${U.esc(t ? t.title : '')}" placeholder="Жишээ нь: Нүүр хуудасны wireframe зурах" autofocus></label>
        <label class="field"><span>Хариуцагч</span><select name="assignee">${ui.assigneeOptions(p, t && t.assignee)}</select></label>
        <label class="field"><span>Хугацаа</span><input type="date" name="due" value="${U.esc(t ? t.due : U.addDays(U.today(), Number(S.settings().meetingIntervalDays) || 7))}"></label>
        ${
          t
            ? `<div class="field field-full"><span>Төлөв</span><div class="inline-actions">
                ${st !== 'cancelled' ? '<button type="button" class="btn btn-sm" data-dlg="cancel">Цуцлах</button>' : ''}
                <button type="button" class="btn btn-sm btn-danger-ghost" data-dlg="delete">Устгах</button></div></div>`
            : ''
        }
      </form>`;
    const submit = (modal) => {
      const f = modal.querySelector('[data-task-form]');
      const F = (n) => f.elements.namedItem(n);
      const title = F('title').value.trim();
      if (!title) {
        F('title').focus();
        F('title').setAttribute('aria-invalid', 'true');
        return false;
      }
      const fields = { title, assignee: F('assignee').value, due: F('due').value };
      if (t) S.updateTask(t.id, fields);
      else S.addTask(Object.assign({ projectId: p.id }, fields));
      ui.toast(t ? 'Даалгавар шинэчлэгдлээ.' : 'Даалгавар нэмэгдлээ.');
      onDone && onDone();
      return true;
    };
    ui.modal({
      title: t ? 'Даалгавар засах' : 'Даалгавар нэмэх',
      body,
      actions: [{ label: 'Болих' }, { label: t ? 'Хадгалах' : 'Нэмэх', kind: 'primary', fn: submit }],
      onOpen: (modal, close) => {
        const f = modal.querySelector('[data-task-form]');
        f.addEventListener('submit', (e) => {
          e.preventDefault();
          if (submit(modal)) close();
        });
        const titleInput = f.elements.namedItem('title');
        titleInput.addEventListener('input', () => titleInput.removeAttribute('aria-invalid'));
        modal.querySelectorAll('[data-dlg]').forEach((b) =>
          b.addEventListener('click', async () => {
            if (b.dataset.dlg === 'cancel') {
              S.markTask(t.id, 'cancelled');
              close();
              ui.toast('Даалгаврыг цуцаллаа.');
              onDone && onDone();
            } else {
              close();
              const ok = await ui.confirm({
                title: 'Даалгавар устгах',
                message: `“${t.title}” даалгаврыг бүх түүхийн хамт устгах уу? Буцаах боломжгүй.`,
                confirmLabel: 'Даалгавар устгах',
                danger: true,
              });
              if (ok) {
                S.deleteTask(t.id);
                ui.toast('Даалгавар устгагдлаа.');
                onDone && onDone();
              }
            }
          })
        );
      },
    });
  };

  /** Аль төсөлд уулзалт тэмдэглэхийг сонгох */
  ui.pickProject = () => {
    const list = S.projects()
      .slice()
      .sort((a, b) => (a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1) || a.name.localeCompare(b.name, 'mn'));
    if (!list.length) {
      location.hash = '#/projects';
      ui.toast('Эхлээд төсөл нэмнэ үү.');
      return;
    }
    const body = `
      <label class="field"><span>Төсөл хайх</span><input type="search" data-pick-search placeholder="Төслийн нэр эсвэл сурагчийн нэр" autofocus></label>
      <ul class="pick-list" data-pick-list>${list
        .map((p) => {
          const st = S.projectStats(p);
          const names = p.members.map((m) => m.name).join(', ');
          return `<li data-q="${U.esc(U.norm(`${p.name} ${names}`))}"><a href="#/p/${p.id}/meeting/new" data-pick>
            <strong>${U.esc(p.name)}</strong>
            <span class="muted">${U.esc(names || 'Гишүүн бүртгээгүй')}${st.last ? ` · Сүүлд ${U.fmtDate(st.last.date)}` : ''}</span></a></li>`;
        })
        .join('')}</ul>`;
    ui.modal({
      title: 'Аль багтай уулзсан бэ?',
      body,
      onOpen: (modal, close) => {
        const input = modal.querySelector('[data-pick-search]');
        input.addEventListener('input', () => {
          const q = U.norm(input.value);
          modal.querySelectorAll('[data-pick-list] li').forEach((li) => {
            li.hidden = q && !li.dataset.q.includes(q);
          });
        });
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            const first = Array.from(modal.querySelectorAll('[data-pick-list] li')).find((li) => !li.hidden);
            if (first) {
              e.preventDefault();
              location.hash = first.querySelector('a').getAttribute('href');
              close();
            }
          }
        });
        modal.querySelectorAll('[data-pick]').forEach((a) => a.addEventListener('click', () => close()));
      },
    });
  };
})(window.App);
