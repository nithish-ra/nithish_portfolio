/* ═══════════════════════════════════════════════════════
   pixelplate.js — the portrait assembles itself as you scroll.

   The photo is sampled into an 88×110 grid. Every cell becomes
   one instanced tile that remembers its own colour, a scattered
   start position in 3D, and a staggered delay. All motion runs in
   the vertex shader (≈9,700 tiles, one draw call); scroll only
   moves a single uniform.

   When the mosaic is complete it cross-fades into the real <img>,
   so the final state is the untouched full-colour photo. After
   that, hovering the portrait lifts tiles off it around the cursor.
   ═══════════════════════════════════════════════════════ */
import * as THREE from '../vendor/three.module.min.js';

const GW = 88, GH = 110;                 // grid (aspect 4:5, same as the photo frame)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function sample(img) {
  const c = document.createElement('canvas'); c.width = GW; c.height = GH;
  const g = c.getContext('2d', { willReadFrequently: true });
  const s = Math.max(GW / img.naturalWidth, GH / img.naturalHeight);       // object-fit: cover, object-position: center top
  const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
  g.imageSmoothingQuality = 'high'; g.drawImage(img, (GW - dw) / 2, 0, dw, dh);
  return g.getImageData(0, 0, GW, GH).data;
}

export async function initPixelPlate({ plate, frame, img }) {
  const src = new Image(); src.decoding = 'async'; src.src = img.currentSrc || img.src;
  await src.decode();
  const px = sample(src);

  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement; canvas.className = 'plate-px';
  frame.appendChild(canvas);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 40);

  /* instanced attributes */
  const N = GW * GH, cell = 1 / GW;
  const aEnd = new Float32Array(N * 3), aStart = new Float32Array(N * 3), aColor = new Float32Array(N * 3), aRand = new Float32Array(N * 3);
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let j = 0, k = 0; j < GH; j++) {
    for (let i = 0; i < GW; i++, k++) {
      const x = (i + .5) / GW - .5, y = .625 - (j + .5) * (1.25 / GH);
      aEnd.set([x, y, 0], k * 3);
      const a = rnd() * Math.PI * 2, r = .6 + rnd() * 1.35;                 // a scattered cloud, deeper than the plane
      aStart.set([Math.cos(a) * r * 1.15, Math.sin(a) * r * .95, -1.4 + rnd() * 3.2], k * 3);
      aColor.set([px[k * 4] / 255, px[k * 4 + 1] / 255, px[k * 4 + 2] / 255], k * 3);
      const dc = Math.hypot(x * 1.2, y) / .9;                              // centre-out, with noise
      aRand.set([clamp(dc * .55 + rnd() * .45, 0, 1), rnd(), rnd()], k * 3);
    }
  }
  const geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
  geo.setAttribute('aEnd', new THREE.InstancedBufferAttribute(aEnd, 3));
  geo.setAttribute('aStart', new THREE.InstancedBufferAttribute(aStart, 3));
  geo.setAttribute('aColor', new THREE.InstancedBufferAttribute(aColor, 3));
  geo.setAttribute('aRand', new THREE.InstancedBufferAttribute(aRand, 3));
  geo.instanceCount = N;

  const uniforms = { uP: { value: 0 }, uTime: { value: 0 }, uCell: { value: cell }, uShow: { value: 1 }, uMouse: { value: new THREE.Vector2(9, 9) }, uOn: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true,
    vertexShader: `
      attribute vec3 aEnd; attribute vec3 aStart; attribute vec3 aColor; attribute vec3 aRand;
      uniform float uP, uTime, uCell, uOn; uniform vec2 uMouse;
      varying vec3 vC; varying float vNear;
      void main(){
        float t = clamp((uP - aRand.x * .62) / .38, 0., 1.);
        float e = 1. - pow(1. - t, 3.);
        vec3 p = mix(aStart, aEnd, e);
        float far = 1. - e;
        p += far * .09 * vec3(sin(uTime * .7 + aRand.y * 40.), cos(uTime * .6 + aRand.z * 40.), sin(uTime * .5 + aRand.y * 12.));
        // cursor: tiles are pushed away from it (and lifted off the plane)
        vec2 d = p.xy - uMouse; float dist = length(d);
        float near = (1. - smoothstep(0., .26, dist)) * uOn;
        p.xy += normalize(d + 1e-4) * near * (.07 + .14 * aRand.z);
        p.z  += near * (.15 + .3 * aRand.y);
        float size = uCell * mix(.28 + aRand.z * .3, 1.04, e) * mix(1., .6, near);
        vC = aColor; vNear = smoothstep(.04, .5, near);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p + vec3(position.xy * size, 0.), 1.);
      }`,
    fragmentShader: `
      uniform float uShow; varying vec3 vC; varying float vNear;
      void main(){ float a = max(uShow, vNear); if (a < .01) discard; gl_FragColor = vec4(vC, a); }`,
  });
  scene.add(new THREE.Mesh(geo, mat)); scene.children[0].frustumCulled = false;

  /* layout: canvas = photo rect + margin, so tiles can fly in from outside the frame */
  let cw = 1, ch = 1, imgW = 1, imgH = 1, rect = { x: 0, y: 0 };
  function layout() {
    imgW = img.offsetWidth; imgH = img.offsetHeight; if (!imgW) return;
    const mx = innerWidth > 900 ? imgW * .7 : imgW * .22, my = imgH * .3;
    cw = imgW + mx * 2; ch = imgH + my * 2;
    canvas.style.cssText = `left:${img.offsetLeft - mx}px;top:${img.offsetTop - my}px;width:${cw}px;height:${ch}px`;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, (window.__perf && window.__perf.dpr) || 2)); renderer.setSize(cw, ch, false);
    const hw = 1.25 * ch / imgH;                                      // visible world height at z = 0
    camera.aspect = cw / ch; camera.position.z = hw / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.updateProjectionMatrix();
    rect = { x: 0, y: 0, hw };
  }
  new ResizeObserver(layout).observe(img); layout();

  /* pointer → plane coordinates */
  let mx = 9, my = 9, onT = 0;
  addEventListener('pointermove', e => {
    const r = canvas.getBoundingClientRect(); if (!r.width) return;
    const nx = (e.clientX - r.left) / r.width * 2 - 1, ny = -((e.clientY - r.top) / r.height * 2 - 1);
    mx = nx * (rect.hw * camera.aspect) / 2; my = ny * rect.hw / 2;
    const inside = Math.abs(mx) < .62 && Math.abs(my) < .75;
    onT = inside ? 1 : 0;
  }, { passive: true });

  /* loop */
  const tgt = () => clamp((innerHeight * .98 - plate.getBoundingClientRect().top) / (innerHeight * .84), 0, 1);
  let cur = tgt(), visible = false, raf = 0, last = performance.now(), t = 0;       // start where the page already is
  plate.style.setProperty('--img-o', smooth(.9, .995, cur).toFixed(3));
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) { last = performance.now(); loop(last); } }, { rootMargin: '300px' }).observe(plate);

  function loop(now) {
    if (!visible || document.hidden) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(.05, (now - last) / 1000); last = now; t += dt;
    const target = tgt();
    cur += (target - cur) * (1 - Math.exp(-dt * 5));
    uniforms.uP.value = cur; uniforms.uTime.value = t;
    uniforms.uShow.value = 1 - smooth(.93, .995, cur);
    uniforms.uMouse.value.set(mx, my);
    uniforms.uOn.value += (onT - uniforms.uOn.value) * (1 - Math.exp(-dt * 10));
    plate.style.setProperty('--img-o', smooth(.9, .995, cur).toFixed(3));
    const idle = cur > .995 && uniforms.uOn.value < .01;
    canvas.style.visibility = idle ? 'hidden' : 'visible';
    if (!idle) renderer.render(scene, camera);
  }
  plate.classList.add('pixelated');
  return { tiles: N };
}
