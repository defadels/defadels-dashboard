// Kantor virtual: adegan 3D digerakkan data asli dari aliran dashboard (app.js)
const T = THREE;
const host = $('kantor');
const size = () => [host.clientWidth, host.clientHeight];
let renderer;
try {
  renderer = new T.WebGLRenderer({ canvas: $('view'), antialias: true });
} catch (e) {
  $('error').textContent = 'Browser ini tidak bisa menampilkan 3D (WebGL tidak tersedia).';
  throw e;
}
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.outputEncoding = T.sRGBEncoding;
const scene = new T.Scene();
const cam = new T.PerspectiveCamera(38, 1, .1, 300);
const sky = new T.HemisphereLight(0xffffff, 0x6a7a55, .75);
const sun = new T.DirectionalLight(0xfff1d6, .85);
sun.position.set(14, 30, 26);
sun.target.position.set(0, 0, 8);
scene.add(sun.target);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, far: 110 });
sun.shadow.bias = -.0005;
scene.add(sky, sun);

/* ---------- balok, silinder, tekstur ---------- */
const mats = new Map();
const mat = (c) => mats.get(c) ?? mats.set(c, new T.MeshStandardMaterial({ color: new T.Color(c).convertSRGBToLinear(), roughness: .62 })).get(c);
function mesh(geo, c, x, y, z, parent = scene) {
  const m = new T.Mesh(geo, typeof c === 'object' ? c : mat(c));
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
// Balok bersudut tumpul, khas mainan
function rounded(w, h, d, r = .08) {
  const s = new T.Shape(), a = w / 2 - r, b = h / 2 - r;
  s.absarc(a, b, r, 0, Math.PI / 2); s.absarc(-a, b, r, Math.PI / 2, Math.PI);
  s.absarc(-a, -b, r, Math.PI, Math.PI * 1.5); s.absarc(a, -b, r, Math.PI * 1.5, Math.PI * 2);
  const g = new T.ExtrudeGeometry(s, { depth: d - r * 2, bevelThickness: r, bevelSize: 0, bevelSegments: 2, curveSegments: 4 });
  g.translate(0, 0, -(d - r * 2) / 2);
  return g;
}
const box = (w, h, d, c, x, y, z, p, r) => mesh(rounded(w, h, d, r ?? Math.min(.08, w / 4, h / 4, d / 4)), c, x, y, z, p);
const cyl = (rt, rb, h, c, x, y, z, p, n = 20) => mesh(new T.CylinderGeometry(rt, rb, h, n), c, x, y, z, p);
function paint(w, h, draw) {
  const cv = Object.assign(document.createElement('canvas'), { width: w, height: h });
  draw(cv.getContext('2d'), w, h);
  const tx = new T.CanvasTexture(cv);
  tx.encoding = T.sRGBEncoding;
  tx.anisotropy = 4;
  return tx;
}
const flat = (tx, w, h, x, y, z, p = scene) => {
  const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tx, transparent: true }));
  m.position.set(x, y, z); p.add(m); return m;
};
const sign = (text, bg, fg, w = 4, h = 1, size = 64) => paint(w * 128, h * 128, (g, W, H) => {
  g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, W, H, 34); g.fill();
  g.fillStyle = fg; g.font = `800 ${size}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, W / 2, H / 2);
});

/* ---------- ruangan ---------- */
box(60, 1, 66, '#5cb85c', 0, -.75, 9); // rumput
box(42, .5, 28, '#d9c39a', 0, -.25, 0); // lantai
const stud = new T.CylinderGeometry(.22, .22, .12, 12);
const studs = new T.InstancedMesh(stud, mat('#4fa84f'), 600);
let jumlah = 0;
for (let i = 0; i < 29; i++) for (let j = 0; j < 31; j++) {
  const x = -29 + i * 2.07, z = -23 + j * 2.1;
  if ((Math.abs(x) > 22 || z < -15 || z > 31) && jumlah < 600) studs.setMatrixAt(jumlah++, new T.Matrix4().setPosition(x, -.2, z));
}
studs.count = jumlah;
studs.receiveShadow = true; scene.add(studs);
for (let i = -10; i <= 10; i++) box(.05, .02, 28, '#c9b084', i * 2, .01, 0);
box(42, 7, .6, '#f4f1ea', 0, 3.5, -14); box(.6, 7, 28, '#e8e3d8', -21, 3.5, 0);
box(42, .5, .8, '#f26a1f', 0, 7.2, -14); box(.8, .5, 28, '#f26a1f', -21, 7.2, 0);
const windowTex = paint(512, 300, (g, W, H) => {
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#7cc4ff'); gr.addColorStop(1, '#d8f0ff'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.fillStyle = '#6c7a99'; for (let i = 0; i < 9; i++) g.fillRect(i * 60, H - 60 - (i * 47) % 120, 46, 200);
  g.strokeStyle = '#1b2232'; g.lineWidth = 18; g.strokeRect(0, 0, W, H); g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke();
});
for (const x of [-14, 14]) flat(windowTex, 7, 4.1, x, 3.9, -13.65);
flat(sign('</> defadels', '#f26a1f', '#1b2232', 8, 2, 120), 8, 2, 0, 5.2, -13.65);
function plant(x, z, s = 1) {
  cyl(.6 * s, .45 * s, .9 * s, '#c0603a', x, .45 * s, z);
  for (const [dx, dy, dz, r] of [[0, 1.6, 0, .75], [-.5, 1.25, .2, .5], [.5, 1.3, -.1, .55], [0, 2.3, .1, .45]]) mesh(new T.IcosahedronGeometry(r * s, 0), '#2f9e5f', x + dx * s, dy * s, z + dz * s);
}
plant(-19.5, -12.5, 1.3); plant(19.5, -12.5); plant(-19.5, 12.5); plant(7, -12.5, .9);
// Pantry dan ruang santai
box(9, .06, 8, '#2b3b63', 15, .04, 6.5);
box(5.5, .9, 1.6, '#f26a1f', 15.5, .8, 10); box(5.5, 1.5, .5, '#d9540f', 15.5, 1.7, 10.7); for (const x of [13, 18]) box(.6, 1.4, 1.8, '#d9540f', x, 1.1, 10);
box(3, 2, 1.4, '#7a5a3c', 18.2, 1, 3); box(1.2, 1.3, 1, '#2b2f3a', 18.2, 2.65, 3); box(.3, .1, .05, '#4ade80', 18.2, 2.9, 3.52);
const cup = cyl(.22, .18, .42, '#ffffff', 17.3, 2.22, 3.3);
const steam = [0, 1, 2].map((i) => mesh(new T.SphereGeometry(.11, 8, 6), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true }), 17.3, 2.6, 3.3));
flat(sign('PANTRY', '#1b2232', '#ffffff', 3, 1, 72), 3, 1, 15.5, 2.9, 10.98);
// Rak buku (cek fakta), studio (produksi), papan tulis
box(5, 3.6, .8, '#8c5a31', -18, 1.8, 2).rotation.y = Math.PI / 2;
for (let r = 0; r < 3; r++) for (let i = 0; i < 11; i++) box(.3, .75 + (i % 3) * .1, .5, ['#e5484d', '#3b82f6', '#f5c542', '#35c48b', '#b57bff'][(i + r) % 5], -17.5, .75 + r * 1.15, .1 + i * .38);
for (const [x, z] of [[9.4, 9.6]]) { cyl(.08, .08, 2.6, '#22262f', x, 1.3, z); mesh(new T.TorusGeometry(.8, .14, 10, 28), new T.MeshBasicMaterial({ color: 0xfff2c4 }), x, 3, z).rotation.y = -.5; }
box(1.1, .8, .9, '#22262f', -.2, 2.3, 10.2); cyl(.25, .25, .5, '#111318', -.2, 2.3, 9.6).rotation.x = Math.PI / 2; cyl(.07, .07, 2, '#3a3f4d', -.2, 1, 10.2);
const board = paint(640, 360, (g, W, H) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = '#1b2232'; g.font = '800 40px system-ui'; g.fillText('Alur konten', 30, 60);
  ['Brief', 'Naskah', 'Cek fakta', 'Rekam', 'Produksi'].forEach((s, i) => { g.fillStyle = i % 2 ? '#1b2232' : '#f26a1f'; g.beginPath(); g.roundRect(30 + (i % 3) * 200, 100 + Math.floor(i / 3) * 110, 180, 80, 16); g.fill(); g.fillStyle = '#fff'; g.font = '700 28px system-ui'; g.fillText(s, 48 + (i % 3) * 200, 150 + Math.floor(i / 3) * 110); });
});
box(5.4, 3.2, .2, '#aab0c4', -6.5, 3, -13.6); flat(board, 5, 2.9, -6.5, 3, -13.45);

/* ---------- sayap istirahat ---------- */
box(42, .5, 16, '#d9c39a', 0, -.25, 22);
box(.6, 3, 16, '#e8e3d8', -21, 1.5, 22);
for (const x of [-10.5, 0, 10.5]) { box(.4, 1.5, 13, '#f4f1ea', x, .75, 22); box(.55, .18, 13, '#f26a1f', x, 1.55, 22); }
for (const [x, c, nama] of [[-15.75, '#4b3a86', 'RUANG GAME'], [-5.25, '#2f7fae', 'PING PONG'], [5.25, '#3f4a7c', 'KAMAR TIDUR'], [15.75, '#4d5560', 'GYM']]) {
  box(10, .06, 13.6, c, x, .035, 22);
  box(.18, .7, .18, '#3a3f4d', x, .35, 29.3);
  flat(sign(nama, '#1b2232', '#ffffff', 5, 1, 58), 4.4, .9, x, .95, 29.42);
}
// Ruang game: TV, bantal duduk, mesin arcade
const tvScreen = Object.assign(document.createElement('canvas'), { width: 256, height: 144 });
const tvTex = new T.CanvasTexture(tvScreen); tvTex.encoding = T.sRGBEncoding;
box(.5, 1, 3, '#2b2f3a', -20, .5, 21); box(.25, 3, 5.2, '#14161f', -20.2, 2.6, 21); flat(tvTex, 4.8, 2.6, -20.05, 2.6, 21).rotation.y = Math.PI / 2;
for (const [z, c] of [[19, '#f26a1f'], [23, '#35c48b']]) { cyl(1.1, 1.25, .55, c, -15.6, .3, z); box(.5, 1.1, 1.7, c, -14.9, .9, z); }
box(1.3, 3.2, 1.5, '#a56bff', -11.6, 1.6, 26); box(.12, .9, 1.1, mat('#7fe3ff'), -12.28, 2.45, 26); box(.6, .2, 1.4, '#1b2232', -12.4, 1.6, 26); box(.14, .4, 1.3, '#ffd35c', -12.28, 3.3, 26);
// Ping pong
box(6, .2, 3.4, '#1f8f5f', -5.25, 1.75, 20.5); box(6.05, .02, .08, '#ffffff', -5.25, 1.87, 20.5); box(.1, .5, 3.6, '#ffffff', -5.25, 2.1, 20.5);
for (const dx of [-2.6, 2.6]) for (const dz of [-1.4, 1.4]) box(.2, 1.65, .2, '#2b2f3a', -5.25 + dx, .83, 20.5 + dz);
const ball = mesh(new T.SphereGeometry(.16, 12, 10), '#ffffff', -5.25, 2.4, 20.5);
// Kamar tidur
for (const x of [2.4, 7.6]) {
  box(2.4, .7, 5, '#8c5a31', x, .4, 21.4); box(2.2, .3, 4.8, '#f4f1ea', x, .9, 21.4); box(1.7, .3, 1, '#ffffff', x, 1.15, 19.7);
  box(2.6, 1.8, .25, '#8c5a31', x, .9, 18.8); box(1, 1, 1, '#c98a52', x - 1.9 + (x > 5 ? 3.8 : 0), .5, 19.3);
}
// Gym
box(2.2, .45, 4.4, '#20263a', 13.6, .25, 21); box(1.7, .06, 3.8, '#3a3f4d', 13.6, .5, 21);
for (const dx of [-1, 1]) box(.15, 2.2, .15, '#aab0c4', 13.6 + dx, 1.4, 23); box(2.2, .5, .3, '#f26a1f', 13.6, 2.5, 23.1);
for (let i = 0; i < 3; i++) { cyl(.45, .45, .3, '#14161f', 19.6, .5 + i * .1, 18 + i * 1.3).rotation.z = Math.PI / 2; }
box(2, .5, 3.2, '#e5484d', 17.8, .28, 26);
// Kursi baca di dekat rak, kursi taman di pintu sayap
box(1.6, .6, 1.5, '#3b82f6', -16, .55, 1.7); box(1.6, 1.6, .35, '#2f66c4', -16, 1.6, .95);
plant(-9, 28, .8); plant(9.3, 28, .8); plant(-20, 29, 1.1); plant(20, 29, 1.1);

/* ---------- meja ---------- */
const AG = [
  { id: 'produser', shirt: '#f26a1f', pants: '#1b2232', hair: '#2b1d16', desk: [0, -6] },
  { id: 'penjadwal', shirt: '#3b9dff', pants: '#2c3350', hair: '#6b3b17', desk: [-11, -6] },
  { id: 'copywriter', shirt: '#a56bff', pants: '#3a2c4f', hair: '#17171c', desk: [11, -6] },
  { id: 'factchecker', shirt: '#22b37a', pants: '#26354a', hair: '#a86a24', desk: [-10, 6] },
  { id: 'produksi', shirt: '#ff4f70', pants: '#20242f', hair: '#24365c', desk: [4, 6] },
];
const by = Object.fromEntries(AG.map((a) => [a.id, a]));
for (const a of AG) {
  const [x, z] = a.desk;
  box(7, .06, 5.6, a.shirt, x, .035, z - .4).material = new T.MeshStandardMaterial({ color: new T.Color(a.shirt).convertSRGBToLinear(), transparent: true, opacity: .32 });
  box(4.6, .24, 1.9, '#c98a52', x, 1.72, z + .35);
  for (const dx of [-2.1, 2.1]) box(.22, 1.6, 1.6, '#3a3f4d', x + dx, .8, z + .35);
  box(1.5, .09, .55, '#e6e9f2', x - .2, 1.89, z - .15);
  cyl(.17, .15, .36, a.shirt, x - 1.7, 2.02, z + .2);
  // monitor di samping agar wajah tetap terlihat
  const mon = new T.Group(); mon.position.set(x + 1.55, 1.84, z + .45); mon.rotation.y = -.65; scene.add(mon);
  box(.2, .5, .2, '#2b2f3a', 0, .25, 0, mon); box(1.8, 1.15, .14, '#20263a', 0, 1, 0, mon);
  a.screen = document.createElement('canvas'); Object.assign(a.screen, { width: 192, height: 120 });
  a.tex = new T.CanvasTexture(a.screen); a.tex.encoding = T.sRGBEncoding;
  flat(a.tex, 1.66, 1.02, 0, 1, -.085, mon).rotation.y = Math.PI;
  flat(a.tex, 1.66, 1.02, 0, 1, .085, mon);
  box(1.6, .22, 1.5, '#2b2f3a', x, 1.05, z - 1.45); box(1.6, 1.9, .24, '#2b2f3a', x, 2.05, z - 2.2); cyl(.12, .12, 1, '#6b7080', x, .5, z - 1.45);
  flat(sign(a.id.toUpperCase(), '#1b2232', '#ffffff', 4, 1, 54), 3, .75, x - .3, 1.05, z + 1.33);
}
function screenDraw(a, t) {
  const g = a.screen.getContext('2d');
  g.fillStyle = a.state === 'blokir' ? '#5a4300' : a.state === 'kerja' ? '#0d2b3e' : '#161a26'; g.fillRect(0, 0, 192, 120);
  if (a.state === 'kerja') for (let i = 0; i < 9; i++) { g.fillStyle = i % 4 ? '#7fe3ff' : a.shirt; g.fillRect(12 + (i % 3) * 8, 10 + i * 12, 30 + ((Math.floor(t * 5) + i * 5) % 9) * 14, 5); }
  if (a.state === 'blokir') { g.fillStyle = '#ffd35c'; g.font = '800 80px system-ui'; g.textAlign = 'center'; g.fillText('!', 96, 90); }
  a.tex.needsUpdate = true;
}
// TV ruang game: menyala hanya kalau ada yang main
function tvDraw(on, t) {
  const g = tvScreen.getContext('2d');
  g.fillStyle = on ? '#101a3c' : '#0b0d14'; g.fillRect(0, 0, 256, 144);
  if (on) {
    g.fillStyle = '#35c48b'; g.fillRect(0, 118, 256, 26);
    g.fillStyle = '#f26a1f'; g.fillRect((t * 70) % 280 - 20, 94 - Math.abs(Math.sin(t * 4)) * 40, 20, 24);
    g.fillStyle = '#ffd35c'; for (let i = 0; i < 4; i++) g.fillRect(256 - ((t * 90 + i * 70) % 290), 60, 14, 14);
  }
  tvTex.needsUpdate = true;
}

/* ---------- karakter balok ---------- */
const face = (mood) => paint(256, 256, (g) => {
  g.fillStyle = '#1b2232';
  for (const x of [88, 168]) { g.beginPath(); g.ellipse(x, 104, 13, mood === 'kedip' ? 3 : 21, 0, 0, 7); g.fill(); }
  g.strokeStyle = '#1b2232'; g.lineWidth = 11; g.lineCap = 'round'; g.beginPath();
  if (mood === 'bingung') g.arc(128, 208, 36, Math.PI * 1.2, Math.PI * 1.8); else g.arc(128, 144, 50, .2 * Math.PI, .8 * Math.PI);
  g.stroke();
});
const FACES = { biasa: face('biasa'), kedip: face('kedip'), bingung: face('bingung') };
const SKIN = '#ffd6a8';
function limb(parent, x, y, w, h, d, c, hand) {
  const pivot = new T.Group(); pivot.position.set(x, y, 0); parent.add(pivot);
  box(w, h, d, c, 0, -h / 2, 0, pivot, .1);
  if (hand) box(w * .96, .38, d * .96, hand, 0, -h - .12, 0, pivot, .1);
  return pivot;
}
for (const [i, a] of AG.entries()) {
  const root = new T.Group(), body = new T.Group(); root.add(body); scene.add(root);
  box(1.3, 1.35, .75, a.shirt, 0, 1.95, 0, body, .12);
  box(.34, .34, .05, '#ffffff', -.3, 2.2, .39, body);
  const head = new T.Group(); head.position.y = 3.15; body.add(head);
  cyl(.56, .56, .92, SKIN, 0, 0, 0, head, 28); cyl(.44, .56, .14, SKIN, 0, .53, 0, head, 28);
  const fm = new T.Mesh(new T.CylinderGeometry(.567, .567, .92, 28, 1, true, -1, 2), new T.MeshBasicMaterial({ map: FACES.biasa, transparent: true }));
  head.add(fm);
  box(1.24, .36, 1.22, a.hair, 0, .6, -.02, head, .16); box(1.24, .75, .34, a.hair, 0, .18, -.5, head, .14); box(.5, .22, .3, a.hair, -.25, .45, .5, head);
  if (a.id === 'produksi') { mesh(new T.TorusGeometry(.66, .08, 8, 24, Math.PI), '#111318', 0, .15, 0, head); for (const x of [-.66, .66]) box(.2, .46, .4, '#111318', x, .05, 0, head); }
  if (a.id === 'factchecker') for (const x of [-.24, .24]) mesh(new T.TorusGeometry(.17, .035, 8, 20), '#1b2232', x, .09, .58, head);
  if (a.id === 'produser') box(.18, .62, .05, '#1b2232', 0, 2.05, .4, body);
  const armL = limb(body, -.9, 2.58, .46, 1.05, .6, a.shirt, SKIN), armR = limb(body, .9, 2.58, .46, 1.05, .6, a.shirt, SKIN);
  const legL = limb(body, -.34, 1.28, .62, 1.28, .68, a.pants), legR = limb(body, .34, 1.28, .62, 1.28, .68, a.pants);
  const paper = box(.8, 1, .08, '#ffffff', 0, 1.8, .75, body);
  // Barang yang dipegang saat istirahat
  const props = {
    kopi: [cyl(.2, .17, .4, '#ffffff', 0, -1.3, .42, armR)],
    pingpong: [cyl(.34, .34, .08, '#e5484d', 0, -1.5, .3, armR), box(.14, .4, .1, '#8c5a31', 0, -1.2, .3, armR)],
    angkat: [armL, armR].flatMap((arm) => [box(1.1, .14, .14, '#aab0c4', 0, -1.2, 0, arm), box(.22, .55, .55, '#14161f', -.55, -1.2, 0, arm), box(.22, .55, .55, '#14161f', .55, -1.2, 0, arm)]),
    game: [box(.9, .3, .4, '#14161f', 0, 1.75, 1, body)],
    baca: [box(1.1, .8, .14, '#f26a1f', 0, 2.05, .95, body)],
  };
  root.traverse((o) => { o.userData.agent = a.id; });
  const seat = [a.desk[0], a.desk[1] - 1.45];
  root.position.set(seat[0], 0, seat[1]);
  const label = document.createElement('div'); label.className = 'lb'; document.getElementById('labels').append(label);
  const meja = { lane: 0, gate: [[seat[0] + 3.2, 0], [seat[0] + 3.2, seat[1]], seat], pose: 'duduk' };
  Object.assign(a, { i, root, body, head, fm, armL, armR, legL, legR, paper, props, meja, spot: meja, label, path: [], state: 'santai', doing: 'Istirahat', hobby: null, until: 0, pct: null, cheer: 0 });
}

/* ---------- tempat dan jalur ---------- */
// Dua lorong (z 0 dan z 12,6) disambung gang di x -3; tiap tempat punya "gerbang" dari lorongnya
const spot = (lane, x, z, pose, label, yaw = 0, gate) => ({ lane, pose, label, yaw, gate: gate ?? [[x, lane], [x, z]] });
const HOBI = [
  spot(0, 12.4, 3.8, 'kopi', 'Ngopi di pantry'),
  spot(0, 14.8, 4.8, 'kopi', 'Ngobrol di pantry', -.6),
  spot(0, 13, 7, 'kopi', 'Seduh kopi', .5),
  spot(0, -16, 1.9, 'baca', 'Baca buku'),
  spot(12.6, -15.6, 19, 'game', 'Main game', -Math.PI / 2),
  spot(12.6, -15.6, 23, 'game', 'Main game bareng', -Math.PI / 2),
  spot(12.6, -13, 26, 'arcade', 'Main arcade', Math.PI / 2),
  spot(12.6, -8.9, 20.5, 'pingpong', 'Main ping pong', Math.PI / 2),
  spot(12.6, -1.6, 20.5, 'pingpong', 'Main ping pong', -Math.PI / 2),
  spot(12.6, 2.4, 23.4, 'tidur', 'Tidur siang', 0, [[4.6, 12.6], [4.6, 23.4], [2.4, 23.4]]),
  spot(12.6, 7.6, 23.4, 'tidur', 'Rebahan', 0, [[9.8, 12.6], [9.8, 23.4], [7.6, 23.4]]),
  spot(12.6, 13.6, 21, 'lari', 'Lari di treadmill'),
  spot(12.6, 17.8, 26, 'angkat', 'Angkat beban'),
];
function go(a, to) {
  if (a.spot === to) return;
  const keluar = [...a.spot.gate].reverse().slice(1);
  const pindah = a.spot.lane === to.lane ? [] : [[-3, a.spot.lane], [-3, to.lane]];
  a.path.push(...keluar, ...pindah, ...to.gate); // kalau sedang jalan, selesaikan dulu baru belok
  a.spot = to;
}
function pick(a) {
  const terpakai = new Set(AG.filter((o) => o !== a).map((o) => o.spot));
  const kosong = HOBI.filter((h) => h !== a.spot && !terpakai.has(h));
  // Ping pong butuh lawan: kalau satu sisi sudah terisi, sisi lain lebih sering dipilih
  const lawan = kosong.find((h) => h.pose === 'pingpong' && [...terpakai].some((o) => o.pose === 'pingpong'));
  const pilih = lawan && Math.random() < .6 ? lawan : kosong[Math.floor(Math.random() * kosong.length)];
  a.hobby = pilih.label;
  a.until = Date.now() + 30_000 + Math.random() * 30_000;
  go(a, pilih);
}

/* ---------- perpindahan ---------- */
const PERAN = Object.fromEntries(AG.map((a) => [a.id, a]));
function set(id, stateName, doing, pct) {
  const a = PERAN[id];
  Object.assign(a, { state: stateName, doing, pct });
  if (stateName === 'santai') return pick(a);
  a.hobby = null;
  go(a, a.meja);
}
function give(from, to) {
  const a = PERAN[from], [x, z] = PERAN[to].desk;
  Object.assign(a, { state: 'antar', doing: `Menyerahkan tugas ke ${to}`, hobby: null, pct: null, sampai: Date.now() + 7000 });
  go(a, spot(0, x - 3, z - .6));
}

/* ---------- kamera: geser untuk memutar, gulir untuk zoom ---------- */
const view = { yaw: 0, pitch: .76, dist: 62, target: new T.Vector3(0, 1, 0) };
const now = { yaw: -.5, pitch: .9, dist: 70, target: new T.Vector3(0, 1, 0) };
let follow = null, drag = null, moved = 0;
const fit = () => Math.max(64, 80 / Math.max(.45, size()[0] / size()[1]));
function focus(id) {
  follow = id;
  view.dist = id ? 17 : fit(); view.pitch = id ? .5 : .76; if (!id) view.yaw = 0;
  cards();
}
const canvas = renderer.domElement;
canvas.onpointerdown = (e) => { drag = [e.clientX, e.clientY]; moved = 0; canvas.setPointerCapture(e.pointerId); };
canvas.onpointermove = (e) => {
  if (!drag) return;
  const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; drag = [e.clientX, e.clientY]; moved += Math.abs(dx) + Math.abs(dy);
  view.yaw = Math.max(-1.1, Math.min(1.3, view.yaw - dx * .006));
  view.pitch = Math.max(.18, Math.min(1.35, view.pitch + dy * .005));
};
canvas.onpointerup = (e) => {
  drag = null;
  if (moved > 6) return;
  const ray = new T.Raycaster();
  const r = canvas.getBoundingClientRect();
  ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), cam);
  const hit = ray.intersectObjects(AG.map((a) => a.root), true)[0];
  if (hit) focus(hit.object.userData.agent);
};
canvas.onwheel = (e) => { e.preventDefault(); view.dist = Math.max(10, Math.min(130, view.dist * (1 + e.deltaY * .001))); };
document.getElementById('all').onclick = () => focus(null);
document.getElementById('night').onclick = (e) => {
  const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
  e.currentTarget.setAttribute('aria-pressed', on); e.currentTarget.textContent = on ? 'Siang' : 'Malam';
  sky.intensity = on ? .34 : .75; sun.intensity = on ? .3 : .85; sun.color.set(on ? 0x9db4ff : 0xfff1d6);
  scene.background.set(on ? '#10182f' : '#8fd0ff');
};
/* ---------- data asli ---------- */
// Kartu berjalan lebih dipercaya; tanpa kartu, percakapan yang masih berlangsung (mis. grup chat) ikut terbaca
function derive(id) {
  const mine = (state.tasks ?? []).filter((t) => t.assignee === id);
  const running = mine.find((t) => t.status === 'running');
  const act = state.activity?.[id];
  if (running) {
    const p = state.progress?.find((x) => x.id === running.id);
    const fresh = act?.busy && act.at >= running.started_at;
    return ['kerja', fresh ? act.doing : p?.step ?? 'Mulai bekerja', p?.percent ?? null, running];
  }
  if (act?.busy) return ['kerja', act.doing, null, null];
  const blocked = mine.find((t) => t.status === 'blocked');
  if (blocked) return ['blokir', 'Terblokir, menunggu kamu', null, blocked];
  return ['santai', 'Istirahat', null, null];
}

function apply() {
  if (!state.tasks || !state.activity) return;
  let changed = false;
  for (const a of AG) {
    if (a.sampai > Date.now()) continue; // sedang mengantar
    const [stateName, doing, pct, task] = derive(a.id);
    a.task = task;
    if (a.ready && a.state === stateName && a.doing === doing && a.pct === pct) {
      // Yang sedang istirahat sesekali ganti kegiatan
      if (stateName === 'santai' && !a.path.length && Date.now() > a.until) { pick(a); changed = true; }
      continue;
    }
    a.ready = true;
    changed = true;
    set(a.id, stateName, doing, pct);
  }
  if (changed) keepFocus(cards);
  log();
}

// Kartu baru dari rekan = berkas diantar; kartu yang beres = lompat senang
let seen;
function react() {
  const cardsNow = new Map(state.tasks.map((t) => [t.id, t.status]));
  if (seen) {
    for (const t of state.tasks) {
      const before = seen.get(t.id);
      if (!before && t.created_by !== t.assignee && PERAN[t.created_by] && PERAN[t.assignee]) give(t.created_by, t.assignee);
      if (before === 'running' && t.status === 'done' && PERAN[t.assignee]) PERAN[t.assignee].cheer = 2.5;
    }
  }
  seen = cardsNow;
}

function cards() {
  const f = $('cards');
  if (!f.children.length) {
    for (const a of AG) {
      const b = el('button', null, { type: 'button', 'data-id': a.id, 'data-key': `agent-${a.id}` });
      b.onclick = () => focus(follow === a.id ? null : a.id);
      f.append(b);
    }
  }
  for (const b of f.children) {
    const a = PERAN[b.dataset.id];
    b.classList.toggle('on', follow === a.id);
    b.setAttribute('aria-pressed', follow === a.id);
    b.replaceChildren(el('strong', a.id), el('small', `${a.doing}${a.hobby ? `: ${a.hobby}` : ''}${a.pct === null ? '' : ` · ${a.pct}%`}`));
  }
  log();
}

const jam = (s) => new Date(s * 1000).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
let logged = '';
function log() {
  const a = follow && PERAN[follow];
  $('log').hidden = !a;
  if (!a) { logged = ''; return; }
  const recent = state.activity?.[a.id]?.recent ?? [];
  const signature = JSON.stringify([a.id, a.task?.id, recent]);
  if (signature === logged) return;
  logged = signature;
  const list = el('ol');
  list.append(...recent.map((r) => {
    const li = el('li', r.doing);
    li.append(el('small', jam(r.at)));
    return li;
  }));
  $('log').replaceChildren(el('strong', `Langkah terakhir ${a.id}`), recent.length ? list : el('p', 'Belum ada kegiatan tercatat.'));
  if (a.task) $('log').append(el('a', `Buka kartu: ${a.task.title}`, { href: `/kanban#${a.task.id}` }));
}

