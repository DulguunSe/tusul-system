/* Хянах самбар */
(function (App) {
  'use strict';
  const U = App.util;
  const S = App.store;
  const ui = App.ui;
  App.views = App.views || {};

  App.views.dashboard = (root) => {
    const today = U.today();
    const projects = S.projects();
    const settings = S.settings();

    if (!projects.length) {
      root.innerHTML = `
        <div class="page-head"><div><h1>Хянах самбар</h1><p class="muted">${U.fmtDateLong(today)}</p></div></div>
        ${ui.empty(
          'Одоогоор төсөл бүртгэгдээгүй байна',
          'Google Form-ын хариултаа Excel-ээр татаж оруулбал бүх төсөл нэг дор бүртгэгдэнэ. Эсвэл төслөө гараар нэмж болно.',
          `<a class="btn btn-primary" href="#/import">Excel-ээс төсөл оруулах</a><a class="btn" href="#/project/new">Төсөл гараар нэмэх</a>`
        )}`;
      return;
    }

    const active = projects.filter((p) => p.status === 'active');
    const stats = new Map(projects.map((p) => [p.id, S.projectStats(p)]));
    const weekAgo = U.addDays(today, -6);
    const metThisWeek = active.filter((p) => stats.get(p.id).meetings.some((m) => m.date >= weekAgo && m.date <= today)).length;
    let openTasks = 0;
    let overdueTasks = 0;
    active.forEach((p) => {
      openTasks += stats.get(p.id).open;
      overdueTasks += stats.get(p.id).overdue;
    });

    const attention = active
      .filter((p) => stats.get(p.id).health.level > 0)
      .sort((a, b) => stats.get(b.id).health.level - stats.get(a.id).health.level || (stats.get(b.id).daysSince ?? 999) - (stats.get(a.id).daysSince ?? 999));

    const upcoming = active
      .filter((p) => stats.get(p.id).next)
      .sort((a, b) => stats.get(a.id).next.localeCompare(stats.get(b.id).next));

    const recent = S.data.meetings
      .slice()
      .sort((a, b) => `${b.date} ${b.time || ''} ${b.createdAt}`.localeCompare(`${a.date} ${a.time || ''} ${a.createdAt}`))
      .slice(0, 6);

    // Нөөцийн сануулга
    const lastBackup = settings.lastBackupAt ? settings.lastBackupAt.slice(0, 10) : null;
    const backupAge = lastBackup ? U.diffDays(today, lastBackup) : null;
    const hasContent = S.data.meetings.length > 0;
    const backupBanner =
      hasContent && (backupAge === null || backupAge >= 7)
        ? `<div class="banner banner-warn">
            <div><strong>Нөөцөө татаж аваарай.</strong> ${
              backupAge === null ? 'Та одоогоор нөөц татаж аваагүй байна.' : `Сүүлд ${backupAge} хоногийн өмнө нөөцөлсөн.`
            } Тэмдэглэл зөвхөн энэ хөтөч дээр хадгалагддаг тул хөтчийн түүх цэвэрлэвэл устаж болзошгүй.</div>
            <button type="button" class="btn btn-sm" data-action="backup">Нөөц татах</button>
          </div>`
        : '';

    root.innerHTML = `
      <div class="page-head">
        <div><h1>Хянах самбар</h1><p class="muted">${U.fmtDateLong(today)}</p></div>
        <div class="page-actions"><button type="button" class="btn btn-primary" data-action="new-meeting">+ Уулзалт тэмдэглэх</button></div>
      </div>
      ${backupBanner}
      <div class="stat-grid">
        <a class="stat" href="#/projects"><span class="stat-num">${active.length}</span><span class="stat-label">Идэвхтэй төсөл</span></a>
        <div class="stat"><span class="stat-num">${metThisWeek}<small>/${active.length}</small></span><span class="stat-label">Сүүлийн 7 хоногт уулзсан баг</span></div>
        <a class="stat" href="#/tasks?f=open"><span class="stat-num">${openTasks}</span><span class="stat-label">Нээлттэй даалгавар</span></a>
        <a class="stat ${overdueTasks ? 'stat-bad' : ''}" href="#/tasks?f=overdue"><span class="stat-num">${overdueTasks}</span><span class="stat-label">Хоцорсон даалгавар</span></a>
      </div>

      <div class="two-col">
        <section class="card">
          <div class="card-head"><h2>Анхаарах төслүүд</h2><span class="muted">${attention.length}</span></div>
          ${
            attention.length
              ? `<ul class="list">${attention
                  .slice(0, 8)
                  .map((p) => {
                    const st = stats.get(p.id);
                    return `<li><a class="list-link" href="#/p/${p.id}">
                      <span class="list-main"><strong>${U.esc(p.name)}</strong><span class="muted">${U.esc(st.health.reasons.join(' · '))}</span></span>
                      ${ui.healthBadge(st.health)}</a></li>`;
                  })
                  .join('')}</ul>${attention.length > 8 ? `<a class="more-link" href="#/projects?sort=risk">Бүгдийг харах (${attention.length})</a>` : ''}`
              : '<p class="muted pad">Бүх идэвхтэй төсөл хэвийн явж байна.</p>'
          }
        </section>

        <section class="card">
          <div class="card-head"><h2>Товлосон уулзалтууд</h2><span class="muted">${upcoming.length}</span></div>
          ${
            upcoming.length
              ? `<ul class="list">${upcoming
                  .slice(0, 8)
                  .map((p) => {
                    const st = stats.get(p.id);
                    const n = U.diffDays(st.next, today);
                    const cls = n < 0 ? 'text-bad' : n === 0 ? 'text-accent' : '';
                    return `<li><a class="list-link" href="#/p/${p.id}/meeting/new">
                      <span class="list-main"><strong>${U.esc(p.name)}</strong><span class="muted">${st.open} нээлттэй даалгавар</span></span>
                      <span class="list-side ${cls}">${U.fmtDate(st.next)}<small>${n < 0 ? `${-n} хоног хэтэрсэн` : U.relDays(st.next)}</small></span></a></li>`;
                  })
                  .join('')}</ul>`
              : '<p class="muted pad">Уулзалт тэмдэглэхдээ “Дараагийн уулзалт”-ын огноог оруулбал энд харагдана.</p>'
          }
        </section>
      </div>

      <section class="card">
        <div class="card-head"><h2>Сүүлийн уулзалтууд</h2></div>
        ${
          recent.length
            ? `<ul class="list">${recent
                .map((m) => {
                  const p = S.project(m.projectId);
                  if (!p) return '';
                  const given = S.data.tasks.filter((t) => t.meetingId === m.id).length;
                  const summary = (m.discussion || m.progressNote || m.blockers || '').split('\n')[0];
                  return `<li><a class="list-link" href="#/p/${p.id}#m-${m.id}">
                    <span class="list-main"><strong>${U.esc(p.name)}</strong><span class="muted clamp">${U.esc(summary || 'Тэмдэглэл бичээгүй')}</span></span>
                    <span class="list-side">${U.fmtDate(m.date)}<small>${given} даалгавар өгсөн</small></span></a></li>`;
                })
                .join('')}</ul>`
            : '<p class="muted pad">Одоогоор уулзалт тэмдэглээгүй байна. Дээрх “Уулзалт тэмдэглэх” товчоор эхэлнэ үү.</p>'
        }
      </section>`;

    root.addEventListener('click', (e) => {
      const el = e.target.closest('[data-action]');
      if (!el) return;
      if (el.dataset.action === 'new-meeting') ui.pickProject();
      if (el.dataset.action === 'backup') App.backupNow();
    });
  };
})(window.App);
