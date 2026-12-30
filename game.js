// Dinokoura 3-vuotiaalle: vedä koura sormella dinon päälle ja nosta sormi. Ohi voi mennä, mutta hävitä ei voi.
(() => {
'use strict';
const $ = i => document.getElementById(i), T = window.THREE;
const fail = t => { const e = document.createElement('p'); e.id = 'err'; e.textContent = t; document.body.append(e); };
if (!T) return fail('Peliä ei saatu ladattua. Tarkista verkkoyhteys ja lataa sivu uudelleen.');
const STEP = .75, ROW = -1.1, HOLE = { x: -1.3, z: .6 }, HOME = { x: -2.15, z: 1.4 }, TOP = 4.5, SIZE = 1.25, LIFT = 1.38;
const HUB = .2, OPEN = .6, SHUT = .27, ELB = [.42, -.78], TIP = [-.13, -1.52];
const SPOTS = [-2.25, -.75, .75, 2.25];
const claw = { x: 0, z: ROW, y: TOP, vx: 0, vz: 0, ang: OPEN, sx: 0, sz: 0, svx: 0, svz: 0 };
let toys = [], phase = 'intro', timer = 0, target = null, held = null, star = null, finger = null, fx = 0, idle = 0, round = 0, sway = 0, swayT = 0, under = null, result = '', demo = 0;
/* Vaikeus säätyy itsestään: skill kasvaa osumista ja laskee hudeista. Kahden hudin jälkeen peli auttaa. */
let skill = 0, misses = 0; try { skill = Math.max(0, Math.min(1, +localStorage.getItem('dinokoura.skill') || 0) - .2); } catch {}
const zone = () => misses >= 2 ? .6 : .42 - .15 * skill; // näin läheltä dinon keskikohtaa ote pitää
const EDGE = .22;                                        // tämän verran ulompaa ote lipsuu
const learn = ok => { skill = Math.max(0, Math.min(1, skill + (ok ? .07 : -.06))); misses = ok ? 0 : misses + 1; try { localStorage.setItem('dinokoura.skill', skill.toFixed(2)); } catch {} };

/* ---------- Ääni ja puhe ---------- */
let ac, hum, spoke;
const wake = () => { try { ac ||= new (window.AudioContext || webkitAudioContext)(); if (ac.state !== 'running') ac.resume(); } catch {} if (!spoke && window.speechSynthesis) { spoke = 1; try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch {} } };
const tone = (f, d = .12, t = 0, type = 'triangle', v = .14, f2) => { if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(), s = ac.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, s); if (f2) o.frequency.exponentialRampToValueAtTime(f2, s + d); g.gain.setValueAtTime(v, s); g.gain.exponentialRampToValueAtTime(.0008, s + d); o.connect(g).connect(ac.destination); o.start(s); o.stop(s + d); };
const motor = v => { if (!ac) return; if (!hum) { const o = ac.createOscillator(), f = ac.createBiquadFilter(); hum = { o, g: ac.createGain() }; o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 420; hum.g.gain.value = 0; o.connect(f).connect(hum.g).connect(ac.destination); o.start(); } hum.g.gain.setTargetAtTime(v * .05, ac.currentTime, .05); hum.o.frequency.setTargetAtTime(62 + v * 40, ac.currentTime, .06); };
const VOICE = { trex: 95, kultarex: 95, triceratops: 130, stegosaurus: 150, brachiosaurus: 80, ankylosaurus: 115, parasaurolophus: 260, velociraptor: 340, pteranodon: 480 };
const roar = (id, v = 1) => { if (!ac) return; const s = ac.currentTime, f = VOICE[id], d = v < 1 ? .28 : .75, o = ac.createOscillator(), l = ac.createOscillator(), lg = ac.createGain(), bp = ac.createBiquadFilter(), g = ac.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * .8, s); o.frequency.linearRampToValueAtTime(f * 1.5, s + d * .3); o.frequency.exponentialRampToValueAtTime(f * .7, s + d); l.frequency.value = 26; lg.gain.value = f * .12; l.connect(lg).connect(o.frequency); bp.type = 'lowpass'; bp.frequency.setValueAtTime(f * 3, s); bp.frequency.linearRampToValueAtTime(f * 8, s + d * .3); bp.frequency.linearRampToValueAtTime(f * 2, s + d); g.gain.setValueAtTime(.001, s); g.gain.linearRampToValueAtTime(.2 * v, s + .06); g.gain.exponentialRampToValueAtTime(.001, s + d); o.connect(bp).connect(g).connect(ac.destination); o.start(s); l.start(s); o.stop(s + d); l.stop(s + d); };
const giggle = (f = 520) => [0, 1, 2, 3].forEach(i => tone(f * (1 + (i % 2) * .18), .09, i * .11, 'triangle', .1, f * .8));
const say = t => { try { const v = speechSynthesis.getVoices(), fi = v.find(x => /^fi/i.test(x.lang)); if (v.length && !fi) return; const u = new SpeechSynthesisUtterance(t); u.lang = 'fi-FI'; if (fi) u.voice = fi; u.rate = .85; u.pitch = 1.15; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch {} };
try { speechSynthesis.getVoices(); } catch {}
const buzz = p => { try { navigator.userActivation?.hasBeenActive && navigator.vibrate?.(p); } catch {} };
const jingle = () => [523, 659, 784, 1047].forEach((f, i) => tone(f, .3, i * .1)), fanfare = () => [523, 523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, i > 5 ? .7 : .22, i * .16, 'triangle', .16));

