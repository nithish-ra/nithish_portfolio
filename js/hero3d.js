/* ═══════════════════════════════════════════════════════
   hero3d.js — the stack as a knowledge graph.

   Every node is something I actually use; edges are real
   relationships (hub → member, plus cross-domain bridges such
   as LangGraph ↔ FastAPI or Kafka ↔ Spark). Orange "signals"
   random-walk the graph — a nod to CogniTwin, which does the
   same thing with concepts and misconceptions.
   ═══════════════════════════════════════════════════════ */
import * as THREE from '../vendor/three.module.min.js';

const CLUSTERS = [
  { id: 'ai',   name: 'AI / ML',   color: '#ff3b1f', at: [-2.35,  0.55,  0.60],
    nodes: ['LLMs', 'RAG', 'Multi-Agent', 'LangGraph', 'LangChain', 'NLP', 'CNNs', 'Deep Learning', 'Scikit-learn', 'ChromaDB', 'Gemini', 'OpenCV'] },
  { id: 'data', name: 'Data',      color: '#2236ff', at: [ 2.30, -0.45,  0.40],
    nodes: ['Kafka', 'Spark', 'PySpark', 'Hadoop', 'MongoDB', 'Neo4j', 'Redis', 'Cassandra', 'PostgreSQL', 'MySQL'] },
  { id: 'sec',  name: 'Security',  color: '#0f7b5f', at: [ 0.25, -2.35, -0.70],
    nodes: ['Cryptography', 'Data Security', 'Static Analysis', 'Dynamic Analysis', 'Azure Security', 'Vuln. Parsing'] },
  { id: 'back', name: 'Backend',   color: '#12110e', at: [ 0.30,  2.25, -0.55],
    nodes: ['FastAPI', 'Spring Boot', 'Flask', 'REST APIs', 'Microservices', 'Docker', 'Kubernetes', 'CI/CD', 'Python', 'Java'] },
  { id: 'web',  name: 'Web',       color: '#c98a00', at: [-0.35,  0.15,  2.55],
    nodes: ['React', 'Vue.js', 'JavaScript', 'HTML / CSS', 'React Flow', 'Streamlit', 'n8n'] },
  { id: 'core', name: 'Core CS',   color: '#7a7466', at: [-0.15, -0.15, -2.65],
    nodes: ['DSA', 'OOP', 'Operating Systems', 'Networks', 'Distributed Systems', 'C', 'IoT', 'RTOS'] },
];

const BRIDGES = [
  ['LangGraph', 'FastAPI'], ['Neo4j', 'LangGraph'], ['RAG', 'ChromaDB'], ['Gemini', 'React'], ['n8n', 'REST APIs'],
  ['Spark', 'Scikit-learn'], ['Streamlit', 'Spark'], ['Kafka', 'Distributed Systems'], ['Redis', 'FastAPI'],
  ['Static Analysis', 'Java'], ['Dynamic Analysis', 'Operating Systems'], ['Networks', 'Cryptography'], ['Docker', 'Operating Systems'],
  ['React', 'FastAPI'], ['Vue.js', 'Spring Boot'], ['PostgreSQL', 'FastAPI'], ['OpenCV', 'Python'], ['Vuln. Parsing', 'Java'],
  ['Kubernetes', 'Microservices'], ['RTOS', 'C'], ['IoT', 'Networks'], ['NLP', 'LLMs'],
];
const HUB_RING = [['ai', 'back'], ['back', 'data'], ['data', 'sec'], ['sec', 'core'], ['core', 'ai'], ['web', 'back'], ['web', 'ai'], ['core', 'data'], ['sec', 'back']];

