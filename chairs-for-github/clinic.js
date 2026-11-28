/* Mindplace Clinic: a 3D floor plan you can walk through.
   Put <div class="ks-clinic"></div> on a page (in a code block on its own). */

import * as THREE from 'https://esm.sh/three@0.170.0';
import { GLTFLoader } from 'https://esm.sh/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'https://esm.sh/three@0.170.0/examples/jsm/environments/RoomEnvironment.js';

/* ------------------------------------------------------------------
   EDIT HERE
------------------------------------------------------------------- */
const CLINIC_NAME = 'Mindplace Clinic';
const TAGLINE = 'Sit with discomfort';
// rooms in order. h = real height of the chair in metres. turn = extra spin (degrees) if a chair faces the wrong way.
const ROOMS = [
  { id: 'folding', name: 'The standard folding chair', level: 6, model: '../fart-full.glb', h: 0.86, turn: 0,
    text: 'It’d be convenient not to dig into why you react the way you do. But guess what? This folding chair was convenient too, and look how hard it is on your arse.' },
  { id: 'beach', name: 'The beach chair', level: 5, model: '../beach-full.glb', h: 0.72, turn: 0,
    text: 'Need to talk about the growing gap between you and Sarah? This chair has some too!' },
  { id: 'cafe', name: 'The fancy café chair', level: 6, model: '../cafe-full.glb', h: 1.0, turn: 0, scene: 'cafe',
    text: 'Designed to make you question where you’re supposed to sit, these chairs are perfect for unpacking awkward topics.' },
  { id: 'spiky', name: 'The spiky chair', level: 9, model: '../spiky-full.glb', h: 1.45, turn: 0,
    text: 'This one’s for the dissecting the real painful stuff. Get talking about touchy-feely topics like your past while the chair pokes you from every angle.' },
  { id: 'wooden', name: 'The contemporary wavy wooden art chair', level: 7, model: '../wooden-full.glb', h: 0.95, turn: 0,
    text: 'This chair might be nice to look at, but you’ll soon figure out it’s not particularly interested in making sitting easy for you.' },
  { id: 'cuck', name: 'The cuck chair', level: 8, model: '../cuck-full.glb', h: 1.05, turn: 0, scene: 'bed',
    text: 'If you’re a control freak, this chair is going to be a hard one for you (no pun intended).' },
];

const BASE = new URL('./', import.meta.url).href;
const url = (p) => new URL(p, BASE).href;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const EYE = 1.6;

/* ---------- the building (metres) ----------
   Reception at the front, a corridor running back, three rooms each side. */
const WALL_H = 3, T = 0.15;
const CORR = 1.75;                // corridor half width
const OUT = 8;                    // outer wall x
const FRONT = 9, RECEP_BACK = 3, END = -21;
const ROOM_Z = [-1, -9, -17];     // room centres (along z)
const DOOR_W = 1.3;
// room i: side alternates L/R, row = floor(i/2)
const roomInfo = ROOMS.map((r, i) => {
  const side = i % 2 === 0 ? -1 : 1, zc = ROOM_Z[Math.floor(i / 2)];
  const cx = side * (CORR + OUT) / 2;
  const doorZ = zc + 2;
  return { ...r, i, side, zc, cx, doorZ,
    view: V(side * (CORR + 1.0), EYE, doorZ + 0.3),                 // where you stand just inside the door
    focus: V(cx + side * 0.4, 0.7, zc - 1.0) };
});

// places you're allowed to stand
const WALKABLE = [
  [-OUT + 0.35, OUT - 0.35, RECEP_BACK - 0.2, FRONT - 0.6],          // reception
  [-CORR + 0.3, CORR - 0.3, END + 0.35, RECEP_BACK + 0.2],           // corridor
];
roomInfo.forEach((r) => {
  const x1 = r.side < 0 ? -OUT + 0.35 : CORR + 0.3, x2 = r.side < 0 ? -CORR - 0.3 : OUT - 0.35;
  WALKABLE.push([x1, x2, r.zc - 3.65, r.zc + 3.65]);
  WALKABLE.push([r.side < 0 ? -CORR - 0.5 : CORR - 0.4, r.side < 0 ? -CORR + 0.4 : CORR + 0.5, r.doorZ - DOOR_W / 2 + 0.25, r.doorZ + DOOR_W / 2 - 0.25]);
});
const canStand = (x, z) => WALKABLE.some(([a, b, c, d]) => x > a && x < b && z > c && z < d);

