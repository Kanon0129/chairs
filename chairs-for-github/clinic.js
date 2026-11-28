/* Therapy clinic (mind place): a small walk-in game.
   Check in, get sent to a room, sit in the uncomfortable chair, and see what it does to you.
   Put <div class="ks-clinic"></div> on a page (in a code block on its own). */

import * as THREE from 'https://esm.sh/three@0.170.0';
import { GLTFLoader } from 'https://esm.sh/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'https://esm.sh/three@0.170.0/examples/jsm/environments/RoomEnvironment.js';

/* ------------------------------------------------------------------
   EDIT HERE
------------------------------------------------------------------- */
const YELLOW = 0xece93a;
// h = real height (m), eye = your eye height when sitting in it, wall = the room's feature wall
const ROOMS = [
  { id: 'folding', name: 'The standard folding chair', level: 6, model: '../fart-full.glb', h: 0.86, eye: 1.15, wall: YELLOW },
  { id: 'beach',   name: 'The beach chair',            level: 5, model: '../beach-full.glb', h: 0.72, eye: 0.62, wall: 0x161616 },
  { id: 'cafe',    name: 'The fancy café chair',       level: 6, model: '../cafe-full.glb',  h: 1.0,  eye: 1.3,  wall: YELLOW, scene: 'cafe' },
  { id: 'spiky',   name: 'The spiky chair',            level: 9, model: '../spiky-full.glb', h: 1.45, eye: 1.2,  wall: 0x161616 },
  { id: 'wooden',  name: 'The wavy wooden art chair',  level: 7, model: '../wooden-full.glb', h: 0.95, eye: 1.15, wall: YELLOW },
  { id: 'cuck',    name: 'The cuck chair',             level: 8, model: '../cuck-full.glb',  h: 1.05, eye: 1.15, wall: 0x161616, scene: 'bed' },
];
// the receptionist's question. You get sent to the deepest answer you pick.
const ANSWERS = [
  { t: 'Something small', room: 'folding' },
  { t: 'Someone else', room: 'beach' },
  { t: 'Something a bit awkward', room: 'cafe' },
  { t: 'Something I’ve been avoiding', room: 'wooden' },
  { t: 'Stuff I can’t control', room: 'cuck' },
  { t: 'Everything, honestly', room: 'spiky' },
];
const LISTENING = ['Mm-hm.', 'Go on.', 'And how did that make you feel?', 'Right.', '*writes something down*', 'Take your time.', 'Okay.', 'Say more about that.'];
const AWKWARD = ['…', '*stares*', '…', '*doesn’t blink*', '…', '*the clock ticks*', '…', '*keeps staring*'];

/* ------------------------------------------------------------------ */
const BASE = new URL('./', import.meta.url).href;
const url = (p) => new URL(p, BASE).href;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const EYE = 1.6;

/* ---------- the building (metres) ---------- */
const WALL_H = 3.2, T = 0.15, DOOR_H = 2.3, DOOR_W = 1.4;
const CORR = 1.9, OUT = 8.2, FRONT = 9.5, RECEP_BACK = 3, END = -21;
const ROOM_Z = [-1, -9, -17];
const roomInfo = ROOMS.map((r, i) => {
  const side = i % 2 === 0 ? -1 : 1, zc = ROOM_Z[Math.floor(i / 2)];
  const cx = side * (CORR + OUT) / 2, doorZ = zc + 2;
  return { ...r, i, side, zc, cx, doorZ, view: V(side * (CORR + 1.0), EYE, doorZ + 0.3), focus: V(cx + side * 0.4, 0.8, zc - 1.0) };
});
const WALKABLE = [[-OUT + 0.35, OUT - 0.35, RECEP_BACK - 0.2, FRONT - 0.6], [-CORR + 0.3, CORR - 0.3, END + 0.35, RECEP_BACK + 0.2]];
roomInfo.forEach((r) => {
  WALKABLE.push([r.side < 0 ? -OUT + 0.35 : CORR + 0.3, r.side < 0 ? -CORR - 0.3 : OUT - 0.35, r.zc - 3.65, r.zc + 3.65]);
  WALKABLE.push([r.side < 0 ? -CORR - 0.5 : CORR - 0.4, r.side < 0 ? -CORR + 0.4 : CORR + 0.5, r.doorZ - DOOR_W / 2 + 0.25, r.doorZ + DOOR_W / 2 - 0.25]);
});
const canStand = (x, z) => WALKABLE.some(([a, b, c, d]) => x > a && x < b && z > c && z < d);

