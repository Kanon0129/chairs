/* Uncomfortable Chairs: floating 3D carousel + pop-up item box.
   Put <div class="ks-chairs"></div> where the carousel goes. */

import * as THREE from 'https://esm.sh/three@0.170.0';
import { GLTFLoader } from 'https://esm.sh/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'https://esm.sh/three@0.170.0/examples/jsm/environments/RoomEnvironment.js';
import { mergeVertices } from 'https://esm.sh/three@0.170.0/examples/jsm/utils/BufferGeometryUtils.js';

/* ------------------------------------------------------------------
   EDIT HERE: the chairs, in order.
   level = discomfort level out of 10.
   In text, " | " marks where it splits: the rest appears with the in-use photo.
   link = optional shop link (shows as an underlined name with ↗).
------------------------------------------------------------------- */
const DEFAULT_CHAIRS = [
  { id: 'folding', name: 'The standard folding chair', level: 6,
    model: '../fart-full.glb', full: '../fart-full.glb', image: 'images/folding.webp', use: 'images/folding-use.webp',
    text: 'It’d be convenient not to dig into why you react the way you do. But guess what? This folding chair was convenient too, and look how hard it is on your arse. | Put the work in on this seat now and you might be more comfortable in the future.' },
  { id: 'beach', name: 'The beach chair', level: 5,
    model: 'models/beach.glb', full: '../beach-full.glb', image: 'images/beach.webp', use: 'images/beach-use.webp',
    text: 'Need to talk about the growing gap between you and Sarah? This chair has some too! | Tell your therapist what happened while trying not to accidentally push your hands through the gaps in this seat.' },
  { id: 'cafe', name: 'The fancy café chair', level: 6,
    model: 'models/cafe.glb', full: '../cafe-full.glb', image: 'images/cafe.webp', use: 'images/cafe-use.webp',
    text: 'Designed to make you question where you’re supposed to sit, these chairs are perfect for unpacking awkward topics. | Confess you used to fancy your sister while you and your therapist awkwardly ignore the fact that you’re sitting on the table because you thought it was the chair.' },
  { id: 'spiky', name: 'The spiky chair', level: 9,
    model: 'models/spiky.glb', full: '../spiky-full.glb', image: 'images/spiky.webp', use: 'images/spiky-use.webp',
    text: 'This one’s for the dissecting the real painful stuff. Get talking about touchy-feely topics like your past while the chair pokes you from every angle. | If you start getting teary-eyed, just blame it on the physical pain of sitting on the chair!' },
  { id: 'wooden', name: 'The contemporary wavy wooden art chair', level: 7,
    link: 'https://www.etsy.com/uk/listing/4432699692/parametric-modern-chair-collection-1',
    model: 'models/wooden.glb', full: '../wooden-full.glb', image: 'images/wooden.webp', use: 'images/wooden-use.webp',
    text: 'This chair might be nice to look at, but you’ll soon figure out it’s not particularly interested in making sitting easy for you. | Maybe it’ll teach you a thing or two about leaving things that aren’t serving you.' },
  { id: 'cuck', name: 'The cuck chair', level: 8,
    model: 'models/cuck.glb', full: '../cuck-full.glb', image: 'images/cuck.webp', use: 'images/cuck-use.webp',
    text: 'If you’re a control freak, this chair is going to be a hard one for you (no pun intended). Perfect for practising letting go of the situation and leaving it in other people’s hands, because sometimes the wise thing to do is sit back and watch. | Keep your hands on the gear stick n just enjoy the ride mannn.' },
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
const marks = (s) => esc(s).replace(/\*(.+?)\*/g, '<mark>$1</mark>');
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
function loadModel(i) {
  const file = CHAIRS[i].full || CHAIRS[i].model;   // same file for preview + pop-up, so the hand-off is seamless
  const key = 'm' + i;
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
/* the colour-in effect: the whole chair dissolves from plain white into its
   real materials. uWhite: 1 = all white, 0 = fully coloured. Each clone gets its
   own dial so the preview and the pop-up can be at different stages. */
const makeDial = (white = 1) => ({ uWhite: { value: white }, uGlow: { value: 0 } });
const reveal = makeDial(1);
function revealMat(m, dial) {
  const r = m.clone();
  r.onBeforeCompile = (sh) => {
    sh.uniforms.uWhite = dial.uWhite; sh.uniforms.uGlow = dial.uGlow;
    sh.vertexShader = 'varying float vKcY;\n' + sh.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n  vKcY = (modelMatrix * vec4(transformed, 1.0)).y;');
    sh.fragmentShader = 'uniform float uWhite;\nuniform float uGlow;\nvarying float vKcY;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
  // a soft, slightly uneven dissolve: the bottom warms up a touch before the top
  float kcWhite = clamp(uWhite * 1.25 - 0.125 + (vKcY * 0.06) * (1.0 - abs(uWhite * 2.0 - 1.0)), 0.0, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.95, 0.93), kcWhite);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor, 0.45, kcWhite);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
  metalnessFactor = mix(metalnessFactor, 0.0, kcWhite);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += vec3(1.0, 0.97, 0.9) * uGlow * 0.18;`);
  };
  r.customProgramCacheKey = () => 'kc-reveal2';
  return r;
}
function revealClone(tpl, dial = reveal) {
  const c = tpl.clone();
  c.traverse((o) => { if (o.isMesh && o.name !== 'hit') o.material = revealMat(o.material, dial); });
  return c;
}
const previewDial = makeDial(1);
function whiteClone(tpl) {
  return revealClone(tpl, previewDial);
}
function oldWhiteClone(tpl) {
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
      <div class="kc-veil"></div>
      <div class="kc-cta">Click to preview</div>
      <button class="kc-arrow kc-prev" aria-label="Previous chair"><svg viewBox="0 0 24 48"><polyline points="18,4 6,24 18,44"/></svg></button>
      <button class="kc-arrow kc-next" aria-label="Next chair"><svg viewBox="0 0 24 48"><polyline points="6,4 18,24 6,44"/></svg></button>
      <div class="kc-loading">Loading</div>
    </div>`;
  const fb = el.closest('.fe-block');
  if (fb) { const fit = () => { el.style.height = fb.clientHeight + 'px'; }; fit(); new ResizeObserver(fit).observe(fb); }

  const view = el.querySelector('.kc-view'), canvas = el.querySelector('canvas'), shadow = el.querySelector('.kc-shadow');
  const renderer = makeRenderer(canvas), scene = makeScene(renderer);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const $load = el.querySelector('.kc-loading');
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));   // the canvas is extra big so the chair can grow out of the box
  renderer.autoClear = false;

  let index = 0, cur = null, busy = false, visible = true, spin = 0, vel = 0, down = null, hovering = false, grow = 1;
  const pivots = {};
  const pivot = (i) => loadModel(i).then((tpl) => pivots[i] || (pivots[i] = new THREE.Group().add(WHITE_IN_CAROUSEL ? whiteClone(tpl) : tpl.clone())));

  this.label = () => {
    el.dispatchEvent(new CustomEvent('kc-change', { detail: index, bubbles: true }));
  };

  async function show(i, dir = 1) {
    if (busy || (cur && i === index)) return;
    busy = true;
    $load.classList.toggle('on', !ready['m' + i]);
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
      ppu: cur.scale.x * r.height / (2 * dist * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))),   // includes the hover swell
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
  const inBox = (e) => view.contains(e.target) && !e.target.closest('button');
  view.addEventListener('pointerdown', (e) => { if (inBox(e)) down = { x: e.clientX, last: e.clientX, drag: false }; });
  addEventListener('pointermove', (e) => {
    if (down) {
      if (Math.abs(e.clientX - down.x) > 6) down.drag = true;
      if (down.drag && cur) { vel = (e.clientX - down.last) * 0.012; cur.rotation.y += vel; }
      down.last = e.clientX;
      return;
    }
    hovering = inBox(e) && over(e);
    view.style.cursor = hovering ? 'pointer' : '';
  });
  view.addEventListener('pointerleave', () => { hovering = false; });
  addEventListener('pointerup', (e) => {
    if (down && !down.drag && inBox(e) && over(e) && !busy) pop.open(index, self);
    down = null;
  });

  new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(el);
  const resize = () => {
    const w = view.clientWidth, h = view.clientHeight, cw = canvas.clientWidth, ch = canvas.clientHeight;
    if (!w || !h || !cw || !ch) return;
    renderer.setSize(cw, ch, false);
    cam.fov = 30; fitCamera(cam, w, h, 6.2, 2.85);              // frame the chair to the box (bigger than before)...
    cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(15)) * ch / h));
    cam.aspect = cw / ch; cam.updateProjectionMatrix();         // ...while the canvas reaches past the box edges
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
      if (!down) c.rotation.y += dt * (reduceMotion ? 0.15 : 0.45 + spin + (c === cur ? (grow - 1) * 0.8 : 0)) + vel;
      if (c === cur && !busy) c.scale.setScalar(grow);
    }
    // hover: the chair swells and breaks out of its box
    grow += ((hovering && !busy ? 1.55 : 1) - grow) * (1 - Math.exp(-dt * 5));
    el.classList.toggle('kc-lift', grow > 1.02);
    shadow.style.transform = `translateX(-50%) scale(${1 - bob * 0.12})`;
    shadow.style.opacity = 0.32 - bob * 0.08;
    // while switching chairs, only draw inside the square so they slide in/out through its edges
    renderer.setScissorTest(false);
    renderer.clear();
    if (busy) {
      const c = canvas.getBoundingClientRect(), v = view.getBoundingClientRect();
      renderer.setScissorTest(true);
      renderer.setScissor(v.left - c.left, c.bottom - v.bottom, v.width, v.height);
    }
    renderer.render(scene, cam);
    renderer.setScissorTest(false);
  };
  this.label(); show(0);
}

