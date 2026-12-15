/* ═══════════════════════════════════════════════════════
   glassdeck.js — the tech stack as a deck of frosted-glass layers.

   Real HTML cards (crisp text, real backdrop-filter) placed in 3D
   with CSS transforms. One continuous value `f` (0 … N-1) decides
   where every card sits: the card at f flies forward-left and
   dissolves, the ones behind it step up and into focus.

   f is driven by scroll through a pinned section, but you can also
   drag/swipe the deck sideways (which just scrolls the page for
   you), click a layer behind, or use the index.
   ═══════════════════════════════════════════════════════ */
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function initGlassDeck({ section, pin, stage, cards, buttons, reduced }) {
  const N = cards.length;
  section.classList.add('on');

  let f = 0, target = 0, visible = false, raf = 0, last = performance.now();
  let mx = 0, my = 0, tx = 0, ty = 0;              // pointer tilt (smoothed)
  const stick = pin.firstElementChild;

  const span = () => Math.max(1, pin.offsetHeight - innerHeight);
  const pinTop = () => scrollY + pin.getBoundingClientRect().top;
  const goTo = i => scrollTo({ top: pinTop() + (i / (N - 1)) * span(), behavior: reduced ? 'auto' : 'smooth' });

  buttons.forEach((b, i) => b.addEventListener('click', () => goTo(i)));
  cards.forEach((c, i) => c.addEventListener('click', e => { if (Math.abs(i - f) > .6 && !drag.moved) { e.preventDefault(); goTo(i); } }));

  /* drag / swipe sideways → scroll the page for you */
  const drag = { on: false, x: 0, moved: 0 };
  stage.addEventListener('pointerdown', e => { drag.on = true; drag.x = e.clientX; drag.moved = 0; stage.setPointerCapture(e.pointerId); stage.classList.add('grab'); });
  stage.addEventListener('pointermove', e => {
    const r = stage.getBoundingClientRect();
    mx = (e.clientX - r.left) / r.width * 2 - 1; my = (e.clientY - r.top) / r.height * 2 - 1;
    const c = cards[clamp(Math.round(f), 0, N - 1)];
    const cr = c.getBoundingClientRect();
    c.style.setProperty('--sx', ((e.clientX - cr.left) / cr.width * 100).toFixed(1) + '%');
    c.style.setProperty('--sy', ((e.clientY - cr.top) / cr.height * 100).toFixed(1) + '%');
    if (!drag.on) return;
    const dx = e.clientX - drag.x; drag.x = e.clientX; drag.moved += Math.abs(dx);
    scrollBy({ top: -dx * (span() / (N - 1)) / 300, behavior: 'instant' });
  });
  const up = () => { drag.on = false; stage.classList.remove('grab'); setTimeout(() => { drag.moved = 0; }, 0); };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('pointerleave', () => { mx = 0; my = 0; });

  let cur = 0, snap = true, stepAt = 0; const DWELL = 230;
  const narrow = () => innerWidth < 760;
  /* always settle on a whole card, so a passed card never lingers over the current one */
  const at = () => Math.round(clamp(-pin.getBoundingClientRect().top / span(), 0, 1) * (N - 1));

  function place() {
    const k = narrow() ? .55 : 1;
    cards.forEach((c, i) => {
      const d = i - f;
      let x, y, z, ry, o, show = true;
      if (d < 0) {                                           // already passed: sweeps out front-left
        const a = Math.min(1, -d / .9);      // gone completely before the next card settles
        x = -a * 560 * k; y = a * -70; z = a * 160; ry = a * 32; o = (1 - a) * (1 - a); show = a < 1;
      } else {                                               // still ahead: stacked behind, rising & receding
        x = d * 70 * k; y = -d * 40; z = -d * 190; ry = -d * 3.5; o = Math.max(0, 1 - d * .2); show = d < 5.4;
      }
      c.style.display = show ? '' : 'none';
      if (!show) return;
      c.style.transform = `translate(-50%,-50%) translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,${z.toFixed(1)}px) rotateY(${ry.toFixed(2)}deg)`;
      c.style.opacity = o.toFixed(3);
      c.style.pointerEvents = d < -.5 ? 'none' : '';          // a card that has flown past must not catch clicks
      c.style.zIndex = String(100 - Math.round(d * 10 + 20));
      c.classList.toggle('front', Math.abs(d) < .5);
    });
    const near = clamp(Math.round(f), 0, N - 1);
    buttons.forEach((b, i) => b.classList.toggle('on', i === near));
    stage.style.transform = `rotateX(${(-ty * 5).toFixed(2)}deg) rotateY(${(tx * 8).toFixed(2)}deg)`;
    stick.style.setProperty('--p', (f / (N - 1)).toFixed(4));
    stick.style.setProperty('--mx', tx.toFixed(3));
  }

  function loop(now) {
    if (!visible || document.hidden) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    /* the card on screen moves one step at a time with a short pause, so a fast scroll plays each card in order instead of skipping */
    const want = at();
    const wall = performance.now();      // real clock, so a stalled frame can't make two steps run back to back
    if (snap) { snap = false; cur = want; stepAt = wall; }
    else if (cur !== want && wall - stepAt > DWELL) { cur += Math.sign(want - cur); stepAt = wall; }
    target = cur;
    const k = reduced ? 1 : 1 - Math.exp(-dt * 7);
    f += (target - f) * k;
    tx += (mx - tx) * (reduced ? 1 : 1 - Math.exp(-dt * 5)); ty += (my - ty) * (reduced ? 1 : 1 - Math.exp(-dt * 5));
    place();
  }
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) { snap = true; last = performance.now(); loop(last); } }, { threshold: 0 }).observe(pin);
  f = target = cur = at();
  place();
}