/* ---------- materials ---------- */
let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
const concrete = canvasTex(512, 512, (g, w) => {
  g.fillStyle = '#cfccc6'; g.fillRect(0, 0, w, w);
  for (let k = 0; k < 2500; k++) { g.fillStyle = `rgba(${rnd() > .5 ? '255,255,255' : '0,0,0'},${rnd() * .05})`; g.fillRect(rnd() * w, rnd() * w, 2, 2); }
  g.strokeStyle = 'rgba(0,0,0,.12)'; g.lineWidth = 2; g.strokeRect(0, 0, w, w);
}, [8, 8]);
const flat = (color, rough = 0.9, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
const MAT = {
  floor: new THREE.MeshStandardMaterial({ map: concrete, roughness: 0.7 }),
  corridor: flat(0x161616, 0.85),
  wall: flat(0xf1efea, 0.95),
  ceiling: new THREE.MeshStandardMaterial({ color: 0xf7f6f2, roughness: 1, side: THREE.BackSide }),
  black: flat(0x161616, 0.6), white: flat(0xf4f2ee, 0.6), yellow: flat(YELLOW, 0.8),
  fabric: flat(0x7d7a74, 1), wood: flat(0x6b4428, 0.6), metal: flat(0xb8b8b8, 0.3, 0.9),
  leaf: flat(0x3d5e38, 0.9), pot: flat(0xe9e6df, 0.8),
  lamp: new THREE.MeshStandardMaterial({ color: 0xfff3dc, emissive: 0xffe2b0, emissiveIntensity: 0.8, roughness: 1 }),
};
const box = (w, h, d, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; };
const cyl = (rt, rb, h, mat, x = 0, y = 0, z = 0, seg = 16) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); m.position.set(x, y, z); return m; };
function sign(lines, w, h, bg = '#ece93a', fg = '#111111') {
  const tex = canvasTex(Math.round(w * 256), Math.round(h * 256), (g, cw, ch) => {
    g.fillStyle = bg; g.fillRect(0, 0, cw, ch); g.fillStyle = fg; g.textBaseline = 'top';
    let y = ch * 0.14;
    lines.forEach(([txt, size, font]) => {
      g.font = `${font || '700'} ${size * ch}px "Helvetica Neue", Arial, sans-serif`;
      g.fillText(txt.toUpperCase(), cw * 0.07, y); y += size * ch * 1.12;
    });
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
}
function shadowBlob(w, d, a = 0.3) {
  const tex = canvasTex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.012; return m;
}

/* ---------- simple furniture ---------- */
function armchair() {
  const g = new THREE.Group();
  g.add(box(0.8, 0.18, 0.75, MAT.fabric, 0, 0.42, 0.02), box(0.8, 0.62, 0.16, MAT.fabric, 0, 0.76, -0.32),
        box(0.14, 0.3, 0.75, MAT.fabric, -0.36, 0.6, 0), box(0.14, 0.3, 0.75, MAT.fabric, 0.36, 0.6, 0));
  [[-0.32, -0.28], [0.32, -0.28], [-0.32, 0.3], [0.32, 0.3]].forEach(([x, z]) => g.add(cyl(0.025, 0.018, 0.34, MAT.wood, x, 0.17, z, 8)));
  return g;
}
function sideTable() {
  const g = new THREE.Group();
  g.add(cyl(0.25, 0.25, 0.03, MAT.black, 0, 0.55, 0, 24), cyl(0.025, 0.025, 0.55, MAT.black, 0, 0.275, 0, 8), box(0.22, 0.1, 0.12, MAT.white, 0, 0.62, 0));
  return g;
}
function floorLamp() {
  const g = new THREE.Group();
  g.add(cyl(0.012, 0.012, 1.5, MAT.metal, 0, 0.75, 0, 8), cyl(0.15, 0.15, 0.03, MAT.black, 0, 0.015, 0, 20));
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.28, 24, 1, true), MAT.lamp); shade.position.y = 1.55; g.add(shade);
  const l = new THREE.PointLight(0xffe0b8, 1.3, 7, 1.6); l.position.y = 1.45; g.add(l);
  return g;
}
function plant() {
  const g = new THREE.Group(); g.add(cyl(0.18, 0.14, 0.36, MAT.pot, 0, 0.18, 0, 16));
  for (let k = 0; k < 6; k++) { const s = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17 + rnd() * 0.1, 0), MAT.leaf); s.position.set((rnd() - .5) * .3, 0.55 + rnd() * .55, (rnd() - .5) * .3); g.add(s); }
  return g;
}
function bed() {
  const g = new THREE.Group();
  g.add(box(1.7, 0.35, 2.1, MAT.fabric, 0, 0.2, 0), box(1.66, 0.18, 2.0, MAT.white, 0, 0.45, 0.03), box(1.7, 1.0, 0.12, MAT.fabric, 0, 0.55, -1.05),
        box(0.6, 0.14, 0.38, MAT.white, -0.4, 0.6, -0.78), box(0.6, 0.14, 0.38, MAT.white, 0.4, 0.6, -0.78));
  return g;
}
function clock() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.CircleGeometry(0.22, 32), MAT.white));
  g.add(new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.02, 6, 32), MAT.black));
  const hand = new THREE.Group(); hand.add(box(0.012, 0.16, 0.01, MAT.black, 0, 0.07, 0.01)); g.add(hand);
  const hand2 = box(0.014, 0.11, 0.01, MAT.black, 0.04, 0.02, 0.01); hand2.rotation.z = -1; g.add(hand2);
  g.userData.hand = hand; return g;
}

