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
