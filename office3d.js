// ---------- office3d: light three.js office ----------
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

let C = null; // persistent context so the WebGL canvas survives re-renders
let opts = null;
let raf = null;
let hovered = null;

function ensure() {
  if (C) return C;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0e18);
  scene.fog = new THREE.Fog(0x0a0e18, 30, 58);

  const camera = new THREE.PerspectiveCamera(45, 1.6, 0.1, 200);
  camera.position.set(0, 12.5, 14.5);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = false;

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0, 0.6);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.09;
  controls.minDistance = 9;
  controls.maxDistance = 34;
  controls.minPolarAngle = 0.3;
  controls.maxPolarAngle = 1.22;
  controls.rotateSpeed = 0.7;

  scene.add(new THREE.HemisphereLight(0xffffff, 0x1b2438, 1.05));
  const key = new THREE.DirectionalLight(0xffffff, 1.15); key.position.set(9, 18, 11); scene.add(key);
  const rim = new THREE.DirectionalLight(0x8fb0ff, 0.5); rim.position.set(-12, 9, -14); scene.add(rim);

  const root = new THREE.Group(); scene.add(root);
  const zonesGroup = new THREE.Group(); root.add(zonesGroup);
  const avatarsGroup = new THREE.Group(); root.add(avatarsGroup);
  const propsGroup = new THREE.Group(); root.add(propsGroup);

  // floor
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(27, 0.3, 21),
    new THREE.MeshStandardMaterial({ color: 0x121a2a, roughness: 0.95, metalness: 0.05 })
  );
  floor.position.y = -0.15; root.add(floor);

  const grid = new THREE.GridHelper(26, 26, 0x24304a, 0x1a2334);
  grid.position.y = 0.012; root.add(grid);

  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = 1024; boardCanvas.height = 512;
  const boardTex = new THREE.CanvasTexture(boardCanvas);
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(6.4, 3.2),
    new THREE.MeshBasicMaterial({ map: boardTex })
  );
  board.position.set(0, 1.75, -9.4);
  propsGroup.add(board);

  C = { scene, camera, renderer, controls, root, zonesGroup, avatarsGroup, propsGroup, boardCanvas, boardTex, clock: new THREE.Clock(), board };
  return C;
}

