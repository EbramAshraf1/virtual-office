// virtual-office API — Cloudflare Worker + D1 (SQLite)
// Serves the static app and a small JSON API over a real database.

async function sha256(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join('');
}

const JSON_H = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_H });
}
function cors(resp) {
  const h = new Headers(resp.headers);
  h.set('access-control-allow-origin', '*');
  h.set('access-control-allow-headers', 'content-type,x-office-key');
  h.set('access-control-allow-methods', 'GET,PUT,POST,OPTIONS');
  return new Response(resp.body, { status: resp.status, headers: h });
}

let schemaReady = false;
async function ensureSchema(db) {
  if (schemaReady) return;
  const stmts = [
    `CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK (id = 1), company TEXT NOT NULL, show_sales INTEGER NOT NULL DEFAULT 1, log TEXT NOT NULL DEFAULT '[]', updated_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS departments (id TEXT PRIMARY KEY, name TEXT NOT NULL, color TEXT, position INTEGER NOT NULL DEFAULT 0)`,
    `CREATE TABLE IF NOT EXISTS members (id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT, dept_id TEXT, type TEXT, availability TEXT, demo INTEGER NOT NULL DEFAULT 1, responsibilities TEXT NOT NULL DEFAULT '[]', last_update TEXT)`,
    `CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, name TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 0)`,
    `CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, title TEXT NOT NULL, project_id TEXT, dept_id TEXT, owner_id TEXT, due TEXT, status TEXT NOT NULL DEFAULT 'new', output TEXT, demo INTEGER NOT NULL DEFAULT 1, created_at TEXT, updated_at TEXT)`,
    `CREATE TABLE IF NOT EXISTS task_handoffs (id INTEGER PRIMARY KEY AUTOINCREMENT, task_id TEXT NOT NULL, at TEXT, by_id TEXT, to_dept_id TEXT, to_owner_id TEXT, what TEXT)`,
    `CREATE TABLE IF NOT EXISTS leads (id TEXT PRIMARY KEY, name TEXT NOT NULL, stage TEXT, last_contact TEXT, next_action TEXT, next_date TEXT, demo INTEGER NOT NULL DEFAULT 1)`,
    `CREATE TABLE IF NOT EXISTS auth (id INTEGER PRIMARY KEY CHECK (id = 1), key_hash TEXT NOT NULL, created_at TEXT)`,
  ];
  await db.batch(stmts.map(s => db.prepare(s)));
}

async function readState(db) {
  const [settings, departments, members, projects, tasks, handoffs, leads] = await db.batch([
    db.prepare('SELECT company, show_sales, log FROM settings WHERE id = 1'),
    db.prepare('SELECT id, name, color FROM departments ORDER BY position'),
    db.prepare('SELECT id, name, role, dept_id, type, availability, demo, responsibilities, last_update FROM members'),
    db.prepare('SELECT id, name FROM projects ORDER BY position'),
    db.prepare('SELECT id, title, project_id, dept_id, owner_id, due, status, output, demo, created_at, updated_at FROM tasks'),
    db.prepare('SELECT task_id, at, by_id, to_dept_id, to_owner_id, what FROM task_handoffs ORDER BY id'),
    db.prepare('SELECT id, name, stage, last_contact, next_action, next_date, demo FROM leads'),
  ]);
  const s = settings.results[0];
  const byTask = {};
  for (const h of handoffs.results) {
    (byTask[h.task_id] = byTask[h.task_id] || []).push({
      at: h.at, byId: h.by_id, toDeptId: h.to_dept_id, toOwnerId: h.to_owner_id, what: h.what,
    });
  }
  return {
    version: 2,
    company: s ? JSON.parse(s.company) : {},
    showSales: s ? !!s.show_sales : true,
    log: s ? JSON.parse(s.log) : [],
    departments: departments.results.map(d => ({ id: d.id, name: d.name, color: d.color })),
    members: members.results.map(m => ({
      id: m.id, name: m.name, role: m.role, deptId: m.dept_id, type: m.type,
      availability: m.availability, demo: !!m.demo,
      responsibilities: JSON.parse(m.responsibilities || '[]'),
      lastUpdate: m.last_update ? JSON.parse(m.last_update) : { text: '', at: null },
    })),
    projects: projects.results.map(p => ({ id: p.id, name: p.name })),
    tasks: tasks.results.map(t => ({
      id: t.id, title: t.title, projectId: t.project_id, deptId: t.dept_id, ownerId: t.owner_id,
      due: t.due, status: t.status, output: t.output, demo: !!t.demo,
      createdAt: t.created_at, updatedAt: t.updated_at, handoffs: byTask[t.id] || [],
    })),
    leads: leads.results.map(l => ({
      id: l.id, name: l.name, stage: l.stage, lastContact: l.last_contact,
      nextAction: l.next_action, nextDate: l.next_date, demo: !!l.demo,
    })),
    serverTime: new Date().toISOString(),
  };
}