/* ---------- people: plain, deadpan, low-poly ---------- */
function faceTex(o) {
  return canvasTex(128, 160, (g, w, h) => {
    g.fillStyle = o.skin; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, h * .78, w, h * .22);
    g.fillStyle = '#2b1d16'; g.fillRect(30, 60, 20, 5); g.fillRect(78, 60, 20, 5);
    g.fillStyle = '#f3efe8'; g.fillRect(32, 72, 16, 8); g.fillRect(80, 72, 16, 8);
    g.fillStyle = '#1d1712'; g.fillRect(38, 72, 7, 8); g.fillRect(84, 72, 7, 8);
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(60, 82, 8, 26);
    g.fillStyle = '#7a4a3a'; g.fillRect(48, 120, 32, 4);
    if (o.beard) { g.fillStyle = o.beard; g.fillRect(24, 112, 80, 48); g.fillStyle = o.skin; g.fillRect(46, 116, 36, 12); g.fillStyle = '#7a4a3a'; g.fillRect(48, 120, 32, 4); }
  });
}
function person(o) {
  const p = new THREE.Group(), skin = flat(o.skin, 0.8), top = flat(o.top, 0.95), legsM = flat(o.legs, 0.95), shoe = flat(o.shoes || 0x3a2a20, 0.6), hair = flat(o.hair, 0.9);
  const seat = o.seat, hip = seat != null ? seat + 0.06 : 0.92;
  const body = new THREE.Group(); body.position.y = hip; p.add(body);
  [-0.1, 0.1].forEach((x) => {
    if (seat != null) body.add(box(0.17, 0.16, 0.5, legsM, x, 0, 0.22), box(0.15, seat, 0.15, legsM, x, -seat / 2, 0.44), box(0.15, 0.07, 0.28, shoe, x, -seat + 0.035, 0.49));
    else body.add(box(0.16, 0.88, 0.17, legsM, x, -0.46, 0), box(0.15, 0.07, 0.28, shoe, x, -0.885, 0.05));
  });
  body.add(box(0.44, 0.62, 0.24, top, 0, 0.33, 0));
  const arm = (s) => { const pv = new THREE.Group(); pv.position.set(s * 0.28, 0.6, 0); pv.add(box(0.12, 0.6, 0.13, top, 0, -0.29, 0), box(0.1, 0.12, 0.1, skin, 0, -0.64, 0)); body.add(pv); return pv; };
  const armL = arm(-1), armR = arm(1);
  body.add(box(0.12, 0.08, 0.12, skin, 0, 0.67, 0));
  const head = new THREE.Group(); head.position.y = 0.84; body.add(head);
  head.add(box(0.22, 0.27, 0.24, skin));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.27), new THREE.MeshStandardMaterial({ map: faceTex(o), roughness: 0.85 })); face.position.z = 0.121; head.add(face);
  head.add(box(0.24, 0.07, 0.26, hair, 0, 0.15, -0.01), box(0.24, 0.2, 0.06, hair, 0, 0.05, -0.11));
  if (o.long) head.add(box(0.26, 0.34, 0.08, hair, 0, -0.06, -0.1));
  if (o.glasses) { const fr = flat(0x111111, 0.4); head.add(box(0.07, 0.04, 0.01, fr, -0.05, 0.03, 0.128), box(0.07, 0.04, 0.01, fr, 0.05, 0.03, 0.128), box(0.03, 0.01, 0.01, fr, 0, 0.04, 0.128)); }
  if (o.notebook) { body.add(box(0.2, 0.025, 0.28, MAT.white, 0, 0.14, 0.38)); armL.rotation.x = armR.rotation.x = -0.95; }
  if (o.headset) head.add(box(0.26, 0.02, 0.02, MAT.black, 0, 0.16, 0), box(0.02, 0.02, 0.12, MAT.black, 0.12, -0.06, 0.07));
  p.add(shadowBlob(0.8, 0.8, 0.22));
  p.userData = { body, head, armL, armR, baseArm: armR.rotation.x, wave: 0, talk: 0, nod: 0, phase: rnd() * 6, still: false };
  return p;
}
function animatePerson(p, t, dt) {
  const u = p.userData;
  u.wave = Math.max(0, u.wave - dt); u.talk = Math.max(0, u.talk - dt); u.nod = Math.max(0, u.nod - dt);
  if (u.still) { u.head.rotation.set(0, 0, 0); u.body.scale.y = 1; return; }      // the cuck-room therapist does not move. at all.
  u.body.scale.y = 1 + Math.sin(t * 2 + u.phase) * 0.004;
  if (u.wave > 0) { u.armR.rotation.z = 2.5 + Math.sin(t * 10) * 0.3; u.armR.rotation.x = 0; }
  else { u.armR.rotation.z *= 1 - Math.min(1, dt * 6); u.armR.rotation.x += (u.baseArm - u.armR.rotation.x) * Math.min(1, dt * 6); }
  u.head.rotation.x = u.nod > 0 ? Math.sin(u.nod * 11) * 0.14 : u.talk > 0 ? Math.sin(t * 8) * 0.03 : 0;
  u.head.rotation.y = Math.sin(t * 0.4 + u.phase) * 0.05;
}

