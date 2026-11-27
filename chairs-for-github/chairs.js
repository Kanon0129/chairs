/* Uncomfortable Chairs: 3D carousel, pop-up swirl and scroll story.
   Put <div class="ks-chairs"></div> where the spinning chair goes,
   and <div class="ks-chair-story"></div> where the scroll section goes. */

import * as THREE from 'https://esm.sh/three@0.170.0';
import { GLTFLoader } from 'https://esm.sh/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'https://esm.sh/three@0.170.0/examples/jsm/environments/RoomEnvironment.js';
import { mergeVertices } from 'https://esm.sh/three@0.170.0/examples/jsm/utils/BufferGeometryUtils.js';

/* ------------------------------------------------------------------
   EDIT HERE: the chairs, in order. Words between *stars* get the
   yellow highlighter.
------------------------------------------------------------------- */
const DEFAULT_CHAIRS = [
  { id: 'beach',  name: 'The Beach Chair',  model: 'models/beach.glb',  image: 'images/beach.webp',
    line: 'Reclining is not relaxing.',
    notes: ['Sits *four inches* off the ground, so getting up is a whole decision.',
            'Woven straps that *print a grid* into the backs of your legs.',
            'Built for one thing: *lying back and thinking about it*.'] },
  { id: 'cafe',   name: 'The Café Chair',   model: 'models/cafe.glb',   image: 'images/cafe.webp',
    line: 'The therapist gets a table. You get a perch.',
    notes: ['*No back.* Nothing to lean on but your own posture.',
            'Bolted into concrete, so *you are not going anywhere*.',
            'Eye level with the person *taking notes about you*.'] },
  { id: 'spiky',  name: 'The Spiky Chair',  model: 'models/spiky.glb',  image: 'images/spiky.webp',
    line: 'Sit down. Slowly.',
    notes: ['*Two hundred* steel spikes, give or take.',
            'Curled arms, so there’s *nowhere to rest your hands* either.',
            'The chair version of *saying what you actually mean*.'] },
  { id: 'wooden', name: 'The Wooden Chair', model: 'models/wooden.glb', image: 'images/wooden.webp',
    line: 'Beautiful from a distance.',
    notes: ['Thirty slats and *thirty gaps* waiting for skin.',
            'Rocks just enough that *you never quite settle*.',
            'Handmade, which makes it *feel rude to complain*.'] },
  { id: 'cuck',   name: 'The Cuck Chair',   model: 'models/cuck.glb',   image: 'images/cuck.webp',
    line: 'A front-row seat to someone else’s bed.',
    notes: ['Faces the bed. *Only* the bed.',
            'Wingbacks block your side view, so *you can’t look away*.',
            'Plush, soft, and *deeply awkward*.'] },
  { id: 'fart',   name: 'The Fart Chair',   model: 'models/fart.glb',   image: 'images/fart.webp',
    line: 'Everyone heard that.',
    notes: ['A folding chair: *the seat of every awkward meeting*.',
            'Comes pre-loaded with a *whoopee cushion*.',
            'Practice *owning a moment* you can’t take back.'] },
];
const CHAIRS = window.KS_CHAIRS || DEFAULT_CHAIRS;
const N = CHAIRS.length;

const BASE = new URL('./', import.meta.url).href;
const url = (p) => (/^(https?:)?\/\//.test(p) || p.startsWith('/') ? p : BASE + p);
const pad = (n) => String(n).padStart(2, '0');
const COUNT = (i) => `${pad(i + 1)} / ${pad(N)}`;
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const marks = (s) => esc(s).replace(/\*(.+?)\*/g, '<mark>$1</mark>');
const inEditor = window.self !== window.top;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- easing + tiny tween engine ---------- */
const ease = {
  inCubic: (k) => k * k * k,
  outCubic: (k) => 1 - Math.pow(1 - k, 3),
  outBack: (k) => { const c = 1.6; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); },
};
const tweens = [];
function tween(ms, fn, done) { tweens.push({ t0: performance.now(), ms, fn, done }); }
function runTweens(now) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i];
    const k = Math.min(1, (now - tw.t0) / tw.ms);
    tw.fn(k);
    if (k >= 1) { tweens.splice(i, 1); tw.done && tw.done(); }
  }
}

