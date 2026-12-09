/* Уулзалт тэмдэглэх / засах маягт */
(function (App) {
  'use strict';
  const U = App.util;
  const S = App.store;
  const ui = App.ui;
  App.views = App.views || {};

  const draftKey = (pid, mid) => `tusul:draft:${pid}:${mid || 'new'}`;
  const readDraft = (key) => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  };
  const clearDraft = (key) => {
    try {
      localStorage.removeItem(key);
    } catch (e) {
      /* ignore */
    }
  };

  App.views.meeting = (root, params) => {
    const p = S.project(params.id);
    const existing = params.mid ? S.meeting(params.mid) : null;
    if (!p || (params.mid && !existing)) {
      root.innerHTML = ui.empty('Олдсонгүй', 'Төсөл эсвэл уулзалт устгагдсан байж магадгүй.', '<a class="btn" href="#/projects">Төслүүд рүү буцах</a>');
      return;
    }
    const settings = S.settings();
    const interval = Number(settings.meetingIntervalDays) || 7;
    const key = draftKey(p.id, existing && existing.id);
    const prevMeetings = S.meetingsOf(p.id).filter((m) => !existing || m.id !== existing.id);
    const meetingNo = existing ? S.meetingsOf(p.id).findIndex((m) => m.id === existing.id) + 1 : prevMeetings.length + 1;
    const lastScores = (prevMeetings.slice().reverse().find((m) => m.scores) || {}).scores || {};

    function initialState() {
      if (existing) {
        const reviews = {};
        S.tasksOf(p.id).forEach((t) => {
          const h = t.history.find((x) => x.meetingId === existing.id);
          if (h) reviews[t.id] = { outcome: h.outcome, note: h.note || '' };
        });
        return {
          date: existing.date,
          time: existing.time || '',
          mode: existing.mode || 'inperson',
          attendance: Object.assign({}, existing.attendance),
          reviews,
          progressNote: existing.progressNote || '',
          discussion: existing.discussion || '',
          blockers: existing.blockers || '',
          rows: S.data.tasks
            .filter((t) => t.meetingId === existing.id)
            .map((t) => ({ key: U.uid(), id: t.id, title: t.title, assignee: t.assignee, due: t.due, dueTouched: t.due !== existing.nextDate })),
          nextDate: existing.nextDate || '',
          stage: typeof existing.stage === 'number' ? existing.stage : p.stage,
          progressPct: typeof existing.progressPct === 'number' ? existing.progressPct : '',
          scoresOn: !!existing.scores,
          scores: Object.assign({}, existing.scores || lastScores),
        };
      }
      const today = U.today();
      const attendance = {};
      p.members.forEach((m) => {
        attendance[m.id] = true;
      });
      const nextDate = U.addDays(today, interval);
      return {
        date: today,
        time: U.nowTime(),
        mode: 'inperson',
        attendance,
        reviews: {},
        progressNote: '',
        discussion: '',
        blockers: '',
        rows: [{ key: U.uid(), title: '', assignee: 'team', due: nextDate, dueTouched: false }],
        nextDate,
        stage: p.stage,
        progressPct: typeof p.progress === 'number' ? p.progress : '',
        scoresOn: false,
        scores: Object.assign({}, lastScores),
      };
    }

    const draft = readDraft(key);
    let state = draft && draft.state ? Object.assign(initialState(), draft.state) : initialState();
    let restored = !!(draft && draft.state);

    // Шалгах даалгаврууд
    function reviewTasks() {
      return S.tasksOf(p.id)
        .filter((t) => {
          if (existing) {
            if (t.meetingId === existing.id) return false;
            if (S.taskOriginDate(t) > existing.date) return false;
            return t.history.some((h) => h.meetingId === existing.id) || S.taskStatus(t) === 'open';
          }
          return S.taskStatus(t) === 'open';
        })
        .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
    }
    const toReview = reviewTasks();

    const outcomeBtns = (t) => {
      const cur = (state.reviews[t.id] || {}).outcome || null;
      return [
        ['done', 'Хийсэн'],
        ['partial', 'Дутуу'],
        ['missed', 'Хийгээгүй'],
        ['cancelled', 'Цуцлах'],
      ]
        .map(([k, l]) => `<button type="button" class="seg-btn seg-${k}" data-outcome="${k}" data-task="${t.id}" aria-pressed="${cur === k}">${l}</button>`)
        .join('');
    };

    const reviewHtml = () =>
      toReview.length
        ? `<ul class="review-list">${toReview
            .map((t) => {
              const od = t.due && t.due < state.date;
              const carry = S.carryCount(t) - (existing && t.history.some((h) => h.meetingId === existing.id && (h.outcome === 'partial' || h.outcome === 'missed')) ? 1 : 0);
              return `<li class="review-item" data-review-item="${t.id}">
                <div class="review-text">
                  <div class="task-title">${U.esc(t.title)}</div>
                  <div class="task-meta">
                    <span>Хариуцагч: ${U.esc(S.assigneeName(p, t.assignee))}</span>
                    ${t.due ? `<span class="${od ? 'text-bad' : ''}">Хугацаа: ${U.fmtDate(t.due)}</span>` : ''}
                    <span class="muted">Өгсөн: ${U.fmtDate(S.taskOriginDate(t))}</span>
                    ${carry > 0 ? `<span class="badge badge-warn">${carry} удаа шилжсэн</span>` : ''}
                  </div>
                </div>
                <div class="seg" role="group" aria-label="Биелэлт">${outcomeBtns(t)}</div>
                <label class="field review-note"><span class="sr-only">Тайлбар</span>
                  <input data-review-note="${t.id}" value="${U.esc((state.reviews[t.id] || {}).note || '')}" placeholder="Тайлбар (заавал биш)"></label>
              </li>`;
            })
            .join('')}</ul>`
        : '<p class="muted">Шалгах даалгавар алга. Өмнөх уулзалтаар даалгавар өгөөгүй эсвэл бүгд хийгдсэн байна.</p>';

    const attendanceHtml = () =>
      p.members.length
        ? `<div class="att-list">${p.members
            .map(
              (m) => `<label class="att-chip"><input type="checkbox" data-att="${m.id}" ${state.attendance[m.id] !== false ? 'checked' : ''}>
                <span>${U.esc(m.name)}</span></label>`
            )
            .join('')}</div>`
        : '<p class="muted small">Багийн гишүүн бүртгээгүй байна. Доороос нэмбэл ирц бүртгэж, даалгавар хуваарилж болно.</p>';

    const rowsHtml = () =>
      state.rows
        .map(
          (r, i) => `
        <div class="task-input-row" data-row-key="${r.key}">
          <label class="field field-grow"><span class="${i ? 'sr-only' : ''}">Даалгавар</span>
            <input data-rf="title" value="${U.esc(r.title)}" placeholder="Жишээ нь: Нэвтрэх хуудсыг дуусгах"></label>
          <label class="field"><span class="${i ? 'sr-only' : ''}">Хариуцагч</span>
            <select data-rf="assignee">${ui.assigneeOptions(p, r.assignee)}</select></label>
          <label class="field field-date"><span class="${i ? 'sr-only' : ''}">Хугацаа</span>
            <input type="date" data-rf="due" value="${U.esc(r.due || '')}"></label>
          <button type="button" class="icon-btn" data-action="remove-row" aria-label="Даалгаврын мөр хасах" title="Хасах">✕</button>
        </div>`
        )
        .join('');

    const scoreTotal = () => S.CRITERIA.reduce((a, c) => a + (typeof state.scores[c.key] === 'number' ? state.scores[c.key] : 0), 0);
    const stages = S.stages();

    // Баруун талын тойм: өмнөх уулзалт, төслийн товч
    const prevMeeting = existing ? prevMeetings.filter((m) => `${m.date}${m.time}` <= `${existing.date}${existing.time}`).pop() : prevMeetings[prevMeetings.length - 1];
    const clip = (t, n) => (t && t.length > n ? `${t.slice(0, n).trim()}…` : t || '');
    const asideHtml = `
      <aside class="meeting-aside">
        <section class="card side-card">
          <h3 class="side-title">${prevMeeting ? 'Өмнөх уулзалт' : 'Анхны уулзалт'}</h3>
          ${
            prevMeeting
              ? `<p class="aside-date">${U.fmtDateLong(prevMeeting.date)} <small class="muted">· ${U.relDays(prevMeeting.date)}</small></p>
                ${prevMeeting.discussion ? `<div class="aside-block"><h4>Ярилцсан</h4><p class="prose">${U.esc(clip(prevMeeting.discussion, 280))}</p></div>` : ''}
                ${prevMeeting.blockers ? `<div class="aside-block"><h4>Бэрхшээл</h4><p class="prose">${U.esc(clip(prevMeeting.blockers, 160))}</p></div>` : ''}
                ${!prevMeeting.discussion && !prevMeeting.blockers ? '<p class="muted small">Тэмдэглэл бичээгүй.</p>' : ''}
                <a class="small" href="#/p/${p.id}#m-${prevMeeting.id}" target="_blank" rel="noopener">Бүтэн тэмдэглэл ↗</a>`
              : '<p class="muted small">Энэ багтай анх уулзаж байна. Асуудал, шийдлээ тодруулж, эхний даалгавруудаа өгөөрэй.</p>'
          }
        </section>
        ${
          p.info.problem || p.info.solution || p.info.goal
            ? `<section class="card side-card">
                <h3 class="side-title">Төслийн санаа</h3>
                ${p.info.problem ? `<div class="aside-block"><h4>Асуудал</h4><p class="prose">${U.esc(clip(p.info.problem, 220))}</p></div>` : ''}
                ${p.info.solution ? `<div class="aside-block"><h4>Шийдэл</h4><p class="prose">${U.esc(clip(p.info.solution, 220))}</p></div>` : ''}
                ${p.info.goal ? `<div class="aside-block"><h4>Жилийн зорилт</h4><p class="prose">${U.esc(clip(p.info.goal, 180))}</p></div>` : ''}
              </section>`
            : ''
        }
        <p class="muted tiny aside-hint">Ctrl + Enter — хадгалах</p>
      </aside>`;

    root.innerHTML = `
      <a class="back" href="#/p/${p.id}">← ${U.esc(p.name)}</a>
      <div class="page-head">
        <div><h1>${existing ? 'Уулзалт засах' : 'Уулзалт тэмдэглэх'}</h1>
        <p class="muted">${U.esc(p.name)} · ${meetingNo === 1 ? 'Анхны уулзалт' : `${meetingNo}-р уулзалт`}</p></div>
      </div>
      <div data-draft-banner>${
        restored
          ? `<div class="banner"><div>Хадгалаагүй ноорог сэргээгдлээ${draft.savedAt ? ` (${U.esc(draft.savedAt)})` : ''}.</div>
             <button type="button" class="btn btn-sm btn-ghost" data-action="discard-draft">Ноорог устгаад шинээр эхлэх</button></div>`
          : ''
      }</div>
      <div class="meeting-layout">
      <form class="stack" data-form novalidate>
        <section class="card card-pad">
          <h2><span class="sec-num">1</span>Уулзалт</h2>
          <div class="form-grid form-grid-3">
            <label class="field"><span>Огноо</span><input type="date" data-bind="date" value="${U.esc(state.date)}" required>
              <small class="field-error" data-err="date" hidden>Огноог оруулна уу.</small></label>
            <label class="field"><span>Цаг</span><input type="time" data-bind="time" value="${U.esc(state.time)}"></label>
            <fieldset class="field"><legend>Хэлбэр</legend>
              <div class="seg">
                <label class="seg-radio"><input type="radio" name="mode" value="inperson" data-bind="mode" ${state.mode !== 'online' ? 'checked' : ''}><span>Танхимаар</span></label>
                <label class="seg-radio"><input type="radio" name="mode" value="online" data-bind="mode" ${state.mode === 'online' ? 'checked' : ''}><span>Онлайн</span></label>
              </div>
            </fieldset>
          </div>
          <div class="field"><span class="label">Ирц <span class="muted small">— ирээгүй гишүүний чагтыг авна</span></span>
            <div data-attendance>${attendanceHtml()}</div>
            <div class="inline-add">
              <label class="field"><span class="sr-only">Шинэ гишүүний нэр</span><input data-new-member placeholder="Шинэ гишүүний нэр"></label>
              <button type="button" class="btn btn-sm" data-action="add-member">+ Гишүүн нэмэх</button>
            </div>
          </div>
        </section>

        <section class="card card-pad">
          <h2><span class="sec-num">2</span>Өмнөх даалгаврын биелэлт ${toReview.length ? `<span class="muted">(${toReview.length})</span>` : ''}</h2>
          ${toReview.length ? '<p class="muted small">Дутуу эсвэл хийгээгүй даалгаврын хугацаа дараагийн уулзалт хүртэл автоматаар сунгагдана. Сонгоогүй үлдээвэл өөрчлөгдөхгүй.</p>' : ''}
          ${reviewHtml()}
        </section>

        <section class="card card-pad">
          <h2><span class="sec-num">3</span>Юу ярилцсан бэ</h2>
          <label class="field"><span>Баг юу хийснээ танилцуулсан (ахиц, демо)</span>
            <textarea data-bind="progressNote" rows="3" placeholder="Жишээ нь: Нүүр хуудасны дизайныг Figma дээр үзүүлсэн. Өгөгдлийн сангийн бүтэц бэлэн болсон.">${U.esc(state.progressNote)}</textarea></label>
          <label class="field"><span>Ярилцсан зүйл, гаргасан шийдвэр</span>
            <textarea data-bind="discussion" rows="5" placeholder="Юуг хэлэлцэж, ямар шийдвэрт хүрсэн бэ? Багшийн зөвлөгөө.">${U.esc(state.discussion)}</textarea></label>
          <label class="field"><span>Бэрхшээл, саад</span>
            <textarea data-bind="blockers" rows="2" placeholder="Баг юун дээр гацаж байна? Ямар тусламж хэрэгтэй вэ?">${U.esc(state.blockers)}</textarea></label>
        </section>

        <section class="card card-pad">
          <h2><span class="sec-num">4</span>Дараагийн уулзалт хүртэлх даалгавар</h2>
          <div class="next-date">
            <label class="field field-date"><span>Дараагийн уулзалт</span><input type="date" data-bind="nextDate" value="${U.esc(state.nextDate)}">
              <small class="field-error" data-err="nextDate" hidden>Энэ уулзалтаас хойших огноо сонгоно уу.</small></label>
            <div class="chips">
              ${[3, 7, 14].map((n) => `<button type="button" class="chip" data-action="next-preset" data-days="${n}">+${n} хоног</button>`).join('')}
            </div>
          </div>
          <div data-rows>${rowsHtml()}</div>
          <button type="button" class="btn btn-sm" data-action="add-row">+ Даалгавар нэмэх</button>
          <p class="muted small">Даалгаврын нэр дээр Enter дарвал шинэ мөр нэмэгдэнэ.</p>
        </section>

        <section class="card card-pad">
          <h2><span class="sec-num">5</span>Ахицын үнэлгээ</h2>
          <div class="form-grid">
            <label class="field"><span>Үе шат</span><select data-bind="stage">${stages
              .map((s, i) => `<option value="${i}"${state.stage === i ? ' selected' : ''}>${i + 1}. ${U.esc(s)}</option>`)
              .join('')}</select></label>
            <div class="field"><span class="label">Төсөл хэр хийгдсэн бэ (багшийн үнэлгээ)</span>
              <div class="range-row">
                <input type="range" min="0" max="100" step="5" data-bind="progressPct" value="${state.progressPct === '' ? 0 : state.progressPct}" aria-label="Ахиц, хувиар">
                <label class="sr-only" for="pp-num">Ахиц, хувь</label>
                <input type="number" id="pp-num" min="0" max="100" step="5" data-bind="progressPct" value="${U.esc(state.progressPct)}" placeholder="—"><span>%</span>
              </div></div>
          </div>
          <label class="check"><input type="checkbox" data-bind-check="scoresOn" ${state.scoresOn ? 'checked' : ''}> Удирдамжийн 5 шалгуураар үнэлэх (25 оноо)</label>
          <div class="rubric" data-rubric ${state.scoresOn ? '' : 'hidden'}>
            ${S.CRITERIA.map(
              (c) => `<label class="rubric-row"><span>${U.esc(c.label)}</span>
                <select data-score="${c.key}"><option value="">—</option>${[0, 1, 2, 3, 4, 5]
                  .map((n) => `<option value="${n}"${state.scores[c.key] === n ? ' selected' : ''}>${n}</option>`)
                  .join('')}</select></label>`
            ).join('')}
            <div class="rubric-total">Нийт: <strong data-score-total>${scoreTotal()}</strong> / 25</div>
          </div>
        </section>

        <div class="form-actions form-actions-sticky">
          <span class="muted small" data-draft-status>Ноорог автоматаар хадгалагдана</span>
          <span class="spacer"></span>
          <a class="btn" href="#/p/${p.id}">Буцах</a>
          <button type="submit" class="btn btn-primary">Уулзалт хадгалах</button>
        </div>
      </form>
      ${asideHtml}
      </div>`;

    const form = root.querySelector('[data-form]');
    const draftStatus = root.querySelector('[data-draft-status]');
    const saveDraft = U.debounce(() => {
      try {
        localStorage.setItem(key, JSON.stringify({ savedAt: `${U.fmtDate(U.today())} ${U.nowTime()}`, state }));
        draftStatus.textContent = `Ноорог хадгалагдсан ${U.nowTime()}`;
      } catch (e) {
        draftStatus.textContent = 'Ноорог хадгалж чадсангүй';
      }
    }, 400);

    const rowsEl = root.querySelector('[data-rows]');
    const renderRows = () => {
      rowsEl.innerHTML = rowsHtml();
    };
    const addRow = (focus) => {
      state.rows.push({ key: U.uid(), title: '', assignee: 'team', due: state.nextDate, dueTouched: false });
      renderRows();
      if (focus) rowsEl.querySelector('.task-input-row:last-child [data-rf="title"]').focus();
      saveDraft();
    };
    const setNextDate = (v) => {
      state.nextDate = v;
      state.rows.forEach((r) => {
        if (!r.dueTouched) {
          r.due = v;
          const inp = rowsEl.querySelector(`[data-row-key="${r.key}"] [data-rf="due"]`);
          if (inp) inp.value = v;
        }
      });
      root.querySelector('[data-err="nextDate"]').hidden = true;
    };

    const onField = (e) => {
      const t = e.target;
      if (t.dataset.bind) {
        const k = t.dataset.bind;
        if (k === 'mode' && !t.checked) return;
        let v = t.value;
        if (k === 'stage') v = Number(v);
        if (k === 'progressPct') {
          v = v === '' ? '' : Math.max(0, Math.min(100, Number(v)));
          root.querySelectorAll('[data-bind="progressPct"]').forEach((x) => {
            if (x !== t) x.value = v === '' ? (x.type === 'range' ? 0 : '') : v;
          });
        }
        if (k === 'nextDate') setNextDate(v);
        else state[k] = v;
        if (k === 'date') {
          t.removeAttribute('aria-invalid');
          root.querySelector('[data-err="date"]').hidden = true;
        }
      } else if (t.dataset.bindCheck) {
        state[t.dataset.bindCheck] = t.checked;
        if (t.dataset.bindCheck === 'scoresOn') root.querySelector('[data-rubric]').hidden = !t.checked;
      } else if (t.dataset.rf) {
        const row = state.rows.find((r) => r.key === t.closest('[data-row-key]').dataset.rowKey);
        if (!row) return;
        row[t.dataset.rf] = t.value;
        if (t.dataset.rf === 'due') row.dueTouched = true;
      } else if (t.dataset.reviewNote) {
        const id = t.dataset.reviewNote;
        state.reviews[id] = Object.assign({ outcome: null, note: '' }, state.reviews[id], { note: t.value });
      } else if (t.dataset.att) {
        state.attendance[t.dataset.att] = t.checked;
      } else if (t.dataset.score) {
        state.scores[t.dataset.score] = t.value === '' ? null : Number(t.value);
        root.querySelector('[data-score-total]').textContent = scoreTotal();
      } else {
        return;
      }
      saveDraft();
    };
    form.addEventListener('input', onField);
    form.addEventListener('change', onField);

    form.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.dataset.rf === 'title' && !e.isComposing) {
        e.preventDefault();
        const rows = Array.from(rowsEl.querySelectorAll('.task-input-row'));
        const idx = rows.indexOf(e.target.closest('.task-input-row'));
        if (idx === rows.length - 1) addRow(true);
        else rows[idx + 1].querySelector('[data-rf="title"]').focus();
      } else if ((e.ctrlKey || e.metaKey) && (e.key === 'Enter' || e.key.toLowerCase() === 's')) {
        e.preventDefault();
        form.requestSubmit();
      } else if (e.key === 'Enter' && e.target.matches('[data-new-member]')) {
        e.preventDefault();
        root.querySelector('[data-action="add-member"]').click();
      }
    });

    root.addEventListener('click', async (e) => {
      const ob = e.target.closest('[data-outcome]');
      if (ob) {
        const id = ob.dataset.task;
        const cur = state.reviews[id] || { outcome: null, note: '' };
        cur.outcome = cur.outcome === ob.dataset.outcome ? null : ob.dataset.outcome;
        state.reviews[id] = cur;
        root.querySelectorAll(`[data-outcome][data-task="${id}"]`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.outcome === cur.outcome)));
        saveDraft();
        return;
      }
      const el = e.target.closest('[data-action]');
      if (!el) return;
      const act = el.dataset.action;
      if (act === 'add-row') addRow(true);
      else if (act === 'remove-row') {
        const k = el.closest('[data-row-key]').dataset.rowKey;
        state.rows = state.rows.filter((r) => r.key !== k);
        if (!state.rows.length) state.rows.push({ key: U.uid(), title: '', assignee: 'team', due: state.nextDate, dueTouched: false });
        renderRows();
        saveDraft();
      } else if (act === 'next-preset') {
        const v = U.addDays(state.date || U.today(), Number(el.dataset.days));
        root.querySelector('[data-bind="nextDate"]').value = v;
        setNextDate(v);
        saveDraft();
      } else if (act === 'add-member') {
        const inp = root.querySelector('[data-new-member]');
        const name = inp.value.trim();
        if (!name) {
          inp.focus();
          return;
        }
        const m = { id: U.uid(), name, cls: p.info.cls || '', role: '' };
        S.updateProject(p.id, { members: p.members.concat([m]) });
        state.attendance[m.id] = true;
        inp.value = '';
        root.querySelector('[data-attendance]').innerHTML = attendanceHtml();
        rowsEl.querySelectorAll('[data-rf="assignee"]').forEach((sel) => {
          const v = sel.value;
          sel.innerHTML = ui.assigneeOptions(p, v);
        });
        ui.toast(`${name} багт нэмэгдлээ.`);
        saveDraft();
      } else if (act === 'discard-draft') {
        clearDraft(key);
        App.rerender();
      }
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const dateInp = root.querySelector('[data-bind="date"]');
      if (!U.isISODate(state.date)) {
        dateInp.setAttribute('aria-invalid', 'true');
        root.querySelector('[data-err="date"]').hidden = false;
        dateInp.focus();
        return;
      }
      if (state.nextDate && state.nextDate <= state.date) {
        root.querySelector('[data-err="nextDate"]').hidden = false;
        root.querySelector('[data-bind="nextDate"]').focus();
        return;
      }
      const attendance = {};
      p.members.forEach((m) => {
        attendance[m.id] = state.attendance[m.id] !== false;
      });
      let scores = null;
      if (state.scoresOn) {
        scores = {};
        S.CRITERIA.forEach((c) => {
          scores[c.key] = typeof state.scores[c.key] === 'number' ? state.scores[c.key] : null;
        });
      }
      const meeting = {
        projectId: p.id,
        date: state.date,
        time: state.time || '',
        mode: state.mode,
        attendance,
        progressNote: state.progressNote.trim(),
        discussion: state.discussion.trim(),
        blockers: state.blockers.trim(),
        nextDate: state.nextDate || '',
        stage: Number(state.stage),
        progressPct: state.progressPct === '' ? null : Number(state.progressPct),
        scores,
      };
      if (existing) meeting.id = existing.id;
      const reviews = toReview.map((t) => ({ taskId: t.id, outcome: (state.reviews[t.id] || {}).outcome || null, note: (state.reviews[t.id] || {}).note || '' }));
      const saved = S.saveMeeting({ meeting, reviews, taskRows: state.rows });
      clearDraft(key);
      const given = state.rows.filter((r) => r.title.trim()).length;
      ui.toast(`Уулзалт хадгалагдлаа${given ? ` · ${given} даалгавар өглөө` : ''}.`);
      location.hash = `#/p/${p.id}#m-${saved.id}`;
    });
  };
})(window.App);