/* ---------- build ---------- */
function buildClinic(scene) {
  const root = new THREE.Group(); scene.add(root);
  const ceilings = [];
  const floor = (x1, x2, z1, z2, mat) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1), mat); m.rotation.x = -Math.PI / 2; m.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2); root.add(m);
    const c = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1), MAT.ceiling); c.rotation.x = -Math.PI / 2; c.position.set((x1 + x2) / 2, WALL_H, (z1 + z2) / 2); root.add(c); ceilings.push(c);
  };
  floor(-OUT, OUT, RECEP_BACK, FRONT, MAT.floor);
  floor(-CORR, CORR, END, RECEP_BACK, MAT.corridor);
  roomInfo.forEach((r) => floor(r.side < 0 ? -OUT : CORR, r.side < 0 ? -CORR : OUT, r.zc - 4, r.zc + 4, MAT.floor));
  root.add(box(0.12, 0.012, RECEP_BACK - END, MAT.yellow, 0, 0.006, (RECEP_BACK + END) / 2));       // yellow line down the corridor
  const wall = (x1, z1, x2, z2, gaps = [], mat = MAT.wall) => {
    const alongX = Math.abs(x2 - x1) > Math.abs(z2 - z1);
    const a = alongX ? Math.min(x1, x2) : Math.min(z1, z2), b = alongX ? Math.max(x1, x2) : Math.max(z1, z2);
    const pieces = []; let cur = a;
    gaps.slice().sort((p, q) => p[0] - q[0]).forEach(([g1, g2]) => { if (g1 > cur) pieces.push([cur, g1]); cur = Math.max(cur, g2); });
    if (cur < b) pieces.push([cur, b]);
    pieces.forEach(([p1, p2]) => { const len = p2 - p1, mid = (p1 + p2) / 2; root.add(alongX ? box(len, WALL_H, T, mat, mid, WALL_H / 2, z1) : box(T, WALL_H, len, mat, x1, WALL_H / 2, mid)); });
    gaps.forEach(([g1, g2]) => { const len = g2 - g1, mid = (g1 + g2) / 2, hh = WALL_H - DOOR_H; root.add(alongX ? box(len, hh, T, mat, mid, DOOR_H + hh / 2, z1) : box(T, hh, len, mat, x1, DOOR_H + hh / 2, mid)); });
  };
  wall(-OUT, END, -OUT, FRONT); wall(OUT, END, OUT, FRONT);
  wall(-OUT, FRONT, OUT, FRONT, [[-1.6, 1.6]]);
  wall(-OUT, RECEP_BACK, OUT, RECEP_BACK, [[-CORR, CORR]]);
  [-1, 1].forEach((side) => wall(side * CORR, END, side * CORR, RECEP_BACK, roomInfo.filter((r) => r.side === side).map((r) => [r.doorZ - DOOR_W / 2, r.doorZ + DOOR_W / 2])));
  wall(-CORR, END, CORR, END, [], MAT.yellow);
  [-5, -13, END].forEach((z) => { wall(-OUT, z, -CORR, z); wall(CORR, z, OUT, z); });
  // reception
  const s = sign([['Therapy clinic', 0.36], ['Mind place · sit with discomfort', 0.12, '400']], 4.6, 1.3); s.position.set(-2.8, 1.8, RECEP_BACK + 0.09); root.add(s);
  const desk = new THREE.Group(); desk.add(box(3.2, 1.05, 0.7, MAT.black, 0, 0.525, 0), box(3.3, 0.04, 0.8, MAT.yellow, 0, 1.07, 0)); desk.position.set(1.8, 0, 5.4); root.add(desk);
  const receptionist = person({ skin: '#e2b48f', hair: 0x2a1c14, top: 0x2b2b2b, legs: 0x1d2633, long: true, headset: true });
  receptionist.position.set(1.8, 0, 4.7); root.add(receptionist);
  const bench = new THREE.Group(); bench.add(box(2.4, 0.08, 0.5, MAT.black, 0, 0.45, 0)); [-1.1, 1.1].forEach((x) => bench.add(box(0.06, 0.45, 0.45, MAT.metal, x, 0.225, 0)));
  bench.position.set(-5.2, 0, 7.6); root.add(bench);
  [[-7.3, 8.6], [7.3, 3.7]].forEach(([x, z]) => { const p = plant(); p.position.set(x, 0, z); p.scale.setScalar(1.2); root.add(p); });
  const rl = new THREE.PointLight(0xfff4e4, 1.6, 14, 1.4); rl.position.set(0, 3, 6); root.add(rl);
  for (let z = 1; z > END; z -= 6) { const l = new THREE.PointLight(0xfff2e0, 1.0, 8, 1.6); l.position.set(0, 3, z); root.add(l); }

  const looks = [
    { skin: '#d9a77f', hair: 0x3b2618, top: 0x3b2c24, legs: 0x26262b, glasses: true, beard: '#3b2618' },
    { skin: '#b98260', hair: 0x1a1210, top: 0x4a4a4f, legs: 0x26262b, glasses: true, long: true },
    { skin: '#d9a77f', hair: 0x3b2618, top: 0x3b2c24, legs: 0x26262b, glasses: true, beard: '#3b2618' },
    { skin: '#8d5b3e', hair: 0x111111, top: 0x2c3a2c, legs: 0x26262b, glasses: true },
    { skin: '#e2b48f', hair: 0x6b4428, top: 0x2f3440, legs: 0x26262b, glasses: true, long: true },
    { skin: '#d9a77f', hair: 0x3b2618, top: 0x3b2c24, legs: 0x26262b, glasses: true, beard: '#3b2618' },
  ];
  const rooms = roomInfo.map((r, i) => {
    const g = new THREE.Group(); root.add(g);
    const rot = r.side < 0 ? Math.PI / 2 : -Math.PI / 2;
    g.add(box(0.03, WALL_H, 7.85, flat(r.wall, 0.9), r.side * (OUT - T / 2 - 0.02), WALL_H / 2, r.zc));
    const ds = sign([[`Room ${pad(i + 1)}`, 0.24, '400'], [r.name, 0.2]], 1.6, 0.55); ds.position.set(r.side * (CORR - 0.09), 1.6, r.doorZ - DOOR_W / 2 - 0.95); ds.rotation.y = rot; root.add(ds);
    const pairZ = r.zc - 1.0;
    let patient = V(r.cx + r.side * 1.25, 0, pairZ), seat = V(r.cx - r.side * 1.0, 0, pairZ + 0.2), seatH = 0.47, chairLook;
    if (r.scene === 'bed') {
      const b = bed(); b.position.set(r.cx + r.side * 0.9, 0, pairZ); b.rotation.y = rot; g.add(b);
      patient = V(r.cx - r.side * 1.25, 0, pairZ + 0.3); seat = V(r.cx + r.side * 0.45, 0, pairZ); seatH = 0.54; chairLook = b.position.clone();
    } else if (r.scene === 'cafe') {
      patient = V(r.cx + r.side * 0.3, 0, pairZ); chairLook = V(r.side * CORR, 0, r.zc + 3); seat = null;   // therapist added once the stool loads
    } else {
      const a = armchair(); a.position.copy(seat); a.lookAt(patient.x, 0, patient.z); g.add(a);
      const st = sideTable(); st.position.set(seat.x, 0, seat.z - 0.85); g.add(st);
      chairLook = seat.clone();
    }
    let therapist = null;
    if (seat) { therapist = person({ ...looks[i], seat: seatH, notebook: true }); therapist.position.copy(seat); therapist.lookAt(patient.x, 0, patient.z); if (!r.scene) therapist.translateZ(0.05); g.add(therapist); }
    const lamp = floorLamp(); lamp.position.set(r.side * (OUT - 0.5), 0, r.zc - 3.3); g.add(lamp);
    const pl = plant(); pl.position.set(r.side * (OUT - 0.5), 0, r.zc + 3.3); g.add(pl);
    const ck = clock(); ck.position.set(r.cx, 2.4, r.zc - 3.9); g.add(ck);
    const room = new THREE.PointLight(0xfff4e4, 1.1, 9, 1.6); room.position.set(r.cx, 2.9, r.zc); g.add(room);
    return { ...r, therapist, patient, chairLook, seatH, look: looks[i], clockHand: ck.userData.hand };
  });
  return { ceilings, receptionist, rooms };
}

