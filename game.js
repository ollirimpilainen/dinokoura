(() => {
'use strict';
const $ = i => document.getElementById(i), T = window.THREE, C = window.CANNON;
const fail = t => { const e = document.createElement('p'); e.id = 'err'; e.textContent = t; document.body.append(e); };
if (!T || !C) return fail('Pelin osia ei saatu ladattua. Tarkista verkkoyhteys ja lataa sivu uudelleen.');
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('dinokoura.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('dinokoura.' + k, JSON.stringify(v)); } catch {} } };

/* ---------- Asetukset ja tila ---------- */
const TRIES = 10, DT = 1 / 60;
const LEVELS = { easy: { fi: 'Helppo', grip: 1.3, sway: .35, reach: 1.25 }, normal: { fi: 'Normaali', grip: .97, sway: .8, reach: 1 }, hard: { fi: 'Vaikea', grip: .82, sway: 1.5, reach: .9 } };
const MACH = { dinos: 'Dinosaurukset', fossils: 'Munat ja fossiilit' };
const X0 = -2.15, X1 = 2.3, Z0 = 1.4, Z1 = -1.5, TOP = 4.35, HOLE = { x: -1.3, z: .6 };
const RAMP = .55, HUB = .2, OPEN = .56, ELB = [.42, -.78], TIP = [-.13, -1.52];
const cfg = Object.assign({ machine: 'dinos', level: 'normal', ctrl: 'two', sound: true }, store.get('cfg', {}));
const coll = store.get('coll', {});
let G = null; // käynnissä oleva peli
const claw = { x: X0, z: Z0, vx: 0, vz: 0, y: TOP, ang: [OPEN, OPEN, OPEN], sx: 0, sz: 0, svx: 0, svz: 0, held: null, slip: 0 };
let phase = 'idle', timer = 0, keys = {};

/* ---------- Ääni ---------- */
let ac, hum;
const audio = () => { if (!cfg.sound) return; try { ac ||= new (window.AudioContext || webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch {} };
const tone = (f, d = .12, t = 0, type = 'triangle', v = .12, f2) => { if (!ac || !cfg.sound) return; const o = ac.createOscillator(), g = ac.createGain(), s = ac.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, s); if (f2) o.frequency.exponentialRampToValueAtTime(f2, s + d); g.gain.setValueAtTime(v, s); g.gain.exponentialRampToValueAtTime(.0008, s + d); o.connect(g).connect(ac.destination); o.start(s); o.stop(s + d); };
const motor = v => { if (!ac) return; if (!hum) { const o = ac.createOscillator(), f = ac.createBiquadFilter(); hum = { o, g: ac.createGain() }; o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 420; hum.g.gain.value = 0; o.connect(f).connect(hum.g).connect(ac.destination); o.start(); } const on = cfg.sound ? Math.min(1, v) : 0; hum.g.gain.setTargetAtTime(on * .05, ac.currentTime, .05); hum.o.frequency.setTargetAtTime(62 + on * 40, ac.currentTime, .06); };
const buzz = p => { try { navigator.vibrate?.(p); } catch {} };
const jingle = rare => (rare ? [523, 659, 784, 1047, 1319, 1568] : [523, 659, 784, 1047]).forEach((f, i) => tone(f, .28, i * .09));

/* ---------- Näkymä ---------- */
let R; try { R = new T.WebGLRenderer({ canvas: $('cv'), alpha: true, antialias: true }); } catch { return fail('Selain ei tue 3D-grafiikkaa (WebGL), jota peli tarvitsee.'); }
R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.shadowMap.autoUpdate = false; R.setScissorTest(true);
const scene = new T.Scene(), cam = new T.PerspectiveCamera(28, 1, 1, 60), side = new T.OrthographicCamera(-2.6, 2.6, 5, -.2, .1, 30);
cam.layers.enable(1); side.position.set(12, 0, 0); side.lookAt(0, 0, 0);
scene.add(new T.HemisphereLight('#fff6e6', '#a98468', 2.1)); const front = new T.DirectionalLight('#fff1d8', 1.5); front.position.set(-3, 5, 12); scene.add(front);
const sun = new T.DirectionalLight('#ffe9c4', 2); sun.position.set(1.2, 11, 4.2); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; sun.shadow.radius = 5;
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 5, bottom: -5, near: 1, far: 18 }); scene.add(sun);
const M = (c, o) => new T.MeshStandardMaterial({ color: c, roughness: .8, ...o });
const red = M('#17685f'), white = M('#fbeed0', { emissive: '#5a4a30', emissiveIntensity: .35 }), dark = M('#12302e'), lava = M('#ee5a2c'), metal = M('#cfd3d4', { roughness: .35, metalness: .35 }), moss = M('#dcb26a', { roughness: 1 });
const box = (m, x0, x1, y0, y1, z0, z1, o = {}) => { const b = new T.Mesh(new T.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), m); b.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); b.castShadow = !!o.cast; b.receiveShadow = true; b.layers.set(o.all ? 0 : 1); scene.add(b); return b; };
const ctex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
const rnd = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const signTex = ctex(1024, 256, () => {});
const drawSign = () => { const x = signTex.image.getContext('2d'); x.fillStyle = '#f7efdc'; x.fillRect(0, 0, 1024, 256); x.fillStyle = '#0f4a44'; x.font = '700 150px Grandstander, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Dinokoura', 512, 142); signTex.needsUpdate = true; };
drawSign(); document.fonts?.load('700 150px Grandstander', 'ä').then(drawSign, () => {});