/* =================================================================
   2. POP-UP: full-bleed black universe.
      1. the same white chair lifts out of the preview and glides to the centre
      2. it slowly dissolves from white into its real materials
      3. then everything goes black and the text appears
      Scrolling: the universe stays, the photo slides up over it.
      "Check out the next one" swaps to the next chair in place.
      Closing plays it backwards: colour drains, chair glides home.
================================================================= */
function Pop(onChange) {
  const pop = this;
  const el = document.createElement('div');
  el.className = 'kc-pop';
  el.innerHTML = `
    <div class="kc-universe"></div>
    <div class="kc-stage">
      <canvas class="kc-pop-canvas"></canvas>
      <div class="kc-cards">
        <figure class="kc-card"><img alt=""></figure>
        <figure class="kc-card"><img alt=""></figure>
      </div>
      <div class="kc-scrollhint"><span>Scroll</span><i></i></div>
      <div class="kc-copy"><p class="kc-desc kc-desc-a"></p><p class="kc-desc kc-desc-b"></p></div>
      <div class="kc-title"><h2 class="kc-name"></h2><div class="kc-title-level"></div></div>
    </div>
    <button class="kc-next-link"><svg class="kc-bubble" aria-hidden="true"></svg>
      <span class="kc-next-t">Not the chair for the occasion? Check out the next one</span></button>`;
  document.body.appendChild(el);
  const canvas = el.querySelector('canvas'), cards = [...el.querySelectorAll('.kc-card')];
  el.addEventListener('scroll', () => { el.scrollTop = 0; el.scrollLeft = 0; });   // never let the layer itself scroll
  // the spiky speech bubble behind the "next one" button, with a lightning-bolt tail off the bottom right
  (function bubble() {
    const svg = el.querySelector('.kc-bubble');
    const cx = 150, cy = 66, rx = 118, ry = 54, SPIKES = 26;
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const at = (t, r) => [cx + (rx + r) * Math.cos(t), cy + (ry + r * 0.75) * Math.sin(t)];
    const T1 = 0.62, T2 = 1.05;                       // where the tail leaves the bubble
    const pts = [];
    for (let k = 0; k < SPIKES * 2; k++) {
      const t = (k / (SPIKES * 2)) * Math.PI * 2;
      if (t > T1 && t < T2) continue;
      pts.push(at(t, k % 2 ? 14 + rnd() * 10 : 0));
      if (t <= T1 && ((k + 1) / (SPIKES * 2)) * Math.PI * 2 > T1) {
        // lightning bolt: down, jog left, out to the tip, back up with the same zig
        const by = cy + ry;
        pts.push(at(T1, 0), [cx + 104, by + 8], [cx + 90, by + 12], [cx + 140, by + 52],
                 [cx + 76, by + 18], [cx + 88, by + 14], at(T2, 0));
      }
    }
    svg.setAttribute('viewBox', '0 0 300 190');
    svg.innerHTML = `<polygon points="${pts.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')}"/>`;
  })();
  const PAGES = 3, FLY = 950, COLOUR = 1500, DRAIN = 500, LEAVE = 750;
  const HOME = new THREE.Vector3(0, 0.3, 0);
  let page = 0, lockUntil = 0, wheelSum = 0, touchY = null;
  let renderer, scene, cam, model = null, dial = makeDial(1), index = 0, token = 0, hero = null;
  let fly = null, settledAt = 0, colourAt = 0, closing = 0, shown = false, leaving = null, switching = false;
  let spinBoost = 0, vel = 0, down = null;
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  const easeIO = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  const easeSine = (k) => -(Math.cos(Math.PI * k) - 1) / 2;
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
    el.querySelector('.kc-next-link').addEventListener('click', (e) => { e.stopPropagation(); this.next(); });
    cards.forEach((f, j) => f.addEventListener('click', (e) => { e.stopPropagation(); goPage(j + 1); }));
  };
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
    el.classList.toggle('kc-p2', k >= 1);           // chair drifts up and fades
    el.classList.toggle('kc-pg2', k === 2);         // second photo (in use) comes up
  }
  // turn a spot on the page (from the preview) into a place + size in the pop-up's 3D space
  function fromScreen(snap) {
    if (!snap) return { pos: HOME.clone().setY(-2), scale: 0.001 };
    const z = new THREE.Vector3(0, 0, 0).project(cam).z;
    const pos = new THREE.Vector3((snap.x / innerWidth) * 2 - 1, -(snap.y / innerHeight) * 2 + 1, z).unproject(cam);
    const ppu = innerHeight / (2 * cam.position.length() * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)));
    return { pos, scale: snap.ppu / ppu };
  }
  function setText(i) {
    const c = CHAIRS[i];
    const $n = el.querySelector('.kc-name');
    $n.innerHTML = c.link
      ? `<a class="kc-shop" href="${esc(c.link)}" target="_blank" rel="noopener">${esc(c.name)}<span>↗</span></a>`
      : esc(c.name);
    el.querySelector('.kc-title-level').innerHTML = levelBar(c.level);
    const [t1, t2] = c.text.split(' | ');
    el.querySelector('.kc-desc-a').textContent = t1;
    el.querySelector('.kc-desc-b').textContent = t2 || '';
    const [a, b] = cards.map((f) => f.querySelector('img'));
    a.src = url(c.image); a.alt = c.name;
    b.src = url(c.use || c.image); b.alt = c.name + ' in use';
    // shrink the title until its longest word fits the left lane
    let size = Math.min(innerWidth * 0.046, 120);
    $n.style.setProperty('--kc-namesize', size + 'px');
    while (size > 22 && $n.scrollWidth > $n.parentElement.clientWidth + 1) { size -= 2; $n.style.setProperty('--kc-namesize', size + 'px'); }
  }
  function place(tpl, from, rot) {          // a fresh, fully white chair, gliding in from `from`
    dial = makeDial(1);
    const m = revealClone(tpl, dial);
    m.position.copy(from.pos); m.scale.setScalar(from.scale);
    if (rot) m.rotation.copy(rot);
    scene.add(m); model = m;
    fly = { t0: performance.now(), from, to: { pos: HOME.clone(), scale: 1 } };
    settledAt = 0; colourAt = 0;
  }

  this.open = async (i, h) => {
    if (this.isOpen) return;
    if (!renderer) setup();
    const my = ++token;
    index = i; hero = h; page = 0; fly = null; closing = 0; shown = false; leaving = null; switching = false;
    setText(i);
    el.classList.remove('kc-p2', 'kc-pg2', 'ready', 'dark', 'kc-out', 'kc-in');
    el.classList.add('active');
    this.isOpen = true;
    document.documentElement.classList.add('kc-lock');
    requestAnimationFrame(() => el.classList.add('open'));
    unlock(i); onChange && onChange();
    // 1. pick up the very same white chair from the preview
    const snap = hero && hero.snapshot();
    const tpl = await loadModel(i);
    if (my !== token) return;
    if (model) scene.remove(model);
    place(tpl, fromScreen(snap), snap && snap.rot);
  };

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  this.next = async () => {
    if (!this.isOpen || closing || switching || !model) return;
    switching = true;
    const my = ++token, j = (index + 1) % N;
    const tplP = loadModel(j);
    page = 0;
    // text vanishes at once (no fade), so only the chair slides away
    el.classList.add('kc-snap'); el.classList.remove('ready'); void el.offsetWidth; el.classList.remove('kc-snap');
    el.classList.add('kc-out');                       // current screen slides off to the left
    el.classList.remove('kc-p2', 'kc-pg2');
    hero && hero.goTo(j);
    unlock(j); onChange && onChange();
    await wait(560);
    const tpl = await tplP;
    if (my !== token || closing) { switching = false; return; }
    if (model) scene.remove(model);
    index = j;
    setText(j);
    place(tpl, { pos: HOME.clone(), scale: 1 }, new THREE.Euler(0, -0.5, 0));
    fly = null; settledAt = performance.now(); colourAt = settledAt + 120;
    // jump the stage to the right without animating, then slide it in
    el.classList.add('kc-instant', 'kc-in');
    el.classList.remove('kc-out');
    void el.offsetWidth;
    el.classList.remove('kc-instant', 'kc-in');
    switching = false;
  };

  this.close = () => {
    if (!this.isOpen || closing) return;
    closing = performance.now();
    el.classList.remove('ready', 'dark', 'kc-p2', 'kc-pg2', 'open', 'kc-out', 'kc-in');
    switching = false;
    page = 0;
    const back = fromScreen(hero && hero.snapshot());
    if (model) fly = { t0: closing + DRAIN * 0.5, from: { pos: model.position.clone(), scale: model.scale.x }, to: back, home: true };
    else setTimeout(finishClose, 400);
  };
  function finishClose() {
    if (hero) { if (model) hero.setRotation(model.rotation); hero.hide(false); }
    if (model) scene.remove(model);
    if (leaving) scene.remove(leaving.obj);
    model = null; fly = null; leaving = null;
    el.classList.remove('active');
    document.documentElement.classList.remove('kc-lock');
    pop.isOpen = false;
  }
  addEventListener('keydown', (e) => {
    if (!this.isOpen) return;
    if (e.key === 'Escape') this.close();
    if (e.key === 'ArrowRight') this.next();
    if (['ArrowDown', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); goPage(page + 1); }
    if (['ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); goPage(page - 1); }
  });

  let last = performance.now();
  this.frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!this.isOpen || !renderer) return;
    spinBoost *= Math.pow(0.05, dt); vel *= Math.pow(0.02, dt);

    // the chair that's leaving (after "next one")
    if (leaving) {
      const p = Math.min(1, (now - leaving.t0) / LEAVE), e = easeIO(p);
      leaving.obj.position.x = leaving.x - 4.8 * e;
      leaving.obj.scale.setScalar(leaving.s * (1 - 0.45 * e));
      leaving.obj.rotation.y += dt * (0.45 + 3 * e);
      leaving.dial.uWhite.value = leaving.w + (1 - leaving.w) * Math.min(1, p * 1.6);
      if (p >= 1) { scene.remove(leaving.obj); leaving = null; }
    }

    if (model) {
      // glide (in, or back home when closing)
      if (fly) {
        const p = Math.min(1, Math.max(0, (now - fly.t0) / FLY)), e = easeIO(p);
        model.position.lerpVectors(fly.from.pos, fly.to.pos, e);
        model.scale.setScalar(fly.from.scale + (fly.to.scale - fly.from.scale) * e);
        if (!fly.home && p > 0.04 && !colourAt) colourAt = now;          // the colour starts almost as soon as it lifts off
        if (p >= 1) { if (fly.home) { renderer.render(scene, cam); finishClose(); return; } fly = null; settledAt = now; }
      } else if (settledAt) {
        model.position.y = HOME.y + Math.sin((now - settledAt) / 760) * 0.07;   // gentle float once it lands
        // as the colour finishes, the chair swells slightly bigger
        const g = colourAt ? easeIO(Math.min(1, Math.max(0, ((now - colourAt) / COLOUR - 0.55) / 0.45))) : 0;
        model.scale.setScalar(1 + 0.1 * g);
      }
      if (!down || !down.drag) model.rotation.y += dt * (reduceMotion ? 0.15 : 0.45 + spinBoost) + vel;

      // 2. a slow, even dissolve from white into the real materials
      let rv;
      if (closing) rv = Math.max(0, 1 - (now - closing) / DRAIN) * (colourAt ? Math.min(1, (closing - colourAt) / COLOUR) : 0);
      else rv = !colourAt ? 0 : reduceMotion ? 1 : Math.min(1, Math.max(0, (now - colourAt) / COLOUR));
      dial.uWhite.value = 1 - easeSine(rv);
      dial.uGlow.value = Math.sin(Math.PI * rv);
      // 3. fully coloured → black universe + text
      if (rv >= 0.98 && !closing && !switching && !el.classList.contains('ready')) el.classList.add('ready', 'dark');
    }
    renderer.render(scene, cam);
    if (!shown && model) { shown = true; hero && hero.hide(true); }   // hide the preview only once ours is drawn on top
  };
}

