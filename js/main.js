/* ═══════════════════════════════════════════════════════
   main.js — site behaviour. Vanilla ES modules, no framework.
   Heavy parts (three.js hero, SVG diagrams) are lazy-imported
   so a failure in one can never take the page down with it.
   ═══════════════════════════════════════════════════════ */

const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const perf = window.__perf || { mode: 'full', dpr: 2 };
const lite = perf.mode === 'lite', balanced = perf.mode === 'balanced';
const prefersReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const reduced = lite || prefersReduced;   // 'reduced' is handed to the 3D modules (which lite never loads); basic page motion below follows prefersReduced only
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
const root = document.documentElement;
const pad = (n, l) => String(Math.round(n)).padStart(l, '0');

const canWebGL = !lite && (() => { try { const gl = document.createElement('canvas'); const x = gl.getContext('webgl2') || gl.getContext('webgl'); if (!x) return false; const l = x.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); return true; } catch { return false; } })();   // the probe context is released straight away

/* ─── shared particle fx (sparks, confetti, SIX!) ─── */
let fx = null;
if (!lite) import('./fx.js').then(m => { fx = m.initFx(reduced); }).catch(err => console.warn('[fx] disabled:', err));
document.addEventListener('pointerdown', e => {
  if (!fx || e.target.closest('input, textarea, .palette, .lightbox, .sticker')) return;
  fx.burst(e.clientX, e.clientY, { n: 9, speed: 4.2, size: 3, g: .12 });
});

/* ─── split headings into masked words ─── */
function splitWords(el) {
  el.setAttribute('aria-label', el.textContent.trim());
  const counter = { n: 0 };
  (function walk(node) {
    [...node.childNodes].forEach(n => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach(part => {
          if (!part) return;
          if (/^\s+$/.test(part)) return frag.appendChild(document.createTextNode(' '));
          const w = document.createElement('span'); w.className = 'w'; w.setAttribute('aria-hidden', 'true');
          const i = document.createElement('span'); i.textContent = part; i.style.setProperty('--i', counter.n++);
          w.appendChild(i); frag.appendChild(w);
        });
        n.replaceWith(frag);
      } else if (n.nodeType === 1) walk(n);
    });
  })(el);
}
$$('[data-split]').forEach(splitWords);

/* stagger siblings that reveal together */
$$('.certs, .roles, .bom, .shop-chips').forEach(g => $$('.rv', g).forEach((c, i) => c.style.setProperty('--d', (i % 4) * 0.08 + 's')));
$$('.hero .rv').forEach((c, i) => c.style.setProperty('--d', 0.35 + i * 0.12 + 's'));

/* ─── hero 3D (lazy) ─── */
/* If the page took long to arrive (slow network or phone), the visitor has already waited: show the page first,
   with a short loader, and start the heavy 3D afterwards. On a quick load nothing changes. */
const slowStart = performance.now() > 2000;
let pageShown; const shown = new Promise(r => { pageShown = r; });
let heroReady = Promise.resolve();
(function initHeroScene() {
  const container = $('#hero-canvas');
  if (!canWebGL) { $('#hero').classList.add('no-webgl'); return; }
  heroReady = (slowStart ? shown.then(() => new Promise(r => setTimeout(r, 300))) : Promise.resolve()).then(() => import('./hero3d.js'))
    .then(m => m.initHero({ container, labelsEl: $('#hero-labels'), tipEl: $('#hero-tip'), chipsEl: $('#legend-chips'), reduced, onBurst: (x, y) => fx && fx.burst(x, y, { n: 28, speed: 9, size: 5, g: .16 }) }))
    .catch(err => { console.warn('[hero3d] disabled:', err); $('#hero').classList.add('no-webgl'); });
})();

/* ─── diagrams (lazy) ─── */
import('./diagrams.js').then(m => m.initDiagrams(prefersReduced)).catch(err => console.warn('[diagrams] disabled:', err));

