/* Хянах самбар */
(function (App) {
  'use strict';
  const U = App.util;
  const S = App.store;
  const ui = App.ui;
  App.views = App.views || {};

  const greeting = () => {
    const h = new Date().getHours();
    return h < 12 ? 'Өглөөний мэнд' : h < 18 ? 'Өдрийн мэнд' : 'Оройн мэнд';
  };

  App.views.dashboard = (root) => {
    const today = U.today();
    const projects = S.projects();
    const settings = S.settings();
    const hello = `${greeting()}${settings.teacherName ? `, ${U.esc(settings.teacherName)}` : ''}`;

    if (!projects.length) {
      root.innerHTML = `
        <div class="page-head"><div><p class="eyebrow">${U.fmtDateLong(today)}</p><h1>${hello}</h1></div></div>
        <section class="card onboard">
          <div class="onboard-text">
            <h2>Эхлэхэд 3 алхам</h2>
            <ol class="steps-list">
              <li><strong>Төслөө оруулах.</strong> Google Form-ын хариултыг Excel-ээр татаж оруулна, эсвэл төслөө гараар нэмнэ.</li>
              <li><strong>Гишүүдийг шалгах.</strong> Төсөл бүрийн сурагчдын нэрийг засаж, үүрэг ононо.</li>
              <li><strong>Уулзалт тэмдэглэх.</strong> Юу ярилцсан, дараагийн уулзалт хүртэл ямар даалгавар өгснөө бичнэ.</li>
            </ol>
            <div class="empty-actions left">
              <a class="btn btn-primary" href="#/import">Excel-ээс төсөл оруулах</a>
              <a class="btn" href="#/project/new">Төсөл гараар нэмэх</a>
            </div>
          </div>
        </section>`;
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

    // 7 хоногийн хуанли: өнөөдрөөс 7 хоног
    const days = Array.from({ length: 7 }, (_, i) => U.addDays(today, i));
    const scheduled = active.filter((p) => stats.get(p.id).next);
    const missed = scheduled.filter((p) => stats.get(p.id).next < today).sort((a, b) => stats.get(a.id).next.localeCompare(stats.get(b.id).next));
    const byDay = new Map(days.map((d) => [d, scheduled.filter((p) => stats.get(p.id).next === d)]));
    const later = scheduled.filter((p) => stats.get(p.id).next > days[6]).length;

    const recent = S.data.meetings
      .slice()
      .sort((a, b) => `${b.date} ${b.time || ''} ${b.createdAt}`.localeCompare(`${a.date} ${a.time || ''} ${a.createdAt}`))
      .filter((m) => S.project(m.projectId))
      .slice(0, 6);

    /* ---------- График, үзүүлэлтийн өгөгдөл ---------- */
    const CH = App.charts;
    const activeIds = new Set(active.map((p) => p.id));
    const liveMeetings = S.data.meetings.filter((m) => S.project(m.projectId));

    // Сүүлийн 12 долоо хоногийн уулзалт (Даваа гарагаас эхэлнэ)
    const dow = (U.parseDate(today).getDay() + 6) % 7;
    const thisMon = U.addDays(today, -dow);
    const weeks = Array.from({ length: 12 }, (_, i) => U.addDays(thisMon, (i - 11) * 7));
    const weekItems = weeks.map((wk) => {
      const end = U.addDays(wk, 6);
      const n = liveMeetings.filter((m) => m.date >= wk && m.date <= end).length;
      return { label: U.fmtShort(wk), value: n, tip: `${U.fmtShort(wk)}–${U.fmtShort(end)} долоо хоног`, end };
    });
    const meetings12 = weekItems.reduce((a, w) => a + w.value, 0);

    // Ирц: сүүлийн 28 хоног
    let present = 0;
    let recorded = 0;
    liveMeetings
      .filter((m) => m.date >= U.addDays(today, -27) && m.date <= today)
      .forEach((m) => {
        Object.values(m.attendance || {}).forEach((v) => {
          recorded++;
          if (v) present++;
        });
      });
    const attendance = recorded ? Math.round((present / recorded) * 100) : null;

    // Даалгаврын төлөв (идэвхтэй төслүүд)
    const tk = { done: 0, pending: 0, overdue: 0, cancelled: 0 };
    S.data.tasks
      .filter((t) => activeIds.has(t.projectId))
      .forEach((t) => {
        const st = S.taskStatus(t);
        if (st === 'done') tk.done++;
        else if (st === 'cancelled') tk.cancelled++;
        else if (S.isOverdue(t)) tk.overdue++;
        else tk.pending++;
      });
    const taskTotal = tk.done + tk.pending + tk.overdue + tk.cancelled;
    let doneSum = 0;
    let eligibleSum = 0;
    active.forEach((p) => {
      doneSum += stats.get(p.id).done;
      eligibleSum += stats.get(p.id).eligible;
    });
    const completion = eligibleSum ? Math.round((doneSum / eligibleSum) * 100) : null;
    const overdueProjects = active.filter((p) => stats.get(p.id).overdue > 0).length;

    // Төслийн байдал
    const hc = { ok: 0, fresh: 0, warn: 0, risk: 0 };
    active.forEach((p) => {
      const h = stats.get(p.id).health;
      if (h.level === 2) hc.risk++;
      else if (h.level === 1) hc.warn++;
      else if (h.fresh) hc.fresh++;
      else hc.ok++;
    });

    // Үе шат
    const stageRows = S.stages().map((name, i) => ({ label: `${i + 1}. ${name}`, value: active.filter((p) => p.stage === i).length }));

    // Шалгуурын дундаж — төсөл бүрийн сүүлийн үнэлгээгээр
    const lastScores = active
      .map((p) => stats.get(p.id).meetings.slice().reverse().find((m) => m.scores && Object.keys(m.scores).length))
      .filter(Boolean);
    const critRows = S.CRITERIA.map((c) => {
      const vals = lastScores.map((m) => Number(m.scores[c.key])).filter((v) => !Number.isNaN(v));
      const avg = vals.length ? vals.reduce((a, v) => a + v, 0) / vals.length : 0;
      return { label: c.label, value: Math.round(avg * 10) / 10, max: 5 };
    });
    const avgTotal = lastScores.length ? Math.round(critRows.reduce((a, r) => a + r.value, 0) * 10) / 10 : null;

    const chartCard = (icon, title, sub, body, aside) => `
      <section class="card chart-card">
        <div class="card-head"><div class="card-title"><h2><span class="h-icon">${ui.icon[icon]}</span>${title}</h2>${sub ? `<p class="card-sub">${sub}</p>` : ''}</div>${aside || ''}</div>
        <div class="chart-body">${body}</div>
      </section>`;

    const meetingsChart = chartCard(
      'calendar',
      'Уулзалтын давтамж',
      'Сүүлийн 12 долоо хоног, долоо хоног бүрийн уулзалтын тоо',
      meetings12
        ? CH.columns({ items: weekItems, unit: ' уулзалт' }) +
            CH.table(['Долоо хоног', 'Уулзалт'], weekItems.map((w) => [w.tip, w.value]))
        : '<p class="chart-empty">Уулзалт тэмдэглэхэд энд долоо хоног бүрийн тоо харагдана.</p>',
      `<div class="head-stats">${
        attendance !== null ? `<span><strong>${attendance}%</strong><small>ирц (28 хоног)</small></span>` : ''
      }<span><strong>${meetings12}</strong><small>уулзалт</small></span></div>`
    );

    const taskParts = [
      { key: 'done', label: 'Хийсэн', value: tk.done, color: CH.colors.good, href: '#/tasks?f=done' },
      { key: 'pending', label: 'Хугацаа болоогүй', value: tk.pending, color: CH.colors.pending, href: '#/tasks?f=open' },
      { key: 'overdue', label: 'Хоцорсон', value: tk.overdue, color: CH.colors.critical, href: '#/tasks?f=overdue' },
      { key: 'cancelled', label: 'Цуцалсан', value: tk.cancelled, color: CH.colors.neutral },
    ];
    const tasksChart = chartCard(
      'check',
      'Даалгаврын төлөв',
      'Идэвхтэй төслүүдэд өгсөн бүх даалгавар',
      taskTotal
        ? CH.segbar({ parts: taskParts, name: 'Даалгаврын төлөв' }) +
            `<div class="chart-foot">${CH.meters({
              rows: [{ label: 'Гүйцэтгэл', value: completion || 0, max: 100, display: completion === null ? '—' : `${completion}%` }],
            })}<p class="muted small">Хугацаа нь болсон ${eligibleSum} даалгавраас ${doneSum} нь хийгдсэн.</p></div>` +
            CH.table(['Төлөв', 'Тоо'], taskParts.map((p) => [p.label, p.value]))
        : '<p class="chart-empty">Уулзалт дээр даалгавар өгөхөд энд төлөв нь харагдана.</p>',
      `<div class="head-stats"><span><strong>${taskTotal}</strong><small>даалгавар</small></span></div>`
    );

    const stageChart = chartCard(
      'grid',
      'Үе шатаар',
      'Идэвхтэй төслүүд аль үе шатанд явж байгаа вэ',
      CH.hbars({ rows: stageRows, unit: ' төсөл' }) + CH.table(['Үе шат', 'Төсөл'], stageRows.map((r) => [r.label, r.value]))
    );

    const healthParts = [
      { key: 'ok', label: 'Хэвийн', value: hc.ok, color: CH.colors.good },
      { key: 'fresh', label: 'Эхлээгүй', value: hc.fresh, color: CH.colors.neutral },
      { key: 'warn', label: 'Анхаарах', value: hc.warn, color: CH.colors.warning, href: '#/projects?sort=risk' },
      { key: 'risk', label: 'Эрсдэлтэй', value: hc.risk, color: CH.colors.critical, href: '#/projects?sort=risk' },
    ];
    const healthChart = chartCard(
      'alert',
      'Төслүүдийн байдал',
      'Уулзалтын давтамж, хоцорсон даалгавар, гүйцэтгэлээр',
      (active.length ? CH.segbar({ parts: healthParts, name: 'Төслүүдийн байдал' }) : '<p class="chart-empty">Идэвхтэй төсөл алга.</p>') +
        `<div class="chart-split"><h3>Шалгуурын дундаж оноо ${
          avgTotal !== null ? `<span class="muted">· ${avgTotal}/25, ${lastScores.length} төсөл</span>` : ''
        }</h3>${
          lastScores.length
            ? CH.meters({ rows: critRows })
            : '<p class="chart-empty">Уулзалт тэмдэглэхдээ “Шалгуураар үнэлэх”-ийг сонговол энд 5 шалгуурын дундаж харагдана.</p>'
        }</div>` +
        CH.table(['Ангилал', 'Тоо'], [...healthParts.map((p) => [p.label, p.value]), ...critRows.map((r) => [r.label, lastScores.length ? `${r.value} / 5` : '—'])])
    );

    const lastBackup = settings.lastBackupAt ? settings.lastBackupAt.slice(0, 10) : null;
    const backupAge = lastBackup ? U.diffDays(today, lastBackup) : null;
    const backupBanner =
      !(App.cloud && App.cloud.signedIn()) && S.data.meetings.length > 0 && (backupAge === null || backupAge >= 7)
        ? `<div class="banner banner-warn">
            <span class="banner-icon">${ui.icon.alert}</span>
            <div class="banner-text"><strong>Нөөцөө татаж аваарай.</strong> ${
              backupAge === null ? 'Одоогоор нөөц татаагүй байна.' : `Сүүлд ${backupAge} хоногийн өмнө нөөцөлсөн.`
            } Тэмдэглэл зөвхөн энэ хөтөч дээр хадгалагддаг.</div>
            <button type="button" class="btn btn-sm" data-action="backup">Нөөц татах</button>
          </div>`
        : '';

    const stat = (icon, tone, num, label, href, extra, sub) => `
      <${href ? `a href="${href}"` : 'div'} class="stat stat-${tone}">
        <span class="stat-icon">${ui.icon[icon]}</span>
        <span class="stat-body"><span class="stat-label">${label}</span><span class="stat-num">${num}${extra || ''}</span>${sub ? `<span class="stat-sub">${sub}</span>` : ''}</span>
      </${href ? 'a' : 'div'}>`;

    const dayCol = (d) => {
      const list = byDay.get(d);
      const isToday = d === today;
      return `<div class="day ${isToday ? 'day-today' : ''} ${list.length ? '' : 'day-empty'}">
        <div class="day-head"><span class="day-wd">${isToday ? 'Өнөөдөр' : U.weekday(d)}</span><span class="day-num">${U.fmtShort(d)}</span></div>
        <div class="day-body">${list
          .map((p) => `<a class="day-item" href="#/p/${p.id}/meeting/new" title="${U.esc(p.name)} — уулзалт тэмдэглэх">${U.esc(p.name)}</a>`)
          .join('')}</div>
      </div>`;
    };

    root.innerHTML = `
      <div class="page-head">
        <div><p class="eyebrow">${U.fmtDateLong(today)}</p><h1>${hello}</h1>
          <p class="page-sub">${active.length} идэвхтэй төсөл · сүүлийн 12 долоо хоногт ${meetings12} уулзалт${overdueTasks ? ` · <a href="#/tasks?f=overdue">${overdueTasks} хоцорсон даалгавар</a>` : ''}</p></div>
        <div class="dash-actions"><a class="btn" href="#/projects">Төслүүд</a><button type="button" class="btn btn-primary" data-global="new-meeting">${ui.icon.plus}Уулзалт тэмдэглэх</button></div>
      </div>
      ${backupBanner}
      <div class="stat-grid">
        ${stat('folder', 'accent', active.length, 'Идэвхтэй төсөл', '#/projects', '', hc.fresh ? `${hc.fresh} нь уулзалт хийгээгүй` : projects.length > active.length ? `${projects.length - active.length} нь идэвхгүй` : 'Бүгд уулзалт хийсэн')}
        ${stat('users', 'teal', metThisWeek, 'Энэ 7 хоногт уулзсан баг', null, `<small>/${active.length}</small>`, CH.thinMeter(metThisWeek, active.length))}
        ${stat('check', 'blue', completion === null ? '—' : `${completion}%`, 'Даалгаврын гүйцэтгэл', '#/tasks', '', eligibleSum ? `${doneSum}/${eligibleSum} хийгдсэн` : 'Хугацаа болсон даалгавар алга')}
        ${stat('clock', overdueTasks ? 'bad' : 'neutral', overdueTasks, 'Хоцорсон даалгавар', '#/tasks?f=overdue', '', overdueTasks ? `${overdueProjects} төсөлд` : `${openTasks} нээлттэй`)}
      </div>

      <div class="two-col">
        ${meetingsChart}
        ${tasksChart}
      </div>

      <section class="card">
        <div class="card-head">
          <h2><span class="h-icon">${ui.icon.calendar}</span>Товлосон уулзалтууд</h2>
          <span class="muted small">${later ? `Цааш ${later} уулзалт товлогдсон` : 'Дараагийн 7 хоног'}</span>
        </div>
        ${
          missed.length
            ? `<div class="missed-row"><span class="missed-label">Хоцорсон:</span>${missed
                .map((p) => `<a class="day-item day-item-bad" href="#/p/${p.id}/meeting/new">${U.esc(p.name)} <small>${U.fmtShort(stats.get(p.id).next)}</small></a>`)
                .join('')}</div>`
            : ''
        }
        ${
          days.some((d) => byDay.get(d).length)
            ? `<div class="week">${days.map(dayCol).join('')}</div>`
            : `<p class="muted pad">${
                scheduled.length
                  ? 'Ойрын 7 хоногт товлосон уулзалт алга.'
                  : 'Уулзалт тэмдэглэхдээ “Дараагийн уулзалт”-ын огноог оруулбал энд хуанли хэлбэрээр харагдана.'
              }</p>`
        }
      </section>

      <div class="two-col">
        <section class="card">
          <div class="card-head"><h2><span class="h-icon h-icon-warn">${ui.icon.alert}</span>Анхаарах төслүүд</h2><span class="count-pill">${attention.length}</span></div>
          ${
            attention.length
              ? `<ul class="list">${attention
                  .slice(0, 7)
                  .map((p) => {
                    const st = stats.get(p.id);
                    return `<li><a class="list-link" href="#/p/${p.id}">
                      <span class="sev sev-${st.health.level}"></span>
                      <span class="list-main"><strong class="clamp">${U.esc(p.name)}</strong><span class="muted">${U.esc(st.health.reasons.join(' · '))}</span></span>
                      ${ui.healthBadge(st.health)}</a></li>`;
                  })
                  .join('')}</ul>${attention.length > 7 ? `<a class="more-link" href="#/projects?sort=risk">Бүгдийг харах (${attention.length}) →</a>` : ''}`
              : `<div class="calm"><span class="calm-icon">${ui.icon.check}</span><p>Бүх идэвхтэй төсөл хэвийн явж байна.</p></div>`
          }
        </section>

        <section class="card">
          <div class="card-head"><h2><span class="h-icon">${ui.icon.note}</span>Сүүлийн уулзалтууд</h2></div>
          ${
            recent.length
              ? `<ul class="list">${recent
                  .map((m) => {
                    const p = S.project(m.projectId);
                    const given = S.data.tasks.filter((t) => t.meetingId === m.id).length;
                    const summary = (m.discussion || m.progressNote || m.blockers || '').split('\n')[0];
                    return `<li><a class="list-link" href="#/p/${p.id}#m-${m.id}">
                      <span class="date-chip"><b>${m.date.slice(8, 10)}</b><small>${m.date.slice(5, 7)}-р сар</small></span>
                      <span class="list-main"><strong class="clamp">${U.esc(p.name)}</strong><span class="muted clamp">${U.esc(summary || 'Тэмдэглэл бичээгүй')}</span></span>
                      <span class="list-side"><small>${given} даалгавар</small></span></a></li>`;
                  })
                  .join('')}</ul>`
              : `<div class="calm"><p class="muted">Одоогоор уулзалт тэмдэглээгүй байна. Зүүн талын “Уулзалт тэмдэглэх” товчоор эхэлнэ үү.</p></div>`
          }
        </section>
      </div>

      <div class="two-col">
        ${stageChart}
        ${healthChart}
      </div>`;

    CH.bind(root);
    root.addEventListener('click', (e) => {
      const el = e.target.closest('[data-action]');
      if (el && el.dataset.action === 'backup') App.backupNow();
    });
  };
})(window.App);
