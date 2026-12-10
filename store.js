// ---------- store: state, seed, persistence, helpers ----------
export const KEY = 'virtual-office-v1';

export const STATUSES = [
  { id: 'new', label: 'جديدة' },
  { id: 'doing', label: 'قيد التنفيذ' },
  { id: 'review', label: 'بانتظار المراجعة' },
  { id: 'done', label: 'مكتملة' },
];
export const STATUS_LABEL = Object.fromEntries(STATUSES.map(s => [s.id, s.label]));
export const NEXT_STATUS = { new: 'doing', doing: 'review', review: 'done', done: 'new' };

export const MEMBER_TYPES = {
  owner: 'أنت (المالك)',
  account: 'عضو بحساب',
  demo: 'شخصية تجريبية',
  ai: 'مساعد AI',
};
export const AVAILABILITY = { available: 'متاح', busy: 'مشغول', away: 'غايب' };

export const uid = p => p + '-' + Math.random().toString(36).slice(2, 8);
export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const pad = n => String(n).padStart(2, '0');
export const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const today = () => iso(new Date());
export const addDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
export const dayDiff = s => {
  if (!s) return null;
  const [y, m, d] = s.split('-').map(Number);
  const a = new Date(y, m - 1, d);
  const [ty, tm, td] = today().split('-').map(Number);
  const b = new Date(ty, tm - 1, td);
  return Math.round((a - b) / 86400000);
};
const fmtShort = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long' });
export function dueLabel(d) {
  if (!d) return 'من غير موعد';
  const diff = dayDiff(d);
  const base = fmtShort.format(new Date(d + 'T00:00:00'));
  if (diff === 0) return 'النهارده';
  if (diff === 1) return 'بكره';
  if (diff === -1) return 'فات يوم';
  if (diff < 0) return `متأخر ${-diff} يوم`;
  return `بعد ${diff} يوم · ${base}`;
}
export function fmtTime(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  return new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(d);
}

// ---------- lookups ----------
export const memberById = (s, id) => s.members.find(m => m.id === id);
export const deptById = (s, id) => s.departments.find(d => d.id === id);
export const projectById = (s, id) => s.projects.find(p => p.id === id);
export const memberName = (s, id) => (memberById(s, id) || {}).name || 'من غير مسؤول';
export const deptName = (s, id) => (deptById(s, id) || {}).name || '—';
export const projectName = (s, id) => (projectById(s, id) || {}).name || 'من غير مشروع';
export const openTasks = s => s.tasks.filter(t => t.status !== 'done');
export const tasksOf = (s, memberId) => s.tasks.filter(t => t.ownerId === memberId);
export const deptColor = (s, id) => (deptById(s, id) || {}).color || '#7c9cff';

export function stats(s) {
  const open = openTasks(s);
  return {
    overdue: open.filter(t => t.due && dayDiff(t.due) < 0).length,
    today: open.filter(t => t.due && dayDiff(t.due) === 0).length,
    review: s.tasks.filter(t => t.status === 'review').length,
    open: open.length,
    done: s.tasks.filter(t => t.status === 'done').length,
  };
}

export function logEvent(s, text) {
  s.log.unshift({ at: new Date().toISOString(), text });
  s.log = s.log.slice(0, 120);
}