/* ---------- models ---------- */
const loader = new GLTFLoader();
const materials = {};
function clay(color = 0xf1f0ec) {
  return materials[color] || (materials[color] = new THREE.MeshPhysicalMaterial({
    color, roughness: 0.42, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.35,
  }));
}
const cache = {};
const ready = {};
function loadModel(i) {
  if (!cache[i]) {
    const c = CHAIRS[i];
    cache[i] = new Promise((res, rej) => loader.load(url(c.model), (g) => res(prep(g.scene, c)), undefined, rej))
      .then((m) => { ready[i] = true; return m; });
  }
  return cache[i];
}
function prep(root, c) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (!o.geometry.attributes.normal) {           // these exports are shape-only: smooth them
      const g = mergeVertices(o.geometry);
      g.computeVertexNormals();
      o.geometry = g;
    }
    const m = o.material;
    if (!m || !m.map) o.material = clay(c.color);   // textured exports keep their own look
  });
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  root.position.sub(box.getCenter(new THREE.Vector3()));
  const wrap = new THREE.Group();
  wrap.add(root);
  wrap.scale.setScalar(2.3 / Math.max(size.x, size.y, size.z));
  const hit = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), new THREE.MeshBasicMaterial({ visible: false }));
  hit.name = 'hit';
  wrap.add(hit);
  return wrap;
}

/* ---------- shared 3D setup ---------- */
function makeRenderer(canvas) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  r.setPixelRatio(Math.min(devicePixelRatio, 2));
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  r.outputColorSpace = THREE.SRGBColorSpace;
  return r;
}
function makeScene(renderer) {
  const s = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(3, 5, 4); s.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 2.2); rim.position.set(-4, 2, -5); s.add(rim);
  s.add(new THREE.AmbientLight(0xffffff, 0.25));
  return s;
}
function fitCamera(cam, w, h, base = 7) {
  cam.aspect = w / h;
  const need = 3.1 / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * cam.aspect);
  cam.position.set(0, 1.1, Math.max(base, need));
  cam.lookAt(0, 0, 0);
  cam.updateProjectionMatrix();
}

