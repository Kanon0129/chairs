/* Mindplace Clinic: a little walk-in therapy game.
   Check in with the receptionist, get sent to a room, sit in the uncomfortable chair,
   and talk (out loud, to your screen).
   Put <div class="ks-clinic"></div> on a page (in a code block on its own). */

import * as THREE from 'https://esm.sh/three@0.170.0';
import { GLTFLoader } from 'https://esm.sh/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'https://esm.sh/three@0.170.0/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'https://esm.sh/three@0.170.0/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'https://esm.sh/three@0.170.0/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'https://esm.sh/three@0.170.0/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'https://esm.sh/three@0.170.0/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'https://esm.sh/three@0.170.0/examples/jsm/postprocessing/OutputPass.js';

/* ------------------------------------------------------------------
   EDIT HERE
------------------------------------------------------------------- */
const CLINIC = 'therapy clinic';
const POSTERS = [['the overthinkers', 'live at 3am', '#ff3d6e'], ['repressed', 'feelings tour 2026', '#d4ff3c'], ['no crying', 'in the club', '#4cc3ff'],
  ['sit with it', 'one night only', '#c06bff'], ['the avoidants', 'sold out (emotionally)', '#ff9a3c'], ['inner child', 'reunion show', '#5dffb0']];
// h = real height (m), eye = your eye height when sitting in it, wall = the room's colour
const ROOMS = [
  { id: 'folding', name: 'The standard folding chair', level: 6, model: '../fart-full.glb', h: 0.86, eye: 1.15, wall: 0x1f4a48, neon: '#5dffb0' },
  { id: 'beach',   name: 'The beach chair',            level: 5, model: '../beach-full.glb', h: 0.72, eye: 0.9,  wall: 0x1d2f55, neon: '#4cc3ff' },
  { id: 'cafe',    name: 'The fancy café chair',       level: 6, model: '../cafe-full.glb',  h: 1.0,  eye: 1.55, wall: 0x5a2b1d, neon: '#ff9a3c' },
  { id: 'spiky',   name: 'The spiky chair',            level: 9, model: '../spiky-full.glb', h: 1.45, eye: 1.2,  wall: 0x3a1f55, neon: '#c06bff' },
  { id: 'wooden',  name: 'The wavy wooden art chair',  level: 7, model: '../wooden-full.glb', h: 0.95, eye: 1.15, wall: 0x3f4320, neon: '#d4ff3c' },
  { id: 'cuck',    name: 'The cuck chair',             level: 8, model: '../cuck-full.glb',  h: 1.05, eye: 1.15, wall: 0x5a1a2a, neon: '#ff3d6e', scene: 'bed' },
];
// what the receptionist asks about. You get sent to the deepest thing you pick.
const TOPICS = [
  { t: 'Honestly? I’m fine. Just everyday stuff.', room: 'folding' },
  { t: 'Someone I’m slowly drifting apart from', room: 'beach' },
  { t: 'Something awkward I need to confess', room: 'cafe' },
  { t: 'Old stuff from my past that still hurts', room: 'spiky' },
  { t: 'Letting go of things that aren’t good for me', room: 'wooden' },
  { t: 'I need to be in control. Of everything.', room: 'cuck' },
];
const LISTENING = ['Mm-hm.', 'Go on…', 'And how did that make you feel?', 'Interesting.', '*writes something down*',
  'Take your time.', 'Wow. Okay.', '*nods slowly*', 'Say more about that.', 'Mm.', 'I hear you.', '*underlines something twice*'];

/* ------------------------------------------------------------------ */
const BASE = new URL('./', import.meta.url).href;
const url = (p) => new URL(p, BASE).href;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const EYE = 1.6;

/* ---------- the building (metres) ---------- */
const WALL_H = 3.6, T = 0.15, DOOR_H = 2.4, DOOR_W = 1.4;
const CORR = 1.9, OUT = 8.2;
const FRONT = 9.5, RECEP_BACK = 3, END = -21;
const ROOM_Z = [-1, -9, -17];
const roomInfo = ROOMS.map((r, i) => {
  const side = i % 2 === 0 ? -1 : 1, zc = ROOM_Z[Math.floor(i / 2)];
  const cx = side * (CORR + OUT) / 2, doorZ = zc + 2;
  return { ...r, i, side, zc, cx, doorZ, view: V(side * (CORR + 1.0), EYE, doorZ + 0.3), focus: V(cx + side * 0.4, 0.8, zc - 1.0) };
});
const WALKABLE = [
  [-OUT + 0.35, OUT - 0.35, RECEP_BACK - 0.2, FRONT - 0.6],
  [-CORR + 0.3, CORR - 0.3, END + 0.35, RECEP_BACK + 0.2],
];
roomInfo.forEach((r) => {
  WALKABLE.push([r.side < 0 ? -OUT + 0.35 : CORR + 0.3, r.side < 0 ? -CORR - 0.3 : OUT - 0.35, r.zc - 3.65, r.zc + 3.65]);
  WALKABLE.push([r.side < 0 ? -CORR - 0.5 : CORR - 0.4, r.side < 0 ? -CORR + 0.4 : CORR + 0.5, r.doorZ - DOOR_W / 2 + 0.25, r.doorZ + DOOR_W / 2 - 0.25]);
});
const canStand = (x, z) => WALKABLE.some(([a, b, c, d]) => x > a && x < b && z > c && z < d);

/* ---------- textures + materials ---------- */
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
const checker = canvasTex(512, 512, (g, w) => {        // grimy dark checker floor
  const n = 4, s = w / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { g.fillStyle = (x + y) % 2 ? '#2a2a30' : '#141417'; g.fillRect(x * s, y * s, s, s); }
  for (let k = 0; k < 2200; k++) { g.fillStyle = `rgba(${rnd() > .5 ? '255,255,255' : '0,0,0'},${rnd() * 0.06})`; g.fillRect(rnd() * w, rnd() * w, 1 + rnd() * 3, 1 + rnd() * 3); }
  g.strokeStyle = 'rgba(255,255,255,.05)'; for (let k = 0; k < 30; k++) { g.beginPath(); const x = rnd() * w, y = rnd() * w; g.moveTo(x, y); g.lineTo(x + rnd() * 80 - 40, y + rnd() * 80 - 40); g.stroke(); }
}, [10, 10]);
const MAT = {
  floor: new THREE.MeshPhysicalMaterial({ map: checker, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.3 }),
  runway: new THREE.MeshStandardMaterial({ color: 0x5a0f1e, roughness: 1 }),
  wall: new THREE.MeshStandardMaterial({ color: 0x2a2730, roughness: 0.95 }),
  ceiling: new THREE.MeshStandardMaterial({ color: 0x141317, roughness: 1, side: THREE.BackSide }),
  gold: new THREE.MeshStandardMaterial({ color: 0xc9ced6, roughness: 0.2, metalness: 1 }),     // chrome trim
  white: new THREE.MeshStandardMaterial({ color: 0xd9d6d0, roughness: 0.5 }),
  pinkPlush: new THREE.MeshStandardMaterial({ color: 0x1a1a1e, roughness: 0.35 }),            // black leather
  cream: new THREE.MeshStandardMaterial({ color: 0x3a3640, roughness: 0.95 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x4caf6e, roughness: 0.8 }),
  pot: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }),
  mirror: new THREE.MeshStandardMaterial({ color: 0x9aa3b5, roughness: 0.05, metalness: 1 }),
  bulb: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 1.2, 1.0), toneMapped: false }),
  led: (hex) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(1.3), toneMapped: false }),
  rug: (color) => new THREE.MeshStandardMaterial({ color, roughness: 1 }),
  flat: (color, rough = 0.9) => new THREE.MeshStandardMaterial({ color, roughness: rough }),
};
const box = (w, h, d, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; };
const rbox = (w, h, d, r, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat); m.position.set(x, y, z); return m; };

