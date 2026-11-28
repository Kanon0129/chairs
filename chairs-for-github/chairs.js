/* Uncomfortable Chairs: floating 3D carousel + pop-up item box.
   Put <div class="ks-chairs"></div> where the carousel goes. */

import * as THREE from 'https://esm.sh/three@0.170.0';
import { GLTFLoader } from 'https://esm.sh/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'https://esm.sh/three@0.170.0/examples/jsm/environments/RoomEnvironment.js';
import { mergeVertices } from 'https://esm.sh/three@0.170.0/examples/jsm/utils/BufferGeometryUtils.js';

/* ------------------------------------------------------------------
   EDIT HERE: the chairs, in order.
   level = discomfort level out of 10.
------------------------------------------------------------------- */
const DEFAULT_CHAIRS = [
  { id: 'folding', name: 'The standard folding chair', level: 6,
    model: '../fart-full.glb', full: '../fart-full.glb', image: 'images/folding.webp',
    text: 'It’d be convenient not to dig into why you react the way you do. But guess what? This folding chair was convenient too, and look how hard it is on your arse. Put the work in on this seat now and you might be more comfortable in the future.' },
  { id: 'beach', name: 'The beach chair', level: 5,
    model: 'models/beach.glb', full: '../beach-full.glb', image: 'images/beach.webp',
    text: 'Need to talk about the growing gap between you and Sarah? This chair has some too! Tell your therapist what happened while trying not to accidentally push your hands through the gaps in this seat.' },
  { id: 'cafe', name: 'The fancy café chair', level: 6,
    model: 'models/cafe.glb', full: '../cafe-full.glb', image: 'images/cafe.webp',
    text: 'Designed to make you question where you’re supposed to sit, these chairs are perfect for unpacking awkward topics. Confess you used to fancy your sister while you and your therapist awkwardly ignore the fact that you’re sitting on the table because you thought it was the chair.' },
  { id: 'spiky', name: 'The spiky chair', level: 9,
    model: 'models/spiky.glb', full: '../spiky-full.glb', image: 'images/spiky.webp',
    text: 'This one’s for the dissecting the real painful stuff. Get talking about touchy-feely topics like your past while the chair pokes you from every angle. If you start getting teary-eyed, just blame it on the physical pain of sitting on the chair!' },
  { id: 'wooden', name: 'The contemporary wavy wooden art chair', level: 7,
    model: 'models/wooden.glb', full: '../wooden-full.glb', image: 'images/wooden.webp',
    text: 'This chair might be nice to look at, but you’ll soon figure out it’s not particularly interested in making sitting easy for you. Maybe it’ll teach you a thing or two about leaving things that aren’t serving you.' },
  { id: 'cuck', name: 'The cuck chair', level: 8,
    model: 'models/cuck.glb', full: '../cuck-full.glb', image: 'images/cuck.webp',
    text: 'If you’re a control freak, this chair is going to be a hard one for you (no pun intended). Perfect for practising letting go of the situation and leaving it in other people’s hands, because sometimes the wise thing to do is sit back and watch. Keep your hands on the gear stick n just enjoy the ride mannn.' },
];
const CHAIRS = window.KS_CHAIRS || DEFAULT_CHAIRS;
const N = CHAIRS.length;

/* In the carousel the chairs are plain white "locked" shapes.
   Their real materials only show inside the pop-up box. */
const WHITE_IN_CAROUSEL = true;

/* bump this number whenever you upload new model files */
const MODEL_VERSION = 2;

