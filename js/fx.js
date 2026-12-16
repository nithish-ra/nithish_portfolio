/* ═══════════════════════════════════════════════════════
   fx.js — one shared 2D canvas for sparks & confetti, plus the
   "SIX!" slam. The loop only runs while particles exist.
   ═══════════════════════════════════════════════════════ */
const COLORS = ['#ff3b1f', '#12110e', '#f1eee6', '#ffb703', '#ff3b1f'];

export function initFx(reduced) {
  const c = document.createElement('canvas');
  c.className = 'fx'; c.setAttribute('aria-hidden', 'true');
  document.body.appendChild(c);
  const ctx = c.getContext('2d');
  const P = []; let W = 0, H = 0, running = false;

  const size = () => {
    const d = Math.min(devicePixelRatio || 1, (window.__perf && window.__perf.dpr) || 2); W = innerWidth; H = innerHeight;
    c.width = W * d; c.height = H * d; c.style.width = W + 'px'; c.style.height = H + 'px'; ctx.setTransform(d, 0, 0, d, 0, 0);
  };
  size(); addEventListener('resize', size);

  function tick() {
    ctx.clearRect(0, 0, W, H);
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i];
      p.vy += p.g; p.vx *= .985; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life -= p.decay;
      if (p.life <= 0 || p.y > H + 40) { P.splice(i, 1); continue; }
      ctx.save(); ctx.globalAlpha = Math.min(1, p.life * 2.2); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.col;
      if (p.shape) ctx.fillRect(-p.r, -p.r * .45, p.r * 2, p.r * .9); else { ctx.beginPath(); ctx.arc(0, 0, p.r * .7, 0, 7); ctx.fill(); }
      ctx.restore();
    }
    if (P.length) requestAnimationFrame(tick); else { running = false; ctx.clearRect(0, 0, W, H); }
  }

  function burst(x, y, o = {}) {
    if (reduced) return;
    const n = o.n || 12;
    for (let i = 0; i < n; i++) {
      const a = (o.angle ?? Math.random() * Math.PI * 2) + (o.spread ? (Math.random() - .5) * o.spread : 0);
      const s = (o.speed || 6) * (.4 + Math.random());
      P.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: 2 + Math.random() * (o.size || 4), rot: Math.random() * 6, vr: (Math.random() - .5) * .4,
        life: 1, decay: .011 + Math.random() * .012, g: o.g ?? .2, col: COLORS[(Math.random() * COLORS.length) | 0], shape: Math.random() < .55,
      });
    }
    if (!running) { running = true; requestAnimationFrame(tick); }
  }

  const six = document.createElement('div');
  six.className = 'six'; six.setAttribute('aria-hidden', 'true'); six.innerHTML = '<span>SIX!</span>';
  document.body.appendChild(six);

  function hitSix() {
    six.classList.remove('go'); void six.offsetWidth; six.classList.add('go');
    if (reduced) return;
    [0, 160, 340, 520].forEach(t => setTimeout(() => {
      burst(0, H, { n: 38, speed: 17, angle: -Math.PI / 3, spread: .9, g: .32, size: 6 });
      burst(W, H, { n: 38, speed: 17, angle: -Math.PI * 2 / 3, spread: .9, g: .32, size: 6 });
    }, t));
  }

  return { burst, hitSix };
}