// glowing neon text
function neon(text, w, h, color, opts = {}) {
  const px = 220;
  const tex = canvasTex(Math.round(w * px), Math.round(h * px), (g, cw, ch) => {
    g.clearRect(0, 0, cw, ch);
    const lines = text.split('\n');
    const size = (opts.size || 0.42) * ch / lines.length * (lines.length > 1 ? 1.25 : 1);
    g.font = `${opts.weight || '700'} ${size}px ${opts.family || '"Arial Rounded MT Bold", "Helvetica Neue", Arial, sans-serif'}`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((ln, k) => {
      const y = ch / 2 + (k - (lines.length - 1) / 2) * size * 1.12;
      const txt = opts.upper === false ? ln : ln.toUpperCase();
      g.shadowColor = color; g.shadowBlur = size * 0.5; g.fillStyle = color;
      for (let p = 0; p < 3; p++) g.fillText(txt, cw / 2, y);
      g.shadowBlur = 0; g.fillStyle = '#ffffff'; g.globalAlpha = 0.85; g.fillText(txt, cw / 2, y); g.globalAlpha = 1;
    });
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false }));
  m.material.color.setScalar(1.08);
  return m;
}
function contactShadow(w, d, a = 0.35) {
  const tex = canvasTex(128, 128, (g, cw) => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, `rgba(0,0,0,${a * 1.6})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, cw, cw);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.012; return m;
}

/* ---------- decor ---------- */
function plushChair(color = 0xffb3d1) {
  const g = new THREE.Group(), m = MAT.flat(color, 1);
  g.add(rbox(0.9, 0.24, 0.8, 0.1, m, 0, 0.45, 0.03));
  g.add(rbox(0.9, 0.75, 0.22, 0.1, m, 0, 0.85, -0.33));
  g.add(rbox(0.18, 0.4, 0.8, 0.08, m, -0.42, 0.65, 0));
  g.add(rbox(0.18, 0.4, 0.8, 0.08, m, 0.42, 0.65, 0));
  [[-0.35, -0.3], [0.35, -0.3], [-0.35, 0.32], [0.35, 0.32]].forEach(([x, z]) => {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.02, 0.34), MAT.gold); l.position.set(x, 0.17, z); g.add(l);
  });
  return g;
}
function palm(scale = 1) {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.45, 24), MAT.pot); pot.position.y = 0.225; g.add(pot);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.05, 24), MAT.gold); band.position.y = 0.42; g.add(band);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 1.2), MAT.flat(0x9b6b45)); trunk.position.y = 1.0; g.add(trunk);
  for (let k = 0; k < 8; k++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.9, 4), MAT.leaf);
    const a = (k / 8) * Math.PI * 2;
    leaf.position.set(Math.cos(a) * 0.32, 1.62, Math.sin(a) * 0.32);
    leaf.rotation.set(Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1);
    g.add(leaf);
  }
  g.scale.setScalar(scale); return g;
}
function vanityMirror() {
  const g = new THREE.Group();
  g.add(box(1.5, 2.0, 0.06, MAT.gold, 0, 0, -0.02));
  g.add(box(1.3, 1.8, 0.02, MAT.mirror, 0, 0, 0.02));
  const b = new THREE.SphereGeometry(0.045, 12, 8);
  for (let k = 0; k < 6; k++) [-0.7, 0.7].forEach((x) => { const s = new THREE.Mesh(b, MAT.bulb); s.position.set(x, -0.8 + k * 0.32, 0.06); g.add(s); });
  for (let k = 0; k < 5; k++) { const s = new THREE.Mesh(b, MAT.bulb); s.position.set(-0.56 + k * 0.28, 0.95, 0.06); g.add(s); }
  return g;
}
function discoBall() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 2), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.05, flatShading: true })));
  const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.8), MAT.gold); wire.position.y = 0.8; g.add(wire);
  return g;
}
function sofa() {
  const g = new THREE.Group(), m = MAT.pinkPlush;
  g.add(rbox(2.6, 0.35, 0.95, 0.14, m, 0, 0.32, 0));
  g.add(rbox(2.6, 0.75, 0.3, 0.14, m, 0, 0.72, -0.36));
  g.add(rbox(0.3, 0.55, 0.95, 0.14, m, -1.3, 0.55, 0));
  g.add(rbox(0.3, 0.55, 0.95, 0.14, m, 1.3, 0.55, 0));
  [-0.6, 0.6].forEach((x) => g.add(rbox(0.5, 0.45, 0.16, 0.08, MAT.cream, x, 0.75, -0.18)));
  return g;
}
function fairyLights(x1, x2, y) {
  const g = new THREE.Group(), b = new THREE.SphereGeometry(0.035, 8, 6);
  const n = Math.round(Math.abs(x2 - x1) / 0.35), cols = [0xff2a4d, 0xff7a3c, 0xb14dff];
  for (let k = 0; k <= n; k++) {
    const t = k / n, s = new THREE.Mesh(b, MAT.led(cols[k % 3]));
    s.position.set(x1 + (x2 - x1) * t, y - Math.abs(Math.sin(t * Math.PI * 4)) * 0.14, 0); g.add(s);
  }
  return g;
}
function rug(color, r = 1.5) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 48), MAT.rug(color)); m.rotation.x = -Math.PI / 2; m.position.y = 0.012; return m;
}
function bed() {
  const g = new THREE.Group();
  g.add(rbox(1.8, 0.38, 2.2, 0.08, MAT.pinkPlush, 0, 0.2, 0));
  g.add(rbox(1.74, 0.18, 2.1, 0.08, MAT.flat(0x6b1028, 0.9), 0, 0.46, 0.04));
  g.add(rbox(1.9, 1.3, 0.16, 0.08, MAT.flat(0x1a1a1e, 0.4), 0, 0.7, -1.1));
  [-0.42, 0.42].forEach((x) => g.add(rbox(0.65, 0.16, 0.4, 0.07, MAT.cream, x, 0.62, -0.82)));
  return g;
}

/* ---------- inside-your-head clutter ---------- */
function picture(w, h, draw, rough = 0.9) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: canvasTex(Math.round(w * 256), Math.round(h * 256), draw), roughness: rough }));
  return m;
}
function corkBoard() {                          // sticky notes, photos and red string
  return picture(2.2, 1.3, (g, w, h) => {
    g.fillStyle = '#7a5434'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(0,0,0,${rnd() * .18})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
    g.strokeStyle = '#2a2a2a'; g.lineWidth = 14; g.strokeRect(0, 0, w, h);
    const pins = [];
    const notes = ['why?', 'mum', 'texted back?', '3am', 'feelings??', 'it’s fine', 'ex', 'work', 'control', 'trust?'];
    for (let k = 0; k < 13; k++) {
      const x = 40 + rnd() * (w - 140), y = 30 + rnd() * (h - 120), photo = k % 3 === 0;
      g.save(); g.translate(x, y); g.rotate((rnd() - .5) * .25);
      g.fillStyle = photo ? '#e8e4da' : ['#ffe45e', '#ff7ab0', '#7fffd0', '#ffffff'][k % 4];
      g.fillRect(0, 0, 90, photo ? 100 : 80);
      if (photo) { g.fillStyle = '#333'; g.fillRect(8, 8, 74, 64); g.fillStyle = '#777'; g.beginPath(); g.arc(45, 34, 14, 0, 7); g.fill(); }
      else { g.fillStyle = '#222'; g.font = 'bold 18px "Comic Sans MS", "Marker Felt", cursive'; g.fillText(notes[k % notes.length], 8, 38); }
      g.restore(); pins.push([x + 45, y + 8]);
    }
    g.strokeStyle = '#d11'; g.lineWidth = 3;
    for (let k = 1; k < pins.length; k += 1 + (k % 2)) { g.beginPath(); g.moveTo(...pins[k - 1]); g.lineTo(...pins[k]); g.stroke(); }
    pins.forEach(([x, y]) => { g.fillStyle = '#e11'; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); });
  });
}
function poster(title, sub, color) {           // made-up punk gig posters
  return picture(0.7, 1.0, (g, w, h) => {
    g.fillStyle = '#111'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 400; k++) { g.fillStyle = `rgba(255,255,255,${rnd() * .07})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
    g.fillStyle = color; g.font = `900 ${w * 0.17}px Impact, "Arial Black", sans-serif`; g.textAlign = 'center';
    title.toUpperCase().split(' ').forEach((wd, k) => g.fillText(wd, w / 2, h * 0.28 + k * w * 0.18));
    g.fillStyle = '#eee'; g.font = `700 ${w * 0.065}px "Courier New", monospace`; g.fillText(sub.toUpperCase(), w / 2, h * 0.88);
    g.strokeStyle = color; g.lineWidth = 6; g.beginPath(); g.arc(w / 2, h * 0.66, w * 0.16, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(w * .38, h * .6); g.lineTo(w * .62, h * .72); g.moveTo(w * .62, h * .6); g.lineTo(w * .38, h * .72); g.stroke();
  });
}
function graffiti(text, color, w = 2.4, h = 0.8) {
  const m = picture(w, h, (g, cw, ch) => {
    g.clearRect(0, 0, cw, ch);
    g.font = `italic 900 ${ch * 0.55}px "Marker Felt", "Comic Sans MS", cursive`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = ch * 0.05; g.strokeStyle = '#000'; g.strokeText(text, cw / 2, ch / 2);
    g.fillStyle = color; g.fillText(text, cw / 2, ch / 2);
    for (let k = 0; k < 6; k++) { g.fillStyle = color; g.fillRect(cw * (0.25 + rnd() * 0.5), ch * 0.72, 3, ch * (0.1 + rnd() * 0.25)); }  // drips
  });
  m.material.transparent = true; return m;
}
function books() {
  const g = new THREE.Group(); let y = 0;
  const cols = [0x6b1028, 0x1d2f55, 0x111111, 0x3f4320, 0x5a2b1d, 0xd9d6d0, 0x3a1f55];
  for (let k = 0; k < 7; k++) { const h = 0.05 + rnd() * 0.04, b = box(0.32 + rnd() * 0.08, h, 0.24, MAT.flat(cols[k % cols.length], 0.8), (rnd() - .5) * 0.05, y + h / 2, 0); b.rotation.y = (rnd() - .5) * 0.4; g.add(b); y += h; }
  return g;
}
function lavaLamp(color) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.18, 16), MAT.gold); base.position.y = 0.09; g.add(base);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.42, 16), MAT.led(color)); glass.position.y = 0.39; g.add(glass);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.08, 16), MAT.gold); cap.position.y = 0.64; g.add(cap);
  return g;
}
function speaker() {
  const g = new THREE.Group();
  g.add(box(0.5, 0.8, 0.4, MAT.flat(0x151515, 0.6), 0, 0.4, 0));
  [[0.52, 0.17], [0.22, 0.09]].forEach(([y, r]) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.03, 24), MAT.flat(0x2a2a2a, 0.4)); c.rotation.x = Math.PI / 2; c.position.set(0, y, 0.21); g.add(c); });
  return g;
}