/* =================================================================
   3. THE PAGE: dotted-grid layout around the viewer
   EDIT HERE: the page text.
================================================================= */
const DEFAULT_PAGE = {
  title: 'Sit with discomfort',
  overviewLabel: 'Overview',
  overview: 'Some people know they could use a therapist but put off seeing one because sticking with their old habits feels much easier than opening up, facing what they’ve been avoiding, realising they might have some shit to sort out, and then actually putting in the effort to do something about it.',
  lead2: 'Sounds like you?',
  kicker: 'Well, my friend, you might need to *learn how to sit with discomfort*.',   // words in *stars* get the black highlight
  exploreLabel: 'Explore the chairs',
  explore: 'We have plenty of uncomfortable chairs you can choose from. Explore the full line up!',
  lineupLabel: 'The line-up',
  band: 'Train yourself up for real therapy',
  band2: 'Choose your seat',
  tryLabel: 'Seat simulator',   // the box at the bottom of the right column
  tryText: 'Test it out',
  tryHref: '/3d-space',
  back: '/its-not-ads',          // where the white corner triangle goes back to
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
        <section class="kc-cell kc-overview">
          <p class="kc-lead">${esc(PAGE.overview)}</p>
          <p class="kc-lead kc-lead2">${esc(PAGE.lead2)} ${marks(PAGE.kicker)}</p></section>
      </div>
      <div class="kc-col kc-col-m"><div class="ks-chairs"></div></div>
      <div class="kc-col kc-col-r">
        <section class="kc-cell"><div class="kc-label">${esc(PAGE.exploreLabel)}</div><p class="kc-p">${esc(PAGE.explore)}</p></section>
        <section class="kc-cell kc-lineup"><div class="kc-label">${esc(PAGE.lineupLabel)}</div>
          <ol>${CHAIRS.map((c, i) => `<li><button data-i="${i}"><span class="kc-ln">${pad(i + 1)}</span><span class="kc-lname">${c.link ? `<span class="kc-shoplink" data-href="${esc(c.link)}" role="link" tabindex="0">${esc(c.name)} ↗</span>` : esc(c.name)}</span><span class="kc-ldots"></span><span class="kc-llvl">${c.level}/10</span></button></li>`).join('')}</ol></section>
        <section class="kc-cell kc-counter"><div class="kc-label">Discomfort level</div><div class="kc-digits kc-now"></div><span class="kc-of">/ 10</span></section>
        <a class="kc-cell kc-try" href="${esc(PAGE.tryHref)}"><span class="kc-label">${esc(PAGE.tryLabel)}</span><span class="kc-try-t">${esc(PAGE.tryText)}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 18L18 6M9 6h9v9"/></svg></span></a>
      </div>
    </div>
    <footer class="kc-cell kc-band"><div class="kc-band-in">${Array(8).fill(`<span>${esc(PAGE.band)}</span><span>✳</span><span>${esc(PAGE.band2)}</span><span>✳</span>`).join('')}</div></footer>`;

  // the giant title always fills the full width
  const big = el.querySelector('.kc-big');
  // size the title so the ink of the first and last letters lines up exactly with the
  // text edges of the columns below (same 20px margin as the paragraphs)
  const ctx = document.createElement('canvas').getContext('2d');
  const fit = () => {
    const head = big.parentElement, cs = getComputedStyle(head), bs = getComputedStyle(big);
    const cw = head.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    ctx.font = `${bs.fontWeight} 100px ${bs.fontFamily}`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = (parseFloat(bs.letterSpacing) / parseFloat(bs.fontSize) * 100 || 0) + 'px';
    const m = ctx.measureText(big.textContent.toUpperCase());
    const ink = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
    if (!ink) return;
    const k = cw / ink;                               // scale so the ink is exactly the column width
    big.style.fontSize = (100 * k).toFixed(3) + 'px';
    big.style.marginLeft = (m.actualBoundingBoxLeft * k).toFixed(2) + 'px';
  };
  // the right column must fit the screen: if it doesn't, shrink its spacing evenly until it does
  const colR = el.querySelector('.kc-col-r');
  const fitCol = () => {
    colR.style.setProperty('--kc-fit', '1');
    if (innerWidth < 900) return;
    let f = 1;
    while (colR.scrollHeight > colR.clientHeight + 1 && f > 0.15) { f -= 0.05; colR.style.setProperty('--kc-fit', f.toFixed(2)); }
  };
  const refit = () => { fit(); fitCol(); };
  refit(); addEventListener('resize', refit);
  document.fonts && document.fonts.ready.then(refit);
  setTimeout(refit, 600);

  // white corner triangle (top left) to go back; shows on arrival, then hides until the mouse goes looking for it
  if (PAGE.back) {
    const corner = document.createElement('a');
    corner.className = 'kc-corner on';
    corner.href = PAGE.back;
    corner.setAttribute('aria-label', 'Back');
    corner.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 18L6 6M6 15V6h9"/></svg>';
    document.body.appendChild(corner);
    let hideT = setTimeout(() => corner.classList.remove('on'), 2600);
    addEventListener('pointermove', (e) => {
      const near = e.clientX < 130 && e.clientY < 130;
      if (near) { clearTimeout(hideT); corner.classList.add('on'); }
      else if (corner.classList.contains('on')) { clearTimeout(hideT); hideT = setTimeout(() => corner.classList.remove('on'), 500); }
    });
  }
  const rows = [...el.querySelectorAll('.kc-lineup button')], now = el.querySelector('.kc-now');
  el.addEventListener('kc-change', (e) => {
    const i = e.detail;
    rows.forEach((r, j) => r.classList.toggle('on', j === i));
    now.innerHTML = digits(pad(CHAIRS[i].level));
  });
  this.bind = (hero) => rows.forEach((r) => r.addEventListener('click', (e) => {
    const shop = e.target.closest('.kc-shoplink');
    if (shop) { e.stopPropagation(); window.open(shop.dataset.href, '_blank', 'noopener'); return; }
    hero.goTo(+r.dataset.i);
  }));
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
