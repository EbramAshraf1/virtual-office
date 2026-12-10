// ---------- app: wiring, events, persistence, 3D mount ----------
import * as S from './store.js';
import * as V from './views.js';

const app = document.getElementById('app');
const modalRoot = document.getElementById('modal-root');

let state = null;
const ui = {
  view: 'office',
  mode: (window.innerWidth < 860 || !window.WebGLRenderingContext) ? '2d' : '3d',
  role: 'owner',
  filterProject: '',
  clientProject: '',
};
let office3d = null;

function applyTheme() {
  const a = state.company.accent || '#7c9cff';
  document.documentElement.style.setProperty('--accent', a);
}
function persist() { S.save(state); }

function render() {
  applyTheme();
  const html = {
    office: () => V.viewOffice(state, ui),
    today: () => V.viewToday(state),
    tasks: () => V.viewTasks(state, ui),
    team: () => V.viewTeam(state),
    leads: () => V.viewLeads(state),
    settings: () => V.viewSettings(state, ui),
    client: () => V.viewClient(state, ui),
  }[ui.view] || (() => V.viewOffice(state, ui));

  app.innerHTML = V.topbar(state, ui) + `<main class="main">${html()}</main>` + V.tabbar(state, ui);

  if (ui.view === 'office' && ui.mode === '3d') mount3D();
  else if (office3d && office3d.detach) office3d.detach();
}

async function mount3D() {
  const el = document.getElementById('office-canvas');
  if (!el) return;
  try {
    if (!office3d) office3d = await import('./office3d.js');
    office3d.mount(el, {
      state,
      onSelect: id => openPerson(id),
      onDept: id => openModal(V.deptWorkModal(state, id)),
      onBoard: () => { ui.view = 'tasks'; render(); },
    });
  } catch (err) {
    console.warn('3D unavailable', err);
    ui.mode = '2d';
    render();
  }
}

// ---------- modal ----------
function openModal(inner) {
  modalRoot.innerHTML = `<div class="overlay" data-act="close-bg">${inner}</div>`;
  const first = modalRoot.querySelector('input,textarea,select');
  if (first && window.innerWidth >= 860) {
    setTimeout(() => {
      const ae = document.activeElement;
      if (ae && ae !== document.body && modalRoot.contains(ae)) return;
      if (document.activeElement !== document.body) return;
      first.focus();
    }, 80);
  }
}
function closeModal() { modalRoot.innerHTML = ''; }
function openPerson(id) { openModal(V.personModal(state, id)); }
function openTask(id) { openModal(V.taskForm(state, id)); }

// ---------- commit helper ----------
function commit(opts = {}) {
  persist();
  render();
  if (opts.reopen === 'person') openPerson(opts.id);
  else if (opts.reopen === 'task') openTask(opts.id);
  else if (opts.reopen === 'none') closeModal();
}

function touchMember(memberId, text) {
  const m = S.memberById(state, memberId);
  if (m) m.lastUpdate = { text, at: new Date().toISOString() };
}