/* ─── boot sequence ─── */
(function boot() {
  const el = $('#boot'), bar = $('#boot-bar'), pct = $('#boot-pct'), msg = $('#boot-msg');
  const store = { get() { try { return sessionStorage.getItem('nr-booted'); } catch (e) { return null; } }, set() { try { sessionStorage.setItem('nr-booted', '1'); } catch (e) {} } };
  const seen = store.get();
  const total = prefersReduced ? 0 : (seen || slowStart || lite) ? 350 : 1300;
  const msgs = ['initialising graph', 'loading typefaces', 'wiring signals', 'ready'];
  let done = false, start = performance.now();
  const finish = () => {
    if (done) return; done = true;
    bar.style.width = '100%'; pct.textContent = '100';
    el.classList.add('done'); root.classList.add('ready');
    store.set();
    startReveals(); pageShown(); setTimeout(() => el.remove(), 1400);
  };
  /* wait for fonts + hero 3D, but never longer than a cap: on a slow device the text appears first and the 3D fades in when it's ready */
  const cap = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms))]);
  const ready = Promise.all([cap(document.fonts ? document.fonts.ready : 0, 2000), cap(slowStart ? 0 : heroReady, 2500)]).catch(() => {});
  heroReady.then(() => { const h = $('#hero'); if (root.classList.contains('ready')) h.classList.add('scene-late'); h.classList.add('scene-on'); });
  (function tick(now) {
    if (done) return;
    const p = clamp((now - start) / Math.max(total, 1), 0, 1);
    const e = 1 - Math.pow(1 - p, 3);
    bar.style.width = e * 100 + '%'; pct.textContent = pad(e * 100, 3);
    msg.textContent = msgs[Math.min(msgs.length - 1, Math.floor(e * msgs.length))];
    if (p < 1) requestAnimationFrame(tick); else ready.then(finish);
  })(start);
  setTimeout(finish, 5000);   // never trap the visitor behind the loader
})();

/* ─── reveal on scroll ─── */
let revealsStarted = false;
function startReveals() {
  if (revealsStarted) return; revealsStarted = true;
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  $$('.rv, [data-split]').forEach(n => io.observe(n));

  const co = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return; co.unobserve(e.target);
    const to = parseFloat(e.target.dataset.count), dec = +e.target.dataset.dec || 0, dur = 1500, t0 = performance.now();
    if (prefersReduced) return;
    (function step(now) { const p = clamp((now - t0) / dur, 0, 1); e.target.textContent = (to * (1 - Math.pow(1 - p, 4))).toFixed(dec); if (p < 1) requestAnimationFrame(step); else e.target.textContent = to.toFixed(dec); })(t0);
  }), { threshold: 0.6 });
  $$('[data-count]').forEach(n => { if (!prefersReduced) n.textContent = (0).toFixed(+n.dataset.dec || 0); co.observe(n); });
}

/* ─── scroll-linked: nav, progress, HUD, section spy ─── */
(function scrollChrome() {
  const nav = $('#nav'), prog = $('#progress');
  const secs = $$('[data-sec]'), links = $$('.nav-links a');
  let ticking = false;
  function update() {
    ticking = false;
    const y = window.scrollY, max = document.documentElement.scrollHeight - innerHeight, p = max > 0 ? y / max : 0;
    nav.classList.toggle('scrolled', y > 30);
    prog.style.transform = `scaleX(${p})`;
    let cur = secs[0];
    secs.forEach(s => { if (s.getBoundingClientRect().top <= innerHeight * 0.4) cur = s; });
    links.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + cur.id));
  }
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener('resize', update); update();
})();

/* ─── mobile nav ─── */
(function mobileNav() {
  const b = $('#burger'), m = $('#mobile-nav');
  const set = open => { b.classList.toggle('open', open); m.classList.toggle('open', open); b.setAttribute('aria-expanded', open); document.body.style.overflow = open ? 'hidden' : ''; };
  b.addEventListener('click', () => set(!m.classList.contains('open')));
  $$('a', m).forEach(a => a.addEventListener('click', () => set(false)));
})();