async function writeState(db, st) {
  const now = new Date().toISOString();
  const stmts = [
    db.prepare('DELETE FROM task_handoffs'),
    db.prepare('DELETE FROM tasks'),
    db.prepare('DELETE FROM members'),
    db.prepare('DELETE FROM departments'),
    db.prepare('DELETE FROM projects'),
    db.prepare('DELETE FROM leads'),
    db.prepare('DELETE FROM settings'),
    db.prepare('INSERT INTO settings (id, company, show_sales, log, updated_at) VALUES (1, ?, ?, ?, ?)')
      .bind(JSON.stringify(st.company || {}), st.showSales ? 1 : 0, JSON.stringify(st.log || []), now),
  ];
  (st.departments || []).forEach((d, i) => stmts.push(
    db.prepare('INSERT INTO departments (id, name, color, position) VALUES (?, ?, ?, ?)').bind(d.id, d.name, d.color || '#7c9cff', i)));
  (st.projects || []).forEach((p, i) => stmts.push(
    db.prepare('INSERT INTO projects (id, name, position) VALUES (?, ?, ?)').bind(p.id, p.name, i)));
  (st.members || []).forEach(m => stmts.push(
    db.prepare('INSERT INTO members (id, name, role, dept_id, type, availability, demo, responsibilities, last_update) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(m.id, m.name, m.role || '', m.deptId || '', m.type || 'demo', m.availability || 'available',
        m.demo ? 1 : 0, JSON.stringify(m.responsibilities || []), JSON.stringify(m.lastUpdate || { text: '', at: null }))));
  (st.tasks || []).forEach(t => {
    stmts.push(db.prepare('INSERT INTO tasks (id, title, project_id, dept_id, owner_id, due, status, output, demo, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(t.id, t.title, t.projectId || '', t.deptId || '', t.ownerId || '', t.due || '', t.status || 'new',
        t.output || '', t.demo ? 1 : 0, t.createdAt || now, t.updatedAt || now));
    (t.handoffs || []).forEach(h => stmts.push(
      db.prepare('INSERT INTO task_handoffs (task_id, at, by_id, to_dept_id, to_owner_id, what) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(t.id, h.at || now, h.byId || '', h.toDeptId || '', h.toOwnerId || '', h.what || '')));
  });
  (st.leads || []).forEach(l => stmts.push(
    db.prepare('INSERT INTO leads (id, name, stage, last_contact, next_action, next_date, demo) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(l.id, l.name, l.stage || '', l.lastContact || '', l.nextAction || '', l.nextDate || '', l.demo ? 1 : 0)));
  await db.batch(stmts);
  return stmts.length;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return cors(new Response(null, { status: 204 }));

    if (!url.pathname.startsWith('/api/')) {
      if (!env.ASSETS) return json({ error: 'no assets binding' }, 500);
      return env.ASSETS.fetch(request);
    }

    const db = env.DB;
    const key = request.headers.get('x-office-key') || url.searchParams.get('key') || '';
    try {
      await ensureSchema(db);
      if (url.pathname === '/api/health' && request.method === 'GET') {
        const r = await db.prepare('SELECT (SELECT COUNT(*) FROM tasks) AS tasks, (SELECT COUNT(*) FROM members) AS members').first();
        return cors(json({ ok: true, ...r, serverTime: new Date().toISOString() }));
      }
      const auth = await db.prepare('SELECT key_hash FROM auth WHERE id = 1').first();
      if (url.pathname === '/api/claim' && request.method === 'POST') {
        if (auth) return cors(json({ error: 'already claimed' }, 409));
        const body = await request.json().catch(() => ({}));
        const chosen = String(body.key || '');
        if (chosen.length < 6) return cors(json({ error: 'key too short' }, 400));
        await db.prepare('INSERT INTO auth (id, key_hash, created_at) VALUES (1, ?, ?)').bind(await sha256(chosen), new Date().toISOString()).run();
        return cors(json({ ok: true }));
      }
      if (!auth) return cors(json({ error: 'not claimed', needClaim: true }, 409));
      const given = key ? await sha256(key) : '';
      const ok = given === auth.key_hash || (env.OFFICE_KEY && key === env.OFFICE_KEY);
      if (!ok) return cors(json({ error: 'unauthorized', needKey: true }, 401));
      if (url.pathname === '/api/state' && request.method === 'GET') {
        return cors(json(await readState(db)));
      }
      if (url.pathname === '/api/state' && (request.method === 'PUT' || request.method === 'POST')) {
        const st = await request.json();
        if (!st || !Array.isArray(st.departments) || !Array.isArray(st.tasks)) {
          return cors(json({ error: 'bad payload' }, 400));
        }
        const n = await writeState(db, st);
        return cors(json({ ok: true, statements: n, serverTime: new Date().toISOString() }));
      }
      return cors(json({ error: 'not found' }, 404));
    } catch (e) {
      return cors(json({ error: 'server error', detail: String(e && e.message || e) }, 500));
    }
  },
};
