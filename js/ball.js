/* ═══════════════════════════════════════════════════════
   ball.js — a cricket ball you can actually play with.
   Drag to spin (with inertia), click to bounce. It drops in when
   the section scrolls into view. Seam + stitches are modelled,
   not textured: a raised seam tube and two rows of instanced
   stitch boxes aligned to the surface.
   ═══════════════════════════════════════════════════════ */
import * as THREE from '../vendor/three.module.min.js';

export function initBall(container, { reduced, onBounce } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  container.appendChild(renderer.domElement);
  const canvas = renderer.domElement;
  canvas.style.touchAction = 'pan-y';

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  camera.position.set(0, 0.5, 8);
  camera.lookAt(0, -0.2, 0);

  scene.add(new THREE.AmbientLight(0xffffff, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(3, 5, 6); scene.add(key);
  const rim = new THREE.DirectionalLight(0xff7a5a, 1.6); rim.position.set(-5, 1, -3); scene.add(rim);

  const R = 1.15, REST = -0.15, FLOOR = REST;
  const ball = new THREE.Group(); scene.add(ball);

  ball.add(new THREE.Mesh(new THREE.SphereGeometry(R, 72, 56), new THREE.MeshStandardMaterial({ color: 0xd9260f, roughness: 0.38, metalness: 0.04 })));

  const cream = new THREE.MeshStandardMaterial({ color: 0xeee5cc, roughness: 0.85 });
  const seamPts = Array.from({ length: 96 }, (_, i) => { const t = i / 96 * Math.PI * 2; return new THREE.Vector3(Math.cos(t) * R * 1.004, 0, Math.sin(t) * R * 1.004); });
  const seam = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(seamPts, true), 160, 0.026, 8, true), cream);
  ball.add(seam);

  const N = 44, rows = [{ lat: 0.1, sgn: 1 }, { lat: -0.1, sgn: -1 }];
  const stitch = new THREE.InstancedMesh(new THREE.BoxGeometry(0.014, 0.115, 0.014), cream, N * rows.length);
  const m = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0);
  let k = 0;
  rows.forEach((row, ri) => {
    for (let i = 0; i < N; i++) {
      const th = (i + ri * 0.5) / N * Math.PI * 2, y = row.lat;
      const rr = Math.sqrt(R * R - y * y) * 1.004;
      const pos = new THREE.Vector3(Math.cos(th) * rr, y, Math.sin(th) * rr);
      const n = pos.clone().normalize();
      const tan = new THREE.Vector3(-Math.sin(th), 0, Math.cos(th));
      const dir = up.clone().multiplyScalar(Math.cos(0.6) * row.sgn).addScaledVector(tan, Math.sin(0.6));
      dir.addScaledVector(n, -dir.dot(n)).normalize();
      const x = new THREE.Vector3().crossVectors(dir, n).normalize();
      m.makeBasis(x, dir, n).setPosition(pos);
      stitch.setMatrixAt(k++, m);
    }
  });
  ball.add(stitch);
  ball.rotation.set(0.45, 0.4, 0.25);

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = FLOOR - R - 0.02; scene.add(shadow);

  /* state */
  let y = reduced ? REST : 4, vy = 0, squash = 0, dropped = !!reduced, dragging = false, moved = 0, lx = 0, ly = 0, vxr = 0, vyr = 0;
  let visible = false, raf = 0, last = performance.now();
  const ax = new THREE.Vector3(1, 0, 0), ay = new THREE.Vector3(0, 1, 0);

  function bounce(power = 7.5) { vy = power; if (onBounce) onBounce(); }
  canvas.addEventListener('pointerdown', e => { dragging = true; moved = 0; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; });
  canvas.addEventListener('pointermove', e => {
    if (!dragging) return;
    const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    ball.rotateOnWorldAxis(ay, dx * 0.012); ball.rotateOnWorldAxis(ax, dy * 0.012);
    vxr = dx * 0.012; vyr = dy * 0.012;
  });
  const up2 = () => { if (!dragging) return; dragging = false; canvas.style.cursor = ''; if (moved < 5) bounce(); };
  canvas.addEventListener('pointerup', up2); canvas.addEventListener('pointercancel', up2);

  function resize() {
    const r = container.getBoundingClientRect(), W = Math.max(1, r.width), H = Math.max(1, r.height);
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(W, H, false);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    camera.aspect = W / H; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(container); resize();

  function loop(now) {
    if (!visible || document.hidden) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.04, (now - last) / 1000); last = now;

    if (!dragging) {                                    // inertia + idle spin
      ball.rotateOnWorldAxis(ay, vxr + (reduced ? 0 : 0.0045)); ball.rotateOnWorldAxis(ax, vyr);
      vxr *= 0.95; vyr *= 0.95;
    }
    if (!reduced) {                                     // bounce physics
      vy -= 19 * dt; y += vy * dt;
      if (y <= REST) {
        y = REST;
        if (Math.abs(vy) > 1.6) { squash = Math.min(0.2, Math.abs(vy) * 0.022); vy = -vy * 0.62; } else vy = 0;
      }
      squash *= 0.86;
    }
    ball.position.y = y; ball.scale.set(1 + squash * 0.6, 1 - squash, 1 + squash * 0.6);
    const h = Math.max(0, y - REST), s = Math.max(0.35, 1 - h * 0.12);
    shadow.scale.set(R * 1.05 * s, R * 1.05 * s, 1); shadow.material.opacity = 0.34 * s;
    renderer.render(scene, camera);
  }

  new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    if (visible) { if (!dropped) { dropped = true; y = 4; vy = 0; } last = performance.now(); loop(last); }
  }, { threshold: 0.25 }).observe(container);
  return { bounce };
}
