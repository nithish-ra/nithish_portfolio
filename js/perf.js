/* ═══════════════════════════════════════════════════════
   perf.js — performance tiers: Full (the normal site) · Balanced · Lite.
   The tier is chosen before first paint by the inline script in index.html (window.__perf).
   This file adds: the small switcher in the nav, a frame-rate watch that steps down automatically
   on a machine that is really struggling, and a one-line notice. Switching reloads the page,
   because the cleanest way to stop a running 3D scene is not to start it.
   ═══════════════════════════════════════════════════════ */
const MODES = [['full', 'Full', 'All 3D scenes and effects'], ['balanced', 'Balanced', '3D kept, lighter effects'], ['lite', 'Lite', 'Static layout, no 3D']];
const perf = window.__perf || { mode: 'full', auto: false, weak: false };
const root = document.documentElement;

function go(mode, manual) {
  try {
    if (manual) { localStorage.setItem('nr-perf', mode); sessionStorage.removeItem('nr-auto'); sessionStorage.removeItem('nr-auto-told'); }
    else sessionStorage.setItem('nr-auto', mode);
  } catch (e) { /* storage blocked: fall back to a link parameter below */ }
  const u = new URL(location.href);
  ['lite', 'balanced', 'full'].forEach(k => u.searchParams.delete(k));
  let saved = false; try { saved = localStorage.getItem('nr-perf') === mode || sessionStorage.getItem('nr-auto') === mode; } catch (e) {}
  if (!saved) u.searchParams.set(mode, '');
  /* Assigning the same address (for example one that already ends in #projects) does not reload the page,
     so the new tier would be saved but never applied. Reload explicitly in that case. */
  if (u.href === location.href) location.reload(); else location.assign(u.href);
}

function toast(title, text, label, onClick) {
  if (document.getElementById('perf-toast')) return;
  const t = document.createElement('div'); t.id = 'perf-toast'; t.setAttribute('role', 'alert');
  t.innerHTML = '<i class="pt-ico" aria-hidden="true">!</i><div class="pt-msg"><b></b><span></span></div><button type="button" class="pt-go"></button><button type="button" class="x" aria-label="Dismiss">\u00d7</button>';
  t.querySelector('b').textContent = title; t.querySelector('span').textContent = text;
  const go = t.querySelector('.pt-go'); go.textContent = label; go.onclick = onClick;
  const close = () => { t.classList.remove('show'); setTimeout(() => t.remove(), 500); };
  t.querySelector('.x').onclick = close;
  document.body.appendChild(t);
  requestAnimationFrame(() => requestAnimationFrame(() => t.classList.add('show')));
  let timer = setTimeout(close, 25000);                         // long enough to be read; pauses while the pointer is on it
  t.addEventListener('pointerenter', () => clearTimeout(timer));
  t.addEventListener('pointerleave', () => { timer = setTimeout(close, 6000); });
}

function menu() {
  const box = document.getElementById('perf'); if (!box) return;
  const cur = MODES.find(m => m[0] === perf.mode) || MODES[0];
  box.innerHTML = `<button class="perf-btn" type="button" aria-haspopup="true" aria-expanded="false" title="Performance mode"><i></i>${cur[1]}</button>
    <div class="perf-menu" role="menu" hidden>${MODES.map(m => `<button type="button" role="menuitemradio" aria-checked="${m[0] === perf.mode}" data-m="${m[0]}"><b>${m[1]}</b><small>${m[2]}</small></button>`).join('')}</div>`;
  const btn = box.firstElementChild, pop = box.lastElementChild;
  const set = open => { pop.hidden = !open; btn.setAttribute('aria-expanded', open); };
  btn.addEventListener('click', e => { e.stopPropagation(); set(pop.hidden); });
  document.addEventListener('click', e => { if (!box.contains(e.target)) set(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape') set(false); });
  pop.addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (!b) return; if (b.dataset.m === perf.mode) return set(false); go(b.dataset.m, true); });
}

/* Watches real frame times for the first ~90 s of the visit, in 3-second windows (skipping hidden-tab time).
   Two bad windows in a row => step down one tier (Full -> Balanced -> Lite). Never overrides a choice the visitor made themselves. */
function watch() {
  let manual = false; try { manual = !!localStorage.getItem('nr-perf'); } catch (e) {}
  if (manual || perf.mode === 'lite' || /[?&](lite|balanced|full)(&|=|$)/.test(location.search)) return;
  let last = 0, acc = 0, n = 0, bad = 0, total = 0, off = false, advised = false;
  document.addEventListener('visibilitychange', () => { last = 0; acc = 0; n = 0; });   // time spent in another tab is not page cost
  const step = now => {
    if (off) return;
    if (document.hidden) { last = 0; return requestAnimationFrame(step); }
    if (last) {
      const dt = now - last;
      acc += Math.min(dt, 250); n++;      // a slow frame counts as slow (capped, so one long hitch can't decide alone)
      if (acc >= 3000) {
        const fps = n * 1000 / acc; total += acc; acc = 0; n = 0;
        const limit = perf.mode === 'full' ? 38 : 22;
        if (fps < limit) bad++; else bad = 0;
        if (bad >= 2) {
          off = true;
          return go(perf.mode === 'balanced' || fps < 12 ? 'lite' : 'balanced', false);   // one tier at a time; straight to Lite only if it is crawling (< 12 fps)
        }
        if (!advised && perf.weak && perf.mode === 'full' && fps < 50) {
          advised = true; toast('Running a little slowly?', 'Lite mode keeps the same content with far lighter effects.', 'Try Lite mode', () => go('lite', true));
        }
        if (total > 90000) { off = true; return; }
      }
    }
    last = now; requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function initPerf() {
  menu();
  if (perf.auto) {                                              // tell the visitor once per session, not on every reload
    let told = false; try { told = !!sessionStorage.getItem('nr-auto-told'); sessionStorage.setItem('nr-auto-told', '1'); } catch (e) {}
    if (!told) toast(`Switched to ${perf.mode === 'lite' ? 'Lite' : 'Balanced'} mode`, 'The page was running slowly on this device, so heavy effects are now off.', 'Back to Full', () => go('full', true));
  }
  const start = () => setTimeout(watch, 1500);
  if (root.classList.contains('ready')) start();
  else new MutationObserver((_, o) => { if (root.classList.contains('ready')) { o.disconnect(); start(); } }).observe(root, { attributes: true, attributeFilter: ['class'] });
}
