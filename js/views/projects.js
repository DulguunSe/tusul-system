/* Төслийн жагсаалт ба төсөл нэмэх/засах */
(function (App) {
  'use strict';
  const U = App.util;
  const S = App.store;
  const ui = App.ui;
  App.views = App.views || {};

  const listState = { q: '', status: 'active', stage: 'all', sort: 'risk', view: (() => {
      try {
        return localStorage.getItem('tusul:view') || 'cards';
      } catch (_) {
        return 'cards';
      }
    })() };

  App.views.projects = (root, params) => {
    if (params.sort) listState.sort = params.sort;
    const all = S.projects();
    const stages = S.stages();

    if (!all.length) {
      root.innerHTML = `
        <div class="page-head"><h1>Төслүүд</h1></div>
        ${ui.empty(
          'Төсөл алга байна',
          'Google Form-ын хариултыг (.xlsx эсвэл .csv) оруулах эсвэл төслөө гараар нэмнэ үү.',
          `<a class="btn btn-primary" href="#/import">Excel-ээс оруулах</a><a class="btn" href="#/project/new">Төсөл нэмэх</a>`
        )}`;
      return;
    }

    root.innerHTML = `
      <div class="page-head">
        <div><h1>Төслүүд</h1><p class="muted">Нийт ${all.length} төсөл</p></div>
        <div class="page-actions">
          <a class="btn" href="#/import">Excel-ээс оруулах</a>
          <a class="btn btn-primary" href="#/project/new">+ Төсөл нэмэх</a>
        </div>
      </div>
      <div class="filters">
        <label class="field field-grow"><span class="sr-only">Хайх</span>
          <input type="search" data-f="q" placeholder="Төсөл, сурагчийн нэрээр хайх" value="${U.esc(listState.q)}"></label>
        <label class="field"><span class="sr-only">Төлөв</span><select data-f="status">
          <option value="all">Бүх төлөв</option>
          ${Object.entries(S.PROJECT_STATUS)
            .map(([k, v]) => `<option value="${k}"${listState.status === k ? ' selected' : ''}>${v}</option>`)
            .join('')}
        </select></label>
        <label class="field"><span class="sr-only">Үе шат</span><select data-f="stage">
          <option value="all">Бүх үе шат</option>
          ${stages.map((s, i) => `<option value="${i}"${String(listState.stage) === String(i) ? ' selected' : ''}>${i + 1}. ${U.esc(s)}</option>`).join('')}
        </select></label>
        <label class="field"><span class="sr-only">Эрэмбэ</span><select data-f="sort">
          <option value="risk"${listState.sort === 'risk' ? ' selected' : ''}>Эрсдэлээр</option>
          <option value="last"${listState.sort === 'last' ? ' selected' : ''}>Сүүлийн уулзалтаар</option>
          <option value="next"${listState.sort === 'next' ? ' selected' : ''}>Дараагийн уулзалтаар</option>
          <option value="name"${listState.sort === 'name' ? ' selected' : ''}>Нэрээр</option>
        </select></label>
        <div class="view-toggle" role="group" aria-label="Харагдац">
          <button type="button" class="icon-btn" data-view="cards" aria-pressed="${listState.view === 'cards'}" aria-label="Картаар" title="Картаар">${ui.icon.grid}</button>
          <button type="button" class="icon-btn" data-view="table" aria-pressed="${listState.view === 'table'}" aria-label="Хүснэгтээр" title="Хүснэгтээр">${ui.icon.list}</button>
        </div>
      </div>
      <div data-list></div>`;

    const listEl = root.querySelector('[data-list]');

    const renderList = () => {
      const q = U.norm(listState.q);
      const rows = all
        .map((p) => ({ p, st: S.projectStats(p) }))
        .filter(({ p }) => listState.status === 'all' || p.status === listState.status)
        .filter(({ p }) => listState.stage === 'all' || String(p.stage) === String(listState.stage))
        .filter(({ p }) => !q || U.norm(`${p.name} ${p.members.map((m) => m.name).join(' ')} ${p.info.cls || ''}`).includes(q));
      const sorters = {
        risk: (a, b) => b.st.health.level - a.st.health.level || (b.st.daysSince ?? 9999) - (a.st.daysSince ?? 9999),
        last: (a, b) => ((b.st.last && b.st.last.date) || '').localeCompare((a.st.last && a.st.last.date) || ''),
        next: (a, b) => (a.st.next || '9999').localeCompare(b.st.next || '9999'),
        name: (a, b) => a.p.name.localeCompare(b.p.name, 'mn'),
      };
      rows.sort(sorters[listState.sort] || sorters.risk);

      if (!rows.length) {
        listEl.innerHTML = ui.empty('Шүүлтүүрт тохирох төсөл алга', 'Хайлт эсвэл шүүлтүүрээ өөрчилнө үү.', '<button type="button" class="btn" data-action="clear-filters">Шүүлтүүр арилгах</button>');
        return;
      }
      if (listState.view === 'cards') {
        listEl.innerHTML = `<div class="pgrid">${rows
          .map(({ p, st }) => {
            const tone = p.status !== 'active' ? 'neutral' : st.health.level === 2 ? 'bad' : st.health.level === 1 ? 'warn' : st.health.fresh ? 'neutral' : 'ok';
            return `<a class="pcard pcard-${tone}" href="#/p/${p.id}">
              <div class="pcard-top">
                ${p.status === 'active' ? ui.healthBadge(st.health) : ui.statusBadge(p.status)}
                ${p.info.cls ? `<span class="muted small">${U.esc(p.info.cls)}</span>` : ''}
              </div>
              <h3 class="pcard-title">${U.esc(p.name)}</h3>
              <div class="pcard-members">${ui.avatars(p.members)}</div>
              <div class="pcard-stage">${ui.stageBar(p.stage)}<span class="small muted">${U.esc(ui.stageLabel(p.stage))}</span></div>
              <dl class="pcard-facts">
                <div><dt>Сүүлд</dt><dd>${st.last ? U.relDays(st.last.date) : '—'}</dd></div>
                <div><dt>Дараагийн</dt><dd class="${st.nextMissed ? 'text-bad' : ''}">${st.next ? U.fmtShort(st.next) : '—'}</dd></div>
                <div><dt>Даалгавар</dt><dd>${st.open}${st.overdue ? ` <span class="text-bad">(${st.overdue}!)</span>` : ''}</dd></div>
                <div><dt>Гүйцэтгэл</dt><dd>${st.completion == null ? '—' : `${Math.round(st.completion * 100)}%`}</dd></div>
              </dl>
            </a>`;
          })
          .join('')}</div>`;
        return;
      }
      listEl.innerHTML = `
        <div class="table-wrap"><table class="table">
          <thead><tr>
            <th>Төсөл</th><th class="hide-sm">Үе шат</th><th>Сүүлийн уулзалт</th><th class="hide-sm">Дараагийн</th>
            <th>Даалгавар</th><th class="hide-sm">Гүйцэтгэл</th><th>Байдал</th>
          </tr></thead>
          <tbody>${rows
            .map(({ p, st }) => {
              const names = p.members.map((m) => m.name).join(', ');
              return `<tr data-href="#/p/${p.id}">
                <td><a href="#/p/${p.id}" class="row-title">${U.esc(p.name)}</a>
                  <div class="muted small">${U.esc(names || 'Гишүүн бүртгээгүй')}${p.info.cls ? ` · ${U.esc(p.info.cls)}` : ''}</div></td>
                <td class="hide-sm small">${ui.stageCell(p.stage)}</td>
                <td>${st.last ? `${U.fmtDate(st.last.date)}<div class="muted small">${U.relDays(st.last.date)}</div>` : '<span class="muted">—</span>'}</td>
                <td class="hide-sm ${st.nextMissed ? 'text-bad' : ''}">${st.next ? U.fmtDate(st.next) : '<span class="muted">—</span>'}</td>
                <td class="nowrap">${st.open} нээлттэй${st.overdue ? `<div class="text-bad small">${st.overdue} хоцорсон</div>` : ''}</td>
                <td class="hide-sm">${ui.pctBar(st.completion)}</td>
                <td>${p.status === 'active' ? ui.healthBadge(st.health) : ui.statusBadge(p.status)}</td>
              </tr>`;
            })
            .join('')}</tbody>
        </table></div>
        <p class="muted small">“Гүйцэтгэл” = хугацаа нь болсон эсвэл шалгасан даалгавраас хийгдсэн нь хэдэн хувь вэ.</p>`;
    };
    renderList();

    root.addEventListener('input', (e) => {
      const f = e.target.dataset.f;
      if (!f) return;
      listState[f] = e.target.value;
      renderList();
    });
    root.addEventListener('click', (e) => {
      const vb = e.target.closest('[data-view]');
      if (vb) {
        listState.view = vb.dataset.view;
        try {
          localStorage.setItem('tusul:view', listState.view);
        } catch (_) {
          /* ignore */
        }
        root.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b === vb)));
        renderList();
        return;
      }
      if (e.target.closest('[data-action="clear-filters"]')) {
        Object.assign(listState, { q: '', status: 'all', stage: 'all' });
        App.rerender();
        return;
      }
      const tr = e.target.closest('tr[data-href]');
      if (tr && !e.target.closest('a')) location.hash = tr.dataset.href;
    });
  };

  /* ---------- Төсөл нэмэх / засах ---------- */
  const ROLE_SUGGESTIONS = ['Багийн ахлагч', 'Хөгжүүлэгч', 'Дизайнер', 'Судлаач', 'Тестер', 'Танилцуулагч'];

  App.views.projectEdit = (root, params) => {
    const existing = params.id ? S.project(params.id) : null;
    if (params.id && !existing) {
      root.innerHTML = ui.empty('Төсөл олдсонгүй', 'Устгагдсан эсвэл буруу холбоос байна.', '<a class="btn" href="#/projects">Төслүүд рүү буцах</a>');
      return;
    }
    const p = existing || { name: '', status: 'active', stage: 0, members: [], info: {}, links: '', notes: '' };
    let members = p.members.map((m) => Object.assign({}, m));
    if (!members.length) members.push({ id: U.uid(), name: '', cls: p.info.cls || '', role: '' });
    const stages = S.stages();

    const infoField = (f) => {
      const v = U.esc(p.info[f.key] || '');
      return f.long
        ? `<label class="field field-full"><span>${U.esc(f.label)}</span><textarea name="info.${f.key}" rows="3">${v}</textarea></label>`
        : `<label class="field"><span>${U.esc(f.label)}</span><input name="info.${f.key}" value="${v}"></label>`;
    };
    const editableInfo = S.INFO_FIELDS.filter((f) => !['submittedAt', 'studentsRaw', 'fileLink'].includes(f.key));

    root.innerHTML = `
      <a class="back" href="${existing ? `#/p/${p.id}` : '#/projects'}">← ${existing ? U.esc(p.name) : 'Төслүүд'}</a>
      <div class="page-head"><h1>${existing ? 'Төсөл засах' : 'Шинэ төсөл'}</h1></div>
      <form class="stack" data-form novalidate>
        <section class="card card-pad">
          <h2>Үндсэн мэдээлэл</h2>
          <div class="form-grid">
            <label class="field field-full"><span>Төслийн нэр</span>
              <input name="name" required value="${U.esc(p.name)}" placeholder="Жишээ нь: Цайны газрын захиалгын апп" autofocus>
              <small class="field-error" data-err="name" hidden>Төслийн нэрийг бичнэ үү.</small></label>
            <label class="field"><span>Төлөв</span><select name="status">${Object.entries(S.PROJECT_STATUS)
              .map(([k, v]) => `<option value="${k}"${p.status === k ? ' selected' : ''}>${v}</option>`)
              .join('')}</select></label>
            <label class="field"><span>Одоогийн үе шат</span><select name="stage">${stages
              .map((s, i) => `<option value="${i}"${p.stage === i ? ' selected' : ''}>${i + 1}. ${U.esc(s)}</option>`)
              .join('')}</select></label>
            <label class="field"><span>Анги</span><input name="info.cls" value="${U.esc(p.info.cls || '')}" placeholder="Жишээ нь: 12-р анги"></label>
          </div>
        </section>

        <section class="card card-pad" id="members">
          <h2>Багийн гишүүд</h2>
          <p class="muted small">Ирц болон даалгаврын хариуцагчийг эндээс сонгоно.</p>
          <datalist id="role-list">${ROLE_SUGGESTIONS.map((r) => `<option value="${r}">`).join('')}</datalist>
          <div data-members></div>
          <button type="button" class="btn btn-sm" data-action="add-member">+ Гишүүн нэмэх</button>
        </section>

        <section class="card card-pad">
          <h2>Төслийн санаа</h2>
          <div class="form-grid">${editableInfo.filter((f) => f.key !== 'cls').map(infoField).join('')}</div>
        </section>

        <section class="card card-pad">
          <h2>Холбоос ба тэмдэглэл</h2>
          <div class="form-grid">
            <label class="field field-full"><span>Холбоосууд</span>
              <textarea name="links" rows="3" placeholder="GitHub, Figma, демо хаяг... мөр бүрт нэг">${U.esc(p.links || '')}</textarea></label>
            <label class="field field-full"><span>Ерөнхий тэмдэглэл</span>
              <textarea name="notes" rows="3" placeholder="Багийн онцлог, анхаарах зүйл">${U.esc(p.notes || '')}</textarea></label>
          </div>
        </section>

        <div class="form-actions">
          ${existing ? '<button type="button" class="btn btn-danger-ghost" data-action="delete">Төсөл устгах</button>' : ''}
          <span class="spacer"></span>
          <a class="btn" href="${existing ? `#/p/${p.id}` : '#/projects'}">Болих</a>
          <button type="submit" class="btn btn-primary">${existing ? 'Өөрчлөлт хадгалах' : 'Төсөл нэмэх'}</button>
        </div>
      </form>`;

    const membersEl = root.querySelector('[data-members]');
    const renderMembers = () => {
      membersEl.innerHTML = members
        .map(
          (m, i) => `
        <div class="member-row" data-i="${i}">
          <label class="field"><span class="${i ? 'sr-only' : ''}">Нэр</span><input data-m="name" value="${U.esc(m.name)}" placeholder="Сурагчийн нэр"></label>
          <label class="field field-sm"><span class="${i ? 'sr-only' : ''}">Анги</span><input data-m="cls" value="${U.esc(m.cls || '')}" placeholder="12-1"></label>
          <label class="field"><span class="${i ? 'sr-only' : ''}">Үүрэг</span><input data-m="role" list="role-list" value="${U.esc(m.role || '')}" placeholder="Хөгжүүлэгч"></label>
          <button type="button" class="icon-btn" data-action="remove-member" data-i="${i}" aria-label="${U.esc(m.name || 'Гишүүн')} хасах" title="Хасах">✕</button>
        </div>`
        )
        .join('');
    };
    renderMembers();

    membersEl.addEventListener('input', (e) => {
      const row = e.target.closest('[data-i]');
      if (row && e.target.dataset.m) members[Number(row.dataset.i)][e.target.dataset.m] = e.target.value;
    });

    const form = root.querySelector('[data-form]');
    const F = (n) => form.elements.namedItem(n);
    F('name').addEventListener('input', () => {
      F('name').removeAttribute('aria-invalid');
      root.querySelector('[data-err="name"]').hidden = true;
    });

    root.addEventListener('click', async (e) => {
      const el = e.target.closest('[data-action]');
      if (!el) return;
      if (el.dataset.action === 'add-member') {
        members.push({ id: U.uid(), name: '', cls: F('info.cls').value, role: '' });
        renderMembers();
        membersEl.querySelector('.member-row:last-child input').focus();
      } else if (el.dataset.action === 'remove-member') {
        members.splice(Number(el.dataset.i), 1);
        renderMembers();
      } else if (el.dataset.action === 'delete') {
        const st = S.projectStats(existing);
        const ok = await ui.confirm({
          title: 'Төсөл устгах',
          message: `“${existing.name}” төслийг ${st.count} уулзалт, ${S.tasksOf(existing.id).length} даалгаврын хамт устгах уу? Буцаах боломжгүй.`,
          confirmLabel: 'Төсөл устгах',
          danger: true,
        });
        if (ok) {
          S.deleteProject(existing.id);
          ui.toast('Төсөл устгагдлаа.');
          location.hash = '#/projects';
        }
      }
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = F('name').value.trim();
      if (!name) {
        F('name').setAttribute('aria-invalid', 'true');
        root.querySelector('[data-err="name"]').hidden = false;
        F('name').focus();
        return;
      }
      const info = Object.assign({}, p.info);
      form.querySelectorAll('[name^="info."]').forEach((inp) => {
        info[inp.name.slice(5)] = inp.value.trim();
      });
      const patch = {
        name,
        status: F('status').value,
        stage: Number(F('stage').value),
        members: members.filter((m) => m.name.trim()).map((m) => ({ id: m.id, name: m.name.trim(), cls: (m.cls || '').trim(), role: (m.role || '').trim() })),
        info,
        links: F('links').value.trim(),
        notes: F('notes').value.trim(),
      };
      if (existing) {
        S.updateProject(existing.id, patch);
        ui.toast('Төсөл хадгалагдлаа.');
        location.hash = `#/p/${existing.id}`;
      } else {
        const np = S.addProject(patch);
        ui.toast('Төсөл нэмэгдлээ.');
        location.hash = `#/p/${np.id}`;
      }
    });
  };
})(window.App);
