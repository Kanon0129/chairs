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
  { id: 'fart', name: 'The standard folding chair', level: 6,
    model: 'models/fart.glb', full: '../fart-full.glb', image: 'images/fart.webp',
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

  this.label = () => { $name.textContent = CHAIRS[index].name; };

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
  el.querySelector('.kc-prev').addEventListener('click', () => go(-1));
  el.querySelector('.kc-next').addEventListener('click', () => go(1));
  el.tabIndex = 0;
  el.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') go(1);
    if (e.key === 'ArrowLeft') go(-1);
    if (e.key === 'Enter' && e.target === el) pop.open(index, view);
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
    if (down && !down.drag && e.target === canvas && over(e) && !busy) pop.open(index, view);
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
   2. POP-UP: the site blurs, the preview box floats to the middle.
      Inside the box: picture frames you scroll through.
      Around the box: text floating on the blur, changing per frame.
================================================================= */
function Pop(onChange) {
  const el = document.createElement('div');
  el.className = 'kc-pop';
  el.innerHTML = `
    <div class="kc-side kc-left"></div>
    <div class="kc-box" role="dialog" aria-modal="true">
      <section class="kc-frame kc-f1"><div class="kc-world"></div><canvas></canvas></section>
      <section class="kc-frame kc-f2"><img alt=""></section>
      <div class="kc-pager"><i></i><i></i></div>
    </div>
    <div class="kc-side kc-right"></div>
    <div class="kc-side kc-bottom"></div>`;
  document.body.appendChild(el);
  const box = el.querySelector('.kc-box');
  const frames = [...el.querySelectorAll('.kc-frame')], f1 = frames[0], canvas = f1.querySelector('canvas');
  const sides = { left: el.querySelector('.kc-left'), right: el.querySelector('.kc-right'), bottom: el.querySelector('.kc-bottom') };
  const pager = [...el.querySelectorAll('.kc-pager i')];
  let page = 0, lockUntil = 0, wheelSum = 0, touchY = null;
  let renderer, scene, cam, model = null, t0 = 0, closing = 0, index = 0, spinBoost = 0, vel = 0, down = null, from = null;
  this.isOpen = false;

  function setup() {
    renderer = makeRenderer(canvas); scene = makeScene(renderer);
    cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    const resize = () => {
      const w = f1.clientWidth, h = f1.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false); fitCamera(cam, w, h, 7, 3.0);
    };
    new ResizeObserver(resize).observe(f1); resize();
    canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, last: e.clientX, drag: false }; });
    addEventListener('pointermove', (e) => {
      if (!down || !model) return;
      if (Math.abs(e.clientX - down.x) > 6) down.drag = true;
      if (down.drag) { vel = (e.clientX - down.last) * 0.012; model.rotation.y += vel; }
      down.last = e.clientX;
    });
    addEventListener('pointerup', () => { if (down && !down.drag) spinBoost = 12; down = null; });
    // one flick of the wheel / swipe = next frame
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
      if (Math.abs(dy) > 40) { goPage(page + Math.sign(dy)); el._swiped = true; }
    });
    pager.forEach((p, j) => p.addEventListener('click', () => goPage(j)));
  }

  function goPage(k, instant) {
    k = Math.max(0, Math.min(frames.length - 1, k));
    if (k === page && !instant) return;
    page = k; lockUntil = performance.now() + 800;
    el.classList.toggle('kc-instant', !!instant);
    frames.forEach((f, j) => {
      f.classList.toggle('above', j < k);
      f.classList.toggle('below', j > k);
    });
    el.querySelectorAll('.kc-txt').forEach((t) => t.classList.toggle('on', +t.dataset.page === k));
    pager.forEach((p, j) => p.classList.toggle('on', j === k));
    if (instant) requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('kc-instant')));
  }

  // the text that floats around the box, per frame
  function fillText(i) {
    const c = CHAIRS[i];
    const sentences = c.text.match(/[^.!?]+[.!?]+["’”)]*\s*/g) || [c.text];
    const half = Math.ceil(sentences.length / 2);
    const t = (pg, html, cls = '') => `<div class="kc-txt ${cls}" data-page="${pg}">${html}</div>`;
    sides.left.innerHTML =
      t(0, `<div class="kc-small">Item ${pad(i + 1)} / ${pad(N)}</div><h2 class="kc-name">${esc(c.name)}</h2>`) +
      t(1, `<p>${esc(sentences.slice(0, half).join('').trim())}</p>`);
    sides.right.innerHTML =
      t(0, levelBar(c.level)) +
      t(1, `<p>${esc(sentences.slice(half).join('').trim())}</p>`);
    sides.bottom.innerHTML =
      t(0, `Scroll <span class="kc-arrow-dn">↓</span>`) +
      t(1, `<span class="kc-small">${esc(c.name)}</span> &nbsp;·&nbsp; ${levelBar(c.level)}`);
  }

  this.open = async (i, fromEl) => {
    if (this.isOpen) return;
    if (!renderer) setup();
    index = i; from = fromEl;
    const c = CHAIRS[i];
    fillText(i);
    const img = el.querySelector('.kc-f2 img'); img.src = url(c.image); img.alt = c.name;
    // same size as the preview frame, kept inside the screen
    const r = fromEl.getBoundingClientRect();
    const maxW = innerWidth < 768 ? innerWidth * 0.9 : innerWidth * 0.42, maxH = innerHeight * (innerWidth < 768 ? 0.56 : 0.8);
    const s = Math.min(1, maxW / r.width, maxH / r.height);
    box.style.width = r.width * s + 'px'; box.style.height = r.height * s + 'px';
    goPage(0, true);
    this.isOpen = true; closing = 0;
    document.documentElement.classList.add('kc-lock');
    el.classList.add('open');
    flyFrom(from, false);
    unlock(i); onChange && onChange();
    const tpl = await loadModel(i, 'full');
    if (model) scene.remove(model);
    model = revealClone(tpl);
    model.scale.setScalar(0.001);
    scene.add(model);
    t0 = performance.now(); spinBoost = 0;
  };

  // the box lifts out of the preview frame and floats to the middle
  function flyFrom(src, reverse) {
    if (!src || reduceMotion || !box.animate) return;
    const a = src.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (!a.width || !b.width) return;
    const t = `translate(${a.left + a.width / 2 - (b.left + b.width / 2)}px, ${a.top + a.height / 2 - (b.top + b.height / 2)}px) scale(${a.width / b.width}, ${a.height / b.height})`;
    const kf = [{ transform: t, opacity: 0.3 }, { transform: 'none', opacity: 1 }];
    box.getAnimations().forEach((an) => an.cancel());
    const an = box.animate(reverse ? kf.reverse() : kf, { duration: reverse ? 420 : 700, easing: reverse ? 'cubic-bezier(.5,0,.8,.4)' : 'cubic-bezier(.2,.85,.25,1)', fill: reverse ? 'forwards' : 'backwards' });
    if (!reverse) an.onfinish = () => an.cancel();
  }

  this.close = () => {
    if (!this.isOpen || closing) return;
    closing = performance.now();
    flyFrom(from, true);
    el.classList.remove('open');
    setTimeout(() => {
      this.isOpen = false; closing = 0;
      if (model) { scene.remove(model); model = null; }
      document.documentElement.classList.remove('kc-lock');
      box.getAnimations().forEach((a) => a.cancel());
    }, 450);
  };
  // click anywhere on the blur (not the box) to go back
  el.addEventListener('click', (e) => {
    if (el._swiped) { el._swiped = false; return; }
    if (!box.contains(e.target)) this.close();
  });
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
    const k = (now - t0) / 1000;
    const out = closing ? Math.min(1, (now - closing) / 400) : 0;
    spinBoost *= Math.pow(0.05, dt); vel *= Math.pow(0.02, dt);
    const grow = ease.outBack(Math.min(1, Math.max(0, k - 0.15) / 1.0));
    model.scale.setScalar(Math.max(0.001, grow * (1 - ease.inCubic(out))));
    model.position.y = -1.2 * (1 - ease.outCubic(Math.min(1, k / 1.1))) + Math.sin(now / 760) * 0.07;
    model.rotation.x = 0.05 + Math.sin(now / 1600) * 0.04;
    const speed = 0.4 + 20 * Math.exp(-k * 2.4) + spinBoost + out * 14;
    if (!down || !down.drag) model.rotation.y += speed * dt + vel;
    // colour sweeps up through the chair, starting just after it lands
    const rv = reduceMotion ? 1 : Math.min(1, Math.max(0, (k - 0.9) / 2.4));
    const e = rv < 0.5 ? 2 * rv * rv : 1 - Math.pow(-2 * rv + 2, 2) / 2;
    const sc = model.scale.x;
    reveal.uCut.value = model.position.y + sc * (-1.45 + e * 3.0);
    reveal.uGlow.value = rv > 0 && rv < 1 ? Math.min(1, rv * 8, (1 - rv) * 6) : 0;
    renderer.render(scene, cam);
  };
}

/* ---------- start ---------- */
function start() {
  const heroes = document.querySelectorAll('.ks-chairs');
  if (!heroes.length) return;
  let hs = [];
  const pop = new Pop(() => hs.forEach((h) => h.label()));
  hs = [...heroes].map((h) => new Hero(h, pop));
  const loop = (now) => { runTweens(now); hs.forEach((h) => h.frame(now)); pop.frame(now); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