/* ---------- Näkymä ---------- */
let R; try { R = new T.WebGLRenderer({ canvas: $('cv'), alpha: true, antialias: true }); } catch { return fail('Selain ei tue 3D-grafiikkaa (WebGL), jota peli tarvitsee.'); }
R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.shadowMap.autoUpdate = false;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(28, 1, 1, 60);
cam.layers.enable(1);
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
  // Kivinen porras: takarivi istuu ylempänä, joten kukaan ei jää toisen taakse
  box(moss, -3, 3, 0, STEP, -2.2, -.25, { cast: 1 }); box(M('#c08a4a'), -3, 3, 0, STEP - .1, -.26, -.2); box(M('#efcb8a'), -3, 3, STEP - .1, STEP + .03, -.3, -.14);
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
  box(red, 3, 3.2, -3, 0, -2.4, 2.4); for (const [x, y, k] of [[.55, -1.75, 1], [1.95, -1.15, 1]]) for (const [dx, dy, a, w, l] of [[0, -.18, 0, .24, .22], [-.27, .16, .55, .1, .25], [0, .28, 0, .1, .28], [.27, .16, -.55, .1, .25]]) { const e = new T.Mesh(new T.SphereGeometry(1, 16, 10), white); e.scale.set(w * k, l * k, .05); e.position.set(x + dx, y + dy, F + .02); e.rotation.z = a; e.layers.set(1); scene.add(e); }
})();

