/* Therapy chair simulator: a small walk-around game.
   Wander the clinic, open a door, press S to sit in that room's chair, and talk to the therapist.
   Put <div class="ks-clinic"></div> on a page (in a code block on its own). */

import * as THREE from 'https://esm.sh/three@0.170.0';
import { GLTFLoader } from 'https://esm.sh/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'https://esm.sh/three@0.170.0/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'https://esm.sh/three@0.170.0/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'https://esm.sh/three@0.170.0/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'https://esm.sh/three@0.170.0/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'https://esm.sh/three@0.170.0/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'https://esm.sh/three@0.170.0/examples/jsm/postprocessing/OutputPass.js';

/* ------------------------------------------------------------------
   EDIT HERE
------------------------------------------------------------------- */
const YELLOW = 0xece93a;
// h = real height (m), eye = your eye height when sitting in it, wall = the room's feature wall
const ROOMS = [
  { id: 'folding', name: 'The standard folding chair', level: 6, model: '../fart-full.glb', h: 0.86, eye: 1.15, wall: 0xe8cfb6 },
  { id: 'beach',   name: 'The beach chair',            level: 5, model: '../beach-full.glb', h: 0.72, eye: 0.62, wall: 0xd5dfe2 },
  { id: 'cafe',    name: 'The fancy café chair',       level: 6, model: '../cafe-full.glb',  h: 1.0,  eye: 1.3,  wall: 0xebd8be, scene: 'cafe' },
  { id: 'spiky',   name: 'The spiky chair',            level: 9, model: '../spiky-full.glb', h: 1.45, eye: 1.2,  wall: 0xcfc3c6 },
  { id: 'wooden',  name: 'The wavy wooden art chair',  level: 7, model: '../wooden-full.glb', h: 0.95, eye: 1.15, wall: 0xe3d0ae },
  { id: 'cuck',    name: 'The cuck chair',             level: 8, model: '../cuck-full.glb',  h: 1.05, eye: 1.15, wall: 0xd9c6c0, scene: 'bed' },
];
// what the therapist says when you walk in (before you sit)
const GREET = {
  folding: 'Hi. Take a seat.',
  beach: 'Hi. Grab the chair, it’s a nice one.',
  cafe: 'Hi. Have a seat.',
  spiky: 'Hi. Please, sit.',
  wooden: 'Hi. Sit. If you can.',
  cuck: '…',
};
// their first line once you're sitting
const OPEN = {
  folding: 'So. What brings you in?',
  beach: 'Comfy? Good. So, what brings you in?',
  cafe: 'Oh, I’ll take the stool. You’re fine up there. So, what brings you in?',
  spiky: 'Make yourself comfortable. What brings you in?',
  wooden: 'Take your time. Get comfortable. What brings you in?',
  cuck: '…',
};
// when you mention the chair, or it hurts
const CHAIR_TALK = {
  folding: ['That’s just the folding chair. Everyone says that.', 'We had a budget.', 'Shift around if you need to.', 'It’s meant to be temporary. Like a lot of things.'],
  beach: ['You picked that one.', 'Can you see me from down there?', 'Try to relax into it. Not that far.', 'It’s supposed to feel like a holiday.'],
  cafe: ['This stool is actually really comfortable.', 'The table’s fine. People sit on tables.', 'I can see you’re uncomfortable. I’m not, but I can see it.'],
  spiky: ['Try not to move.', 'That’s a lot of blood. Anyway.', 'It’s supposed to be a bit confronting.', 'Do you want a towel? We don’t have towels.'],
  wooden: ['It’s a design piece. It’s not really for sitting.', 'The floor’s more honest anyway.', 'Somebody won an award for that chair.'],
  cuck: [],
};
// every few replies, the room gets a word in
const FLAVOUR = {
  folding: ['You keep shifting around.', 'Do you want a cushion? …We don’t have cushions.'],
  beach: ['Are you still stuck?', 'You’ve sunk a bit lower.'],
  cafe: ['You’re very high up.', 'Comfortable?'],
  spiky: ['You’re looking a bit pale.', 'You’re bleeding on the carpet.'],
  wooden: ['Do you want to try the chair again?', 'Comfortable down there?'],
  cuck: [],
};
// how long you last in each chair, and what happens when you don't get up in time
// secs = until you give out · alert = the flashing words · end = what the replay shows · lines = the therapist during the replay
const ENDURE = {
  folding: { secs: 24, label: 'butt', alert: ['butt hurts', 'stand up'], out: 'nope. NOPE.', end: 'roll', lines: ['Hm.', 'Same time next week.'], over: ['session over', 'your butt gave out.'] },
  wooden:  { secs: 18, label: 'comfort', alert: ['can’t get comfy', 'stand up'], end: 'art', lines: ['It’s not a chair.', 'It’s a piece.', 'Please don’t sit on it.'], over: ['now showing', 'the chair has been promoted to art.'] },
  beach:   { secs: 22, label: 'circulation', alert: ['limbs stuck', 'wriggle out'], end: 'stuck', lines: ['Do you need a hand?', 'Anyway.'], over: ['session over', 'you became one with the beach chair.'] },
  spiky:   { secs: 15, label: 'health', alert: ['bleeding', 'stand up'], out: 'i need… air…', end: 'bleed', lines: ['…', 'I’ll get a towel. We don’t have towels.'], over: ['session over', 'you sat with a little too much discomfort.'] },
  cafe:    { secs: 22, label: 'dignity', alert: ['on a table', 'get down'], out: 'i need to get down.', end: 'roll', lines: ['You could’ve had the stool.', 'Mm.'], over: ['session over', 'you fell off the table.'] },
  cuck:    { secs: 20, label: 'composure', alert: ['too awkward', 'leave'], out: 'i can’t do this.', end: 'curl', lines: ['…', '…'], over: ['session over', 'you couldn’t take the silence.'] },
};
// the cuck-room therapist never answers
const AWKWARD = ['…'];
// how they answer what you type: first rule that matches wins. {1} = your words turned around, {w} = the word that matched
const RULES = [
  [/^(?:hi|hello|hey|yo|hiya)\b[\s!.,]*(?:there)?[\s!.]*$/, ['Hi. What’s on your mind?', 'Hello. So, what brings you in?']],
  [/\bi feel (.+)/, ['When did you start feeling {1}?', 'Where do you feel that in your body?', 'Feeling {1}. That’s allowed in here.']],
  [/\bi(?:'m| am|m) (?:so |really |just |kind of |kinda |a bit )?(.+)/, ['How long have you been {1}?', 'Why do you think you’re {1}?', '{1}. Okay. Say more about that.']],
  [/\bi (?:want|need|wish) (.+)/, ['What would it mean if you got {1}?', 'What’s stopping you?', 'Why now?']],
  [/\bi can(?:'t|not|t) (.+)/, ['What happens if you try to {1}?', 'Who told you that you can’t {1}?']],
  [/\b(?:i think|i guess|maybe) (.+)/, ['You think {1}. Do you believe it?', 'And if you’re right?']],
  [/\b(mum|mom|mother|dad|father|parents?|family|sister|brother|grandma|grandad)\b/, ['Tell me more about your {w}.', 'How do you and your {w} get on?', 'Does your {w} know you feel this way?']],
  [/\b(boyfriend|girlfriend|partner|ex|husband|wife|crush|dating|relationship|situationship|breakup|broke up)\b/, ['How long has that been going on?', 'What do you want from them?', 'And what do you want for you?']],
  [/\b(friends?|people|everyone|nobody|no one)\b/, ['Who do you actually talk to?', 'Does anyone know how you’re doing?']],
  [/\b(work|job|boss|uni|university|school|college|exams?|deadlines?|career|internship|portfolio|client)\b/, ['How much of your week does the {w} take up?', 'Is it the {w}, or how you feel about it?', 'What would “enough” look like?']],
  [/\b(tired|sleep|exhausted|insomnia|burnt out|burned out|burnout)\b/, ['How are you sleeping?', 'When did you last properly rest?']],
  [/\b(anxious|anxiety|stress(?:ed)?|panic|nervous|worried|worry|overthink\w*|scared|afraid)\b/, ['What’s the worst that could happen?', 'Where does the worry sit in your body?', 'Breathe in for four. Out for four. Okay. Go on.']],
  [/\b(sad|depressed|down|crying|cry|lonely|alone|empty|numb)\b/, ['That sounds heavy.', 'How long have you felt like that?', 'Thank you for saying it out loud. Well. Typing it.']],
  [/\b(angry|mad|annoyed|pissed|hate|furious|irritated)\b/, ['What’s underneath the anger?', 'Who are you really angry at?']],
  [/\b(money|rent|broke|bills|pay|paid|debt)\b/, ['Money stuff is real stuff. How bad is it?', 'Does it keep you up at night?']],
  [/\b(chair|seat|sit|sitting|uncomfortable|comfy|comfortable|hurts?|pain|butt|back|ow+|ouch|stuck|bleeding|blood)\b/, 'CHAIR'],
  [/\b(thanks|thank you|ty|cheers)\b/, ['That’s what I’m here for.', 'Thank the chair.']],
  [/\bsorry\b/, ['You don’t need to apologise in here.']],
  [/\b(lol|lmao|haha\w*|funny)\b/, ['You laugh a lot when things are hard.', 'Is it funny?']],
  [/^(?:yes|yeah|yep|ya|yea|sure)\b/, ['Okay. And?', 'Go on.']],
  [/^(?:no|nope|nah)\b/, ['Why not?', 'Okay. Why not?']],
  [/\b(fine|ok|okay|good|nothing|idk|dunno)\b/, ['“{w}.” Okay. We’ll come back to that.', 'Mm. That’s what people say when it isn’t.', 'Take your time.']],
  [/\?\s*$/, ['What do you think?', 'Why do you ask?', 'I’m more interested in what you think.']],
];
const FALLBACK = ['Mm-hm. Go on.', 'And how did that make you feel?', 'Say more about that.', 'Continue.', 'Interesting. Why do you think that is?', 'Right.', 'How long has that been going on?', 'And what do you want to do about it?'];
// if someone types something that sounds like real crisis, drop the bit (every therapist, even the silent one)
const CRISIS = /\b(kill(?:ing)? myself|suicid\w*|want to die|wanna die|end it all|end my life|self[- ]?harm\w*|hurt(?:ing)? myself|don'?t want to (?:be here|live|exist))\b/;
const CRISIS_LINE = 'Stepping out of the bit for a second. If you really feel like this, please talk to a real person today. UK: Samaritans, 116 123. US: call or text 988. Anywhere else: your local emergency number. You matter more than this chair.';
const REFLECT = { i: 'you', me: 'you', my: 'your', mine: 'yours', am: 'are', myself: 'yourself', "i'm": "you're", im: "you're", "i've": "you've", ive: "you've", "i'll": "you'll", "i'd": "you'd", you: 'me', your: 'my', yours: 'mine', "you're": "I'm", yourself: 'myself' };
const reflect = (s) => s.replace(/[.!?,;:]+.*$/, '').trim().split(/\s+/).slice(0, 8).map((w) => REFLECT[w] ?? w).join(' ').trim();
function replyTo(text, id, used) {
  const low = text.toLowerCase().replace(/[’‘]/g, "'").trim();
  for (const [re, list0] of RULES) {
    const m = low.match(re); if (!m) continue;
    const list = list0 === 'CHAIR' ? CHAIR_TALK[id] : list0;
    const fresh = list.filter((x) => !used.has(x)); if (!fresh.length) continue;
    const pick = fresh[Math.floor(Math.random() * fresh.length)];
    let out = pick;
    if (out.includes('{1}')) { const c = reflect(m[1] || ''); if (!c) continue; out = out.replace('{1}', c); }
    out = out.replace('{w}', m[1] || m[0]);
    used.add(pick);
    return out.charAt(0).toUpperCase() + out.slice(1);
  }
  let fresh = FALLBACK.filter((x) => !used.has(x));
  if (!fresh.length) { FALLBACK.forEach((x) => used.delete(x)); fresh = FALLBACK; }
  const pick = fresh[Math.floor(Math.random() * fresh.length)]; used.add(pick); return pick;
}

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
  return { ...r, i, side, zc, cx, doorZ, view: V(side * (CORR + 1.5), EYE, doorZ - 0.2), focus: V(cx + side * 0.4, 0.8, zc - 1.0) };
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
const plaster = canvasTex(256, 256, (g, W, H) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
  for (let k = 0; k < 5000; k++) { g.fillStyle = `rgba(${rnd() > .5 ? '255,255,255' : '90,70,50'},${rnd() * .05})`; g.fillRect(rnd() * W, rnd() * H, 2, 2); }
  const top = g.createLinearGradient(0, 0, 0, H * 0.35); top.addColorStop(0, 'rgba(70,50,35,.28)'); top.addColorStop(1, 'rgba(70,50,35,0)'); g.fillStyle = top; g.fillRect(0, 0, W, H * 0.35);
  const bot = g.createLinearGradient(0, H, 0, H * 0.86); bot.addColorStop(0, 'rgba(60,40,25,.3)'); bot.addColorStop(1, 'rgba(60,40,25,0)'); g.fillStyle = bot; g.fillRect(0, H * 0.86, W, H * 0.14);
  [[0, 1], [W, -1]].forEach(([x0, d]) => { const sd = g.createLinearGradient(x0, 0, x0 + d * W * 0.12, 0); sd.addColorStop(0, 'rgba(70,50,35,.16)'); sd.addColorStop(1, 'rgba(70,50,35,0)'); g.fillStyle = sd; g.fillRect(d > 0 ? 0 : W * 0.88, 0, W * 0.12, H); });
});
const wallMat = (color) => new THREE.MeshStandardMaterial({ map: plaster, color, roughness: 0.92 });
const MAT = {
  floor: new THREE.MeshStandardMaterial({ map: concrete, roughness: 0.7 }),
  corridor: flat(0x161616, 0.85),
  wall: wallMat(0xece2d2),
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

/* ---------- early-2000s CG look: small painted textures, a bit of grain, nearest-neighbour so they go pixelly up close ---------- */
const css = (c) => (typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c);
const shade = (c, f) => { const k = new THREE.Color(css(c)).convertLinearToSRGB(); k.r = Math.min(1, k.r * f); k.g = Math.min(1, k.g * f); k.b = Math.min(1, k.b * f); return '#' + k.convertSRGBToLinear().getHexString(); };
function pixTex(w, h, draw, grain = 12) {
  const t = canvasTex(w, h, (g, cw, ch) => {
    draw(g, cw, ch);
    const im = g.getImageData(0, 0, cw, ch), d = im.data;
    for (let k = 0; k < d.length; k += 4) { const n = (rnd() - 0.5) * grain; d[k] += n; d[k + 1] += n; d[k + 2] += n; }
    g.putImageData(im, 0, 0);
  });
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.anisotropy = 1;
  return t;
}
const sideways = (g, W, fn) => { fn(0); fn(W); };              // the front of a cylinder sits on both edges of its texture

// the whole head is one texture wrapped round a sphere: face at the front (x = 64), hair everywhere else
function headTex(o) {
  return pixTex(256, 128, (g, W, H) => {
    const skin = css(o.skin), hair = css(o.hair), hair2 = css(o.hair2 || o.hair);
    const fd = (x) => { const d = Math.abs(x - 64); return Math.min(d, 256 - d); };     // 0 = middle of the face, 128 = back of the head
    g.fillStyle = skin; g.fillRect(0, 0, W, H);
    for (let x = 0; x < W; x++) { g.fillStyle = `rgba(60,25,10,${Math.min(0.32, Math.max(0, (fd(x) - 14) / 80) * 0.32)})`; g.fillRect(x, 0, 1, H); }
    const jaw = g.createLinearGradient(0, 92, 0, 128); jaw.addColorStop(0, 'rgba(60,25,10,0)'); jaw.addColorStop(1, 'rgba(60,25,10,.4)'); g.fillStyle = jaw; g.fillRect(0, 92, W, 36);
    g.fillStyle = 'rgba(205,95,80,.14)'; g.fillRect(44, 68, 10, 9); g.fillRect(74, 68, 10, 9);          // cheeks
    g.fillStyle = 'rgba(255,245,230,.18)'; g.fillRect(56, 40, 16, 10);                                   // forehead shine
    // stubble / beard / moustache
    if (o.stubble || o.beard) for (let k = 0; k < (o.beard ? 900 : 380); k++) { const x = 40 + rnd() * 48, y = 76 + rnd() * 30; if (fd(x) < 26) { g.fillStyle = `rgba(40,25,15,${o.beard ? 0.5 : 0.22})`; g.fillRect(x, y, 1, 1); } }
    // face
    if (o.wince) {
      g.strokeStyle = 'rgba(30,15,10,.9)'; g.lineWidth = 2; g.beginPath();
      g.moveTo(46, 52); g.lineTo(56, 56); g.moveTo(82, 52); g.lineTo(72, 56);
      g.moveTo(47, 58); g.lineTo(55, 61); g.lineTo(47, 63); g.moveTo(81, 58); g.lineTo(73, 61); g.lineTo(81, 63); g.stroke();
      g.fillStyle = '#3a1712'; g.fillRect(55, 82, 18, 6); g.fillStyle = '#efe9e2'; g.fillRect(56, 83, 16, 2);
    } else {
      g.fillStyle = shade(hair, 0.75);
      if (o.glare) { g.strokeStyle = shade(hair, 0.6); g.lineWidth = 3; g.beginPath(); g.moveTo(45, 51); g.lineTo(57, 56); g.moveTo(83, 51); g.lineTo(71, 56); g.stroke(); }   // brows down: a glare
      else { g.fillRect(46, 53, 11, 2); g.fillRect(71, 53, 11, 2); }            // brows
      [47, 73].forEach((ex) => {
        g.fillStyle = '#efe9e2'; g.fillRect(ex, 58, 8, 3);
        g.fillStyle = css(o.eyes || '#4a3020'); g.fillRect(ex + 2, 58, 4, 3);
        g.fillStyle = '#0e0b0a'; g.fillRect(ex + 3, 59, 2, 1);
        g.fillStyle = 'rgba(30,14,8,.8)'; g.fillRect(ex - 1, 57, 10, 1);
        g.fillStyle = 'rgba(70,35,25,.28)'; g.fillRect(ex, 61, 8, 2);
      });
      if (o.glare) { g.fillStyle = 'rgba(40,18,10,.92)'; g.fillRect(46, 56, 10, 2); g.fillRect(72, 56, 10, 2); }                       // heavy lids, narrowed eyes
      g.fillStyle = css(o.lips || '#a8665a'); g.fillRect(57, 83, 14, 3);
      if (o.glare) { g.fillStyle = 'rgba(50,18,12,.75)'; g.fillRect(55, 85, 3, 2); g.fillRect(70, 85, 3, 2); }                      // mouth turned down
      g.fillStyle = 'rgba(50,18,12,.65)'; g.fillRect(57, 84, 14, 1);
    }
    g.fillStyle = 'rgba(80,38,20,.32)'; g.fillRect(66, 59, 2, 15); g.fillStyle = 'rgba(255,240,225,.28)'; g.fillRect(62, 61, 2, 11);   // nose
    g.fillStyle = 'rgba(60,25,15,.6)'; g.fillRect(60, 75, 2, 1); g.fillRect(66, 75, 2, 1);
    if (o.moustache) { g.fillStyle = shade(hair, 0.85); g.fillRect(53, 78, 22, 4); g.fillRect(52, 81, 4, 3); g.fillRect(72, 81, 4, 3); }
    // hair
    const fringe = o.bangs ? 51 : o.bald ? 30 : 37, back = o.long ? 128 : o.bun ? 92 : 86;
    for (let x = 0; x < W; x++) {
      const f = fd(x);
      const hb = f < 20 ? fringe + (o.bangs ? (x % 3) : f * 0.15) : f < 40 ? fringe + (62 - fringe) * (f - 20) / 20 : f < 60 ? 62 + (back - 62) * (f - 40) / 20 : back;
      const col = ((x - 64 + 256) % 256) < 128 ? hair2 : hair;
      g.fillStyle = col; g.fillRect(x, 0, 1, hb);
      for (let y = 0; y < hb; y += 2) if (rnd() < 0.4) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '0,0,0'},${o.bald && y < 24 ? 0.3 : 0.13})`; g.fillRect(x, y, 1, 2 + rnd() * 5); }
    }
  });
}
// clothes: plain fabric with folds, and a few details on the front
function clothTex(o) {
  return pixTex(64, 64, (g, W, H) => {
    const c = css(o.top); g.fillStyle = c; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 10; k++) { g.fillStyle = `rgba(0,0,0,${0.05 + rnd() * 0.09})`; g.fillRect(rnd() * W, 0, 1 + rnd() * 4, H); }
    for (let k = 0; k < 6; k++) { g.fillStyle = `rgba(255,255,255,${0.03 + rnd() * 0.05})`; g.fillRect(rnd() * W, 0, 1 + rnd() * 3, H); }
    const kind = o.shirt;
    if (kind === 'shirt') sideways(g, W, (x) => { g.fillStyle = shade(c, 0.6); g.beginPath(); g.moveTo(x - 11, 0); g.lineTo(x, 12); g.lineTo(x + 11, 0); g.fill(); g.fillStyle = shade(c, 1.25); g.fillRect(x - 1, 10, 2, H); g.fillStyle = '#e8e2da'; for (let y = 16; y < H; y += 11) g.fillRect(x - 1, y, 2, 2); });
    if (kind === 'suit') sideways(g, W, (x) => { g.fillStyle = '#efece6'; g.beginPath(); g.moveTo(x - 9, 0); g.lineTo(x, 28); g.lineTo(x + 9, 0); g.fill(); g.fillStyle = shade(c, 0.7); g.fillRect(x - 14, 0, 5, 32); g.fillRect(x + 9, 0, 5, 32); g.fillStyle = '#1a1a1a'; g.fillRect(x - 1, 38, 2, 2); g.fillRect(x - 1, 50, 2, 2); });
    if (kind === 'tee') sideways(g, W, (x) => { g.fillStyle = shade(c, 0.65); g.beginPath(); g.arc(x, -4, 10, 0, Math.PI); g.fill(); });
    if (kind === 'turtleneck') for (let y = 0; y < 12; y += 2) { g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(0, y, W, 1); }
    if (kind === 'leather') {
      for (let k = 0; k < 14; k++) { g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(rnd() * W, rnd() * H, 1, 6 + rnd() * 14); }
      sideways(g, W, (x) => { g.fillStyle = '#b8b8b8'; g.fillRect(x - 6, 0, 1, H); g.fillStyle = '#2a2a2a'; g.fillRect(x - 14, 0, 6, 20); g.fillRect(x + 8, 0, 6, 20); g.fillStyle = '#ccc'; [10, 22, 34].forEach((y) => g.fillRect(x + 12, y, 2, 2)); });
    }
  });
}
function plainTex(color, grain = 16) {
  return pixTex(32, 32, (g, W, H) => { g.fillStyle = css(color); g.fillRect(0, 0, W, H); for (let k = 0; k < 6; k++) { g.fillStyle = `rgba(0,0,0,${0.05 + rnd() * 0.08})`; g.fillRect(rnd() * W, 0, 1 + rnd() * 3, H); } }, grain);
}
function headGeo() {
  const hg = new THREE.SphereGeometry(1, 12, 9), pa = hg.attributes.position;
  for (let k = 0; k < pa.count; k++) {
    let x = pa.getX(k), y = pa.getY(k), z = pa.getZ(k);
    if (y < -0.15) x *= 1 - (-0.15 - y) * 0.4;           // narrower jaw
    if (z > 0.35 && y > -0.55 && y < 0.55) z *= 0.92;     // flatter face
    if (y < -0.35 && z > 0.2) z *= 1.06;                  // chin forward
    pa.setXYZ(k, x * 0.1, y * 0.125, z * 0.112);
  }
  hg.computeVertexNormals(); return hg;
}

/* ---------- people: low-poly, smooth-shaded, painted faces (late-90s CD-ROM style) ---------- */
function person(o) {
  const p = new THREE.Group();
  const M = (map, rough = 0.75) => new THREE.MeshStandardMaterial({ map, roughness: rough });
  const skin = M(plainTex(o.skin, 8), 0.65), topM = M(clothTex(o), o.shirt === 'leather' ? 0.35 : 0.85), legsM = M(plainTex(o.legs)), shoeM = new THREE.MeshStandardMaterial({ color: css(o.shoes || '#2a1e16'), roughness: 0.4 });
  const sleeveM = M(plainTex(o.top), o.shirt === 'leather' ? 0.35 : 0.85);
  const seat = o.seat, hip = seat != null ? seat + 0.06 : 0.92;
  const body = new THREE.Group(); body.position.y = hip; p.add(body);
  const C = (rt, rb, h, mat, x, y, z, seg = 9) => { const m = cyl(rt, rb, h, mat, x, y, z, seg); return m; };
  // torso, hips, neck
  const torso = C(0.19, 0.155, 0.58, topM, 0, 0.3, 0, 10); torso.scale.z = 0.62; body.add(torso);
  const hips = C(0.158, 0.15, 0.16, legsM, 0, 0.0, 0, 10); hips.scale.z = 0.72; body.add(hips);
  body.add(C(0.05, 0.056, 0.1, o.shirt === 'turtleneck' ? topM : skin, 0, 0.62, 0, 8));
  // head
  const head = new THREE.Group(); head.position.y = 0.8; head.scale.setScalar(1.22); body.add(head);
  const skull = new THREE.Mesh(headGeo(), M(headTex(o), 0.7)); head.add(skull);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.05, 4), skin); nose.rotation.x = Math.PI / 2 + 0.25; nose.position.set(0, -0.018, 0.112); head.add(nose);
  [-1, 1].forEach((s) => head.add(box(0.018, 0.05, 0.034, skin, s * 0.1, 0.0, -0.005)));
  if (o.long) { const hm = M(plainTex(o.hair, 22)); const lh = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.135, 0.34, 10, 1, true, Math.PI * 0.32, Math.PI * 1.36), hm); lh.material.side = THREE.DoubleSide; lh.position.set(0, -0.1, -0.01); head.add(lh); }
  if (o.bun) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), M(plainTex(o.hair, 22))); b.position.set(0, 0.03, -0.125); head.add(b); }
  if (o.headset) { const hm = MAT.black; head.add(box(0.19, 0.012, 0.03, hm, 0, 0.128, 0)); [-1, 1].forEach((k) => head.add(box(0.016, 0.05, 0.045, hm, k * 0.105, 0.0, 0))); const mic = box(0.008, 0.008, 0.09, hm, 0.075, -0.045, 0.06); mic.rotation.y = -0.7; head.add(mic); }
  if (o.beanie) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.108, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.52), new THREE.MeshStandardMaterial({ map: plainTex(o.beanie, 20), roughness: 1 })); b.position.y = 0.012; b.scale.set(1.05, 1.18, 1.08); head.add(b); }
  if (o.glasses) { const fr = new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 0.4 }); [-1, 1].forEach((s) => { const r = new THREE.Mesh(new THREE.TorusGeometry(0.023, 0.004, 4, 10), fr); r.position.set(s * 0.036, 0.022, 0.11); head.add(r); }); head.add(box(0.026, 0.005, 0.005, fr, 0, 0.026, 0.112)); }
  // arms: shoulder → elbow → hand
  const arm = (s) => {
    const pv = new THREE.Group(); pv.position.set(s * 0.215, 0.53, 0); body.add(pv);
    pv.add(new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 6), sleeveM));
    pv.add(C(0.052, 0.045, 0.3, sleeveM, 0, -0.15, 0, 8));
    const el = new THREE.Group(); el.position.y = -0.3; pv.add(el);
    el.add(C(0.043, 0.034, 0.27, o.short ? skin : sleeveM, 0, -0.135, 0, 8));
    const hand = new THREE.Group(); hand.position.y = -0.28; el.add(hand);
    hand.add(box(0.034, 0.085, 0.07, skin, 0, -0.035, 0), box(0.028, 0.065, 0.064, skin, 0, -0.1, 0.002), box(0.022, 0.045, 0.02, skin, 0, -0.04, s * 0 + 0.045));
    pv.rotation.z = s * 0.06;
    return { pv, el };
  };
  const L = arm(-1), R = arm(1);
  // legs: hip → knee → foot
  const leg = (s) => {
    const pv = new THREE.Group(); pv.position.set(s * 0.085, 0, 0); body.add(pv);
    pv.add(C(0.078, 0.06, 0.45, legsM, 0, -0.225, 0, 8));
    const kn = new THREE.Group(); kn.position.y = -0.45; pv.add(kn);
    kn.add(C(0.058, 0.046, 0.42, legsM, 0, -0.21, 0, 8));
    kn.add(box(0.1, 0.075, 0.26, shoeM, 0, -0.43, 0.05));
    return { pv, kn };
  };
  const LL = leg(-1), LR = leg(1);
  if (seat != null) {
    [LL, LR].forEach((l) => { l.pv.rotation.x = -Math.PI / 2; l.kn.rotation.x = Math.PI / 2 - (hip < 0.5 ? Math.acos(Math.min(1, hip / 0.5)) : 0); });
    // hands resting on the knees, or holding a notebook
    [L, R].forEach((a) => { a.pv.rotation.x = -0.3; a.el.rotation.x = o.notebook ? -1.25 : o.phone || o.typing ? -1.3 : -0.95; });
    if (o.phone) {                       // hunched over a phone
      [L, R].forEach((a, k) => { a.pv.rotation.z = (k ? -1 : 1) * 0.22; a.el.rotation.z = (k ? 1 : -1) * 0.35; });
      const ph = new THREE.Group(); ph.add(box(0.07, 0.012, 0.14, MAT.black)); const sc = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.125), new THREE.MeshBasicMaterial({ color: 0xbfd6ff })); sc.rotation.x = -Math.PI / 2; sc.position.y = 0.007; ph.add(sc);
      ph.position.set(0, 0.2, 0.36); ph.rotation.x = -0.9; body.add(ph);
    }
    if (o.notebook) { body.add(box(0.2, 0.018, 0.27, MAT.white, 0, 0.1, 0.33)); body.add(box(0.2, 0.004, 0.27, flat(0x1a3a6a, 0.6), 0, 0.111, 0.33)); }
  }
  if (!o.noShadow) p.add(shadowBlob(0.8, 0.8, 0.22));
  p.userData = { body, head, armL: L.pv, armR: R.pv, elbowL: L.el, elbowR: R.el, legL: LL, legR: LR, baseArm: R.pv.rotation.x, headDown: o.phone ? 0.42 : o.down || 0, wave: 0, talk: 0, nod: 0, phase: rnd() * 6, still: false };
  return p;
}
function animatePerson(p, t, dt) {
  const u = p.userData;
  u.wave = Math.max(0, u.wave - dt); u.talk = Math.max(0, u.talk - dt); u.nod = Math.max(0, u.nod - dt);
  if (u.still) { u.head.rotation.set(0, 0, 0); u.body.scale.y = 1; return; }      // the cuck-room therapist does not move. at all.
  u.body.scale.y = 1 + Math.sin(t * 2 + u.phase) * 0.004;
  if (u.wave > 0) { u.armR.rotation.z = 2.5 + Math.sin(t * 10) * 0.3; u.armR.rotation.x = 0; }
  else { u.armR.rotation.z += (0.06 - u.armR.rotation.z) * Math.min(1, dt * 6); u.armR.rotation.x += (u.baseArm - u.armR.rotation.x) * Math.min(1, dt * 6); }
  u.head.rotation.x = (u.headDown || 0) + (u.nod > 0 ? Math.sin(u.nod * 11) * 0.14 : u.talk > 0 ? Math.sin(t * 8) * 0.03 : 0);
  u.head.rotation.y = Math.sin(t * 0.4 + u.phase) * 0.05;
}

/* ---------- set dressing, in the same CD-ROM style ---------- */
const zigzag = pixTex(64, 32, (g, W, H) => {
  g.fillStyle = '#f1efe6'; g.fillRect(0, 0, W, H); g.strokeStyle = '#3d7a5c'; g.lineWidth = 2;
  for (let y = 4; y < H; y += 7) { g.beginPath(); for (let x = 0; x <= W; x += 8) g.lineTo(x, y + (x / 8 % 2 ? 4 : 0)); g.stroke(); }
});
const woodFloor = pixTex(256, 256, (g, W, H) => {
  for (let k = 0; k < 8; k++) { g.fillStyle = ['#c99a62', '#c4935a', '#cfa36c', '#c08e57'][k % 4]; g.fillRect(0, k * 32, W, 32); g.fillStyle = 'rgba(60,30,10,.25)'; g.fillRect(0, k * 32, W, 1); g.fillRect((k * 97) % W, k * 32, 1, 32); }
  for (let k = 0; k < 400; k++) { g.fillStyle = `rgba(90,50,20,${rnd() * 0.12})`; g.fillRect(rnd() * W, rnd() * H, 6 + rnd() * 30, 1); }
}, 8);
woodFloor.wrapS = woodFloor.wrapT = THREE.RepeatWrapping; woodFloor.repeat.set(4, 4);
const pineTex = pixTex(64, 64, (g, W, H) => { g.fillStyle = '#d9a75e'; g.fillRect(0, 0, W, H); for (let k = 0; k < 30; k++) { g.fillStyle = `rgba(150,80,25,${0.1 + rnd() * 0.15})`; g.fillRect(0, rnd() * H, W, 1); } }, 8);
const skyTex = canvasTex(512, 288, (g, W, H) => {
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#3f72d6'); gr.addColorStop(1, '#b9cff2'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,255,255,.5)'; [[380, 40, 70], [450, 70, 40], [300, 25, 30]].forEach(([x, y, w]) => { g.beginPath(); g.ellipse(x, y, w, 8, 0, 0, Math.PI * 2); g.fill(); });
  // a curved, banded late-modernist building off to the left
  for (let k = 0; k < 7; k++) {
    const y = 40 + k * 36;
    const band = (y0, h, fill) => { g.fillStyle = fill; g.beginPath(); g.moveTo(-10, y0); g.quadraticCurveTo(160, y0 + 30, 290, y0 + 4); g.lineTo(290, y0 + 4 + h); g.quadraticCurveTo(160, y0 + 30 + h, -10, y0 + h); g.closePath(); g.fill(); };
    band(y, 17, '#ece4d4');
    const gl = g.createLinearGradient(0, y + 17, 290, y + 17); gl.addColorStop(0, '#7fa2d9'); gl.addColorStop(0.6, '#d6e4f6'); gl.addColorStop(1, '#8fb0e0');
    band(y + 17, 19, gl);
  }
  g.fillStyle = 'rgba(80,90,110,.25)'; for (let x = 10; x < 290; x += 22) g.fillRect(x, 40, 1, 250);
  g.fillStyle = '#b07a48'; g.fillRect(0, H - 20, W, 20);                                     // the balcony rail below the window
});
function armchair() {                    // pine frame, aubergine cushions
  const g = new THREE.Group(), pine = MAT.pine, cush = MAT.cushion;
  [-0.34, 0.34].forEach((x) => g.add(box(0.06, 0.62, 0.06, pine, x, 0.31, 0.28), box(0.06, 0.84, 0.06, pine, x, 0.42, -0.3), box(0.08, 0.05, 0.72, pine, x, 0.64, 0)));
  g.add(box(0.66, 0.05, 0.05, pine, 0, 0.22, 0.28), box(0.66, 0.05, 0.05, pine, 0, 0.22, -0.3), box(0.66, 0.06, 0.05, pine, 0, 0.82, -0.3));
  g.add(box(0.6, 0.15, 0.6, cush, 0, 0.36, 0), box(0.6, 0.5, 0.13, cush, 0, 0.66, -0.25));
  return g;
}
function succulent(s = 1) {
  const g = new THREE.Group();
  g.add(cyl(0.07, 0.055, 0.11, MAT.zig, 0, 0.055, 0, 12));
  for (let k = 0; k < 12; k++) {
    const a = k * 2.4, r = k < 6 ? 0.03 : 0.012, lf = new THREE.Mesh(new THREE.ConeGeometry(0.02, k < 6 ? 0.1 : 0.08, 4), MAT.succ);
    lf.position.set(Math.cos(a) * r, 0.14, Math.sin(a) * r); lf.rotation.set(Math.sin(a) * (k < 6 ? 0.7 : 0.3), 0, -Math.cos(a) * (k < 6 ? 0.7 : 0.3)); g.add(lf);
  }
  g.scale.setScalar(s); return g;
}
function coffeeTable() {                 // pine table with a moka pot, coffee, a corded phone and a succulent
  const g = new THREE.Group();
  g.add(box(0.9, 0.045, 0.55, MAT.pine, 0, 0.46, 0));
  [[-0.4, -0.23], [0.4, -0.23], [-0.4, 0.23], [0.4, 0.23]].forEach(([x, z]) => g.add(box(0.045, 0.44, 0.045, MAT.pine, x, 0.22, z)));
  const moka = new THREE.Group();
  moka.add(cyl(0.085, 0.085, 0.012, MAT.cork, 0, 0.006, 0, 16), cyl(0.045, 0.055, 0.09, MAT.alu, 0, 0.057, 0, 8), cyl(0.052, 0.04, 0.02, MAT.alu, 0, 0.11, 0, 8),
           cyl(0.038, 0.05, 0.08, MAT.alu, 0, 0.16, 0, 8), cyl(0.04, 0.038, 0.01, MAT.alu, 0, 0.205, 0, 8), cyl(0.011, 0.011, 0.025, MAT.black, 0, 0.22, 0, 6), box(0.014, 0.07, 0.03, MAT.black, 0.065, 0.15, 0));
  moka.position.set(-0.27, 0.483, -0.06); g.add(moka);
  g.add(cyl(0.07, 0.07, 0.008, MAT.china, 0.22, 0.487, 0.12, 20), cyl(0.043, 0.032, 0.062, MAT.china, 0.22, 0.522, 0.12, 16), cyl(0.039, 0.039, 0.004, MAT.coffee, 0.22, 0.55, 0.12, 16));
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.005, 5, 10, Math.PI * 1.2), MAT.china); handle.position.set(0.267, 0.525, 0.12); handle.rotation.z = -Math.PI / 2 - 0.3; g.add(handle);
  g.add(box(0.17, 0.045, 0.21, MAT.black, 0.03, 0.505, -0.1), box(0.05, 0.035, 0.2, MAT.black, -0.06, 0.545, -0.1));
  for (let k = 0; k < 7; k++) { const c = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0035, 4, 8), MAT.black); c.position.set(0.1 + k * 0.022, 0.49, -0.02 + Math.sin(k) * 0.02); c.rotation.y = Math.PI / 2; g.add(c); }
  const s = succulent(0.85); s.position.set(-0.34, 0.483, 0.16); g.add(s);
  return g;
}
function windowWall() {                  // a window onto a sunny modernist balcony, with vertical blinds
  const g = new THREE.Group(), W = 3.4, H = 1.85, y0 = 0.85;
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: skyTex, toneMapped: false })); sky.position.set(0, y0 + H / 2, 0.01); g.add(sky);
  g.add(box(W + 0.14, 0.06, 0.14, MAT.white, 0, y0 - 0.03, 0.06), box(W + 0.14, 0.06, 0.08, MAT.white, 0, y0 + H + 0.03, 0.04),
        box(0.06, H, 0.08, MAT.white, -W / 2 - 0.03, y0 + H / 2, 0.04), box(0.06, H, 0.08, MAT.white, W / 2 + 0.03, y0 + H / 2, 0.04), box(0.04, H, 0.06, MAT.white, 0, y0 + H / 2, 0.03));
  for (let k = 0; k < 15; k++) { const sl = box(0.19, H + 0.12, 0.006, MAT.blind, -W / 2 + 0.25 + k * (W - 0.4) / 14, y0 + H / 2 + 0.02, 0.16); sl.rotation.y = 1.05 + Math.sin(k * 1.7) * 0.08; g.add(sl); }
  g.add(box(W + 0.1, 0.05, 0.07, MAT.white, 0, y0 + H + 0.1, 0.16));
  return g;
}
function crtDesk() {                     // an empty front desk: beige CRT, keyboard, black office chair
  const g = new THREE.Group();
  g.add(box(1.5, 0.05, 0.75, MAT.white, 0, 0.74, 0)); [[-0.7, -0.33], [0.7, -0.33], [-0.7, 0.33], [0.7, 0.33]].forEach(([x, z]) => g.add(box(0.04, 0.72, 0.04, MAT.metal, x, 0.36, z)));
  const scr = canvasTex(128, 96, (c, W, H) => { c.fillStyle = '#d7d9dc'; c.fillRect(0, 0, W, H); c.fillStyle = '#1f3f8f'; c.fillRect(6, 6, W - 12, 8); c.fillStyle = '#fff'; c.fillRect(6, 14, W - 12, H - 20); c.fillStyle = '#444'; c.fillRect(14, 22, 30, 56); c.fillStyle = '#9fbf7a'; c.fillRect(52, 22, 62, 40); c.fillStyle = '#bbb'; for (let y = 66; y < 82; y += 5) c.fillRect(52, y, 50, 2); });
  g.add(box(0.42, 0.36, 0.38, MAT.beige, 0.1, 0.96, -0.12), box(0.3, 0.27, 0.22, MAT.beige, 0.1, 0.95, -0.4), box(0.22, 0.04, 0.2, MAT.beige, 0.1, 0.785, -0.12));
  const s = new THREE.Mesh(new THREE.PlaneGeometry(0.33, 0.26), new THREE.MeshBasicMaterial({ map: scr, toneMapped: false })); s.position.set(0.1, 0.97, 0.072); g.add(s);
  g.add(box(0.46, 0.025, 0.16, MAT.beige, 0.05, 0.775, 0.2));
  const ch = new THREE.Group(); ch.add(box(0.48, 0.07, 0.46, MAT.black, 0, 0.48, 0), box(0.46, 0.55, 0.07, MAT.black, 0, 0.82, 0.22), cyl(0.025, 0.025, 0.4, MAT.metal, 0, 0.25, 0, 8));
  for (let k = 0; k < 5; k++) { const leg = box(0.3, 0.03, 0.04, MAT.black, 0, 0.04, 0); leg.rotation.y = k * 1.256; leg.translateX(0.15); ch.add(leg); }
  ch.position.set(0.1, 0, 0.75); ch.rotation.y = 0.4; g.add(ch);
  return g;
}
Object.assign(MAT, {
  pine: new THREE.MeshStandardMaterial({ map: pineTex, roughness: 0.5 }), cushion: flat(0x3b2531, 0.95), alu: flat(0xc4c7cb, 0.3, 0.85),
  china: flat(0xf7f6f2, 0.25), coffee: flat(0x24130a, 0.15), cork: flat(0x8a6440, 1), succ: flat(0x93b08c, 0.8),
  zig: new THREE.MeshStandardMaterial({ map: zigzag, roughness: 0.6 }), beige: flat(0xd9d0bb, 0.7),
  blind: new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.6, transparent: true, opacity: 0.62, side: THREE.DoubleSide }),
  roomFloor: new THREE.MeshStandardMaterial({ map: woodFloor, roughness: 0.55 }), skirt: flat(0xf3eee4, 0.6), steel: flat(0xc9ccd0, 0.28, 0.9),
});

/* ---------- simple furniture ---------- */
function floorLamp() {
  const g = new THREE.Group();
  g.add(cyl(0.012, 0.012, 1.5, MAT.metal, 0, 0.75, 0, 8), cyl(0.15, 0.15, 0.03, MAT.black, 0, 0.015, 0, 20));
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.28, 24, 1, true), MAT.lamp); shade.position.y = 1.55; g.add(shade);
  const l = new THREE.PointLight(0xffe0b8, 1.3, 7, 1.6); l.position.y = 1.45; g.add(l);
  return g;
}
function plant() { return succulent(2.4); }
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
/* ---------- door plaque: room number, chair name (wrapped), discomfort level ---------- */
function doorPlaque(i) {
  const tex = canvasTex(512, 128, (g, W, H) => {
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#dcdee1'); gr.addColorStop(0.5, '#b4b7bb'); gr.addColorStop(1, '#d0d3d6'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(${rnd() > .5 ? '255,255,255' : '60,60,60'},${rnd() * .12})`; g.fillRect(rnd() * W, rnd() * H, 30 + rnd() * 140, 1); }
    g.strokeStyle = '#141414'; g.lineWidth = 7; g.strokeRect(16, 16, W - 32, H - 32);
    g.fillStyle = '#141414'; g.font = '600 62px Georgia, "Times New Roman", serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`Room ${i + 1}`, W / 2, H / 2 + 4);
  });
  const face = new THREE.MeshStandardMaterial({ map: tex, metalness: 0.5, roughness: 0.38 }), edge = new THREE.MeshStandardMaterial({ color: 0xb9bcc0, metalness: 0.8, roughness: 0.3 });
  return new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.11, 0.008), [edge, edge, edge, edge, face, edge]);
}
function waitingChair(col) {             // a moulded plastic waiting-room chair on chrome legs
  const g = new THREE.Group(), pl = flat(col, 0.45), m = MAT.steel;
  g.add(box(0.46, 0.05, 0.44, pl, 0, 0.44, 0), box(0.46, 0.42, 0.04, pl, 0, 0.72, -0.21));
  [[-0.2, -0.18], [0.2, -0.18], [-0.2, 0.18], [0.2, 0.18]].forEach(([x, z]) => g.add(cyl(0.012, 0.012, 0.44, m, x, 0.22, z, 6)));
  return g;
}
function leverHandle(out) {               // a brushed-steel lever handle on one face of the door
  const g = new THREE.Group(), m = MAT.steel;
  const ro = cyl(0.028, 0.028, 0.012, m, out * 0.006, 0, 0, 16); ro.rotation.z = Math.PI / 2; g.add(ro);
  const st = cyl(0.009, 0.009, 0.05, m, out * 0.03, 0, 0, 10); st.rotation.z = Math.PI / 2; g.add(st);
  g.add(box(0.018, 0.02, 0.13, m, out * 0.055, 0, 0.055));
  return g;
}

/* ---------- room dressing: skirting, rug, prints, radiator, ceiling light, a desk with a CRT ---------- */
const rugTex = pixTex(128, 96, (g, W, H) => {
  g.fillStyle = '#5a2a44'; g.fillRect(0, 0, W, H);
  for (let k = 0; k < 900; k++) { g.fillStyle = ['#7a3a5e', '#3e1c30', '#9a5a7a', '#6a3050'][k % 4]; g.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 2, 1); }
  g.strokeStyle = '#c9a26a'; g.lineWidth = 2; g.strokeRect(6, 6, W - 12, H - 12); g.strokeStyle = '#3a1828'; g.strokeRect(10, 10, W - 20, H - 20);
}, 10);
function artTex(k) {
  return pixTex(96, 128, (g, W, H) => {
    const pal = [['#e9dcc4', '#c8553d', '#2d4a6b', '#e2b44a'], ['#dfe6e2', '#6a8f7a', '#d98c5f', '#2e2e3a'], ['#efe4d0', '#3f6fb5', '#e8c547', '#b8443a']][k % 3];
    g.fillStyle = pal[0]; g.fillRect(0, 0, W, H);
    g.fillStyle = pal[1]; g.beginPath(); g.arc(W * 0.4, H * 0.38, W * 0.26, 0, Math.PI * 2); g.fill();
    g.fillStyle = pal[2]; g.fillRect(W * 0.18, H * 0.58, W * 0.64, H * 0.12);
    g.fillStyle = pal[3]; g.beginPath(); g.moveTo(W * 0.55, H * 0.9); g.lineTo(W * 0.85, H * 0.6); g.lineTo(W * 0.85, H * 0.9); g.fill();
  }, 10);
}
function dressRoom(g, r, i, pairZ, rot) {
  const sk = MAT.skirt, s = r.side;
  g.add(box(0.025, 0.11, 7.8, sk, s * (OUT - 0.13), 0.055, r.zc));
  g.add(box(6.2, 0.11, 0.025, sk, s * (CORR + OUT) / 2, 0.055, r.zc - 3.91), box(6.2, 0.11, 0.025, sk, s * (CORR + OUT) / 2, 0.055, r.zc + 3.91));
  g.add(box(0.025, 0.11, r.doorZ - DOOR_W / 2 - (r.zc - 4), sk, s * (CORR + 0.09), 0.055, (r.doorZ - DOOR_W / 2 + r.zc - 4) / 2));
  g.add(box(0.025, 0.11, r.zc + 4 - (r.doorZ + DOOR_W / 2), sk, s * (CORR + 0.09), 0.055, (r.zc + 4 + r.doorZ + DOOR_W / 2) / 2));
  // a rug under the two chairs
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.2), new THREE.MeshStandardMaterial({ map: rugTex, roughness: 1 })); rug.rotation.x = -Math.PI / 2; rug.position.set(r.cx, 0.006, pairZ + 0.1); rug.userData.floor = true; g.add(rug);
  // two framed prints on the wall by the door
  [-0.8, 0.8].forEach((dx, k) => {
    const f = new THREE.Group();
    f.add(box(0.62, 0.8, 0.03, MAT.pine, 0, 0, 0));
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.7), new THREE.MeshStandardMaterial({ map: artTex(i + k), roughness: 0.4 })); pic.position.z = 0.017; f.add(pic);
    f.position.set(r.cx + s * (dx + 0.7), 1.65, r.zc + 3.9); f.rotation.y = Math.PI; g.add(f);
  });
  // radiator under the window
  const rad = new THREE.Group(); rad.add(box(2.2, 0.5, 0.06, MAT.white, 0, 0.42, 0)); for (let k = 0; k < 22; k++) rad.add(box(0.05, 0.52, 0.09, MAT.white, -1.05 + k * 0.1, 0.42, 0.02));
  rad.position.set(s * (OUT - 0.22), 0, r.zc); rad.rotation.y = rot; g.add(rad);
  // ceiling light
  g.add(cyl(0.28, 0.32, 0.06, MAT.lamp, r.cx, WALL_H - 0.03, r.zc, 24));
  // a desk with a beige CRT in the far corner
  if (!r.scene) { const d = crtDesk(); d.position.set(s * (OUT - 1.25), 0, r.zc - 3.1); d.rotation.y = 0; g.add(d); }
}