(function cabinet() {
  // Lattia ja kuilu
  box(moss, HOLE.x, 3, -1.2, 0, -2.2, 2.2, { all: 1 }); box(moss, -3, HOLE.x, -1.2, 0, -2.2, HOLE.z, { all: 1 });
  const r = rnd(4), tuft = new T.InstancedMesh(new T.SphereGeometry(1, 6, 5), M('#c4934c', { roughness: 1 }), 420), o = new T.Object3D(); let n = 0;
  while (n < 420) { const x = -3 + r() * 6, z = -2.2 + r() * 4.4; if (x < HOLE.x + .08 && z > HOLE.z - .08) continue; o.position.set(x, 0, z); o.scale.set(.05 + r() * .06, .02 + r() * .03, .05 + r() * .06); o.updateMatrix(); tuft.setMatrixAt(n++, o.matrix); } tuft.receiveShadow = true; scene.add(tuft);
  const glass = new T.MeshStandardMaterial({ color: '#d8f0f2', transparent: true, opacity: .28, roughness: .1, depthWrite: false });
  box(glass, HOLE.x - .04, HOLE.x + .04, 0, .7, HOLE.z, 2.2); box(glass, -3, HOLE.x, 0, .7, HOLE.z - .04, HOLE.z + .04);
  box(white, HOLE.x - .06, HOLE.x + .06, .68, .76, HOLE.z - .06, 2.2); box(white, -3, HOLE.x, .68, .76, HOLE.z - .06, HOLE.z + .06);
  // Hiekkarinteet reunoilla: vierittävät palkinnot kouran ulottuville
  const ramp = (w, len, x, z, ry) => { const p = new T.Shape([[0, 0], [w, 0], [0, w]].map(q => new T.Vector2(...q))), m = new T.Mesh(new T.ExtrudeGeometry(p, { depth: len, bevelEnabled: false }), moss); m.position.set(x, 0, z); m.rotation.y = ry; m.receiveShadow = true; m.layers.set(1); scene.add(m); };
  ramp(RAMP, 2.8, -3, -2.2, 0); ramp(RAMP, 4.4, 3, 2.2, Math.PI); ramp(RAMP, 6, 3, -2.2, -Math.PI / 2);
  // Takaseinä: maalattu viidakko
  const birch = ctex(1024, 1024, (x, w, h) => {
    const q = rnd(11), g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#bfe3cf'); g.addColorStop(.7, '#f6e2a4'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.lineCap = 'round'; const fern = (bx, by, len, c, n) => { x.strokeStyle = x.fillStyle = c; for (let i = 0; i < n; i++) { const a = -Math.PI * (.12 + .76 * i / (n - 1)), dx = Math.cos(a), dy = Math.sin(a); for (let k = 0; k <= 16; k++) { const u = k / 16, px = bx + dx * len * u, py = by + dy * len * u + u * u * len * .55, l = len * .2 * Math.sin(Math.PI * Math.min(1, u * .85 + .15)); x.save(); x.translate(px, py); x.rotate(Math.atan2(dy + 1.1 * u, dx)); x.beginPath(); x.ellipse(0, -l * .5, len * .03, l * .6, .5, 0, 7); x.ellipse(0, l * .5, len * .03, l * .6, -.5, 0, 7); x.fill(); x.restore(); } } };
    const palm = (bx, top, wd, c, c2, len) => { x.fillStyle = c; x.beginPath(); x.moveTo(bx - wd, h); x.lineTo(bx - wd * .5, top); x.lineTo(bx + wd * .5, top); x.lineTo(bx + wd, h); x.fill(); fern(bx, top, len, c2, 8); };
    for (let i = 0; i < 6; i++) palm(70 + i * 180 + q() * 40, 260 + q() * 220, 13, '#a9c79a', '#93c0a0', 170); for (let i = 0; i < 4; i++) palm(120 + i * 270 + q() * 40, 170 + q() * 240, 21, '#8a7a55', '#4d9a78', 220); for (let i = 0; i < 9; i++) fern(i * 128, h - 60 + q() * 60, 230 + q() * 90, i % 2 ? '#2f7f63' : '#3f936c', 7); });
  box(M('#fff', { map: birch, roughness: 1 }), -3, 3, 0, 5.6, -2.3, -2.2);
  const sg = new T.MeshStandardMaterial({ color: '#cfe9ea', transparent: true, opacity: .13, depthWrite: false }); box(sg, -3.05, -3, 0, 5.6, -2.2, 2.2); box(sg, 3, 3.05, 0, 5.6, -2.2, 2.2);
  // Nurkkapylväät ja räystäs
  for (const x of [-3.2, 3.2]) for (const z of [-2.35, 2.35]) box(white, x - .15, x + .15, -3, 5.9, z - .15, z + .15);
  box(red, -3.35, 3.35, 5.6, 5.95, -2.5, 2.5); box(white, -3.45, 3.45, 5.55, 5.7, 2.45, 2.56);
  // Kaareva katto ja stegosauruksen selkälevyt
  const s = new T.Shape(); s.moveTo(-3.45, 0); for (let i = 0; i <= 40; i++) { const a = Math.PI * (1 - i / 40); s.lineTo(Math.cos(a) * 3.45, Math.sin(a) * 1.25); }
  const add3 = (m, x, y, z, rz = 0) => { m.position.set(x, y, z); m.rotation.z = rz; m.layers.set(1); scene.add(m); };
  add3(new T.Mesh(new T.ExtrudeGeometry(s, { depth: 5, bevelEnabled: false, curveSegments: 4 }), red), 0, 5.94, -2.5);
  const pl = new T.Shape([[-.42, -.12], [-.5, .22], [0, .95], [.5, .22], [.42, -.12]].map(p => new T.Vector2(...p)));
  for (const [z, off, mt] of [[2.05, 0, lava], [1.5, .5, M('#c93f1f')]]) for (let i = 0; i < 7; i++) { const a = Math.PI * (.93 - (i + off) * .143); if (a < .1) continue; const k = .62 + .38 * Math.sin(a), m = new T.Mesh(new T.ExtrudeGeometry(pl, { depth: .1, bevelEnabled: true, bevelSize: .05, bevelThickness: .04, bevelSegments: 2 }), mt); m.scale.setScalar(k); add3(m, Math.cos(a) * 3.4, 5.94 + Math.sin(a) * 1.22, z, Math.atan2(Math.sin(a) / 1.25, Math.cos(a) / 3.45) - Math.PI / 2); }
  const sign = new T.Mesh(new T.BoxGeometry(3.5, .87, .1), [white, white, white, white, new T.MeshBasicMaterial({ map: signTex }), white]); sign.position.set(0, 6.42, 2.62); sign.layers.set(1); scene.add(sign);
  const bulb = new T.MeshBasicMaterial({ color: '#fff0b0' }); for (let i = 0; i < 13; i++) { const b = new T.Mesh(new T.SphereGeometry(.085, 10, 8), bulb); b.position.set(-3 + i * .5, 5.42 - Math.sin(i % 6 / 6 * Math.PI) * .13, 2.5); b.layers.set(1); scene.add(b); }
  // Jalusta: luukku vasemmalla, nappipaneeli oikealla
  const F = 2.5; box(red, -3.05, 3.05, -1.2, -.12, 2.25, F); box(red, -3.05, 3.05, -3, -2.6, 2.25, F); box(red, -.8, 3.05, -2.6, -1.2, 2.25, F); box(red, -3.05, -2.95, -2.6, -1.2, 2.25, F);
  for (let x = -2.6; x < 3; x += .42) { box(dark, x, x + .02, -1.08, -.14, F, F + .005); if (x > -.7) box(dark, x, x + .02, -3, -1.2, F, F + .005); }
  box(white, -3.35, 3.35, -.14, .06, 2.2, 2.62); box(white, -3.05, -.7, -1.24, -1.12, F, F + .08); box(white, -3.05, -.7, -2.68, -2.56, F, F + .08); box(white, -.82, -.7, -2.6, -1.2, F, F + .08);
  box(dark, -3, -.8, -2.6, -2.5, 0, 2.4); box(dark, -3, -.8, -2.6, -1.2, -.1, 0); box(dark, -3.05, -3, -2.6, 0, 0, 2.3); box(dark, -.82, -.78, -2.6, -1.2, 0, 2.3);
  box(dark, -3.01, HOLE.x, -1.2, -.01, HOLE.z - .02, HOLE.z + .01); box(dark, HOLE.x - .01, HOLE.x + .02, -1.2, -.01, HOLE.z, 2.2); box(dark, -3, HOLE.x, -1.2, -.02, 2.2, 2.25);
  box(red, 3, 3.2, -3, 0, -2.4, 2.4); box(white, -.5, 2.85, -2.8, -.4, F, F + .06);
})();