/* =================================================================
   1. HERO: floating chair with arrows
================================================================= */
function Hero(el, pop) {
  el.classList.add('kc-hero');
  el.innerHTML = `
    <div class="kc-glow"></div>
    <canvas class="kc-canvas" aria-label="3D chair, click to open"></canvas>
    <button class="kc-arrow kc-prev" aria-label="Previous chair"><svg viewBox="0 0 24 48"><polyline points="18,4 6,24 18,44"/></svg></button>
    <button class="kc-arrow kc-next" aria-label="Next chair"><svg viewBox="0 0 24 48"><polyline points="6,4 18,24 6,44"/></svg></button>
    <div class="kc-label"><span class="kc-count"></span><span class="kc-pill"></span><span class="kc-hint">Click the chair</span></div>
    <div class="kc-loading">Loading</div>`;
  const fb = el.closest('.fe-block');
  if (fb) {                                          // fill the whole Squarespace block
    const fit = () => { el.style.height = fb.clientHeight + 'px'; };
    fit(); new ResizeObserver(fit).observe(fb);
  }
  const canvas = el.querySelector('canvas');
  const renderer = makeRenderer(canvas);
  const scene = makeScene(renderer);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const $count = el.querySelector('.kc-count'), $pill = el.querySelector('.kc-pill'), $load = el.querySelector('.kc-loading');

  let index = 0, cur = null, busy = false, visible = true, spin = 0, vel = 0;
  const pivots = {};
  const pivot = (i) => loadModel(i).then((tpl) => pivots[i] || (pivots[i] = new THREE.Group().add(tpl.clone())));

  function label() { $count.textContent = COUNT(index); $pill.textContent = CHAIRS[index].name; }

  async function show(i, dir = 1) {
    if (busy) return;
    busy = true;
    $load.classList.toggle('on', !ready[i]);
    let next;
    try { next = await pivot(i); } catch (e) { $load.textContent = 'Could not load'; busy = false; return; }
    $load.classList.remove('on');
    const prev = cur;
    if (prev) {
      tween(600, (k) => {
        const e = ease.inCubic(k);
        prev.position.x = -dir * 4 * e;
        prev.scale.setScalar(1 - 0.6 * e);
      }, () => scene.remove(prev));
      spin = 9;
    }
    index = i; label();
    next.position.set(dir * 4, 0, 0);
    next.scale.setScalar(prev ? 0.4 : 0.001);
    next.rotation.set(0, -dir * 1.2, 0);
    scene.add(next); cur = next;
    tween(prev ? 900 : 1200, (k) => {
      const e = prev ? ease.outCubic(k) : ease.outBack(k);
      next.position.x = prev ? dir * 4 * (1 - e) : 0;
      next.scale.setScalar(prev ? 0.4 + 0.6 * e : Math.max(0.001, e));
    }, () => { busy = false; });
    loadModel((i + 1) % N); loadModel((i + N - 1) % N);   // warm up the neighbours
  }
  const go = (d) => show((index + d + N) % N, d);
  el.querySelector('.kc-prev').addEventListener('click', () => go(-1));
  el.querySelector('.kc-next').addEventListener('click', () => go(1));
  el.tabIndex = 0;
  el.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') go(1);
    if (e.key === 'ArrowLeft') go(-1);
    if (e.key === 'Enter') pop.open(index);
  });

  /* drag to turn, click to open */
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  let down = null;
  function over(e) {
    if (!cur) return false;
    const r = canvas.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, cam);
    return ray.intersectObject(cur.getObjectByName('hit')).length > 0;
  }
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, last: e.clientX, drag: false }; });
  addEventListener('pointermove', (e) => {
    if (down) {
      if (Math.abs(e.clientX - down.x) > 6) down.drag = true;
      if (down.drag && cur) { vel = (e.clientX - down.last) * 0.012; cur.rotation.y += vel; }
      down.last = e.clientX;
    } else if (e.target === canvas) {
      canvas.style.cursor = over(e) ? 'pointer' : '';
    }
  });
  addEventListener('pointerup', (e) => {
    if (down && !down.drag && e.target === canvas && over(e) && !busy) pop.open(index);
    down = null;
  });

  new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(el);
  const resize = () => {
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); fitCamera(cam, w, h);
  };
  new ResizeObserver(resize).observe(el); resize();

  let last = performance.now();
  this.frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!visible || pop.isOpen) return;
    const t = now / 1000;
    spin *= Math.pow(0.04, dt); vel *= Math.pow(0.02, dt);
    for (const c of scene.children) {
      if (!c.isGroup) continue;
      c.position.y = Math.sin(t * 1.3) * 0.08;
      c.rotation.x = Math.sin(t * 0.6) * 0.05;
      c.rotation.z = Math.sin(t * 0.8) * 0.035;
      if (!down) c.rotation.y += dt * (reduceMotion ? 0.15 : 0.45 + spin) + vel;
    }
    renderer.render(scene, cam);
  };
  label(); show(0);
}