/* ---------- the chair models ---------- */
const loader = new GLTFLoader();
function placeChair(scene, room) {
  return new Promise((res) => loader.load(url(room.model), (g) => {
    const m = g.scene, bx = new THREE.Box3().setFromObject(m), size = bx.getSize(new THREE.Vector3()), s = room.h / size.y;
    const wrap = new THREE.Group(), inner = new THREE.Group();
    m.position.sub(bx.getCenter(new THREE.Vector3())); m.position.y += size.y / 2;
    inner.add(m); inner.scale.setScalar(s); wrap.add(inner);
    wrap.position.copy(room.patient); wrap.lookAt(room.chairLook.x, 0, room.chairLook.z);
    wrap.add(shadowBlob(size.x * s * 1.5, size.z * s * 1.5));
    m.traverse((o) => { if (o.isMesh) o.userData.chairOf = room.i; });
    scene.add(wrap); room.chair = wrap;
    if (room.scene === 'cafe') {
      // the therapist takes the proper seat (the stool at the end of the block); you get the table
      const stool = V(size.x * s * 0.33, 0, 0).applyQuaternion(wrap.quaternion).add(wrap.position);
      const t = person({ ...room.look, seat: room.h * 0.95, notebook: true });
      t.position.copy(stool); t.lookAt(wrap.position.x, 0, wrap.position.z);
      scene.add(t); room.therapist = t; room.onReady && room.onReady(t);
    }
    res(wrap);
  }, undefined, () => res(null)));
}

