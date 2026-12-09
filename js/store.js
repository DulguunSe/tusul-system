/* Өгөгдлийн сан: энэ хөтчийн localStorage-д хадгалагдана. Supabase тохируулсан бол App.cloud сервер рүү синк хийнэ. */
(function (App) {
  'use strict';
  const U = App.util;
  const KEY = 'tusul:data:v1';

  const DEFAULT_STAGES = [
    'Санаа, асуудал тодорхойлох',
    'Төлөвлөлт, шаардлага',
    'Дизайн, прототип',
    'Хөгжүүлэлт',
    'Туршилт, сайжруулалт',
    'Танилцуулга, хамгаалалт',
  ];

  /** START UP тэмцээний удирдамжийн 8-р хэсгийн шалгуур (тус бүр 5 оноо) */
  const CRITERIA = [
    { key: 'c1', label: 'Асуудал, хэрэгцээг тодорхойлсон байдал' },
    { key: 'c2', label: 'Санааны шинэлэг, бүтээлч байдал' },
    { key: 'c3', label: 'Хэрэгжих боломж' },
    { key: 'c4', label: 'Шийдлийн оновчтой байдал' },
    { key: 'c5', label: 'Дизайн, технологийн шийдэл' },
  ];

  const PROJECT_STATUS = {
    active: 'Идэвхтэй',
    paused: 'Түр зогссон',
    done: 'Дууссан',
    dropped: 'Хаагдсан',
  };

  const OUTCOMES = {
    done: 'Хийсэн',
    partial: 'Дутуу',
    missed: 'Хийгээгүй',
    cancelled: 'Цуцалсан',
    reopen: 'Дахин нээсэн',
  };

  const INFO_FIELDS = [
    { key: 'direction', label: 'Чиглэл' },
    { key: 'solutionType', label: 'Шийдлийн төрөл' },
    { key: 'problem', label: 'Асуудал — хэнд ямар асуудал байна', long: true },
    { key: 'solution', label: 'Шийдэл — бид юу хийх вэ', long: true },
    { key: 'audience', label: 'Хэнд зориулсан, хэдэн хүн хэрэглэх', long: true },
    { key: 'novelty', label: 'Яагаад шинэлэг вэ', long: true },
    { key: 'how', label: 'Хэрхэн хийх — технологи, материал', long: true },
    { key: 'goal', label: 'Жилийн эцсийн хэмжигдэх зорилт', long: true },
    { key: 'ideaBy', label: 'Санааг гаргасан' },
    { key: 'teacherName', label: 'Санаа гаргасан багш' },
    { key: 'subject', label: 'Судлагдахуун' },
    { key: 'studentsRaw', label: 'Маягтад бичсэн сурагчид' },
    { key: 'fileLink', label: 'Илгээсэн зураг, эскиз' },
    { key: 'submittedAt', label: 'Маягт илгээсэн огноо' },
  ];

  function defaults() {
    return {
      version: 1,
      settings: {
        teacherName: '',
        schoolName: '',
        stages: DEFAULT_STAGES.slice(),
        meetingIntervalDays: 7,
        staleDays: 14,
        lastBackupAt: null,
      },
      projects: [],
      meetings: [],
      tasks: [],
    };
  }

  function normalize(d) {
    const base = defaults();
    const out = Object.assign(base, d || {});
    out.settings = Object.assign(defaults().settings, (d && d.settings) || {});
    ['projects', 'meetings', 'tasks'].forEach((k) => {
      if (!Array.isArray(out[k])) out[k] = [];
    });
    if (!Array.isArray(out.settings.stages) || !out.settings.stages.length) {
      out.settings.stages = DEFAULT_STAGES.slice();
    }
    out.projects.forEach((p) => {
      if (!Array.isArray(p.members)) p.members = [];
      if (!p.info || typeof p.info !== 'object') p.info = {};
      if (!PROJECT_STATUS[p.status]) p.status = 'active';
      if (typeof p.stage !== 'number') p.stage = 0;
    });
    out.meetings.forEach((m) => {
      if (!m.attendance || typeof m.attendance !== 'object') m.attendance = {};
    });
    out.tasks.forEach((t) => {
      if (!Array.isArray(t.history)) t.history = [];
    });
    delete out.app;
    delete out.exportedAt;
    return out;
  }

  function load() {
    let raw = null;
    try {
      raw = localStorage.getItem(KEY);
    } catch (e) {
      App.storageUnavailable = true;
    }
    if (!raw) return defaults();
    try {
      return normalize(JSON.parse(raw));
    } catch (e) {
      // Эвдэрсэн өгөгдлийг устгахгүй, тусад нь хадгалаад шинээр эхэлнэ
      try {
        localStorage.setItem(`${KEY}:corrupt:${Date.now()}`, raw);
      } catch (_) {
        /* ignore */
      }
      App.loadError = true;
      return defaults();
    }
  }

  let data = load();
  const listeners = new Set();

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
      if (App.cloud) App.cloud.changed();
      return true;
    } catch (e) {
      if (App.cloud) App.cloud.changed();
      if (App.ui) {
        App.ui.toast('Хадгалж чадсангүй. Хөтчийн санах ой дүүрсэн байж магадгүй — Тохиргоо хэсгээс нөөцөө татаж авна уу.', 'error');
      }
      return false;
    }
  }

  // Өөр таб дээр өөрчлөгдвөл шинэчилнэ
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) {
      data = load();
      listeners.forEach((fn) => fn());
    }
  });

  /* ---------- Унших ---------- */
  const project = (id) => data.projects.find((p) => p.id === id) || null;
  const meeting = (id) => data.meetings.find((m) => m.id === id) || null;
  const task = (id) => data.tasks.find((t) => t.id === id) || null;

  const meetingKey = (m) => `${m.date || ''} ${m.time || '00:00'} ${m.createdAt || ''}`;
  const meetingsOf = (pid) =>
    data.meetings.filter((m) => m.projectId === pid).sort((a, b) => meetingKey(a).localeCompare(meetingKey(b)));
  const tasksOf = (pid) => data.tasks.filter((t) => t.projectId === pid);

  function sortedHistory(t) {
    return t.history
      .map((h, i) => ({ h, i }))
      .sort((a, b) => (a.h.date || '').localeCompare(b.h.date || '') || a.i - b.i)
      .map((x) => x.h);
  }
  function lastEntry(t) {
    const hs = sortedHistory(t);
    return hs.length ? hs[hs.length - 1] : null;
  }
  function taskStatus(t) {
    const e = lastEntry(t);
    if (!e) return 'open';
    if (e.outcome === 'done') return 'done';
    if (e.outcome === 'cancelled') return 'cancelled';
    return 'open';
  }
  const isOverdue = (t) => taskStatus(t) === 'open' && !!t.due && t.due < U.today();
  const carryCount = (t) => t.history.filter((h) => h.outcome === 'partial' || h.outcome === 'missed').length;
  const taskOriginDate = (t) => {
    const m = t.meetingId && meeting(t.meetingId);
    return (m && m.date) || (t.createdAt || '').slice(0, 10);
  };

  function assigneeName(p, assignee) {
    if (!assignee || assignee === 'team') return 'Бүх баг';
    const m = p && p.members.find((x) => x.id === assignee);
    return m ? m.name : 'Хасагдсан гишүүн';
  }

  function projectStats(p) {
    const today = U.today();
    const s = data.settings;
    const ms = meetingsOf(p.id);
    const last = ms.length ? ms[ms.length - 1] : null;
    let open = 0;
    let overdue = 0;
    let done = 0;
    let cancelled = 0;
    let eligible = 0;
    let carry = 0;
    tasksOf(p.id).forEach((t) => {
      const st = taskStatus(t);
      carry += carryCount(t);
      if (st === 'cancelled') {
        cancelled++;
        return;
      }
      if (st === 'done') {
        done++;
        eligible++;
        return;
      }
      open++;
      const od = !!t.due && t.due < today;
      if (od) overdue++;
      if (od || t.history.length) eligible++;
    });
    const completion = eligible ? done / eligible : null;
    const next = last && last.nextDate ? last.nextDate : null;
    const nextMissed = !!next && next < today;
    const daysSince = last ? Math.max(0, U.diffDays(today, last.date) || 0) : null;

    // Эрсдэлийн үнэлгээ — зөвхөн идэвхтэй төсөлд
    let level = 0;
    const reasons = [];
    if (p.status !== 'active') {
      level = -1;
    } else {
      const stale = Number(s.staleDays) || 14;
      if (!last) {
        // Шинээр бүртгэсэн төслийг шууд анхааруулахгүй
        const age = U.diffDays(today, (p.createdAt || '').slice(0, 10));
        reasons.push('Уулзалт хийгээгүй');
        if (age !== null && age > stale) level = Math.max(level, 1);
      } else if (daysSince > stale * 2) {
        level = 2;
        reasons.push(`${daysSince} хоног уулзаагүй`);
      } else if (daysSince > stale) {
        level = Math.max(level, 1);
        reasons.push(`${daysSince} хоног уулзаагүй`);
      }
      if (nextMissed) {
        level = Math.max(level, 1);
        reasons.push('Товлосон уулзалт болоогүй');
      }
      if (overdue >= 3) {
        level = 2;
        reasons.push(`${overdue} даалгавар хоцорсон`);
      } else if (overdue > 0) {
        level = Math.max(level, 1);
        reasons.push(`${overdue} даалгавар хоцорсон`);
      }
      if (eligible >= 4 && completion < 0.5) {
        level = 2;
        reasons.push(`Гүйцэтгэл ${Math.round(completion * 100)}%`);
      }
    }
    const fresh = level === 0 && !last;
    const label = level === 2 ? 'Эрсдэлтэй' : level === 1 ? 'Анхаарах' : fresh ? 'Эхлээгүй' : level === 0 ? 'Хэвийн' : PROJECT_STATUS[p.status];

    return {
      meetings: ms,
      count: ms.length,
      last,
      next,
      nextMissed,
      daysSince,
      open,
      overdue,
      done,
      cancelled,
      eligible,
      completion,
      carry,
      health: { level, label, reasons, fresh },
    };
  }

  function memberStats(p) {
    const ms = meetingsOf(p.id);
    const ts = tasksOf(p.id);
    return p.members.map((m) => {
      let rec = 0;
      let present = 0;
      ms.forEach((mt) => {
        if (Object.prototype.hasOwnProperty.call(mt.attendance, m.id)) {
          rec++;
          if (mt.attendance[m.id]) present++;
        }
      });
      const mine = ts.filter((t) => t.assignee === m.id && taskStatus(t) !== 'cancelled');
      return {
        member: m,
        recorded: rec,
        present,
        attendance: rec ? present / rec : null,
        tasks: mine.length,
        done: mine.filter((t) => taskStatus(t) === 'done').length,
        overdue: mine.filter(isOverdue).length,
      };
    });
  }

  /* ---------- Өөрчлөх ---------- */
  function emit() {
    listeners.forEach((fn) => fn());
  }

  function addProject(p) {
    const now = new Date().toISOString();
    const proj = Object.assign(
      { id: U.uid(), name: '', status: 'active', stage: 0, progress: null, members: [], info: {}, links: '', notes: '', createdAt: now },
      p
    );
    data.projects.push(proj);
    save();
    return proj;
  }

  function addProjects(list) {
    const now = new Date().toISOString();
    const created = list.map((p) =>
      Object.assign(
        { id: U.uid(), name: '', status: 'active', stage: 0, progress: null, members: [], info: {}, links: '', notes: '', createdAt: now },
        p
      )
    );
    data.projects.push(...created);
    save();
    return created;
  }

  function updateProject(id, patch) {
    const p = project(id);
    if (!p) return null;
    Object.assign(p, patch, { updatedAt: new Date().toISOString() });
    save();
    return p;
  }

  function deleteProject(id) {
    data.projects = data.projects.filter((p) => p.id !== id);
    data.meetings = data.meetings.filter((m) => m.projectId !== id);
    data.tasks = data.tasks.filter((t) => t.projectId !== id);
    save();
  }

  /**
   * Уулзалтыг нэг дор хадгална.
   * payload = { meeting, reviews: [{taskId, outcome|null, note}], taskRows: [{id?, title, assignee, due}] }
   */
  function saveMeeting(payload) {
    const now = new Date().toISOString();
    const input = payload.meeting;
    let m = input.id ? meeting(input.id) : null;
    if (m) {
      Object.assign(m, input, { updatedAt: now });
    } else {
      m = Object.assign({}, input, { id: U.uid(), createdAt: now, updatedAt: now });
      data.meetings.push(m);
    }
    const mid = m.id;

    // Өмнөх даалгаврын биелэлт
    (payload.reviews || []).forEach((r) => {
      const t = task(r.taskId);
      if (!t) return;
      const idx = t.history.findIndex((h) => h.meetingId === mid);
      const prev = idx >= 0 ? t.history[idx] : null;
      // Энэ уулзалтаас өмнөх хугацаа (сунгалтыг буцаахад хэрэгтэй)
      const baseDue = prev && prev.prevDue !== undefined ? prev.prevDue : t.due;
      if (!r.outcome) {
        if (idx >= 0) t.history.splice(idx, 1);
        if (prev && prev.prevDue !== undefined) t.due = prev.prevDue;
        return;
      }
      const entry = {
        id: prev ? prev.id : U.uid(),
        meetingId: mid,
        date: m.date,
        outcome: r.outcome,
        note: (r.note || '').trim(),
      };
      // Дутуу/хийгээгүй бол хугацааг дараагийн уулзалт хүртэл сунгана
      if ((r.outcome === 'partial' || r.outcome === 'missed') && m.nextDate && (!baseDue || baseDue < m.nextDate)) {
        entry.prevDue = baseDue || '';
        t.due = m.nextDate;
      } else {
        t.due = baseDue;
      }
      if (idx >= 0) t.history[idx] = entry;
      else t.history.push(entry);
    });
    // Огноо өөрчлөгдсөн бол түүхийн огноог дагуулна
    data.tasks.forEach((t) =>
      t.history.forEach((h) => {
        if (h.meetingId === mid) h.date = m.date;
      })
    );

    // Энэ уулзалтаар өгсөн даалгавар
    const keep = new Set();
    (payload.taskRows || []).forEach((row) => {
      const title = (row.title || '').trim();
      if (!title) return;
      const existing = row.id ? task(row.id) : null;
      if (existing) {
        existing.title = title;
        existing.assignee = row.assignee || 'team';
        existing.due = row.due || '';
        keep.add(existing.id);
        return;
      }
      const t = {
        id: U.uid(),
        projectId: m.projectId,
        meetingId: mid,
        title,
        assignee: row.assignee || 'team',
        due: row.due || m.nextDate || '',
        createdAt: now,
        history: [],
      };
      data.tasks.push(t);
      keep.add(t.id);
    });
    data.tasks = data.tasks.filter((t) => !(t.meetingId === mid && !keep.has(t.id)));

    // Хамгийн сүүлийн уулзалт бол төслийн одоогийн үе шат, ахицыг шинэчилнэ
    const ms = meetingsOf(m.projectId);
    const p = project(m.projectId);
    if (p && ms.length && ms[ms.length - 1].id === mid) {
      if (typeof m.stage === 'number') p.stage = m.stage;
      if (typeof m.progressPct === 'number') p.progress = m.progressPct;
    }
    save();
    return m;
  }

  function deleteMeeting(id) {
    data.meetings = data.meetings.filter((m) => m.id !== id);
    data.tasks = data.tasks.filter((t) => t.meetingId !== id);
    data.tasks.forEach((t) => {
      const h = t.history.find((x) => x.meetingId === id);
      if (h && h.prevDue !== undefined) t.due = h.prevDue;
      t.history = t.history.filter((x) => x.meetingId !== id);
    });
    save();
  }

  function addTask(t) {
    const nt = Object.assign(
      { id: U.uid(), projectId: '', meetingId: null, title: '', assignee: 'team', due: '', createdAt: new Date().toISOString(), history: [] },
      t
    );
    data.tasks.push(nt);
    save();
    return nt;
  }

  function updateTask(id, patch) {
    const t = task(id);
    if (!t) return null;
    Object.assign(t, patch);
    save();
    return t;
  }

  function deleteTask(id) {
    data.tasks = data.tasks.filter((t) => t.id !== id);
    save();
  }

  /** Уулзалтаас гадуур төлөв өөрчлөх (жишээ нь сурагч хийснээ мэдэгдсэн) */
  function markTask(id, outcome, note) {
    const t = task(id);
    if (!t) return null;
    const entry = { id: U.uid(), meetingId: null, date: U.today(), outcome, note: note || '' };
    t.history.push(entry);
    save();
    return entry;
  }

  function removeHistoryEntry(taskId, entryId) {
    const t = task(taskId);
    if (!t) return;
    t.history = t.history.filter((h) => h.id !== entryId);
    save();
  }

  function updateSettings(patch) {
    Object.assign(data.settings, patch);
    save();
  }

  function exportBackup() {
    const payload = Object.assign({ app: 'tusul-system', exportedAt: new Date().toISOString() }, data);
    const text = JSON.stringify(payload, null, 2);
    data.settings.lastBackupAt = new Date().toISOString();
    save();
    return text;
  }

  function importBackup(obj) {
    if (!obj || !Array.isArray(obj.projects) || !Array.isArray(obj.meetings) || !Array.isArray(obj.tasks)) {
      throw new Error('Нөөцийн файл таарахгүй байна.');
    }
    data = normalize(JSON.parse(JSON.stringify(obj)));
    data.settings.lastBackupAt = new Date().toISOString();
    save();
    emit();
  }

  /** Серверээс ирсэн өгөгдлөөр солих (сервер рүү буцааж илгээхгүй) */
  function replaceData(obj) {
    data = normalize(JSON.parse(JSON.stringify(obj || {})));
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch (e) {
      /* ignore */
    }
    emit();
  }

  function resetAll() {
    data = defaults();
    save();
    emit();
  }

  App.store = {
    KEY,
    CRITERIA,
    PROJECT_STATUS,
    OUTCOMES,
    INFO_FIELDS,
    DEFAULT_STAGES,
    get data() {
      return data;
    },
    settings: () => data.settings,
    stages: () => data.settings.stages,
    projects: () => data.projects,
    project,
    meeting,
    task,
    meetingsOf,
    tasksOf,
    sortedHistory,
    lastEntry,
    taskStatus,
    isOverdue,
    carryCount,
    taskOriginDate,
    assigneeName,
    projectStats,
    memberStats,
    addProject,
    addProjects,
    updateProject,
    deleteProject,
    saveMeeting,
    deleteMeeting,
    addTask,
    updateTask,
    deleteTask,
    markTask,
    removeHistoryEntry,
    updateSettings,
    exportBackup,
    importBackup,
    replaceData,
    resetAll,
    onChange: (fn) => listeners.add(fn),
    save,
  };
})(window.App);