/* =================================================================
   2. POP-UP: the chair swirls into the middle of the screen
================================================================= */
function Pop() {
  const el = document.createElement('div');
  el.className = 'kc-pop';
  el.innerHTML = `
    <canvas></canvas>
    <button class="kc-pop-close" aria-label="Close"></button>
    <div class="kc-pop-ui">
      <div class="kc-pop-count"></div>
      <h2 class="kc-pop-title"></h2>
      <p class="kc-pop-line"></p>
    </div>
    <button class="kc-pop-more">More <span>↓</span></button>`;
  document.body.appendChild(el);
  const canvas = el.querySelector('canvas');
  let renderer, scene, cam, model = null, t0 = 0, closing = 0, index = 0, spinBoost = 0, vel = 0, down = null;
  let pts, P, base;
  this.isOpen = false;

  function setup() {
    renderer = makeRenderer(canvas);
    scene = makeScene(renderer);
    cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    // the swirl: a tornado of glowing dust around the chair
    const n = 2600; P = new Float32Array(n * 3); base = [];
    const col = new Float32Array(n * 3), yellow = new THREE.Color(0xece93a);
    for (let i = 0; i < n; i++) {
      let r, y;
      if (i % 10 < 7) {                               // a flat ring orbiting the chair
        r = 1.5 + Math.pow(Math.random(), 1.6) * 1.3;
        y = -0.35 + (Math.random() - 0.5) * 0.12 * r;
      } else {                                        // and a few spirals rising up around it
        y = -1.3 + Math.random() * 2.8;
        r = 1.35 + Math.random() * 0.25;
      }
      base.push({ a: Math.random() * Math.PI * 2, r, y, w: 0.6 + Math.random() * 0.6 });
      const c = Math.random() < 0.14 ? yellow : new THREE.Color(1, 1, 1);
      col.set([c.r, c.g, c.b], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const dot = document.createElement('canvas'); dot.width = dot.height = 64;
    const x = dot.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    pts = new THREE.Points(g, new THREE.PointsMaterial({
      size: 0.06, map: new THREE.CanvasTexture(dot), vertexColors: true, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9,
    }));
    scene.add(pts);
    const resize = () => { renderer.setSize(innerWidth, innerHeight, false); fitCamera(cam, innerWidth, innerHeight, 7); cam.position.y = 1.6; cam.lookAt(0, 0.05, 0); };
    addEventListener('resize', resize); resize();

    canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, last: e.clientX, drag: false }; });
    addEventListener('pointermove', (e) => {
      if (!down || !model) return;
      if (Math.abs(e.clientX - down.x) > 6) down.drag = true;
      if (down.drag) { vel = (e.clientX - down.last) * 0.012; model.rotation.y += vel; }
      down.last = e.clientX;
    });
    addEventListener('pointerup', () => { if (down && !down.drag) spinBoost = 14; down = null; });
  }

  this.open = async (i) => {
    if (this.isOpen) return;
    if (!renderer) setup();
    index = i;
    const c = CHAIRS[i];
    el.querySelector('.kc-pop-count').textContent = COUNT(i);
    el.querySelector('.kc-pop-title').textContent = c.name;
    el.querySelector('.kc-pop-line').innerHTML = marks(c.line || '');
    el.querySelector('.kc-pop-more').style.display = document.getElementById('kc-item-' + c.id) ? '' : 'none';
    this.isOpen = true; closing = 0;
    document.documentElement.classList.add('kc-lock');
    el.classList.add('open');
    const tpl = await loadModel(i);
    if (model) scene.remove(model);
    model = tpl.clone();
    model.scale.setScalar(0.001);
    scene.add(model);
    t0 = performance.now(); spinBoost = 0;
  };
  this.close = (then) => {
    if (!this.isOpen || closing) return;
    closing = performance.now();
    el.classList.remove('open');
    setTimeout(() => {
      this.isOpen = false; closing = 0;
      if (model) { scene.remove(model); model = null; }
      document.documentElement.classList.remove('kc-lock');
      then && then();
    }, 550);
  };
  el.querySelector('.kc-pop-close').addEventListener('click', () => this.close());
  el.querySelector('.kc-pop-more').addEventListener('click', () => {
    const target = document.getElementById('kc-item-' + CHAIRS[index].id);
    this.close(() => target && target.scrollIntoView({ behavior: 'smooth' }));
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') this.close(); });

  let last = performance.now();
  this.frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!this.isOpen || !renderer) return;
    const k = (now - t0) / 1000;                       // seconds since it popped
    const out = closing ? Math.min(1, (now - closing) / 450) : 0;
    spinBoost *= Math.pow(0.05, dt); vel *= Math.pow(0.02, dt);
    if (model) {
      const grow = ease.outBack(Math.min(1, k / 1.1));
      model.scale.setScalar(Math.max(0.001, grow * (1 - ease.inCubic(out))));
      model.position.y = -1.6 * (1 - ease.outCubic(Math.min(1, k / 1.1))) + Math.sin(now / 760) * 0.07;
      model.rotation.x = 0.06 + Math.sin(now / 1600) * 0.04;
      const speed = 0.35 + 24 * Math.exp(-k * 2.4) + spinBoost + out * 20;
      if (!down || !down.drag) model.rotation.y += speed * dt + vel;
    }
    // swirl pulls in from far away, then keeps circling
    const pull = 1 + 4 * Math.exp(-k * 2.2) + out * 4;
    const whirl = 1 + 7 * Math.exp(-k * 1.6) + out * 6;
    for (let i = 0; i < base.length; i++) {
      const b = base[i];
      b.a += dt * b.w * whirl / b.r * 1.4;
      const r = b.r * pull;
      P[i * 3] = Math.cos(b.a) * r;
      P[i * 3 + 1] = b.y + Math.sin(b.a * 2 + b.r) * 0.06;
      P[i * 3 + 2] = Math.sin(b.a) * r;
    }
    pts.geometry.attributes.position.needsUpdate = true;
    pts.material.opacity = 0.9 * Math.min(1, k * 1.5) * (1 - out);
    renderer.render(scene, cam);
  };
}

