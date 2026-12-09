/* Төслийн дэлгэрэнгүй: уулзалтын түүх, даалгавар, гишүүд, мэдээлэл, тайлан */
(function (App) {
  'use strict';
  const U = App.util;
  const S = App.store;
  const ui = App.ui;
  App.views = App.views || {};

  const TABS = [
    ['meetings', 'Уулзалтууд'],
    ['tasks', 'Даалгавар'],
    ['members', 'Гишүүд'],
    ['info', 'Төслийн санаа'],
  ];
  const taskFilter = { value: 'open' };

  function attendanceText(p, m) {
    const ids = Object.keys(m.attendance || {});
    if (!ids.length) return '';
    const present = ids.filter((id) => m.attendance[id]).length;
    const absent = ids
      .filter((id) => !m.attendance[id])
      .map((id) => (p.members.find((x) => x.id === id) || {}).name)
      .filter(Boolean);
    return `${present}/${ids.length} ирсэн${absent.length ? ` · Тасалсан: ${absent.join(', ')}` : ''}`;
  }

  function scoreTotal(m) {
    if (!m.scores) return null;
    const vals = S.CRITERIA.map((c) => m.scores[c.key]).filter((v) => typeof v === 'number');
    return vals.length ? vals.reduce((a, b) => a + b, 0) : null;
  }

  function meetingCard(p, m, idx, readonly) {
    const reviewed = S.data.tasks
      .map((t) => ({ t, h: t.history.find((h) => h.meetingId === m.id) }))
      .filter((x) => x.h);
    const given = S.data.tasks.filter((t) => t.meetingId === m.id);
    const total = scoreTotal(m);
    const stages = S.stages();
    const block = (title, text) => (text ? `<div class="m-block"><h4>${title}</h4><div class="prose">${U.linkify(text)}</div></div>` : '');
    return `
      <article class="card meeting-card" id="m-${m.id}">
        <header class="meeting-head">
          <div>
            <h3>${U.fmtDateLong(m.date)}${m.time ? ` · ${U.esc(m.time)}` : ''}</h3>
            <div class="meta-line">
              <span class="badge badge-neutral">${idx + 1}-р уулзалт</span>
              ${m.mode === 'online' ? '<span class="badge badge-neutral">Онлайн</span>' : ''}
              ${attendanceText(p, m) ? `<span>${U.esc(attendanceText(p, m))}</span>` : ''}
            </div>
          </div>
          ${
            readonly
              ? ''
              : `<div class="inline-actions no-print">
            <a class="btn btn-sm" href="#/p/${p.id}/meeting/${m.id}">Засах</a>
            <button type="button" class="icon-btn icon-btn-danger" data-action="delete-meeting" data-id="${m.id}" aria-label="Уулзалт устгах" title="Уулзалт устгах">${ui.icon.trash}</button>
          </div>`
          }
        </header>
        ${
          reviewed.length
            ? `<div class="m-block"><h4>Өмнөх даалгаврын биелэлт</h4><ul class="check-list">${reviewed
                .map(
                  ({ t, h }) =>
                    `<li>${ui.outcomeBadge(h.outcome)} <span>${U.esc(t.title)}</span> <span class="muted">— ${U.esc(S.assigneeName(p, t.assignee))}</span>${
                      h.note ? `<div class="muted small">${U.esc(h.note)}</div>` : ''
                    }</li>`
                )
                .join('')}</ul></div>`
            : ''
        }
        ${block('Баг юу хийснээ танилцуулсан', m.progressNote)}
        ${block('Ярилцсан зүйл, шийдвэр', m.discussion)}
        ${block('Бэрхшээл, саад', m.blockers)}
        ${
          given.length
            ? `<div class="m-block"><h4>Дараагийн уулзалт хүртэлх даалгавар</h4><ul class="check-list">${given
                .map((t) => {
                  const st = S.taskStatus(t);
                  const badge =
                    st === 'done'
                      ? '<span class="badge badge-ok">Хийсэн</span>'
                      : st === 'cancelled'
                        ? '<span class="badge badge-neutral">Цуцалсан</span>'
                        : S.isOverdue(t)
                          ? '<span class="badge badge-bad">Хоцорсон</span>'
                          : '<span class="badge badge-accent">Нээлттэй</span>';
                  return `<li>${badge} <span>${U.esc(t.title)}</span> <span class="muted">— ${U.esc(S.assigneeName(p, t.assignee))}${t.due ? `, ${U.fmtDate(t.due)}` : ''}</span></li>`;
                })
                .join('')}</ul></div>`
            : ''
        }
        <footer class="meeting-foot">
          ${m.nextDate ? `<span>Дараагийн уулзалт: <strong>${U.fmtDateLong(m.nextDate)}</strong></span>` : ''}
          ${typeof m.stage === 'number' ? `<span>Үе шат: ${m.stage + 1}. ${U.esc(stages[m.stage] || '')}</span>` : ''}
          ${typeof m.progressPct === 'number' ? `<span>Ахиц: ${m.progressPct}%</span>` : ''}
          ${total !== null ? `<span>Шалгуурын оноо: <strong>${total}</strong>/25</span>` : ''}
        </footer>
      </article>`;
  }

  App.views.project = (root, params) => {
    const p = S.project(params.id);
    if (!p) {
      root.innerHTML = ui.empty('Төсөл олдсонгүй', 'Устгагдсан эсвэл буруу холбоос байна.', '<a class="btn" href="#/projects">Төслүүд рүү буцах</a>');
      return;
    }
    const tab = TABS.some(([k]) => k === params.tab) ? params.tab : 'meetings';
    const st = S.projectStats(p);
    const names = p.members.map((m) => m.name).join(', ');

    const mstats = S.memberStats(p);
    const progressPts = st.meetings.filter((m) => typeof m.progressPct === 'number').map((m) => ({ date: m.date, value: m.progressPct, tip: `${U.fmtDate(m.date)} уулзалт` }));
    const progressChart =
      progressPts.length >= 2
        ? `<div class="side-metric"><div class="side-metric-head"><span>Ахицын явц</span><small class="muted">уулзалт бүрээр, %</small></div>
            ${App.charts.line({ points: progressPts, yMax: 100 })}</div>`
        : '';
    const scored = st.meetings.slice().reverse().find((m) => m.scores && Object.keys(m.scores).length);
    const scoreChart = scored
      ? `<div class="side-metric"><div class="side-metric-head"><span>Шалгуурын оноо</span><small class="muted">${U.fmtDate(scored.date)}</small></div>
          ${App.charts.meters({ rows: S.CRITERIA.map((c) => ({ label: c.label, value: Number(scored.scores[c.key]) || 0, max: 5 })) })}</div>`
      : '';
    const sideHtml = `
      <section class="card side-card">
        <h3 class="side-title">Үзүүлэлт</h3>
        <dl class="side-kv">
          <div><dt>Уулзалт</dt><dd>${st.count}</dd></div>
          <div><dt>Сүүлийн уулзалт</dt><dd>${st.last ? `${U.fmtDate(st.last.date)} <small>${U.relDays(st.last.date)}</small>` : '—'}</dd></div>
          <div><dt>Дараагийн уулзалт</dt><dd class="${st.nextMissed ? 'text-bad' : ''}">${st.next ? `${U.fmtDate(st.next)} <small>${U.relDays(st.next)}</small>` : '—'}</dd></div>
          <div><dt>Нээлттэй даалгавар</dt><dd>${st.open}${st.overdue ? ` <small class="text-bad">${st.overdue} хоцорсон</small>` : ''}</dd></div>
        </dl>
        <div class="side-metric">
          <div class="side-metric-head"><span>Даалгаврын гүйцэтгэл</span><strong>${st.completion == null ? '—' : `${Math.round(st.completion * 100)}%`}</strong></div>
          ${ui.pctBar(st.completion).replace('pct-num', 'pct-num sr-only')}
          <small class="muted">${st.done}/${st.eligible} хийгдсэн${st.carry ? ` · ${st.carry} удаа шилжсэн` : ''}</small>
        </div>
        <div class="side-metric">
          <div class="side-metric-head"><span>Багшийн үнэлсэн ахиц</span><strong>${p.progress == null ? '—' : `${p.progress}%`}</strong></div>
          ${ui.progressBar(p.progress).replace('pct-num', 'pct-num sr-only')}
        </div>
        ${progressChart}
        ${scoreChart}
      </section>
      <section class="card side-card">
        <div class="side-title-row"><h3 class="side-title">Багийн гишүүд</h3><a class="small no-print" href="#/p/${p.id}/edit#members">Засах</a></div>
        ${
          mstats.length
            ? `<ul class="member-list">${mstats
                .map(
                  (x) => `<li>${ui.avatar(x.member.name)}<span class="member-main"><strong>${U.esc(x.member.name)}</strong><small class="muted">${U.esc(x.member.role || x.member.cls || '')}</small></span>
                  <span class="member-att ${x.attendance != null && x.attendance < 0.7 ? 'text-bad' : ''}" title="Ирц">${x.attendance == null ? '—' : `${Math.round(x.attendance * 100)}%`}</span></li>`
                )
                .join('')}</ul><p class="muted tiny">Баруун талын тоо — ирцийн хувь</p>`
            : `<p class="muted small">Гишүүн бүртгээгүй. <a href="#/p/${p.id}/edit#members">Нэмэх</a></p>`
        }
      </section>`;

    let tabHtml = '';
    if (tab === 'meetings') {
      const ms = st.meetings.slice().reverse();
      tabHtml = ms.length
        ? `<div class="timeline">${ms.map((m) => `<div class="tl-item"><span class="tl-dot"></span>${meetingCard(p, m, st.meetings.indexOf(m))}</div>`).join('')}</div>`
        : ui.empty('Уулзалт тэмдэглээгүй байна', 'Багтай уулзсан бүрдээ юу ярилцсан, ямар даалгавар өгснөө тэмдэглээрэй.', `<a class="btn btn-primary" href="#/p/${p.id}/meeting/new">+ Анхны уулзалтаа тэмдэглэх</a>`);
    } else if (tab === 'tasks') {
      const ts = S.tasksOf(p.id);
      const counts = {
        open: ts.filter((t) => S.taskStatus(t) === 'open').length,
        overdue: ts.filter(S.isOverdue).length,
        done: ts.filter((t) => S.taskStatus(t) === 'done').length,
        all: ts.length,
      };
      const filters = [
        ['open', 'Нээлттэй'],
        ['overdue', 'Хоцорсон'],
        ['done', 'Хийсэн'],
        ['all', 'Бүгд'],
      ];
      const f = taskFilter.value;
      const shown = ts
        .filter((t) => (f === 'all' ? true : f === 'overdue' ? S.isOverdue(t) : S.taskStatus(t) === f))
        .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
      tabHtml = `
        <div class="toolbar">
          <div class="chips" role="group" aria-label="Даалгавар шүүх">${filters
            .map(([k, l]) => `<button type="button" class="chip" data-action="task-filter" data-f="${k}" aria-pressed="${f === k}">${l} <span>${counts[k]}</span></button>`)
            .join('')}</div>
          <button type="button" class="btn btn-sm" data-action="add-task">+ Даалгавар нэмэх</button>
        </div>
        ${shown.length ? `<ul class="task-list">${shown.map((t) => ui.taskRow(t)).join('')}</ul>` : `<p class="muted pad">Энэ ангилалд даалгавар алга.</p>`}`;
    } else if (tab === 'members') {
      const ms = S.memberStats(p);
      tabHtml = ms.length
        ? `<div class="table-wrap"><table class="table">
            <thead><tr><th>Гишүүн</th><th>Үүрэг</th><th>Ирц</th><th>Даалгавар</th><th>Хоцорсон</th></tr></thead>
            <tbody>${ms
              .map(
                (x) => `<tr>
                <td><strong>${U.esc(x.member.name)}</strong>${x.member.cls ? `<div class="muted small">${U.esc(x.member.cls)}</div>` : ''}</td>
                <td>${U.esc(x.member.role || '—')}</td>
                <td>${x.recorded ? `${ui.pctBar(x.attendance)}<div class="muted small">${x.present}/${x.recorded} уулзалт</div>` : '<span class="muted">—</span>'}</td>
                <td>${x.tasks ? `${x.done}/${x.tasks} хийсэн` : '<span class="muted">—</span>'}</td>
                <td>${x.overdue ? `<span class="text-bad">${x.overdue}</span>` : '0'}</td>
              </tr>`
              )
              .join('')}</tbody></table></div>
          <p class="muted small">Ирц нь тухайн гишүүнийг бүртгэсэн уулзалтуудаас тооцогдоно. “Бүх баг”-т өгсөн даалгавар хувь хүнд тооцогдохгүй.</p>
          <a class="btn btn-sm" href="#/p/${p.id}/edit#members">Гишүүд засах</a>`
        : ui.empty('Гишүүн бүртгээгүй байна', 'Ирц бүртгэх, даалгавар хуваарилахын тулд багийн гишүүдийг нэмнэ үү.', `<a class="btn btn-primary" href="#/p/${p.id}/edit#members">Гишүүн нэмэх</a>`);
    } else if (tab === 'info') {
      const rows = S.INFO_FIELDS.filter((f) => p.info[f.key])
        .map((f) => {
          const v = p.info[f.key];
          const url = U.safeUrl(v);
          return `<div class="info-row"><dt>${U.esc(f.label)}</dt><dd class="prose">${url ? `<a href="${U.esc(url)}" target="_blank" rel="noopener noreferrer">Нээх ↗</a>` : U.linkify(v)}</dd></div>`;
        })
        .join('');
      tabHtml = `
        <section class="card card-pad">
          ${rows ? `<dl class="info-list">${rows}</dl>` : '<p class="muted">Төслийн санааны мэдээлэл оруулаагүй байна.</p>'}
          ${p.links ? `<div class="info-row"><dt>Холбоосууд</dt><dd class="prose">${U.linkify(p.links)}</dd></div>` : ''}
          ${p.notes ? `<div class="info-row"><dt>Ерөнхий тэмдэглэл</dt><dd class="prose">${U.linkify(p.notes)}</dd></div>` : ''}
          <a class="btn btn-sm" href="#/p/${p.id}/edit">Мэдээлэл засах</a>
        </section>`;
    }

    root.innerHTML = `
      <a class="back no-print" href="#/projects">← Төслүүд</a>
      <section class="card hero">
        <div class="hero-top">
          <div class="hero-main">
            <div class="hero-meta">${p.status === 'active' ? ui.healthBadge(st.health) : ui.statusBadge(p.status)}${p.info.cls ? `<span class="muted small">${U.esc(p.info.cls)}</span>` : ''}${
              p.info.solutionType ? `<span class="muted small">· ${U.esc(p.info.solutionType)}</span>` : ''
            }</div>
            <h1>${U.esc(p.name)}</h1>
            <div class="hero-members">${ui.avatars(p.members, 6)}<span class="muted small">${U.esc(names)}</span></div>
            ${st.health.reasons.length && p.status === 'active' ? `<p class="hero-warn">${ui.icon.alert}<span>${U.esc(st.health.reasons.join(' · '))}</span></p>` : ''}
          </div>
          <div class="page-actions no-print">
            <a class="btn" href="#/p/${p.id}/report">Тайлан</a>
            <a class="btn" href="#/p/${p.id}/edit">Засах</a>
            <a class="btn btn-primary" href="#/p/${p.id}/meeting/new">${ui.icon.plus}Уулзалт тэмдэглэх</a>
          </div>
        </div>
        <div class="stepper-wrap">${ui.stepper(p.stage, true)}</div>
      </section>
      <div class="detail-grid">
        <div class="detail-main">
          <nav class="tabs no-print" aria-label="Төслийн хэсгүүд">${TABS.map(
            ([k, l]) => `<a href="#/p/${p.id}/${k}" class="tab" ${k === tab ? 'aria-current="page"' : ''}>${l}${
              k === 'meetings' ? ` <span>${st.count}</span>` : k === 'tasks' ? ` <span>${st.open}</span>` : k === 'members' ? ` <span>${p.members.length}</span>` : ''
            }</a>`
          ).join('')}</nav>
          <div class="tab-body">${tabHtml}</div>
        </div>
        <aside class="detail-side">${sideHtml}</aside>
      </div>`;

    const rerender = () => App.rerender();
    ui.bindTaskActions(root, rerender);

    App.charts.bind(root);
    root.addEventListener('click', async (e) => {
      const el = e.target.closest('[data-action]');
      if (!el) return;
      const act = el.dataset.action;
      if (act === 'set-stage') {
        const i = Number(el.dataset.stage);
        if (i !== p.stage) {
          const prev = p.stage;
          S.updateProject(p.id, { stage: i });
          rerender();
          ui.toast(`Үе шат: ${S.stages()[i]}`, null, {
            label: 'Буцаах',
            fn: () => {
              S.updateProject(p.id, { stage: prev });
              rerender();
            },
          });
        }
      } else if (act === 'task-filter') {
        taskFilter.value = el.dataset.f;
        rerender();
      } else if (act === 'add-task') {
        ui.taskDialog({ projectId: p.id, onDone: rerender });
      } else if (act === 'delete-meeting') {
        const m = S.meeting(el.dataset.id);
        if (!m) return;
        const n = S.data.tasks.filter((t) => t.meetingId === m.id).length;
        const ok = await ui.confirm({
          title: 'Уулзалт устгах',
          message: `${U.fmtDate(m.date)}-ны уулзалтын тэмдэглэлийг${n ? ` энэ уулзалтаар өгсөн ${n} даалгаврын хамт` : ''} устгах уу? Буцаах боломжгүй.`,
          confirmLabel: 'Уулзалт устгах',
          danger: true,
        });
        if (ok) {
          S.deleteMeeting(m.id);
          ui.toast('Уулзалт устгагдлаа.');
          rerender();
        }
      }
    });
  };

  /* ---------- Хэвлэх тайлан ---------- */
  App.views.report = (root, params) => {
    const p = S.project(params.id);
    if (!p) {
      root.innerHTML = ui.empty('Төсөл олдсонгүй', '', '<a class="btn" href="#/projects">Төслүүд рүү буцах</a>');
      return;
    }
    const st = S.projectStats(p);
    const set = S.settings();
    const ms = S.memberStats(p);
    const openTasks = S.tasksOf(p.id).filter((t) => S.taskStatus(t) === 'open');
    root.innerHTML = `
      <div class="no-print report-bar">
        <a class="back" href="#/p/${p.id}">← ${U.esc(p.name)}</a>
        <button type="button" class="btn btn-primary" data-action="print">Хэвлэх / PDF болгох</button>
      </div>
      <article class="report">
        <header class="report-head">
          <div class="muted small">${U.esc([set.schoolName, set.teacherName ? `Удирдагч багш: ${set.teacherName}` : ''].filter(Boolean).join(' · '))}</div>
          <h1>${U.esc(p.name)}</h1>
          <div class="muted">Төслийн явцын тайлан · ${U.fmtDate(U.today())}</div>
        </header>
        <section>
          <h2>Ерөнхий үзүүлэлт</h2>
          <table class="table report-table"><tbody>
            <tr><th>Төлөв</th><td>${U.esc(S.PROJECT_STATUS[p.status])}</td><th>Үе шат</th><td>${U.esc(ui.stageLabel(p.stage))}</td></tr>
            <tr><th>Уулзалтын тоо</th><td>${st.count}</td><th>Сүүлийн уулзалт</th><td>${st.last ? U.fmtDate(st.last.date) : '—'}</td></tr>
            <tr><th>Даалгавар (хийсэн/тооцох)</th><td>${st.done}/${st.eligible}${st.completion != null ? ` (${Math.round(st.completion * 100)}%)` : ''}</td><th>Нээлттэй / хоцорсон</th><td>${st.open} / ${st.overdue}</td></tr>
            <tr><th>Багшийн үнэлсэн ахиц</th><td>${p.progress != null ? `${p.progress}%` : '—'}</td><th>Дараагийн уулзалт</th><td>${st.next ? U.fmtDate(st.next) : '—'}</td></tr>
          </tbody></table>
        </section>
        ${
          ms.length
            ? `<section><h2>Багийн гишүүд</h2><table class="table report-table">
                <thead><tr><th>Нэр</th><th>Үүрэг</th><th>Ирц</th><th>Даалгавар</th></tr></thead>
                <tbody>${ms
                  .map(
                    (x) =>
                      `<tr><td>${U.esc(x.member.name)}${x.member.cls ? ` (${U.esc(x.member.cls)})` : ''}</td><td>${U.esc(x.member.role || '—')}</td><td>${
                        x.recorded ? `${x.present}/${x.recorded}` : '—'
                      }</td><td>${x.tasks ? `${x.done}/${x.tasks}` : '—'}</td></tr>`
                  )
                  .join('')}</tbody></table></section>`
            : ''
        }
        ${p.info.problem || p.info.solution ? `<section><h2>Төслийн санаа</h2>${p.info.problem ? `<p><strong>Асуудал:</strong> ${U.esc(p.info.problem)}</p>` : ''}${p.info.solution ? `<p><strong>Шийдэл:</strong> ${U.esc(p.info.solution)}</p>` : ''}</section>` : ''}
        <section>
          <h2>Уулзалтын тэмдэглэл</h2>
          ${st.meetings.length ? st.meetings.map((m, i) => meetingCard(p, m, i, true)).join('') : '<p class="muted">Уулзалт тэмдэглээгүй.</p>'}
        </section>
        ${
          openTasks.length
            ? `<section><h2>Хийгдээгүй байгаа даалгавар</h2><ul class="check-list">${openTasks
                .map((t) => `<li>${S.isOverdue(t) ? '<span class="badge badge-bad">Хоцорсон</span>' : '<span class="badge badge-accent">Нээлттэй</span>'} ${U.esc(t.title)} <span class="muted">— ${U.esc(S.assigneeName(p, t.assignee))}${t.due ? `, ${U.fmtDate(t.due)}` : ''}</span></li>`)
                .join('')}</ul></section>`
            : ''
        }
      </article>`;
    root.querySelector('[data-action="print"]').addEventListener('click', () => window.print());
  };
})(window.App);