/* ─── clock (Chennai) ─── */
(function clock() {
  const el = $('#clock');
  const fmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' });
  const tick = () => { el.textContent = fmt.format(new Date()) + ' IST'; };
  tick(); setInterval(tick, 20000);
})();

/* ─── cursor, magnetic buttons, tilt ─── */
if (finePointer && !reduced && !balanced) {
  const cur = $('#cursor'), lab = $('#cursor-label');
  let x = innerWidth / 2, y = innerHeight / 2, cx = x, cy = y;
  addEventListener('pointermove', e => { x = e.clientX; y = e.clientY; }, { passive: true });
  addEventListener('pointerdown', () => cur.classList.add('press'));
  addEventListener('pointerup', () => cur.classList.remove('press'));
  (function follow() { cx += (x - cx) * .2; cy += (y - cy) * .2; cur.style.transform = `translate(${cx}px, ${cy}px)`; requestAnimationFrame(follow); })();

  const labelFor = t => {
    if (t.closest('.cert')) return 'view';
    if (t.closest('a[href^="mailto"], .mail')) return 'mail';
    if (t.closest('#copy-mail')) return 'copy';
    if (t.closest('a[target=_blank]')) return 'open';
    if (t.closest('.btn, .nav-cta, a, button')) return 'go';
    return '';
  };
  document.addEventListener('pointerover', e => {
    cur.classList.toggle('on-red', !!e.target.closest('.contact'));
    cur.classList.toggle('on-dark', !!e.target.closest('.sheet.dark, .machine'));
    const l = labelFor(e.target);
    cur.classList.toggle('link', !!l); lab.textContent = l;
  });

  $$('[data-magnetic]').forEach(m => {
    m.addEventListener('pointermove', e => {
      const r = m.getBoundingClientRect();
      m.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .25}px, ${(e.clientY - r.top - r.height / 2) * .35}px)`;
    });
    m.addEventListener('pointerleave', () => { m.style.transform = ''; });
  });

  const tilt = (n, max) => {
    n.addEventListener('pointermove', e => {
      const r = n.getBoundingClientRect(), px = (e.clientX - r.left) / r.width - .5, py = (e.clientY - r.top) / r.height - .5;
      n.style.transform = `perspective(900px) rotateY(${px * max}deg) rotateX(${-py * max}deg) translateZ(0)`;
    });
    n.addEventListener('pointerleave', () => { n.style.transform = ''; });
  };
  $$('.cert').forEach(c => tilt(c, 9));
  $$('.plate-frame').forEach(c => tilt(c, 7));
  $$('.tr[data-tilt]').forEach(c => tilt(c, 8));
}

/* ─── certificate lightbox ─── */
(function lightbox() {
  const lb = $('#lightbox'), img = $('#lightbox-img');
  const close = () => { lb.classList.remove('open'); document.body.style.overflow = ''; };
  $$('.cert').forEach(c => c.addEventListener('click', () => { img.src = c.dataset.full; lb.classList.add('open'); document.body.style.overflow = 'hidden'; }));
  lb.addEventListener('click', e => { if (e.target !== img) close(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && lb.classList.contains('open')) close(); });
})();

/* ─── copy email ─── */
$('#copy-mail').addEventListener('click', async () => {
  const label = $('#copy-label'), mail = 'nithish2370014@ssn.edu.in';
  try { await navigator.clipboard.writeText(mail); } catch {
    const t = document.createElement('textarea'); t.value = mail; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove();
  }
  label.textContent = 'Copied ✓'; setTimeout(() => { label.textContent = 'Copy email'; }, 1800);
});

/* ─── command palette (Ctrl/⌘ K  or  /) ─── */
(function palette() {
  const box = $('#palette'), input = $('#palette-input'), list = $('#palette-list');
  const go = id => () => { const t = document.getElementById(id); if (t) t.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth' }); };
  const open = url => () => window.open(url, '_blank', 'noopener');
  const cmds = [
    { t: 'Profile',            k: 'Go to',  run: go('about') },
    { t: 'Experience log',     k: 'Go to',  run: go('experience') },
    { t: 'Systems / projects', k: 'Go to',  run: go('projects') },
    { t: 'Stack',              k: 'Go to',  run: go('skills') },
    { t: 'Certifications',     k: 'Go to',  run: go('credentials') },
    { t: 'Cricket & campus',   k: 'Go to',  run: go('beyond') },
    { t: 'Contact',            k: 'Go to',  run: go('contact') },
    { t: 'Download résumé',     k: 'Action', run: () => $('.btn-resume').click() },
    { t: 'Copy email address', k: 'Action', run: () => $('#copy-mail').click() },
    { t: 'Hit a six  (or just type “six”)', k: 'Easter egg', run: () => fx && fx.hitSix() },
    { t: 'Open GitHub',        k: 'Link',   run: open('https://github.com/nithish-ra') },
    { t: 'Open LinkedIn',      k: 'Link',   run: open('https://www.linkedin.com/in/nithish-ra/') },
    { t: 'Open LeetCode',      k: 'Link',   run: open('https://leetcode.com/u/nithish_ra_1906/') },
    { t: 'SupeRR Selector demo', k: 'Link', run: open('https://nithish-ra.github.io/reliable-under-pressure') },
  ];
  let shown = [], sel = 0;
  const render = () => {
    const q = input.value.trim().toLowerCase();
    shown = cmds.filter(c => !q || (c.t + ' ' + c.k).toLowerCase().includes(q));
    sel = clamp(sel, 0, Math.max(0, shown.length - 1));
    list.innerHTML = shown.length ? shown.map((c, i) => `<li class="${i === sel ? 'sel' : ''}" data-i="${i}"><span>${c.t}</span><small>${c.k}</small></li>`).join('') : '<li class="none">No match</li>';
  };
  const show = () => { box.hidden = false; input.value = ''; sel = 0; render(); input.focus(); };
  const hide = () => { box.hidden = true; };
  const run = i => { const c = shown[i]; if (!c) return; hide(); setTimeout(c.run, 60); };
  $('#palette-open').addEventListener('click', show);
  box.addEventListener('click', e => { if (e.target === box) hide(); });
  list.addEventListener('click', e => { const li = e.target.closest('li[data-i]'); if (li) run(+li.dataset.i); });
  list.addEventListener('pointermove', e => { const li = e.target.closest('li[data-i]'); if (li && +li.dataset.i !== sel) { sel = +li.dataset.i; render(); } });
  input.addEventListener('input', () => { sel = 0; render(); });
  addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); box.hidden ? show() : hide(); return; }
    if (e.key === '/' && box.hidden && !/input|textarea/i.test(document.activeElement.tagName)) { e.preventDefault(); show(); return; }
    if (box.hidden) return;
    if (e.key === 'Escape') hide();
    else if (e.key === 'ArrowDown') { e.preventDefault(); sel = (sel + 1) % Math.max(1, shown.length); render(); }
    else if (e.key === 'ArrowUp')   { e.preventDefault(); sel = (sel - 1 + shown.length) % Math.max(1, shown.length); render(); }
    else if (e.key === 'Enter')     { e.preventDefault(); run(sel); }
  });
})();

/* ─── hero name: letters hop when you touch them ─── */
(function heroLetters() {
  const ln = $('.hero-name .ln'); if (!ln) return;
  (function walk(n) {
    [...n.childNodes].forEach(c => {
      if (c.nodeType === 3) {
        const f = document.createDocumentFragment();
        [...c.textContent].forEach(ch => { if (ch === ' ') return f.appendChild(document.createTextNode(' ')); const sp = document.createElement('span'); sp.className = 'ch'; sp.textContent = ch; f.appendChild(sp); });
        c.replaceWith(f);
      } else if (c.nodeType === 1 && c.tagName !== 'SUP') walk(c);
    });
  })(ln);
  ln.addEventListener('pointerover', e => {
    const ch = e.target.closest('.ch'); if (!ch || ch.classList.contains('hop')) return;
    ch.style.setProperty('--hr', (Math.random() * 26 - 13).toFixed(1) + 'deg'); ch.classList.add('hop');
    ch.addEventListener('animationend', () => ch.classList.remove('hop'), { once: true });
  });
})();

/* ─── draggable stickers (with a little swing) ─── */
$$('.sticker').forEach(el => {
  let tx = 0, ty = 0, sx = 0, sy = 0, lx = 0, vx = 0, rot = 0, down = false;
  const base = parseFloat(getComputedStyle(el).getPropertyValue('--r')) || 0;
  const apply = () => { el.style.transform = `translate(${tx}px, ${ty}px) rotate(${rot}deg)`; };
  el.addEventListener('pointerdown', e => {
    down = true; el.setPointerCapture(e.pointerId); el.classList.add('dragging'); el.style.transition = 'box-shadow .25s';
    sx = e.clientX - tx; sy = e.clientY - ty; lx = e.clientX; rot = base;
    const tick = () => { if (!down) return; vx *= .8; rot += (base + clamp(vx * 1.6, -32, 32) - rot) * .25; apply(); requestAnimationFrame(tick); }; tick();
    if (fx) fx.burst(e.clientX, e.clientY, { n: 5, speed: 3, size: 2.5, g: .1 });
  });
  el.addEventListener('pointermove', e => { if (!down) return; tx = e.clientX - sx; ty = e.clientY - sy; vx = e.clientX - lx; lx = e.clientX; apply(); });
  const end = () => { if (!down) return; down = false; el.classList.remove('dragging'); el.style.transition = 'transform .7s cubic-bezier(.34,1.56,.64,1), box-shadow .25s'; rot = base; apply(); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
});

/* ─── torn paper edges on coloured sections ─── */
(function tornEdges() {
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  $$('.sheet.alt, .sheet.dark, .machine, .glass-sec, .tear-top, .contact').forEach(sec => {
    const d = document.createElement('div'); d.className = 'tear'; d.setAttribute('aria-hidden', 'true');
    d.style.background = getComputedStyle(sec).backgroundColor;
    const pts = ['0% 100%']; for (let x = 0; x <= 100.01; x += 1.4) pts.push(`${x.toFixed(1)}% ${Math.round(rnd() * 75)}%`); pts.push('100% 100%');
    d.style.clipPath = `polygon(${pts.join(',')})`; sec.prepend(d);
  });
})();

/* ─── heavy 3D scenes start only when their section is near ───
   Each scene owns a WebGL context, GPU memory and a build step. Starting all of them at page load is what makes weak
   phones struggle, so each one is started when its section is within ~1.5 screens of the viewport (before it is visible),
   and its small script file is fetched ahead of time while the browser is idle. */
function whenNear(el, start, margin = '150% 0px') {
  if (!('IntersectionObserver' in window)) return start();
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); start(); } }, { rootMargin: margin });
  io.observe(el);
}
const idle = cb => ('requestIdleCallback' in window) ? requestIdleCallback(cb, { timeout: 4000 }) : setTimeout(cb, 2000);
if (canWebGL) shown.then(() => idle(() => ['pixelplate', 'ball', 'machine', 'devdesk'].forEach(n => import(`./${n}.js`).catch(() => {}))));

/* ─── portrait assembles from pixels on scroll (lazy) ─── */
(function pixelPlate() {
  const plate = $('#plate'); if (!plate || reduced || !canWebGL) return;
  const img = $('img', plate), frame = $('.plate-frame', plate);
  whenNear(plate, () => import('./pixelplate.js').then(m => m.initPixelPlate({ plate, frame, img })).catch(err => { console.warn('[pixelplate] disabled:', err); plate.classList.remove('pixelated'); }));
})();

/* ─── cricket ball (lazy) ─── */
(function ball() {
  const host = $('#ball-canvas'); if (!host) return;
  if (!canWebGL) { document.body.classList.add('no-webgl-ball'); return; }
  whenNear(host, () => import('./ball.js').then(m => m.initBall(host, { reduced, onBounce: () => {
    if (!fx) return; const r = host.getBoundingClientRect();
    fx.burst(r.left + r.width / 2, r.top + r.height * .72, { n: 12, speed: 6, angle: -Math.PI / 2, spread: 2, size: 3, g: .22 });
  } })).catch(err => { console.warn('[ball] disabled:', err); document.body.classList.add('no-webgl-ball'); }));
})();

/* ─── glass deck for the stack (lazy) ─── */
(function glassDeck() {
  const pin = $('#gl-pin'); if (!pin || lite) return;   // lite: the stack stays a plain flat grid
  import('./glassdeck.js').then(m => m.initGlassDeck({ section: $('#skills'), pin, stage: $('#gl-stage'), cards: $$('.gl-card'), buttons: $$('#gl-index button'), reduced }))
    .catch(err => console.warn('[glassdeck] disabled:', err));
})();

/* ─── experience machine (lazy) ─── */
(function machine() {
  const wrap = $('#mach-pin'); if (!wrap) return;
  const panels = $$('.mach-panel'), navBtns = $$('#mach-nav button');
  if (!canWebGL) { $('#experience').classList.add('machine-flat'); return; }
  whenNear(wrap, () => import('./machine.js').then(m => m.initMachine({ wrap, host: $('#mach-canvas'), svg: $('#mach-lines'), panels, navBtns, hud: $('#mach-hud'), reduced }))
    .catch(err => { console.warn('[machine] disabled:', err); $('#experience').classList.add('machine-flat'); }));
})();

/* ─── projects: developer diorama ─── */
(function devdesk() {
  const wrap = $('#dd-pin'); if (!wrap || !canWebGL) return;
  const box = $('#dd-panels'), sys = $$('#sys-flat .system');
  const panels = sys.map((a, i) => {
    const el = document.createElement('article'); el.className = 'dd-panel'; el.setAttribute('aria-hidden', 'true');
    const idx = a.querySelector('.system-idx'), h3 = a.querySelector('h3'), sub = a.querySelector('.system-sub'), p = a.querySelector('.system-text > p:not(.system-idx):not(.system-sub)'), tags = a.querySelector('.tags');
    el.innerHTML = `<span class="dd-num" aria-hidden="true">0${i + 1}</span><p class="mono dd-ref">${idx ? idx.innerHTML : ''}</p><h3>${h3 ? h3.innerHTML : ''}</h3><p class="dd-sub">${sub ? sub.innerHTML : ''}</p><p class="dd-desc">${p ? p.innerHTML : ''}</p>${tags ? tags.outerHTML : ''}`;
    box.appendChild(el); return el;
  });
  /* the pinned layout is applied up front, so the page keeps its final height and nothing jumps when the 3D starts later */
  const proj = $('#projects'); proj.classList.add('dd-on');
  whenNear(wrap, () => import('./devdesk.js').then(m => { m.initDevDesk({ wrap, host: $('#dd-canvas'), panels, navBtns: $$('#dd-nav button'), hud: $('#dd-hud'), reduced }); })
    .catch(err => { console.warn('[devdesk] disabled:', err); box.innerHTML = ''; proj.classList.remove('dd-on'); }));
})();

/* ─── keeper's reflex mini-game ─── */
(function keeper() {
  const box = $('#keeper'), cv = $('#keeper-cv'); if (!box || !cv) return;
  const g = cv.getContext('2d'), msg = $('#kp-msg'), bestEl = $('#kp-best'), mapEl = $('#kp-map'), cntEl = $('#kp-count');
  const MAP = ['Reads the bowler → reads the logs', 'Quick hands → low-latency code', 'Stumping → catching bugs before they run', "Captain's calls → owning the architecture", 'Staying low → staying calm in prod'];
  let W = 0, H = 0, state = 'idle', t0 = 0, D = 1.2, lane = 0, best = null, caught = 0, res = null, vis = false, raf = 0, lastMsg = 0;
  const dpr = Math.min(devicePixelRatio, perf.dpr);
  const size = () => { W = box.clientWidth; H = box.clientHeight; cv.width = W * dpr; cv.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0); };
  new ResizeObserver(size).observe(box); size();
  const say = (b, s) => { msg.innerHTML = `<b>${b}</b><span>${s}</span>`; };
  function bowl() { state = 'bowling'; D = .85 + Math.random() * .75; lane = (Math.random() - .5) * .5; t0 = performance.now(); res = null; msg.classList.add('off'); }
  function press() {
    if (state === 'idle' || state === 'done') { bowl(); return; }
    if (state !== 'bowling') return;
    const err = ((performance.now() - t0) / 1000 - D) * 1000;
    if (err < -260) { finish('Too early!', `${Math.round(-err)}ms before the ball — keep your hands patient.`, false, err); return; }
    const a = Math.abs(err);
    if (a < 70) finish('Perfect take!', `${Math.round(a)}ms off the ideal. Clean gloves.`, true, err);
    else if (a < 160) finish('Good catch', `${Math.round(a)}ms ${err < 0 ? 'early' : 'late'} — safe hands.`, true, err);
    else finish(err < 0 ? 'Fumbled early' : 'Late hands', `${Math.round(a)}ms ${err < 0 ? 'early' : 'late'}. Go again.`, false, err);
  }
  function finish(b, s, ok, err) {
    state = 'done'; res = { ok, err, at: performance.now() };
    if (ok) { caught++; cntEl.textContent = caught + ' caught'; const a = Math.abs(err); if (best === null || a < best) { best = a; bestEl.textContent = 'best · ' + Math.round(a) + 'ms'; }
      mapEl.textContent = MAP[caught % MAP.length]; const r = cv.getBoundingClientRect(); if (typeof fx !== 'undefined' && fx) fx.burst(r.left + r.width * (.5 + lane * .55), r.top + r.height * .8, { n: 24, speed: 7, size: 4, g: .14 }); }
    say(b, s + '  Click for the next ball.'); msg.classList.remove('off');
  }
  cv.addEventListener('pointerdown', press);
  addEventListener('keydown', e => { if (e.code === 'Space' && vis && !/INPUT|TEXTAREA/.test(document.activeElement.tagName) && box.matches(':hover')) { e.preventDefault(); press(); } });
  function frame(now) {
    if (!vis) return; raf = requestAnimationFrame(frame);
    const ink = '#12110e', sig = '#ff3b1f';
    g.clearRect(0, 0, W, H);
    /* pitch in perspective */
    const hz = H * .2, bot = H * .74, tw = W * .05, bw = W * .5, cx = W / 2;
    g.fillStyle = 'rgba(217,207,184,.5)'; g.beginPath(); g.moveTo(cx - tw, hz); g.lineTo(cx + tw, hz); g.lineTo(cx + bw / 2, bot + H * .12); g.lineTo(cx - bw / 2, bot + H * .12); g.fill();
    g.strokeStyle = 'rgba(18,17,14,.28)'; g.lineWidth = 1;
    [[.0, 1], [.78, 1]].forEach(([u]) => { const y = hz + (bot - hz) * u, hw = tw + (bw / 2 - tw) * u; g.beginPath(); g.moveTo(cx - hw, y); g.lineTo(cx + hw, y); g.stroke(); });
    [[-.5], [.5]].forEach(([s]) => { g.beginPath(); g.moveTo(cx + s * tw * 2, hz); g.lineTo(cx + s * bw, bot + H * .12); g.stroke(); });
    /* far stumps (bowler's end) + near stumps */
    const stump = (x, y, h, w) => { g.fillStyle = ink; [-1, 0, 1].forEach(i => g.fillRect(x + i * w * 1.6 - w / 2, y - h, w, h)); g.fillStyle = sig; g.fillRect(x - w * 2.2, y - h - w, w * 4.4, w * .8); };
    stump(cx, hz + 4, H * .06, 1.4); stump(cx, bot + H * .05, H * .17, 3.2);
    /* ball */
    let u = 0; const el = (now - t0) / 1000;
    if (state === 'bowling') { u = el / D; if (u > 1.28) { finish('Dropped!', 'It went past the gloves.', false, 0); state = 'done'; } }
    else if (state === 'done' && res) u = res.ok ? 1 : (res.err < 0 ? Math.min(1, ((res.at - t0) / 1000) / D) : 1.1);
    if (state === 'bowling' || state === 'done') {
      const uu = Math.min(u, 1.12), pu = Math.pow(Math.max(0, uu), 1.6);
      const bx = cx + lane * bw * pu, y0 = hz + (bot - hz) * pu;
      const bounce = Math.abs(Math.sin(Math.min(uu, 1) * Math.PI * 1.55)) * H * .16 * (1 - uu * .55) * (uu < 1 ? 1 : 0);
      const r = 3 + pu * 15;
      g.fillStyle = 'rgba(18,17,14,.22)'; g.beginPath(); g.ellipse(bx, y0 + r * .6, r * .9, r * .3, 0, 0, 7); g.fill();
      g.fillStyle = sig; g.beginPath(); g.arc(bx, y0 - bounce - r * .4, r, 0, 7); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = Math.max(1, r * .12); g.beginPath(); g.arc(bx, y0 - bounce - r * .4, r * .78, -.9 + el * 9, .9 + el * 9); g.stroke();
    }
    /* gloves */
    const gx = cx + lane * bw, gy = bot + H * .09, near = state === 'bowling' ? clamp(1 - Math.abs(el - D) * 2.4, 0, 1) : (res && res.ok ? 1 : 0);
    g.fillStyle = ink; [-1, 1].forEach(s => { g.beginPath(); g.ellipse(gx + s * (30 - near * 14), gy, 17, 22 + near * 6, s * .35, 0, 7); g.fill(); });
    g.fillStyle = sig; [-1, 1].forEach(s => { g.beginPath(); g.ellipse(gx + s * (30 - near * 14), gy - 4, 10, 12, s * .35, 0, 7); g.fill(); });
    if (state === 'idle') { g.fillStyle = 'rgba(18,17,14,.5)'; g.font = '12px "JetBrains Mono", monospace'; g.textAlign = 'center'; g.fillText('▶ click to bowl the first ball', cx, H * .55); }
  }
  new IntersectionObserver(([e]) => { vis = e.isIntersecting; cancelAnimationFrame(raf); if (vis) raf = requestAnimationFrame(frame); }).observe(box);
  say('Take the catch.', 'Click, tap or press Space the instant the ball hits the gloves.');
})();

/* ─── type "six" anywhere ─── */
(function sixEgg() {
  let buf = '';
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || /input|textarea/i.test(document.activeElement.tagName)) return;
    if (e.key.length !== 1) return;
    buf = (buf + e.key.toLowerCase()).slice(-3);
    if (buf === 'six' && fx) { buf = ''; fx.hitSix(); }
  });
})();

/* ─── optional frame-rate readout: only when the link has ?fps ─── */
import('./perf.js?v=20261216e').then(m => m.initPerf()).catch(() => {});
if (/[?&]fps(&|=|$)/.test(location.search)) import('./fps.js').catch(() => {});

/* ─── for the curious ─── */
console.log('%cNithish Ra%c  — hand-built, vanilla JS + three.js.\nHiring? nithish2370014@ssn.edu.in', 'font:italic 20px Georgia;color:#ff3b1f', 'font:12px monospace;color:#555');