// Koura
const rail = box(metal, -.09, .09, 5.35, 5.5, -2.2, 2.2), cart = box(red, -.3, .3, 5.2, 5.5, -.3, .3), cable = new T.Mesh(new T.CylinderGeometry(.03, .03, 1, 8), dark); scene.add(cable);
const head = new T.Group(); scene.add(head);
{ const part = (g, m, y, s = 1) => { const p = new T.Mesh(g, m); p.position.y = y; p.castShadow = true; head.add(p); }; part(new T.CylinderGeometry(.2, .33, .32, 24), lava, .18); part(new T.CylinderGeometry(.35, .35, .09, 24), white, 0); part(new T.SphereGeometry(.13, 16, 12), metal, -.06); }
const bar = (a, b, r) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), m = new T.Mesh(new T.CapsuleGeometry(r, d, 4, 10), metal); m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0); m.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.PI / 2; m.castShadow = true; return m; };
const AZ = [90, 210, 330].map(d => d * Math.PI / 180);
const fingers = AZ.map(a => { const o = new T.Group(), f = new T.Group(); o.rotation.y = -a; f.position.x = HUB; f.add(bar([0, 0], ELB, .055), bar(ELB, [TIP[0] * .7 + ELB[0] * .3, TIP[1] * .7 + ELB[1] * .3], .07)); const j = new T.Mesh(new T.SphereGeometry(.1, 12, 10), lava); j.position.set(...ELB, 0); f.add(j); const t = new T.Mesh(new T.ConeGeometry(.1, .5, 12), white); t.position.set(TIP[0] * .72 + ELB[0] * .28 - .02, TIP[1] * .8 + ELB[1] * .2, 0); t.rotation.z = Math.atan2(TIP[1] - ELB[1], TIP[0] - ELB[0]) - Math.PI / 2; t.castShadow = true; f.add(t); o.add(f); head.add(o); return f; });
const ring = new T.Mesh(new T.RingGeometry(.72, .9, 40), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .95, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.visible = false; scene.add(ring);
const beam = new T.Mesh(new T.CylinderGeometry(.16, 1, 1, 32, 1, true), new T.MeshBasicMaterial({ color: '#fff3b0', transparent: true, opacity: .3, depthWrite: false, side: T.DoubleSide })); beam.visible = false; scene.add(beam);

{ // Maisema: saniaispuita ja jalanjälkiä
  const r = rnd(7), leaf = (x, y, L, n) => { let p = ''; for (let i = 0; i < n; i++) { const a = -Math.PI * (.02 + .96 * i / (n - 1)), ex = x + Math.cos(a) * L, ey = y + Math.sin(a) * L * .55 + L * .32, cx = x + Math.cos(a) * L * .6, cy = y + Math.sin(a) * L * .85 - L * .12; p += `M${x} ${y}Q${cx} ${cy - L * .1} ${ex} ${ey}Q${cx} ${cy + L * .2} ${x} ${y}z`; } return p; };
  let h = ''; for (const [n, c, y, s] of [[17, '#c9785a', 560, 110], [11, '#2c6a5c', 580, 190]]) for (let i = 0; i < n; i++) { const x = i / n * 1500 - 20 + r() * 60, H = s * (.6 + r() * .6), b = (r() - .5) * 30; h += `<path fill="${c}" d="M${x - H * .05} ${y}Q${x} ${y - H * .5} ${x + b - 3} ${y - H}h6Q${x + H * .06} ${y - H * .5} ${x + H * .05} ${y}z${leaf(x + b, y - H, H * .5, 8)}"/>`; }
  for (let i = 0; i < 24; i++) h += `<path fill="${i % 2 ? '#2c6a5c' : '#235a4f'}" d="${leaf(i * 63 + r() * 20, 590, 50 + r() * 50, 7)}"/>`; $('trees').innerHTML = h;
  let d = '<path fill="#b9753f" d="M0 730Q360 712 720 728T1440 722V900H0z"/>'; [[150, 800, 1], [265, 850, 1], [345, 775, .8], [1120, 850, 1], [1215, 780, .85], [1330, 830, 1]].forEach(([x, y, s]) => d += `<g transform="translate(${x} ${y}) scale(${s} ${s * .5}) rotate(24)" fill="#8f5429"><ellipse cy="12" rx="17" ry="20"/><ellipse cy="-26" rx="8" ry="26"/><ellipse rx="8" ry="24" transform="translate(-20 -14) rotate(-38)"/><ellipse rx="8" ry="24" transform="translate(20 -14) rotate(38)"/></g>`); $('dock').innerHTML = d;
}


/* ---------- Kierros: neljä dinoa, neljä varjokuvaa ---------- */
const TURN = { triceratops: -.6, stegosaurus: -.75, brachiosaurus: -.7, ankylosaurus: -.7 };
const thumbs = {};
{ const r = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(200, 200, false); const s = new T.Scene(), c = new T.PerspectiveCamera(24, 1, .1, 20); s.add(new T.HemisphereLight('#fff', '#a88', 2.4)); const l = new T.DirectionalLight('#fff', 2); l.position.set(2, 4, 4); s.add(l);
  for (const id of TOYS.ids) { const m = TOYS.all[id].make(); m.rotation.y = TURN[id] || -.25; const b = new T.Box3().setFromObject(m), q = b.getCenter(new T.Vector3()), z = b.getSize(new T.Vector3()).length(); c.position.set(q.x, q.y + z * .3, q.z + z * 1.95); c.lookAt(q); s.add(m); r.render(s, c); thumbs[id] = r.domElement.toDataURL(); s.remove(m); } r.dispose(); r.forceContextLoss(); }
const shuffle = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(p => p[1]);
function newRound() {
  toys.forEach(t => scene.remove(t.m)); const ids = shuffle(TOYS.ids.filter(i => i !== 'kultarex')).slice(0, 4); if (round++ % 3 === 2) ids[0] = 'kultarex';
  toys = shuffle(ids).map((id, i) => { const m = TOYS.all[id].make(); m.scale.setScalar(SIZE); m.rotation.y = TURN[id] || 0; const low = -new T.Box3().setFromObject(m).min.y, x = SPOTS[i], y = STEP, z = ROW; scene.add(m); return { id, m, x, y: y + low, z, floor: y, push: 0, ry: TURN[id] || 0, hop: 0, born: -.35 - i * .22, state: 'born', low }; });
  $('slots').innerHTML = ids.map(i => `<li data-id="${i}"><img src="${thumbs[i]}" alt="" draggable="false"></li>`).join(''); slotIds = ids; phase = 'intro'; timer = 0; held = star = target = null; idle = 0;
}
let slotIds = [];
const free = () => toys.filter(t => t.state === 'sit');
const hop = t => { if (t.hop <= 0) { t.hop = 1; roar(t.id, .45); } };

/* ---------- Ohjaus: koura seuraa sormea sivusuunnassa, sormen nosto pudottaa kouran ---------- */
const pv = new T.Vector3(), scr = (x, y, z) => { pv.set(x, y, z).project(cam); return [(pv.x + 1) / 2 * innerWidth, (1 - pv.y) / 2 * innerHeight]; };
const LIM = 2.45, clampX = x => Math.max(-LIM, Math.min(LIM, x));
const rowX = px => { const a = scr(-1, 2, ROW)[0], b = scr(1, 2, ROW)[0]; return clampX((px - a) / (b - a) * 2 - 1); };
const nearest = () => free().reduce((b, t) => !b || Math.abs(t.x + sway - claw.x) < Math.abs(b.x + sway - claw.x) ? t : b, null);
const letGo = () => { if (phase === 'ready' && claw.z === ROW) go('brake'); };
addEventListener('pointerdown', e => { wake(); idle = 0; demo = 0; if (phase === 'show' && timer > 2.3) { timer = 9; return; } finger = e.pointerId; fx = rowX(e.clientX); buzz(10); });
addEventListener('pointermove', e => { if (e.pointerId === finger) { fx = rowX(e.clientX); idle = 0; } });
const up = e => { wake(); if (e.pointerId === finger) { finger = null; if (e.type === 'pointerup') letGo(); } }; addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('click', wake);
for (const n of ['contextmenu', 'gesturestart', 'dblclick', 'touchmove']) document.addEventListener(n, e => e.preventDefault(), { passive: false });
addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { wake(); demo = idle = 0; finger = 'key'; fx = clampX(claw.x + d * .5); } else if (e.key === ' ' && !e.repeat) { wake(); finger = null; letGo(); } });

