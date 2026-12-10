// ---------- views: HTML for every screen ----------
import {
  esc, STATUSES, STATUS_LABEL, NEXT_STATUS, MEMBER_TYPES, AVAILABILITY,
  memberById, deptById, projectById, memberName, deptName, projectName,
  openTasks, tasksOf, deptColor, stats, dueLabel, fmtTime, dayDiff, today,
} from './store.js';

const ICONS = {
  office: '<path d="M3 21V9l9-5 9 5v12"/><path d="M9 21v-7h6v7"/>',
  today: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 11h18"/>',
  tasks: '<rect x="3" y="4" width="5" height="16" rx="1.2"/><rect x="10" y="4" width="5" height="10" rx="1.2"/><rect x="17" y="4" width="4" height="13" rx="1.2"/>',
  team: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><circle cx="17.5" cy="9" r="2.3"/><path d="M15.5 14.8c2.6.3 4.5 2.2 4.5 4.4"/>',
  leads: '<path d="M3 17l5-5 4 3 6-7"/><path d="M15 8h4v4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8"/>',
};
const icon = id => `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[id] || ''}</svg>`;

const NAV = [
  { id: 'office', label: 'المقر', short: 'المقر' },
  { id: 'today', label: 'لوحة اليوم', short: 'اليوم' },
  { id: 'tasks', label: 'المهام', short: 'المهام' },
  { id: 'team', label: 'الفريق', short: 'الفريق' },
  { id: 'leads', label: 'العملاء المحتملون', short: 'العملاء' },
  { id: 'settings', label: 'الإعدادات', short: 'الإعدادات' },
];

export function visibleNav(s, ui) {
  if (ui.role === 'client') return NAV.filter(n => n.id === 'client');
  let items = NAV.slice();
  if (!s.showSales) items = items.filter(n => n.id !== 'leads');
  if (ui.role === 'team') items = items.filter(n => n.id !== 'settings' && n.id !== 'leads');
  return items;
}

export function topbar(s, ui) {
  const name = s.company.name || 'مقر [اسم الشركة]';
  const sub = s.company.field || 'حدّد المجال من الإعدادات';
  const items = visibleNav(s, ui);
  return `<header class="topbar">
    <div class="brand">
      <div class="logo" style="background:linear-gradient(160deg,${esc(s.company.accent)},#4c6ef5)">${esc(s.company.logo || name.slice(0, 1))}</div>
      <div class="brand-txt"><b>${esc(name)}</b><span>${esc(sub)}</span></div>
    </div>
    <div class="spacer"></div>
    <nav class="nav">${items.map(n => `<button data-act="nav" data-view="${n.id}" class="${ui.view === n.id ? 'on' : ''}">${n.label}</button>`).join('')}</nav>
    <span class="chip" id="sync-chip" title="حالة الحفظ على السيرفر">متزامن</span>
    <button class="ghost-btn hide-sm" data-act="nav" data-view="client">بوابة العميل</button>
    ${ui.role === 'owner' ? '<button class="primary-btn" data-act="new-task">+ مهمة</button>' : ''}
  </header>`;
}

export function tabbar(s, ui) {
  const items = visibleNav(s, ui);
  return `<nav class="tabbar" style="grid-template-columns:repeat(${items.length},1fr)">${items.map(n => `<button data-act="nav" data-view="${n.id}" class="${ui.view === n.id ? 'on' : ''}"><span class="ic">${icon(n.id)}</span><span>${n.short || n.label}</span></button>`).join('')}</nav>`;
}

function avatar(m, s, size = '') {
  const c = deptColor(s, m.deptId);
  const initials = (m.name || '؟').trim().slice(0, 1);
  return `<span class="avatar ${size}" style="background:${esc(c)}">${esc(initials)}</span>`;
}
export function typeChip(m) {
  const cls = m.type === 'owner' ? 'owner' : m.type === 'demo' ? 'demo' : m.type === 'ai' ? 'ai' : 'account';
  return `<span class="chip ${cls}">${MEMBER_TYPES[m.type] || 'عضو'}</span>`;
}

// ---------- office ----------
export function viewOffice(s, ui) {
  return `<div class="page-head">
      <h1>المقر</h1>
      <div class="sub">اضغط على أي شخص أو قسم تشوف شغله. شكل المقر ولونه من الإعدادات.</div>
    </div>
    <div class="office-wrap mode-${ui.mode}">
      <div>
        <div class="view-toggle">
          <button data-act="mode" data-mode="3d" class="${ui.mode === '3d' ? 'on' : ''}">3D</button>
          <button data-act="mode" data-mode="2d" class="${ui.mode === '2d' ? 'on' : ''}">2D</button>
          <span class="tiny muted">${ui.mode === '3d' ? 'اسحب بالماوس أو بإصبعك للفّ حول المكتب · اضغط على شخص أو قسم' : 'مخطط 2D — نفس الوظائف وأخف على الموبايل'}</span>
        </div>
        ${ui.mode === '3d'
          ? '<div class="stage"><div id="office-canvas"></div></div>'
          : `<div class="plan-wrap">${plan2d(s)}</div>`}
      </div>
      <aside class="side">
        <div class="card">
          <h3>تنقل سريع</h3>
          ${s.departments.map(d => {
            const ms = s.members.filter(m => m.deptId === d.id);
            return `<div class="dept-block">
              <div class="dh"><span class="dot" style="background:${esc(d.color)}"></span>${esc(d.name)}
                <button class="mini-btn" style="margin-inline-start:auto" data-act="open-dept" data-id="${d.id}">الشغل</button></div>
              <div class="people-chips">${ms.length ? ms.map(m => `<button class="pchip" data-act="open-person" data-id="${m.id}">${esc(m.name)}</button>`).join('') : '<span class="tiny muted">مفيش حد في القسم ده</span>'}</div>
            </div>`;
          }).join('')}
        </div>
        <div class="card">
          <h3>لوحة المهام</h3>
          ${miniStats(s)}
        </div>
      </aside>
    </div>`;
}