/* ---------- people (cute blocky figures) ---------- */
function faceTex(opts) {
  return canvasTex(256, 256, (g, w) => {
    g.fillStyle = opts.skin; g.fillRect(0, 0, w, w);
    const eye = (x) => { g.fillStyle = '#1b1b1b'; g.beginPath(); g.ellipse(x, 120, 16, 22, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 5, 112, 6, 0, Math.PI * 2); g.fill(); };
    eye(88); eye(168);
    if (opts.liner) { g.strokeStyle = '#111'; g.lineWidth = 6; [[88, -1], [168, 1]].forEach(([x, s]) => { g.beginPath(); g.moveTo(x - 16 * s * -1, 102); g.lineTo(x + 26 * s, 92); g.stroke(); }); }
    g.fillStyle = 'rgba(255,110,150,.45)'; g.beginPath(); g.ellipse(64, 160, 20, 11, 0, 0, Math.PI * 2); g.ellipse(192, 160, 20, 11, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#3a1a1a'; g.lineWidth = 7; g.lineCap = 'round';
    g.beginPath(); g.arc(128, 160, 24, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
    if (opts.brows) { g.lineWidth = 6; g.beginPath(); g.moveTo(68, 82); g.lineTo(106, 78); g.moveTo(150, 78); g.lineTo(188, 82); g.stroke(); }
  });
}
function person(opts) {
  const p = new THREE.Group(), skin = MAT.flat(opts.skin, 0.8), top = MAT.flat(opts.top, 0.9), bottom = MAT.flat(opts.bottom, 0.9), hair = MAT.flat(opts.hair, 0.7);
  const sh = opts.seat;
  const hipY = sh != null ? sh + 0.08 : 0.85;
  const body = new THREE.Group(); body.position.y = hipY; p.add(body);
  const shoe = MAT.flat(0x3a2a22);
  if (sh != null) {
    [-0.11, 0.11].forEach((x) => {
      body.add(rbox(0.2, 0.18, 0.55, 0.06, bottom, x, 0.02, 0.22));
      body.add(rbox(0.18, sh, 0.18, 0.06, bottom, x, -sh / 2 + 0.02, 0.46));
      body.add(rbox(0.2, 0.08, 0.28, 0.04, shoe, x, -sh + 0.02, 0.52));
    });
  } else {
    [-0.11, 0.11].forEach((x) => {
      body.add(rbox(0.2, 0.82, 0.22, 0.06, bottom, x, -0.43, 0));
      body.add(rbox(0.22, 0.08, 0.3, 0.04, shoe, x, -0.82, 0.04));
    });
  }
  body.add(rbox(0.52, 0.62, 0.3, 0.1, top, 0, 0.36, 0));
  const arm = (side) => {
    const pivot = new THREE.Group(); pivot.position.set(side * 0.34, 0.62, 0);
    pivot.add(rbox(0.15, 0.58, 0.17, 0.06, top, 0, -0.27, 0));
    pivot.add(rbox(0.13, 0.13, 0.13, 0.05, skin, 0, -0.6, 0));
    body.add(pivot); return pivot;
  };
  const armL = arm(-1), armR = arm(1);
  const head = new THREE.Group(); head.position.y = 0.92; body.add(head);
  head.add(rbox(0.4, 0.42, 0.38, 0.12, skin));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshStandardMaterial({ map: faceTex(opts), roughness: 0.8 }));
  face.position.set(0, -0.01, 0.192); head.add(face);
  head.add(rbox(0.44, 0.16, 0.42, 0.08, hair, 0, 0.17, -0.01));
  head.add(rbox(0.44, 0.36, 0.12, 0.06, hair, 0, 0.04, -0.17));
  if (opts.bun) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), hair); b.position.set(0, 0.32, -0.08); head.add(b); }
  if (opts.long) { head.add(rbox(0.12, 0.5, 0.36, 0.05, hair, -0.22, -0.08, -0.02)); head.add(rbox(0.12, 0.5, 0.36, 0.05, hair, 0.22, -0.08, -0.02)); }
  if (opts.glasses) {
    const fr = MAT.flat(0x111111, 0.4);
    [-0.09, 0.09].forEach((x) => { const r = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 6, 20), fr); r.position.set(x, 0.0, 0.205); head.add(r); });
    head.add(box(0.06, 0.012, 0.012, fr, 0, 0.0, 0.205));
  }
  if (opts.headset) {
    const hs = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.018, 8, 24, Math.PI), MAT.flat(0x222222, 0.4)); hs.position.y = 0.06; head.add(hs);
    head.add(box(0.03, 0.03, 0.2, MAT.flat(0x222222), 0.2, -0.1, 0.1));
  }
  if (opts.notebook) { body.add(box(0.24, 0.03, 0.32, MAT.flat(0xf7f1e3), 0, 0.12, 0.42)); armL.rotation.x = armR.rotation.x = -0.9; }
  p.add(contactShadow(0.8, 0.8, 0.3));
  p.userData = { body, head, armL, armR, talk: 0, wave: 0, nod: 0, phase: 0, baseArmX: armR.rotation.x };
  return p;
}
function animatePerson(p, t, dt) {
  const u = p.userData;
  u.body.scale.y = 1 + Math.sin(t * 2.2 + u.phase) * 0.008;      // breathing
  u.wave = Math.max(0, u.wave - dt); u.talk = Math.max(0, u.talk - dt); u.nod = Math.max(0, u.nod - dt);
  if (u.wave > 0) { u.armR.rotation.z = 2.6 + Math.sin(t * 12) * 0.35; u.armR.rotation.x = 0; }
  else { u.armR.rotation.z += (0 - u.armR.rotation.z) * Math.min(1, dt * 6); u.armR.rotation.x += (u.baseArmX - u.armR.rotation.x) * Math.min(1, dt * 6); }
  u.head.rotation.x = u.nod > 0 ? Math.sin(u.nod * 12) * 0.18 : u.talk > 0 ? Math.sin(t * 9) * 0.05 : Math.sin(t * 0.8 + u.phase) * 0.03;
  u.head.rotation.y = Math.sin(t * 0.5 + u.phase) * 0.08;
}

