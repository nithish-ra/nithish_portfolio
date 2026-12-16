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
  const BX = 0.75; ball.position.x = BX;

  /* ── the bat: willow blade (extruded, bevelled), splice, grip, maker's mark ── */
  const wood = new THREE.MeshStandardMaterial({ color: 0xe2c595, roughness: 0.55, metalness: 0.02 });
  const woodDark = new THREE.MeshStandardMaterial({ color: 0xc79f66, roughness: 0.6 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0xd9260f, roughness: 0.85 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x15120f, roughness: 0.9 });
  const BH = 1.55, BW = 0.31;
  const sh = new THREE.Shape();
  sh.moveTo(-BW, 0); sh.lineTo(-BW, -BH + 0.14); sh.quadraticCurveTo(-BW, -BH, -BW + 0.14, -BH);
  sh.lineTo(BW - 0.14, -BH); sh.quadraticCurveTo(BW, -BH, BW, -BH + 0.14); sh.lineTo(BW, 0); sh.lineTo(-BW, 0);
  const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 4, curveSegments: 10 }), wood);
  blade.position.z = -0.05;
  const batModel = new THREE.Group(); batModel.add(blade);
  const spliceM = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.2, 0.34, 18), woodDark); spliceM.position.y = 0.17; batModel.add(spliceM);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.78, 16), rubber); handle.position.y = 0.34 + 0.39; batModel.add(handle);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.5, 16), gripMat); grip.position.y = 0.34 + 0.5; batModel.add(grip);
  for (let i = 0; i < 6; i++) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.008, 6, 20), rubber); ring.rotation.x = Math.PI / 2; ring.position.y = 0.34 + 0.3 + i * 0.08; batModel.add(ring); }
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 10), rubber); knob.position.y = 1.13; knob.scale.y = 0.6; batModel.add(knob);
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.46), new THREE.MeshStandardMaterial({ color: 0xd9260f, roughness: 0.7 }));
  mark.position.set(0, -0.62, 0.101); batModel.add(mark);
  const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.06), new THREE.MeshStandardMaterial({ color: 0xeee5cc, roughness: 0.8 }));
  stripe.position.set(0, -0.62, 0.103); batModel.add(stripe);
  batModel.position.y = -1.13;                       // pivot = the top of the handle, where the hands are
  const bat = new THREE.Group(); bat.add(batModel); bat.scale.setScalar(0.95); bat.position.set(-2.05, 1.28, 0.15);
  const REST_A = -0.14; bat.rotation.z = REST_A; scene.add(bat);

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.set(BX, FLOOR - R - 0.02, 0); scene.add(shadow);

  /* state */
  let bx = BX, vbx = 0, swing = -1, hit = false, clock = 0;
  let y = reduced ? REST : 4, vy = 0, squash = 0, dropped = !!reduced, dragging = false, moved = 0, lx = 0, ly = 0, vxr = 0, vyr = 0;
  let visible = false, raf = 0, last = performance.now();
  const ax = new THREE.Vector3(1, 0, 0), ay = new THREE.Vector3(0, 1, 0);

  function bounce(power = 7.5) { vy = power; if (onBounce) onBounce(); }
  function startSwing() { if (swing < 0) { swing = 0; hit = false; } }
  canvas.addEventListener('pointerdown', e => { dragging = true; moved = 0; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; });
  canvas.addEventListener('pointermove', e => {
    if (!dragging) return;
    const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    ball.rotateOnWorldAxis(ay, dx * 0.012); ball.rotateOnWorldAxis(ax, dy * 0.012);
    vxr = dx * 0.012; vyr = dy * 0.012;
  });
  const up2 = () => { if (!dragging) return; dragging = false; canvas.style.cursor = ''; if (moved < 5) startSwing(); };
  canvas.addEventListener('pointerup', up2); canvas.addEventListener('pointercancel', up2);

  function resize() {
    const r = container.getBoundingClientRect(), W = Math.max(1, r.width), H = Math.max(1, r.height);
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, (window.__perf && window.__perf.dpr) || 2)); renderer.setSize(W, H, false);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    camera.aspect = W / H; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(container); resize();

  function loop(now) {
    if (!visible || document.hidden) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.04, (now - last) / 1000); last = now;

    clock += dt;
    if (swing >= 0) {                                   // wind-up → strike → follow-through
      swing += dt / 0.95; const u = swing; let a;
      if (u < 0.28) { const k = u / 0.28; a = REST_A + (-0.95 - REST_A) * (1 - (1 - k) * (1 - k)); }
      else if (u < 0.46) { const k = (u - 0.28) / 0.18; a = -0.95 + (0.66 + 0.95) * k * k; }
      else { const k = Math.min(1, (u - 0.46) / 0.54); a = 0.66 + (REST_A - 0.66) * (1 - Math.pow(1 - k, 3)); }
      if (!hit && u >= 0.44) { hit = true; if (!reduced) { vy = 8.6; vbx = 4.6; vxr += 0.2; squash = 0.2; } if (onBounce) onBounce(); }
      bat.rotation.z = a; if (swing >= 1) { swing = -1; bat.rotation.z = REST_A; }
    } else bat.rotation.z = REST_A + (reduced ? 0 : Math.sin(clock * 1.3) * 0.025);
    if (!reduced) { vbx += (-(bx - BX) * 16 - vbx * 3.2) * dt; bx += vbx * dt; }
    ball.position.x = bx; shadow.position.x = bx;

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