/* ---------- build ---------- */
function buildClinic(scene) {
  const root = new THREE.Group(); scene.add(root);
  const ceilings = [];
  const floor = (x1, x2, z1, z2, mat) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1), mat); m.rotation.x = -Math.PI / 2; m.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2); m.userData.floor = true; root.add(m);
    const c = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1), MAT.ceiling); c.rotation.x = -Math.PI / 2; c.position.set((x1 + x2) / 2, WALL_H, (z1 + z2) / 2); root.add(c); ceilings.push(c);
  };
  floor(-OUT, OUT, RECEP_BACK, FRONT, MAT.floor);
  floor(-CORR, CORR, END, RECEP_BACK, MAT.corridor);
  roomInfo.forEach((r) => floor(r.side < 0 ? -OUT : CORR, r.side < 0 ? -CORR : OUT, r.zc - 4, r.zc + 4, MAT.roomFloor));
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
  // lobby
  const s = sign([['Therapy chair simulator', 0.27], ['6 rooms · 6 chairs · pick a door', 0.12, '400']], 4.0, 1.2); s.position.set(-5.0, 1.8, RECEP_BACK + 0.09); root.add(s);
  const bench = new THREE.Group(); bench.add(box(2.4, 0.08, 0.5, MAT.black, 0, 0.45, 0)); [-1.1, 1.1].forEach((x) => bench.add(box(0.06, 0.45, 0.45, MAT.metal, x, 0.225, 0)));
  bench.position.set(-5.2, 0, 7.6); root.add(bench);
  const desk = crtDesk(); desk.position.set(3.8, 0, 5.4); desk.rotation.y = Math.PI; root.add(desk);
  const receptionist = person({ skin: '#ecc4a4', hair: '#2a1a12', top: '#1d1d22', legs: '#1d1d22', shirt: 'suit', bun: true, lips: '#8a3a3a', eyes: '#3a2a1e', headset: true, glare: true, seat: 0.5, typing: true });
  receptionist.position.set(3.7, 0, 4.62); root.add(receptionist);
  const reSign = sign([['Reception', 0.36]], 0.9, 0.24, '#141414', '#e8e8e8'); reSign.position.set(3.25, 0.9, 5.79); root.add(reSign);
  // the waiting area: plastic chairs along the wall, a table of magazines, a water cooler, people waiting
  const waiting = [];
  const wLooks = [
    { skin: '#e2b48f', hair: '#3a2a1e', top: '#c9b48a', legs: '#3a4a6a', shirt: 'tee', beanie: '#5b5f4a', down: 0.1 },
    { skin: '#f0cdb4', hair: '#d8b070', top: '#9fc0e8', legs: '#e8e2d8', lips: '#c0645a', long: true, shirt: 'tee', phone: true },
    { skin: '#f2dccd', hair: '#121014', top: '#1a1a1a', legs: '#121212', lips: '#4a1020', bangs: true, long: true, shirt: 'leather', down: -0.05 },
    { skin: '#e9c4a2', hair: '#c9b27a', top: '#f2f0ea', legs: '#2a2a30', glasses: true, shirt: 'tee', phone: true },
    { skin: '#e8b896', hair: '#b03a1e', top: '#3a8f7a', legs: '#2a2a33', long: true, shirt: 'tee', down: 0.25 },
    { skin: '#efcfb6', hair: '#e0c890', top: '#c83a6a', legs: '#2a2a2a', lips: '#b04a5a', shirt: 'suit', phone: true },
  ];
  const cols = ['#3d8f8a', '#d9772b', '#3d8f8a', '#d9772b', '#3d8f8a', '#d9772b'];
  [4.0, 4.75, 5.5, 6.25, 7.0, 7.75].forEach((z, k) => {
    const ch = waitingChair(cols[k]); ch.position.set(-7.6, 0, z); ch.rotation.y = Math.PI / 2; root.add(ch);
    if (k === 2) return;                                     // one empty seat
    const w = person({ ...wLooks[k], seat: 0.46 }); w.position.set(-7.58, 0, z); w.rotation.y = Math.PI / 2; root.add(w); waiting.push(w);
  });
  const mt = new THREE.Group(); mt.add(box(0.9, 0.04, 0.5, MAT.pine, 0, 0.42, 0)); [[-0.4, -0.2], [0.4, -0.2], [-0.4, 0.2], [0.4, 0.2]].forEach(([x, z]) => mt.add(box(0.04, 0.42, 0.04, MAT.pine, x, 0.21, z)));
  ['#d8463a', '#f2d24a', '#3f6fb5', '#f4f2ee'].forEach((c, k) => { const mg = box(0.21, 0.008, 0.28, flat(c, 0.6), -0.25 + k * 0.17, 0.445 + k * 0.009, (k % 2) * 0.06 - 0.03); mg.rotation.y = (k - 1.5) * 0.25; mt.add(mg); });
  mt.position.set(-6.5, 0, 5.85); mt.rotation.y = Math.PI / 2; root.add(mt);
  const cooler = new THREE.Group(); cooler.add(box(0.32, 0.95, 0.32, MAT.white, 0, 0.475, 0), cyl(0.13, 0.13, 0.42, new THREE.MeshStandardMaterial({ color: 0x9fd0f0, transparent: true, opacity: 0.6, roughness: 0.1 }), 0, 1.16, 0, 16), box(0.06, 0.04, 0.05, MAT.steel, -0.07, 0.8, 0.17), box(0.06, 0.04, 0.05, MAT.steel, 0.07, 0.8, 0.17));
  cooler.position.set(-7.75, 0, 8.7); root.add(cooler);
  [[-7.3, 8.6], [7.3, 3.7]].forEach(([x, z]) => { const p = plant(); p.position.set(x, 0, z); p.scale.setScalar(1.2); root.add(p); });
  const rl = new THREE.PointLight(0xfff4e4, 1.6, 14, 1.4); rl.position.set(0, 3, 6); root.add(rl);
  for (let z = 1; z > END; z -= 6) { const l = new THREE.PointLight(0xfff2e0, 1.0, 8, 1.6); l.position.set(0, 3, z); root.add(l); }

  const looks = [
    { skin: '#d9a684', hair: '#c9c4bc', top: '#6e1f2c', legs: '#77746e', moustache: true, bald: true, eyes: '#5a6a7a', short: true, shirt: 'shirt' },        // grey moustache, maroon short sleeves
    { skin: '#f0cdb4', hair: '#a8401e', top: '#2e8a86', legs: '#2a2a33', lips: '#c0645a', long: true, eyes: '#3a6a4a', shirt: 'tee' },                       // red hair, teal top
    { skin: '#e2b490', hair: '#8a5a32', top: '#1c1c22', legs: '#2a2a30', moustache: true, stubble: true, eyes: '#4a6aa0', shirt: 'turtleneck' },             // moustache, black turtleneck
    { skin: '#f2dccd', hair: '#121014', top: '#141414', legs: '#16161a', lips: '#4a1020', bangs: true, long: true, eyes: '#2a2a2a', shirt: 'leather' },      // goth, leather jacket
    { skin: '#e8c0a0', hair: '#5a3a22', top: '#6a4a30', legs: '#5a3e28', lips: '#b0645a', bun: true, glasses: true, shirt: 'suit' },                          // brown suit, hair tied back
    { skin: '#e9c7ad', hair: '#1a1a1a', hair2: '#4fb36a', top: '#232323', legs: '#2c2c30', bangs: true, eyes: '#4a3a2a', shirt: 'tee' },                      // split-dye green/black
  ];
  const doors = [];
  const rooms = roomInfo.map((r, i) => {
    const g = new THREE.Group(); root.add(g);
    const rot = r.side < 0 ? Math.PI / 2 : -Math.PI / 2;
    g.add(box(0.03, WALL_H, 7.85, wallMat(r.wall), r.side * (OUT - T / 2 - 0.02), WALL_H / 2, r.zc));
    const win = windowWall(); win.position.set(r.side * (OUT - T / 2 - 0.05), 0, r.zc); win.rotation.y = rot; g.add(win);
    const wl = new THREE.PointLight(0xdfe9ff, 0.9, 6, 1.5); wl.position.set(r.side * (OUT - 1.2), 1.8, r.zc); g.add(wl);
    // the door: swings open into the room as you get close. The chair's name is on it.
    const pivot = new THREE.Group(); pivot.position.set(r.side * CORR, 0, r.doorZ + DOOR_W / 2); root.add(pivot);
    const panel = box(0.06, DOOR_H - 0.02, DOOR_W - 0.04, MAT.black, 0, DOOR_H / 2, -DOOR_W / 2); pivot.add(panel);
    const pq = doorPlaque(i); pq.position.set(-r.side * 0.035, 1.58, -DOOR_W / 2); pq.rotation.y = rot; pivot.add(pq);
    const pq2 = doorPlaque(i); pq2.position.set(r.side * 0.035, 1.58, -DOOR_W / 2); pq2.rotation.y = -rot; pivot.add(pq2);
    [-1, 1].forEach((o) => { const h = leverHandle(o * -r.side); h.position.set(0, 1.0, -(DOOR_W - 0.14)); pivot.add(h); });
    pivot.traverse((o) => { if (o.isMesh) o.userData.door = i; });
    doors.push({ pivot, side: r.side, i, open: 0, at: V(r.side * CORR, 0, r.doorZ) });
    const pairZ = r.zc - 1.0;
    let patient = V(r.cx + r.side * 1.25, 0, pairZ), seat = V(r.cx - r.side * 1.0, 0, pairZ + 0.2), seatH = 0.44, chairLook;
    if (r.scene === 'bed') {
      const b = bed(); b.position.set(r.cx + r.side * 0.9, 0, pairZ); b.rotation.y = rot; g.add(b);
      patient = V(r.cx - r.side * 1.25, 0, pairZ + 0.3); seat = V(r.cx + r.side * 0.45, 0, pairZ); seatH = 0.54; chairLook = b.position.clone();
    } else if (r.scene === 'cafe') {
      patient = V(r.cx + r.side * 0.3, 0, pairZ); chairLook = V(r.side * CORR, 0, r.zc + 3); seat = null;   // therapist added once the stool loads
    } else {
      const a = armchair(); a.position.copy(seat); a.lookAt(patient.x, 0, patient.z); g.add(a);
      const st = coffeeTable(); st.position.set(seat.x + (patient.x - seat.x) * 0.3, 0, seat.z - 0.95); g.add(st);
      chairLook = seat.clone();
    }
    let therapist = null;
    if (seat) { therapist = person({ ...looks[i], seat: seatH, notebook: true }); therapist.position.copy(seat); therapist.lookAt(patient.x, 0, patient.z); if (!r.scene) therapist.translateZ(0.05); g.add(therapist); }
    const lamp = floorLamp(); lamp.position.set(r.side * (OUT - 0.5), 0, r.zc - 3.3); g.add(lamp);
    const pl = plant(); pl.position.set(r.side * (CORR + 0.55), 0, r.zc + 3.45); g.add(pl);
    dressRoom(g, r, i, pairZ, rot);
    const ck = clock(); ck.position.set(r.cx, 2.4, r.zc - 3.9); g.add(ck);
    const room = new THREE.PointLight(0xfff4e4, 1.1, 9, 1.6); room.position.set(r.cx, 2.9, r.zc); g.add(room);
    return { ...r, therapist, patient, chairLook, seatH, look: looks[i], clockHand: ck.userData.hand };
  });
  return { ceilings, rooms, doors, receptionist, waiting };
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
    m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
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