/* ---------- gerak ---------- */
const ease = (o, k, v, s) => { o[k] += (v - o[k]) * s; };
function animate(a, dt, t) {
  const p = a.root.position;
  let walking = false, step2 = 9 * dt;
  while (a.path.length && step2 > 0) {
    const [x, z] = a.path[0], dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
    if (d <= step2) { p.x = x; p.z = z; a.path.shift(); step2 -= d; continue; }
    p.x += dx / d * step2; p.z += dz / d * step2; step2 = 0; walking = true;
    turn(a, Math.atan2(dx, dz), dt * 14);
  }
  const pose = walking || a.path.length ? 'jalan' : a.spot.pose;
  if (!walking) turn(a, a.spot.yaw ?? 0, dt * 8);
  const s = Math.min(1, dt * 14), w = Math.sin(t * 11 + a.i), idle = Math.sin(t * 1.8 + a.i * 2);
  let legL = 0, legR = 0, armL = idle * .05, armR = -idle * .05, y = 0, headY = 0, headX = 0, lie = 0;
  const jalan = () => { legL = w * .75; legR = -w * .75; armL = -w * .7; armR = w * .7; y = Math.abs(w) * .14; };
  if (walking) jalan();
  else if (pose === 'duduk') {
    y = -.02; legL = legR = -1.5;
    if (a.state === 'kerja') { armL = -1.15 + Math.sin(t * 17 + a.i) * .16; armR = -1.15 - Math.sin(t * 17 + a.i) * .16; headX = .1; headY = Math.sin(t * .7 + a.i) * .18; }
    else if (a.state === 'blokir') { armR = -2.9 + Math.sin(t * 6) * .25; armL = -.5; headY = Math.sin(t * 1.5) * .35; }
  } else if (pose === 'kopi') { headY = idle * .4; armR = -1 + Math.sin(t * 1.3 + a.i) * .5; }
  else if (pose === 'baca') { y = -.35; legL = legR = -1.5; armL = armR = -1.2; headX = .3; }
  else if (pose === 'game') { y = -.6; legL = legR = -1.45; armL = -1 + Math.sin(t * 19 + a.i) * .08; armR = -1 - Math.sin(t * 23) * .08; headY = Math.sin(t * .9 + a.i) * .15; }
  else if (pose === 'arcade') { armL = -1.3 + Math.sin(t * 20) * .2; armR = -1.3 - Math.sin(t * 15) * .25; y = Math.abs(Math.sin(t * 3)) * .06; }
  else if (pose === 'pingpong') { armR = -1.3 + Math.sin(t * 5 + (a.spot.yaw > 0 ? 0 : Math.PI)) * .8; armL = -.4; y = Math.abs(Math.sin(t * 5)) * .1; }
  else if (pose === 'tidur') { lie = -Math.PI / 2; y = 1.35; }
  else if (pose === 'lari') { jalan(); y += .5; }
  else if (pose === 'angkat') { armL = armR = -1.6 - (Math.sin(t * 3) + 1) * .7; }
  if (a.cheer > 0) { a.cheer -= dt; if (!walking) { y = Math.abs(Math.sin(t * 9)) * .8; armL = armR = -2.8; lie = 0; } }
  if (a.state === 'antar') armL = armR = -1.3;
  a.paper.visible = a.state === 'antar';
  for (const [name, list] of Object.entries(a.props)) list.forEach((o) => { o.visible = name === pose; });
  for (const [o, v] of [[a.legL, legL], [a.legR, legR], [a.armL, armL], [a.armR, armR], [a.body, lie]]) ease(o.rotation, 'x', v, s);
  ease(a.body.position, 'y', y, s); ease(a.head.rotation, 'y', headY, s); ease(a.head.rotation, 'x', headX, s);
  a.fm.material.map = a.state === 'blokir' ? FACES.bingung : pose === 'tidur' || (t + a.i * 1.3) % 3.6 < .13 ? FACES.kedip : FACES.biasa;
}
function turn(a, yaw, k) {
  const diff = Math.atan2(Math.sin(yaw - a.root.rotation.y), Math.cos(yaw - a.root.rotation.y));
  a.root.rotation.y += diff * Math.min(1, k);
}
const v = new T.Vector3();
function label(a) {
  const tidur = !a.path.length && a.spot.pose === 'tidur';
  v.set(0, tidur ? 2.6 : 4.35 + a.body.position.y, tidur ? -2 : 0).add(a.root.position).project(cam);
  const text = a.state === 'blokir' ? `! ${a.doing}` : a.state === 'santai' ? `${a.hobby}${tidur ? ' z z' : ''}` : a.doing;
  const key = `${a.state}|${text}|${a.pct}`;
  if (a.label.dataset.key !== key) {
    a.label.dataset.key = key;
    const nodes = [Object.assign(document.createElement('div'), { className: 'nm', textContent: a.id })];
    const bb = Object.assign(document.createElement('div'), { className: `bb ${a.state}`, textContent: text });
    if (a.pct !== null) { const bar = document.createElement('i'), fill = document.createElement('b'); fill.style.width = `${a.pct}%`; bar.append(fill); bb.append(bar); }
    nodes.unshift(bb);
    a.label.replaceChildren(...nodes);
  }
  a.label.style.left = `${(v.x + 1) / 2 * size()[0]}px`;
  a.label.style.top = `${(1 - v.y) / 2 * size()[1]}px`;
  a.label.style.zIndex = Math.round((1 - v.z) * 1e5);
  a.label.hidden = v.z > 1;
}