// ---------- helpers ----------
function labelSprite(text, { size = 58, color = '#e9edf6', bg = null, w = 512, h = 128, scale = [3.4, 0.85] } = {}) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  g.font = `700 ${size}px "Noto Kufi Arabic", "Segoe UI", Tahoma, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(text, w / 2, h / 2 + 2);
  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 2;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(scale[0], scale[1], 1);
  return sp;
}

function drawBoard(s) {
  const { boardCanvas, boardTex } = C;
  const g = boardCanvas.getContext('2d');
  const accent = s.company.accent || '#7c9cff';
  g.fillStyle = '#0f1626'; g.fillRect(0, 0, 1024, 512);
  g.strokeStyle = accent; g.lineWidth = 6; g.strokeRect(10, 10, 1004, 492);
  g.fillStyle = accent;
  g.font = '700 62px "Noto Kufi Arabic", Tahoma, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('لوحة المهام', 512, 84);
  const d = new Date();
  const todayStr = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const open = s.tasks.filter(t => t.status !== 'done');
  const overdue = open.filter(t => t.due && t.due < todayStr).length;
  const dueToday = open.filter(t => t.due === todayStr).length;
  const review = s.tasks.filter(t => t.status === 'review').length;
  const cols = [
    ['متأخر', overdue, '#f87171'],
    ['اليوم', dueToday, '#fbbf24'],
    ['مراجعة', review, accent],
    ['مكتمل', s.tasks.filter(t => t.status === 'done').length, '#34d399'],
  ];
  cols.forEach(([lab, n, col], i) => {
    const x = 150 + i * 240;
    g.fillStyle = col;
    g.font = '800 84px "Noto Kufi Arabic", Tahoma, sans-serif';
    g.fillText(String(n), x, 268);
    g.font = '600 40px "Noto Kufi Arabic", Tahoma, sans-serif';
    g.fillStyle = '#c9d4e6';
    g.fillText(lab, x, 372);
  });
  boardTex.needsUpdate = true;
}

function clearGroup(g) {
  while (g.children.length) {
    const c = g.children.pop();
    c.traverse?.(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(m => { if (m.map && m.map !== C.boardTex) m.map.dispose(); m.dispose(); });
      }
    });
  }
}

// ---------- build ----------
function build(s) {
  const { zonesGroup, avatarsGroup, propsGroup } = C;
  clearGroup(zonesGroup); clearGroup(avatarsGroup); clearGroup(propsGroup);

  const depts = s.departments;
  const n = Math.max(depts.length, 1);
  const cols = Math.min(3, n);
  const rows = Math.ceil(n / cols);
  const CW = 5.8, CD = 4.6;
  const rooms = s.company.layout === 'rooms';

  // task board back wall
  const bCanvas = C.boardCanvas;
  const bTex = C.boardTex;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.2), new THREE.MeshBasicMaterial({ map: bTex }));
  board.position.set(0, 1.75, -9.4);
  propsGroup.add(board);
  C.board = board;
  drawBoard(s);

  // reception + meeting room
  const deskMat = new THREE.MeshStandardMaterial({ color: 0x243049, roughness: 0.7 });
  const desk = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.8, 1.1), deskMat);
  desk.position.set(3.2, 0.4, 7.9); propsGroup.add(desk);
  const recLabel = labelSprite('الاستقبال', { size: 52, color: '#cbd5e1' });
  recLabel.position.set(3.2, 1.8, 7.9); propsGroup.add(recLabel);

  const table = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 0.35, 24), deskMat);
  table.position.set(-8.8, 0.55, 6.6); propsGroup.add(table);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.6, 10), new THREE.MeshStandardMaterial({ color: 0x2f3d5c }));
    ch.position.set(-8.8 + Math.cos(a) * 2.6, 0.3, 6.6 + Math.sin(a) * 2.6);
    propsGroup.add(ch);
  }
  const meetLabel = labelSprite('غرفة الاجتماعات', { size: 46, color: '#cbd5e1' });
  meetLabel.position.set(-8.8, 1.9, 6.6); propsGroup.add(meetLabel);

  const accentCol = new THREE.Color(s.company.accent || '#7c9cff');

  depts.forEach((d, i) => {
    const col = i % cols, row = Math.floor(i / cols);
    const cx = (col - (cols - 1) / 2) * CW;
    const cz = (row - (rows - 1) / 2) * CD + 1.4;
    const color = new THREE.Color(d.color || '#7c9cff');

    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(CW - 0.9, 0.08, CD - 0.9),
      new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.16, emissive: color, emissiveIntensity: 0.35, roughness: 0.9 })
    );
    pad.position.set(cx, 0.04, cz);
    pad.userData.deptId = d.id;
    zonesGroup.add(pad);

    const edge = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(CW - 0.9, 0.08, CD - 0.9)),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.6 })
    );
    edge.position.copy(pad.position);
    edge.userData.deptId = d.id;
    zonesGroup.add(edge);

    if (rooms) {
      const wallMat = new THREE.MeshStandardMaterial({ color: 0x1d2740, roughness: 0.9 });
      const h = 1.15, t = 0.12;
      const w = CW - 0.9, dd = CD - 0.9;
      const mk = (gw, gd, x, z) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(gw, h, gd), wallMat);
        m.position.set(x, h / 2, z);
        m.userData.deptId = d.id;
        zonesGroup.add(m);
      };
      mk(w, t, cx, cz - dd / 2);
      mk(t, dd, cx - w / 2, cz);
      mk(t, dd, cx + w / 2, cz);
      mk(w * 0.34, t, cx - w * 0.33, cz + dd / 2);
      mk(w * 0.34, t, cx + w * 0.33, cz + dd / 2);
    }

    const lab = labelSprite(d.name, { size: 50, color: '#e6ecf8' });
    lab.position.set(cx, rooms ? 1.9 : 1.5, cz - (CD - 0.9) / 2 + 0.5);
    zonesGroup.add(lab);

    // avatars
    const ms = s.members.filter(m => m.deptId === d.id);
    const perRow = 3;
    ms.forEach((m, k) => {
      const ax = cx + ((k % perRow) - (perRow - 1) / 2) * 1.15;
      const az = cz + (Math.floor(k / perRow) - 0.35) * 1.15;
      const g = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.1 });
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.5, 4, 10), bodyMat);
      body.position.y = 0.52; g.add(body);
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.21, 14, 12),
        new THREE.MeshStandardMaterial({ color: 0xf0d9c0, roughness: 0.8 })
      );
      head.position.y = 1.08; g.add(head);
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.34, 0.34, 0.06, 14),
        new THREE.MeshStandardMaterial({ color: 0x1b2336 })
      );
      base.position.y = 0.03; g.add(base);

      const avail = m.availability === 'available' ? '#34d399' : m.availability === 'busy' ? '#fbbf24' : '#94a3b8';
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(0.075, 10, 8),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(avail) })
      );
      dot.position.set(0.22, 1.28, 0.1); g.add(dot);

      const nm = labelSprite(m.name, { size: 40, color: '#dbe4f3', w: 384, h: 96, scale: [1.9, 0.48] });
      nm.position.y = 1.62; g.add(nm);

      g.position.set(ax, 0, az);
      g.userData.memberId = m.id;
      g.userData.baseY = 0;
      g.userData.phase = Math.random() * Math.PI * 2;
      g.traverse(o => { o.userData.memberId = m.id; });
      avatarsGroup.add(g);
    });
  });

  // accent ring on floor edge
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(12.2, 12.5, 64),
    new THREE.MeshBasicMaterial({ color: accentCol, transparent: true, opacity: 0.12, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  propsGroup.add(ring);
}

// ---------- interaction ----------
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();

function pick(ev) {
  if (!C) return null;
  const rect = C.renderer.domElement.getBoundingClientRect();
  ndc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
  ndc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
  ray.setFromCamera(ndc, C.camera);
  const hits = ray.intersectObjects([C.avatarsGroup, C.zonesGroup], true);
  for (const h of hits) {
    if (h.object.userData.memberId) return { kind: 'member', id: h.object.userData.memberId };
    if (h.object.userData.deptId) return { kind: 'dept', id: h.object.userData.deptId };
  }
  return null;
}

let downPos = null;
function onDown(e) { downPos = { x: e.clientX, y: e.clientY }; }
function onUp(e) {
  if (!downPos) return;
  const moved = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
  downPos = null;
  if (moved > 7) return;
  const hit = pick(e);
  if (!hit || !opts) return;
  if (hit.kind === 'member') opts.onSelect(hit.id);
  else opts.onDept(hit.id);
}
function onMove(e) {
  if (!C) return;
  const hit = pick(e);
  const cursor = hit ? 'pointer' : 'grab';
  if (C.renderer.domElement.style.cursor !== cursor) C.renderer.domElement.style.cursor = cursor;
  if (hit && hit.kind === 'member' && hovered !== hit.id) {
    hovered = hit.id;
    C.avatarsGroup.children.forEach(g => {
      const on = g.userData.memberId === hovered;
      g.scale.setScalar(on ? 1.12 : 1);
    });
  } else if (!hit && hovered) {
    hovered = null;
    C.avatarsGroup.children.forEach(g => g.scale.setScalar(1));
  }
}

function resize() {
  if (!C || !opts || !opts.el) return;
  const el = opts.el;
  const w = el.clientWidth || 640, h = el.clientHeight || 400;
  C.renderer.setSize(w, h);
  C.camera.aspect = w / h;
  C.camera.updateProjectionMatrix();
  const cat = w / h < 1 ? 'portrait' : 'landscape';
  if (C.camCat !== cat) {
    C.camCat = cat;
    if (cat === 'portrait') C.camera.position.set(0, 18.5, 21);
    else C.camera.position.set(0, 12.5, 14.5);
    C.controls.target.set(0, 0, 0.6);
    C.controls.update();
  }
}

function loop() {
  raf = requestAnimationFrame(loop);
  if (!C || !opts) return;
  const t = C.clock.getElapsedTime();
  C.avatarsGroup.children.forEach(g => {
    g.position.y = Math.sin(t * 1.1 + (g.userData.phase || 0)) * 0.035;
  });
  C.controls.update();
  C.renderer.render(C.scene, C.camera);
}

// ---------- public ----------
export function mount(el, options) {
  ensure();
  opts = { ...options, el };
  const canvas = C.renderer.domElement;
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  if (canvas.parentElement !== el) el.appendChild(canvas);

  canvas.removeEventListener('pointerdown', onDown);
  canvas.removeEventListener('pointerup', onUp);
  canvas.removeEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointermove', onMove);

  build(options.state);
  resize();
  if (!C.ro) {
    C.ro = new ResizeObserver(() => resize());
  }
  try { C.ro.disconnect(); C.ro.observe(el); } catch (e) { /* ignore */ }
  if (!raf) loop();
}

export function update(state) {
  if (!C || !opts) return;
  build(state);
}

export function detach() {
  opts = null;
  if (raf) { cancelAnimationFrame(raf); raf = null; }
  if (C && C.ro) { try { C.ro.disconnect(); } catch (e) { /* ignore */ } }
}