/* ---------- build the clinic ---------- */
function buildClinic(scene) {
  const root = new THREE.Group(); scene.add(root);
  const ceilings = [];
  const floor = (x1, x2, z1, z2) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1), MAT.floor);
    m.rotation.x = -Math.PI / 2; m.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2); root.add(m);
    const c = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1), MAT.ceiling);
    c.rotation.x = -Math.PI / 2; c.position.set((x1 + x2) / 2, WALL_H, (z1 + z2) / 2); root.add(c); ceilings.push(c);
  };
  floor(-OUT, OUT, RECEP_BACK, FRONT);
  floor(-CORR, CORR, END, RECEP_BACK);
  roomInfo.forEach((r) => floor(r.side < 0 ? -OUT : CORR, r.side < 0 ? -CORR : OUT, r.zc - 4, r.zc + 4));
  // pink runway down the corridor with LED strips
  const run = new THREE.Mesh(new THREE.PlaneGeometry(1.5, RECEP_BACK - END), MAT.runway);
  run.rotation.x = -Math.PI / 2; run.position.set(0, 0.01, (RECEP_BACK + END) / 2); root.add(run);
  [-1, 1].forEach((s) => root.add(box(0.04, 0.03, RECEP_BACK - END, MAT.led(0xb14dff), s * (CORR - 0.1), 0.02, (RECEP_BACK + END) / 2)));

  const wall = (x1, z1, x2, z2, gaps = [], mat = MAT.wall) => {
    const alongX = Math.abs(x2 - x1) > Math.abs(z2 - z1);
    const a = alongX ? Math.min(x1, x2) : Math.min(z1, z2), b = alongX ? Math.max(x1, x2) : Math.max(z1, z2);
    const pieces = []; let cur = a;
    gaps.slice().sort((p, q) => p[0] - q[0]).forEach(([g1, g2]) => { if (g1 > cur) pieces.push([cur, g1]); cur = Math.max(cur, g2); });
    if (cur < b) pieces.push([cur, b]);
    pieces.forEach(([p1, p2]) => {
      const len = p2 - p1, mid = (p1 + p2) / 2;
      root.add(alongX ? box(len, WALL_H, T, mat, mid, WALL_H / 2, z1) : box(T, WALL_H, len, mat, x1, WALL_H / 2, mid));
      root.add(alongX ? box(len, 0.12, T + 0.04, MAT.gold, mid, 0.06, z1) : box(T + 0.04, 0.12, len, MAT.gold, x1, 0.06, mid));
    });
    gaps.forEach(([g1, g2]) => {
      const len = g2 - g1, mid = (g1 + g2) / 2, hh = WALL_H - DOOR_H;
      root.add(alongX ? box(len, hh, T, mat, mid, DOOR_H + hh / 2, z1) : box(T, hh, len, mat, x1, DOOR_H + hh / 2, mid));
      const fr = (w, h, d, x, y, z) => root.add(box(w, h, d, MAT.gold, x, y, z));
      if (alongX) { fr(0.08, DOOR_H, T + 0.06, g1, DOOR_H / 2, z1); fr(0.08, DOOR_H, T + 0.06, g2, DOOR_H / 2, z1); fr(len + 0.16, 0.08, T + 0.06, mid, DOOR_H, z1); }
      else { fr(T + 0.06, DOOR_H, 0.08, x1, DOOR_H / 2, g1); fr(T + 0.06, DOOR_H, 0.08, x1, DOOR_H / 2, g2); fr(T + 0.06, 0.08, len + 0.16, x1, DOOR_H, mid); }
    });
  };
  wall(-OUT, END, -OUT, FRONT); wall(OUT, END, OUT, FRONT);
  wall(-OUT, FRONT, OUT, FRONT, [[-1.6, 1.6]]);
  wall(-OUT, RECEP_BACK, OUT, RECEP_BACK, [[-CORR, CORR]]);
  [-1, 1].forEach((side) => wall(side * CORR, END, side * CORR, RECEP_BACK, roomInfo.filter((r) => r.side === side).map((r) => [r.doorZ - DOOR_W / 2, r.doorZ + DOOR_W / 2])));
  wall(-CORR, END, CORR, END, [], MAT.flat(0x6b1028));
  const endTag = graffiti('you’re doing great', '#ff3d6e', 3.2); endTag.position.set(0, 1.9, END + 0.09); root.add(endTag);
  [-5, -13, END].forEach((z) => { wall(-OUT, z, -CORR, z); wall(CORR, z, OUT, z); });

  // ---- reception ----
  const sign = neon(CLINIC, 5.4, 1.1, '#ff2a4d', { size: 0.62, family: 'Impact, "Arial Black", sans-serif', weight: '400' });
  sign.position.set(0, 2.85, RECEP_BACK + 0.1); root.add(sign);
  const sub = neon('est. inside your head', 3.2, 0.4, '#d4ff3c', { size: 0.6 }); sub.position.set(0, 2.2, RECEP_BACK + 0.1); root.add(sub);
  [[-5.2, 1.6, 0], [-3.6, 1.5, 1], [3.6, 1.55, 2], [5.2, 1.5, 3]].forEach(([x, y, k]) => { const p = poster(...POSTERS[k]); p.position.set(x, y, RECEP_BACK + 0.09); p.rotation.z = (rnd() - .5) * 0.08; root.add(p); });
  const tag = graffiti('feel it.', '#ff3d6e'); tag.position.set(-OUT + 0.09, 2.6, 7.6); tag.rotation.y = Math.PI / 2; root.add(tag);
  const tag2 = graffiti('sit with it', '#d4ff3c', 2.8); tag2.position.set(OUT - 0.09, 2.6, 7.6); tag2.rotation.y = -Math.PI / 2; root.add(tag2);
  const deskG = new THREE.Group();
  deskG.add(rbox(3.4, 1.05, 0.8, 0.12, MAT.pinkPlush, 0, 0.525, 0));
  deskG.add(box(3.5, 0.06, 0.9, MAT.gold, 0, 1.08, 0));
  deskG.add(box(3.42, 0.05, 0.02, MAT.led(0xff2a4d), 0, 0.12, 0.41));
  const ci = neon('check in', 1.6, 0.4, '#ff2a4d'); ci.position.set(0, 0.62, 0.42); deskG.add(ci);
  deskG.position.set(0, 0, 5.6); root.add(deskG);
  const receptionist = person({ skin: '#f2c9a5', hair: 0xff3d8b, top: 0x1b1b1f, bottom: 0x2a2a30, bun: true, headset: true, liner: true });
  receptionist.position.set(0, 0, 4.85); root.add(receptionist);
  const s1 = sofa(); s1.position.set(-5.6, 0, 8.6); s1.rotation.y = Math.PI; root.add(s1);
  const s2 = sofa(); s2.position.set(5.6, 0, 8.6); s2.rotation.y = Math.PI; root.add(s2);
  const mir = vanityMirror(); mir.position.set(-OUT + 0.1, 1.6, 6); mir.rotation.y = Math.PI / 2; root.add(mir);
  const mir2 = vanityMirror(); mir2.position.set(OUT - 0.1, 1.6, 6); mir2.rotation.y = -Math.PI / 2; root.add(mir2);
  [[-7.3, 3.8], [7.3, 3.8], [-2.6, 9], [2.6, 9]].forEach(([x, z]) => { const p = palm(1.1); p.position.set(x, 0, z); root.add(p); });
  const disco = discoBall(); disco.position.set(0, 2.85, 7.2); root.add(disco);
  const fl = fairyLights(-OUT + 0.2, OUT - 0.2, 3.45); fl.position.z = RECEP_BACK + 0.12; root.add(fl);
  const recRug = rug(0x3a1420, 2.2); recRug.position.set(0, 0.011, 7.6); root.add(recRug);
  const recLight = new THREE.PointLight(0xff6a7a, 1.6, 14, 1.4); recLight.position.set(0, 3, 6); root.add(recLight);
  for (let z = 1; z > END; z -= 6) { const l = new THREE.PointLight(0xff3d5a, 1.6, 8, 1.6); l.position.set(0, 3.2, z); root.add(l);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), MAT.led(0xff2a4d)); bulb.position.set(0, 3.35, z); root.add(bulb); }

  // ---- rooms ----
  const looks = [
    { skin: '#e7b98f', hair: 0x3b2618, top: 0x4a3328, bottom: 0x1c1c22, glasses: true, brows: true },
    { skin: '#c68e63', hair: 0x7a2cff, top: 0x161616, bottom: 0x2b2b2b, glasses: true, long: true, liner: true },
    { skin: '#f0cfae', hair: 0x111111, top: 0x3d3d3d, bottom: 0x1c1c22, glasses: true, bun: true },
    { skin: '#8d5b3e', hair: 0x111111, top: 0x6b1028, bottom: 0x1c1c22, glasses: true, brows: true },
    { skin: '#e7b98f', hair: 0xd4ff3c, top: 0x1d2f55, bottom: 0x1c1c22, glasses: true, long: true, liner: true },
    { skin: '#f2c9a5', hair: 0x3b2618, top: 0x4a3328, bottom: 0x1c1c22, glasses: true, brows: true },
  ];
  const rooms = roomInfo.map((r, i) => {
    const g = new THREE.Group(); root.add(g);
    const faceRot = r.side < 0 ? Math.PI / 2 : -Math.PI / 2;
    g.add(box(0.03, WALL_H, 7.85, MAT.flat(r.wall, 0.9), r.side * (OUT - T / 2 - 0.02), WALL_H / 2, r.zc));
    // neon name over the door (from the corridor) and on the feature wall inside
    const sg = neon(`room ${pad(i + 1)}\n${r.name}`, 2.6, 0.95, r.neon, { size: 0.5 });
    sg.position.set(r.side * (CORR - 0.1), DOOR_H + 0.6, r.doorZ); sg.rotation.y = faceRot; root.add(sg);
    const sg2 = neon(r.name, 3.4, 0.6, r.neon, { size: 0.55 });
    sg2.position.set(r.side * (OUT - 0.12), 2.9, r.zc); sg2.rotation.y = faceRot; g.add(sg2);
    const rg = rug(0x2b2830, 1.7); rg.position.set(r.cx + r.side * 0.1, 0.011, r.zc - 1.0); g.add(rg);
    const pairZ = r.zc - 1.0;
    const patient = V(r.cx + r.side * 1.25, 0, pairZ);
    let seat = V(r.cx - r.side * 1.0, 0, pairZ + 0.2), seatH = 0.47;
    if (r.scene === 'bed') {
      const b = bed(); b.position.set(r.cx + r.side * 0.9, 0, pairZ); b.rotation.y = faceRot; g.add(b);
      patient.set(r.cx - r.side * 1.25, 0, pairZ + 0.3);
      seat = V(r.cx - r.side * 0.05, 0, pairZ); seatH = 0.55;
    } else {
      const a = plushChair(new THREE.Color(r.wall).offsetHSL(0, 0.2, -0.12).getHex()); a.position.copy(seat); a.lookAt(patient.x, 0, patient.z); g.add(a);
      const st = new THREE.Group();
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.04, 32), MAT.gold); top.position.y = 0.55; st.add(top);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55), MAT.gold); leg.position.y = 0.275; st.add(leg);
      st.add(box(0.2, 0.1, 0.12, MAT.white, 0, 0.62, 0));
      st.position.set(seat.x, 0, seat.z - 0.85); g.add(st);
    }
    const therapist = person({ ...looks[i], seat: seatH, notebook: true });
    therapist.position.copy(seat); therapist.lookAt(patient.x, 0, patient.z);
    if (r.scene !== 'bed') therapist.translateZ(0.05);
    g.add(therapist);
    const p1 = palm(0.85); p1.position.set(r.side * (OUT - 0.6), 0, r.zc + 3.2); g.add(p1);
    const lamp = new THREE.PointLight(new THREE.Color(r.neon), 2.2, 10, 1.3); lamp.position.set(r.cx, 3.1, r.zc); g.add(lamp);
    const warm = new THREE.PointLight(0xffd2a8, 0.9, 6, 1.5); warm.position.set(r.cx, 1.8, r.zc - 1); g.add(warm);
    const fl2 = fairyLights(-3.6, 3.6, 3.4); fl2.position.set(r.cx, 0, r.zc + 3.85); g.add(fl2);
    // the clutter of a mind: cork board on the back wall, posters, books, a lava lamp, a speaker, a tag
    const backZ = r.zc - 3.88;
    const cb = corkBoard(); cb.position.set(r.cx, 1.75, backZ); g.add(cb);
    const ps = poster(...POSTERS[i]); ps.position.set(r.cx + r.side * 2.1, 1.6, backZ + 0.01); ps.rotation.z = (rnd() - .5) * 0.1; g.add(ps);
    const ps2 = poster(...POSTERS[(i + 3) % POSTERS.length]); ps2.position.set(r.cx - r.side * 2.1, 1.65, backZ + 0.01); ps2.rotation.z = (rnd() - .5) * 0.1; g.add(ps2);
    const bk = books(); bk.position.set(r.side * (OUT - 0.5), 0, r.zc - 2.6); g.add(bk);
    const ll = lavaLamp(new THREE.Color(r.neon).getHex()); ll.position.set(seat.x, 0.57, seat.z - 0.85 + 0.12); if (r.scene === 'bed') ll.position.set(r.side * (OUT - 0.5), 0, r.zc + 1.6); g.add(ll);
    const spk = speaker(); spk.position.set(r.side * (OUT - 0.45), 0, r.zc - 3.3); spk.rotation.y = -r.side * Math.PI / 2; g.add(spk);
    const tg = graffiti(['breathe', 'it’s ok', 'ugh', 'help', 'mood', 'let go'][i], r.neon, 1.8, 0.6); tg.position.set(r.side * (CORR + 0.09), 2.9, r.zc - 1.5); tg.rotation.y = r.side < 0 ? -Math.PI / 2 : Math.PI / 2; g.add(tg);
    return { ...r, therapist, patient, chairLook: r.scene === 'bed' ? V(r.cx + r.side * 0.9, 0, pairZ) : seat.clone(), seatH };
  });
  return { ceilings, receptionist, disco, rooms };
}