function miniStats(s) {
  const st = stats(s);
  return `<div class="mini-stats">
    <div class="stat"><b style="color:var(--bad)">${st.overdue}</b><span>متأخر</span></div>
    <div class="stat"><b style="color:var(--warn)">${st.today}</b><span>مستحق اليوم</span></div>
    <div class="stat"><b style="color:var(--accent)">${st.review}</b><span>بانتظار المراجعة</span></div>
    <div class="stat"><b style="color:var(--ok)">${st.done}</b><span>مكتملة</span></div>
  </div>`;
}

export function plan2d(s) {
  const fixed = `
    <div class="zone fixed"><div class="zt"><span class="bar" style="background:#64748b"></span>الاستقبال</div>
      <div class="tiny muted">مدخل المقر — هنا بتستقبل العملاء وأي حد جديد.</div></div>
    <div class="zone fixed"><div class="zt"><span class="bar" style="background:#64748b"></span>غرفة الاجتماعات</div>
      <div class="tiny muted">مكان مراجعة التسليم وقرارات الأسبوع.</div></div>
    <div class="zone fixed" data-act="nav" data-view="tasks"><div class="zt"><span class="bar" style="background:#64748b"></span>لوحة المهام</div>
      ${miniStats(s)}</div>`;
  return `<div class="plan">${s.departments.map(d => {
    const ms = s.members.filter(m => m.deptId === d.id);
    return `<div class="zone">
      <div class="zt"><span class="bar" style="background:${esc(d.color)}"></span>${esc(d.name)}
        <button class="mini-btn" style="margin-inline-start:auto" data-act="open-dept" data-id="${d.id}">الشغل</button></div>
      <div class="people-chips">${ms.length ? ms.map(m => `<button class="pchip" data-act="open-person" data-id="${m.id}">${avatar(m, s)}${esc(m.name)}</button>`).join('') : '<span class="tiny muted">مفيش حد في القسم ده</span>'}</div>
    </div>`;
  }).join('')}${fixed}</div>`;
}

// ---------- today ----------
export function viewToday(s) {
  const open = openTasks(s);
  const overdue = open.filter(t => t.due && dayDiff(t.due) < 0);
  const dueToday = open.filter(t => t.due && dayDiff(t.due) === 0);
  const review = s.tasks.filter(t => t.status === 'review');
  const noOwner = open.filter(t => !memberById(s, t.ownerId));
  const leadToday = (s.showSales ? s.leads : []).filter(l => l.nextDate && dayDiff(l.nextDate) <= 0);

  const row = t => `<div class="rowitem" data-act="open-task" data-id="${t.id}">
      <span class="dot" style="background:${esc(deptColor(s, t.deptId))};margin-top:7px"></span>
      <div class="body"><div class="t">${esc(t.title)}</div>
        <div class="m">${esc(projectName(s, t.projectId))} · ${esc(memberName(s, t.ownerId))} · ${esc(dueLabel(t.due))}</div></div>
      <span class="chip st-${t.status}">${STATUS_LABEL[t.status]}</span>
    </div>`;

  return `<div class="page-head"><h1>لوحة اليوم</h1><div class="sub">${esc(new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date()))}</div></div>
    <div class="today-grid">
      <div class="group"><h3><span class="dot" style="background:var(--bad)"></span>متأخر<span class="n">${overdue.length}</span></h3>
        ${overdue.length ? overdue.map(row).join('') : '<div class="empty">مفيش حاجة متأخرة</div>'}</div>
      <div class="group"><h3><span class="dot" style="background:var(--warn)"></span>مستحق اليوم<span class="n">${dueToday.length}</span></h3>
        ${dueToday.length ? dueToday.map(row).join('') : '<div class="empty">مفيش حاجة مستحقة النهارده</div>'}</div>
      <div class="group"><h3><span class="dot" style="background:var(--accent)"></span>بانتظار قرارك<span class="n">${review.length}</span></h3>
        ${review.length ? review.map(row).join('') : '<div class="empty">مفيش حاجة مستنية اعتمادك</div>'}
        ${review.length ? `<div class="tiny muted" style="margin-top:8px">افتح المهمة واعتمدها كمكتملة، أو رجّعها قيد التنفيذ.</div>` : ''}</div>
      ${noOwner.length ? `<div class="group"><h3><span class="dot" style="background:#94a3b8"></span>من غير مسؤول<span class="n">${noOwner.length}</span></h3>${noOwner.map(row).join('')}</div>` : ''}
      ${s.showSales ? `<div class="group"><h3><span class="dot" style="background:#f687b3"></span>متابعات عملاء النهارده<span class="n">${leadToday.length}</span></h3>
        ${leadToday.length ? leadToday.map(l => `<div class="rowitem" data-act="nav" data-view="leads"><div class="body"><div class="t">${esc(l.name)}</div>
          <div class="m">${esc(l.stage)} · ${esc(l.nextAction)}</div></div><span class="chip">${esc(dueLabel(l.nextDate))}</span></div>`).join('') : '<div class="empty">مفيش متابعة مستحقة</div>'}</div>` : ''}
    </div>`;
}