// Koura
const rail = box(metal, -.09, .09, 5.35, 5.5, -2.2, 2.2), cart = box(red, -.3, .3, 5.2, 5.5, -.3, .3), cable = new T.Mesh(new T.CylinderGeometry(.03, .03, 1, 8), dark); scene.add(cable);
const head = new T.Group(); scene.add(head);
{ const part = (g, m, y, s = 1) => { const p = new T.Mesh(g, m); p.position.y = y; p.castShadow = true; head.add(p); }; part(new T.CylinderGeometry(.2, .33, .32, 24), lava, .18); part(new T.CylinderGeometry(.35, .35, .09, 24), white, 0); part(new T.SphereGeometry(.13, 16, 12), metal, -.06); }
const bar = (a, b, r) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), m = new T.Mesh(new T.CapsuleGeometry(r, d, 4, 10), metal); m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0); m.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.PI / 2; m.castShadow = true; return m; };
const AZ = [90, 210, 330].map(d => d * Math.PI / 180);
const fingers = AZ.map(a => { const o = new T.Group(), f = new T.Group(); o.rotation.y = -a; f.position.x = HUB; f.add(bar([0, 0], ELB, .055), bar(ELB, [TIP[0] * .7 + ELB[0] * .3, TIP[1] * .7 + ELB[1] * .3], .07)); const j = new T.Mesh(new T.SphereGeometry(.1, 12, 10), lava); j.position.set(...ELB, 0); f.add(j); const t = new T.Mesh(new T.ConeGeometry(.1, .5, 12), white); t.position.set(TIP[0] * .72 + ELB[0] * .28 - .02, TIP[1] * .8 + ELB[1] * .2, 0); t.rotation.z = Math.atan2(TIP[1] - ELB[1], TIP[0] - ELB[0]) - Math.PI / 2; t.castShadow = true; f.add(t); o.add(f); head.add(o); return f; });
const guideM = new T.MeshBasicMaterial({ color: '#a3260c', transparent: true, opacity: .55, depthWrite: false });
const guide = new T.Mesh(new T.CylinderGeometry(.022, .022, 1, 6), guideM); scene.add(guide);
const ring = new T.Mesh(new T.RingGeometry(.26, .33, 32), new T.MeshBasicMaterial({ color: '#a3260c', transparent: true, opacity: .8, depthTest: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .03; ring.layers.set(1); scene.add(ring);

/* ---------- Fysiikka ---------- */
const wall = (x0, x1, y0, y1, z0, z1) => { const b = new C.Body({ mass: 0, collisionFilterGroup: 1, collisionFilterMask: 2 }); b.addShape(new C.Box(new C.Vec3((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2))); b.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); W.addBody(b); return b; };
// Maailma rakennetaan alusta joka pelille, jotta päivän kone on aina samanlainen
let W, FB;
function buildWorld() {
C.Body.idCounter = 0; W = new C.World(); W.gravity.set(0, -11, 0); W.broadphase = new C.NaiveBroadphase(); W.solver.iterations = 14; W.allowSleep = true; W.defaultContactMaterial.friction = .45; W.defaultContactMaterial.restitution = .08;
wall(HOLE.x, 4, -1.2, 0, -3, 3); wall(-4, HOLE.x, -1.2, 0, -3, HOLE.z);
wall(-5, -3, -3, 9, -4, 4); wall(3, 5, -3, 9, -4, 4); wall(-5, 5, -3, 9, -4.2, -2.2); wall(-5, 5, -3, 9, 2.2, 4.2);
wall(HOLE.x - .04, HOLE.x + .04, 0, .74, HOLE.z, 2.2); wall(-3, HOLE.x, 0, .74, HOLE.z - .04, HOLE.z + .04);
for (const [x, z, dx, dz, l] of [[-3, -.8, 1, 0, 1.4], [3, 0, -1, 0, 2.3], [0, -2.2, 0, 1, 3]]) { // rinteen pinta: 45 asteen levy
  const b = new C.Body({ mass: 0, collisionFilterGroup: 1, collisionFilterMask: 2 }), k = RAMP / 2 - .3 * Math.SQRT1_2; b.addShape(new C.Box(dx ? new C.Vec3(.6, .3, l) : new C.Vec3(l, .3, .6))); b.position.set(x + dx * k, k, z + dz * k); b.quaternion.setFromAxisAngle(dx ? new C.Vec3(0, 0, 1) : new C.Vec3(1, 0, 0), dx ? -dx * Math.PI / 4 : Math.PI / 4); W.addBody(b); }
wall(-4, 0, -3.5, -2.5, -1, 3); wall(-.8, 0, -2.5, -1.2, -1, 3); wall(-4, 0, -2.5, -1.2, -1, .1);
FB = AZ.map(() => { const b = new C.Body({ mass: 0, type: C.Body.KINEMATIC, collisionFilterGroup: 4, collisionFilterMask: 2 }); b.addShape(new C.Sphere(.1), new C.Vec3(...TIP, 0)); b.addShape(new C.Sphere(.09), new C.Vec3((TIP[0] + ELB[0]) / 2, (TIP[1] + ELB[1]) / 2, 0)); b.addShape(new C.Sphere(.09), new C.Vec3(...ELB, 0)); b.allowSleep = false; W.addBody(b); return b; });
}
buildWorld();
const headPos = () => ({ x: claw.x + claw.sx, y: claw.y, z: claw.z + claw.sz });
const tipOf = (i, ang = claw.ang[i]) => { const h = headPos(), r = HUB + TIP[0] * Math.cos(ang) - TIP[1] * Math.sin(ang); return { x: h.x + Math.cos(AZ[i]) * r, y: h.y + TIP[0] * Math.sin(ang) + TIP[1] * Math.cos(ang), z: h.z + Math.sin(AZ[i]) * r }; };
const qa = new C.Quaternion(), qb = new C.Quaternion(), qt = new C.Quaternion(), UY = new C.Vec3(0, 1, 0), UZ = new C.Vec3(0, 0, 1);
function driveFingers(snap) {
  const h = headPos();
  FB.forEach((b, i) => { qa.setFromAxisAngle(UY, -AZ[i]); qb.setFromAxisAngle(UZ, claw.ang[i]); qa.mult(qb, qt); b.quaternion.copy(qt);
    const p = [h.x + Math.cos(AZ[i]) * HUB, h.y, h.z + Math.sin(AZ[i]) * HUB];
    if (snap) { b.position.set(...p); b.velocity.set(0, 0, 0); } else b.velocity.set((p[0] - b.position.x) / DT, (p[1] - b.position.y) / DT, (p[2] - b.position.z) / DT); });
}
let toys = [];
const v3 = new C.Vec3();
const spheres = (t, f) => { for (let i = 0; i < t.b.shapes.length; i++) { t.b.quaternion.vmult(t.b.shapeOffsets[i], v3); f(t.b.position.x + v3.x, t.b.position.y + v3.y, t.b.position.z + v3.z, t.b.shapes[i].radius); } };
function addToy(id, s) {
  const d = TOYS.all[id], b = new C.Body({ mass: 1, linearDamping: .08, angularDamping: .35, collisionFilterGroup: 2, collisionFilterMask: 7 });
  d.ph.forEach(p => b.addShape(new C.Sphere(p[3]), new C.Vec3(p[0] - d.com[0], p[1] - d.com[1], p[2] - d.com[2])));
  b.sleepSpeedLimit = .16; b.sleepTimeLimit = .5; b.position.set(...s.p); b.quaternion.set(...s.q); W.addBody(b);
  const m = d.make(); scene.add(m); const t = { id, d, b, m, out: 0 }; toys.push(t); return t;
}
const removeToy = t => { W.remove ? W.remove(t.b) : W.removeBody(t.b); scene.remove(t.m); toys = toys.filter(x => x !== t); };
const clearToys = () => toys.slice().forEach(removeToy);
function fill(machine, seed) {
  clearToys(); buildWorld(); const r = rnd(seed), big = machine === 'dinos', ids = TOYS.sets[machine].filter(i => !TOYS.all[i].rare), rare = TOYS.sets[machine].find(i => TOYS.all[i].rare), n = big ? 13 : 26, list = [];
  while (list.length < n) list.push(...ids.map(i => [r(), i]).sort((a, b) => a[0] - b[0]).map(a => a[1])); list.length = n; if (r() < .4) list[Math.floor(r() * n)] = rare;
  const plug = [wall(-4, HOLE.x + .1, 0, 9, HOLE.z - .1, 3)], g = big ? 1.12 : .74, slots = [];
  for (let y = 0; slots.length < n; y++) { const row = []; for (let x = -2.4; x <= 2.45; x += g) for (let z = -1.6; z <= 1.65; z += g) if (x > HOLE.x + .6 || z < HOLE.z - .6) row.push([r(), [x + r() * .1, .75 + y * g * 1.1, z + r() * .1]]); slots.push(...row.sort((a, b) => a[0] - b[0]).slice(0, big ? 9 : 17).map(a => a[1])); }
  list.forEach((id, i) => { const e = new C.Quaternion(); e.setFromEuler((r() - .5) * (r() < .35 ? 3 : .5), (r() - .5) * 2.4, (r() - .5) * .5); addToy(id, { p: slots[i], q: [e.x, e.y, e.z, e.w] }); });
  parkFingers(); for (let i = 0; i < 260; i++) W.step(DT); plug.forEach(b => W.remove(b)); for (let i = 0; i < 100; i++) W.step(DT);
  toys.slice().filter(t => t.b.position.y < -.3 || t.b.position.y > 4).forEach(removeToy);
}
const parkFingers = () => { FB.forEach(b => { b.position.set(0, 20, 0); b.velocity.set(0, 0, 0); }); };

/* ---------- Pelin kulku ---------- */
const say = t => { if ($('msg').textContent !== t) $('msg').textContent = t; };
const setPhase = p => { phase = p; timer = 0; paintPads(); };
const boardKey = () => (G.daily ? 'daily.' + G.daily : G.machine + '.' + G.level);
const best = k => store.get('best', {})[k] || 0;
const prompt1 = () => { if (!G) return; if (G.ctrl === 'free') say('Ohjaa koura kohdalle ja paina Pudota.'); else say(G.tries === TRIES ? 'Pidä ykköstä pohjassa, ja koura liukuu oikealle.' : 'Seuraava yritys. Ykkönen vie oikealle.'); };
function resetClaw() { Object.assign(claw, { x: X0, z: Z0, vx: 0, vz: 0, y: TOP, sx: 0, sz: 0, svx: 0, svz: 0, held: null, slip: 0, ang: [OPEN, OPEN, OPEN] }); driveFingers(true); }
const save = () => store.set('game', G && G.tries > 0 ? { ...G, toys: toys.filter(t => !t.out && t.b.position.y > -.5).map(t => ({ id: t.id, p: t.b.position.toArray(), q: [t.b.quaternion.x, t.b.quaternion.y, t.b.quaternion.z, t.b.quaternion.w] })) } : null);
function start(daily) {
  const d = new Date(), key = d.getFullYear() * 1e4 + (d.getMonth() + 1) * 100 + d.getDate();
  G = daily ? { machine: key % 2 ? 'dinos' : 'fossils', level: 'normal', ctrl: cfg.ctrl, daily: key } : { machine: cfg.machine, level: cfg.level, ctrl: cfg.ctrl, daily: 0 };
  Object.assign(G, { tries: TRIES, won: [] }); fill(G.machine, daily ? key : Math.random() * 1e9); begin();
}
function resume(s) { const { toys: ts, ...g } = s; G = g; clearToys(); buildWorld(); ts.filter(t => TOYS.all[t.id]).forEach(t => addToy(t.id, t)); begin(); }
function begin() { resetClaw(); keys = {}; hud(); setPhase('ready'); prompt1(); save(); }
function drop() { toys.forEach(t => t.b.wakeUp()); claw.wins0 = G.won.length; claw.held = null; claw.why = ''; G.tries--; hud(); setPhase('down'); say('Koura laskeutuu…'); tone(330, .3, 0, 'sine', .1, 160); }
function release() { const t = claw.held; if (!t) return; claw.held = null; t.b.angularVelocity.scale(.5, t.b.angularVelocity); setTimeout(() => { t.b.collisionFilterMask = 7; }, 500); t.b.collisionFilterMask = 3; }
function win(t) {
  t.out = 1e-6; G.won.push(t.id); const first = !coll[t.id]; coll[t.id] = (coll[t.id] || 0) + 1; store.set('coll', coll);
  say(`${t.d.name} on sinun!${first ? ' Uusi kokoelmaan.' : ''}`); jingle(t.d.rare); buzz([40, 50, 90]); burst(); hud();
}
function endTry() {
  const got = G.won.length - claw.wins0;
  if (G.tries > 0) { setPhase('ready'); if (!got) { say(claw.why || 'Ohi meni. Katso syvyys sivunäkymästä.'); setTimeout(() => phase === 'ready' && prompt1(), 2600); } else setTimeout(() => phase === 'ready' && prompt1(), 1800); save(); return; }
  setPhase('idle'); store.set('game', null); const k = boardKey(), b = best(k), n = G.won.length; if (n > b) { const all = store.get('best', {}); all[k] = n; store.set('best', all); }
  $('t2').textContent = n ? `Sait ${n} ${n === 1 ? 'palkinnon' : 'palkintoa'}` : 'Tällä kertaa tyhjin käsin'; $('endp').textContent = n > b ? 'Uusi oma ennätys tässä kaapissa.' : n ? `Oma ennätyksesi on ${b}.` : 'Tähtää raskaimman kohdan päälle. Vapaalla ohjauksella voit harjoitella rauhassa.';
  $('endw').innerHTML = G.won.map(i => `<img src="${thumbs[i]}" alt="${TOYS.all[i].name}">`).join(''); $('dend').showModal();
}
const approach = (v, t, s) => v < t ? Math.min(t, v + s) : Math.max(t, v - s);

function step() {
  const L = G ? LEVELS[G.level] : LEVELS.normal, SP = 1.9; let tx = 0, tz = 0; timer += DT;
  if (phase === 'm1') tx = 1; else if (phase === 'm2') tz = -1;
  else if (phase === 'ready' && G.ctrl === 'free') { tx = (keys.r ? 1 : 0) - (keys.l ? 1 : 0); tz = (keys.d ? 1 : 0) - (keys.u ? 1 : 0); }
  const ox = claw.vx, oz = claw.vz;
  if (phase === 'back') { const dx = X0 - claw.x, dz = Z0 - claw.z, d = Math.hypot(dx, dz), v = Math.min(1.7, Math.sqrt(2 * 3.2 * d)), s = 3.4 * DT; claw.vx = approach(claw.vx, d ? dx / d * v : 0, s); claw.vz = approach(claw.vz, d ? dz / d * v : 0, s); if (d < .03) { claw.x = X0; claw.z = Z0; claw.vx = claw.vz = 0; } }
  else { claw.vx = approach(claw.vx, tx * SP, 6 * DT); claw.vz = approach(claw.vz, tz * SP, 6 * DT); }
  const nx = claw.x + claw.vx * DT, nz = claw.z + claw.vz * DT; claw.x = Math.min(X1, Math.max(X0, nx)); claw.z = Math.min(Z0, Math.max(Z1, nz)); if (nx !== claw.x) claw.vx = 0; if (nz !== claw.z) claw.vz = 0;
  // Vaijerin heilunta
  const ax = (claw.vx - ox) / DT, az = (claw.vz - oz) / DT; claw.svx += (-26 * claw.sx - 2.6 * claw.svx - ax * L.sway * .75) * DT; claw.svz += (-26 * claw.sz - 2.6 * claw.svz - az * L.sway * .75) * DT; claw.sx += claw.svx * DT; claw.sz += claw.svz * DT;

  if (phase === 'slide1') { if (!claw.vx) { if (claw.x - X0 < .12) { setPhase('ready'); say('Pidä nappia pohjassa pidempään.'); } else { setPhase('wait2'); say('Nyt kakkonen vie taakse. Koura putoaa, kun päästät irti.'); } } }
  else if (phase === 'slide2') { if (!claw.vz && !claw.vx) drop(); }
  else if (phase === 'down') {
    claw.y -= 2.3 * DT; const h = headPos(); let hit = false;
    for (let i = 0; i < 3; i++) { const t = tipOf(i); if (t.y < .13) hit = true; }
    for (const t of toys) if (!t.out) spheres(t, (x, y, z, r) => { if (Math.hypot(x - h.x, y - (h.y - .12), z - h.z) < r + .16) hit = true; for (let i = 0; i < 3; i++) { const p = tipOf(i), d = Math.hypot(x - p.x, z - p.z); if (d < r * .6 && y < p.y && Math.hypot(d, y - p.y) < r + .02) { hit = true; claw.why = 'Sormi osui viereiseen palkintoon. Valitse kohde, jonka ympärillä on tilaa.'; } } });
    if (hit) { setPhase('close'); tone(140, .12, 0, 'square', .06); }
  } else if (phase === 'close') {
    for (let i = 0; i < 3; i++) { let deep = 0; const p = tipOf(i), q = tipOf(i, claw.ang[i] + .25); for (const t of toys) if (!t.out) spheres(t, (x, y, z, r) => { deep = Math.max(deep, r + .1 - Math.hypot(x - p.x, y - p.y, z - p.z)); }); if (deep < .09) claw.ang[i] = Math.max(0, claw.ang[i] - 1.15 * DT); }
    if (timer > .8) { grab(L); setPhase('up'); tone(200, .1, 0, 'square', .05); say(claw.held ? 'Ote pitää…' : 'Nousee…'); }
  } else if (phase === 'up') { claw.y = Math.min(TOP, claw.y + Math.min(1.9, .4 + timer * 2.4) * DT); if (claw.y >= TOP) { if (claw.held) { claw.slip += Math.max(0, 1 - claw.hold) * .22; claw.svx += (claw.x > 0 ? 1 : -1) * .5 * L.sway; } setPhase('back'); tone(170, .08, 0, 'square', .05); } }
  else if (phase === 'back') { if (claw.x === X0 && claw.z === Z0 && Math.hypot(claw.sx, claw.sz) < .06 && timer > .2) { setPhase('open'); release(); tone(420, .1, 0, 'sine', .08); } }
  else if (phase === 'open') { claw.ang = claw.ang.map(a => Math.min(OPEN, a + 1.8 * DT)); if (timer > 1.9) endTry(); }

  // Ote: palkinto roikkuu kourassa ja luistaa sitä enemmän, mitä huonommin painopiste on keskellä
  if (claw.held) {
    const t = claw.held, b = t.b, h = headPos(), o = claw.off; b.wakeUp();
    claw.slip += (Math.max(0, .8 - claw.hold) * .62 + Math.max(0, Math.hypot(claw.sx, claw.sz) - .05) * .9 * Math.max(0, 1.25 - claw.hold)) * DT;
    const px = h.x + o.x, py = h.y + o.y - claw.slip * .5, pz = h.z + o.z, ex = px - b.position.x, ey = py - b.position.y, ez = pz - b.position.z;
    b.velocity.set(ex * 22 + claw.vx + claw.svx, ey * 22, ez * 22 + claw.vz + claw.svz); const w = b.angularVelocity; w.scale(.9, w); w.x += -o.z * claw.slip * .5; w.z += o.x * claw.slip * .5;
    if (claw.slip > .42 || Math.hypot(ex, ey, ez) > .55) { claw.why = claw.hold < .6 ? 'Ote lipesi. Tähtää lähemmäs painopistettä.' : 'Heilahdus irrotti otteen.'; release(); say('Voi ei, se luiskahti!'); buzz(60); tone(300, .35, 0, 'sine', .1, 110); }
  }
  driveFingers(); W.step(DT);
  for (const t of toys.slice()) { if (!t.out && G && t.b.position.y < -1.3) win(t); if (t.out) { t.out += DT; if (t.out > 3.2) { removeToy(t); } } }
}
function grab(L) {
  const h = headPos(), tipY = Math.min(...[0, 1, 2].map(i => tipOf(i).y)); let bestT = null, bd = 9;
  for (const t of toys) { if (t.out) continue; const p = t.b.position, d = Math.hypot(p.x - h.x, p.z - h.z), lim = (t.d.size * .95 + .14) * Math.min(1.1, L.reach); if (d < lim && p.y > tipY - .3 && p.y < h.y - .1 && d < bd) { bd = d; bestT = t; claw.lim = lim; } }
  if (!bestT) { claw.why ||= 'Ohi meni. Katso syvyys sivunäkymästä.'; return; }
  const p = bestT.b.position, aim = 1 - Math.pow(bd / claw.lim, 1.6) * .8, under = Math.min(1, .8 + (p.y - tipY) * .9);
  claw.hold = L.grip * aim * under * bestT.d.w; claw.slip = 0; claw.held = bestT; claw.off = { x: p.x - h.x, y: p.y - h.y, z: p.z - h.z }; bestT.b.collisionFilterMask = 3;
}

/* ---------- Ohjaus ---------- */
const arrow = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="rotate:${d}deg"><path d="M4 12h15M12 5l7 7-7 7"/></svg>`;
const press = k => { audio(); buzz(12); if (document.querySelector('dialog[open]') || !G) return; keys[k] = 1;
  if (G.ctrl === 'two') { if (k === 'r' && phase === 'ready') { setPhase('m1'); say('Päästä irti vähän ennen kohdetta.'); } if (k === 'u' && phase === 'wait2') { setPhase('m2'); say('Seuraa syvyyttä sivunäkymästä.'); } }
  else if (k === 'go' && phase === 'ready') { drop(); } paintPads(); };
const lift = k => { keys[k] = 0; if (phase === 'm1' && k === 'r') setPhase('slide1'); if (phase === 'm2' && k === 'u') setPhase('slide2'); paintPads(); };
function buildPads() {
  const f = G?.ctrl === 'free'; $('pads').className = f ? 'free' : '';
  $('pads').innerHTML = f ? [['l', 180, 'Vasemmalle'], ['r', 0, 'Oikealle'], ['u', -90, 'Taakse'], ['d', 90, 'Eteen']].map(([k, a, n]) => `<button class="pad" data-k="${k}" aria-label="${n}">${arrow(a)}</button>`).join('') + '<button class="pad" data-k="go">Pudota</button>'
    : `<button class="pad" data-k="r">1 ${arrow(0)} Oikealle</button><button class="pad" data-k="u">2 ${arrow(-90)} Taakse</button>`;
  for (const b of $('pads').children) { const k = b.dataset.k; b.onpointerdown = e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch {} press(k); }; b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => keys[k] && lift(k); b.onkeydown = e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); e.stopPropagation(); press(k); } }; b.onkeyup = e => { if (e.key === ' ' || e.key === 'Enter') { e.stopPropagation(); lift(k); } }; b.oncontextmenu = e => e.preventDefault(); }
  paintPads();
}
function paintPads() {
  for (const b of $('pads').children) { const k = b.dataset.k, f = G?.ctrl === 'free', live = f ? phase === 'ready' : k === 'r' ? phase === 'ready' || phase === 'm1' : phase === 'wait2' || phase === 'm2'; b.disabled = !live; b.classList.toggle('on', live && !!keys[k]); }
}
const KEY = { ArrowRight: 'r', 1: 'r', ArrowUp: 'u', 2: 'u', ArrowLeft: 'l', ArrowDown: 'd', ' ': 'go' };
addEventListener('keydown', e => { const k = KEY[e.key]; if (!k || document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return; if (e.key === ' ' && e.target.closest?.('button')) return; e.preventDefault(); if (!e.repeat) press(k); });
addEventListener('keyup', e => { const k = KEY[e.key]; if (k && keys[k]) lift(k); });
addEventListener('blur', () => Object.keys(keys).forEach(k => keys[k] && lift(k)));

/* ---------- Käyttöliittymä ---------- */
const thumbs = {};
function makeThumbs() {
  const r = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(168, 168, false);
  const s = new T.Scene(), c = new T.PerspectiveCamera(24, 1, .1, 20); s.add(new T.HemisphereLight('#fff', '#a88', 2.4)); const l = new T.DirectionalLight('#fff', 2); l.position.set(2, 4, 4); s.add(l);
  for (const id in TOYS.all) { const m = TOYS.all[id].make(); m.rotation.y = ['triceratops', 'stegosaurus', 'brachiosaurus', 'ankylosaurus', 'trilobiitti'].includes(id) ? -.75 : ['ammoniitti', 'luu', 'hammas', 'meripihka'].includes(id) ? 0 : -.3; if (id === 'trilobiitti') m.rotation.x = .7; const b = new T.Box3().setFromObject(m), q = b.getCenter(new T.Vector3()), z = b.getSize(new T.Vector3()).length(); c.position.set(q.x, q.y + z * .35, q.z + z * 2.1); c.lookAt(q); s.add(m); r.render(s, c); thumbs[id] = r.domElement.toDataURL(); s.remove(m); }
  r.dispose(); r.forceContextLoss();
}
function hud() {
  $('tries').innerHTML = Array.from({ length: TRIES }, (_, i) => `<li class="${i < G.tries ? '' : 'used'}"></li>`).join('');
  $('count').textContent = `${G.tries} ${G.tries === 1 ? 'yritys' : 'yritystä'} jäljellä, saalis ${G.won.length}`;
}
const pick = () => { for (const n of ['machine', 'level', 'ctrl']) cfg[n] = document.querySelector(`[name=${n}]:checked`).value; store.set('cfg', cfg); $('best').textContent = best(cfg.machine + '.' + cfg.level) ? `Oma ennätyksesi tässä kaapissa: ${best(cfg.machine + '.' + cfg.level)}` : 'Tässä kaapissa ei ole vielä ennätystä.'; };
const openSet = () => { for (const n of ['machine', 'level', 'ctrl']) document.querySelector(`[name=${n}][value=${cfg[n]}]`).checked = true; pick(); $('cont').hidden = !store.get('game', null); $('dset').showModal(); };
$('dset').addEventListener('change', pick);
const run = f => { audio(); $('dset').close(); $('dend').close(); f(); buildPads(); };
$('go').onclick = () => run(() => start()); $('daily').onclick = () => run(() => start(true)); $('again').onclick = () => run(() => start(G.daily)); $('chg').onclick = () => { $('dend').close(); openSet(); };
$('cont').onclick = () => { const s = store.get('game', null); if (G && phase !== 'idle') { $('dset').close(); return; } run(() => resume(s)); };
$('dset').addEventListener('cancel', e => { if (!G || phase === 'idle') { e.preventDefault(); $('go').click(); } }); $('dend').addEventListener('cancel', e => { e.preventDefault(); $('again').click(); });
$('bset').onclick = openSet; $('cclose').onclick = () => $('dcol').close();
$('bcol').onclick = () => { const ids = Object.keys(TOYS.all), n = ids.filter(i => coll[i]).length; $('colp').textContent = `Löydetty ${n} palkintoa, kaikkiaan niitä on ${ids.length}.`; [['s1', 'dinos'], ['s2', 'fossils']].forEach(([e, m]) => $(e).innerHTML = TOYS.sets[m].map(i => `<li class="${coll[i] ? '' : 'no'}"><img src="${thumbs[i]}" alt="">${coll[i] ? `${TOYS.all[i].name}<br>${coll[i]} kpl` : TOYS.all[i].rare ? 'Harvinainen' : 'Löytämättä'}</li>`).join('')); $('dcol').showModal(); };
const sndUI = () => { $('bsnd').classList.toggle('off', !cfg.sound); $('bsnd').setAttribute('aria-pressed', cfg.sound); }; $('bsnd').onclick = () => { cfg.sound = !cfg.sound; store.set('cfg', cfg); audio(); sndUI(); }; sndUI();
{ // Maisema: saniaispuita ja jalanjälkiä
  const r = rnd(7), leaf = (x, y, L, n) => { let p = ''; for (let i = 0; i < n; i++) { const a = -Math.PI * (.02 + .96 * i / (n - 1)), ex = x + Math.cos(a) * L, ey = y + Math.sin(a) * L * .55 + L * .32, cx = x + Math.cos(a) * L * .6, cy = y + Math.sin(a) * L * .85 - L * .12; p += `M${x} ${y}Q${cx} ${cy - L * .1} ${ex} ${ey}Q${cx} ${cy + L * .2} ${x} ${y}z`; } return p; };
  let h = ''; for (const [n, c, y, s] of [[17, '#c9785a', 560, 110], [11, '#2c6a5c', 580, 190]]) for (let i = 0; i < n; i++) { const x = i / n * 1500 - 20 + r() * 60, H = s * (.6 + r() * .6), b = (r() - .5) * 30; h += `<path fill="${c}" d="M${x - H * .05} ${y}Q${x} ${y - H * .5} ${x + b - 3} ${y - H}h6Q${x + H * .06} ${y - H * .5} ${x + H * .05} ${y}z${leaf(x + b, y - H, H * .5, 8)}"/>`; }
  for (let i = 0; i < 24; i++) h += `<path fill="${i % 2 ? '#2c6a5c' : '#235a4f'}" d="${leaf(i * 63 + r() * 20, 590, 50 + r() * 50, 7)}"/>`; $('trees').innerHTML = h;
  let d = '<path fill="#b9753f" d="M0 730Q360 712 720 728T1440 722V900H0z"/>'; [[150, 800, 1], [265, 850, 1], [345, 775, .8], [1120, 850, 1], [1215, 780, .85], [1330, 830, 1]].forEach(([x, y, s]) => d += `<g transform="translate(${x} ${y}) scale(${s} ${s * .5}) rotate(24)" fill="#8f5429"><ellipse cy="12" rx="17" ry="20"/><ellipse cy="-26" rx="8" ry="26"/><ellipse rx="8" ry="24" transform="translate(-20 -14) rotate(-38)"/><ellipse rx="8" ry="24" transform="translate(20 -14) rotate(38)"/></g>`); $('dock').innerHTML = d;
}

/* ---------- Voiton tähdet ja piirto ---------- */
const calm = matchMedia('(prefers-reduced-motion:reduce)'), bits = []; const bitG = new T.SphereGeometry(.06, 6, 5);
function burst() { if (calm.matches) return; for (let i = 0; i < 26; i++) { const m = new T.Mesh(bitG, new T.MeshBasicMaterial({ color: ['#ffc53d', '#f7efdc', '#d9621f'][i % 3] })); m.position.set(-1.9, -1.8, 2.7); m.layers.set(1); m.v = [(Math.random() - .5) * 5, 2 + Math.random() * 4, Math.random() * 1.5]; m.l = 1.3; scene.add(m); bits.push(m); } }
let maxPR = 2, slow = 0, rects = {}, dirty = true; new ResizeObserver(() => dirty = true).observe($('stage')); addEventListener('resize', () => dirty = true);
const FIT = [[-3.4, -3, 2.6], [3.4, -3, 2.6], [-3.5, 6.4, 2.05], [3.5, 6.4, 2.05], [0, 8.1, 2.05]], pv = new T.Vector3();
function layout() {
  dirty = false; const w = innerWidth, h = innerHeight; R.setPixelRatio(Math.min(maxPR, devicePixelRatio)); R.setSize(w, h, false);
  const q = e => { const r = e.getBoundingClientRect(), b = e.clientLeft; return [r.left + b, h - r.bottom + b, r.width - 2 * b, r.height - 2 * b]; }, s = $('stage').getBoundingClientRect(); rects.a = q($('stage')); cam.aspect = s.width / s.height;
  // Kamera niin lähelle kuin kioski mahtuu
  for (let d = 16; d < 60; d += .25) { cam.position.set(0, 2.5 + d * .2, d * .98); cam.lookAt(0, 2.5, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); if (FIT.every(p => { pv.set(...p).project(cam); return Math.abs(pv.x) < .995 && Math.abs(pv.y) < .99; })) break; }
  // Sivunäkymä kioskin etulevyyn
  const at = (x, y) => { pv.set(x, y, 2.56).project(cam); return [s.left + (pv.x + 1) / 2 * s.width, s.top + (1 - pv.y) / 2 * s.height]; }, [x0, y0] = at(-.42, -.48), [x1, y1] = at(2.77, -2.72); Object.assign($('view').style, { left: x0 + 'px', top: y0 + 'px', width: x1 - x0 + 'px', height: y1 - y0 + 'px' }); rects.b = q($('view'));
  side.left = -2.35; side.right = 2.35; side.bottom = -.2; side.top = side.bottom + 4.7 * rects.b[3] / rects.b[2]; side.updateProjectionMatrix();
}
function draw(dt) {
  if (dirty) layout();
  for (const t of toys) { t.m.position.copy(t.b.position); t.m.quaternion.copy(t.b.quaternion); t.m.scale.setScalar(t.out > 2.9 ? Math.max(.01, 1 - (t.out - 2.9) / .3) : 1); }
  const h = headPos(); head.position.set(h.x, h.y, h.z); fingers.forEach((f, i) => f.rotation.z = claw.ang[i]); rail.position.x = cart.position.x = claw.x; cart.position.z = claw.z;
  const a = new T.Vector3(claw.x, 5.2, claw.z), b = new T.Vector3(h.x, h.y + .3, h.z), d = b.clone().sub(a); cable.position.copy(a).addScaledVector(d, .5); cable.scale.y = d.length(); cable.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
  const g = ['ready', 'm1', 'slide1', 'wait2', 'm2', 'slide2'].includes(phase); guide.visible = ring.visible = g; guide.position.set(claw.x, (h.y - .2) / 2, claw.z); guide.scale.y = h.y - .2; ring.position.x = claw.x; ring.position.z = claw.z;
  for (const m of bits.slice()) { m.l -= dt; m.v[1] -= 9 * dt; m.position.x += m.v[0] * dt; m.position.y += m.v[1] * dt; m.position.z += m.v[2] * dt; m.scale.setScalar(Math.max(.01, Math.min(1, m.l))); if (m.l <= 0) { scene.remove(m); bits.splice(bits.indexOf(m), 1); } }
  R.setScissorTest(false); R.setClearColor(0, 0); R.clear(); R.setScissorTest(true);
  R.shadowMap.needsUpdate = true; R.setViewport(...rects.a); R.setScissor(...rects.a); R.render(scene, cam);
  if (rects.b[2] > 0) { R.setViewport(...rects.b); R.setScissor(...rects.b); R.setClearColor('#fbf4e4', 1); R.render(scene, side); }
}
let last = 0, acc = 0;
function frame(t) { requestAnimationFrame(frame); const dt = Math.min(.1, (t - last) / 1000 || 0); last = t; acc += dt;
  // Hidas puhelin: jos ruutunopeus jää alle 40:n, piirretään vähemmän pikseleitä
  slow = Math.max(0, slow + (dt > .025 ? 1 : -1)); if (slow > 90 && maxPR > 1) { maxPR -= .5; slow = 0; dirty = true; }
  while (acc >= DT) { acc -= DT; if (phase !== 'idle' || toys.some(x => x.out)) step(); } motor(['down', 'up'].includes(phase) ? .7 : Math.hypot(claw.vx, claw.vz) / 1.9); draw(dt); }

makeThumbs(); fill(cfg.machine, 5); resetClaw(); buildPads();
$('tries').innerHTML = '<li></li>'.repeat(TRIES); $('count').textContent = 'Kymmenen yritystä'; say('Valitse kaappi ja aloita.');
requestAnimationFrame(frame); openSet();
window.dinokoura = { step, claw, start, drop, resetClaw, toys: () => toys, get phase() { return phase; }, get G() { return G; } };
})();