/* ---------- the giant see-through head the clinic sits in ---------- */
function bigHead() {
  const g = new THREE.Group();
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xff4f9a, transparent: true, opacity: 0.16, roughness: 0.15, metalness: 0, side: THREE.DoubleSide, depthWrite: false, emissive: 0xff2a7a, emissiveIntensity: 0.25 });
  const rim = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff5fa8).multiplyScalar(1.4), wireframe: true, transparent: true, opacity: 0.06, toneMapped: false });
  const skull = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), glass); skull.scale.set(14, 11, 22); skull.position.set(0, 3.5, -5.5); g.add(skull);
  const wire = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), rim); wire.scale.copy(skull.scale).multiplyScalar(1.005); wire.position.copy(skull.position); g.add(wire);
  [-1, 1].forEach((s) => { const ear = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), glass); ear.scale.set(1.3, 3.4, 2.8); ear.position.set(s * 14.1, 3.2, -5); g.add(ear); });
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(6, 7, 8, 32, 1, true), glass); neck.position.set(0, -9.5, -6); g.add(neck);
  // cute face on the front
  const eyeW = MAT.flat(0xa9a9ad, 1), eyeB = MAT.flat(0x111111, 0.2);
  [-1, 1].forEach((s) => {
    const e = new THREE.Mesh(new THREE.SphereGeometry(1.6, 24, 16), eyeW); e.position.set(s * 4.6, 7, 14.6); e.scale.z = 0.45; g.add(e);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.8, 20, 14), eyeB); p.position.set(s * 4.6, 6.8, 15.3); p.scale.z = 0.45; g.add(p);
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8), MAT.flat(0xffffff, 0.2)); h.position.set(s * 4.6 + 0.32, 7.2, 15.62); g.add(h);
  });
  const smile = new THREE.Mesh(new THREE.TorusGeometry(3, 0.25, 10, 40, Math.PI), MAT.flat(0x111111, 0.3)); smile.rotation.z = Math.PI; smile.position.set(0, 2.6, 15.2); g.add(smile);
  return g;
}