/* ---------- materials ---------- */
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const woodTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#c9a27a'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 32) {
    const tone = 180 + rnd() * 40;
    g.fillStyle = `rgb(${tone + 20},${tone - 15},${tone - 60})`; g.fillRect(0, y, w, 31);
    for (let k = 0; k < 14; k++) { g.strokeStyle = `rgba(90,55,25,${0.05 + rnd() * 0.08})`; g.beginPath(); const yy = y + rnd() * 30; g.moveTo(0, yy); g.bezierCurveTo(w * .3, yy + rnd() * 6 - 3, w * .6, yy + rnd() * 6 - 3, w, yy); g.stroke(); }
    g.fillStyle = 'rgba(60,35,15,.35)'; g.fillRect(0, y + 31, w, 1);
    g.fillRect(rnd() * w, y, 1, 31);
  }
}, [4, 4]);
const MAT = {
  wall: new THREE.MeshStandardMaterial({ color: 0xf1ede6, roughness: 0.95 }),
  wallAccent: new THREE.MeshStandardMaterial({ color: 0xece93a, roughness: 0.9 }),
  floor: new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.75 }),
  corridorFloor: new THREE.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 0.8 }),
  ceiling: new THREE.MeshStandardMaterial({ color: 0xfaf8f4, roughness: 1, side: THREE.BackSide }),
  fabric: new THREE.MeshStandardMaterial({ color: 0x8e8b86, roughness: 1 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x6b4428, roughness: 0.6 }),
  white: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }),
  black: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xbfbfbf, roughness: 0.3, metalness: 0.9 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x3f6b3a, roughness: 0.9 }),
  pot: new THREE.MeshStandardMaterial({ color: 0xd8cfc4, roughness: 0.9 }),
  lampShade: new THREE.MeshStandardMaterial({ color: 0xfff3dc, emissive: 0xffd9a0, emissiveIntensity: 0.9, roughness: 1 }),
  rug: (color) => new THREE.MeshStandardMaterial({ color, roughness: 1 }),
};
const box = (w, h, d, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; };
function textPlane(lines, w, h, opts = {}) {
  const px = 256;
  const tex = canvasTex(Math.round(w * px), Math.round(h * px), (g, cw, ch) => {
    g.fillStyle = opts.bg || '#ffffff'; g.fillRect(0, 0, cw, ch);
    g.fillStyle = opts.fg || '#000000'; g.textBaseline = 'top';
    let y = ch * (opts.pad || 0.12);
    lines.forEach(([txt, size, font]) => {
      g.font = `${font || '700'} ${size * ch}px ${opts.family || 'Helvetica Neue, Arial, sans-serif'}`;
      g.fillText(txt.toUpperCase(), cw * (opts.padX || 0.08), y);
      y += size * ch * 1.15;
    });
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
}

/* ---------- furniture ---------- */
function armchair() {                         // the therapist's comfy grey armchair
  const g = new THREE.Group();
  g.add(box(0.8, 0.18, 0.75, MAT.fabric, 0, 0.42, 0.02));
  g.add(box(0.8, 0.6, 0.16, MAT.fabric, 0, 0.75, -0.32));
  g.add(box(0.14, 0.32, 0.75, MAT.fabric, -0.36, 0.6, 0));
  g.add(box(0.14, 0.32, 0.75, MAT.fabric, 0.36, 0.6, 0));
  [[-0.32, -0.28], [0.32, -0.28], [-0.32, 0.3], [0.32, 0.3]].forEach(([x, z]) => {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.018, 0.34), MAT.wood); l.position.set(x, 0.17, z); g.add(l);
  });
  return g;
}
function sideTable(withTissues) {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.03, 32), MAT.wood); top.position.y = 0.55; g.add(top);
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55), MAT.black); leg.position.y = 0.275; g.add(leg);
  if (withTissues) { g.add(box(0.22, 0.1, 0.12, MAT.white, 0.02, 0.62, 0)); }
  return g;
}
function floorLamp(lights) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.5), MAT.metal); pole.position.y = 0.75; g.add(pole);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 24), MAT.black); base.position.y = 0.015; g.add(base);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.22, 0.3, 32, 1, true), MAT.lampShade); shade.position.y = 1.55; g.add(shade);
  const l = new THREE.PointLight(0xffd8a8, 1.4, 7, 1.6); l.position.y = 1.5; g.add(l); lights.push(l);
  return g;
}
function plant(scale = 1) {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.38, 20), MAT.pot); pot.position.y = 0.19; g.add(pot);
  for (let k = 0; k < 7; k++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.16 + rnd() * 0.12, 10, 8), MAT.leaf);
    s.position.set((rnd() - 0.5) * 0.35, 0.55 + rnd() * 0.6, (rnd() - 0.5) * 0.35); g.add(s);
  }
  g.scale.setScalar(scale);
  return g;
}
function rug(color, r = 1.3) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 48), MAT.rug(color));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.012; return m;
}
function art(colors, w = 0.9, h = 1.1) {
  const tex = canvasTex(256, 320, (g, cw, ch) => {
    g.fillStyle = colors[0]; g.fillRect(0, 0, cw, ch);
    g.fillStyle = colors[1]; g.beginPath(); g.arc(cw * 0.55, ch * 0.45, cw * 0.3, 0, Math.PI * 2); g.fill();
    g.fillStyle = colors[2]; g.fillRect(cw * 0.15, ch * 0.7, cw * 0.7, ch * 0.08);
  });
  const f = new THREE.Group();
  f.add(box(w + 0.06, h + 0.06, 0.03, MAT.black));
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
  p.position.z = 0.017; f.add(p);
  return f;
}
function bed() {
  const g = new THREE.Group();
  g.add(box(1.7, 0.35, 2.1, MAT.fabric, 0, 0.2, 0));
  g.add(box(1.66, 0.18, 2.0, MAT.white, 0, 0.45, 0.03));
  g.add(box(1.7, 0.95, 0.12, MAT.fabric, 0, 0.55, -1.05));
  g.add(box(0.6, 0.14, 0.38, MAT.white, -0.4, 0.6, -0.78));
  g.add(box(0.6, 0.14, 0.38, MAT.white, 0.4, 0.6, -0.78));
  return g;
}
function contactShadow(w, d) {
  const tex = canvasTex(128, 128, (g, cw) => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(0,0,0,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, cw, cw);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.015; return m;
}

/* ---------- build the clinic ---------- */
function buildClinic(scene, lights, fonts) {
  const root = new THREE.Group(); scene.add(root);
  const ceilings = [];
  // ground around the building
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: 0xd9d53a, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; root.add(ground);
  // floors
  const floor = (x1, x2, z1, z2, mat) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1), mat);
    m.rotation.x = -Math.PI / 2; m.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2); root.add(m);
    const c = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1), MAT.ceiling);
    c.rotation.x = -Math.PI / 2; c.position.set((x1 + x2) / 2, WALL_H, (z1 + z2) / 2); root.add(c); ceilings.push(c);
    return m;
  };
  floor(-OUT, OUT, RECEP_BACK, FRONT, MAT.floor);
  floor(-CORR, CORR, END, RECEP_BACK, MAT.corridorFloor);
  roomInfo.forEach((r) => floor(r.side < 0 ? -OUT : CORR, r.side < 0 ? -CORR : OUT, r.zc - 4, r.zc + 4, MAT.floor));

  // walls: wall(x1,z1,x2,z2) along an axis, with optional gaps [from,to] along its length
  const wall = (x1, z1, x2, z2, gaps = [], mat = MAT.wall) => {
    const alongX = Math.abs(x2 - x1) > Math.abs(z2 - z1);
    const a = alongX ? Math.min(x1, x2) : Math.min(z1, z2), b = alongX ? Math.max(x1, x2) : Math.max(z1, z2);
    const pieces = []; let cur = a;
    gaps.slice().sort((p, q) => p[0] - q[0]).forEach(([g1, g2]) => { if (g1 > cur) pieces.push([cur, g1]); cur = Math.max(cur, g2); });
    if (cur < b) pieces.push([cur, b]);
    pieces.forEach(([p1, p2]) => {
      const len = p2 - p1, mid = (p1 + p2) / 2;
      const m = alongX ? box(len, WALL_H, T, mat, mid, WALL_H / 2, z1) : box(T, WALL_H, len, mat, x1, WALL_H / 2, mid);
      root.add(m);
    });
    gaps.forEach(([g1, g2]) => {                         // the bit above each doorway
      const len = g2 - g1, mid = (g1 + g2) / 2, hh = WALL_H - 2.2;
      root.add(alongX ? box(len, hh, T, mat, mid, 2.2 + hh / 2, z1) : box(T, hh, len, mat, x1, 2.2 + hh / 2, mid));
    });
  };
  // outside walls
  wall(-OUT, END, -OUT, FRONT); wall(OUT, END, OUT, FRONT);
  wall(-OUT, FRONT, OUT, FRONT, [[-1.6, 1.6]]);          // front entrance
  // reception back wall (with the corridor opening)
  wall(-OUT, RECEP_BACK, OUT, RECEP_BACK, [[-CORR, CORR]]);
  // corridor walls with a door to each room
  [-1, 1].forEach((side) => {
    const gaps = roomInfo.filter((r) => r.side === side).map((r) => [r.doorZ - DOOR_W / 2, r.doorZ + DOOR_W / 2]);
    wall(side * CORR, END, side * CORR, RECEP_BACK, gaps);
  });
  wall(-CORR, END, CORR, END, [], MAT.wallAccent);        // yellow wall at the end of the corridor
  // walls between rooms
  [-5, -13, END].forEach((z) => { wall(-OUT, z, -CORR, z); wall(CORR, z, OUT, z); });
  // corridor lights
  for (let z = 1; z > END; z -= 5) { const l = new THREE.PointLight(0xfff1dd, 0.9, 7, 1.8); l.position.set(0, 2.7, z); root.add(l); lights.push(l); }

  // reception
  const desk = new THREE.Group();
  desk.add(box(3.2, 1.05, 0.7, MAT.white, 0, 0.525, 0));
  desk.add(box(3.3, 0.05, 0.8, MAT.wood, 0, 1.075, 0));
  desk.position.set(3.4, 0, 5.4); desk.rotation.y = -0.2; root.add(desk);
  const sign = textPlane([[CLINIC_NAME, 0.42], [TAGLINE, 0.16, '400']], 4.2, 1.5, { bg: '#ece93a', family: fonts.head });
  sign.position.set(-3.2, 1.75, RECEP_BACK + 0.09); root.add(sign);
  // waiting bench + plants
  const bench = new THREE.Group();
  bench.add(box(2.4, 0.08, 0.5, MAT.wood, 0, 0.45, 0));
  [-1, 1].forEach((s) => bench.add(box(0.06, 0.45, 0.45, MAT.black, s * 1.1, 0.225, 0)));
  bench.position.set(-5.2, 0, 6.8); root.add(bench);
  const p1 = plant(1.3); p1.position.set(-7.3, 0, 8.3); root.add(p1);
  const p2 = plant(1.1); p2.position.set(7.2, 0, 3.6); root.add(p2);
  const rl = new THREE.PointLight(0xfff1dd, 1.6, 12, 1.5); rl.position.set(0, 2.7, 6); root.add(rl); lights.push(rl);
  const recRug = rug(0x2f2f2f, 2.2); recRug.position.set(-3.5, 0.012, 6.2); root.add(recRug);

  // the rooms
  const colors = [0x5b5a55, 0x6a5a4c, 0x4f5966, 0x6b5252, 0x5d5a45, 0x55606a];   // rugs
  const walls = [0xb9c6b0, 0xd9bfa6, 0xaebccb, 0xd8b4ad, 0xc9c39e, 0xb7c0c8];    // feature walls
  const artColors = [['#ece93a', '#111', '#fff'], ['#20304a', '#ece93a', '#c33'], ['#f4efe6', '#c0392b', '#111'],
                     ['#111', '#ece93a', '#888'], ['#e2d4c0', '#3f6b3a', '#111'], ['#f1ede6', '#20304a', '#ece93a']];
  const slots = [];
  roomInfo.forEach((r, i) => {
    const g = new THREE.Group(); root.add(g);
    const backX = r.side * (OUT - 0.08);
    const rg = rug(colors[i], 1.6); rg.position.set(r.cx + r.side * 0.1, 0.012, r.zc - 1.0); g.add(rg);
    // a feature wall in the room's own colour
    g.add(box(0.03, WALL_H, 7.85, new THREE.MeshStandardMaterial({ color: walls[i], roughness: 0.95 }), r.side * (OUT - T / 2 - 0.02), WALL_H / 2, r.zc));
    // the uncomfortable chair (loaded later) faces you from the far side; the therapist sits opposite
    const pairZ = r.zc - 1.0;
    const patient = V(r.cx + r.side * 1.25, 0, pairZ);
    const therapist = V(r.cx - r.side * 1.0, 0, pairZ + 0.2);
    if (r.scene === 'bed') {
      const b = bed(); b.position.set(r.cx + r.side * 0.9, 0, pairZ); b.rotation.y = r.side < 0 ? Math.PI / 2 : -Math.PI / 2; g.add(b);   // headboard against the feature wall
      patient.set(r.cx - r.side * 1.2, 0, pairZ + 0.3);
      slots.push({ i, pos: patient, lookAt: V(b.position.x, 0, b.position.z) });
    } else if (r.scene === 'cafe') {
      slots.push({ i, pos: V(r.cx + r.side * 0.3, 0, pairZ), lookAt: V(r.side * CORR, 0, r.zc + 3) });
    } else {
      const a = armchair(); a.position.copy(therapist); a.lookAt(patient.x, 0, patient.z); g.add(a);
      const sh = contactShadow(1.1, 1.1); sh.position.set(therapist.x, 0.015, therapist.z); g.add(sh);
      const t = sideTable(true); t.position.set(therapist.x, 0, therapist.z - 0.85); g.add(t);
      slots.push({ i, pos: patient, lookAt: therapist.clone() });
    }
    const lamp = floorLamp(lights); lamp.position.set(backX - r.side * 0.5, 0, r.zc - 3.4); g.add(lamp);
    const pl = plant(0.9 + rnd() * 0.4); pl.position.set(backX - r.side * 0.5, 0, r.zc + 3.3); g.add(pl);
    const pic = art(artColors[i]); pic.position.set(backX, 1.6, r.zc); pic.rotation.y = r.side < 0 ? Math.PI / 2 : -Math.PI / 2; g.add(pic);
    const room = new THREE.PointLight(0xfff1dd, 1.2, 9, 1.6); room.position.set(r.cx, 2.7, r.zc); g.add(room); lights.push(room);
    // door plaque in the corridor
    const plaque = textPlane([[`Room ${pad(i + 1)}`, 0.2, '400'], [r.name, 0.15]], 0.9, 0.45, { bg: '#ffffff', family: fonts.head, pad: 0.14 });
    plaque.position.set(r.side * (CORR - 0.09), 1.55, r.doorZ - DOOR_W / 2 - 0.55);
    plaque.rotation.y = r.side < 0 ? Math.PI / 2 : -Math.PI / 2; root.add(plaque);
  });
  // big arrow sign on the yellow end wall
  const endSign = textPlane([[TAGLINE, 0.3]], 3.2, 0.6, { bg: '#ece93a', family: fonts.head, pad: 0.22 });
  endSign.position.set(0, 1.8, END + 0.09); root.add(endSign);
  return { ceilings, slots };
}