/* =================================================================
   the game
================================================================= */
function Clinic(el) {
  const sec = el.closest('section.page-section');
  if (sec && window.self === window.top) { sec.before(el); sec.style.display = 'none'; }
  el.classList.add('kcl');
  el.innerHTML = `
    <canvas class="kcl-canvas"></canvas>
    <div class="kcl-start"><div class="kcl-logo"><i>mind place</i><b>therapy clinic</b></div><span>click to enter</span></div>
    <div class="kcl-hud"><span class="kcl-you">you</span><span class="kcl-clock"></span></div>
    <div class="kcl-health"><i></i></div>
    <div class="kcl-think"></div>
    <div class="kcl-blood"></div>
    <div class="kcl-over"><div><i>session over</i><p>you sat with a little too much discomfort.</p><button class="kcl-act kcl-again">try again</button></div></div>
    <div class="kcl-dlg" aria-live="polite"><div class="kcl-dlg-name"></div><div class="kcl-dlg-text"></div><div class="kcl-dlg-body"></div><div class="kcl-dlg-actions"></div></div>
    <div class="kcl-hint"></div>
    <div class="kcl-loading"><span>loading…</span></div>`;
  const canvas = el.querySelector('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x141414);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9b2a6, 0.55));
  renderer.toneMappingExposure = 0.9;
  const cam = new THREE.PerspectiveCamera(60, 1, 0.05, 200);

  const { ceilings, receptionist, rooms } = buildClinic(scene);
  const people = () => [receptionist, ...rooms.map((r) => r.therapist).filter(Boolean)];
  const tagPerson = (p) => p.traverse((o) => { if (o.isMesh) o.userData.person = p; });
  people().forEach(tagPerson);
  let loaded = 0;
  rooms.forEach((r) => { r.onReady = tagPerson; placeChair(scene, r).then(() => { if (++loaded === rooms.length) el.classList.add('kcl-ready'); }); });
  setTimeout(() => el.classList.add('kcl-ready'), 4000);

  // a see-through yellow head around everything, seen on the way in
  const head = new THREE.Group(); scene.add(head);
  const glass = new THREE.MeshStandardMaterial({ color: YELLOW, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false, roughness: 0.3 });
  const skull = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), glass); skull.scale.set(14, 11, 22); skull.position.set(0, 3.5, -5.5); head.add(skull);
  [-1, 1].forEach((s) => { const e = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), glass); e.scale.set(1.3, 3.4, 2.8); e.position.set(s * 14.1, 3.2, -5); head.add(e); });
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(6, 7, 8, 32, 1, true), glass); neck.position.set(0, -9.5, -6); head.add(neck);

  /* ---- camera ---- */
  let mode = 'intro', yaw = 0, pitch = 0, anim = null, current = -1, booked = -1, effect = null, shake = 0, roll = 0;
  const pos = V(0, EYE, 8.85);
  ceilings.forEach((c) => { c.visible = false; });
  const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  const povQuat = () => new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));
  const yawPitchTo = (f, t) => { const d = t.clone().sub(f); return [Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z))]; };
  const lerpAngle = (a, b, t) => { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; };
  function flyTo(endPos, endLook, dur, done, arc = 0) {
    const sp = cam.position.clone(), sq = cam.quaternion.clone(); roll = 0;
    [yaw, pitch] = yawPitchTo(endPos, endLook); const eq = povQuat();
    mode = 'moving';
    anim = { t0: performance.now(), dur: reduceMotion ? 1 : dur, run: (k) => { const e = ease(k); cam.position.lerpVectors(sp, endPos, e); cam.position.y += Math.sin(e * Math.PI) * arc; cam.quaternion.slerpQuaternions(sq, eq, e); },
      done: () => { pos.copy(endPos); mode = 'walk'; anim = null; done && done(); } };
  }
  function route(i) {
    const pts = [pos.clone().setY(EYE)];
    const here = roomInfo.find((q) => Math.sign(pos.x) === q.side && Math.abs(pos.z - q.zc) < 4 && Math.abs(pos.x) > CORR);
    if (here) { pts.push(V(here.side * (CORR + 0.6), EYE, here.doorZ)); pts.push(V(0, EYE, here.doorZ)); }
    else if (pos.z > RECEP_BACK) { pts.push(V(pos.x > 0 ? 0.6 : -0.6, EYE, 4.0)); pts.push(V(0, EYE, RECEP_BACK - 0.5)); }
    if (i < 0) { pts.push(V(0, EYE, RECEP_BACK + 0.4)); pts.push(V(0.6, EYE, 3.9)); }
    else { const r = roomInfo[i]; pts.push(V(0, EYE, r.doorZ), V(r.side * (CORR + 0.2), EYE, r.doorZ), r.view.clone()); }
    return pts.filter((p, k) => k === 0 || p.distanceTo(pts[k - 1]) > 0.05);
  }
  function walk(pts, endLook, done) {
    const segs = []; let total = 0;
    for (let k = 1; k < pts.length; k++) { const L = pts[k].distanceTo(pts[k - 1]); segs.push(L); total += L; }
    const sy = yaw, sp = pitch, [ey, ep] = yawPitchTo(pts[pts.length - 1], endLook); roll = 0;
    mode = 'moving';
    anim = { t0: performance.now(), dur: reduceMotion ? 1 : Math.max(1200, total / 2.8 * 1000), run: (k) => {
      const e = ease(k), d = e * total; let acc = 0, s = 0;
      while (s < segs.length - 1 && acc + segs[s] < d) { acc += segs[s]; s++; }
      pos.lerpVectors(pts[s], pts[s + 1] || pts[s], Math.min(1, segs[s] ? (d - acc) / segs[s] : 1));
      const dir = (pts[s + 1] || pts[s]).clone().sub(pts[s]), wy = dir.lengthSq() > 1e-4 ? Math.atan2(-dir.x, -dir.z) : yaw;
      const st = Math.max(0, (k - 0.78) / 0.22), sb = Math.min(1, k / 0.1);
      yaw = lerpAngle(lerpAngle(sy, wy, sb), ey, ease(st)); pitch = sp * (1 - sb) * (1 - st) + ep * ease(st);
      pos.y = EYE + Math.sin(d * 5.5) * 0.02; cam.position.copy(pos); cam.quaternion.copy(povQuat());
    }, done: () => { pos.y = EYE; mode = 'walk'; anim = null; done && done(); } };
  }

  /* ---- UI ---- */
  const dlg = el.querySelector('.kcl-dlg'), $name = dlg.querySelector('.kcl-dlg-name'), $text = dlg.querySelector('.kcl-dlg-text'), $body = dlg.querySelector('.kcl-dlg-body'), $acts = dlg.querySelector('.kcl-dlg-actions');
  const $think = el.querySelector('.kcl-think'), $blood = el.querySelector('.kcl-blood'), $health = el.querySelector('.kcl-health'), $over = el.querySelector('.kcl-over');
  let typing = null, timers = [], intervals = [];
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));
  const every = (ms, fn) => intervals.push(setInterval(fn, ms));
  const clearTimers = () => { timers.forEach(clearTimeout); intervals.forEach(clearInterval); timers = []; intervals = []; };
  function say(who, text, { body = '', actions = [], person: p } = {}) {
    clearInterval(typing); dlg.classList.add('on');
    $name.textContent = who; $body.innerHTML = body; $acts.innerHTML = '';
    actions.forEach((a) => { const b = document.createElement('button'); b.className = 'kcl-act' + (a.ghost ? ' ghost' : ''); b.textContent = a.label; b.disabled = !!a.disabled;
      b.addEventListener('click', (e) => { e.stopPropagation(); a.go(); }); $acts.appendChild(b); });
    if (p) p.userData.talk = Math.min(3, text.length * 0.03);
    let n = 0; $text.textContent = reduceMotion ? text : '';
    if (!reduceMotion) typing = setInterval(() => { n += 2; $text.textContent = text.slice(0, n); if (n >= text.length) clearInterval(typing); }, 22);
  }
  const hush = () => { clearInterval(typing); dlg.classList.remove('on'); };
  const hint = (t) => { el.querySelector('.kcl-hint').textContent = t || ''; };
  function think(text, ms = 2600) {                      // your own thoughts, Sims-style
    $think.textContent = text; $think.classList.remove('on'); void $think.offsetWidth; $think.classList.add('on');
    later(ms, () => $think.classList.remove('on'));
  }
  function resetEffects() {
    el.classList.remove('kcl-bleed', 'kcl-stuck'); $health.classList.remove('on'); $blood.style.setProperty('--b', '0'); $think.classList.remove('on');
    effect = null; roll = 0; rooms.forEach((r) => { if (r.therapist) r.therapist.userData.still = false; });
  }

  /* ---- the story ---- */
  function checkIn() {
    clearTimers(); resetEffects(); hint(''); receptionist.userData.wave = 1.2;
    const chosen = new Set();
    say('Receptionist', 'Hi. What do you want to talk about today? Pick as many as you like.', {
      person: receptionist,
      body: `<div class="kcl-opts">${ANSWERS.map((o, k) => `<button class="kcl-opt" data-k="${k}">${esc(o.t)}</button>`).join('')}</div>`,
      actions: [{ label: 'That’s it', disabled: true, go: () => book([...chosen]) }],
    });
    $body.querySelectorAll('.kcl-opt').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation(); const k = +b.dataset.k; chosen.has(k) ? chosen.delete(k) : chosen.add(k);
      b.classList.toggle('on', chosen.has(k)); $acts.querySelector('button').disabled = !chosen.size;
    }));
  }
  function book(picks) {
    const room = picks.map((k) => ROOMS.findIndex((r) => r.id === ANSWERS[k].room)).sort((a, b) => ROOMS[b].level - ROOMS[a].level)[0];
    booked = room; const r = roomInfo[room];
    say('Receptionist', `Okay. Room ${pad(room + 1)}, ${r.name}. Down the hall on your ${r.side < 0 ? 'left' : 'right'}.`, {
      person: receptionist, actions: [{ label: 'Go', go: () => goToRoom(room) }, { label: 'I’ll walk', ghost: true, go: () => { hush(); hint('Drag to look · W A S D to walk'); } }],
    });
  }
  function goToRoom(i) { hush(); hint(''); clearTimers(); resetEffects(); walk(route(i), roomInfo[i].focus, () => greet(i)); }
  function greet(i) {
    current = i; const t = rooms[i].therapist;
    if (!t) return;
    if (rooms[i].scene !== 'bed') t.userData.wave = 1.2;
    const line = rooms[i].scene === 'bed' ? '…' : i === booked || booked < 0 ? 'Hi. Take a seat.' : 'You’re not booked in with me. Take a seat anyway.';
    say('Therapist', line, { person: t, actions: [{ label: 'Sit down', go: () => sit(i) }, { label: 'Not yet', ghost: true, go: () => { hush(); hint('Click the therapist when you’re ready'); } }] });
  }
  const nextActs = (i) => [
    { label: 'Next room', go: () => { clearTimers(); stand(i, () => goToRoom((i + 1) % ROOMS.length)); } },
    { label: 'Reception', ghost: true, go: () => { clearTimers(); stand(i, () => { hush(); walk(route(-1), receptionist.position.clone().setY(1.0), checkIn); }); } },
  ];

  // sitting: every chair does something different
  function sit(i) {
    hush(); clearTimers(); resetEffects();
    const r = rooms[i], id = ROOMS[i].id, t = r.therapist;
    const toT = (t ? t.position.clone() : r.patient.clone().add(V(0, 0, 1))).sub(r.patient).setY(0).normalize();
    const seatPos = id === 'cafe'
      ? t.position.clone().setY(0).addScaledVector(toT, -1.8)          // café: you're on the far end of the table, a normal distance away
      : r.patient.clone().addScaledVector(toT, 0.08);
    seatPos.y = ROOMS[i].eye;
    const headAt = t ? t.position.clone().setY(t.userData.body.position.y + 0.55) : r.patient.clone().setY(1);
    if (id === 'wooden') {
      // try to sit… and slide straight off
      const tryPos = seatPos.clone(); tryPos.y = 1.25;
      flyTo(tryPos, headAt, 1100, () => {
        mode = 'moving'; const from = cam.position.clone();
        const slip = from.clone().addScaledVector(toT.clone().applyAxisAngle(V(0, 1, 0), Math.PI / 2), 0.6); slip.y = 0.55;
        anim = { t0: performance.now(), dur: 650, run: (k) => { const e = k * k; cam.position.lerpVectors(from, slip, e); roll = -e * 0.45; cam.quaternion.copy(povQuat()); },
          done: () => { anim = null; mode = 'seated'; pos.copy(slip); shake = 0.5; think('how the fuck am I supposed to sit on this?', 3800);
            later(2800, () => say('Therapist', 'Take your time.', { person: t, actions: nextActs(i) })); } };
      });
      return;
    }
    flyTo(seatPos, headAt, 1500, () => {
      mode = 'seated'; pos.copy(seatPos);
      if (id === 'folding') {
        talk(i);
        later(5000, () => { think('ow. my butt.'); shake = 0.3; });
        later(12000, () => { think('it’s getting worse.'); shake = 0.35; roll = 0.04; });
        later(19000, () => { think('can’t feel my legs now.'); shake = 0.35; roll = -0.04; });
      } else if (id === 'beach') {
        // you sink in and your limbs get stuck
        roll = 0.12; pitch -= 0.15; shake = 0.6;
        think('wait. i’m stuck.', 3000);
        el.classList.add('kcl-stuck');
        say('Therapist', 'Are you… okay down there?', { person: t, body: '<button class="kcl-escape">press <b>esc</b> to get out</button>',
          actions: [{ label: 'Struggle', ghost: true, go: () => { shake = 0.8; think(['nope.', 'still stuck.', 'my arm’s gone through the straps.', 'this is fine.'][Math.floor(rnd() * 4)], 1800); } }] });
        effect = { escape: () => {
          el.classList.remove('kcl-stuck'); shake = 1.2; think('…free.', 1800); roll = 0;
          later(700, () => stand(i, () => say('Therapist', 'We’ll call that progress.', { person: t, actions: nextActs(i) })));
        } };
      } else if (id === 'spiky') {
        // you start bleeding out (stylised), the health bar drains, and the session ends
        talk(i);
        let hp = 100; $health.classList.add('on'); $health.firstElementChild.style.width = '100%';
        later(1500, () => { think('ow.', 1500); shake = 0.5; el.classList.add('kcl-bleed'); });
        later(5000, () => think('OW.', 1800));
        later(9000, () => think('is that normal??', 2200));
        every(450, () => {
          hp -= 4; $health.firstElementChild.style.width = Math.max(0, hp) + '%';
          $blood.style.setProperty('--b', String(1 - hp / 100)); shake = Math.max(shake, 0.15);
          if (hp <= 0) gameOver();
        });
      } else if (id === 'cuck') {
        if (t) t.userData.still = true;
        talk(i, true);
      } else if (id === 'cafe') {
        talk(i);
        later(4000, () => think('wait. am i sitting on the table?'));
      } else talk(i);
    });
  }
  function talk(i, silent) {
    const t = rooms[i].therapist;
    say('Therapist', silent ? '…' : 'Go ahead. You can talk.', {
      person: silent ? null : t,
      body: `<label class="kcl-talk"><input type="text" placeholder="say it out loud…" autocomplete="off" spellcheck="false"></label>
             <div class="kcl-warn">Please don’t actually type anything here. Just talk to your screen.</div><div class="kcl-listen"></div>`,
      actions: [{ label: 'I’m done', go: () => done(i) }],
    });
    const input = $body.querySelector('input'), warn = $body.querySelector('.kcl-warn'), listen = $body.querySelector('.kcl-listen');
    input.addEventListener('keydown', (e) => e.stopPropagation());
    input.addEventListener('input', () => { input.value = ''; warn.classList.remove('shake'); void warn.offsetWidth; warn.classList.add('shake');
      listen.textContent = silent ? '…' : 'Out loud, please.'; if (t && !silent) t.userData.nod = 0.6; });
    const lines = silent ? AWKWARD : LISTENING; let k = 0;
    every(silent ? 3800 : 5200, () => { listen.textContent = lines[k++ % lines.length]; listen.classList.remove('pop'); void listen.offsetWidth; listen.classList.add('pop'); if (t && !silent) t.userData.nod = 0.8; });
  }
  function done(i) {
    clearTimers(); resetEffects();
    const r = roomInfo[i];
    say('Therapist', ROOMS[i].id === 'cuck' ? '…' : 'Same time next week.', { person: rooms[i].therapist,
      body: `<div class="kcl-done">${esc(r.name)} · discomfort ${r.level}/10</div>`, actions: nextActs(i) });
  }
  function stand(i, then) { hush(); roll = 0; el.classList.remove('kcl-stuck'); const r = roomInfo[i]; flyTo(r.view.clone(), r.focus, 1000, then); }
  function gameOver() { hush(); clearTimers(); mode = 'over'; $over.classList.add('on'); }
  el.querySelector('.kcl-again').addEventListener('click', () => {
    $over.classList.remove('on'); resetEffects(); booked = -1;
    pos.set(0, EYE, 8.85); cam.position.copy(pos); [yaw, pitch] = yawPitchTo(pos, receptionist.position.clone().setY(1.0)); mode = 'walk'; checkIn();
  });

  el._game = { goToRoom, sit, done };          // handy for testing

  /* ---- start ---- */
  el.querySelector('.kcl-start').addEventListener('click', () => {
    el.classList.add('kcl-started'); ceilings.forEach((c) => { c.visible = true; });
    setTimeout(() => { head.visible = false; }, 900);
    flyTo(V(0, EYE, 8.85), receptionist.position.clone().setY(1.0), 2600, () => setTimeout(checkIn, 300), 3);
  });

  /* ---- input ---- */
  let drag = null, moved = 0; const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; moved = 0; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY }; moved += Math.abs(dx) + Math.abs(dy);
    if ((mode === 'walk' || mode === 'seated') && !el.classList.contains('kcl-stuck')) { yaw += dx * 0.004; pitch = Math.max(-1.1, Math.min(1.1, pitch + dy * 0.004)); } });
  canvas.addEventListener('pointerup', (e) => {
    const wasDrag = moved > 6; drag = null; if (wasDrag || mode !== 'walk') return;
    const r = canvas.getBoundingClientRect(); ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ptr, cam);
    const hit = ray.intersectObjects(scene.children, true).find((h) => h.object.isMesh && h.object.visible && h.object.material && !h.object.material.transparent);
    if (!hit || hit.distance > 7) return;
    const p = hit.object.userData.person;
    if (p === receptionist) checkIn();
    else if (p) { const i = rooms.findIndex((q) => q.therapist === p); if (i >= 0) greet(i); }
    else if (hit.object.userData.chairOf != null) sit(hit.object.userData.chairOf);
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  const keys = {};
  const unstick = () => { if (effect && effect.escape) { const f = effect.escape; effect = null; f(); } };
  addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'escape') { unstick(); return; }
    if (mode === 'walk' && ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { keys[k] = true; e.preventDefault(); }
  });
  addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
  el.addEventListener('click', (e) => { if (e.target.closest('.kcl-escape')) unstick(); });

  const resize = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w / h < 1 ? 72 : 60; cam.updateProjectionMatrix(); };
  new ResizeObserver(resize).observe(el); resize();
  const $clock = el.querySelector('.kcl-clock');
  const tick = () => { $clock.textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(' ', ''); }; tick(); setInterval(tick, 10000);

  let last = performance.now();
  (function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; const t = now / 1000;
    if (anim) { const k = Math.min(1, (now - anim.t0) / anim.dur); anim.run(k); if (k >= 1) anim.done(); }
    else if (mode === 'intro') { const a = Math.sin(t * 0.12) * 0.3, r = 50; cam.position.set(Math.sin(a) * r, 26, -5.5 + Math.cos(a) * r); cam.lookAt(0, 1, -5.5); }
    else if (mode === 'walk' || mode === 'seated') {
      if (mode === 'walk') {
        const fwd = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0), str = (keys.d ? 1 : 0) - (keys.a ? 1 : 0);
        yaw += ((keys.arrowleft ? 1 : 0) - (keys.arrowright ? 1 : 0)) * dt * 1.8;
        if (fwd || str) {
          const sp = 2.6 * dt, sx = -Math.sin(yaw), sz = -Math.cos(yaw), nx = pos.x + (sx * fwd - sz * str) * sp, nz = pos.z + (sz * fwd + sx * str) * sp;
          if (canStand(nx, pos.z)) pos.x = nx;
          if (canStand(pos.x, nz)) pos.z = nz;
          pos.y = EYE + Math.sin(now / 120) * 0.02;
          const here = roomInfo.find((q) => Math.sign(pos.x) === q.side && Math.abs(pos.z - q.zc) < 4 && Math.abs(pos.x) > CORR);
          current = here ? here.i : -1;
        }
      }
      shake *= Math.pow(0.08, dt);
      cam.position.copy(pos).add(V((Math.random() - .5) * shake * 0.05, (Math.random() - .5) * shake * 0.05, 0));
      cam.quaternion.copy(povQuat());
    }
    people().forEach((p) => animatePerson(p, t, dt));
    rooms.forEach((r) => { r.clockHand.rotation.z = -t * 0.6; });
    renderer.render(scene, cam);
    requestAnimationFrame(loop);
  })(last);
}

function start() { document.querySelectorAll('.ks-clinic').forEach((el) => new Clinic(el)); }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