/* ---------- Pelin kulku ---------- */
const go = p => { phase = p; timer = 0; };
const toward = (v, t, s) => v < t ? Math.min(t, v + s) : Math.max(t, v - s);
function glide(tx, tz, dt) {
  const f = (p, v, t) => { const d = t - p, w = Math.sign(d) * Math.min(2.7, Math.sqrt(9 * Math.abs(d))); v = toward(v, w, 7 * dt); if (Math.abs(d) < .03) return [t, 0]; return [p + v * dt, v]; };
  const ox = claw.vx, oz = claw.vz; [claw.x, claw.vx] = f(claw.x, claw.vx, tx); [claw.z, claw.vz] = f(claw.z, claw.vz, tz); claw.svx -= (claw.vx - ox) * .3; claw.svz -= (claw.vz - oz) * .3; return claw.x === tx && claw.z === tz;
}
let downY = 0, demoX = 0;
// Mihin koura osui: keskelle (good), reunaan (slip) vai ohi (miss)
function judge() {
  const n = nearest(), d = n ? Math.abs(n.x + sway - claw.x) : 9, z = zone(); target = null; result = 'miss';
  if (d < z || (misses >= 3 && d < misses * .9 - 1.6)) { target = n; result = 'good'; } else if (d < z + EDGE) { target = n; result = 'slip'; }
  downY = target ? n.y + LIFT : d < 1.15 ? n.y + LIFT + .3 : STEP + 1.75; go('down'); tone(420, .5, 0, 'sine', .1, 180);
}
function step(dt) {
  timer += dt; claw.svx += (-26 * claw.sx - 3 * claw.svx) * dt; claw.svz += (-26 * claw.sz - 3 * claw.svz) * dt; claw.sx += claw.svx * dt; claw.sz += claw.svz * dt;
  // Taitavalle pelaajalle rivi keinuu hitaasti; se pysähtyy, kun sormi nousee
  const amp = misses >= 2 ? 0 : Math.max(0, skill - .4) * .5; if (phase === 'ready') { swayT += dt; sway += (Math.sin(swayT * 1.1) * amp - sway) * Math.min(1, dt * 3); }
  if (phase === 'ready' || phase === 'brake') { const n = nearest(), u = n && claw.z === ROW && Math.abs(n.x + sway - claw.x) < zone() ? n : null; if (u !== under) { under = u; if (u && finger !== null) { tone(660, .08, 0, 'sine', .08); buzz(8); } } } else under = null;
  if (phase === 'intro') { if (toys.every(t => t.state === 'sit')) go('ready'); }
  else if (phase === 'ready') { idle += dt; const wait = round === 1 && toys.length === 4 && !misses ? .7 : 5; if (finger === null && idle > wait) { demo += dt; const t = free()[Math.floor(demo / 3) % free().length], u = Math.min(1, Math.max(0, (demo % 3 - .4) / 1.3)); if (demo % 3 < dt) demoX = claw.x; fx = demoX + (t.x + sway - demoX) * u * u * (3 - 2 * u); } glide(finger === null && !demo ? claw.x : fx, ROW, dt); }
  else if (phase === 'brake') { claw.vx = toward(claw.vx, 0, (skill > .5 ? 14 : 26) * dt); claw.x = clampX(claw.x + claw.vx * dt); if (!claw.vx) judge(); }
  else if (phase === 'down') { claw.y = Math.max(downY, claw.y - 2.9 * dt); if (target && result === 'good') claw.x += (target.x + sway - claw.x) * Math.min(1, dt * 4); if (claw.y === downY) go('close'); }
  else if (phase === 'close') { claw.ang = Math.max(result === 'miss' ? .05 : SHUT, claw.ang - 1.3 * dt); if (timer > .42) { tone(300, .12, 0, 'square', .06); if (result !== 'miss') { held = target; held.state = 'held'; held.off = held.x + sway - claw.x; roar(held.id, .5); buzz(25); } go('up'); } }
  else if (phase === 'up') { claw.y = Math.min(TOP, claw.y + Math.min(2.4, .5 + timer * 4) * dt);
    if (result === 'slip' && held && claw.y > downY + .75) { held.state = 'slip'; held.vy = 0; held.fy = held.m.position.y; held.sx = held.m.position.x; held = null; tone(520, .4, 0, 'sine', .12, 170); buzz(40); }
    if (!held) claw.ang = Math.min(OPEN, claw.ang + 1.6 * dt); if (claw.y === TOP && (held || timer > .9)) { if (held) go('carry'); else if (!toys.some(t => t.state === 'slip')) { if (result === 'miss') { free().forEach((t, i) => setTimeout(() => { t.hop = .6; }, i * 90)); giggle(); } learn(false); target = null; idle = 0; go('ready'); } } }
  else if (phase === 'carry') { if (glide(claw.z > .2 ? HOME.x : claw.x, HOME.z, dt) && claw.x === HOME.x && timer > .3) { go('open'); held.state = 'fall'; held.vy = 0; star = held; held = null; tone(620, .5, 0, 'sine', .12, 140); } }
  else if (phase === 'open') { claw.ang = Math.min(OPEN, claw.ang + 2.4 * dt); if (star.state === 'landed' && timer > .75) { go('show'); star.from = star.m.position.clone(); star.state = 'star'; learn(true); $('name').textContent = TOYS.all[star.id].name; $('name').className = 'on'; jingle(); burst(0, 2.6, 5, 40); buzz([40, 50, 90]); setTimeout(() => roar(star?.id || 'trex'), 380); const n = TOYS.all[star.id].say; setTimeout(() => say(n), 1150); } }
  else if (phase === 'show') { if (timer > 3) { go('slot'); star.from = star.m.position.clone(); star.s0 = star.m.scale.x; $('name').className = ''; } }
  else if (phase === 'slot') { if (timer > .6) { $('slots').children[slotIds.indexOf(star.id)].className = 'got'; tone(880, .2); tone(1320, .3, .08); scene.remove(star.m); toys = toys.filter(t => t !== star); star = target = null; idle = 0; demo = 0; if (toys.length) go('ready'); else { go('party'); $('slots').className = 'party'; fanfare(); } } }
  else if (phase === 'party') { if (Math.random() < dt * 5) burst((Math.random() - .5) * 5, 1 + Math.random() * 4, 4, 14); if (timer > 3.4) { $('slots').className = ''; newRound(); } }
  for (const t of toys) {
    if (t.state === 'born') { t.born += dt; t.h = t.born < 0 ? 9 : 5.2 * Math.max(0, 1 - (t.born / .45) ** 2); if (t.born > .45) { t.state = 'sit'; t.hop = .45; tone(170 + Math.random() * 60, .12, 0, 'sine', .14, 90); } }
    if (t.hop > 0) t.hop -= dt * 2.1;
    // Viereiset dinot väistävät laskeutuvaa kouraa
    const dx = t.x + sway - claw.x, near = ['down', 'close', 'up'].includes(phase) && t !== target && claw.y < 3.9 && Math.abs(dx) < 1.15; t.push += ((near ? Math.sign(dx) * (1.15 - Math.abs(dx)) * .55 : 0) - t.push) * Math.min(1, dt * 7);
    if (t.state === 'slip') { t.vy -= 13 * dt; t.fy += t.vy * dt; if (t.fy <= t.y) { t.fy = t.y; if (t.vy < -1.6) { t.vy *= -.4; tone(150, .14, 0, 'sine', .18, 80); } else { t.state = 'sit'; t.hop = .6; giggle(VOICE[t.id] * 2.2 + 200); } } }
    if (t.state === 'fall') { t.vy -= 13 * dt; t.fy = (t.fy ?? t.m.position.y) + t.vy * dt; const fl = -2.5 + t.low; if (t.fy < fl) { t.fy = fl; if (t.vy < -2) { t.vy *= -.35; tone(130, .15, 0, 'sine', .2, 70); } else t.vy = 0; if (Math.abs(t.vy) < 1.8) t.state = 'landed'; } }
  }
}