// ---------- tasks ----------
export function taskCard(s, t) {
  const diff = t.due ? dayDiff(t.due) : null;
  const cls = t.status !== 'done' && diff !== null && diff < 0 ? 'overdue' : t.status !== 'done' && diff === 0 ? 'today' : '';
  return `<div class="task ${cls}" data-act="open-task" data-id="${t.id}">
    <div class="tt">${esc(t.title)}</div>
    <div class="meta">
      <span class="chip">${esc(projectName(s, t.projectId))}</span>
      <span class="chip" style="border-color:${esc(deptColor(s, t.deptId))}55">${esc(deptName(s, t.deptId))}</span>
      ${t.demo ? '<span class="chip demo">تجريبي</span>' : ''}
    </div>
    <div class="foot">
      <span class="tiny muted">${esc(memberName(s, t.ownerId))}</span>
      <span class="tiny" style="color:${cls === 'overdue' ? 'var(--bad)' : cls === 'today' ? 'var(--warn)' : 'var(--muted)'}">${esc(dueLabel(t.due))}</span>
    </div>
  </div>`;
}

export function viewTasks(s, ui) {
  const list = ui.filterProject ? s.tasks.filter(t => t.projectId === ui.filterProject) : s.tasks;
  return `<div class="page-head"><h1>المهام</h1>
      <div class="sub">${s.tasks.length} مهمة · ${openTasks(s).length} مفتوحة</div>
      <div class="spacer"></div>
      <button class="primary-btn" data-act="new-task">+ مهمة جديدة</button>
    </div>
    <div class="filters">
      <select data-act="filter-project" style="max-width:230px">
        <option value="">كل المشاريع</option>
        ${s.projects.map(p => `<option value="${p.id}" ${ui.filterProject === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
      </select>
      <span class="chip">اسحب مش لازم — كل مهمة ليها أزرار النقل</span>
    </div>
    <div class="board">
      ${STATUSES.map(st => `<div class="col">
        <div class="col-head"><span>${st.label}</span><span class="n">${list.filter(t => t.status === st.id).length}</span></div>
        ${list.filter(t => t.status === st.id).map(t => taskCard(s, t)).join('') || '<div class="tiny muted" style="padding:8px 4px">فاضي</div>'}
      </div>`).join('')}
    </div>`;
}

// ---------- team ----------
export function viewTeam(s) {
  return `<div class="page-head"><h1>الفريق</h1>
      <div class="sub">${s.members.length} شخص · ${s.members.filter(m => m.demo).length} منهم أدوار تجريبية</div>
      <div class="spacer"></div>
      <button class="primary-btn" data-act="new-person">+ إضافة عضو</button>
    </div>
    <div class="banner grey" style="margin-bottom:12px">
      <span>ⓘ</span><div>الأدوار دي أسماء وهمية للعرض بس: عدّلها بأسماء فريقك الحقيقي أو امسحها. الشخص اللي ليه حساب حقيقي بيتعلّم "عضو بحساب"، واللي للعرض بس "شخصية تجريبية".</div>
    </div>
    <div class="team-grid">
      ${s.members.map(m => {
        const ts = tasksOf(s, m.id).filter(t => t.status !== 'done');
        return `<div class="pcard" data-act="open-person" data-id="${m.id}">
          <div class="top">${avatar(m, s, 'lg')}
            <div style="min-width:0"><div class="nm">${esc(m.name)}</div><div class="rl">${esc(m.role)} · ${esc(deptName(s, m.deptId))}</div></div>
          </div>
          <div class="row wrap" style="gap:5px;margin-bottom:7px">
            ${typeChip(m)}
            <span class="chip"><span class="dot" style="background:${m.availability === 'available' ? 'var(--ok)' : m.availability === 'busy' ? 'var(--warn)' : 'var(--muted)'}"></span>${AVAILABILITY[m.availability] || '—'}</span>
          </div>
          <div class="tiny muted">${ts.length} مهمة مفتوحة · آخر تحديث: ${esc(m.lastUpdate && m.lastUpdate.at ? fmtTime(m.lastUpdate.at) : '—')}</div>
        </div>`;
      }).join('')}
      <div class="pcard" style="border-style:dashed;opacity:.75" data-act="ai-info">
        <div class="top"><span class="avatar lg" style="background:#94a3b8">AI</span>
          <div><div class="nm">مساعد AI</div><div class="rl">غير مربوط</div></div></div>
        <div class="tiny muted">مفيش مساعد مربوط بالمقر دلوقتي. لو ربطته بعدين، أي شغل بيعمله هيتعلّم هنا إنه منفّذ فعلًا.</div>
      </div>
    </div>`;
}

// ---------- leads ----------
export function viewLeads(s) {
  if (!s.showSales) return `<div class="page-head"><h1>العملاء المحتملون</h1></div>
    <div class="empty">القسم مخفي لأن أهداف المقر مش فيها مبيعات. تقدر تظهره من الإعدادات.</div>`;
  return `<div class="page-head"><h1>العملاء المحتملون</h1><div class="sub">${s.leads.length} سجل</div>
      <div class="spacer"></div><button class="primary-btn" data-act="new-lead">+ عميل محتمل</button></div>
    <div class="card" style="overflow:auto">
      <table><thead><tr><th>الاسم</th><th>المرحلة</th><th>آخر تواصل</th><th>الإجراء التالي</th><th>موعده</th><th></th></tr></thead>
      <tbody>${s.leads.length ? s.leads.map(l => `<tr>
        <td>${esc(l.name)} ${l.demo ? '<span class="chip demo">تجريبي</span>' : ''}</td>
        <td>${esc(l.stage)}</td><td class="muted">${esc(l.lastContact ? dueLabel(l.lastContact) : '—')}</td>
        <td>${esc(l.nextAction)}</td><td class="muted">${esc(dueLabel(l.nextDate))}</td>
        <td><button class="mini-btn" data-act="edit-lead" data-id="${l.id}">تعديل</button></td></tr>`).join('')
        : '<tr><td colspan="6"><div class="empty">مفيش عملاء محتملين مسجّلين</div></td></tr>'}</tbody></table>
    </div>`;
}

// ---------- client portal ----------
export function viewClient(s, ui) {
  const pid = ui.clientProject || (s.projects[0] || {}).id;
  const p = projectById(s, pid);
  const tasks = s.tasks.filter(t => t.projectId === pid);
  return `<div class="page-head"><h1>بوابة العميل</h1>
      <div class="sub">محاكاة لعرض العميل: مشروعه ومخرجاته بس.</div>
      <div class="spacer"></div>
      <select data-act="client-project" style="max-width:240px">
        ${s.projects.map(x => `<option value="${x.id}" ${x.id === pid ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}
      </select>
    </div>
    <div class="banner" style="margin-bottom:12px"><span>👁️</span><div><b>محاكاة فقط:</b> دي معاينة للشكل، مفيش بوابة عميل حقيقية ولا تسجيل دخول. الشكل ده بيخفي أسماء الفريق الداخلي وملاحظات التسليم ويسيب المخرج وحالته.</div></div>
    ${p ? `<div class="card"><h2 style="margin-bottom:4px">${esc(p.name)}</h2>
      <div class="tiny muted" style="margin-bottom:12px">${tasks.filter(t => t.status === 'done').length} من ${tasks.length} مخرج اتسلّم</div>
      ${tasks.length ? tasks.map(t => `<div class="rowitem">
        <div class="body"><div class="t">${esc(t.output || t.title)}</div>
        <div class="m">${esc(dueLabel(t.due))}</div></div>
        <span class="chip st-${t.status}">${t.status === 'done' ? 'اتسلّم' : t.status === 'review' ? 'تحت المراجعة' : 'شغال عليه'}</span>
      </div>`).join('') : '<div class="empty">مفيش مخرجات مسجّلة للمشروع ده</div>'}
    </div>` : '<div class="empty">مفيش مشاريع. ضيف مشروع من الإعدادات.</div>'}`;
}

// ---------- settings ----------
export function viewSettings(s, ui) {
  const integrations = [
    ['تقويم جوجل', 'مواعيد الاجتماعات والتسليم'],
    ['Notion', 'مزامنة المهام والمشاريع'],
    ['GitHub', 'متابعة الشغل التقني'],
    ['واتساب', 'إشعارات الفريق'],
    ['CRM', 'العملاء المحتملون والصفقات'],
    ['ملفات جوجل', 'المخرجات والملفات'],
  ];
  return `<div class="page-head"><h1>الإعدادات</h1><div class="sub">كل حاجة هنا بتتحفظ على الجهاز فورًا</div></div>

  <div class="card">
    <h2 style="margin-bottom:10px">هوية المقر</h2>
    <form data-form="company">
      <div class="grid2">
        <label class="field"><span>اسم الشركة أو المشروع</span><input type="text" name="name" value="${esc(s.company.name)}" placeholder="مثال: شركة النور للخدمات"></label>
        <label class="field"><span>المجال / اللي بنبيعه</span><input type="text" name="field" value="${esc(s.company.field)}" placeholder="مثال: خدمات تصميم وتطوير"></label>
        <label class="field"><span>مين اللي بيستخدم المقر</span>
          <select name="users">
            <option value="solo" ${s.company.users === 'solo' ? 'selected' : ''}>أنا وحدي</option>
            <option value="team" ${s.company.users === 'team' ? 'selected' : ''}>أنا وفريق</option>
            <option value="team_clients" ${s.company.users === 'team_clients' ? 'selected' : ''}>فريق وعملاء</option>
          </select></label>
        <label class="field"><span>حرف الشعار واللون</span>
          <div class="row"><input type="text" name="logo" maxlength="2" value="${esc(s.company.logo)}" style="max-width:70px">
          <input type="color" name="accent" value="${esc(s.company.accent)}" style="height:40px;padding:2px"></div></label>
      </div>
      <div class="grid2">
        <label class="field"><span>هدف ١</span><input type="text" name="g1" value="${esc(s.company.goals[0] || '')}"></label>
        <label class="field"><span>هدف ٢</span><input type="text" name="g2" value="${esc(s.company.goals[1] || '')}"></label>
      </div>
      <label class="field"><span>هدف ٣</span><input type="text" name="g3" value="${esc(s.company.goals[2] || '')}"></label>
      <div class="grid2">
        <label class="field"><span>تنظيم المقر (شكل الـ 3D)</span>
          <select name="layout">
            <option value="open" ${s.company.layout === 'open' ? 'selected' : ''}>مفتوح</option>
            <option value="rooms" ${s.company.layout === 'rooms' ? 'selected' : ''}>أقسام منفصلة</option>
          </select></label>
        <label class="field"><span>قسم العملاء المحتملين</span>
          <label class="row" style="padding-top:9px"><input type="checkbox" name="showSales" ${s.showSales ? 'checked' : ''} style="width:auto"> <span class="small">اعرضه في المقر</span></label></label>
      </div>
      <button class="primary-btn" type="submit">حفظ هوية المقر</button>
    </form>
  </div>

  <div class="card">
    <h2 style="margin-bottom:10px">الأقسام</h2>
    ${s.departments.map(d => `<div class="row" style="padding:7px 0;border-bottom:1px solid var(--line)">
      <span class="dot" style="background:${esc(d.color)}"></span>
      <b style="font-size:13.5px">${esc(d.name)}</b>
      <span class="tiny muted">${s.members.filter(m => m.deptId === d.id).length} شخص · ${s.tasks.filter(t => t.deptId === d.id && t.status !== 'done').length} مهمة</span>
      <div class="spacer"></div>
      <button class="mini-btn" data-act="edit-dept" data-id="${d.id}">تعديل</button>
      <button class="mini-btn" data-act="del-dept" data-id="${d.id}">حذف</button>
    </div>`).join('')}
    <form data-form="dept" class="row" style="margin-top:11px;gap:8px">
      <input type="text" name="name" placeholder="اسم قسم جديد" style="flex:1">
      <input type="color" name="color" value="#7c9cff" style="width:52px;height:40px;padding:2px">
      <button class="ghost-btn" type="submit">إضافة</button>
    </form>
  </div>

  <div class="card">
    <h2 style="margin-bottom:10px">المشاريع</h2>
    ${s.projects.map(p => `<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line)">
      <b style="font-size:13.5px">${esc(p.name)}</b>
      <span class="tiny muted">${s.tasks.filter(t => t.projectId === p.id).length} مهمة</span>
      <div class="spacer"></div>
      <button class="mini-btn" data-act="del-project" data-id="${p.id}">حذف</button></div>`).join('')}
    <form data-form="project" class="row" style="margin-top:11px;gap:8px">
      <input type="text" name="name" placeholder="اسم مشروع جديد" style="flex:1">
      <button class="ghost-btn" type="submit">إضافة</button>
    </form>
  </div>

  <div class="card">
    <h2 style="margin-bottom:6px">الصلاحيات</h2>
    <p class="small muted" style="margin-bottom:10px">المالك بيدير كل حاجة. الفريق بيشوف الشغل المسموح له. العميل بيشوف مشروعه ومخرجاته بس.</p>
    <div class="row wrap">
      <span class="small">محاكاة الدور — معاينة كـ:</span>
      ${['owner', 'team', 'client'].map(r => `<button class="mini-btn ${ui.role === r ? 'primary-btn' : ''}" data-act="role" data-role="${r}">${r === 'owner' ? 'المالك' : r === 'team' ? 'عضو فريق' : 'عميل'}</button>`).join('')}
    </div>
    <div class="banner warn" style="margin-top:10px"><span>⚠️</span><div><b>محاكاة فقط:</b> مفيش تسجيل دخول ولا حسابات فريق في النسخة دي، والأدوار دي بتغيّر الشاشة اللي انت شايفها بس. الحماية الفعلية إنك متديش حد الجهاز أو ملف البيانات.</div></div>
  </div>

  <div class="card">
    <h2 style="margin-bottom:10px">التكاملات</h2>
    <div class="banner grey" style="margin-bottom:10px"><span>🔌</span><div>كل التكاملات دي مش مربوطة. التطبيق مش بيبعت رسالة ولا بينشر محتوى ولا بيغيّر أي بيانات بره، وأي ربط هيحتاج موافقتك.</div></div>
    ${integrations.map(([n, d]) => `<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line)">
      <div style="flex:1"><b style="font-size:13.5px">${n}</b><div class="tiny muted">${d}</div></div>
      <button class="mini-btn" disabled>غير مربوط</button></div>`).join('')}
  </div>

  <div class="card">
    <h2 style="margin-bottom:10px">البيانات</h2>
    <p class="small muted" style="margin-bottom:6px">البيانات بتتحفظ في قاعدة بيانات على السيرفر، فهي نفسها على الموبايل واللاب. تصدير واستيراد للنسخ الاحتياطي.</p>
    <p class="small" style="margin-bottom:10px">اللي جاي مع التطبيق ده <b>نموذج تجريبي</b> بس — عدّله أو امسحه. اللي بتكتبه هنا بيتحفظ على السيرفر تحت مفتاحك.</p>
    <div class="row wrap">
      <button class="ghost-btn" data-act="export">تصدير نسخة (JSON)</button>
      <button class="ghost-btn" data-act="import">استيراد نسخة</button>
      <button class="ghost-btn" data-act="reset-demo">رجّع البيانات التجريبية</button>
      <button class="danger-btn" data-act="wipe">امسح كل حاجة</button>
    </div>
    <input type="file" id="import-file" accept="application/json" style="display:none">
    <div class="divider"></div>
    <div class="tiny muted">آخر ${Math.min(s.log.length, 8)} حدث:</div>
    <ul class="list-tight" style="margin-top:6px">${s.log.slice(0, 8).map(l => `<li><span>${esc(l.text)} <span class="muted">· ${esc(fmtTime(l.at))}</span></span></li>`).join('')}</ul>
  </div>`;
}

// ---------- modals ----------
export function personModal(s, id) {
  const m = memberById(s, id);
  if (!m) return '<div class="modal">الشخص مش موجود</div>';
  const ts = tasksOf(s, m.id);
  const open = ts.filter(t => t.status !== 'done');
  return `<div class="modal">
    <div class="modal-head">
      <span class="avatar lg" style="background:${esc(deptColor(s, m.deptId))}">${esc((m.name || '؟').slice(0, 1))}</span>
      <div style="flex:1;min-width:0"><h2>${esc(m.name)}</h2>
        <div class="tiny muted">${esc(m.role)} · ${esc(deptName(s, m.deptId))}</div></div>
      <button class="x-btn" data-act="close">✕</button>
    </div>
    <div class="row wrap" style="gap:6px;margin-bottom:12px">${typeChip(m)}
      ${m.type === 'demo' ? '<span class="chip">دور للعرض — قابل للمسح والتعديل</span>' : ''}
      ${m.type === 'ai' ? '<span class="chip ai">مش مربوط بأي خدمة</span>' : ''}
    </div>
    <label class="field"><span>التوفر (يدوي)</span>
      <select data-act="set-avail" data-id="${m.id}">
        ${Object.entries(AVAILABILITY).map(([k, v]) => `<option value="${k}" ${m.availability === k ? 'selected' : ''}>${v}</option>`).join('')}
      </select></label>
    <div class="divider"></div>
    <h3 style="font-size:13px;margin-bottom:6px">المسؤوليات</h3>
    ${m.responsibilities && m.responsibilities.length ? `<ul class="list-tight">${m.responsibilities.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : '<div class="tiny muted">مفيش مسؤوليات مكتوبة</div>'}
    <div class="divider"></div>
    <h3 style="font-size:13px;margin-bottom:6px">المهام الحالية (${open.length})</h3>
    ${open.length ? open.map(t => `<div class="rowitem" data-act="open-task" data-id="${t.id}">
      <div class="body"><div class="t">${esc(t.title)}</div><div class="m">${esc(projectName(s, t.projectId))} · ${esc(dueLabel(t.due))}</div></div>
      <span class="chip st-${t.status}">${STATUS_LABEL[t.status]}</span></div>`).join('') : '<div class="tiny muted">مفيش مهام مفتوحة</div>'}
    <div class="divider"></div>
    <h3 style="font-size:13px;margin-bottom:6px">آخر تحديث</h3>
    <div class="small">${esc(m.lastUpdate && m.lastUpdate.text ? m.lastUpdate.text : 'لسه مفيش تحديث')}
      <span class="muted tiny">${m.lastUpdate && m.lastUpdate.at ? '· ' + esc(fmtTime(m.lastUpdate.at)) : ''}</span></div>
    <div class="modal-actions">
      <button class="primary-btn" data-act="edit-person" data-id="${m.id}">تعديل البيانات</button>
      <button class="ghost-btn" data-act="new-task" data-owner="${m.id}">أسند له مهمة</button>
      ${m.type === 'owner' ? '' : `<button class="danger-btn" data-act="del-person" data-id="${m.id}">حذف</button>`}
    </div>
  </div>`;
}

export function memberForm(s, id) {
  const m = id ? memberById(s, id) : null;
  return `<div class="modal">
    <div class="modal-head"><h2>${m ? 'تعديل عضو' : 'عضو جديد'}</h2><button class="x-btn" data-act="close">✕</button></div>
    <form data-form="member" data-id="${m ? m.id : ''}">
      <label class="field"><span>الاسم</span><input type="text" name="name" value="${esc(m ? m.name : '')}" required placeholder="اسم الشخص"></label>
      <div class="grid2">
        <label class="field"><span>المسمى</span><input type="text" name="role" value="${esc(m ? m.role : '')}" placeholder="مثال: مسؤول تسويق"></label>
        <label class="field"><span>القسم</span><select name="deptId">${s.departments.map(d => `<option value="${d.id}" ${m && m.deptId === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select></label>
      </div>
      <div class="grid2">
        <label class="field"><span>النوع</span><select name="type">
          <option value="demo" ${!m || m.type === 'demo' ? 'selected' : ''}>شخصية تجريبية (لللعرض)</option>
          <option value="account" ${m && m.type === 'account' ? 'selected' : ''}>عضو بحساب حقيقي</option>
          <option value="ai" ${m && m.type === 'ai' ? 'selected' : ''}>مساعد AI (غير مربوط)</option>
          ${m && m.type === 'owner' ? '<option value="owner" selected>أنت (المالك)</option>' : ''}
        </select></label>
        <label class="field"><span>التوفر</span><select name="availability">${Object.entries(AVAILABILITY).map(([k, v]) => `<option value="${k}" ${m && m.availability === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      </div>
      <label class="field"><span>المسؤوليات (سطر لكل واحدة)</span><textarea name="responsibilities" placeholder="مثال: متابعة النشر الأسبوعي">${esc(m && m.responsibilities ? m.responsibilities.join('\n') : '')}</textarea></label>
      <div class="banner grey"><span>ⓘ</span><div>"عضو بحساب" معناها إن الشخص ليه حساب حقيقي عندك. النسخة دي مفيهاش تسجيل دخول، فالفرق هنا إنك بتعلّم النوع بصراحة مش أكتر.</div></div>
      <div class="modal-actions"><button class="primary-btn" type="submit">حفظ</button>
        <button class="ghost-btn" type="button" data-act="close">إلغاء</button></div>
    </form>
  </div>`;
}

export function taskForm(s, id, presetOwner) {
  const t = id ? s.tasks.find(x => x.id === id) : null;
  const owner = t ? t.ownerId : (presetOwner || (s.members[0] || {}).id || '');
  const ownerMember = memberById(s, owner);
  const defaultDept = ownerMember ? ownerMember.deptId : (s.departments[0] || {}).id;
  return `<div class="modal">
    <div class="modal-head"><h2>${t ? 'المهمة' : 'مهمة جديدة'}</h2><button class="x-btn" data-act="close">✕</button></div>
    <form data-form="task" data-id="${t ? t.id : ''}">
      <label class="field"><span>عنوان المهمة</span><input type="text" name="title" value="${esc(t ? t.title : '')}" required placeholder="إيه المطلوب بالظبط"></label>
      <div class="grid2">
        <label class="field"><span>المشروع</span><select name="projectId">${s.projects.map(p => `<option value="${p.id}" ${t && t.projectId === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
        <label class="field"><span>القسم</span><select name="deptId">${s.departments.map(d => `<option value="${d.id}" ${(t ? t.deptId : defaultDept) === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select></label>
      </div>
      <div class="grid2">
        <label class="field"><span>المسؤول عن التسليم (واحد)</span><select name="ownerId" data-act="sync-dept">${s.members.map(m => `<option value="${m.id}" ${owner === m.id ? 'selected' : ''}>${esc(m.name)} — ${esc(deptName(s, m.deptId))}</option>`).join('')}</select></label>
        <label class="field"><span>الموعد</span><input type="date" name="due" value="${esc(t ? t.due : today())}"></label>
      </div>
      <div class="grid2">
        <label class="field"><span>الحالة</span><select name="status">${STATUSES.map(st => `<option value="${st.id}" ${t && t.status === st.id ? 'selected' : ''}>${st.label}</option>`).join('')}</select></label>
        <label class="field"><span>المخرج المطلوب</span><input type="text" name="output" value="${esc(t ? t.output : '')}" placeholder="مثال: فيديو ٨ دقايق + وصف"></label>
      </div>
      <div class="modal-actions">
        <button class="primary-btn" type="submit">${t ? 'حفظ التعديل' : 'أضف المهمة'}</button>
        <button class="ghost-btn" type="button" data-act="close">إلغاء</button>
        ${t ? `<button class="danger-btn" type="button" data-act="del-task" data-id="${t.id}">حذف المهمة</button>` : ''}
      </div>
    </form>
    ${t ? taskExtras(s, t) : ''}
  </div>`;
}

function taskExtras(s, t) {
  const chain = ['new', 'doing', 'review', 'done'];
  const idx = chain.indexOf(t.status);
  const next = chain[idx + 1];
  return `<div class="divider"></div>
    <div class="row wrap" style="gap:6px;margin-bottom:10px">
      ${next ? `<button class="primary-btn" data-act="set-status" data-id="${t.id}" data-status="${next}">انقلها لـ ${STATUS_LABEL[next]} →</button>` : '<span class="chip st-done">مكتملة</span>'}
      ${idx > 0 ? `<button class="mini-btn" data-act="set-status" data-id="${t.id}" data-status="${chain[idx - 1]}">رجّعها لـ ${STATUS_LABEL[chain[idx - 1]]}</button>` : ''}
    </div>
    <h3 style="font-size:13px;margin-bottom:8px">تسليم لقسم تاني</h3>
    <form data-form="handoff" data-id="${t.id}">
      <div class="grid2">
        <label class="field"><span>القسم المستلم</span><select name="toDeptId">${s.departments.filter(d => d.id !== t.deptId).map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join('')}</select></label>
        <label class="field"><span>الخطوة الجاية على مين</span><select name="toOwnerId">${s.members.map(m => `<option value="${m.id}">${esc(m.name)} — ${esc(deptName(s, m.deptId))}</option>`).join('')}</select></label>
      </div>
      <label class="field"><span>إيه اللي اتسلّم</span><textarea name="what" placeholder="مثال: النص النهائي جاهز ومحتاج موافقة"></textarea></label>
      <button class="ghost-btn" type="submit">سجّل التسليم</button>
    </form>
    ${t.handoffs && t.handoffs.length ? `<div class="divider"></div><h3 style="font-size:13px;margin-bottom:8px">سجل التسليم (${t.handoffs.length})</h3>
      ${t.handoffs.slice().reverse().map(h => `<div class="handoff">
        <div class="h">${esc(memberName(s, h.byId))} سلّم لـ ${esc(deptName(s, h.toDeptId))} · الخطوة على ${esc(memberName(s, h.toOwnerId))} · ${esc(fmtTime(h.at))}</div>
        <div class="w">${esc(h.what)}</div></div>`).join('')}` : ''}
    <div class="tiny muted" style="margin-top:10px">آخر تعديل: ${esc(fmtTime(t.updatedAt))}${t.demo ? ' · مهمة تجريبية' : ''}</div>`;
}

export function deptModal(s, id) {
  const d = id ? deptById(s, id) : null;
  return `<div class="modal">
    <div class="modal-head"><h2>${d ? 'تعديل قسم' : 'قسم جديد'}</h2><button class="x-btn" data-act="close">✕</button></div>
    <form data-form="dept-edit" data-id="${d ? d.id : ''}">
      <label class="field"><span>اسم القسم</span><input type="text" name="name" value="${esc(d ? d.name : '')}" required></label>
      <label class="field"><span>اللون</span><input type="color" name="color" value="${esc(d ? d.color : '#7c9cff')}" style="height:44px;padding:2px"></label>
      <div class="modal-actions"><button class="primary-btn" type="submit">حفظ</button>
        <button class="ghost-btn" type="button" data-act="close">إلغاء</button></div>
    </form>
  </div>`;
}

export function leadForm(s, id) {
  const l = id ? s.leads.find(x => x.id === id) : null;
  return `<div class="modal">
    <div class="modal-head"><h2>${l ? 'تعديل عميل محتمل' : 'عميل محتمل جديد'}</h2><button class="x-btn" data-act="close">✕</button></div>
    <form data-form="lead" data-id="${l ? l.id : ''}">
      <label class="field"><span>الاسم</span><input type="text" name="name" value="${esc(l ? l.name : '')}" required></label>
      <label class="field"><span>المرحلة</span><input type="text" name="stage" value="${esc(l ? l.stage : '')}" placeholder="مثال: تواصل أول"></label>
      <div class="grid2">
        <label class="field"><span>آخر تواصل</span><input type="date" name="lastContact" value="${esc(l ? l.lastContact : today())}"></label>
        <label class="field"><span>موعد الإجراء التالي</span><input type="date" name="nextDate" value="${esc(l ? l.nextDate : today())}"></label>
      </div>
      <label class="field"><span>الإجراء التالي</span><input type="text" name="nextAction" value="${esc(l ? l.nextAction : '')}" placeholder="مثال: مكالمة قرار"></label>
      <div class="modal-actions"><button class="primary-btn" type="submit">حفظ</button>
        <button class="ghost-btn" type="button" data-act="close">إلغاء</button>
        ${l ? `<button class="danger-btn" type="button" data-act="del-lead" data-id="${l.id}">حذف</button>` : ''}</div>
    </form>
  </div>`;
}

export function deptWorkModal(s, id) {
  const d = deptById(s, id);
  if (!d) return '<div class="modal">القسم مش موجود</div>';
  const ms = s.members.filter(m => m.deptId === d.id);
  const ts = s.tasks.filter(t => t.deptId === d.id);
  return `<div class="modal">
    <div class="modal-head"><h2>${esc(d.name)}</h2><button class="x-btn" data-act="close">✕</button></div>
    <div class="tiny muted" style="margin-bottom:10px">${ms.length} شخص · ${ts.filter(t => t.status !== 'done').length} مهمة مفتوحة</div>
    <h3 style="font-size:13px;margin-bottom:6px">الأشخاص</h3>
    <div class="people-chips" style="margin-bottom:12px">${ms.length ? ms.map(m => `<button class="pchip" data-act="open-person" data-id="${m.id}">${esc(m.name)}</button>`).join('') : '<span class="tiny muted">مفيش حد</span>'}</div>
    <h3 style="font-size:13px;margin-bottom:6px">الشغل</h3>
    ${ts.length ? ts.map(t => `<div class="rowitem" data-act="open-task" data-id="${t.id}">
      <div class="body"><div class="t">${esc(t.title)}</div><div class="m">${esc(memberName(s, t.ownerId))} · ${esc(dueLabel(t.due))}</div></div>
      <span class="chip st-${t.status}">${STATUS_LABEL[t.status]}</span></div>`).join('') : '<div class="tiny muted">مفيش مهام للقسم ده</div>'}
  </div>`;
}