/* deterministic RNG so the graph looks the same every visit */
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export function initHero({ container, labelsEl, tipEl, chipsEl, reduced, onBurst }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  container.appendChild(renderer.domElement);

  const scene  = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
  camera.position.z = 11.5;
  const world = new THREE.Group();
  scene.add(world);

  /* ── build graph ───────────────────────────────── */
  const rand = mulberry(2026);
  const nodes = [];           // {label, cluster, pos, hub, size}
  const byLabel = new Map();
  const hubOf = {};

  CLUSTERS.forEach((c, ci) => {
    const center = new THREE.Vector3(...c.at);
    const hub = { label: c.name, cluster: ci, pos: center.clone(), hub: true, size: 20 };
    hubOf[c.id] = nodes.length; nodes.push(hub);
    const n = c.nodes.length, golden = Math.PI * (3 - Math.sqrt(5));
    c.nodes.forEach((label, i) => {
      const y = 1 - (i + .5) / n * 2, r = Math.sqrt(1 - y * y), th = i * golden + ci;
      const rad = 0.8 + rand() * 0.35;
      const p = new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r).multiplyScalar(rad).add(center);
      const node = { label, cluster: ci, pos: p, hub: false, size: 9 + rand() * 3.5 };
      byLabel.set(label, nodes.length); nodes.push(node);
    });
  });

  nodes.forEach(n => { n.base = n.pos.clone(); n.off = new THREE.Vector3(); n.pulse = 0; });

  const edgeSet = new Set(), edges = []; // {a,b,cluster|-1}
  const adj = nodes.map(() => []);
  const addEdge = (a, b, cl) => {
    if (a === b) return; const k = a < b ? a + '_' + b : b + '_' + a;
    if (edgeSet.has(k)) return; edgeSet.add(k);
    edges.push({ a, b, cluster: cl }); adj[a].push(b); adj[b].push(a);
  };
  CLUSTERS.forEach((c, ci) => {
    const hub = hubOf[c.id];
    const members = nodes.map((n, i) => i).filter(i => nodes[i].cluster === ci && !nodes[i].hub);
    members.forEach(i => addEdge(hub, i, ci));
    members.forEach(i => {                                 // nearest in-cluster neighbour
      let best = -1, bd = 1e9;
      members.forEach(j => { if (i !== j) { const d = nodes[i].pos.distanceToSquared(nodes[j].pos); if (d < bd) { bd = d; best = j; } } });
      if (best >= 0) addEdge(i, best, ci);
    });
  });
  BRIDGES.forEach(([a, b]) => { if (byLabel.has(a) && byLabel.has(b)) addEdge(byLabel.get(a), byLabel.get(b), -1); });
  HUB_RING.forEach(([a, b]) => addEdge(hubOf[a], hubOf[b], -1));

  /* ── node points ───────────────────────────────── */
  const N = nodes.length;
  const posArr = new Float32Array(N * 3), colArr = new Float32Array(N * 3), sizeArr = new Float32Array(N), dimArr = new Float32Array(N).fill(1);
  const tmp = new THREE.Color();
  nodes.forEach((n, i) => {
    posArr.set([n.pos.x, n.pos.y, n.pos.z], i * 3);
    tmp.set(CLUSTERS[n.cluster].color); colArr.set([tmp.r, tmp.g, tmp.b], i * 3);
    sizeArr[i] = n.size;
  });
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  pGeo.setAttribute('aColor',   new THREE.BufferAttribute(colArr, 3));
  pGeo.setAttribute('aSize',    new THREE.BufferAttribute(sizeArr, 1));
  pGeo.setAttribute('aDim',     new THREE.BufferAttribute(dimArr, 1));

  const pointVert = `
    attribute vec3 aColor; attribute float aSize; attribute float aDim;
    uniform float uScale; varying vec3 vC; varying float vD;
    void main(){ vC = aColor; vD = aDim;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = aSize * uScale / -mv.z;
      gl_Position = projectionMatrix * mv; }`;
  const pointFrag = `
    varying vec3 vC; varying float vD;
    void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard;
      vec3 paper = vec3(.945,.933,.902);
      float core = 1. - smoothstep(.20, .25, d);                       /* solid centre */
      float ring = smoothstep(.38, .41, d) * (1. - smoothstep(.47, .5, d)); /* thin orbit */
      vec3 col = mix(paper, vC, mix(.25, 1., vD));
      gl_FragColor = vec4(col, max(core, ring) * mix(.3, 1., vD)); }`;
  const uScale = { value: 1 };
  const pMat = new THREE.ShaderMaterial({ vertexShader: pointVert, fragmentShader: pointFrag, uniforms: { uScale }, transparent: true, depthWrite: false });
  const points = new THREE.Points(pGeo, pMat);
  world.add(points);

  /* ── edges ─────────────────────────────────────── */
  const lPos = new Float32Array(edges.length * 6), lCol = new Float32Array(edges.length * 6);
  edges.forEach((e, i) => { lPos.set([...nodes[e.a].pos.toArray(), ...nodes[e.b].pos.toArray()], i * 6); });
  const lGeo = new THREE.BufferGeometry();
  lGeo.setAttribute('position', new THREE.BufferAttribute(lPos, 3));
  lGeo.setAttribute('color', new THREE.BufferAttribute(lCol, 3));
  const lines = new THREE.LineSegments(lGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: .9, depthWrite: false }));
  world.add(lines);

  const PAPER = new THREE.Color('#f1eee6'), INK = new THREE.Color('#12110e');
  function paintEdges(active) {
    edges.forEach((e, i) => {
      const own = e.cluster >= 0 ? tmp.set(CLUSTERS[e.cluster].color).clone() : INK.clone();
      const base = own.lerp(INK, .2).lerp(PAPER, e.cluster >= 0 ? .1 : .68);
      const on = active < 0 || e.cluster === active || (e.cluster < 0 && (nodes[e.a].cluster === active || nodes[e.b].cluster === active));
      const c = on ? base : base.lerp(PAPER, .85);
      lCol.set([c.r, c.g, c.b, c.r, c.g, c.b], i * 6);
    });
    lGeo.attributes.color.needsUpdate = true;
  }
  function paintNodes(active) {
    nodes.forEach((n, i) => { dimArr[i] = (active < 0 || n.cluster === active) ? 1 : 0.0; });
    pGeo.attributes.aDim.needsUpdate = true;
  }

  /* ── signals (random-walk packets) ─────────────── */
  const SIG = 22;
  const sPos = new Float32Array(SIG * 3), sCol = new Float32Array(SIG * 3), sSize = new Float32Array(SIG).fill(7), sDim = new Float32Array(SIG).fill(1);
  const sig = Array.from({ length: SIG }, () => {
    const e = edges[Math.floor(rand() * edges.length)];
    return { from: e.a, to: e.b, t: rand(), v: .25 + rand() * .45 };
  });
  for (let i = 0; i < SIG; i++) { tmp.set('#ff3b1f'); sCol.set([tmp.r, tmp.g, tmp.b], i * 3); }
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  sGeo.setAttribute('aColor',   new THREE.BufferAttribute(sCol, 3));
  sGeo.setAttribute('aSize',    new THREE.BufferAttribute(sSize, 1));
  sGeo.setAttribute('aDim',     new THREE.BufferAttribute(sDim, 1));
  const sigFrag = `varying vec3 vC; varying float vD; void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard; gl_FragColor = vec4(vC, smoothstep(.5,.15,d)); }`;
  const sMat = new THREE.ShaderMaterial({ vertexShader: pointVert, fragmentShader: sigFrag, uniforms: { uScale }, transparent: true, depthWrite: false });
  const signals = new THREE.Points(sGeo, sMat);
  world.add(signals);
  const a3 = new THREE.Vector3();
  function stepSignals(dt) {
    sig.forEach((s, i) => {
      s.t += dt * s.v;
      if (s.t >= 1) {                                    // arrive → pick next hop (never straight back)
        const here = s.to, opts = adj[here].filter(n => n !== s.from);
        const nxt = (opts.length ? opts : adj[here])[Math.floor(Math.random() * (opts.length || adj[here].length))];
        s.from = here; s.to = nxt; s.t = 0; s.v = .25 + Math.random() * .45;
      }
      a3.lerpVectors(nodes[s.from].pos, nodes[s.to].pos, s.t);
      sPos[i * 3] = a3.x; sPos[i * 3 + 1] = a3.y; sPos[i * 3 + 2] = a3.z;
    });
    sGeo.attributes.position.needsUpdate = true;
  }
  stepSignals(0);

  /* ── labels, legend, tooltip ───────────────────── */
  const labelEls = CLUSTERS.map(c => {
    const el = document.createElement('span'); el.className = 'glabel'; el.textContent = c.name; labelsEl.appendChild(el); return el;
  });
  let active = -1;
  function setActive(i) {
    if (i === active) return; active = i;
    paintNodes(i); paintEdges(i);
    labelEls.forEach((el, k) => { el.style.opacity = (i < 0 || k === i) ? 1 : .18; el.style.color = (k === i) ? CLUSTERS[k].color : ''; });
    chipsEl.querySelectorAll('.lchip').forEach((ch, k) => ch.classList.toggle('on', k === i));
  }
  CLUSTERS.forEach((c, i) => {
    const b = document.createElement('button');
    b.className = 'lchip'; b.style.setProperty('--c', c.color); b.innerHTML = `<i></i>${c.name}`;
    b.addEventListener('mouseenter', () => setActive(i)); b.addEventListener('mouseleave', () => setActive(-1));
    b.addEventListener('focus', () => setActive(i)); b.addEventListener('blur', () => setActive(-1));
    chipsEl.appendChild(b);
  });
  paintNodes(-1); paintEdges(-1);

  /* ── interaction state ─────────────────────────── */
  const mouse = { x: 0, y: 0, px: -999, py: -999, moved: false };
  const rot = { x: 0, y: 0, tx: 0, ty: 0, auto: .6 };
  let W = 1, H = 1, scrollP = 0, visible = true, raf = 0, last = performance.now(), hoverIdx = -1;

  const onMove = e => {
    const r = container.getBoundingClientRect();
    mouse.px = e.clientX - r.left; mouse.py = e.clientY - r.top;
    mouse.x = (mouse.px / W) * 2 - 1; mouse.y = (mouse.py / H) * 2 - 1; mouse.moved = true;
  };
  window.addEventListener('pointermove', onMove, { passive: true });
  const onScroll = () => { scrollP = Math.min(1, Math.max(0, window.scrollY / Math.max(1, H))); };
  window.addEventListener('scroll', onScroll, { passive: true });

  function resize() {
    const r = container.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height);
    const dpr = Math.min(window.devicePixelRatio || 1, (window.__perf && window.__perf.dpr) || 2);
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
    renderer.domElement.style.width = W + 'px'; renderer.domElement.style.height = H + 'px';
    camera.aspect = W / H; camera.updateProjectionMatrix();
    const visH = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    uScale.value = H * dpr / visH * 0.1;       // keeps node size consistent across screens
    const wide = camera.aspect > 1.15;
    world.position.set(wide ? visH * camera.aspect * 0.2 : 0, wide ? 0.1 : visH * 0.2, 0);
    const s = wide ? Math.min(.92, visH / 8.4) : Math.min(.78, camera.aspect * .95);
    world.scale.setScalar(s);
  }
  new ResizeObserver(resize).observe(container); resize();

  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) { last = performance.now(); loop(last); } }, { threshold: 0 });
  io.observe(container);

  const v = new THREE.Vector3();
  function project(vec) {
    v.copy(vec).applyMatrix4(world.matrixWorld).project(camera);
    return { x: (v.x * .5 + .5) * W, y: (-v.y * .5 + .5) * H, z: v.z };
  }

  function updateOverlays() {
    CLUSTERS.forEach((c, i) => {
      const p = project(nodes[hubOf[c.id]].pos);
      labelEls[i].style.transform = `translate(${p.x + 16}px, ${p.y - 26}px)`;
    });
    if (!mouse.moved) return; mouse.moved = false;
    let best = -1, bd = 26 * 26;
    nodes.forEach((n, i) => { const p = project(n.pos), d = (p.x - mouse.px) ** 2 + (p.y - mouse.py) ** 2; if (d < bd) { bd = d; best = i; } });
    if (best !== hoverIdx) {
      hoverIdx = best;
      if (best >= 0) { tipEl.innerHTML = `<span>${nodes[best].label}<em>${CLUSTERS[nodes[best].cluster].name}</em></span>`; tipEl.classList.add('on'); }
      else tipEl.classList.remove('on');
    }
    if (best >= 0) { const p = project(nodes[best].pos); tipEl.style.transform = `translate(${p.x}px, ${p.y}px)`; }
  }

  /* ── cursor physics: nodes are pushed away from the pointer, then spring back ── */
  const inv = new THREE.Quaternion(), tv = new THREE.Vector3();
  let wasMoving = false;
  function physics() {
    inv.copy(world.quaternion).invert();
    const k = (2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / H, R = 150;
    let moving = false;
    nodes.forEach(n => {
      const p = project(n.pos), dx = p.x - mouse.px, dy = p.y - mouse.py, d = Math.hypot(dx, dy);
      if (d < R && d > 0.5) {
        const f = (1 - d / R) ** 2 * 34;
        tv.set(dx / d * f * k, -dy / d * f * k, 0).applyQuaternion(inv).divideScalar(world.scale.x);
        n.off.add(tv);
        if (n.off.length() > 1.1) n.off.setLength(1.1);
      }
      n.off.multiplyScalar(0.9);
      if (n.off.lengthSq() > 1e-5) { moving = true; n.pos.copy(n.base).add(n.off); } else if (n.off.lengthSq() > 0) { n.off.set(0, 0, 0); n.pos.copy(n.base); moving = true; }
    });
    if (moving || wasMoving) {
      nodes.forEach((n, i) => posArr.set([n.pos.x, n.pos.y, n.pos.z], i * 3));
      pGeo.attributes.position.needsUpdate = true;
      edges.forEach((e, i) => { const a = nodes[e.a].pos, b = nodes[e.b].pos; lPos[i * 6] = a.x; lPos[i * 6 + 1] = a.y; lPos[i * 6 + 2] = a.z; lPos[i * 6 + 3] = b.x; lPos[i * 6 + 4] = b.y; lPos[i * 6 + 5] = b.z; });
      lGeo.attributes.position.needsUpdate = true;
    }
    wasMoving = moving;
    let pulsing = false;
    nodes.forEach((n, i) => { if (n.pulse > 0.01) { n.pulse *= 0.92; sizeArr[i] = n.size * (1 + n.pulse * 1.6); pulsing = true; } else if (n.pulse) { n.pulse = 0; sizeArr[i] = n.size; pulsing = true; } });
    if (pulsing) pGeo.attributes.aSize.needsUpdate = true;
  }

  /* ── click a node: it flashes and fires a burst of signals along its edges ── */
  function burstAt(i) {
    nodes[i].pulse = 1;
    const nb = adj[i];
    for (let s = 0; s < Math.min(SIG, 14); s++) { const g = sig[s]; g.from = i; g.to = nb[s % nb.length]; g.t = 0; g.v = 1.1 + Math.random() * .6; }
    rot.auto += 0.9;                                  // a little spin of delight
    if (onBurst) { const p = project(nodes[i].pos), r = container.getBoundingClientRect(); onBurst(r.left + p.x, r.top + p.y); }
  }
  const onDown = e => { if (hoverIdx >= 0 && visible && !e.target.closest('a, button, .sticker, input')) burstAt(hoverIdx); };
  window.addEventListener('pointerdown', onDown);

  function loop(now) {
    if (!visible || document.hidden) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!reduced) { rot.auto += dt * .11; stepSignals(dt); }
    rot.ty = rot.auto + mouse.x * .35; rot.tx = mouse.y * .18 + scrollP * .7;
    rot.x += (rot.tx - rot.x) * .06; rot.y += (rot.ty - rot.y) * .06;
    world.rotation.set(rot.x, rot.y, 0);
    camera.position.z = 11.5 + scrollP * 3;
    container.style.opacity = String(1 - scrollP * .85);
    world.updateMatrixWorld(true);
    if (!reduced) physics();
    renderer.render(scene, camera);
    updateOverlays();
  }
  loop(performance.now());
  document.addEventListener('visibilitychange', () => { if (!document.hidden && visible) { last = performance.now(); loop(last); } });

  return {
    destroy() { cancelAnimationFrame(raf); io.disconnect(); window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerdown', onDown); window.removeEventListener('scroll', onScroll); renderer.dispose(); },
    stats: { nodes: N, edges: edges.length },
  };
}