// ---------- clicks ----------
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  const id = el.dataset.id;

  switch (act) {
    case 'close-bg':
      if (e.target === el) closeModal();
      return;
    case 'close': closeModal(); return;
    case 'nav': {
      ui.view = el.dataset.view;
      if (ui.view === 'client' && !ui.clientProject) ui.clientProject = (state.projects[0] || {}).id || '';
      closeModal(); render(); return;
    }
    case 'mode': ui.mode = el.dataset.mode; render(); return;
    case 'role': {
      ui.role = el.dataset.role;
      if (ui.role === 'client') ui.view = 'client';
      else if (ui.view === 'client' || ui.view === 'settings') ui.view = 'office';
      closeModal(); render(); return;
    }
    case 'open-person': openPerson(id); return;
    case 'open-task': openTask(id); return;
    case 'open-dept': openModal(V.deptWorkModal(state, id)); return;
    case 'new-person': openModal(V.memberForm(state, null)); return;
    case 'edit-person': openModal(V.memberForm(state, id)); return;
    case 'new-task': openModal(V.taskForm(state, null, el.dataset.owner)); return;
    case 'edit-dept': openModal(V.deptModal(state, id)); return;
    case 'new-lead': openModal(V.leadForm(state, null)); return;
    case 'edit-lead': openModal(V.leadForm(state, id)); return;
    case 'ai-info':
      openModal(`<div class="modal"><div class="modal-head"><h2>مساعد AI</h2><button class="x-btn" data-act="close">✕</button></div>
        <p class="small">مفيش مساعد مربوط بالمقر دلوقتي. لما تربط واحد فعليًا، هيتعلّم هنا بعلامة "مربوط" وأي شغل بيعمله هيتسجل بإنه اتعمل. التطبيق عمره ما هيقول إن حد بعت أو نفّذ حاجة وهو معملها.</p>
        <div class="modal-actions"><button class="ghost-btn" data-act="close">تمام</button></div></div>`);
      return;
    case 'set-status': {
      const t = state.tasks.find(x => x.id === id);
      if (!t) return;
      const to = el.dataset.status;
      t.status = to; t.updatedAt = new Date().toISOString();
      S.logEvent(state, `«${t.title}» اتنقلت لـ ${S.STATUS_LABEL[to]}`);
      touchMember(t.ownerId, `حدّث حالة «${t.title}» لـ ${S.STATUS_LABEL[to]}`);
      commit({ reopen: 'task', id });
      return;
    }
    case 'set-avail': return; // handled on change
    case 'del-person': {
      const m = S.memberById(state, id);
      if (!m || m.type === 'owner') return;
      const open = S.tasksOf(state, id).filter(t => t.status !== 'done');
      const msg = open.length
        ? `تحذف «${m.name}»؟ ${open.length} مهمة مفتوحة هتفضل من غير مسؤول لحد ما تحدد حد.`
        : `تحذف «${m.name}»؟`;
      if (!confirm(msg)) return;
      state.members = state.members.filter(x => x.id !== id);
      state.tasks.forEach(t => { if (t.ownerId === id) t.ownerId = ''; });
      S.logEvent(state, `اتمسح «${m.name}» من الفريق`);
      commit({ reopen: 'none' });
      return;
    }
    case 'del-task': {
      const t = state.tasks.find(x => x.id === id);
      if (!t || !confirm(`تحذف «${t.title}»؟`)) return;
      state.tasks = state.tasks.filter(x => x.id !== id);
      S.logEvent(state, `اتمسحت مهمة «${t.title}»`);
      commit({ reopen: 'none' });
      return;
    }
    case 'del-dept': {
      const d = S.deptById(state, id);
      if (!d) return;
      if (state.departments.length <= 1) { alert('لازم يفضل قسم واحد على الأقل.'); return; }
      const people = state.members.filter(m => m.deptId === id).length;
      const tasks = state.tasks.filter(t => t.deptId === id).length;
      if (!confirm(`تحذف قسم «${d.name}»؟ فيه ${people} شخص و${tasks} مهمة هيتنقلوا للقسم الأول.`)) return;
      const fallback = state.departments.find(x => x.id !== id).id;
      state.departments = state.departments.filter(x => x.id !== id);
      state.members.forEach(m => { if (m.deptId === id) m.deptId = fallback; });
      state.tasks.forEach(t => { if (t.deptId === id) t.deptId = fallback; });
      S.logEvent(state, `اتمسح قسم «${d.name}» واتنقل شغله للقسم ${S.deptName(state, fallback)}`);
      commit({ reopen: 'none' });
      return;
    }
    case 'del-project': {
      const p = S.projectById(state, id);
      if (!p || !confirm(`تحذف مشروع «${p.name}»؟ المهام هتفضل بس من غير مشروع.`)) return;
      state.projects = state.projects.filter(x => x.id !== id);
      state.tasks.forEach(t => { if (t.projectId === id) t.projectId = ''; });
      if (ui.clientProject === id) ui.clientProject = (state.projects[0] || {}).id || '';
      S.logEvent(state, `اتمسح مشروع «${p.name}»`);
      commit({ reopen: 'none' });
      return;
    }
    case 'del-lead': {
      const l = state.leads.find(x => x.id === id);
      if (!l || !confirm(`تحذف «${l.name}»؟`)) return;
      state.leads = state.leads.filter(x => x.id !== id);
      S.logEvent(state, `اتمسح عميل محتمل «${l.name}»`);
      commit({ reopen: 'none' });
      return;
    }
    case 'export': {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `virtual-office-${S.today()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      return;
    }
    case 'import': {
      const inp = document.getElementById('import-file');
      if (inp) inp.click();
      return;
    }
    case 'reset-demo': {
      if (!confirm('هيتمسح اللي على الجهاز ويرجع المقر ببياناته التجريبية. تكمل؟')) return;
      state = S.seed(); persist(); render(); return;
    }
    case 'wipe': {
      if (!confirm('هيتمسح كل حاجة على الجهاز نهائي. تكمل؟')) return;
      S.wipe();
      state = {
        version: 1,
        company: { name: '', field: '', users: 'solo', goals: ['', '', ''], accent: '#7c9cff', logo: 'م', layout: 'open' },
        showSales: false,
        departments: [{ id: 'd-main', name: 'الإدارة', color: '#7c9cff' }],
        members: [{
          id: 'm-owner', name: 'المالك (أنت)', role: 'المالك', deptId: 'd-main', type: 'owner',
          availability: 'available', demo: false, responsibilities: ['إدارة المقر'], lastUpdate: { text: 'مقر جديد', at: new Date().toISOString() },
        }],
        projects: [], tasks: [], leads: [],
        log: [{ at: new Date().toISOString(), text: 'مقر جديد فاضي' }],
      };
      persist(); render(); return;
    }
    default: return;
  }
});

// ---------- change ----------
document.addEventListener('change', e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  if (act === 'set-avail') {
    const m = S.memberById(state, el.dataset.id);
    if (!m) return;
    m.availability = el.value;
    m.lastUpdate = { text: `التوفر بقى: ${S.AVAILABILITY[el.value]}`, at: new Date().toISOString() };
    S.logEvent(state, `${m.name}: التوفر بقى ${S.AVAILABILITY[el.value]}`);
    commit({ reopen: 'person', id: m.id });
  } else if (act === 'sync-dept') {
    const form = el.closest('form[data-form="task"]');
    if (form) {
      const m = S.memberById(state, el.value);
      const deptSel = form.querySelector('select[name="deptId"]');
      if (m && deptSel) deptSel.value = m.deptId;
    }
  } else if (act === 'filter-project') {
    ui.filterProject = el.value; render();
  } else if (act === 'client-project') {
    ui.clientProject = el.value; render();
  } else if (el.id === 'import-file' && el.files && el.files[0]) {
    const fr = new FileReader();
    fr.onload = () => {
      try {
        const data = JSON.parse(String(fr.result));
        if (!data || !Array.isArray(data.departments) || !Array.isArray(data.tasks)) throw new Error('شكل الملف غلط');
        state = data;
        state.leads = state.leads || []; state.log = state.log || [];
        S.logEvent(state, 'اتعمل استيراد نسخة من ملف');
        persist(); render();
        alert('تم الاستيراد.');
      } catch (err) {
        alert('الملف مش نسخة صحيحة من المقر: ' + err.message);
      }
    };
    fr.readAsText(el.files[0]);
  }
});

// ---------- submit ----------
document.addEventListener('submit', async e => {
  const f = e.target.closest('form[data-form]');
  if (!f) return;
  e.preventDefault();
  const type = f.dataset.form;
  const id = f.dataset.id;
  const fd = new FormData(f);
  const val = k => String(fd.get(k) || '').trim();

  if (type === 'claim') {
    const k = val('key');
    if (k.length < 6) { claimGate('المفتاح قصير — ٦ حروف على الأقل.'); return; }
    if (k !== val('key2')) { claimGate('المفتاحين مش زي بعض.'); return; }
    const res = await S.claim(k);
    if (!res.ok) { claimGate('مقدرناش نحفظ المفتاح: ' + res.error); return; }
    closeModal();
    boot();
    return;
  }

  if (type === 'key') {
    const k = val('key');
    if (!k) return;
    S.setKey(k);
    closeModal();
    boot();
    return;
  }

  if (type === 'company') {
    state.company.name = val('name');
    state.company.field = val('field');
    state.company.users = val('users');
    state.company.logo = val('logo') || (val('name') || 'م').slice(0, 1);
    state.company.accent = val('accent') || '#7c9cff';
    state.company.layout = val('layout');
    state.company.goals = [val('g1'), val('g2'), val('g3')].filter(Boolean);
    state.showSales = !!fd.get('showSales');
    S.logEvent(state, 'اتحدّثت هوية المقر والإعدادات');
    commit({ reopen: 'none' });
    return;
  }

  if (type === 'member') {
    const resp = val('responsibilities').split('\n').map(s => s.trim()).filter(Boolean);
    if (id) {
      const m = S.memberById(state, id);
      if (!m) return;
      m.name = val('name') || m.name;
      m.role = val('role');
      m.deptId = val('deptId');
      if (m.type !== 'owner') m.type = val('type');
      m.availability = val('availability');
      m.responsibilities = resp;
      S.logEvent(state, `اتعدّلت بيانات «${m.name}»`);
      commit({ reopen: 'person', id: m.id });
    } else {
      const m = {
        id: S.uid('m'), name: val('name'), role: val('role'), deptId: val('deptId'),
        type: val('type') || 'demo', availability: val('availability') || 'available',
        demo: val('type') === 'demo', responsibilities: resp,
        lastUpdate: { text: 'اتضاف للمقر', at: new Date().toISOString() },
      };
      state.members.push(m);
      S.logEvent(state, `اتضاف «${m.name}» لفريق ${S.deptName(state, m.deptId)}`);
      commit({ reopen: 'person', id: m.id });
    }
    return;
  }

  if (type === 'task') {
    const ownerId = val('ownerId');
    const deptId = val('deptId');
    const title = val('title');
    if (!title) return;
    if (id) {
      const t = state.tasks.find(x => x.id === id);
      if (!t) return;
      const prevDept = t.deptId, prevOwner = t.ownerId;
      t.title = title;
      t.projectId = val('projectId');
      t.deptId = deptId;
      t.ownerId = ownerId;
      t.due = val('due');
      t.status = val('status');
      t.output = val('output');
      t.updatedAt = new Date().toISOString();
      if (deptId !== prevDept) {
        t.handoffs = t.handoffs || [];
        t.handoffs.push({
          at: new Date().toISOString(), byId: prevOwner, toDeptId: deptId, toOwnerId: ownerId,
          what: `اتنقلت من ${S.deptName(state, prevDept)} لـ ${S.deptName(state, deptId)} من شاشة التعديل`,
        });
        S.logEvent(state, `«${t.title}» اتنقلت من ${S.deptName(state, prevDept)} لـ ${S.deptName(state, deptId)}`);
        touchMember(ownerId, `استلم «${t.title}» — الخطوة الجاية عليه`);
      }
      if (ownerId !== prevOwner) touchMember(ownerId, `اتسندت له «${t.title}»`);
      S.logEvent(state, `اتعدّلت مهمة «${t.title}»`);
      commit({ reopen: 'task', id: t.id });
    } else {
      const t = {
        id: S.uid('t'), title, projectId: val('projectId'), deptId, ownerId,
        due: val('due'), status: val('status') || 'new', output: val('output'),
        demo: false, handoffs: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      };
      state.tasks.push(t);
      S.logEvent(state, `اتضافت مهمة «${title}» على ${S.memberName(state, ownerId)}`);
      touchMember(ownerId, `اتسندت له مهمة جديدة: «${title}»`);
      commit({ reopen: 'task', id: t.id });
    }
    return;
  }

  if (type === 'handoff') {
    const t = state.tasks.find(x => x.id === id);
    if (!t) return;
    const toDeptId = val('toDeptId');
    const toOwnerId = val('toOwnerId');
    const what = val('what') || 'تسليم من غير ملاحظات مكتوبة';
    t.handoffs = t.handoffs || [];
    t.handoffs.push({ at: new Date().toISOString(), byId: t.ownerId, toDeptId, toOwnerId, what });
    const fromDept = t.deptId;
    t.deptId = toDeptId;
    t.ownerId = toOwnerId;
    if (t.status === 'done') t.status = 'doing';
    t.updatedAt = new Date().toISOString();
    S.logEvent(state, `«${t.title}» اتسلّمت من ${S.deptName(state, fromDept)} لـ ${S.deptName(state, toDeptId)} — الخطوة على ${S.memberName(state, toOwnerId)}`);
    touchMember(toOwnerId, `استلم «${t.title}»: ${what}`);
    commit({ reopen: 'task', id: t.id });
    return;
  }

  if (type === 'dept' || type === 'dept-edit') {
    const name = val('name');
    const color = val('color') || '#7c9cff';
    if (!name) return;
    if (type === 'dept-edit' && id) {
      const d = S.deptById(state, id);
      if (!d) return;
      d.name = name; d.color = color;
      S.logEvent(state, `اتعدّل قسم «${name}»`);
    } else {
      state.departments.push({ id: S.uid('d'), name, color });
      S.logEvent(state, `اتضاف قسم «${name}»`);
    }
    commit({ reopen: 'none' });
    return;
  }

  if (type === 'project') {
    const name = val('name');
    if (!name) return;
    state.projects.push({ id: S.uid('p'), name });
    if (!ui.clientProject) ui.clientProject = state.projects[state.projects.length - 1].id;
    S.logEvent(state, `اتضاف مشروع «${name}»`);
    commit({ reopen: 'none' });
    return;
  }

  if (type === 'lead') {
    const data = {
      name: val('name'), stage: val('stage'), lastContact: val('lastContact'),
      nextAction: val('nextAction'), nextDate: val('nextDate'),
    };
    if (id) {
      const l = state.leads.find(x => x.id === id);
      if (!l) return;
      Object.assign(l, data);
      S.logEvent(state, `اتعدّل عميل محتمل «${l.name}»`);
    } else {
      state.leads.push({ id: S.uid('l'), demo: false, ...data });
      S.logEvent(state, `اتضاف عميل محتمل «${data.name}»`);
    }
    commit({ reopen: 'none' });
    return;
  }
});

document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

// ---------- boot ----------
function keyGate(msg) {
  document.getElementById('modal-root').innerHTML = `<div class="overlay"><div class="modal">
    <div class="modal-head"><h2>مفتاح المقر</h2></div>
    <p class="small muted" style="margin-bottom:10px">المقر ده محتاج المفتاح اللي معاك عشان يفتح قاعدة البيانات. المفتاح بيتحفظ على الجهاز ده بعد أول مرة.</p>
    ${msg ? `<div class="banner warn" style="margin-bottom:10px"><span>⚠️</span><div>${msg}</div></div>` : ''}
    <form data-form="key">
      <label class="field"><span>مفتاح المقر</span><input type="text" name="key" autocomplete="off" required></label>
      <div class="modal-actions"><button class="primary-btn" type="submit">افتح المقر</button></div>
    </form>
  </div></div>`;
}

function claimGate(msg) {
  document.getElementById('modal-root').innerHTML = `<div class="overlay"><div class="modal">
    <div class="modal-head"><h2>اختار مفتاح للمقر</h2></div>
    <p class="small muted" style="margin-bottom:10px">دي أول مرة يفتح فيها المقر. اختار مفتاح من عندك (٦ حروف على الأقل) — هو اللي هيحمي بياناتك، وهتحتاجه على الموبايل واللاب. مش بنبعته لأي حد، وبيتحفظ مشفّر على السيرفر.</p>
    ${msg ? `<div class="banner warn" style="margin-bottom:10px"><span>⚠️</span><div>${msg}</div></div>` : ''}
    <form data-form="claim">
      <label class="field"><span>المفتاح</span><input type="text" name="key" autocomplete="off" required minlength="6"></label>
      <label class="field"><span>اكتبه تاني</span><input type="text" name="key2" autocomplete="off" required minlength="6"></label>
      <div class="modal-actions"><button class="primary-btn" type="submit">افتح المقر</button></div>
    </form>
  </div></div>`;
}

async function boot() {
  state = await S.load();
  if (state && state.needClaim) { claimGate(); return; }
  if (state && state.needKey) { keyGate(''); return; }
  if (!ui.clientProject) ui.clientProject = (state.projects[0] || {}).id || '';
  render();
  if (state && state.offline) {
    const chip = document.getElementById('sync-chip');
    if (chip) { chip.textContent = 'مش متزامن'; chip.style.color = 'var(--bad)'; }
  }
}

document.addEventListener('vo-saved', e => {
  const chip = document.getElementById('sync-chip');
  if (!chip) return;
  if (e.detail && e.detail.error) { chip.textContent = 'مش متزامن'; chip.style.color = 'var(--bad)'; }
  else { chip.textContent = 'متزامن'; chip.style.color = 'var(--ok)'; }
});

window.__vo = { get state() { return state; }, ui, render, persist, reload: boot };
boot();