// ---------- seed ----------
export function seed() {
  const departments = [
    { id: 'd-admin', name: 'الإدارة', color: '#7c9cff' },
    { id: 'd-ops', name: 'التشغيل', color: '#4fd1c5' },
    { id: 'd-prod', name: 'الإنتاج والتنفيذ', color: '#f6ad55' },
    { id: 'd-mkt', name: 'التسويق والمبيعات', color: '#f687b3' },
    { id: 'd-cs', name: 'خدمة العملاء', color: '#9f7aea' },
  ];
  const members = [
    {
      id: 'm-owner', name: 'المالك (أنت)', role: 'المالك', deptId: 'd-admin', type: 'owner',
      availability: 'available', demo: true,
      responsibilities: ['قرارات المقر والاعتماد النهائي', 'متابعة التسليم'],
      lastUpdate: { text: 'لسه مفيش تحديث مسجّل', at: null },
    },
    {
      id: 'm-admin', name: 'مدير المكتب', role: 'إدارة وتنسيق', deptId: 'd-admin', type: 'demo',
      availability: 'available', demo: true,
      responsibilities: ['توزيع الشغل بين الأقسام', 'متابعة المواعيد والتسليم'],
      lastUpdate: { text: 'دور تجريبي — عدّله أو امسحه', at: null },
    },
    {
      id: 'm-ops', name: 'مسؤول التشغيل', role: 'تشغيل', deptId: 'd-ops', type: 'demo',
      availability: 'busy', demo: true,
      responsibilities: ['ترتيب المهام اليومية', 'سد أي نقص في التنفيذ'],
      lastUpdate: { text: 'دور تجريبي — عدّله أو امسحه', at: null },
    },
    {
      id: 'm-prod', name: 'منفّذ المحتوى', role: 'إنتاج وتنفيذ', deptId: 'd-prod', type: 'demo',
      availability: 'available', demo: true,
      responsibilities: ['تنفيذ الفيديوهات والمقالات', 'تسليم المخرج للمراجعة'],
      lastUpdate: { text: 'دور تجريبي — عدّله أو امسحه', at: null },
    },
    {
      id: 'm-mkt', name: 'مسؤول التسويق', role: 'تسويق ومبيعات', deptId: 'd-mkt', type: 'demo',
      availability: 'available', demo: true,
      responsibilities: ['جلب عملاء محتملين', 'متابعة العروض'],
      lastUpdate: { text: 'دور تجريبي — عدّله أو امسحه', at: null },
    },
    {
      id: 'm-cs', name: 'مسؤول العملاء', role: 'خدمة عملاء', deptId: 'd-cs', type: 'demo',
      availability: 'away', demo: true,
      responsibilities: ['الرد على استفسارات العملاء', 'تسجيل الملاحظات'],
      lastUpdate: { text: 'دور تجريبي — عدّله أو امسحه', at: null },
    },
  ];
  const projects = [
    { id: 'p-1', name: 'مشروع الإطلاق' },
    { id: 'p-2', name: 'تطوير المنتج' },
    { id: 'p-3', name: 'خدمة العملاء' },
    { id: 'p-4', name: 'محتوى تسويقي' },
  ];
  const tasks = [
    {
      id: 't-prod1', title: 'تجهيز تقرير الأسبوع', projectId: 'p-1', deptId: 'd-prod',
      ownerId: 'm-prod', due: addDays(-1), status: 'doing', output: 'تقرير صفحتين + ملخص',
      demo: true, handoffs: [], createdAt: addDays(-5), updatedAt: addDays(-1),
    },
    {
      id: 't-admin1', title: 'مراجعة الملف قبل التسليم', projectId: 'p-1', deptId: 'd-admin',
      ownerId: 'm-owner', due: today(), status: 'review', output: 'موافقة أو ملاحظات',
      demo: true, handoffs: [{
        at: addDays(-1) + 'T18:20:00', byId: 'm-prod', toDeptId: 'd-admin', toOwnerId: 'm-owner',
        what: 'الملف النهائي جاهز للمراجعة',
      }], createdAt: addDays(-4), updatedAt: addDays(-1),
    },
    {
      id: 't-prod2', title: 'تحسين صفحة الخدمة على الجوال', projectId: 'p-2', deptId: 'd-prod',
      ownerId: 'm-prod', due: addDays(2), status: 'new', output: 'صفحة بتفتح في أقل من ٣ ثواني',
      demo: true, handoffs: [], createdAt: addDays(-2), updatedAt: addDays(-2),
    },
    {
      id: 't-mkt1', title: 'قائمة ١٠ عملاء محتملين', projectId: 'p-3', deptId: 'd-mkt',
      ownerId: 'm-mkt', due: addDays(3), status: 'doing', output: 'شيت بالاسم ووسيلة التواصل',
      demo: true, handoffs: [], createdAt: addDays(-3), updatedAt: addDays(-1),
    },
    {
      id: 't-admin2', title: 'تقرير أداء الشهر الماضي', projectId: 'p-2', deptId: 'd-admin',
      ownerId: 'm-owner', due: addDays(-4), status: 'done', output: 'ملف PDF',
      demo: true, handoffs: [], createdAt: addDays(-9), updatedAt: addDays(-4),
    },
  ];
  const leads = [
    { id: 'l-1', name: 'عميل محتمل أ', stage: 'تواصل أول', lastContact: addDays(-2), nextAction: 'متابعة بالعرض السعري', nextDate: today(), demo: true },
    { id: 'l-2', name: 'عميل محتمل ب', stage: 'عرض مرسل', lastContact: addDays(-5), nextAction: 'مكالمة قرار', nextDate: addDays(1), demo: true },
  ];
  return {
    version: 1,
    company: {
      name: '', field: '', users: 'team', goals: ['متابعة التسليم', 'تنظيم الفريق', 'إدارة المبيعات'],
      accent: '#7c9cff', logo: 'م', layout: 'open',
    },
    showSales: true,
    departments, members, projects, tasks, leads,
    log: [{ at: new Date().toISOString(), text: 'اتعمل المقر ببيانات تجريبية قابلة للمسح والتعديل' }],
  };
}

// ---------- persistence: server database (Cloudflare Worker + D1) ----------
const OFFICE_KEY = 'vo-office-key';
export function getKey() { return localStorage.getItem(OFFICE_KEY) || ''; }
export function setKey(k) { localStorage.setItem(OFFICE_KEY, k); }

async function api(path, opts = {}) {
  return fetch(path, {
    ...opts,
    headers: { 'content-type': 'application/json', 'x-office-key': getKey(), ...(opts.headers || {}) },
  });
}

function cached() {
  try { const raw = localStorage.getItem(KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
}

export async function load() {
  const c = cached();
  try {
    const r = await api('/api/state');
    if (r.status === 409) { const j = await r.json().catch(() => ({})); if (j.needClaim) return { needClaim: true }; }
    if (r.status === 401) return { needKey: true, cache: c };
    if (!r.ok) throw new Error('status ' + r.status);
    const st = await r.json();
    if (!st || !Array.isArray(st.departments)) throw new Error('bad state');
    if (!st.departments.length) { const fresh = seed(); save(fresh); return fresh; }
    localStorage.setItem(KEY, JSON.stringify(st));
    return st;
  } catch (e) {
    console.warn('server load failed, using local cache', e);
    if (c) { c.offline = true; return c; }
    return seed();
  }
}

let saveTimer = null;
let lastErr = null;
export function save(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* ignore */ }
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      const r = await api('/api/state', { method: 'PUT', body: JSON.stringify(s) });
      lastErr = r.ok ? null : 'status ' + r.status;
    } catch (e) {
      lastErr = String((e && e.message) || e);
    }
    document.dispatchEvent(new CustomEvent('vo-saved', { detail: { error: lastErr } }));
  }, 300);
  return true;
}
export const saveStatus = () => lastErr;

export async function claim(k) {
  const r = await fetch('/api/claim', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: k }) });
  if (r.ok) { setKey(k); return { ok: true }; }
  const j = await r.json().catch(() => ({}));
  return { ok: false, error: j.error || ('status ' + r.status) };
}

export function wipe() { localStorage.removeItem(KEY); }