/* ---------- Piirto ---------- */
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, bits = [], bitG = new T.SphereGeometry(.09, 6, 5), bitM = ['#ffc53d', '#fff6e2', '#ee5a2c', '#8a78cf', '#5aa845'].map(c => new T.MeshBasicMaterial({ color: c }));
function burst(x, y, z, n) { if (calm) return; for (let i = 0; i < n; i++) { const m = new T.Mesh(bitG, bitM[i % 5]); m.position.set(x, y, z); m.v = [(Math.random() - .5) * 8, 1 + Math.random() * 6, (Math.random() - .3) * 2]; m.l = 1.5; scene.add(m); bits.push(m); } }
let maxPR = 2, slow = 0, dirty = true, showAt = new T.Vector3(), showS = 2; new ResizeObserver(() => dirty = true).observe($('stage')); addEventListener('resize', () => dirty = true);
const FIT = [[-3.4, -3, 2.6], [3.4, -3, 2.6], [-3.5, 6.4, 2.05], [3.5, 6.4, 2.05], [0, 8.1, 2.05]];
function layout() {
  dirty = false; const w = innerWidth, h = innerHeight, s = $('stage').getBoundingClientRect(); R.setPixelRatio(Math.min(maxPR, devicePixelRatio)); R.setSize(w, h, false); R.setViewport(0, 0, w, h);
  cam.clearViewOffset(); cam.aspect = s.width / s.height; let d = 16; for (; d < 60; d += .25) { cam.position.set(0, 2.5 + d * .2, d * .98); cam.lookAt(0, 2.5, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); if (FIT.every(p => { pv.set(...p).project(cam); return Math.abs(pv.x) < .995 && Math.abs(pv.y) < .99; })) break; }
  cam.setViewOffset(s.width, s.height, -s.left, -s.top, w, h); showAt.set(0, 2.4, 0).lerp(cam.position, .35); showS = 2.1;
}
// Ruudun piste maailmaan valitulle etäisyydelle kamerasta
const world = (px, py, dist) => { const p = new T.Vector3(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2, .5).unproject(cam).sub(cam.position).normalize(); return p.multiplyScalar(dist).add(cam.position); };
const ease = u => 1 - (1 - u) ** 3, UP = new T.Vector3(0, 1, 0); let clock = 0;
function draw(dt) {
  if (dirty) layout(); clock += dt; const h = { x: claw.x + claw.sx, y: claw.y, z: claw.z + claw.sz };
  head.position.set(h.x, h.y, h.z); fingers.forEach(f => f.rotation.z = claw.ang); rail.position.x = cart.position.x = claw.x; cart.position.z = claw.z;
  const a = new T.Vector3(claw.x, 5.2, claw.z), d = new T.Vector3(h.x, h.y + .3, h.z).sub(a); cable.position.copy(a).addScaledVector(d, .5); cable.scale.y = d.length(); cable.quaternion.setFromUnitVectors(UP, d.normalize());
  toys.forEach((t, i) => { const m = t.m, u = Math.max(0, t.hop), j = calm ? 0 : Math.abs(Math.sin(u * Math.PI * 2)) * .28 * (u > 0 ? 1 : 0), b = calm ? 0 : Math.sin(clock * 2.2 + i * 1.7) * .018;
    if (t.state === 'born' || t.state === 'sit') { m.visible = t.state === 'sit' || t.born > 0; m.position.set(t.x + sway + t.push, t.y + (t.state === 'born' ? t.h : j + b * t.low), t.z); m.scale.set(SIZE * (1 - b * .5), SIZE * (1 + b), SIZE * (1 - b * .5)); m.rotation.set(0, t.ry + (!calm && (u > 0 || t === under) ? Math.sin(u > 0 ? u * 18 : clock * 11) * .13 : 0), -t.push * .5); }
    else if (t.state === 'slip') { const k = Math.min(1, 1 - (t.fy - t.y) / .8); m.position.set(t.sx + (t.x + sway - t.sx) * Math.max(0, k), t.fy, t.z); m.rotation.set(0, t.ry, calm ? 0 : (t.fy - t.y) * .3); }
    else if (t.state === 'held') { t.off *= result === 'good' ? .94 : 1; m.position.set(h.x + t.off, h.y - LIFT, h.z); m.rotation.set(-claw.svz * .12, t.ry, claw.svx * .12 - t.off * (claw.y - downY) * 1.1 + (calm ? 0 : Math.sin(clock * 9) * .05)); }
    else if (t.state === 'fall' || t.state === 'landed') { m.position.y = t.fy ?? m.position.y; m.rotation.x = m.rotation.z = 0; }
    else if (t === star && phase === 'show') { const k = ease(Math.min(1, timer / .7)); m.position.lerpVectors(t.from, showAt, k); m.position.y += Math.sin(k * Math.PI) * .6 + (calm ? 0 : Math.abs(Math.sin(timer * 4)) * .14 * k); m.scale.setScalar(SIZE + (showS - SIZE) * k); m.rotation.set(.12, t.ry * (1 - k) + (TURN[t.id] || 0) * k * .7 + (calm ? 0 : k * Math.PI * 2 + Math.sin(timer * 3) * .22), 0); }
    else if (t === star && phase === 'slot') { const k = Math.min(1, timer / .55), r = $('slots').children[slotIds.indexOf(t.id)].getBoundingClientRect(), q = world(r.left + r.width / 2, r.top + r.height / 2, cam.position.distanceTo(t.from)); m.position.lerpVectors(t.from, q, k * k); m.scale.setScalar(t.s0 * (1 - k * .72)); } });
  // Valokeila on juuri niin leveä kuin osuma-alue, joten sen näkee suoraan
  const lit = ['ready', 'brake'].includes(phase) && Math.abs(claw.z - ROW) < .3; beam.visible = ring.visible = lit; if (lit) { const z = zone(), top = h.y - .2; beam.position.set(claw.x, (top + STEP) / 2, ROW); beam.scale.set(z + .12, top - STEP, z + .12); beam.material.opacity = under ? .68 : .42; ring.position.set(claw.x, STEP + .05, ROW); ring.scale.setScalar((z + .12) / .9); ring.material.color.set(under ? '#ffc53d' : '#ffffff'); }
  // Vihjekäsi näyttää vedon ja sormen noston, kun mitään ei tapahdu
  const hand = $('hand'), show = phase === 'ready' && demo > 0 && finger === null; if (show) { const [x, y] = scr(claw.x, 1.1, ROW + .8), u = demo % 3, l = u > 2.1 ? Math.min(1, (u - 2.1) / .3) : 0; hand.style.transform = `translate(${x}px,${y + l * 34}px) scale(${1 + l * .16})`; hand.style.opacity = u < .15 || u > 2.75 ? 0 : 1; } else hand.style.opacity = 0;
  for (const m of bits.slice()) { m.l -= dt; m.v[1] -= 9 * dt; m.position.x += m.v[0] * dt; m.position.y += m.v[1] * dt; m.position.z += m.v[2] * dt; m.scale.setScalar(Math.max(.01, Math.min(1, m.l))); if (m.l <= 0) { scene.remove(m); bits.splice(bits.indexOf(m), 1); } }
  motor(['down', 'up'].includes(phase) ? .7 : Math.min(1, Math.hypot(claw.vx, claw.vz) / 2.7)); R.shadowMap.needsUpdate = true; R.render(scene, cam);
}
let last = 0, acc = 0;
function frame(t) {
  requestAnimationFrame(frame); const dt = Math.min(.1, (t - last) / 1000 || 0); last = t; acc += dt; while (acc >= 1 / 60) { acc -= 1 / 60; step(1 / 60); }
  slow = Math.max(0, slow + (dt > .025 ? 1 : -1)); if (slow > 90 && maxPR > 1) { maxPR -= .5; slow = 0; dirty = true; } draw(dt); // hidas puhelin: vähemmän pikseleitä
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { try { speechSynthesis.cancel(); ac?.suspend(); } catch {} } else ac?.resume(); });
newRound(); requestAnimationFrame(frame);
window.dinokoura = { step, scr, set skill(v) { skill = v; misses = 0; }, get s() { return { phase, left: toys.length, target: target?.id, round, result, skill, misses, zone: zone(), sway, cx: claw.x, cz: claw.z, spots: free().map(t => [t.id, t.x + sway, ...scr(t.x + sway, t.y, t.z)]) }; } };
})();
