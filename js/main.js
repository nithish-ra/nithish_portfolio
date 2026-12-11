/* ═══════════════════════════════════════════════════════
   main.js — site behaviour. Vanilla ES modules, no framework.
   Heavy parts (three.js hero, SVG diagrams) are lazy-imported
   so a failure in one can never take the page down with it.
   ═══════════════════════════════════════════════════════ */

const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
const root = document.documentElement;
const pad = (n, l) => String(Math.round(n)).padStart(l, '0');

const canWebGL = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } })();

/* ─── shared particle fx (sparks, confetti, SIX!) ─── */
let fx = null;
import('./fx.js').then(m => { fx = m.initFx(reduced); }).catch(err => console.warn('[fx] disabled:', err));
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
let heroReady = Promise.resolve();
(function initHeroScene() {
  const container = $('#hero-canvas');
  if (!canWebGL) { $('#hero').classList.add('no-webgl'); return; }
  heroReady = import('./hero3d.js')
    .then(m => m.initHero({ container, labelsEl: $('#hero-labels'), tipEl: $('#hero-tip'), chipsEl: $('#legend-chips'), reduced, onBurst: (x, y) => fx && fx.burst(x, y, { n: 28, speed: 9, size: 5, g: .16 }) }))
    .catch(err => { console.warn('[hero3d] disabled:', err); $('#hero').classList.add('no-webgl'); });
})();

/* ─── diagrams (lazy) ─── */
import('./diagrams.js').then(m => m.initDiagrams(reduced)).catch(err => console.warn('[diagrams] disabled:', err));

/* ─── boot sequence ─── */
(function boot() {
  const el = $('#boot'), bar = $('#boot-bar'), pct = $('#boot-pct'), msg = $('#boot-msg');
  const seen = sessionStorage.getItem('nr-booted');
  const total = reduced ? 0 : seen ? 350 : 1300;
  const msgs = ['initialising graph', 'loading typefaces', 'wiring signals', 'ready'];
  let done = false, start = performance.now();
  const finish = () => {
    if (done) return; done = true;
    bar.style.width = '100%'; pct.textContent = '100';
    el.classList.add('done'); root.classList.add('ready');
    sessionStorage.setItem('nr-booted', '1');
    startReveals(); setTimeout(() => el.remove(), 1400);
  };
  const ready = Promise.all([document.fonts ? document.fonts.ready : 0, heroReady]).catch(() => {});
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
    if (reduced) return;
    (function step(now) { const p = clamp((now - t0) / dur, 0, 1); e.target.textContent = (to * (1 - Math.pow(1 - p, 4))).toFixed(dec); if (p < 1) requestAnimationFrame(step); else e.target.textContent = to.toFixed(dec); })(t0);
  }), { threshold: 0.6 });
  $$('[data-count]').forEach(n => { if (!reduced) n.textContent = (0).toFixed(+n.dataset.dec || 0); co.observe(n); });
}