/* ---------- the chair models ---------- */
const loader = new GLTFLoader();
function placeChair(scene, room) {
  return new Promise((res) => loader.load(url(room.model), (g) => {
    const m = g.scene;
    const bx = new THREE.Box3().setFromObject(m), size = bx.getSize(new THREE.Vector3());
    const s = room.h / size.y;
    const wrap = new THREE.Group(), inner = new THREE.Group();
    m.position.sub(bx.getCenter(new THREE.Vector3())); m.position.y += size.y / 2;
    inner.add(m); inner.scale.setScalar(s); wrap.add(inner);
    wrap.position.copy(room.patient); wrap.lookAt(room.chairLook.x, 0, room.chairLook.z);
    wrap.add(contactShadow(size.x * s * 1.6, size.z * s * 1.6));
    m.traverse((o) => { if (o.isMesh) o.userData.chairOf = room.i; });
    scene.add(wrap); res(wrap);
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
    <div class="kcl-hud"><span class="kcl-face">ツ</span><span class="kcl-you">you</span><span class="kcl-clock"></span></div>
    <div class="kcl-dlg" aria-live="polite">
      <div class="kcl-dlg-name"></div>
      <div class="kcl-dlg-text"></div>
      <div class="kcl-dlg-body"></div>
      <div class="kcl-dlg-actions"></div>
    </div>
    <div class="kcl-hint"></div>
    <div class="kcl-loading"><span>Getting ready…</span></div>`;
  const canvas = el.querySelector('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x141416);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new THREE.HemisphereLight(0xb9b0c8, 0x2a1a22, 0.75));
  const cam = new THREE.PerspectiveCamera(60, 1, 0.05, 200);
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, cam));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.45, 0.35, 0.95);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const { ceilings, receptionist, disco, rooms } = buildClinic(scene);
  const head = bigHead(); scene.add(head);
  const people = [receptionist, ...rooms.map((r) => r.therapist)];
  people.forEach((p, k) => { p.userData.phase = k * 1.7; p.traverse((o) => { if (o.isMesh) o.userData.person = p; }); });
  let loaded = 0;
  rooms.forEach((r) => placeChair(scene, r).then(() => { if (++loaded === rooms.length) el.classList.add('kcl-ready'); }));
  setTimeout(() => el.classList.add('kcl-ready'), 4000);

  // "!" bubbles over people you can talk to
  const bang = canvasTex(128, 128, (g) => { g.fillStyle = '#ff5fa8'; g.beginPath(); g.arc(64, 64, 56, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.font = '900 84px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', 64, 70); });
  people.forEach((p) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: bang, toneMapped: false, depthTest: false }));
    s.scale.setScalar(0.32); s.visible = false; s.renderOrder = 10; p.add(s); p.userData.bubble = s;
    p.userData.bubbleY = p === receptionist ? 2.25 : 1.85;
  });

  // sparkle trail to your room
  const sparkMat = new THREE.SpriteMaterial({ map: canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,140,200,.9)'); gr.addColorStop(1, 'rgba(255,140,200,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }),
    toneMapped: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const trail = new THREE.Group(); scene.add(trail);
  function showTrail(pts) {
    trail.clear();
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1], b = pts[k], n = Math.ceil(a.distanceTo(b) / 0.45);
      for (let j = 0; j < n; j++) { const s = new THREE.Sprite(sparkMat); s.position.lerpVectors(a, b, j / n); s.position.y = 0.12; s.userData.ph = rnd() * 6; trail.add(s); }
    }
  }

  /* ---- camera ---- */
  let mode = 'intro';                 // intro | walk | moving | seated
  let yaw = 0, pitch = 0, anim = null, current = -1, booked = -1;
  const pos = V(0, EYE, 8.6);
  const OVER = { y: 26, look: V(0, 1, -5.5) };
  ceilings.forEach((c) => { c.visible = false; });
  const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  const povQuat = () => new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
  const yawPitchTo = (from, to) => { const d = to.clone().sub(from); return [Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z))]; };
  const lerpAngle = (a, b, t) => { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; };

  function flyTo(endPos, endLook, dur, done, arc = 0) {
    const sp = cam.position.clone(), sq = cam.quaternion.clone();
    [yaw, pitch] = yawPitchTo(endPos, endLook);
    const eq = povQuat();
    mode = 'moving';
    anim = { t0: performance.now(), dur: reduceMotion ? 1 : dur, run: (k) => {
      const e = ease(k); cam.position.lerpVectors(sp, endPos, e); cam.position.y += Math.sin(e * Math.PI) * arc;
      cam.quaternion.slerpQuaternions(sq, eq, e);
    }, done: () => { pos.copy(endPos); mode = 'walk'; anim = null; done && done(); } };
  }
  function route(i) {
    const pts = [pos.clone()];
    const here = roomInfo.find((q) => Math.sign(pos.x) === q.side && Math.abs(pos.z - q.zc) < 4 && Math.abs(pos.x) > CORR);
    if (here) { pts.push(V(here.side * (CORR + 0.6), EYE, here.doorZ)); pts.push(V(0, EYE, here.doorZ)); }
    else if (pos.z > RECEP_BACK) { pts.push(V(pos.x > 0 ? 2.6 : -2.6, EYE, 4.2)); pts.push(V(0, EYE, RECEP_BACK - 0.5)); }
    if (i < 0) { pts.push(V(0, EYE, RECEP_BACK + 0.4)); pts.push(V(1.6, EYE, 3.9)); return pts.filter((p, k) => k === 0 || p.distanceTo(pts[k - 1]) > 0.05); }
    const r = roomInfo[i];
    pts.push(V(0, EYE, r.doorZ)); pts.push(V(r.side * (CORR + 0.2), EYE, r.doorZ)); pts.push(r.view.clone());
    return pts.filter((p, k) => k === 0 || p.distanceTo(pts[k - 1]) > 0.05);
  }
  function walk(pts, endLook, done) {
    const segs = []; let total = 0;
    for (let k = 1; k < pts.length; k++) { const L = pts[k].distanceTo(pts[k - 1]); segs.push(L); total += L; }
    const startYaw = yaw, startPitch = pitch;
    const [endYaw, endPitch] = yawPitchTo(pts[pts.length - 1], endLook);
    mode = 'moving';
    anim = { t0: performance.now(), dur: reduceMotion ? 1 : Math.max(1200, total / 2.8 * 1000), run: (k) => {
      const e = ease(k), d = e * total;
      let acc = 0, s = 0;
      while (s < segs.length - 1 && acc + segs[s] < d) { acc += segs[s]; s++; }
      const f = segs[s] ? (d - acc) / segs[s] : 1;
      pos.lerpVectors(pts[s], pts[s + 1] || pts[s], Math.min(1, f));
      const dir = (pts[s + 1] || pts[s]).clone().sub(pts[s]);
      const wy = dir.lengthSq() > 1e-4 ? Math.atan2(-dir.x, -dir.z) : yaw;
      const settle = Math.max(0, (k - 0.78) / 0.22), sb = Math.min(1, k / 0.1);
      yaw = lerpAngle(lerpAngle(startYaw, wy, sb), endYaw, ease(settle));
      pitch = startPitch * (1 - sb) * (1 - settle) + endPitch * ease(settle);
      pos.y = EYE + Math.sin(d * 5.5) * 0.025;
      cam.position.copy(pos); cam.quaternion.copy(povQuat());
    }, done: () => { pos.y = EYE; mode = 'walk'; anim = null; done && done(); } };
  }

  /* ---- dialogue box ---- */
  const dlg = el.querySelector('.kcl-dlg'), $name = dlg.querySelector('.kcl-dlg-name'), $text = dlg.querySelector('.kcl-dlg-text'),
        $body = dlg.querySelector('.kcl-dlg-body'), $acts = dlg.querySelector('.kcl-dlg-actions');
  let typing = null, listenT = null;
  function say(who, text, { body = '', actions = [], person: p } = {}) {
    clearInterval(typing); clearInterval(listenT);
    dlg.classList.add('on');
    $name.textContent = who; $body.innerHTML = body; $acts.innerHTML = '';
    actions.forEach((a) => {
      const b = document.createElement('button'); b.className = 'kcl-act' + (a.ghost ? ' ghost' : ''); b.textContent = a.label;
      if (a.disabled) b.disabled = true;
      b.addEventListener('click', (e) => { e.stopPropagation(); a.go(); }); $acts.appendChild(b);
    });
    if (p) p.userData.talk = Math.min(4, text.length * 0.035);
    let n = 0; $text.textContent = '';
    if (reduceMotion) { $text.textContent = text; return; }
    typing = setInterval(() => { n += 2; $text.textContent = text.slice(0, n); if (n >= text.length) clearInterval(typing); }, 22);
  }
  function hush() { clearInterval(typing); clearInterval(listenT); dlg.classList.remove('on'); }
  const hint = (t) => { el.querySelector('.kcl-hint').textContent = t || ''; };

  /* ---- the story ---- */
  function checkIn() {
    hint('');
    receptionist.userData.wave = 1.2;
    const chosen = new Set();
    say('Receptionist', 'Hiya, welcome to Mindplace! ♡ What do you want to talk about today? Pick as many as you like.', {
      person: receptionist,
      body: `<div class="kcl-opts">${TOPICS.map((o, k) => `<button class="kcl-opt" data-k="${k}"><i></i>${esc(o.t)}</button>`).join('')}</div>`,
      actions: [{ label: 'That’s everything', disabled: true, go: () => book([...chosen]) }],
    });
    $body.querySelectorAll('.kcl-opt').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      const k = +b.dataset.k; chosen.has(k) ? chosen.delete(k) : chosen.add(k);
      b.classList.toggle('on', chosen.has(k));
      $acts.querySelector('button').disabled = !chosen.size;
    }));
  }
  function book(picks) {
    // the deepest thing you picked decides your room (lots of picks = straight to the spiky chair)
    let room = picks.map((k) => ROOMS.findIndex((r) => r.id === TOPICS[k].room)).sort((a, b) => ROOMS[b].level - ROOMS[a].level)[0];
    if (picks.length >= 4) room = ROOMS.findIndex((r) => r.id === 'spiky');
    booked = room;
    const r = roomInfo[room];
    const lead = picks.length >= 4 ? 'Okay wow, that’s… a lot. Love that for you. ' : 'Ooh, okay. ';
    say('Receptionist', `${lead}You’re in Room ${pad(room + 1)}: ${r.name}. Discomfort level ${r.level}/10. Down the hall on your ${r.side < 0 ? 'left' : 'right'}. Just follow the sparkles!`, {
      person: receptionist,
      actions: [
        { label: 'Let’s go', go: () => goToRoom(room) },
        { label: 'I’ll walk myself', ghost: true, go: () => { hush(); showTrail(route(room)); hint('Follow the sparkles · drag to look · W A S D to walk'); } },
      ],
    });
  }
  function goToRoom(i) {
    hush(); hint('');
    const pts = route(i); showTrail(pts);
    walk(pts, roomInfo[i].focus, () => { trail.clear(); greet(i); });
  }
  function greet(i) {
    current = i;
    const t = rooms[i].therapist;
    t.userData.wave = 1.2;
    say('Therapist', i === booked
      ? 'Oh hi! You must be my 2 o’clock. Come in, make yourself… uncomfortable. Take a seat!'
      : 'Oh! You’re not booked in with me… but sure, why not. Take a seat!', {
      person: t,
      actions: [{ label: 'Sit down', go: () => sit(i) }, { label: 'Not yet', ghost: true, go: () => { hush(); hint('Click the therapist when you’re ready · drag to look'); } }],
    });
  }
  function sit(i) {
    hush(); trail.clear();
    const r = rooms[i];
    const toT = r.therapist.position.clone().sub(r.patient).setY(0).normalize();
    const seatPos = r.patient.clone().addScaledVector(toT, 0.08); seatPos.y = ROOMS[i].eye;
    const headAt = r.therapist.position.clone(); headAt.y = r.seatH + 0.62;   // aim a little low so their face sits above the dialogue box
    flyTo(seatPos, headAt, 1600, () => { mode = 'seated'; talk(i); });
  }
  function talk(i) {
    const t = rooms[i].therapist;
    say('Therapist', 'Go ahead. You can talk.', {
      person: t,
      body: `<label class="kcl-talk"><input type="text" placeholder="Say it out loud…" autocomplete="off" spellcheck="false"></label>
             <div class="kcl-warn">Please don’t actually type anything here. Just talk to your screen.</div>
             <div class="kcl-listen"></div>`,
      actions: [{ label: 'I’m done for today', go: () => done(i) }],
    });
    const input = $body.querySelector('input'), warn = $body.querySelector('.kcl-warn'), listen = $body.querySelector('.kcl-listen');
    input.addEventListener('keydown', (e) => e.stopPropagation());
    input.addEventListener('input', () => {
      input.value = '';
      warn.classList.remove('shake'); void warn.offsetWidth; warn.classList.add('shake');
      listen.textContent = 'Out loud, remember? I can’t read.';
      t.userData.nod = 0.6;
    });
    let k = 0;
    listenT = setInterval(() => {
      listen.textContent = LISTENING[k++ % LISTENING.length];
      listen.classList.remove('pop'); void listen.offsetWidth; listen.classList.add('pop');
      t.userData.nod = 0.8;
    }, 5200);
  }
  function done(i) {
    const r = roomInfo[i];
    say('Therapist', 'That was really brave. Same time next week? ♡', {
      person: rooms[i].therapist,
      body: `<div class="kcl-done">Session complete <b>·</b> ${esc(r.name)} <b>·</b> discomfort ${r.level}/10 survived</div>`,
      actions: [
        { label: 'Book another room', go: () => stand(i, () => { hush(); walk(route(-1), receptionist.position.clone().setY(0.95), () => { current = -1; checkIn(); }); }) },
        { label: 'Look around', ghost: true, go: () => stand(i, () => { hush(); hint('Drag to look · W A S D to walk · click people to talk'); }) },
      ],
    });
  }
  function stand(i, then) {
    const r = roomInfo[i];
    flyTo(r.view.clone(), r.focus, 1100, then);
  }

  /* ---- start ---- */
  el.querySelector('.kcl-start').addEventListener('click', () => {
    el.classList.add('kcl-started');
    ceilings.forEach((c) => { c.visible = true; });
    setTimeout(() => { head.visible = false; }, 900);
    flyTo(V(0, EYE, 8.85), receptionist.position.clone().setY(0.95), 2600, () => setTimeout(checkIn, 300), 3);
  });

  /* ---- looking, walking, clicking people ---- */
  let drag = null, moved = 0;
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; moved = 0; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY }; moved += Math.abs(dx) + Math.abs(dy);
    if (mode === 'walk' || mode === 'seated') { yaw += dx * 0.004; pitch = Math.max(-1.1, Math.min(1.1, pitch + dy * 0.004)); }
  });
  canvas.addEventListener('pointerup', (e) => {
    const wasDrag = moved > 6; drag = null;
    if (wasDrag || mode !== 'walk') return;
    const r = canvas.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, cam);
    const hit = ray.intersectObjects(scene.children, true).find((h) => h.object.isMesh);
    if (!hit || hit.distance > 7) return;
    const p = hit.object.userData.person;
    if (p === receptionist) checkIn();
    else if (p) { const i = rooms.findIndex((q) => q.therapist === p); if (i >= 0) greet(i); }
    else if (hit.object.userData.chairOf != null) sit(hit.object.userData.chairOf);
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  const keys = {};
  addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (mode === 'walk' && ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { keys[k] = true; e.preventDefault(); }
  });
  addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

  const resize = () => {
    const w = el.clientWidth, h = el.clientHeight;
    renderer.setSize(w, h, false); composer.setSize(w, h);
    bloom.resolution.set(w / 2, h / 2);
    cam.aspect = w / h; cam.fov = w / h < 1 ? 72 : 60; cam.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(el); resize();

  const $clock = el.querySelector('.kcl-clock');
  const tick = () => { $clock.textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(' ', ''); };
  tick(); setInterval(tick, 10000);

  let last = performance.now();
  (function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const t = now / 1000;
    if (anim) { const k = Math.min(1, (now - anim.t0) / anim.dur); anim.run(k); if (k >= 1) anim.done(); }
    else if (mode === 'intro') {
      const a = Math.sin(t * 0.12) * 0.3, r = 50;
      cam.position.set(OVER.look.x + Math.sin(a) * r, OVER.y, OVER.look.z + Math.cos(a) * r); cam.lookAt(OVER.look);
    } else if (mode === 'walk' || mode === 'seated') {
      if (mode === 'walk') {
        const fwd = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0);
        const str = (keys.d ? 1 : 0) - (keys.a ? 1 : 0);
        yaw += ((keys.arrowleft ? 1 : 0) - (keys.arrowright ? 1 : 0)) * dt * 1.8;
        if (fwd || str) {
          const sp = 2.6 * dt, sx = -Math.sin(yaw), sz = -Math.cos(yaw);
          const nx = pos.x + (sx * fwd - sz * str) * sp, nz = pos.z + (sz * fwd + sx * str) * sp;
          if (canStand(nx, pos.z)) pos.x = nx;
          if (canStand(pos.x, nz)) pos.z = nz;
          pos.y = EYE + Math.sin(now / 120) * 0.02;
          const here = roomInfo.find((q) => Math.sign(pos.x) === q.side && Math.abs(pos.z - q.zc) < 4 && Math.abs(pos.x) > CORR);
          current = here ? here.i : -1;
          // walked into your booked room yourself? the therapist says hi
          if (current >= 0 && current === booked && trail.children.length && pos.distanceTo(roomInfo[current].view) < 1.5) { trail.clear(); greet(current); }
        }
        cam.position.copy(pos);
      }
      cam.quaternion.copy(povQuat());
    }
    people.forEach((p) => {
      animatePerson(p, t, dt);
      const b = p.userData.bubble, wp = p.getWorldPosition(new THREE.Vector3());
      b.visible = mode === 'walk' && !dlg.classList.contains('on') && wp.distanceTo(cam.position) < 7;
      b.position.y = p.userData.bubbleY + Math.sin(t * 3) * 0.04;
    });
    trail.children.forEach((s) => s.scale.setScalar(0.16 + Math.abs(Math.sin(t * 3 + s.userData.ph)) * 0.14));
    disco.rotation.y += dt * 0.6;
    composer.render();
    requestAnimationFrame(loop);
  })(last);
}

function start() { document.querySelectorAll('.ks-clinic').forEach((el) => new Clinic(el)); }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
