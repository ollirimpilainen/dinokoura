// Palkinnot: jokaisella näkyvä malli (build) ja fysiikkapallot (ph: x, y, z, säde, tiheys).
const TOYS = (() => {
  const T = THREE, mats = {}, sph = new T.SphereGeometry(1, 20, 14), cone = new T.ConeGeometry(1, 1, 14), cyl = new T.CylinderGeometry(1, 1, 1, 18);
  const nc = document.createElement('canvas'); nc.width = nc.height = 128;
  const nx = nc.getContext('2d'), im = nx.createImageData(128, 128);
  for (let i = 0; i < im.data.length; i += 4) { im.data[i] = im.data[i + 1] = im.data[i + 2] = 90 + Math.random() * 165; im.data[i + 3] = 255; }
  nx.putImageData(im, 0, 0);
  const felt = new T.CanvasTexture(nc); felt.wrapS = felt.wrapT = T.RepeatWrapping; felt.repeat.set(3, 2);
  const mat = (c, o = {}) => { const k = JSON.stringify(o), m = mats[k] ||= new T.MeshStandardMaterial({ vertexColors: true, roughness: .95, bumpMap: felt, bumpScale: 1.2, ...o }); return m; };
  const tint = (m, c) => { m.userData.c = new T.Color(c); return m; };
  const gloss = { roughness: .25, bumpScale: 0 };
  const kit = g => {
    const add = (geo, c, p, s, r, o) => { const m = tint(new T.Mesh(geo, mat(c, o || {})), c); m.position.set(...p); m.scale.set(...(Array.isArray(s) ? s : [s, s, s])); if (r) m.rotation.set(...r); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
    const S = (c, p, s, r, o) => add(sph, c, p, s, r, o), K = (c, p, s, r, o) => add(cone, c, p, s, r, o), Y = (c, p, s, r, o) => add(cyl, c, p, s, r, o);
    const two = f => { f(1); f(-1); };
    const eyes = (x, y, z, r = .055) => two(k => { S('#1d1512', [k * x, y, z], r, 0, gloss); S('#ffffff', [k * x + r * .3, y + r * .4, z + r * .75], r * .32, 0, gloss); });
    return { g, add, S, K, Y, two, eyes };
  };
  const spikes = (add, geo, col, n, f) => { for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996, d = new T.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); const s = f(d); if (!s) continue; const m = add(geo, col(i), s.p, s.s); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), s.d || d); m.castShadow = false; } };
  const pad = (S, c, c2, x, y, z) => { S(c, [x, y, z], [.14, .16, .17]); [-.07, 0, .07].forEach(d => S(c2, [x + d, y - .07, z + .14], [.035, .04, .04])); };
  const tail = (S, c, y = -.3, n = 5, up = .05) => { for (let i = 0; i < n; i++) S(c, [0, y + i * i * up * .35, -.34 - i * .13], [.25 - i * .04, .22 - i * .035, .2]); };
  const spots = (S, c, a) => a.forEach(([x, y, z, r]) => { S(c, [x, y, z], [r, r, r]); });
  const biped = (S, two, c, belly, claws) => { S(c, [0, -.12, 0], [.41, .47, .41]); S(belly, [0, -.13, .17], [.3, .37, .28]); two(k => { S(c, [k * .27, -.36, .1], [.18, .2, .24]); pad(S, c, claws, k * .27, -.5, .28); }); tail(S, c); };
  const quad = (S, two, c, belly, claws) => { S(c, [0, 0, -.08], [.4, .38, .54]); S(belly, [0, -.1, -.05], [.34, .32, .47]); two(k => { pad(S, c, claws, k * .25, -.36, .22); pad(S, c, claws, k * .25, -.36, -.36); }); };
  const rex = (c, belly, dot, o) => ({ S: S0, K, two, eyes }) => { const S = (a, b, d, e, f) => S0(a, b, d, e, f || o); biped(S, two, c, belly, '#fff6e2');
    S(c, [0, .5, .06], [.38, .35, .36]); S(c, [0, .43, .38], [.3, .2, .26]); S(belly, [0, .31, .34], [.26, .11, .25]); two(k => { S('#1d1512', [k * .1, .53, .6], [.028, .022, .02]); [0, 1, 2].forEach(i => K('#ffffff', [k * (.06 + i * .085), .3, .6 - i * i * .035], [.032, .09, .032], [Math.PI, 0, 0])); S(c, [k * .37, .02, .24], [.07, .07, .16], [.4, 0, 0]); S('#fff6e2', [k * .37, -.03, .39], .035); S(c, [k * .2, .77, .22], [.1, .07, .1]); }); eyes(.2, .61, .36, .06);
    spots(S, dot, [[.27, .7, -.08, .1], [-.2, .77, -.05, .09], [.02, .8, -.02, .07], [.32, .1, -.17, .1], [-.33, .02, -.13, .11], [-.1, .17, -.32, .1], [.15, -.05, -.37, .08]]); };
  const A = {
    trex: { say: 'Tyrannosaurus reks!', name: 'Tyrannosaurus', w: .95, ph: [[0, -.12, 0, .45, 1], [0, .48, .16, .38, 1], [0, -.24, -.5, .22, .6]], build: rex('#5aa845', '#e6e39a', '#2f7434') },
    triceratops: { say: 'Triseratops!', name: 'Triceratops', w: .95, ph: [[0, -.04, -.22, .4, 1], [0, 0, .1, .38, 1], [0, .16, .5, .34, 1.4]], build({ S, K, two, eyes }) { const c = '#3f8fc4', l = '#cfe6ea', f = '#f2793a'; quad(S, two, c, l, '#fff6e2'); tail(S, c, -.08, 4, 0);
      S(f, [0, .36, .3], [.52, .47, .09], [-.3, 0, 0]); S(c, [0, .34, .35], [.41, .37, .08], [-.3, 0, 0]); for (let i = 0; i < 9; i++) { const a = -.25 + i * .455; S('#fff6e2', [Math.cos(a) * .51, .36 + Math.sin(a) * .45, .3 - Math.sin(a) * .13], .06); }
      S(c, [0, .12, .58], [.31, .29, .32]); S(l, [0, .03, .82], [.18, .15, .14]); S('#fff6e2', [0, -.02, .93], [.09, .1, .06]); two(k => K('#fff6e2', [k * .17, .5, .72], [.065, .4, .065], [.6, 0, -k * .15])); K('#fff6e2', [0, .25, .92], [.06, .18, .06], [.4, 0, 0]); eyes(.22, .19, .8); } },
    stegosaurus: { say: 'Stegosaurus!', name: 'Stegosaurus', w: 1, ph: [[0, 0, -.2, .4, 1], [0, 0, .12, .36, 1], [0, -.04, .55, .24, 1.2], [0, .5, -.12, .15, .3]], build({ S, K, two, eyes, add }) { const c = '#f0a030', l = '#fbe3a6', p = '#d2402c'; quad(S, two, c, l, '#8a4a1c'); S(c, [0, .06, -.14], [.35, .42, .42]); tail(S, c, -.06, 5, .03);
      S(c, [0, -.02, .5], [.23, .22, .28]); S(l, [0, -.08, .68], [.16, .12, .13]); eyes(.14, .06, .69); const d = new T.CylinderGeometry(1, 1, 1, 5); [[.42, .16, .32], [.24, .22, .44], [.02, .28, .5], [-.22, .27, .48], [-.45, .21, .36], [-.64, .14, .2]].forEach(([z, s, y], i) => add(d, p, [i % 2 ? .07 : -.07, y, z], [s, .07, s * .85], [0, .3, Math.PI / 2])); two(k => { K('#fff6e2', [k * .13, .1, -.86], [.04, .26, .04], [-.5, 0, -k * .8]); S('#d9801c', [k * .37, .08, -.12], [.06, .1, .1]); S('#d9801c', [k * .36, 0, .14], [.05, .07, .07]); }); } },
    brachiosaurus: { say: 'Brakiosaurus!', name: 'Brachiosaurus', w: .93, ph: [[0, -.02, -.22, .42, 1.1], [0, 0, .1, .36, 1], [0, .42, .38, .17, 1], [0, .86, .47, .21, 1.2]], build({ S, two, eyes }) { const c = '#8a78cf', l = '#ded5f2'; quad(S, two, c, l, '#fff6e2'); tail(S, c, -.06, 6, .03); for (let i = 0; i < 6; i++) S(c, [0, .14 + i * .12, .28 + i * .035], [.23 - i * .015, .16, .22 - i * .012]); S(c, [0, .88, .5], [.21, .19, .24]); S(l, [0, .83, .67], [.16, .12, .14]); two(k => S('#4b3d85', [k * .06, .88, .79], [.02, .018, .015])); eyes(.16, .95, .63); spots(S, '#6a58b4', [[.3, .16, -.2, .1], [-.31, .15, -.05, .1], [.02, .35, -.3, .1], [-.18, .28, -.35, .08], [.15, .42, .22, .07], [-.15, .55, .3, .06]]); } },
    ankylosaurus: { say: 'Ankylosaurus!', name: 'Ankylosaurus', w: .95, ph: [[0, 0, -.18, .42, 1.1], [0, 0, .12, .4, 1.1], [0, -.03, .55, .27, 1], [0, .02, -.92, .17, 1.5]], build({ S, K, two, eyes, add }) { const c = '#b98a55', l = '#eed9ae', s = '#7c4f2c'; quad(S, two, c, l, '#5f3b20'); S(s, [0, .06, -.08], [.46, .36, .55]); tail(S, c, -.05, 4, 0); S(s, [0, .02, -.92], [.22, .15, .17]);
      spikes(add, cone, i => '#f6e3b8', 90, d => d.y > .02 && { p: [d.x * .47, .06 + d.y * .37, -.08 + d.z * .56], s: [.05, .16, .05] }); S(c, [0, -.03, .56], [.29, .23, .26]); S(l, [0, -.1, .73], [.2, .13, .13]); two(k => K('#f6e3b8', [k * .28, .1, .5], [.06, .18, .06], [0, 0, -k * 1])); eyes(.17, .05, .77); } },
    parasaurolophus: { say: 'Parasaurolofus!', name: 'Parasaurolophus', w: 1, ph: [[0, -.12, 0, .45, 1], [0, .46, .12, .35, 1], [0, .82, -.25, .14, .5], [0, -.24, -.5, .22, .6]], build({ S, two, eyes }) { const c = '#f3c536', l = '#fff1bd', r = '#e0503a'; biped(S, two, c, l, '#8f5a16'); S(c, [0, .47, .08], [.34, .33, .33]); S(l, [0, .36, .38], [.23, .14, .2]); two(k => { S('#8f5a16', [k * .08, .42, .56], [.022, .02, .02]); S(c, [k * .35, -.03, .22], [.08, .17, .09], [-.7, 0, k * .4]); }); for (let i = 0; i < 6; i++) S(r, [0, .7 + i * .055, .06 - i * .095], [.12 - i * .006, .1, .12]); eyes(.19, .55, .34, .06); [[.13, -.4], [-.08, -.39], [-.27, -.45]].forEach(([y, z]) => S(r, [0, y, z], [.22, .05, .08])); } },
    velociraptor: { say: 'Velosiraptor!', name: 'Velociraptor', w: 1.03, ph: [[0, -.12, 0, .42, 1], [0, .48, .12, .33, 1], [0, -.2, -.5, .2, .6]], build({ S, K, two, eyes }) { const c = '#1fa597', l = '#d5f0d4', f = '#f2793a'; biped(S, two, c, l, '#1d3b3a'); S(c, [0, .5, .06], [.32, .31, .32]); S(c, [0, .43, .36], [.2, .15, .25]); S(l, [0, .36, .36], [.17, .08, .22]); two(k => { S('#1d1512', [k * .06, .49, .57], [.02, .018, .018]); [0, 1, 2].forEach(i => S(i % 2 ? '#ffc53d' : f, [k * (.42 + i * .02), .06 - i * .1, .04 - i * .08], [.05, .1, .22], [.5, 0, k * .4])); }); [0, 1, 2, 3].forEach(i => K(i % 2 ? '#ffc53d' : f, [0, .84 - i * .05, .02 - i * .11], [.05, .28, .09], [-.35 - i * .35, 0, 0])); eyes(.17, .58, .32, .06); S(f, [0, -.02, -.97], [.12, .05, .2]); } },
    pteranodon: { say: 'Pteranodon!', name: 'Pteranodon', w: 1.05, ph: [[0, -.1, 0, .36, 1], [0, .38, .08, .29, 1], [.44, .02, -.02, .17, .3], [-.44, .02, -.02, .17, .3]], build({ S, K, two, eyes }) { const c = '#e2574c', l = '#ffe0b8', w = '#a92f3a'; S(c, [0, -.12, 0], [.33, .42, .32]); S(l, [0, -.12, .13], [.24, .33, .22]); S(c, [0, .38, .06], [.29, .27, .28]); K('#ffc53d', [0, .33, .52], [.13, .55, .1], [Math.PI / 2, 0, 0]); K(w, [0, .6, -.26], [.09, .55, .14], [-1.05, 0, 0]); eyes(.16, .46, .28, .06); two(k => { S(w, [k * .42, -.02, -.04], [.3, .34, .05], [0, k * .25, -k * .5]); S(c, [k * .42, .22, 0], [.34, .07, .08], [0, k * .2, k * .25]); S('#ffc53d', [k * .7, .33, .06], .06); pad(S, c, '#ffc53d', k * .16, -.5, .16); }); } },
    kultarex: { say: 'Vau! Kultareks!', name: 'Kultarex', rare: 1, w: .95, ph: [[0, -.12, 0, .45, 1], [0, .48, .16, .38, 1], [0, -.24, -.5, .22, .6]], build: rex('#f2b21d', '#ffe48a', '#d98a00', { emissive: '#6b3c00', roughness: .35, bumpScale: .2 }) }
  };
  // Puhelinta varten: palkinnon osat yhdistetään yhdeksi verkoksi materiaalia kohti
  const merge = g => {
    g.updateMatrixWorld(true); const by = new Map(), out = new T.Group(), v = new T.Vector3(), nm = new T.Matrix3();
    g.traverse(m => { if (m.isMesh) by.set(m.material, [...(by.get(m.material) || []), m]); });
    for (const [material, ms] of by) {
      const P = [], N = [], U = [], K = [], I = [];
      for (const m of ms) { const a = m.geometry.attributes, o = P.length / 3, c = m.userData.c; nm.getNormalMatrix(m.matrixWorld); for (let i = 0; i < a.position.count; i++) { v.fromBufferAttribute(a.position, i).applyMatrix4(m.matrixWorld); P.push(v.x, v.y, v.z); v.fromBufferAttribute(a.normal, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); U.push(a.uv.getX(i), a.uv.getY(i)); K.push(c.r, c.g, c.b); } for (const i of m.geometry.index.array) I.push(i + o); }
      const b = new T.BufferGeometry(); [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', K, 3]].forEach(([n, d, k]) => b.setAttribute(n, new T.Float32BufferAttribute(d, k))); b.setIndex(I); const m = new T.Mesh(b, material); m.castShadow = m.receiveShadow = true; out.add(m);
    } return out; };
  const all = A;
  for (const [id, t] of Object.entries(all)) {
    // Painopiste pallojen tilavuudesta ja tiheydestä: iso pää vetää painopistettä puoleensa.
    let m = 0; const c = [0, 0, 0]; t.ph.forEach(p => { const v = p[3] ** 3 * p[4]; m += v; for (let i = 0; i < 3; i++) c[i] += p[i] * v; });
    t.id = id; t.com = c.map(v => v / m); t.size = Math.max(...t.ph.map(p => p[3]));
    let proto; t.make = () => { if (!proto) { const g = new T.Group(); t.build(kit(g)); g.position.set(...t.com.map(v => -v)); proto = merge(g); } return proto.clone(); };
  }
  return { all, ids: Object.keys(A) };
})();