scene.background = new T.Color('#8fd0ff');
function resize() {
  const [w, h] = size();
  renderer.setSize(w, h, false);
  cam.aspect = w / h;
  cam.updateProjectionMatrix();
  if (!follow) view.dist = fit();
}
new ResizeObserver(resize).observe(host);
const clock = new T.Clock();
let t = 0, screens = 0;
renderer.setAnimationLoop(() => {
  const dt = Math.min(.05, clock.getDelta()); t += dt;
  for (const a of AG) animate(a, dt, t);
  if ((screens += dt) > .15) {
    screens = 0;
    AG.forEach((a) => screenDraw(a, t));
    tvDraw(AG.some((a) => !a.path.length && a.spot.pose === 'game'), t);
  }
  // Bola hanya melambung dari sisi ke sisi kalau dua pemain sudah di meja
  const duel = AG.filter((a) => !a.path.length && a.spot.pose === 'pingpong').length === 2;
  ball.position.set(duel ? -5.25 + Math.asin(Math.sin(t * 5 - Math.PI / 2)) / (Math.PI / 2) * 3 : -6.5, duel ? 2.2 + Math.abs(Math.cos(t * 5)) * .9 : 2, 20.5);
  steam.forEach((s, i) => { const k = (t * .6 + i / 3) % 1; s.position.y = 2.5 + k; s.position.x = 17.3 + Math.sin(k * 6 + i) * .12; s.material.opacity = .6 * (1 - k); });
  if (follow) view.target.copy(by[follow].root.position).setY(2.2); else view.target.set(0, 0, 10);
  const s = 1 - Math.exp(-dt * 4);
  ease(now, 'yaw', view.yaw, s); ease(now, 'pitch', view.pitch, s); ease(now, 'dist', view.dist, s); now.target.lerp(view.target, s);
  cam.position.set(Math.sin(now.yaw) * Math.cos(now.pitch), Math.sin(now.pitch), Math.cos(now.yaw) * Math.cos(now.pitch)).multiplyScalar(now.dist).add(now.target);
  cam.lookAt(now.target);
  renderer.render(scene, cam);
  AG.forEach(label);
});
resize();
cards();
onData = (key) => {
  if (key === 'tasks') react();
  if (key === 'tasks' || key === 'activity' || key === 'progress') apply();
};
setInterval(apply, 1000); // selesai mengantar, kembali ke keadaan sebenarnya
connect();