/* ─── scroll-linked: nav, progress, HUD, section spy ─── */
(function scrollChrome() {
  const nav = $('#nav'), prog = $('#progress'), hudSec = $('#hud-sec'), hudPos = $('#hud-pos');
  const secs = $$('[data-sec]'), links = $$('.nav-links a');
  let ticking = false;
  function update() {
    ticking = false;
    const y = window.scrollY, max = document.documentElement.scrollHeight - innerHeight, p = max > 0 ? y / max : 0;
    nav.classList.toggle('scrolled', y > 30);
    prog.style.transform = `scaleX(${p})`;
    hudPos.textContent = `Y ${pad(y, 4)} · ${pad(p * 100, 3)}%`;
    let cur = secs[0];
    secs.forEach(s => { if (s.getBoundingClientRect().top <= innerHeight * 0.4) cur = s; });
    hudSec.textContent = `SEC ${cur.dataset.sec} · ${cur.dataset.name}`;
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
if (finePointer && !reduced) {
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
  const go = id => () => { const t = document.getElementById(id); if (t) t.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }); };
  const open = url => () => window.open(url, '_blank', 'noopener');
  const cmds = [
    { t: 'Profile',            k: 'Go to',  run: go('about') },
    { t: 'Experience log',     k: 'Go to',  run: go('experience') },
    { t: 'Systems / projects', k: 'Go to',  run: go('projects') },
    { t: 'Stack',              k: 'Go to',  run: go('skills') },
    { t: 'Certifications',     k: 'Go to',  run: go('credentials') },
    { t: 'Cricket & campus',   k: 'Go to',  run: go('beyond') },
    { t: 'Contact',            k: 'Go to',  run: go('contact') },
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

/* ─── portrait assembles from pixels on scroll (lazy) ─── */
(function pixelPlate() {
  const plate = $('#plate'); if (!plate || reduced || !canWebGL) return;
  const img = $('img', plate), frame = $('.plate-frame', plate);
  import('./pixelplate.js').then(m => m.initPixelPlate({ plate, frame, img })).catch(err => { console.warn('[pixelplate] disabled:', err); plate.classList.remove('pixelated'); });
})();

/* ─── cricket ball (lazy) ─── */
(function ball() {
  const host = $('#ball-canvas'); if (!host) return;
  if (!canWebGL) { document.body.classList.add('no-webgl-ball'); return; }
  import('./ball.js').then(m => m.initBall(host, { reduced, onBounce: () => {
    if (!fx) return; const r = host.getBoundingClientRect();
    fx.burst(r.left + r.width / 2, r.top + r.height * .72, { n: 12, speed: 6, angle: -Math.PI / 2, spread: 2, size: 3, g: .22 });
  } })).catch(err => { console.warn('[ball] disabled:', err); document.body.classList.add('no-webgl-ball'); });
})();

/* ─── glass deck for the stack (lazy) ─── */
(function glassDeck() {
  const pin = $('#gl-pin'); if (!pin) return;
  import('./glassdeck.js').then(m => m.initGlassDeck({ section: $('#skills'), pin, stage: $('#gl-stage'), cards: $$('.gl-card'), buttons: $$('#gl-index button'), reduced }))
    .catch(err => console.warn('[glassdeck] disabled:', err));
})();

/* ─── experience machine (lazy) ─── */
(function machine() {
  const wrap = $('#mach-pin'); if (!wrap) return;
  const panels = $$('.mach-panel'), navBtns = $$('#mach-nav button');
  if (!canWebGL) { $('#experience').classList.add('machine-flat'); return; }
  import('./machine.js').then(m => m.initMachine({ wrap, host: $('#mach-canvas'), svg: $('#mach-lines'), panels, navBtns, hud: $('#mach-hud'), reduced }))
    .catch(err => { console.warn('[machine] disabled:', err); $('#experience').classList.add('machine-flat'); });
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
  import('./devdesk.js').then(m => { m.initDevDesk({ wrap, host: $('#dd-canvas'), panels, navBtns: $$('#dd-nav button'), hud: $('#dd-hud'), reduced }); $('#projects').classList.add('dd-on'); })
    .catch(err => { console.warn('[devdesk] disabled:', err); box.innerHTML = ''; });
})();

/* ─── drag-to-reveal card ─── */
(function reveal() {
  const box = $('#reveal'); if (!box) return;
  let x = 50, drag = false;
  const set = v => { x = clamp(v, 3, 97); box.style.setProperty('--x', x + '%'); box.setAttribute('aria-valuenow', Math.round(x)); };
  const at = e => set((e.clientX - box.getBoundingClientRect().left) / box.offsetWidth * 100);
  box.addEventListener('pointerdown', e => { drag = true; box.classList.add('drag'); box.setPointerCapture(e.pointerId); at(e); });
  box.addEventListener('pointermove', e => { if (drag) at(e); });
  const up = () => { drag = false; box.classList.remove('drag'); };
  box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
  box.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') set(x - 5); if (e.key === 'ArrowRight') set(x + 5); });
  if (reduced) return;
  new IntersectionObserver(([en], o) => {                 // one friendly nudge when it first appears
    if (!en.isIntersecting) return; o.disconnect();
    const t0 = performance.now();
    (function nudge(now) { const p = (now - t0) / 1800; if (p >= 1 || drag) return set(drag ? x : 50); set(50 + Math.sin(p * Math.PI * 2) * 30 * (1 - p)); requestAnimationFrame(nudge); })(t0);
  }, { threshold: .6 }).observe(box);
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

/* ─── for the curious ─── */
console.log('%cNithish Ra%c  — hand-built, vanilla JS + three.js.\nHiring? nithish2370014@ssn.edu.in', 'font:italic 20px Georgia;color:#ff3b1f', 'font:12px monospace;color:#555');