/* ---------- the chair models ---------- */
const loader = new GLTFLoader();
function placeChair(scene, slot, room) {
  return new Promise((res) => loader.load(url(room.model), (g) => {
    const m = g.scene;
    const bx = new THREE.Box3().setFromObject(m), size = bx.getSize(new THREE.Vector3());
    const s = room.h / size.y;
    const wrap = new THREE.Group(), inner = new THREE.Group();
    m.position.sub(bx.getCenter(new THREE.Vector3())); m.position.y += size.y / 2;   // sit on the floor, centred
    inner.add(m); inner.scale.setScalar(s); inner.rotation.y = THREE.MathUtils.degToRad(room.turn || 0);
    wrap.add(inner);
    wrap.position.copy(slot.pos);
    wrap.lookAt(slot.lookAt.x, 0, slot.lookAt.z);
    const sh = contactShadow(size.x * s * 1.6, size.z * s * 1.6); sh.position.set(0, 0.015, 0); wrap.add(sh);
    scene.add(wrap); res(wrap);
  }, undefined, () => res(null)));
}

/* =================================================================
   the viewer: floor plan ↔ first-person walkthrough
================================================================= */
function Clinic(el) {
  const sec = el.closest('section.page-section');
  if (sec && window.self === window.top) { sec.before(el); sec.style.display = 'none'; }
  el.classList.add('kcl');
  el.innerHTML = `
    <canvas class="kcl-canvas"></canvas>
    <div class="kcl-labels"></div>
    <header class="kcl-top">
      <div class="kcl-brand">${esc(CLINIC_NAME)}</div>
      <div class="kcl-where">Floor plan</div>
    </header>
    <div class="kcl-card"><div class="kcl-num"></div><h2 class="kcl-name"></h2>
      <div class="kcl-level"><span>Discomfort level</span><i><b></b></i><em></em></div><p class="kcl-text"></p></div>
    <nav class="kcl-nav">
      <button class="kcl-btn kcl-prev" aria-label="Previous room">←</button>
      <button class="kcl-btn kcl-plan">Floor plan</button>
      <button class="kcl-btn kcl-tour">Start the tour</button>
      <button class="kcl-btn kcl-next" aria-label="Next room">→</button>
    </nav>
    <div class="kcl-hint">Drag to look around · W A S D or arrow keys to walk</div>
    <div class="kcl-loading"><span>Building the clinic</span></div>`;

  const canvas = el.querySelector('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xece93a);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8cfc4, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 0.8); sun.position.set(-10, 20, 12); scene.add(sun);
  const cam = new THREE.PerspectiveCamera(55, 1, 0.05, 200);

  const pick = (sel) => { const e = document.querySelector(sel); return e ? getComputedStyle(e).fontFamily : null; };
  const fonts = { head: pick('h1') || 'Helvetica Neue, Arial, sans-serif' };
  const lights = [];
  const { ceilings, slots } = buildClinic(scene, lights, fonts);
  let loaded = 0;
  slots.forEach((s) => placeChair(scene, s, ROOMS[s.i]).then(() => { if (++loaded === slots.length) el.classList.add('kcl-ready'); }));
  setTimeout(() => el.classList.add('kcl-ready'), 2500);   // don't wait forever on slow connections

  // HTML labels over each room in the floor plan
  const labels = roomInfo.map((r) => {
    const b = document.createElement('button');
    b.className = 'kcl-label';
    b.innerHTML = `<span>${pad(r.i + 1)}</span><em>${esc(r.name)}</em>`;
    b.addEventListener('click', () => walkTo(r.i, true));
    el.querySelector('.kcl-labels').appendChild(b);
    return b;
  });

  /* ---- camera state ---- */
  const PLAN = { pos: V(0, 30, 17), look: V(0, 0, -5.5) };
  let mode = 'plan';                     // 'plan' | 'pov' | 'moving'
  let yaw = 0, pitch = 0;               // POV look direction
  const pos = V(0, EYE, 8);
  let current = -1, anim = null, planSpin = 0;
  cam.position.copy(PLAN.pos); cam.lookAt(PLAN.look);
  const setCeilings = (on) => ceilings.forEach((c) => { c.visible = on; });
  setCeilings(false);

  const quatFor = (p, target) => { const m = new THREE.Matrix4().lookAt(p, target, V(0, 1, 0)); return new THREE.Quaternion().setFromRotationMatrix(m); };
  const yawPitchTo = (from, to) => { const d = to.clone().sub(from); return [Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z))]; };
  const povQuat = () => new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
  const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

  // a route from where you are to a room's viewpoint, through the corridor and the door
  function route(i) {
    const r = roomInfo[i], pts = [pos.clone()];
    const inCorr = Math.abs(pos.x) < CORR && pos.z < RECEP_BACK + 0.3;
    if (!inCorr) {
      // leave the room / reception via its door or the corridor mouth
      const here = roomInfo.find((q) => Math.sign(pos.x) === q.side && Math.abs(pos.z - q.zc) < 4 && Math.abs(pos.x) > CORR);
      if (here) { pts.push(V(here.side * (CORR + 0.6), EYE, here.doorZ)); pts.push(V(0, EYE, here.doorZ)); }
      else { pts.push(V(0, EYE, Math.min(pos.z, RECEP_BACK + 1.5))); pts.push(V(0, EYE, RECEP_BACK - 0.5)); }
    }
    pts.push(V(0, EYE, r.doorZ));
    pts.push(V(r.side * (CORR + 0.2), EYE, r.doorZ));
    pts.push(r.view.clone());
    return pts.filter((p, k) => k === 0 || p.distanceTo(pts[k - 1]) > 0.05);
  }

  function showCard(i) {
    const c = el.querySelector('.kcl-card');
    if (i < 0) { c.classList.remove('on'); return; }
    const r = ROOMS[i];
    el.querySelector('.kcl-num').textContent = `Room ${pad(i + 1)} / ${pad(ROOMS.length)}`;
    el.querySelector('.kcl-name').textContent = r.name;
    el.querySelector('.kcl-level em').textContent = `${r.level}/10`;
    el.querySelector('.kcl-level b').style.width = r.level * 10 + '%';
    el.querySelector('.kcl-text').textContent = r.text;
    c.classList.remove('on'); void c.offsetWidth; c.classList.add('on');
  }
  function setWhere(txt) { el.querySelector('.kcl-where').textContent = txt; }

  // walk (or, from the floor plan, swoop) to room i
  function walkTo(i, fromPlan) {
    i = ((i % ROOMS.length) + ROOMS.length) % ROOMS.length;
    const r = roomInfo[i];
    showCard(-1);
    if (mode === 'plan' || fromPlan) {
      // swoop down from above straight to the room's doorway
      const startPos = cam.position.clone(), startQ = cam.quaternion.clone();
      pos.copy(r.view);
      [yaw, pitch] = yawPitchTo(r.view, r.focus);
      const endQ = povQuat();
      setCeilings(true);
      el.classList.add('kcl-pov'); el.classList.remove('kcl-isplan');
      mode = 'moving';
      anim = { t0: performance.now(), dur: reduceMotion ? 1 : 2200, run: (k) => {
        const e = ease(k);
        cam.position.lerpVectors(startPos, r.view, e);
        cam.position.y += Math.sin(e * Math.PI) * 2.5;
        cam.quaternion.slerpQuaternions(startQ, endQ, e);
      }, done: () => arrive(i) };
      return;
    }
    // walk the route at walking pace, turning to face where you're going
    const pts = route(i);
    const segs = []; let total = 0;
    for (let k = 1; k < pts.length; k++) { const L = pts[k].distanceTo(pts[k - 1]); segs.push(L); total += L; }
    const startYaw = yaw, startPitch = pitch;
    const [endYaw, endPitch] = yawPitchTo(r.view, r.focus);
    mode = 'moving';
    anim = { t0: performance.now(), dur: reduceMotion ? 1 : Math.max(1200, total / 2.6 * 1000), run: (k) => {
      const e = ease(k), d = e * total;
      let acc = 0, s = 0;
      while (s < segs.length - 1 && acc + segs[s] < d) { acc += segs[s]; s++; }
      const f = segs[s] ? (d - acc) / segs[s] : 1;
      pos.lerpVectors(pts[s], pts[s + 1] || pts[s], Math.min(1, f));
      // look where you're walking, then settle on the chairs at the end
      const dir = (pts[s + 1] || pts[s]).clone().sub(pts[s]);
      const walkYaw = dir.lengthSq() > 1e-4 ? Math.atan2(-dir.x, -dir.z) : yaw;
      const settle = Math.max(0, (k - 0.75) / 0.25);
      const startBlend = Math.min(1, k / 0.12);
      yaw = lerpAngle(lerpAngle(startYaw, walkYaw, startBlend), endYaw, ease(settle));
      pitch = (startPitch * (1 - startBlend)) * (1 - settle) + endPitch * ease(settle);
      pos.y = EYE + Math.sin(d * 5.5) * 0.025;       // a little head-bob
      cam.position.copy(pos); cam.quaternion.copy(povQuat());
    }, done: () => arrive(i) };
  }
  function lerpAngle(a, b, t) { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; }
  function arrive(i) {
    current = i; mode = 'pov'; anim = null;
    pos.y = EYE;
    setWhere(`Room ${pad(i + 1)}`);
    showCard(i);
  }
  function toPlan() {
    showCard(-1);
    const startPos = cam.position.clone(), startQ = cam.quaternion.clone(), endQ = quatFor(PLAN.pos, PLAN.look);
    mode = 'moving';
    el.classList.remove('kcl-pov'); el.classList.add('kcl-isplan');
    anim = { t0: performance.now(), dur: reduceMotion ? 1 : 1800, run: (k) => {
      const e = ease(k);
      cam.position.lerpVectors(startPos, PLAN.pos, e);
      cam.quaternion.slerpQuaternions(startQ, endQ, e);
      if (k > 0.25) setCeilings(false);
    }, done: () => { mode = 'plan'; anim = null; current = -1; setWhere('Floor plan'); planSpin = 0; } };
  }

  el.querySelector('.kcl-next').addEventListener('click', () => walkTo(current + 1));
  el.querySelector('.kcl-prev').addEventListener('click', () => walkTo(current < 0 ? ROOMS.length - 1 : current - 1));
  el.querySelector('.kcl-plan').addEventListener('click', () => { if (mode !== 'plan') toPlan(); });
  el.querySelector('.kcl-tour').addEventListener('click', () => walkTo(0, true));

  /* ---- looking + walking ---- */
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY };
    if (mode === 'pov') {
      yaw += dx * 0.0042; pitch = Math.max(-1.2, Math.min(1.2, pitch + dy * 0.0042));
      el.classList.add('kcl-looked');
    } else if (mode === 'plan') planSpin += dx * 0.004;
  });
  const endDrag = () => { drag = null; };
  canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
  const keys = {};
  addEventListener('keydown', (e) => {
    if (!el.isConnected || e.target.closest('input, textarea')) return;
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k) && mode === 'pov') { keys[k] = true; e.preventDefault(); }
    if (k === 'escape' && mode === 'pov') toPlan();
  });
  addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

  /* ---- labels follow their rooms on the floor plan ---- */
  function placeLabels() {
    const rect = canvas.getBoundingClientRect();
    roomInfo.forEach((r, k) => {
      const p = V(r.cx, 3.2, r.zc).project(cam);
      labels[k].style.transform = `translate(${(p.x + 1) / 2 * rect.width}px, ${(1 - p.y) / 2 * rect.height}px) translate(-50%, -50%)`;
    });
  }

  const resize = () => {
    const w = el.clientWidth, h = el.clientHeight;
    renderer.setSize(w, h, false); cam.aspect = w / h;
    cam.fov = w / h < 1 ? 70 : 55; cam.updateProjectionMatrix();
    if (mode === 'plan') { PLAN.pos.set(0, w / h < 1 ? 46 : 30, w / h < 1 ? 22 : 17); cam.position.copy(PLAN.pos); cam.lookAt(PLAN.look); }
  };
  new ResizeObserver(resize).observe(el); resize();
  el.classList.add('kcl-isplan');

  let last = performance.now();
  (function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (anim) { const k = Math.min(1, (now - anim.t0) / anim.dur); anim.run(k); if (k >= 1) anim.done(); }
    else if (mode === 'plan') {
      // gentle drift around the building, steered by dragging
      planSpin *= Math.pow(0.15, dt);
      const t = now / 1000, a = Math.sin(t * 0.15) * 0.12 + planSpin;
      const r = Math.hypot(PLAN.pos.z - PLAN.look.z, 0) || 22;
      cam.position.set(PLAN.look.x + Math.sin(a) * r, PLAN.pos.y, PLAN.look.z + Math.cos(a) * r);
      cam.lookAt(PLAN.look);
    } else if (mode === 'pov') {
      // keyboard walking with simple walls
      const fwd = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0);
      const str = (keys.d ? 1 : 0) - (keys.a ? 1 : 0);
      yaw += ((keys.arrowleft ? 1 : 0) - (keys.arrowright ? 1 : 0)) * dt * 1.8;
      if (fwd || str) {
        const sp = 2.4 * dt, sx = -Math.sin(yaw), sz = -Math.cos(yaw);
        const nx = pos.x + (sx * fwd - sz * str) * sp, nz = pos.z + (sz * fwd + sx * str) * sp;
        if (canStand(nx, pos.z)) pos.x = nx;
        if (canStand(pos.x, nz)) pos.z = nz;
        pos.y = EYE + Math.sin(now / 120) * 0.02;
        // which room are you in?
        const here = roomInfo.find((q) => Math.sign(pos.x) === q.side && Math.abs(pos.z - q.zc) < 4 && Math.abs(pos.x) > CORR);
        const idx = here ? here.i : -1;
        if (idx !== current) { current = idx; setWhere(idx < 0 ? (pos.z > RECEP_BACK ? 'Reception' : 'Corridor') : `Room ${pad(idx + 1)}`); showCard(idx); }
        el.classList.add('kcl-looked');
      }
      cam.position.copy(pos); cam.quaternion.copy(povQuat());
    }
    if (mode === 'plan' || (anim && el.classList.contains('kcl-isplan'))) placeLabels();
    renderer.render(scene, cam);
    requestAnimationFrame(loop);
  })(last);
}

/* ---------- start ---------- */
function start() {
  document.querySelectorAll('.ks-clinic').forEach((el) => new Clinic(el));
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