/* ---------- you: your own arms and legs, drawn on top of the view ---------- */
function makeMe() {
  const skin = new THREE.MeshStandardMaterial({ color: '#f0c29b', roughness: 0.45, emissive: '#3a1608', emissiveIntensity: 0.3 }), sleeve = flat(0x1b1b1b, 0.95), trousers = flat(0x55524c, 0.95), shoe = flat(0x161616, 0.6);
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const arm = (s) => {                                   // origin = wrist; bare forearm runs back towards you, the hand points away
    const g = new THREE.Group();
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.029, 0.52, 20, 1), skin); fore.rotation.x = Math.PI / 2; fore.position.z = 0.27; g.add(fore);
    g.add(cyl(0.062, 0.062, 0.12, sleeve, 0, 0, 0.58, 16)); g.children[g.children.length - 1].rotation.x = Math.PI / 2;      // t-shirt sleeve, mostly out of shot
    const ball = (sx, sy, sz, x, y, z) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), skin); m.scale.set(sx, sy, sz); m.position.set(x, y, z); g.add(m); return m; };
    ball(0.033, 0.024, 0.03, 0, 0, 0.012);                                   // wrist
    ball(0.044, 0.016, 0.052, 0, 0, -0.036);                                 // palm
    ball(0.021, 0.016, 0.026, -s * 0.022, -0.005, -0.012);                   // the pad at the base of the thumb
    const seg = (parent, r, L, curl) => {                                    // one finger bone: a capsule hanging off a joint
      const j = new THREE.Group(); j.rotation.x = curl; parent.add(j);
      const c = new THREE.Mesh(new THREE.CapsuleGeometry(r, L, 4, 12), skin); c.rotation.x = Math.PI / 2; c.position.z = -L / 2 - r * 0.4; j.add(c);
      const next = new THREE.Group(); next.position.z = -L - r * 0.7; j.add(next); return next;
    };
    const FX = [0.027, 0.009, -0.009, -0.026], FY = [0.12, 0.03, -0.07, -0.17], FL = [[0.03, 0.021, 0.016], [0.033, 0.023, 0.017], [0.031, 0.021, 0.016], [0.024, 0.016, 0.013]], FR = [0.0088, 0.0092, 0.0086, 0.0075];
    for (let f = 0; f < 4; f++) {
      const base = new THREE.Group(); base.position.set(-s * FX[f], -0.002, -0.078 + Math.abs(f - 1.3) * 0.004); base.rotation.y = s * FY[f]; g.add(base);
      let j = base; FL[f].forEach((L, k) => { j = seg(j, FR[f] * (1 - k * 0.08), L, k === 0 ? -0.06 : -0.14); });
    }
    const tb = new THREE.Group(); tb.position.set(-s * 0.034, -0.006, -0.022); tb.rotation.set(0, s * 0.8, s * 0.45); g.add(tb);
    let tj = seg(tb, 0.0105, 0.026, -0.1); seg(tj, 0.0098, 0.02, -0.18);
    body.add(g); return g;
  };
  const leg = (s) => {                                   // origin = knee; the thigh runs back towards you, the shin hangs down
    const g = new THREE.Group();
    g.add(box(0.17, 0.15, 0.62, trousers, 0, 0, 0.31), box(0.15, 0.55, 0.15, trousers, 0, -0.29, -0.01), box(0.15, 0.08, 0.27, shoe, 0, -0.6, -0.07));
    body.add(g); return g;
  };
  return { root, body, parts: { armL: arm(-1), armR: arm(1), legL: leg(-1), legR: leg(1) }, skin, trousers, skinBase: skin.color.clone(), trBase: trousers.color.clone() };
}
// poses, in camera space: [x, y, z, rotX, rotY, rotZ] for each limb
const OFF = { legL: [-0.12, -1.5, -0.5, 0, 0, 0], legR: [0.12, -1.5, -0.5, 0, 0, 0] };
const POSES = {
  hidden: { armL: [-0.3, -1, -0.4, 0, 0, 0], armR: [0.3, -1, -0.4, 0, 0, 0], ...OFF },
  walk:   { armL: [-0.19, -0.28, -0.47, 1.0, -0.4, -2.85], armR: [0.19, -0.28, -0.47, 1.0, 0.4, 2.85], ...OFF },        // open palms towards you, fanned out        // open palms, turned up towards you
  seat:   { armL: [0.05, -0.31, -0.58, 0.6, -1.0, 0.12], armR: [-0.06, -0.285, -0.55, 0.55, 1.0, -0.12], legL: [-0.12, -0.33, -0.74, 0.28, 0.04, 0], legR: [0.12, -0.33, -0.74, 0.28, -0.04, 0] },
  cuck:   { armL: [0.05, -0.31, -0.58, 0.6, -1.0, 0.12], armR: [-0.06, -0.285, -0.55, 0.55, 1.0, -0.12], legL: [-0.12, -0.33, -0.74, 0.28, 0.04, 0], legR: [0.12, -0.33, -0.74, 0.28, -0.04, 0] },
  cafe:   { armL: [-0.3, -0.33, -0.4, 1.1, -0.25, 0.3], armR: [0.3, -0.33, -0.4, 1.1, 0.25, -0.3], legL: [-0.12, -0.4, -0.58, 0.12, 0.05, 0], legR: [0.12, -0.4, -0.58, 0.12, -0.05, 0] },
  beach:  { armL: [-0.36, -0.28, -0.44, 0.15, -0.8, 0.7], armR: [0.36, -0.28, -0.44, 0.15, 0.8, -0.7], legL: [-0.13, -0.22, -0.48, 0.75, 0.06, 0], legR: [0.13, -0.22, -0.48, 0.75, -0.06, 0] },
  floor:  { armL: [-0.36, -0.36, -0.36, 1.0, -0.35, 0.35], armR: [0.36, -0.36, -0.36, 1.0, 0.35, -0.35], legL: [-0.2, -0.35, -0.75, 0.1, -0.28, 0], legR: [0.2, -0.35, -0.75, 0.1, 0.28, 0] },
};

