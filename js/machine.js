/* ═══════════════════════════════════════════════════════
   machine.js — the experience section as a machine.

   Four procedurally-modelled boards (no imported assets) are
   stacked like an assembled unit. Scrolling through the pinned
   section "disassembles" it into an exploded view and steps
   through the boards: each one is a job.

     0  CPU            Infineo           (current)
     1  GPU + fans     DriveThruData     (AI)
     2  Security core  IIITDM            (research)
     3  I/O            Learning Room

   Drag the machine to rotate it. A leader line follows the
   active board to its description, like an annotated teardown.
   ═══════════════════════════════════════════════════════ */
import * as THREE from '../vendor/three.module.min.js';

const RED = 0xff3b1f, CREAM = 0xe9e0c9;
const LABELS = ['CPU · INFINEO', 'GPU · DRIVETHRUDATA', 'SECURITY CORE · IIITDM', 'I/O · LEARNING ROOM'];

function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const box = (w, h, d, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; };

export function initMachine({ wrap, host, svg, panels, navBtns, hud, reduced }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  host.appendChild(renderer.domElement);
  const canvas = renderer.domElement; canvas.style.touchAction = 'pan-y';

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
  const world = new THREE.Group(); scene.add(world);
  const machine = new THREE.Group(); world.add(machine);

  /* lights */
  scene.add(new THREE.AmbientLight(0xffffff, 0.75));
  const key = new THREE.DirectionalLight(0xfff1dc, 2.6); key.position.set(4, 7, 6); scene.add(key);
  const rimL = new THREE.DirectionalLight(0xffffff, 1.2); rimL.position.set(-6, 3, -4); scene.add(rimL);
  const glow = new THREE.PointLight(RED, 0, 7, 1.6); scene.add(glow);

  /* materials */
  const mChip  = new THREE.MeshStandardMaterial({ color: 0x3a362f, roughness: 0.35, metalness: 0.7 });
  const mMetal = new THREE.MeshStandardMaterial({ color: 0xc4bfb1, roughness: 0.28, metalness: 0.9 });
  const mDark  = new THREE.MeshStandardMaterial({ color: 0x0d0c0a, roughness: 0.7, metalness: 0.2 });
  const mCream = new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.8 });

  /* ── boards ── */
  const W = 3.4, T = 0.1, D = 2.3;
  const boards = [];
  const leds = [];

  function traces(rng, n, cx, cz) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      let x = cx + (rng() - .5) * .9, z = cz + (rng() - .5) * .9;
      const ex = (rng() < .5 ? -1 : 1) * (W / 2 - .12 - rng() * .4), ez = (rng() < .5 ? -1 : 1) * (D / 2 - .1 - rng() * .3);
      const mx = x + (ex - x) * (.3 + rng() * .5);
      [[x, z, mx, z], [mx, z, mx, ez], [mx, ez, ex, ez]].forEach(([a, b, c, d]) => pts.push(a, .056, b, c, .056, d));
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }

  function makeBoard(kind, seed) {
    const rng = mulberry(seed), g = new THREE.Group();
    const bmat = new THREE.MeshStandardMaterial({ color: 0x23211c, roughness: 0.55, metalness: 0.4, emissive: RED, emissiveIntensity: 0 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(W, T, D), bmat); g.add(base);
    const edgeMat = new THREE.LineBasicMaterial({ color: RED, transparent: true, opacity: 1 });
    g.add(new THREE.LineSegments(new THREE.EdgesGeometry(base.geometry), edgeMat));
    const trMat = new THREE.LineBasicMaterial({ color: RED, transparent: true, opacity: 0.9 });
    g.add(new THREE.LineSegments(traces(rng, 16, 0, 0), trMat));

    const top = T / 2;
    // corner mounting holes
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => g.add(box(.09, .02, .09, mDark, sx * (W / 2 - .14), top, sz * (D / 2 - .14))));
    // LEDs
    for (let i = 0; i < 3; i++) {
      const lm = new THREE.MeshStandardMaterial({ color: 0x300600, emissive: RED, emissiveIntensity: 1 });
      const l = new THREE.Mesh(new THREE.SphereGeometry(.03, 10, 8), lm); l.position.set(-W / 2 + .25 + i * .14, top + .02, D / 2 - .2); g.add(l); leds.push(lm);
    }
    // small SMD scatter
    for (let i = 0; i < 14; i++) g.add(box(.07 + rng() * .08, .035, .05 + rng() * .05, rng() < .5 ? mDark : mChip, (rng() - .5) * (W - .6), top + .018, (rng() - .5) * (D - .5)));

    const spin = [];
    if (kind === 0) {                                  // CPU
      g.add(box(1.05, .06, 1.05, mDark, 0, top + .03, 0));
      g.add(box(.82, .12, .82, mMetal, 0, top + .12, 0));
      g.add(box(.5, .02, .5, mChip, 0, top + .19, 0));
      for (let i = 0; i < 7; i++) { g.add(box(.2, .12, .16, mChip, -1.1 + i * .1, top + .06, -D / 2 + .3 - 0)); }
      for (let i = 0; i < 5; i++) g.add(box(.09, .1, .09, mCream, 1.0 + (i % 2) * .15, top + .05, -.5 + i * .25));
    } else if (kind === 1) {                           // GPU + two fans
      g.add(box(.8, .1, .8, mChip, 0, top + .05, 0));
      for (let i = 0; i < 9; i++) g.add(box(.05, .22, .95, mMetal, -.6 + i * .15, top + .13, .78));   // heatsink fins
      [-.85, .85].forEach((fx, fi) => {
        const f = new THREE.Group(); f.position.set(fx, top + .22, -.15);
        f.add(new THREE.Mesh(new THREE.TorusGeometry(.5, .035, 8, 40), mMetal));
        f.children[0].rotation.x = Math.PI / 2;
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(.11, .11, .06, 18), mDark); f.add(hub);
        for (let b = 0; b < 7; b++) {
          const blade = box(.4, .012, .11, mCream, .22, 0, 0), pv = new THREE.Group(); pv.add(blade); pv.rotation.y = b / 7 * Math.PI * 2; blade.rotation.y = .5; f.add(pv);
        }
        g.add(f); spin.push(f);
      });
    } else if (kind === 2) {                           // security core + padlock
      g.add(box(1.0, .08, 1.0, mDark, 0, top + .04, 0));
      g.add(box(.7, .09, .7, mChip, 0, top + .12, 0));
      const body = box(.5, .4, .24, mMetal, 0, top + .38, 0); g.add(body);
      g.add(box(.08, .16, .26, mDark, 0, top + .36, 0));
      const sh = new THREE.Mesh(new THREE.TorusGeometry(.17, .045, 10, 28, Math.PI), mMetal); sh.position.set(0, top + .58, 0); g.add(sh);
      for (let i = 0; i < 6; i++) g.add(box(.18, .03, .06, mCream, -1.2, top + .02, -.7 + i * .28));
    } else {                                           // I/O
      for (let i = 0; i < 4; i++) {
        g.add(box(.46, .3, .5, mMetal, -1.1 + i * .62, top + .15, D / 2 - .4));
        g.add(box(.36, .18, .3, mDark, -1.1 + i * .62, top + .15, D / 2 - .3));
      }
      for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, .22, 14), i % 2 ? mCream : mChip); c.position.set(-1.2 + i * .26, top + .11, -.7); g.add(c); }
      g.add(box(.7, .1, .7, mChip, .5, top + .05, -.2));
    }
    machine.add(g);
    return { g, bmat, edgeMat, trMat, spin, y: 0, x: 0, z: 0 };
  }
  [0, 1, 2, 3].forEach(i => boards.push(makeBoard(i, 11 + i * 7)));

  /* standoffs that stretch with the explosion */
  const posts = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, 1, 10), mMetal);
    m.position.x = sx * (W / 2 - .14); m.position.z = sz * (D / 2 - .14); machine.add(m); return m;
  });

  /* turntable + light bars (the "showroom") */
  const floorY = -2.55;
  const ringA = new THREE.Mesh(new THREE.RingGeometry(1.9, 1.93, 96), new THREE.MeshBasicMaterial({ color: RED, side: THREE.DoubleSide })); ringA.rotation.x = -Math.PI / 2; ringA.position.y = floorY; world.add(ringA);
  const ringB = new THREE.Mesh(new THREE.RingGeometry(2.5, 2.52, 96), new THREE.MeshBasicMaterial({ color: CREAM, transparent: true, opacity: .35, side: THREE.DoubleSide })); ringB.rotation.x = -Math.PI / 2; ringB.position.y = floorY; world.add(ringB);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(2.5, 64), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .45 })); disc.rotation.x = -Math.PI / 2; disc.position.y = floorY - .01; world.add(disc);

  const bars = new THREE.Group(); scene.add(bars);
  [[-2.5, 3.9, -4, .5, -.35], [3, 4.6, -3.5, -.6, .5], [0, 5.6, -2, .15, -.95]].forEach(([x, y, z, ry, rz]) => {
    const core = new THREE.Mesh(new THREE.BoxGeometry(8, .07, .07), new THREE.MeshBasicMaterial({ color: 0xfff4dc }));
    const halo = new THREE.Mesh(new THREE.BoxGeometry(8, .5, .5), new THREE.MeshBasicMaterial({ color: 0xfff4dc, transparent: true, opacity: .07, depthWrite: false }));
    const b = new THREE.Group(); b.add(core, halo); b.position.set(x, y, z); b.rotation.set(0, ry, rz); bars.add(b);
  });

  /* ── interaction: drag to rotate ── */
  let userRot = 0, vel = 0, dragging = false, lx = 0;
  canvas.addEventListener('pointerdown', e => { dragging = true; lx = e.clientX; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; });
  canvas.addEventListener('pointermove', e => { if (!dragging) return; const dx = e.clientX - lx; lx = e.clientX; userRot += dx * .009; vel = dx * .009; });
  const end = () => { dragging = false; canvas.style.cursor = ''; };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);

  navBtns.forEach((b, i) => b.addEventListener('click', () => {
    const r = wrap.getBoundingClientRect(), span = wrap.offsetHeight - innerHeight;
    scrollTo({ top: scrollY + r.top + (i + .5) / 4 * span, behavior: reduced ? 'auto' : 'smooth' });
  }));

  /* ── sizing ── */
  let Wd = 1, Hd = 1, wide = true;
  function resize() {
    const r = host.getBoundingClientRect(); Wd = Math.max(1, r.width); Hd = Math.max(1, r.height);
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, (window.__perf && window.__perf.dpr) || 2)); renderer.setSize(Wd, Hd, false);
    canvas.style.width = Wd + 'px'; canvas.style.height = Hd + 'px';
    camera.aspect = Wd / Hd; camera.updateProjectionMatrix();
    wide = innerWidth > 900;
    const visH = 2 * 12 * Math.tan(THREE.MathUtils.degToRad(15)), visW = visH * camera.aspect;
    world.position.x = wide ? visW * .17 : 0;
    world.position.y = 0;
    world.scale.setScalar(wide ? Math.min(1.08, visH / 6.1) : Math.min(1.15, visW / 4.4, visH / 5.6));
  }
  new ResizeObserver(resize).observe(host); resize();

  /* ── loop ── */
  let visible = false, raf = 0, last = performance.now(), t = 0, active = -1, e = 0, lastFill = -1, want = 0, snap = true, stepAt = 0; const DWELL = 380;
  const v = new THREE.Vector3(), camTarget = new THREE.Vector3(0, 0, 0), poly = svg.querySelector('polyline'), dot = svg.querySelector('circle');
  const pRects = () => panels[0].parentElement.getBoundingClientRect();

  function setActive(i) {
    active = i;
    panels.forEach((p, k) => { p.classList.toggle('on', k === i); p.setAttribute('aria-hidden', k !== i); });
    navBtns.forEach((b, k) => b.classList.toggle('on', k === i));
    hud.textContent = `BOARD 0${i + 1}/04 · ${LABELS[i]}`;
  }

  function loop(now) {
    if (!visible || document.hidden) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(.05, (now - last) / 1000); last = now; t += dt;

    const r = wrap.getBoundingClientRect(), span = Math.max(1, wrap.offsetHeight - innerHeight);
    const p = Math.min(1, Math.max(0, -r.top / span));
    /* stage from scroll, with a small buffer so a tiny back-and-forth at a boundary doesn't flip the panel */
    /* `want` = the stage the scroll position asks for (with a small buffer at boundaries).
       `active` = the stage on screen: it moves ONE step at a time with a short pause, so a fast scroll plays every stage in order instead of skipping. */
    const raw = p * 4;
    if (raw < want - .04 || raw >= want + 1.04) want = Math.min(3, Math.floor(raw));
    const wall = performance.now();      // real clock: a frame's own timestamp can lag far behind when it actually runs
    if (snap) { snap = false; if (active !== want) setActive(want); stepAt = wall; lastFill = -1; }
    else if (active !== want && wall - stepAt > DWELL) { setActive(active + Math.sign(want - active)); stepAt = wall; lastFill = -1; }
    const idx = active;
    const fill = Math.round((active === want ? Math.min(1, Math.max(0, raw - want)) : active < want ? 1 : 0) * 100) / 100;     // progress through this stage → thin bar on the active tab
    if (fill !== lastFill) { lastFill = fill; navBtns[idx].style.setProperty('--fill', fill); }

    const ease = reduced ? 1 : 1 - Math.exp(-dt * 5.5), kF = reduced ? 1 : 1 - Math.exp(-dt * 8), kS = reduced ? 1 : 1 - Math.exp(-dt * 4);
    const eT = Math.min(1, .22 + p * 2.4); e += (eT - e) * ease;
    const gap = .34 + e * .95;

    if (!dragging) { vel *= .94; userRot += vel; userRot *= reduced ? 1 : .992; }
    machine.rotation.y += ((reduced ? 0 : Math.sin(t * .35) * .22) + userRot + p * .5 - machine.rotation.y) * kS;
    machine.rotation.x = .22;

    boards.forEach((b, i) => {
      const act = i === idx;
      const ty = (1.5 - i) * gap + (act ? .12 * e : 0), tz = act ? .55 * e : 0;
      b.y += (ty - b.y) * ease; b.z += (tz - b.z) * ease;
      b.g.position.set(0, b.y, b.z);
      b.bmat.emissiveIntensity += ((act ? .16 : 0) - b.bmat.emissiveIntensity) * kF;
      b.edgeMat.color.setHex(act ? RED : 0x8a8577); b.edgeMat.opacity += ((act ? 1 : .55) - b.edgeMat.opacity) * kF;
      b.trMat.opacity += ((act ? .95 : .22) - b.trMat.opacity) * kF;
      b.spin.forEach(f => { f.rotation.y += dt * (act ? 14 : 2.2) * (reduced ? 0 : 1); });
    });
    const top = boards[0].y, bot = boards[3].y;
    posts.forEach(m => { m.scale.y = Math.max(.01, top - bot + .1); m.position.y = (top + bot) / 2; });
    leds.forEach((m, i) => { m.emissiveIntensity = reduced ? 1 : .5 + .5 * Math.sin(t * 3 + i * 1.7); });

    const ay = boards[idx].y; camTarget.y += (ay * .6 - camTarget.y) * kS;
    camera.position.set(0, 3.1 + camTarget.y * .3, 12); camera.lookAt(0, camTarget.y, 0);
    glow.position.set(.3, ay - .5, 1.2); glow.intensity += ((idx >= 0 ? 7 : 0) - glow.intensity) * kF;
    bars.children.forEach((b, i) => { b.position.x += Math.sin(t * .3 + i) * .002; });

    world.updateMatrixWorld(true);
    renderer.render(scene, camera);

    /* leader line from the active description to the active board */
    if (wide) {
      v.set(-W / 2 + .1, .05, .6); boards[idx].g.localToWorld(v); v.project(camera);
      const hr = host.getBoundingClientRect(), pr = pRects();
      const px = v.x * .5 * Wd + Wd / 2, py = -v.y * .5 * Hd + Hd / 2;
      const sx = pr.right - hr.left + 10, sy = pr.top - hr.top + 78;
      poly.setAttribute('points', `${sx},${sy} ${sx + 46},${sy} ${px - 40},${py} ${px},${py}`);
      dot.setAttribute('cx', px); dot.setAttribute('cy', py);
    }
  }

  new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) { snap = true; last = performance.now(); loop(last); } }, { threshold: 0 }).observe(wrap);
  setActive(0);
  return {};
}