const BASE = new URL('./', import.meta.url).href;
const url = (p) => (/^(https?:)?\/\//.test(p) || p.startsWith('/') ? p : new URL(p, BASE).href);
const pad = (n) => String(n).padStart(2, '0');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- which chairs have been explored ---------- */
const KEY = 'kc-unlocked';
let unlocked = [];
try { unlocked = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) {}
const isUnlocked = (i) => unlocked.includes(CHAIRS[i].id);
function unlock(i) {
  if (isUnlocked(i)) return;
  unlocked.push(CHAIRS[i].id);
  try { localStorage.setItem(KEY, JSON.stringify(unlocked)); } catch (e) {}
}

/* ---------- easing + tween ---------- */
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
const whiteMat = new THREE.MeshPhysicalMaterial({ color: 0xf4f3ef, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.35 });
const cache = {}, ready = {};
// plain = the white preview model, full = the textured one for the pop-up
function loadModel(i, kind = 'plain') {
  const file = kind === 'full' ? (CHAIRS[i].full || CHAIRS[i].model) : CHAIRS[i].model;
  const key = kind + i;
  if (!cache[key]) {
    cache[key] = new Promise((res, rej) => loader.load(url(file) + '?v=' + MODEL_VERSION, (g) => res(prep(g.scene)), undefined, rej))
      .then((m) => { ready[key] = true; return m; });
  }
  return cache[key];
}
function prep(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (!o.geometry.attributes.normal) {               // shape-only exports: smooth them
      const g = mergeVertices(o.geometry); g.computeVertexNormals(); o.geometry = g;
    }
    const m = o.material;
    if (!m || (!m.map && !o.geometry.attributes.color)) o.material = whiteMat;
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
/* the "colour pours in" effect: everything above uCut is still white,
   with a glowing line where the colour is arriving */
const reveal = { uCut: { value: -10 }, uGlow: { value: 0 } };
function revealMat(m) {
  const r = m.clone();
  r.onBeforeCompile = (sh) => {
    sh.uniforms.uCut = reveal.uCut; sh.uniforms.uGlow = reveal.uGlow;
    sh.vertexShader = 'varying float vKcY;\n' + sh.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n  vKcY = (modelMatrix * vec4(transformed, 1.0)).y;');
    sh.fragmentShader = 'uniform float uCut;\nuniform float uGlow;\nvarying float vKcY;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
  float kcWhite = smoothstep(uCut - 0.22, uCut + 0.22, vKcY);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.95, 0.93), kcWhite);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += vec3(1.0, 0.96, 0.62) * (1.0 - smoothstep(0.0, 0.06, abs(vKcY - uCut))) * uGlow;`);
  };
  r.customProgramCacheKey = () => 'kc-reveal';
  return r;
}
function revealClone(tpl) {
  const c = tpl.clone();
  c.traverse((o) => { if (o.isMesh && o.name !== 'hit') o.material = revealMat(o.material); });
  return c;
}
function whiteClone(tpl) {
  const c = tpl.clone();
  c.traverse((o) => { if (o.isMesh && o.name !== 'hit') o.material = whiteMat; });
  return c;
}

function makeRenderer(canvas) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  r.setPixelRatio(Math.min(devicePixelRatio, 2));
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.outputColorSpace = THREE.SRGBColorSpace;
  return r;
}
function makeScene(renderer) {
  const s = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  const key = new THREE.DirectionalLight(0xffffff, 1.5); key.position.set(3, 5, 4); s.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 1.8); rim.position.set(-4, 2, -5); s.add(rim);
  s.add(new THREE.AmbientLight(0xffffff, 0.25));
  return s;
}
function fitCamera(cam, w, h, dist = 7, width = 3.1) {
  cam.aspect = w / h;
  const need = width / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * cam.aspect);
  cam.position.set(0, 1.1, Math.max(dist, need));
  cam.lookAt(0, 0, 0);
  cam.updateProjectionMatrix();
}
function levelBar(level) {
  return `<div class="kc-level"><span class="kc-level-label">Discomfort level</span>
    <span class="kc-bar" style="--l:${level / 10}"><b></b></span>
    <span class="kc-level-num">${level}/10</span></div>`;
}

/* =================================================================
   1. CAROUSEL: floating chair, dotted frame, inventory slots
================================================================= */
function Hero(el, pop) {
  const self = this;
  el.classList.add('kc-hero');
  el.innerHTML = `
    <div class="kc-view">
      <div class="kc-shadow"></div>
      <canvas class="kc-canvas" aria-label="3D chair, click to explore"></canvas>
      <button class="kc-arrow kc-prev" aria-label="Previous chair"><svg viewBox="0 0 24 48"><polyline points="18,4 6,24 18,44"/></svg></button>
      <button class="kc-arrow kc-next" aria-label="Next chair"><svg viewBox="0 0 24 48"><polyline points="6,4 18,24 6,44"/></svg></button>
      <div class="kc-loading">Loading</div>
    </div>
    <div class="kc-inv">
      <div class="kc-inv-name"></div>
      <div class="kc-hint">Click to preview</div>
    </div>`;
  const fb = el.closest('.fe-block');
  if (fb) { const fit = () => { el.style.height = fb.clientHeight + 'px'; }; fit(); new ResizeObserver(fit).observe(fb); }

  const view = el.querySelector('.kc-view'), canvas = el.querySelector('canvas'), shadow = el.querySelector('.kc-shadow');
  const renderer = makeRenderer(canvas), scene = makeScene(renderer);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const $load = el.querySelector('.kc-loading'), $name = el.querySelector('.kc-inv-name');

  let index = 0, cur = null, busy = false, visible = true, spin = 0, vel = 0, down = null;
  const pivots = {};
  const pivot = (i) => loadModel(i).then((tpl) => pivots[i] || (pivots[i] = new THREE.Group().add(WHITE_IN_CAROUSEL ? whiteClone(tpl) : tpl.clone())));

  this.label = () => {
    $name.textContent = CHAIRS[index].name;
    el.dispatchEvent(new CustomEvent('kc-change', { detail: index, bubbles: true }));
  };

  async function show(i, dir = 1) {
    if (busy || (cur && i === index)) return;
    busy = true;
    $load.classList.toggle('on', !ready['plain' + i]);
    let next;
    try { next = await pivot(i); } catch (e) { $load.textContent = 'Could not load'; busy = false; return; }
    $load.classList.remove('on');
    const prev = cur;
    if (prev) {
      tween(600, (k) => { const e = ease.inCubic(k); prev.position.x = -dir * 4 * e; prev.scale.setScalar(1 - 0.6 * e); },
        () => scene.remove(prev));
      spin = 9;
    }
    index = i; self.label();
    next.position.set(prev ? dir * 4 : 0, 0, 0);
    next.scale.setScalar(prev ? 0.4 : 0.001);
    next.rotation.set(0, -dir * 1.2, 0);
    scene.add(next); cur = next;
    tween(prev ? 900 : 1200, (k) => {
      const e = prev ? ease.outCubic(k) : ease.outBack(k);
      if (prev) next.position.x = dir * 4 * (1 - e);
      next.scale.setScalar(prev ? 0.4 + 0.6 * e : Math.max(0.001, e));
    }, () => { busy = false; });
    setTimeout(() => { if (index === i) loadModel(i, 'full'); }, 1200);   // get the textured one ready
    loadModel((i + 1) % N); loadModel((i + N - 1) % N);
  }
  const go = (d) => show((index + d + N) % N, d);
  this.goTo = (i) => show(i, i > index ? 1 : -1);
  // where the chair is on screen right now, so the pop-up can pick it up from exactly there
  this.snapshot = () => {
    if (!cur) return null;
    const r = canvas.getBoundingClientRect();
    const wp = cur.getWorldPosition(new THREE.Vector3());
    const v = wp.clone().project(cam);
    const dist = cam.position.distanceTo(wp);
    return {
      x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height,
      ppu: r.height / (2 * dist * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))),
      rot: cur.rotation.clone(),
    };
  };
  this.hide = (on) => { canvas.style.visibility = on ? 'hidden' : ''; shadow.style.visibility = on ? 'hidden' : ''; };
  this.setRotation = (rot) => { if (cur) cur.rotation.copy(rot); };
  el.querySelector('.kc-prev').addEventListener('click', () => go(-1));
  el.querySelector('.kc-next').addEventListener('click', () => go(1));
  el.tabIndex = 0;
  el.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') go(1);
    if (e.key === 'ArrowLeft') go(-1);
    if (e.key === 'Enter' && e.target === el) pop.open(index, self);
  });

  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  function over(e) {
    if (!cur) return false;
    const r = canvas.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, cam);
    return ray.intersectObject(cur.getObjectByName('hit')).length > 0;
  }
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, last: e.clientX, drag: false }; });
  addEventListener('pointermove', (e) => {
    if (down) {
      if (Math.abs(e.clientX - down.x) > 6) down.drag = true;
      if (down.drag && cur) { vel = (e.clientX - down.last) * 0.012; cur.rotation.y += vel; }
      down.last = e.clientX;
    } else if (e.target === canvas) canvas.style.cursor = over(e) ? 'pointer' : '';
  });
  addEventListener('pointerup', (e) => {
    if (down && !down.drag && e.target === canvas && over(e) && !busy) pop.open(index, self);
    down = null;
  });

  new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(el);
  const resize = () => {
    const w = view.clientWidth, h = view.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); fitCamera(cam, w, h);
  };
  new ResizeObserver(resize).observe(view); resize();

  let last = performance.now();
  this.frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!visible || pop.isOpen) return;
    const t = now / 1000, bob = Math.sin(t * 1.3);
    spin *= Math.pow(0.04, dt); vel *= Math.pow(0.02, dt);
    for (const c of scene.children) {
      if (!c.isGroup) continue;
      c.position.y = 0.06 + bob * 0.09;
      c.rotation.x = Math.sin(t * 0.6) * 0.05;
      c.rotation.z = Math.sin(t * 0.8) * 0.035;
      if (!down) c.rotation.y += dt * (reduceMotion ? 0.15 : 0.45 + spin) + vel;
    }
    shadow.style.transform = `translateX(-50%) scale(${1 - bob * 0.12})`;
    shadow.style.opacity = 0.32 - bob * 0.08;
    renderer.render(scene, cam);
  };
  this.label(); show(0);
}

/* =================================================================
   2. POP-UP: full-bleed black universe.
      1. the same white chair lifts out of the preview and glides to the centre
      2. the colour pours up through it
      3. then everything goes black and the text appears
      Scrolling: the universe stays, the photo slides up over it.
      Closing plays it backwards: colour drains, chair glides home.
================================================================= */
function Pop(onChange) {
  const pop = this;
  const el = document.createElement('div');
  el.className = 'kc-pop';
  el.innerHTML = `
    <div class="kc-universe"></div>
    <canvas class="kc-pop-canvas"></canvas>
    <figure class="kc-card"><img alt=""></figure>
    <div class="kc-copy"><p class="kc-desc"></p></div>
    <div class="kc-title"><h2 class="kc-name"></h2><div class="kc-title-level"></div></div>`;
  document.body.appendChild(el);
  const canvas = el.querySelector('canvas'), card = el.querySelector('.kc-card');
  const PAGES = 2, FLY = 900, COLOUR = 1300, DRAIN = 450;
  const HOME = new THREE.Vector3(0, 0.15, 0);
  let page = 0, lockUntil = 0, wheelSum = 0, touchY = null;
  let renderer, scene, cam, model = null, index = 0, token = 0, hero = null;
  let fly = null, settledAt = 0, fullReady = false, colourAt = 0, closing = 0, shown = false;
  let spinBoost = 0, vel = 0, down = null;
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  const easeIO = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  this.isOpen = false;

  const setup = () => {
    renderer = makeRenderer(canvas); scene = makeScene(renderer);
    cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    const resize = () => { renderer.setSize(innerWidth, innerHeight, false); fitCamera(cam, innerWidth, innerHeight, 7.4, 3.2); };
    addEventListener('resize', resize); resize();
    canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, last: e.clientX, drag: false }; });
    addEventListener('pointermove', (e) => {
      if (!this.isOpen) return;
      if (!down) { canvas.style.cursor = onChair(e) ? 'grab' : 'zoom-out'; return; }
      if (!model || fly) return;
      if (Math.abs(e.clientX - down.x) > 6) down.drag = true;
      if (down.drag) { vel = (e.clientX - down.last) * 0.012; model.rotation.y += vel; }
      down.last = e.clientX;
    });
    addEventListener('pointerup', (e) => {
      if (!down) return;
      const wasDrag = down.drag; down = null;
      if (wasDrag || e.target !== canvas) return;
      if (page === 0 && onChair(e)) spinBoost = 10;      // click the chair: give it a spin
      else this.close();                                  // click the empty universe: go back
    });
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (performance.now() < lockUntil) { wheelSum = 0; return; }
      wheelSum += e.deltaY;
      if (Math.abs(wheelSum) > 30) { goPage(page + Math.sign(wheelSum)); wheelSum = 0; }
    }, { passive: false });
    el.addEventListener('touchstart', (e) => { touchY = e.touches[0].clientY; }, { passive: true });
    el.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
    el.addEventListener('touchend', (e) => {
      if (touchY === null) return;
      const dy = touchY - e.changedTouches[0].clientY; touchY = null;
      if (Math.abs(dy) > 40) goPage(page + Math.sign(dy));
    });
  }
  function onChair(e) {
    if (!model || page !== 0) return false;
    ptr.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ptr, cam);
    const hit = model.getObjectByName('hit');
    return !!hit && ray.intersectObject(hit).length > 0;
  }
  function goPage(k) {
    k = Math.max(0, Math.min(PAGES - 1, k));
    if (k === page || !el.classList.contains('ready')) return;
    page = k; lockUntil = performance.now() + 900;
    el.classList.toggle('kc-p2', k === 1);
  }
  // turn a spot on the page (from the preview) into a place + size in the pop-up's 3D space
  function fromScreen(snap) {
    if (!snap) return { pos: HOME.clone().setY(-2), scale: 0.001 };
    const z = new THREE.Vector3(0, 0, 0).project(cam).z;
    const pos = new THREE.Vector3((snap.x / innerWidth) * 2 - 1, -(snap.y / innerHeight) * 2 + 1, z).unproject(cam);
    const ppu = innerHeight / (2 * cam.position.length() * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)));
    return { pos, scale: snap.ppu / ppu };
  }
  function swapIn(m) {            // replace the model but keep exactly where/how it is
    if (model) { m.position.copy(model.position); m.rotation.copy(model.rotation); m.scale.copy(model.scale); scene.remove(model); }
    model = m; scene.add(m);
  }

  this.open = async (i, h) => {
    if (this.isOpen) return;
    if (!renderer) setup();
    const my = ++token;
    index = i; hero = h; page = 0; fly = null; settledAt = 0; fullReady = false; colourAt = 0; closing = 0; shown = false;
    const c = CHAIRS[i];
    const $n = el.querySelector('.kc-name');
    $n.textContent = c.name;
    el.querySelector('.kc-title-level').innerHTML = levelBar(c.level);
    el.querySelector('.kc-desc').textContent = c.text;
    const img = card.querySelector('img'); img.src = url(c.image); img.alt = c.name;
    el.classList.remove('kc-p2', 'ready');
    el.classList.add('active');
    // shrink the title until its longest word fits the left lane
    let size = Math.min(innerWidth * 0.046, 120);
    $n.style.setProperty('--kc-namesize', size + 'px');
    while (size > 22 && $n.scrollWidth > $n.parentElement.clientWidth + 1) { size -= 2; $n.style.setProperty('--kc-namesize', size + 'px'); }
    this.isOpen = true;
    document.documentElement.classList.add('kc-lock');
    requestAnimationFrame(() => el.classList.add('open'));
    unlock(i); onChange && onChange();

    // 1. pick up the very same white chair from the preview
    const snap = hero && hero.snapshot();
    const start = fromScreen(snap);
    const plain = await loadModel(i);
    if (my !== token) return;
    const m = whiteClone(plain);
    m.position.copy(start.pos); m.scale.setScalar(start.scale);
    if (snap) m.rotation.copy(snap.rot);
    swapIn(m);
    fly = { t0: performance.now(), from: start, to: { pos: HOME.clone(), scale: 1 } };
    // swap in the textured one (still white) as soon as it's here
    loadModel(i, 'full').then((tpl) => { if (my === token && !closing) { swapIn(revealClone(tpl)); fullReady = true; } });
  };

  this.close = () => {
    if (!this.isOpen || closing) return;
    closing = performance.now();
    el.classList.remove('ready', 'kc-p2', 'open');
    page = 0;
    const back = fromScreen(hero && hero.snapshot());
    if (model) fly = { t0: closing + DRAIN * 0.6, from: { pos: model.position.clone(), scale: model.scale.x }, to: back, home: true };
  };
  function finishClose() {
    if (hero) { hero.setRotation(model.rotation); hero.hide(false); }
    scene.remove(model); model = null; fly = null;
    el.classList.remove('active');
    document.documentElement.classList.remove('kc-lock');
    pop.isOpen = false;
  }
  addEventListener('keydown', (e) => {
    if (!this.isOpen) return;
    if (e.key === 'Escape') this.close();
    if (['ArrowDown', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); goPage(page + 1); }
    if (['ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); goPage(page - 1); }
  });

  let last = performance.now();
  this.frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!this.isOpen || !renderer || !model) return;
    spinBoost *= Math.pow(0.05, dt); vel *= Math.pow(0.02, dt);
    // glide (in, or back home when closing)
    if (fly) {
      const p = Math.min(1, Math.max(0, (now - fly.t0) / FLY)), e = easeIO(p);
      model.position.lerpVectors(fly.from.pos, fly.to.pos, e);
      model.scale.setScalar(fly.from.scale + (fly.to.scale - fly.from.scale) * e);
      if (p >= 1) { if (fly.home) { renderer.render(scene, cam); finishClose(); return; } fly = null; settledAt = now; }
    } else {
      model.position.y = HOME.y + Math.sin((now - settledAt) / 760) * 0.07;   // gentle float once it lands
    }
    if (!down || !down.drag) model.rotation.y += dt * (reduceMotion ? 0.15 : 0.45 + spinBoost) + vel;
    // 2. colour pours in once it has landed and the textured model is here
    if (!closing && settledAt && fullReady && !colourAt) colourAt = now;
    let rv;
    if (closing) rv = Math.max(0, 1 - (now - closing) / DRAIN) * (colourAt ? Math.min(1, (closing - colourAt) / COLOUR) : 0);
    else rv = reduceMotion && colourAt ? 1 : colourAt ? Math.min(1, (now - colourAt) / COLOUR) : 0;
    const e = rv < 0.5 ? 2 * rv * rv : 1 - Math.pow(-2 * rv + 2, 2) / 2;
    reveal.uCut.value = model.position.y + model.scale.x * (-1.45 + e * 3.0);
    reveal.uGlow.value = rv > 0 && rv < 1 ? Math.min(1, rv * 8, (1 - rv) * 6) : 0;
    // 3. fully coloured → black universe + text
    if (rv >= 1 && !closing && !el.classList.contains('ready')) el.classList.add('ready');
    renderer.render(scene, cam);
    if (!shown) { shown = true; hero && hero.hide(true); }      // hide the preview only once ours is drawn on top
  };
}

/* =================================================================
   3. THE PAGE: dotted-grid layout around the viewer
   EDIT HERE: the page text.
================================================================= */
const DEFAULT_PAGE = {
  title: 'Sit with discomfort',
  overviewLabel: 'Overview',
  overview: 'Do you know you could use a therapist but keep putting it off because sticking with your old habits feels easier than ripping your heart open, facing the things you’ve been avoiding, realising you might have some shit to sort out and then being forced to actually do something about it?',
  kicker: 'Well, you, my friend, might need to learn how to sit with discomfort.',
  exploreLabel: 'Explore the chairs',
  explore: 'We have plenty of uncomfortable chairs you can choose from. Explore the full line up!',
  lineupLabel: 'The line-up',
  band: 'Train yourself up for real therapy',
};
const PAGE = Object.assign({}, DEFAULT_PAGE, window.KS_PAGE || {});

const digits = (str) => [...String(str)].map((d) => `<i>${esc(d)}</i>`).join('');
function Page(el) {
  // on the live site, step out of the Squarespace grid so the layout can go edge to edge
  const sec = el.closest('section.page-section');
  if (sec && window.self === window.top) { sec.before(el); sec.style.display = 'none'; }
  el.classList.add('kc-page');
  el.innerHTML = `
    <header class="kc-cell kc-head"><h1 class="kc-big">${esc(PAGE.title)}</h1></header>
    <div class="kc-grid">
      <div class="kc-col kc-col-l">
        <section class="kc-cell"><div class="kc-label">${esc(PAGE.overviewLabel)}</div><p class="kc-p">${esc(PAGE.overview)}</p></section>
        <section class="kc-cell"><p class="kc-p kc-kicker"><mark>${esc(PAGE.kicker)}</mark></p></section>
        <section class="kc-cell kc-counter"><div class="kc-label">Chairs in the line-up</div><div class="kc-digits">${digits(pad(N))}</div></section>
      </div>
      <div class="kc-col kc-col-m"><div class="ks-chairs"></div></div>
      <div class="kc-col kc-col-r">
        <section class="kc-cell"><div class="kc-label">${esc(PAGE.exploreLabel)}</div><p class="kc-p">${esc(PAGE.explore)}</p></section>
        <section class="kc-cell kc-lineup"><div class="kc-label">${esc(PAGE.lineupLabel)}</div>
          <ol>${CHAIRS.map((c, i) => `<li><button data-i="${i}"><span class="kc-ln">${pad(i + 1)}</span><span class="kc-lname">${esc(c.name)}</span><span class="kc-ldots"></span><span class="kc-llvl">${c.level}/10</span></button></li>`).join('')}</ol></section>
        <section class="kc-cell kc-counter"><div class="kc-label">Discomfort level</div><div class="kc-digits kc-now"></div><span class="kc-of">/ 10</span></section>
      </div>
    </div>
    <footer class="kc-cell kc-band"><div class="kc-band-in">${Array(8).fill(`<span>${esc(PAGE.band)}</span><span>✳</span><span>${esc(PAGE.title)}</span><span>✳</span>`).join('')}</div></footer>`;

  // the giant title always fills the full width
  const big = el.querySelector('.kc-big');
  const fit = () => {
    big.style.fontSize = '100px';
    const w = big.scrollWidth, cw = big.parentElement.clientWidth - 2;
    if (w) big.style.fontSize = Math.floor(100 * cw / w * 0.995) + 'px';
  };
  fit(); addEventListener('resize', fit);
  document.fonts && document.fonts.ready.then(fit);

  const rows = [...el.querySelectorAll('.kc-lineup button')], now = el.querySelector('.kc-now');
  el.addEventListener('kc-change', (e) => {
    const i = e.detail;
    rows.forEach((r, j) => r.classList.toggle('on', j === i));
    now.innerHTML = digits(pad(CHAIRS[i].level));
  });
  this.bind = (hero) => rows.forEach((r) => r.addEventListener('click', () => hero.goTo(+r.dataset.i)));
}

/* ---------- start ---------- */
// borrow the site's own heading + paragraph fonts
function siteFonts() {
  const pick = (sel) => { const e = document.querySelector(sel); return e ? getComputedStyle(e).fontFamily : null; };
  const head = pick('h1') || pick('h2'), body = pick('.sqs-block-content p') || pick('p');
  const root = document.documentElement.style;
  if (head) root.setProperty('--kc-head', head);
  if (body) root.setProperty('--kc-body', body);
}
function start() {
  siteFonts();
  const pages = [...document.querySelectorAll('.ks-chairs-page')].map((p) => ({ p, page: new Page(p) }));
  const heroes = document.querySelectorAll('.ks-chairs');
  if (!heroes.length) return;
  let hs = [];
  const pop = new Pop(() => hs.forEach((h) => h.label()));
  hs = [...heroes].map((h) => new Hero(h, pop));
  pages.forEach(({ p, page }) => { const h = hs[[...heroes].findIndex((x) => p.contains(x))]; if (h) page.bind(h); });
  const loop = (now) => { runTweens(now); hs.forEach((h) => h.frame(now)); pop.frame(now); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