/* =================================================================
   the game
================================================================= */
function Clinic(el) {
  const sec = el.closest('section.page-section');
  if (sec && window.self === window.top) { sec.before(el); sec.style.display = 'none'; }
  el.classList.add('kcl');
  el.innerHTML = `
    <div class="kcl-home">
      <div class="kcl-titles"><h1 class="kcl-title">Sit with discomfort</h1><p class="kcl-sub-title">Therapy chair simulator</p></div>
      <p class="kcl-meta kcl-meta-bottom">Size: 16 m wide · 30 m deep<br>Rooms: 6 &nbsp;·&nbsp; Comfortable chairs: 0</p>
    </div>
    <canvas class="kcl-canvas"></canvas>
    <div class="kcl-start">
      <span class="kcl-enter">click to enter</span>
    </div>
    <div class="kcl-hud"><span class="kcl-you">you</span><span class="kcl-where">lobby</span></div>
    <div class="kcl-health"><span></span><i></i></div>
    <div class="kcl-think"></div>
    <div class="kcl-blood"></div>
    <div class="kcl-alert"><b></b><span></span></div>
    <div class="kcl-bars"></div><div class="kcl-sub"></div>
    <div class="kcl-prompt"><div class="kcl-prompt-line"></div><button class="kcl-prompt-btn" type="button"><kbd>S</kbd><span></span></button></div>
    <div class="kcl-over"><div><i>session over</i><p></p><div class="kcl-over-acts"><button class="kcl-act kcl-again">try again</button><button class="kcl-act ghost kcl-leave">back to the corridor</button></div></div></div>
    <div class="kcl-flash"></div>
    <div class="kcl-dlg">
      <div class="kcl-chat">
        <div class="kcl-dlg-head"><span class="kcl-dlg-name">Session</span><span class="kcl-dlg-room"></span><button class="kcl-standup" type="button">stand up <kbd>S</kbd></button></div>
        <div class="kcl-log" aria-live="polite"></div>
        <div class="kcl-extra"></div>
      </div>
      <form class="kcl-talk"><span class="kcl-bubble" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18"><path d="M4 4h16v11H9l-5 4z" fill="#fff8e6" stroke="#3a240f" stroke-width="1.5" stroke-linejoin="round"/></svg></span><input type="text" placeholder="enter your message here…" autocomplete="off" spellcheck="false" maxlength="240" aria-label="Talk to the therapist"></form>
    </div>
    <div class="kcl-hint"></div>
    <div class="kcl-loading"><span>loading…</span></div>`;
  const canvas = el.querySelector('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.autoClear = false;
  const scene = new THREE.Scene(); scene.background = null;     // home screen: see-through, so the model floats over the title
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.add(new THREE.HemisphereLight(0xfff6ea, 0xb9a88f, 0.5));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // sunlight through the window of whichever room you're in (one shadow-casting light, moved room to room)
  const sun = new THREE.SpotLight(0xfff0d8, 6, 16, 0.95, 0.7, 1.1); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0006; sun.shadow.radius = 5;
  scene.add(sun, sun.target); let sunRoom = -2;
  // the late-90s render look: a soft glow on bright things, a vignette, a little grain
  const composer = new EffectComposer(renderer);
  const worldPass = new RenderPass(scene, null); composer.addPass(worldPass);
  const vmPass = new RenderPass(null, null); vmPass.clear = false; vmPass.clearDepth = true; composer.addPass(vmPass);
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.16, 0.5, 0.92); composer.addPass(bloom);
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D tDiffuse; uniform float uTime; varying vec2 vUv; float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); } void main(){ vec4 c = texture2D(tDiffuse, vUv); float d = distance(vUv, vec2(0.5)); c.rgb *= 1.0 - smoothstep(0.42, 0.95, d) * 0.38; c.rgb += (h(vUv * 913.0 + uTime) - 0.5) * 0.03; gl_FragColor = c; }',
  });
  composer.addPass(grade); composer.addPass(new OutputPass());
  renderer.toneMappingExposure = 0.72;
  const cam = new THREE.PerspectiveCamera(60, 1, 0.05, 200); worldPass.camera = cam;
  // your body gets its own little scene so it never pokes through walls
  const vmScene = new THREE.Scene(), vmCam = new THREE.PerspectiveCamera(60, 1, 0.01, 10);
  vmScene.add(new THREE.HemisphereLight(0xffffff, 0x8a847a, 1.5));
  const vd = new THREE.DirectionalLight(0xffffff, 1.3); vd.position.set(0.6, 1, 0.5); vmScene.add(vd);
  const me = makeMe(); vmScene.add(me.root); vmPass.scene = vmScene; vmPass.camera = vmCam;
  let vmPose = 'hidden';
  Object.entries(POSES.hidden).forEach(([k, q]) => { me.parts[k].position.set(q[0], q[1], q[2]); });

  const { ceilings, rooms, doors, receptionist, waiting } = buildClinic(scene);
  scene.traverse((o) => { if (o.isMesh && !o.material.isMeshBasicMaterial && !ceilings.includes(o)) { o.castShadow = !o.userData.floor; o.receiveShadow = true; } });
  const people = () => [...waiting, ...rooms.map((r) => r.therapist).filter(Boolean)];
  receptionist.traverse((o) => { if (o.isMesh) o.userData.person = receptionist; });
  const tagPerson = (p) => p.traverse((o) => { if (o.isMesh) o.userData.person = p; });
  people().forEach(tagPerson);
  let loaded = 0;
  rooms.forEach((r) => { r.onReady = tagPerson; placeChair(scene, r).then(() => { if (++loaded === rooms.length) el.classList.add('kcl-ready'); }); });
  setTimeout(() => el.classList.add('kcl-ready'), 5000);

  /* ---- camera ---- */
  let mode = 'intro', yaw = 0, pitch = 0, seatPitch = 0, anim = null, effect = null, shake = 0, roll = 0, bleed = 0, stepping = false, inRoom = -1, whereKey = 'lobby';
  const START = V(0, EYE, 8.2);
  const pos = START.clone();
  ceilings.forEach((c) => { c.visible = false; });
  const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  const povQuat = () => new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));
  const yawPitchTo = (f, t) => { const d = t.clone().sub(f); return [Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z))]; };
  const lerpAngle = (a, b, t) => { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; };
  const roomAt = (x, z) => roomInfo.findIndex((q) => Math.sign(x) === q.side && Math.abs(z - q.zc) < 4 && Math.abs(x) > CORR + 0.1);
  function flyTo(endPos, endLook, dur, done, arc = 0) {
    const sp = cam.position.clone(), sq = cam.quaternion.clone(); roll = 0;
    [yaw, pitch] = yawPitchTo(endPos, endLook); const eq = povQuat();
    mode = 'moving';
    anim = { t0: performance.now(), dur: reduceMotion ? 1 : dur, run: (k) => { const e = ease(k); cam.position.lerpVectors(sp, endPos, e); cam.position.y += Math.sin(e * Math.PI) * arc; cam.quaternion.slerpQuaternions(sq, eq, e); },
      done: () => { pos.copy(endPos); mode = 'walk'; anim = null; done && done(); } };
  }
  function route(i) {
    const here = roomAt(pos.x, pos.z), r = roomInfo[i];
    if (here === i) return [pos.clone().setY(EYE), r.view.clone()];
    const pts = [pos.clone().setY(EYE)];
    if (here >= 0) { const q = roomInfo[here]; pts.push(V(q.side * (CORR + 0.6), EYE, q.doorZ), V(0, EYE, q.doorZ)); }
    else if (pos.z > RECEP_BACK) pts.push(V(0, EYE, RECEP_BACK + 0.6), V(0, EYE, RECEP_BACK - 0.5));
    pts.push(V(0, EYE, r.doorZ), V(r.side * (CORR + 0.2), EYE, r.doorZ), r.view.clone());
    return pts.filter((p, k) => k === 0 || p.distanceTo(pts[k - 1]) > 0.05);
  }
  function walk(pts, endLook, done, speed = 2.8) {
    const segs = []; let total = 0;
    for (let k = 1; k < pts.length; k++) { const L = pts[k].distanceTo(pts[k - 1]); segs.push(L); total += L; }
    if (!total) { done && done(); return; }
    const sy = yaw, sp = pitch, [ey, ep] = yawPitchTo(pts[pts.length - 1], endLook); roll = 0;
    mode = 'moving'; hidePrompt(); if (vmPose === 'hidden' && !locked) vmPose = 'walk';
    anim = { t0: performance.now(), dur: reduceMotion ? 1 : Math.max(900, total / speed * 1000), step: true, run: (k) => {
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
  const dlg = el.querySelector('.kcl-dlg'), $room = dlg.querySelector('.kcl-dlg-room'), $log = dlg.querySelector('.kcl-log'), $extra = dlg.querySelector('.kcl-extra');
  const $form = dlg.querySelector('form'), $input = $form.querySelector('input');
  const $think = el.querySelector('.kcl-think'), $blood = el.querySelector('.kcl-blood'), $health = el.querySelector('.kcl-health'), $over = el.querySelector('.kcl-over');
  const $prompt = el.querySelector('.kcl-prompt'), $where = el.querySelector('.kcl-where');
  const finePointer = !matchMedia('(pointer: coarse)').matches;
  let timers = [], intervals = [], session = null;
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));
  const every = (ms, fn) => intervals.push(setInterval(fn, ms));
  const clearTimers = () => { timers.forEach(clearTimeout); intervals.forEach(clearInterval); timers = []; intervals = []; };
  const hint = (t) => { el.querySelector('.kcl-hint').textContent = t || ''; };
  function think(text, ms = 2600) {                      // your own thoughts
    $think.textContent = text; $think.classList.remove('on'); void $think.offsetWidth; $think.classList.add('on');
    later(ms, () => $think.classList.remove('on'));
  }
  function resetEffects() {
    el.classList.remove('kcl-bleed', 'kcl-stuck'); $health.classList.remove('on'); $blood.style.setProperty('--b', '0'); $think.classList.remove('on');
    el.classList.remove('kcl-alarm'); meter = null; staggering = false;
    effect = null; roll = 0; bleed = 0; rooms.forEach((r) => { if (r.therapist) r.therapist.userData.still = false; });
  }
  function showPrompt(i, line) {
    const id = ROOMS[i].id, t = rooms[i].therapist;
    el.querySelector('.kcl-prompt-line').innerHTML = `<b>Therapist</b> ${esc(line || GREET[id])}`;
    $prompt.querySelector('span').textContent = `sit on the ${ROOMS[i].name.replace(/^the /i, '')}`;
    $prompt.querySelector('kbd').textContent = 'S';
    $prompt.classList.add('on');
    if (t && id !== 'cuck' && !line) { t.userData.wave = 1.2; t.userData.talk = 1; }
  }
  const hidePrompt = () => { $prompt.classList.remove('on'); recepPrompt = false; };
  let recepPrompt = false, recepDist = 99, recepStare = 0;
  const RECEP_ACTS = ['stare', 'sigh', 'turn', 'point', 'stare', 'sigh'];   // what she does instead of answering
  let recepAct = null;
  function showRecepPrompt() {
    el.querySelector('.kcl-prompt-line').innerHTML = '';
    $prompt.querySelector('kbd').textContent = 'T'; $prompt.querySelector('span').textContent = 'talk to the receptionist';
    $prompt.classList.add('on'); recepPrompt = true;
  }
  function openReception() {
    if (session || locked) return;
    hidePrompt(); session = { recep: true, n: 0 };
    el.querySelector('.kcl-dlg-name').textContent = 'Reception'; $room.textContent = 'front desk';
    dlg.querySelector('.kcl-standup').innerHTML = 'leave <kbd>esc</kbd>';
    $log.innerHTML = ''; $extra.innerHTML = ''; $input.value = '';
    recepStare = 3; recepAct = { kind: 'stare', t0: performance.now() };
    dlg.classList.add('on'); $input.placeholder = finePointer ? 'press enter to type your message…' : 'tap to type your message…';
  }
  function updateWhere() {
    if (locked) return;
    const i = mode === 'walk' ? roomAt(pos.x, pos.z) : inRoom;
    const key = i >= 0 ? 'r' + i : pos.z > RECEP_BACK ? 'lobby' : 'corridor';
    if (key === whereKey && i === inRoom) return;
    whereKey = key; $where.textContent = i >= 0 ? `room ${pad(i + 1)}` : key;
    if (i !== inRoom) { inRoom = i; if (i >= 0) { hint(''); showPrompt(i); } else hidePrompt(); }
  }

  /* ---- the session: you type, they answer ---- */
  function addLine(who, text, extra = '') {
    const d = document.createElement('div'); d.className = 'kcl-line kcl-l-' + who + (extra ? ' ' + extra : '');
    d.innerHTML = who === 'sys' ? esc(text) : `<b>${who === 'you' ? 'You' : 'Therapist'}:</b> ${esc(text)}`;
    $log.appendChild(d); while ($log.children.length > 30) $log.firstChild.remove();
    $log.scrollTop = $log.scrollHeight; return d;
  }
  function tSay(text) {
    if (!session) return; const t = rooms[session.i].therapist;
    addLine('them', text); if (t && !t.userData.still) t.userData.talk = Math.min(3, text.length * 0.04);
  }
  function openSession(i) {
    session = { i, id: ROOMS[i].id, n: 0, used: new Set(), fl: 0 };
    el.querySelector('.kcl-dlg-name').textContent = 'Session'; dlg.querySelector('.kcl-standup').innerHTML = 'stand up <kbd>S</kbd>';
    $room.textContent = `Room ${i + 1}`;
    $log.innerHTML = ''; $extra.innerHTML = ''; $input.value = '';
    dlg.classList.add('on');
    $input.placeholder = finePointer ? 'press enter to type your message…' : 'tap to type your message…';
  }
  function closeSession() { session = null; dlg.classList.remove('on'); $input.blur(); }
  function respond(text) {
    const s = session; if (!s) return; s.n++;
    if (s.recep) {                       // she never answers. ever.
      const crisis = CRISIS.test(text.toLowerCase().replace(/[’‘]/g, "'"));
      recepStare = 3;
      if (crisis) later(900, () => session === s && addLine('sys', CRISIS_LINE));
      else later(500 + Math.random() * 500, () => { recepAct = { kind: RECEP_ACTS[(s.n - 1) % RECEP_ACTS.length], t0: performance.now() }; recepStare = 4; });
      return;
    }
    const t = rooms[s.i].therapist, crisis = CRISIS.test(text.toLowerCase().replace(/[’‘]/g, "'"));
    if (s.id === 'cuck' && !crisis) { later(1100, () => session === s && tSay(AWKWARD[(s.n - 1) % AWKWARD.length])); return; }
    const dots = addLine('them', '…'); dots.classList.add('kcl-typing'); if (t) t.userData.nod = 0.6;
    later(550 + Math.random() * 650, () => {
      dots.remove(); if (session !== s) return;
      tSay(crisis ? CRISIS_LINE : replyTo(text, s.id, s.used));
      if (!crisis && s.n % 3 === 0 && FLAVOUR[s.id].length) later(1500, () => session === s && tSay(FLAVOUR[s.id][s.fl++ % FLAVOUR[s.id].length]));
    });
  }
  $form.addEventListener('submit', (e) => {
    e.preventDefault(); const text = $input.value.trim(); if (!text || !session) return;
    addLine('you', text); $input.value = ''; respond(text);
  });
  $input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); $input.blur(); } });
  $input.addEventListener('focus', () => { $input.placeholder = 'enter your message here…'; });
  $input.addEventListener('blur', () => { $input.placeholder = finePointer ? 'press enter to type your message…' : 'tap to type your message…'; });
  dlg.querySelector('.kcl-standup').addEventListener('click', (e) => { e.stopPropagation(); getUp(); });
  $prompt.querySelector('button').addEventListener('click', (e) => { e.stopPropagation(); if (inRoom >= 0) sit(inRoom); else if (recepPrompt) openReception(); });

  /* ---- sitting: every chair does something different, and fast ---- */
  let push = null;
  let meter = null, locked = false, staggering = false, forceDoor = -1, cut = null, shiftSide = 1;   // cut = the replay / exhibition after you give out
  const $bar = $health.querySelector('i'), $alert = el.querySelector('.kcl-alert'), $sub = el.querySelector('.kcl-sub');
  const sub = (text) => { $sub.innerHTML = text ? `<b>Therapist</b>${esc(text)}` : ''; $sub.classList.toggle('on', !!text); };
  function sit(i) {
    if (mode !== 'walk' || locked) return;
    Object.keys(keys).forEach((k) => { keys[k] = false; });
    hidePrompt(); clearTimers(); resetEffects(); hint('');
    const r = rooms[i], id = ROOMS[i].id, t = r.therapist;
    const toT = (t ? t.position.clone() : r.patient.clone().add(V(0, 0, 1))).sub(r.patient).setY(0).normalize();
    const seatPos = id === 'cafe' && t
      ? t.position.clone().setY(0).addScaledVector(toT, -1.8)          // café: you're on the far end of the table
      : r.patient.clone().addScaledVector(toT, 0.08);
    seatPos.y = ROOMS[i].eye;
    const headAt = t ? t.position.clone().setY(t.userData.body.position.y + 0.4) : r.patient.clone().setY(1);
    flyTo(seatPos, headAt, 750, () => {
      mode = 'seated'; pos.copy(seatPos); seatPitch = pitch;
      vmPose = { beach: 'beach', cafe: 'cafe', cuck: 'cuck' }[id] || 'seat';
      openSession(i);
      if (id === 'cuck') { if (t) t.userData.still = true; later(500, () => tSay(OPEN[id])); }
      else later(id === 'beach' || id === 'spiky' ? 900 : 350, () => tSay(OPEN[id]));
      startMeter(i);
      if (id === 'folding') {
        later(900, () => { think('ow. my butt.'); shake = 0.35; });
        later(8000, () => { think('it’s getting worse.'); shake = 0.35; roll = 0.04; });
        later(14000, () => { think('can’t feel my legs now.'); shake = 0.35; roll = -0.04; });
      } else if (id === 'wooden') {
        // you can't get comfortable: you keep shifting around
        const lines = ['hm.', 'can’t get comfy.', 'how the fuck am I supposed to sit on this?', 'is this the seat or the back?', 'it’s like sitting on a wave.'];
        let n = 0;
        every(2400, () => {
          if (mode !== 'seated') return;
          shiftSide *= -1; const right = V(Math.cos(yaw), 0, -Math.sin(yaw));
          pos.copy(seatPos).addScaledVector(right, shiftSide * 0.07); pos.y = seatPos.y - (n % 2) * 0.05;
          roll = shiftSide * 0.07; shake = 0.4;
          if (n < lines.length) think(lines[n], 2200); n++;
        });
      } else if (id === 'beach') {
        // you sink in and your limbs get stuck
        roll = 0.12; pitch -= 0.12; seatPitch = pitch; shake = 0.7;
        think('wait. i’m stuck.', 3000);
        el.classList.add('kcl-stuck');
        $extra.innerHTML = '<button class="kcl-escape" type="button">press <b>S</b> to wriggle out</button>';
        effect = { escape: () => {
          el.classList.remove('kcl-stuck'); shake = 1.2; think('…free.', 1800); roll = 0; $extra.innerHTML = '';
          later(600, () => stand(i, 'We’ll call that progress.'));
        } };
      } else if (id === 'spiky') {
        later(250, () => { think('ow.', 1500); shake = 0.6; el.classList.add('kcl-bleed'); });
        later(4000, () => think('OW.', 1800));
        later(8000, () => think('is that normal??', 2200));
      } else if (id === 'cafe') {
        later(900, () => think('wait. am i sitting on the table?'));
      }
    });
  }

  // the meter drains while you sit. Low = alarm. Empty = you're out.
  function startMeter(i) {
    const id = ROOMS[i].id, cfg = ENDURE[id], rate = 100 / cfg.secs;
    meter = { i, hp: 100, alerted: false };
    $health.querySelector('span').textContent = cfg.label; $bar.style.width = '100%'; $health.classList.add('on');
    every(100, () => {
      if (!meter || mode !== 'seated') return;
      meter.hp = Math.max(0, meter.hp - rate / 10); $bar.style.width = meter.hp + '%';
      if (id === 'spiky') { bleed = 1 - meter.hp / 100; $blood.style.setProperty('--b', String(bleed)); shake = Math.max(shake, 0.15); }
      if (meter.hp <= 30) {
        if (!meter.alerted) { meter.alerted = true; el.classList.add('kcl-alarm'); $alert.querySelector('b').textContent = `${cfg.alert[0]} ${cfg.alert[0]}`; shake = 0.6; }
        $alert.querySelector('span').innerHTML = `${esc(cfg.alert[1])} <kbd>S</kbd> ${Math.ceil(meter.hp / rate)}`;
        shake = Math.max(shake, 0.25);
      }
      if (meter.hp <= 0) giveOut(i);
    });
  }

  // you didn't get up in time
  function giveOut(i) {
    const id = ROOMS[i].id, cfg = ENDURE[id], r = roomInfo[i];
    meter = null; clearTimers(); closeSession(); el.classList.remove('kcl-alarm', 'kcl-stuck'); $extra.innerHTML = ''; effect = null;
    locked = true; hint(''); $health.classList.remove('on');
    if (cfg.end === 'art') { exhibition(i); return; }
    if (cfg.end === 'stuck') { vmPose = 'hidden'; collapse(() => replay(i)); return; }      // beach: you never make it out of the chair
    // forced up, stagger towards the door… and drop
    think(cfg.out, 2400); vmPose = 'walk';
    const D = V(r.side * (CORR + 0.85), EYE, r.doorZ - 0.3);
    flyTo(V(pos.x, EYE, pos.z), D.clone().setY(1.3), 450, () => {
      staggering = true;
      walk([pos.clone().setY(EYE), D], V(r.side * (CORR - 2), 1.2, r.doorZ), () => { vmPose = 'hidden'; collapse(() => replay(i, D)); }, 1.3);
    });
  }
  function collapse(done) {
    staggering = false; mode = 'moving'; shake = 1;
    const from = cam.position.clone(), r0 = roll, p0 = pitch;
    anim = { t0: performance.now(), dur: 600, run: (k) => { const e = k * k; cam.position.copy(from); cam.position.y = from.y + (0.22 - from.y) * e; roll = r0 + (1.25 - r0) * e; pitch = p0 + (-0.35 - p0) * e; cam.quaternion.copy(povQuat()); },
      done: () => { anim = null; mode = 'down'; el.classList.remove('kcl-fade'); void el.offsetWidth; el.classList.add('kcl-fade'); setTimeout(done, 650); } };
  }

  // the replay: cut to the therapist's eyes, looking at you on the floor
  function makeYou(kind) {
    const seat = kind === 'curl' ? 0.45 : kind === 'stuck' ? 0.3 : null;
    const p = person({ skin: '#e3b08c', hair: '#2a1c14', top: '#1b1b1b', legs: '#55524c', shoes: '#161616', wince: true, noShadow: true, seat, shirt: 'tee' });
    const lier = new THREE.Group(), roller = new THREE.Group(); lier.add(roller); roller.add(p);
    return { p, lier, roller };
  }
  function replay(i, at) {
    const id = ROOMS[i].id, cfg = ENDURE[id], r = rooms[i], ri = roomInfo[i], t = r.therapist;
    mode = 'replay'; vmPose = 'hidden'; forceDoor = i; roll = 0; resetEffects();
    el.classList.add('kcl-cine'); 
    const you = makeYou(cfg.end), outer = new THREE.Group(); outer.add(you.lier);
    const c = { kind: cfg.end, i, you, outer, t0: performance.now(), over: false };
    if (id === 'cuck' && t) t.userData.still = true;
    if (cfg.end === 'stuck') {
      // you and the beach chair, tipped over together
      const w = r.chair; c.chairSave = { w, q: w.quaternion.clone(), p: w.position.clone() };
      w.add(outer); outer.position.set(0, 0, -0.05);
      w.rotateZ(1.25); w.position.y += 0.32;
      c.target = w.position.clone().setY(0.35);
    } else {
      outer.position.set(at.x, 0, at.z); outer.rotation.y = -Math.PI / 2; scene.add(outer);       // you lie along the wall, by the door
      outer.add(shadowBlob(2, 0.9, 0.25)); outer.children[outer.children.length - 1].position.x = -0.9;
      c.target = V(at.x, 0.22, at.z - 0.9);
      if (cfg.end === 'bleed') {        // stylised: a flat dark-red puddle that slowly spreads
        const pd = new THREE.Mesh(new THREE.CircleGeometry(0.6, 24), new THREE.MeshBasicMaterial({ color: 0x5a0610 }));
        pd.rotation.x = -Math.PI / 2; pd.position.set(-0.85, 0.014, 0.05); pd.scale.setScalar(0.1); outer.add(pd); c.puddle = pd;
      }
    }
    const hp = V(0, 1.2, 0); if (t) t.userData.head.getWorldPosition(hp);
    // from where the therapist sits, looking at you (kept a readable distance away)
    const back = hp.clone().sub(c.target); back.y = 0; const dist = Math.max(1.7, Math.min(2.6, back.length() - 0.2));
    c.cam = c.target.clone().addScaledVector(back.normalize(), dist); c.cam.y = 1.85;
    if (t) { t.visible = false; c.hid = t; }          // it's their eyes: they don't see their own head
    cut = c;
    cfg.lines.forEach((l, k) => later(1400 + k * 2600, () => sub(l)));
    later(1400 + cfg.lines.length * 2600 + 600, () => showOver());
  }

  // the wooden chair: the therapist turns it into an artwork and shows it to you
  function exhibition(i) {
    const r = rooms[i], ri = roomInfo[i], t = r.therapist, w = r.chair;
    vmPose = 'walk'; resetEffects(); sub('');
    flyTo(ri.view.clone(), w.position.clone().setY(0.9), 900, () => {
      mode = 'replay'; vmPose = 'hidden'; el.classList.add('kcl-cine');
      
      const c = { kind: 'art', i, t0: performance.now(), over: false, view: ri.view.clone(), center: w.position.clone(), parts: [] };
      // the therapist gets up
      const st = person({ ...r.look }); st.position.copy(t.position); scene.add(st); t.visible = false; c.st = st;
      const toView = ri.view.clone().setY(0).sub(w.position.clone().setY(0)).normalize(), perp = V(-toView.z, 0, toView.x);
      if (perp.dot(t.position.clone().sub(w.position)) < 0) perp.negate();
      c.stFrom = t.position.clone(); c.stTo = w.position.clone().addScaledVector(perp, 1.0).addScaledVector(toView, 0.2); c.toView = toView;
      // slice the chair into layers (clipping planes), so they can fan out
      let mesh = null; w.traverse((o) => { if (o.isMesh && o.userData.chairOf != null && !mesh) mesh = o; });
      w.updateMatrixWorld(true);
      const n = V(1, 0, 0).applyQuaternion(w.quaternion).normalize(); c.n = n;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const bb = mesh.geometry.boundingBox; let lo = Infinity, hi = -Infinity;
      for (let k = 0; k < 8; k++) { const v = V(k & 1 ? bb.max.x : bb.min.x, k & 2 ? bb.max.y : bb.min.y, k & 4 ? bb.max.z : bb.min.z).applyMatrix4(mesh.matrixWorld); const d = v.dot(n); lo = Math.min(lo, d); hi = Math.max(hi, d); }
      const K = 8, wd = (hi - lo) / K, base = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
      mesh.matrixWorld.decompose(base, q, s);
      for (let k = 0; k < K; k++) {
        const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map((m) => { const mm = m.clone(); mm.side = THREE.DoubleSide; mm.clippingPlanes = [new THREE.Plane(n.clone(), 0), new THREE.Plane(n.clone().negate(), 0)]; return mm; });
        const sl = new THREE.Mesh(mesh.geometry, Array.isArray(mesh.material) ? mats : mats[0]);
        sl.position.copy(base); sl.quaternion.copy(q); sl.scale.copy(s); scene.add(sl);
        c.parts.push({ sl, mats, a: lo + k * wd, b: lo + (k + 1) * wd, off: k - (K - 1) / 2, base: base.clone() });
      }
      renderer.localClippingEnabled = true;
      // a plinth, a spotlight and a little label
      const spread = (hi - lo) + 0.24 * K;
      const plinth = box(spread + 0.3, 0.36, 0.95, MAT.white, 0, 0.18, 0); const pg = new THREE.Group(); pg.add(plinth);
      pg.position.copy(w.position).setY(-0.4); pg.quaternion.copy(w.quaternion); scene.add(pg); c.plinth = pg;
      const sp = new THREE.SpotLight(0xfff6e0, 0, 7, 0.55, 0.5, 1.2); sp.position.copy(w.position).add(V(0, 3.1, 0)); sp.target.position.copy(w.position); scene.add(sp, sp.target); c.spot = sp;
      const lab = new THREE.Group();
      lab.add(box(0.05, 1.0, 0.05, MAT.black, 0, 0.5, 0));
      const card = sign([['Untitled (Chair)', 0.2], ['Plywood, discomfort. 2025.', 0.11, '400'], ['Please do not sit.', 0.11, '400']], 0.8, 0.5); card.position.set(0, 1.1, 0.03); lab.add(card);
      lab.position.copy(w.position).addScaledVector(perp, -1.15).addScaledVector(toView, 0.9); lab.lookAt(ri.view.x, 0, ri.view.z); lab.scale.setScalar(0.001); scene.add(lab); c.label = lab;
      cut = c;
      ENDURE.wooden.lines.forEach((l, k) => later(4300 + k * 2000, () => sub(l)));
      later(11500, () => showOver());
    });
  }

  function showOver() {
    if (!cut || cut.over) return; cut.over = true;
    sub('');
    const o = ENDURE[ROOMS[cut.i].id].over;
    $over.querySelector('i').textContent = o[0]; $over.querySelector('p').textContent = o[1];
    $over.classList.add('on');
  }
  function endCut(where) {
    const c = cut; if (!c) return;
    if (c.outer && c.outer.parent) c.outer.parent.remove(c.outer);
    if (c.hid) c.hid.visible = true;
    if (c.chairSave) { c.chairSave.w.quaternion.copy(c.chairSave.q); c.chairSave.w.position.copy(c.chairSave.p); }
    if (c.kind === 'art') {
      c.parts.forEach((p) => scene.remove(p.sl)); scene.remove(c.plinth, c.spot, c.spot.target, c.label, c.st);
      rooms[c.i].therapist.visible = true; rooms[c.i].chair.visible = true;
    }
    cut = null; forceDoor = -1; locked = false;
    clearTimers(); resetEffects(); sub(''); $over.classList.remove('on'); el.classList.remove('kcl-cine', 'kcl-fade');
    cam.fov = baseFov; cam.updateProjectionMatrix();
    const ri = roomInfo[c.i];
    if (where === 'room') { pos.copy(ri.view); [yaw, pitch] = yawPitchTo(ri.view, ri.focus); }
    else { pos.set(ri.side * 0.6, EYE, ri.doorZ); [yaw, pitch] = yawPitchTo(pos, V(0, EYE, ri.doorZ - 6)); pitch = 0; }
    roll = 0; cam.position.copy(pos); cam.quaternion.copy(povQuat());
    mode = 'walk'; vmPose = 'walk'; inRoom = -1; whereKey = ''; hidePrompt();
  }
  function updateCut(now) {
    const c = cut, e = (now - c.t0) / 1000;
    if (c.kind === 'art') {
      // therapist walks over, chair lifts and fans out into layers, ta-da
      const u = Math.min(1, Math.max(0, (e - 0.6) / 1.6));
      c.st.position.lerpVectors(c.stFrom, c.stTo, ease(u)); c.st.userData.body.position.y = 0.92 + (u > 0 && u < 1 ? Math.abs(Math.sin(e * 9)) * 0.03 : 0);
      const look = u < 1 ? c.stTo : c.view; c.st.lookAt(look.x, 0, look.z);
      const ta = Math.min(1, Math.max(0, (e - 4.0) / 0.6));
      c.st.userData.armL.rotation.z = -1.15 * ease(ta); c.st.userData.armR.rotation.z = 1.15 * ease(ta);
      c.st.userData.head.rotation.x = 0;
      const f = ease(Math.min(1, Math.max(0, (e - 2.3) / 2.4)));
      if (e > 2.3) rooms[c.i].chair.visible = false;
      c.parts.forEach((p) => {
        const so = p.off * 0.24 * f, lift = 0.36 * ease(Math.min(1, Math.max(0, (e - 2.0) / 1.2))) + Math.sin(p.off * 0.9 + e * 1.3) * 0.04 * f;
        p.sl.position.copy(p.base).addScaledVector(c.n, so); p.sl.position.y += lift;
        p.mats.forEach((m) => { m.clippingPlanes[0].constant = -(p.a + so); m.clippingPlanes[1].constant = p.b + so; });
      });
      c.plinth.position.y = -0.4 + 0.4 * ease(Math.min(1, Math.max(0, (e - 2.0) / 1.2)));
      c.spot.intensity = 14 * ease(Math.min(1, Math.max(0, (e - 2.6) / 1.0)));
      const ls = ease(Math.min(1, Math.max(0, (e - 5.6) / 0.5))); c.label.scale.setScalar(Math.max(0.001, ls));
      const push = ease(Math.min(1, e / 10));
      cam.position.copy(c.view).lerp(c.center.clone().setY(EYE), 0.3 * push); cam.position.y = EYE;
      const mid = c.center.clone().lerp(c.stTo, 0.4); cam.lookAt(mid.x, 0.95, mid.z);
      return;
    }
    const { p, lier, roller } = c.you, u = p.userData;
    if (c.kind === 'roll') {          // on the floor, holding your butt, rolling about
      lier.rotation.set(0, 0, Math.PI / 2); lier.position.y = 0.2;
      roller.rotation.y = Math.sin(e * 2.4) * 0.9 + Math.sin(e * 7.3) * 0.12;
      u.armL.rotation.set(0.42 + Math.sin(e * 6) * 0.12, 0, 0.12); u.armR.rotation.set(0.42 + Math.sin(e * 6 + 1) * 0.12, 0, -0.12);   // hands on your butt
      u.head.rotation.x = Math.sin(e * 8) * 0.12;
    } else if (c.kind === 'curl') {   // curled up, rocking
      lier.rotation.set(0, 0, Math.PI / 2); lier.position.y = 0.22;
      roller.rotation.y = 0.35 + Math.sin(e * 1.7) * 0.12;
      u.armL.rotation.set(-1.3, 0, 0.2); u.armR.rotation.set(-1.3, 0, -0.2);
      u.head.rotation.x = 0.3;
    } else if (c.kind === 'bleed') {  // flat on your back, very still
      lier.rotation.order = 'YXZ'; lier.rotation.set(-Math.PI / 2, Math.PI / 2, 0); lier.position.y = 0.13;
      u.armL.rotation.set(0, 0, -1.1); u.armR.rotation.set(0, 0, 1.1 + (Math.sin(e * 3) > 0.97 ? 0.15 : 0));
      if (c.puddle) c.puddle.scale.setScalar(0.1 + 0.9 * ease(Math.min(1, e / 5)));
    } else if (c.kind === 'stuck') {  // tipped over with the beach chair, flailing
      u.armL.rotation.set(Math.sin(e * 7) * 0.5, 0, -1.2 + Math.sin(e * 9) * 0.6); u.armR.rotation.set(Math.sin(e * 6 + 1) * 0.5, 0, 1.2 + Math.sin(e * 8) * 0.6);
      u.head.rotation.y = Math.sin(e * 5) * 0.3;
    }
    // handheld therapist cam, slowly zooming in (like a kart-race replay)
    cam.position.copy(c.cam).add(V(Math.sin(e * 0.9) * 0.02, Math.sin(e * 1.3) * 0.015, Math.cos(e * 0.7) * 0.02));
    cam.lookAt(c.target.x + Math.sin(e * 0.5) * 0.05, c.target.y, c.target.z);
    cam.fov = baseFov * (1 - 0.22 * ease(Math.min(1, e / 7))); cam.updateProjectionMatrix();
  }

  function getUp() {
    if (session && session.recep) { closeSession(); return; }
    if (mode !== 'seated' || !session || locked) return;
    if (effect && effect.escape) { const f = effect.escape; effect = null; f(); return; }
    const close = meter && meter.alerted;
    stand(session.i);
    if (close) think('…made it.', 2000);
  }
  function stand(i, line) {
    closeSession(); clearTimers(); resetEffects(); roll = 0; vmPose = 'walk';
    const r = roomInfo[i];
    flyTo(r.view.clone(), r.focus, 800, () => { inRoom = i; showPrompt(i, line); });
  }
  el.querySelector('.kcl-again').addEventListener('click', (e) => { e.stopPropagation(); endCut('room'); });
  el.querySelector('.kcl-leave').addEventListener('click', (e) => { e.stopPropagation(); endCut('corridor'); });
  el.addEventListener('click', (e) => { if (e.target.closest('.kcl-escape')) getUp(); });

  el._game = { sit: (i) => { if (mode === 'walk') sit(i); }, goTo: (i) => walk(route(i), roomInfo[i].focus), getUp, walkTo: (x, z, lx, lz) => walk([pos.clone().setY(EYE), V(x, EYE, z)], V(lx, 1.3, lz)), talk: () => openReception(), say: (txt) => { if (session) { addLine('you', txt); respond(txt); } }, drain: (hp = 31) => { if (meter) meter.hp = hp; } };   // handy for testing

  /* ---- start ---- */
  const orbit = { yaw: 0.36, pitch: 1.2, dist: 50, vy: 0, drag: null, moved: 0, pinch: 0, idle: 0 };
  const $start = el.querySelector('.kcl-start'), touches = new Map();
  $start.addEventListener('pointerdown', (e) => { touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); orbit.drag = { x: e.clientX, y: e.clientY }; orbit.moved = 0; $start.setPointerCapture(e.pointerId); $start.classList.add('grabbing'); });
  $start.addEventListener('pointermove', (e) => {
    if (!orbit.drag || mode !== 'intro') return;
    const prev = touches.get(e.pointerId); touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) {                                   // pinch to zoom
      const [a, b] = [...touches.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (orbit.pinch) orbit.dist = Math.max(14, Math.min(85, orbit.dist * orbit.pinch / d)); orbit.pinch = d; orbit.moved = 99; return;
    }
    const dx = e.clientX - orbit.drag.x, dy = e.clientY - orbit.drag.y; orbit.drag = { x: e.clientX, y: e.clientY }; orbit.moved += Math.abs(dx) + Math.abs(dy);
    orbit.yaw -= dx * 0.006; orbit.vy = -dx * 0.006; orbit.pitch = Math.max(0.35, Math.min(1.5, orbit.pitch + dy * 0.004)); orbit.idle = 0;
  });
  const endDrag = (e) => { touches.delete(e.pointerId); if (touches.size < 2) orbit.pinch = 0; $start.classList.remove('grabbing'); const click = orbit.moved < 6; orbit.drag = null; if (click && e.type === 'pointerup') enter(); };
  $start.addEventListener('pointerup', endDrag); $start.addEventListener('pointercancel', endDrag);
  $start.addEventListener('wheel', (e) => { if (mode !== 'intro') return; e.preventDefault(); orbit.dist = Math.max(14, Math.min(85, orbit.dist * (1 + e.deltaY * 0.001))); orbit.idle = 0; }, { passive: false });
  function enter() {
    if (mode !== 'intro') return;
    el.classList.add('kcl-started'); ceilings.forEach((c) => { c.visible = true; });
    cam.clearViewOffset(); scene.background = new THREE.Color(0x141414);
    flyTo(START.clone(), V(0, EYE, -6), 2400, () => { vmPose = 'walk'; whereKey = ''; hint(finePointer ? 'W A S D to walk · drag to look · click a door' : 'drag to look · tap the floor or a door to walk'); }, 3);
   }

  /* ---- input ---- */
  let drag = null, moved = 0; const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; moved = 0; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY }; moved += Math.abs(dx) + Math.abs(dy);
    if ((mode === 'walk' || mode === 'seated') && !locked && !el.classList.contains('kcl-stuck')) { yaw += dx * 0.004; pitch = Math.max(-1.1, Math.min(1.1, pitch + dy * 0.004)); } });
  canvas.addEventListener('pointerup', (e) => {
    const wasDrag = moved > 6; drag = null;
    if (cut) { if (mode === 'replay') showOver(); return; }
    if (wasDrag || mode !== 'walk' || locked) return;
    const rc = canvas.getBoundingClientRect(); ptr.set(((e.clientX - rc.left) / rc.width) * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1); ray.setFromCamera(ptr, cam);
    const hit = ray.intersectObjects(scene.children, true).find((h) => h.object.isMesh && h.object.visible && h.object.material && !h.object.material.transparent);
    if (!hit) return;
    const u = hit.object.userData;
    if (u.door != null && hit.distance < 18) { walk(route(u.door), roomInfo[u.door].focus); return; }
    if (hit.distance > 9) return;
    if (u.chairOf != null && u.chairOf === inRoom) { sit(inRoom); return; }
    if (u.person && inRoom >= 0 && rooms[inRoom].therapist === u.person) { showPrompt(inRoom); return; }
    if (u.person === receptionist && hit.distance < 4.5) { openReception(); return; }
    if (u.floor) {                                         // tap the floor: walk there, if there's a straight way
      const to = V(hit.point.x, EYE, hit.point.z), from = pos.clone().setY(EYE), n = Math.ceil(from.distanceTo(to) / 0.2);
      for (let k = 1; k <= n; k++) { const p = from.clone().lerp(to, k / n); if (!canStand(p.x, p.z)) return; }
      walk([from, to], to.clone().add(to.clone().sub(from).setY(0).normalize().multiplyScalar(3)));
    }
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  const keys = {};
  addEventListener('keydown', (e) => {
    if (!el.classList.contains('kcl-started') || e.metaKey || e.ctrlKey) return;
    const k = e.key.toLowerCase();
    if (cut) { if (mode === 'replay' && !cut.over) { e.preventDefault(); showOver(); } return; }
    if (locked) return;
    if (k === 'escape') { if (mode === 'seated' || (session && session.recep)) { e.preventDefault(); getUp(); } return; }
    if (k === 's' && !e.repeat && mode === 'walk' && inRoom >= 0) { e.preventDefault(); sit(inRoom); return; }
    if (k === 's' && !e.repeat && mode === 'seated') { e.preventDefault(); getUp(); return; }
    if (k === 't' && !e.repeat && mode === 'walk' && recepPrompt && !session) { e.preventDefault(); openReception(); return; }
    if (k === 'enter' && session && (mode === 'seated' || session.recep)) { e.preventDefault(); $input.focus({ preventScroll: true }); return; }
    if (mode === 'walk' && ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { keys[k] = true; e.preventDefault(); }
  });
  addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
  addEventListener('blur', () => Object.keys(keys).forEach((k) => { keys[k] = false; }));

  let baseFov = 60;
  const resize = () => {
    const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
    cam.aspect = vmCam.aspect = w / h; baseFov = w / h < 1 ? 72 : 60; if (mode !== 'replay') cam.fov = baseFov; vmCam.fov = baseFov;
    cam.clearViewOffset();
    cam.updateProjectionMatrix(); vmCam.updateProjectionMatrix();
    // the title always fits the width, whatever font loads
    const $t = el.querySelector('.kcl-title'); $t.style.fontSize = ''; const fs = parseFloat(getComputedStyle($t).fontSize);
    if ($t.scrollWidth > w * 0.95) $t.style.fontSize = (fs * w * 0.95 / $t.scrollWidth) + 'px';
  };
  document.fonts && document.fonts.ready.then(() => resize());
  new ResizeObserver(resize).observe(el); resize();
  const $clock = { set textContent(v) {} };
  const tick = () => { $clock.textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(' ', ''); }; tick(); setInterval(tick, 10000);

  const red = new THREE.Color(0x7a0a14);
  let last = performance.now();
  (function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; const t = now / 1000;
    stepping = !!(anim && anim.step);
    if (staggering) roll = Math.sin(now / 160) * 0.16;
    if (anim) { const k = Math.min(1, (now - anim.t0) / anim.dur); anim.run(k); if (k >= 1) anim.done(); }
    else if (mode === 'replay' && cut) updateCut(now);
    else if (mode === 'intro') {
      // looking down into the building from above, like a cutaway drawing — you can turn it and zoom it
      const portrait = el.clientWidth < el.clientHeight;
      if (!orbit.drag) { orbit.yaw += orbit.vy; orbit.vy *= Math.pow(0.04, dt); orbit.idle += dt; if (orbit.idle > 2.5) orbit.yaw += Math.sin(t * 0.15) * 0.0006; }
      const d = orbit.dist * (portrait ? 1.4 : 1), cp = Math.cos(orbit.pitch);
      cam.position.set(Math.sin(orbit.yaw) * cp * d, Math.sin(orbit.pitch) * d, -4.5 + Math.cos(orbit.yaw) * cp * d);
      cam.lookAt(0, 0, -4.5);
    } else if (mode === 'walk' || mode === 'seated') {
      if (mode === 'walk') {
        const fwd = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0), str = (keys.d ? 1 : 0) - (keys.a ? 1 : 0);
        yaw += ((keys.arrowleft ? 1 : 0) - (keys.arrowright ? 1 : 0)) * dt * 1.8;
        if (fwd || str) {
          stepping = true;
          const sp = 2.6 * dt, sx = -Math.sin(yaw), sz = -Math.cos(yaw), nx = pos.x + (sx * fwd - sz * str) * sp, nz = pos.z + (sz * fwd + sx * str) * sp;
          if (canStand(nx, pos.z)) pos.x = nx;
          if (canStand(pos.x, nz)) pos.z = nz;
          pos.y = EYE + Math.sin(now / 120) * 0.02;
        }
        updateWhere();
      }
      shake *= Math.pow(0.08, dt);
      cam.position.copy(pos).add(V((Math.random() - .5) * shake * 0.05, (Math.random() - .5) * shake * 0.05, 0));
      cam.quaternion.copy(povQuat());
    }
    // doors swing open as you come near
    doors.forEach((d) => {
      const dist = Math.hypot(cam.position.x - d.at.x, cam.position.z - d.at.z);
      const facing = (-Math.sin(yaw)) * (d.at.x - cam.position.x) + (-Math.cos(yaw)) * (d.at.z - cam.position.z) > 0.2 * dist;
      if (!d.pushed && mode !== 'intro' && mode !== 'replay' && dist < 1.9 && facing && !push) { d.pushed = now; push = { t0: now }; }
      if (d.pushed && dist > 3.2) d.pushed = 0;
      const near = d.i === forceDoor || (d.pushed && now - d.pushed > 280);
      d.open += ((near ? 1 : 0) - d.open) * Math.min(1, dt * 4.5);
      d.pivot.rotation.y = -d.side * d.open * 1.5;
    });
    // your arms and legs
    const pose = POSES[vmPose], kk = 1 - Math.pow(0.0008, dt), ph = now / 150;
    if (push && now - push.t0 > 950) push = null;
    for (const name in me.parts) {
      const p = me.parts[name]; let q = pose[name];
      if (vmPose === 'walk' && name.startsWith('arm')) {
        const sgn = name === 'armL' ? 1 : -1, a = stepping ? 1 : 0;
        q = [q[0], q[1] + Math.sin(ph) * 0.016 * sgn * a + Math.sin(t * 1.6) * 0.004, q[2] + Math.cos(ph) * 0.035 * sgn * a, q[3] + Math.sin(ph) * 0.1 * sgn * a, q[4], q[5]];
        if (push && name === 'armR') {                 // reach for the handle, grip, push the door open
          const e = (now - push.t0) / 1000;
          q = e < 0.3 ? [0.14, -0.2, -0.52, 0.2, 0.25, 1.5] : e < 0.65 ? [0.1, -0.16, -0.72, 0.25, 0.1, 1.55] : q;
        }
      }
      p.position.x += (q[0] - p.position.x) * kk; p.position.y += (q[1] - p.position.y) * kk; p.position.z += (q[2] - p.position.z) * kk;
      p.rotation.x += (q[3] - p.rotation.x) * kk; p.rotation.y += (q[4] - p.rotation.y) * kk; p.rotation.z += (q[5] - p.rotation.z) * kk;
    }
    const sw = stepping ? Math.sin(now / 120) : 0;
    me.body.position.set(Math.cos(now / 240) * 0.006 * (stepping ? 1 : 0), sw * 0.012 + Math.sin(t * 1.6) * 0.003, 0);
    me.body.rotation.x = mode === 'seated' ? -(pitch - seatPitch) : 0;          // seated: your legs stay put when you look around
    me.root.position.set((Math.random() - .5) * shake * 0.02, (Math.random() - .5) * shake * 0.02, 0);
    if (el.classList.contains('kcl-stuck')) { me.parts.armL.rotation.z += Math.sin(t * 23) * shake * 0.05; me.parts.armR.rotation.z -= Math.sin(t * 19) * shake * 0.05; }
    me.skin.color.lerpColors(me.skinBase, red, bleed * 0.75); me.trousers.color.lerpColors(me.trBase, red, bleed * 0.6);

    people().forEach((p) => animatePerson(p, t, dt));
    {
      const u = receptionist.userData, hp = new THREE.Vector3(); u.head.getWorldPosition(hp);
      const dx = cam.position.x - hp.x, dz = cam.position.z - hp.z; recepDist = Math.hypot(dx, dz);
      recepStare = Math.max(0, recepStare - dt);
      const watching = mode !== 'intro' && (recepDist < 4.2 || recepStare > 0);
      const want = watching ? Math.max(-1.15, Math.min(1.15, Math.atan2(dx, dz) - receptionist.rotation.y)) : 0;
      u.head.rotation.y += (want - u.head.rotation.y) * Math.min(1, dt * (watching ? 2.5 : 1.2));
      u.head.rotation.x += ((watching ? -0.1 : 0.2) - u.head.rotation.x) * Math.min(1, dt * 2.5);   // chin up at you, or down at the screen
      u.head.rotation.z = watching ? Math.sin(t * 0.7) * 0.03 + 0.06 : 0;
      // her reactions: lean in and stare · sigh, eyes to the ceiling · turn back to the screen and type harder · point you away
      const ra = recepAct, ae = ra ? (now - ra.t0) / 1000 : 99; if (ra && ae > 3.4) recepAct = null;
      const env = ra ? Math.sin(Math.min(1, ae / 3.4) * Math.PI) : 0, kind = ra ? ra.kind : '';
      const typing = !watching || kind === 'turn', point = kind === 'point' ? Math.min(1, env * 1.6) : 0;
      if (kind === 'turn') u.head.rotation.y *= 1 - Math.min(1, env * 1.5);
      if (kind === 'sigh') { u.head.rotation.x = -0.4 * env; u.head.rotation.z = 0.12 * env; }
      u.body.rotation.x = kind === 'stare' ? 0.16 * env : 0;
      u.body.scale.y = 1 + (kind === 'sigh' ? Math.max(0, Math.sin(ae * 2.2)) * 0.045 * env : 0);
      const ty = kind === 'turn' ? 34 : 19;
      u.elbowR.rotation.x = typing ? -1.3 + Math.sin(t * ty + 1) * 0.05 : -1.3;
      u.elbowL.rotation.x = point ? -1.3 * (1 - point) : typing ? -1.3 + Math.sin(t * ty) * 0.05 : -1.3;
      u.armL.rotation.x = -0.3 - 1.05 * point; u.armL.rotation.z = -0.06 - 0.55 * point;
      const nearDesk = recepDist < 2.9 && mode === 'walk' && !session && !locked && inRoom < 0;
      if (nearDesk && !recepPrompt && !$prompt.classList.contains('on')) showRecepPrompt();
      else if (!nearDesk && recepPrompt) hidePrompt();
      if (session && session.recep && recepDist > 3.6) closeSession();
    }
    rooms.forEach((r) => { r.clockHand.rotation.z = -t * 0.6; });
    // move the sun to the room you're in
    const sr = roomAt(cam.position.x, cam.position.z);
    if (sr >= 0 && sr !== sunRoom) { sunRoom = sr; const q = roomInfo[sr]; sun.position.set(q.side * (OUT - 0.2), 2.3, q.zc + 0.5); sun.target.position.set(q.cx - q.side * 0.6, 0, q.zc - 0.6); sun.target.updateMatrixWorld(); }
    vmPass.enabled = mode !== 'intro' && mode !== 'replay' && mode !== 'down';
    bloom.enabled = grade.enabled = mode !== 'intro'; grade.uniforms.uTime.value = t % 10;
    if (mode === 'intro') { renderer.setRenderTarget(null); renderer.clear(); renderer.render(scene, cam); } else composer.render();
    requestAnimationFrame(loop);
  })(last);
}

function start() { document.querySelectorAll('.ks-clinic').forEach((el) => new Clinic(el)); }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