/* =================================================================
   3. STORY: one pinned black stage per chair, notes float in on scroll
================================================================= */
function Story(el) {
  if (inEditor) {
    el.innerHTML = '<div class="kc-editor-note">Chair scroll section shows on the live site</div>';
    return;
  }
  const sec = el.closest('section.page-section');
  if (sec && el.closest('.fe-block')) sec.after(el);   // step out of the grid so it can be as tall as it needs
  el.classList.add('kc-story');
  el.innerHTML = CHAIRS.map((c, i) => `
    <section class="kc-item" id="kc-item-${c.id}" style="--h:${(c.notes.length + 2) * 75}vh">
      <div class="kc-stick">
        <div class="kc-meta"><span>${COUNT(i)}</span><span>${esc(c.name)}</span></div>
        <div class="kc-stage"><div class="kc-frame">
          <img class="kc-img kc-a" src="${url(c.image)}" alt="${esc(c.name)}" loading="lazy">
        </div></div>
        <div class="kc-notes">${c.notes.map((n, k) => `<p class="kc-note kc-n${k}"><span class="kc-nk">${pad(k + 1)}</span>${marks(n)}</p>`).join('')}</div>
      </div>
    </section>`).join('');

  // sticky breaks if a parent clips overflow, so pin by hand there
  let jsPin = false;
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const s = getComputedStyle(p);
    if (/(hidden|auto|scroll|clip)/.test(s.overflow + s.overflowY + s.overflowX)) { jsPin = true; break; }
  }
  el.classList.toggle('kc-jspin', jsPin);

  const items = [...el.querySelectorAll('.kc-item')].map((it) => ({
    it, stick: it.querySelector('.kc-stick'), notes: [...it.querySelectorAll('.kc-note')],
  }));
  let queued = false;
  function update() {
    queued = false;
    const vh = innerHeight;
    for (const o of items) {
      const r = o.it.getBoundingClientRect();
      if (r.bottom < -vh || r.top > vh * 2) continue;
      const span = r.height - vh;
      const p = Math.min(1, Math.max(0, -r.top / span));
      o.it.style.setProperty('--p', p.toFixed(4));
      if (jsPin) o.stick.style.transform = `translateY(${Math.min(span, Math.max(0, -r.top))}px)`;
      const n = o.notes.length;
      let curK = -1;
      o.notes.forEach((nt, k) => {
        const on = p > 0.08 + (k * 0.8) / n;
        nt.classList.toggle('on', on);
        if (on) curK = k;
      });
      o.notes.forEach((nt, k) => nt.classList.toggle('cur', k === curK));
    }
  }
  const q = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  addEventListener('scroll', q, { passive: true });
  addEventListener('resize', q);
  update();
}

/* ---------- start ---------- */
function start() {
  const heroes = document.querySelectorAll('.ks-chairs');
  const stories = document.querySelectorAll('.ks-chair-story');
  stories.forEach((s) => new Story(s));
  if (!heroes.length) return;
  const pop = new Pop();
  const hs = [...heroes].map((h) => new Hero(h, pop));
  const loop = (now) => { runTweens(now); hs.forEach((h) => h.frame(now)); pop.frame(now); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
