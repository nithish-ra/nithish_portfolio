/* ═══════════════════════════════════════════════════════
   devdesk.js — the projects section as a diorama.

   A procedurally-modelled developer (no imported assets) sits at
   a PC. Scrolling through the pinned section steps through the
   projects: each one is "compiled" on the monitor, then lifts out
   of the screen as a 3D hologram of its real architecture — the
   same node/edge data that drives the flat SVG diagrams.

   · dev: two-bone IK arms that actually type, head tracks the
     hologram, headphones, glasses
   · monitor: live canvas texture — the project's code types out
   · hologram: nodes are glass blocks with labels, edges draw
     themselves, packets travel along them
   · the camera sweeps around the desk on its own · drag to nudge it
   ═══════════════════════════════════════════════════════ */
import * as THREE from '../vendor/three.module.min.js';
import { DIAGRAMS } from './diagrams.js';

const RED = 0xff3b1f, INK = 0x12110e, CREAM = 0xf1eee6, COBALT = 0x2236ff, FOREST = 0x0f7b5f;
const KEYS = ['cognitwin', 'vuln', 'flight', 'vision'];
const FILES = ['cognitwin/mastery.py', 'vuln/Analyzer.java', 'flight/stream.py', 'vision/pipeline.py'];
const CODE = [
  ['def update_mastery(learner, concept, correct):', '    p = bkt.posterior(learner.state[concept], correct)', '    kdg.propagate(concept, p)        # dependency graph', '    if not correct:', '        root = rca.trace(learner, concept)', '        agent.invoke({"misconception": root})', '    return mastery_store.save(learner, concept, p)'],
  ['CompilationUnit cu = parser.parse(source);', 'List<Sink> sinks = StaticAnalyzer.findSinks(cu);', 'Trace run = Sandbox.execute(cls, fuzz.inputs());', 'for (Sink s : sinks) {', '    if (run.reaches(s)) findings.add(taint(s, run));', '}', 'return fixer.suggest(findings);   // secure fixes'],
  ['stream = (spark.readStream.format("kafka")', '    .option("subscribe", "flights").load())', 'scored = stream.transform(featurize).withColumn(', '    "delay_prob", model.predict_udf("features"))', 'scored.writeStream.foreachBatch(', '    lambda df, _: mongo.insert(df)).start()', 'dashboard.refresh(live=True)'],
  ['img = cv2.imread(path)', 'blur = cv2.GaussianBlur(img, (5, 5), 0)', '_, th = cv2.threshold(gray(blur), 0, 255, OTSU)', 'mask = segment(th)', 'roi = extract_roi(img, mask)', 'feats = describe(roi)', 'return clf.predict([feats])[0]   # car · rain · fog'],
];

/* ── tiny helpers ── */
const ease = t => t * t * (3 - 2 * t);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const Y = new THREE.Vector3(0, 1, 0);
function mat(color, o = {}) { return new THREE.MeshStandardMaterial({ color, roughness: .6, metalness: .05, ...o }); }
function box(w, h, d, m, x = 0, y = 0, z = 0, parent) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); parent && parent.add(o); return o; }
function setLimb(mesh, a, b) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length() || .001;
  mesh.position.copy(a).addScaledVector(d, .5); mesh.scale.y = len;
  mesh.quaternion.setFromUnitVectors(Y, d.divideScalar(len));
}
function ik(S, T, l1, l2, pole, out) {
  const v = new THREE.Vector3().subVectors(T, S), full = v.length(), d = clamp(full, .05, l1 + l2 - .005);
  const dir = v.clone().divideScalar(full || 1);
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(l1 * l1 - a * a, 0));
  const pv = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  return out.copy(S).addScaledVector(dir, a).addScaledVector(pv, h);
}
function blobTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(18,17,14,.42)'); gr.addColorStop(1, 'rgba(18,17,14,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}
function labelTex(text, color = '#12110e') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  g.font = '600 30px "JetBrains Mono", ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color;
  g.fillText(text, 128, 34, 240);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

export function initDevDesk({ wrap, host, panels, navBtns, hud, reduced }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setClearColor(0, 0); renderer.setPixelRatio(Math.min(devicePixelRatio, (window.__perf && window.__perf.dpr) || 2));
  host.appendChild(renderer.domElement);
  const canvas = renderer.domElement; canvas.style.touchAction = 'pan-y';

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, .1, 60);
  scene.add(new THREE.AmbientLight(0xfff6ea, .95));
  const key = new THREE.DirectionalLight(0xffffff, 2.3); key.position.set(5, 9, 7); scene.add(key);
  const fill = new THREE.DirectionalLight(0xbfd0ff, .6); fill.position.set(-6, 3, 2); scene.add(fill);
  const lampL = new THREE.PointLight(0xff7a3d, .0, 5, 1.6); scene.add(lampL);

  /* materials */
  const mInk = mat(INK, { roughness: .5, metalness: .25 }), mCream = mat(0xeee6d2, { roughness: .8 }), mRed = mat(RED, { roughness: .55 });
  const mSkin = mat(0xe3ab7e, { roughness: .8 }), mHair = mat(0x1b1612, { roughness: .9 }), mDesk = mat(0xd9cfb8, { roughness: .7 }), mMetal = mat(0xb9b4a6, { roughness: .3, metalness: .85 });
  const mGlowRed = new THREE.MeshBasicMaterial({ color: RED });

  /* ── floor + shadows ── */
  const floor = new THREE.Mesh(new THREE.CircleGeometry(5.2, 64), new THREE.MeshBasicMaterial({ color: 0xf7f5ef, transparent: true, opacity: .9 }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const ring = new THREE.Mesh(new THREE.RingGeometry(5.12, 5.2, 96), new THREE.MeshBasicMaterial({ color: INK, transparent: true, opacity: .75 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = .005; scene.add(ring);
  const ring2 = new THREE.Mesh(new THREE.RingGeometry(3.6, 3.63, 96), new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: .55 }));
  ring2.rotation.x = -Math.PI / 2; ring2.position.y = .006; scene.add(ring2);
  const bt = blobTex();
  const blob = (w, d, x, z, o = 1) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: bt, transparent: true, depthWrite: false, opacity: o })); m.rotation.x = -Math.PI / 2; m.position.set(x, .012, z); scene.add(m); return m; };
  blob(4.6, 2.6, .5, .1); blob(1.6, 1.6, -.05, .55, .9); blob(1.3, 1.5, 2.5, -.2);

  /* ── desk ── */
  const desk = new THREE.Group(); scene.add(desk);
  box(3.5, .08, 1.3, mDesk, .45, 1.05, -.1, desk);
  box(.07, 1.01, 1.2, mInk, -1.25, .5, -.1, desk); box(.07, 1.01, 1.2, mInk, 2.12, .5, -.1, desk);
  box(3.3, .5, .05, mInk, .45, .75, -.68, desk);

  /* monitor */
  const monX = .55, monZ = -.45;
  box(.7, .035, .4, mInk, monX, 1.1, monZ, desk); box(.09, .45, .07, mInk, monX, 1.33, monZ - .03, desk);
  const bezel = box(2.0, 1.16, .07, mInk, monX, 1.95, monZ, desk);
  const scrC = document.createElement('canvas'); scrC.width = 720; scrC.height = 400;
  const sg = scrC.getContext('2d'); const scrTex = new THREE.CanvasTexture(scrC); scrTex.anisotropy = 4;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.056), new THREE.MeshBasicMaterial({ map: scrTex }));
  screen.position.set(monX, 1.95, monZ + .037); desk.add(screen);
  const screenPos = new THREE.Vector3(monX, 1.95, monZ + .1);
  const ping = new THREE.Mesh(new THREE.RingGeometry(.2, .24, 48), new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0, depthWrite: false }));
  ping.position.copy(screenPos).setZ(monZ + .08); desk.add(ping);

  /* keyboard, mouse, mug, duck, lamp */
  const kbX = .0, kbZ = .22;
  box(1.0, .035, .34, mCream, kbX, 1.1, kbZ, desk);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 12; c++) box(.07, .02, .06, mInk, kbX - .5 + .08 + c * .08, 1.13, kbZ - .12 + r * .08, desk);
  box(.12, .035, .2, mCream, .75, 1.1, .25, desk);
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(.11, .1, .2, 24), mCream); mug.position.set(-.9, 1.2, -.15); desk.add(mug);
  const mugBand = new THREE.Mesh(new THREE.CylinderGeometry(.112, .102, .06, 24), mRed); mugBand.position.set(-.9, 1.2, -.15); desk.add(mugBand);
  const steam = []; const steamM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .5, depthWrite: false });
  for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(.035, 8, 8), steamM.clone()); desk.add(s); steam.push(s); }
  const duck = new THREE.Group(); duck.position.set(-.55, 1.09, -.38); desk.add(duck);
  const mDuck = mat(0xffc400, { roughness: .5 });
  const dBody = new THREE.Mesh(new THREE.SphereGeometry(.1, 16, 12), mDuck); dBody.scale.set(1, .8, 1.15); dBody.position.y = .08; duck.add(dBody);
  const dHead = new THREE.Mesh(new THREE.SphereGeometry(.065, 14, 10), mDuck); dHead.position.set(0, .2, .06); duck.add(dHead);
  box(.06, .02, .05, mat(0xff7a00), 0, .19, .12, duck); duck.rotation.y = .6;
  box(.07, .018, .02, mInk, 0, .225, .105, duck).visible = false;
  const lamp = new THREE.Group(); lamp.position.set(1.85, 1.09, -.5); desk.add(lamp);
  box(.01, .01, .01, mInk, 0, 0, 0, lamp);
  const lb = new THREE.Mesh(new THREE.CylinderGeometry(.14, .16, .04, 20), mInk); lb.position.y = .02; lamp.add(lb);
  const la1 = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, .55, 8), mRed); la1.position.set(0, .3, 0); la1.rotation.z = .25; lamp.add(la1);
  const la2 = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, .5, 8), mRed); la2.position.set(-.14, .72, 0); la2.rotation.z = -1.05; lamp.add(la2);
  const lh = new THREE.Mesh(new THREE.ConeGeometry(.15, .22, 20, 1, true), new THREE.MeshStandardMaterial({ color: RED, side: THREE.DoubleSide, roughness: .5 })); lh.position.set(-.33, .86, 0); lh.rotation.z = 2.5; lamp.add(lh);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(.05, 12, 12), new THREE.MeshBasicMaterial({ color: 0xfff1c9 })); bulb.position.set(-.38, .79, 0); lamp.add(bulb);
  lampL.position.set(1.5, 2.0, -.3);

  /* PC tower */
  const tower = new THREE.Group(); tower.position.set(2.72, 0, -.25); scene.add(tower);
  box(.7, 1.35, 1.0, mInk, 0, .675, 0, tower);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(.9, 1.15), new THREE.MeshStandardMaterial({ color: 0x1c2630, transparent: true, opacity: .55, roughness: .1, metalness: .6 })); glass.rotation.y = -Math.PI / 2; glass.position.set(-.356, .7, 0); tower.add(glass);
  const fans = [];
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Group(); f.position.set(-.352, .28 + i * .38, .0); f.rotation.y = -Math.PI / 2; tower.add(f);
    const r = new THREE.Mesh(new THREE.TorusGeometry(.14, .012, 8, 28), mGlowRed); f.add(r);
    for (let b = 0; b < 5; b++) { const bl = box(.03, .12, .006, mGlowRed, 0, 0, 0, f); bl.rotation.z = b * Math.PI * 2 / 5; bl.position.set(Math.sin(b * Math.PI * 2 / 5) * -.07, Math.cos(b * Math.PI * 2 / 5) * .07, 0); }
    fans.push(f);
  }
  const led = box(.012, 1.2, .012, mGlowRed, -.355, .7, .46, tower);
  const gpu = box(.05, .1, .8, mMetal, -.3, .95, 0, tower);

  /* ── the developer ── */
  const dev = new THREE.Group(); dev.position.set(-.05, 0, .85); scene.add(dev);
  const hood = mat(RED, { roughness: .8 }), jeans = mat(0x24324f, { roughness: .85 });
  /* chair */
  const chair = new THREE.Group(); dev.add(chair);
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(.46, .44, .1, 28), mInk); seat.position.y = .6; chair.add(seat);
  const back = box(.82, .9, .09, mInk, 0, 1.12, .43, chair); back.rotation.x = .12;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .45, 10), mMetal); pole.position.y = .33; chair.add(pole);
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2, sp = box(.5, .035, .07, mInk, 0, .12, 0, chair); sp.position.set(Math.cos(a) * .25, .12, Math.sin(a) * .25); sp.rotation.y = -a;
    const w = new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 8), mCream); w.position.set(Math.cos(a) * .5, .06, Math.sin(a) * .5); chair.add(w);
  }
  /* legs (static) */
  const cyl = (r, m) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 12), m); dev.add(c); return c; };
  const ball = (r, m, p) => { const s = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), m); s.position.copy(p); dev.add(s); return s; };
  [-1, 1].forEach(s => {
    const hip = new THREE.Vector3(s * .17, .74, .02), knee = new THREE.Vector3(s * .18, .78, -.5), ank = new THREE.Vector3(s * .18, .14, -.58);
    setLimb(cyl(.1, jeans), hip, knee); setLimb(cyl(.085, jeans), knee, ank); ball(.1, jeans, knee);
    box(.17, .09, .3, mCream, s * .18, .05, -.66, dev);
  });
  /* torso */
  const torso = new THREE.Group(); torso.position.set(0, .8, 0); dev.add(torso);
  const tb = new THREE.Mesh(new THREE.CapsuleGeometry(.3, .45, 6, 16), hood); tb.scale.set(1.12, 1, .78); tb.position.y = .4; torso.add(tb);
  const pocket = box(.4, .14, .02, mat(0xd8310f), 0, .22, -.24, torso);
  const hoodC = new THREE.Mesh(new THREE.TorusGeometry(.17, .07, 10, 20), hood); hoodC.rotation.x = Math.PI / 2 - .5; hoodC.position.set(0, .77, .08); torso.add(hoodC);
  torso.rotation.x = -.08;
  /* head */
  const head = new THREE.Group(); head.position.set(0, 1.78, -.04); dev.add(head);
  const hs = new THREE.Mesh(new THREE.SphereGeometry(.23, 24, 18), mSkin); head.add(hs);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(.245, 24, 18), mHair); hair.scale.set(1, .96, 1); hair.position.set(0, .035, .055); head.add(hair);
  const fringe = box(.4, .06, .08, mHair, 0, .17, -.17, head); fringe.rotation.x = .25;
  [-1, 1].forEach(s => { const ear = new THREE.Mesh(new THREE.SphereGeometry(.045, 10, 8), mSkin); ear.position.set(s * .23, -.01, 0); head.add(ear); });
  const gl = new THREE.MeshStandardMaterial({ color: INK, roughness: .4 });
  [-1, 1].forEach(s => { const r = new THREE.Mesh(new THREE.TorusGeometry(.065, .01, 8, 20), gl); r.position.set(s * .095, .02, -.215); head.add(r); const arm = box(.012, .012, .2, gl, s * .17, .025, -.12, head); arm.rotation.y = s * .22; });
  box(.07, .01, .01, gl, 0, .03, -.222, head);
  const hp = new THREE.Mesh(new THREE.TorusGeometry(.27, .022, 8, 28, Math.PI), mInk); hp.position.y = .02; hp.rotation.z = 0; head.add(hp);
  [-1, 1].forEach(s => { const c = new THREE.Mesh(new THREE.CylinderGeometry(.095, .095, .07, 18), mRed); c.rotation.z = Math.PI / 2; c.position.set(s * .27, -.01, 0); head.add(c); });
  /* arms (IK, redrawn each frame) */
  const arms = [-1, 1].map(s => {
    const up = cyl(.075, hood), lo = cyl(.065, hood), el = ball(.075, hood, new THREE.Vector3()), hand = ball(.065, mSkin, new THREE.Vector3()), sh = ball(.09, hood, new THREE.Vector3(s * .36, 1.42, -.02));
    return { s, up, lo, el, hand, sh: new THREE.Vector3(s * .36, 1.42, -.02), E: new THREE.Vector3(), T: new THREE.Vector3(), pole: new THREE.Vector3(s * .7, -.8, .35).normalize() };
  });

  /* ── holograms ── */
  const S = 3.3, SH = S / 520;
  const holoPos = new THREE.Vector3(1.95, 3.2, .15);
  const holos = KEYS.map((k, hi) => {
    const def = DIAGRAMS[k], g = new THREE.Group(); g.visible = false; scene.add(g);
    const by = {}; const nodes = def.nodes.map((n, i) => {
      const w = Math.max(.26, n.w * SH), h = .21, d = .2;
      const z = n.kind === 'store' ? -.32 : n.kind === 'io' ? .3 : ((i % 3) - 1) * .1;
      const col = n.kind === 'io' ? RED : n.kind === 'store' ? COBALT : INK;
      const pos = new THREE.Vector3(((n.x + n.w / 2) - 260) * SH, -((n.y + 14) - 107) * SH, z);
      const grp = new THREE.Group(); grp.position.copy(pos); g.add(grp);
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: n.kind ? col : 0xfffaf0, transparent: true, opacity: n.kind ? .82 : .72, roughness: .25, metalness: .1, depthWrite: false }));
      grp.add(body);
      grp.add(new THREE.LineSegments(new THREE.EdgesGeometry(body.geometry), new THREE.LineBasicMaterial({ color: n.kind ? col : INK, transparent: true, opacity: .9 })));
      const lt = labelTex(n.label, n.kind ? '#ffffff' : '#12110e');
      const lab = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(w, .5) * 1.0, Math.max(w, .5) * .25), new THREE.MeshBasicMaterial({ map: lt, transparent: true, depthWrite: false }));
      lab.position.z = d / 2 + .004; lab.scale.setScalar(Math.min(1, w / .5 * 1.04)); grp.add(lab);
      const o = { n, grp, pos, i, w }; by[n.id] = o; return o;
    });
    const edges = def.edges.map(([a, b], i) => {
      const A = by[a].pos, B = by[b].pos, M = A.clone().add(B).multiplyScalar(.5); M.z += (i % 2 ? .18 : -.18); M.y += .08;
      const curve = new THREE.QuadraticBezierCurve3(A, M, B), pts = curve.getPoints(32);
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: .7 }));
      g.add(line);
      const pk = [0, 1].map(p => { const m = new THREE.Mesh(new THREE.SphereGeometry(.035, 10, 8), mGlowRed); g.add(m); return { m, off: (i * .31 + p * .5) % 1 }; });
      return { curve, line, pk, ai: by[a].i, bi: by[b].i, spd: .22 + (i % 3) * .05 };
    });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, .015, 48), new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: .0 }));
    base.position.y = -1.0; g.add(base);
    const beamG = new THREE.BufferGeometry(); beamG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(4 * 2 * 3), 3));
    const beam = new THREE.LineSegments(beamG, new THREE.LineBasicMaterial({ color: RED, transparent: true, opacity: 0 })); beam.frustumCulled = false; scene.add(beam);
    return { g, nodes, edges, v: 0, base, beam };
  });

  /* ── screen drawing ── */
  let cur = 0, typed = 0, flash = 0, lastDraw = 0;
  function drawScreen(t) {
    const W = 720, H = 400, code = CODE[cur];
    sg.fillStyle = '#14130f'; sg.fillRect(0, 0, W, H);
    sg.fillStyle = '#1d1b16'; sg.fillRect(0, 0, W, 34);
    sg.font = '13px "JetBrains Mono", monospace'; sg.textBaseline = 'middle';
    KEYS.forEach((k, i) => { sg.fillStyle = i === cur ? '#14130f' : '#1d1b16'; sg.fillRect(8 + i * 150, 6, 144, 28); sg.fillStyle = i === cur ? '#f1eee6' : '#7d776a'; sg.fillText(FILES[i].split('/')[1], 18 + i * 150, 21); if (i === cur) { sg.fillStyle = '#ff3b1f'; sg.fillRect(8 + i * 150, 32, 144, 2); } });
    sg.font = '19px "JetBrains Mono", monospace';
    let left = typed, y = 74;
    code.forEach((ln, li) => {
      sg.fillStyle = '#4b473d'; sg.fillText(String(li + 1).padStart(2, ' '), 18, y);
      const shown = ln.slice(0, Math.max(0, Math.floor(left))); left -= ln.length + 4;
      let x = 56;
      shown.split(/(\s+|[(),.:=\[\]{}"'])/).forEach(tk => {
        if (!tk) return;
        sg.fillStyle = /^(def|return|if|not|for|new|import|from)$/.test(tk) ? '#ff6a4d' : /^["'].*/.test(tk) || /^"/.test(tk) ? '#8fd694' : /^[A-Z]\w+$/.test(tk) ? '#7ea2ff' : /^[()\[\]{}.,:=]$/.test(tk) ? '#9b9585' : /#/.test(tk) ? '#6d675a' : '#e9e4d6';
        sg.fillText(tk, x, y); x += sg.measureText(tk).width;
      });
      if (shown.length && shown.length < ln.length && left <= 0) { sg.fillStyle = (t * 2 | 0) % 2 ? '#ff3b1f' : 'transparent'; sg.fillRect(x + 2, y - 11, 10, 22); }
      y += 36;
    });
    sg.fillStyle = '#ff3b1f'; sg.fillRect(0, H - 28, W, 28); sg.fillStyle = '#14130f'; sg.font = '600 13px "JetBrains Mono", monospace';
    sg.fillText(`● ${KEYS[cur].toUpperCase()}   ${typed > code.join('').length + 20 ? 'build ok  ✓' : 'compiling…'}`, 14, H - 13);
    if (flash > 0) { sg.fillStyle = `rgba(255,255,255,${flash * .8})`; sg.fillRect(0, 0, W, H); }
    scrTex.needsUpdate = true;
  }

  /* ── ui ── */
  const labels = ['CogniTwin', 'Vuln Detection', 'Flight Delay', 'Vision'];
  function setStage(i) {
    if (i === cur && panels[i].classList.contains('on')) return;
    cur = i; typed = 0; flash = 1; ping.userData.t = 0;
    panels.forEach((p, j) => { p.classList.toggle('on', j === i); p.setAttribute('aria-hidden', j === i ? 'false' : 'true'); });
    navBtns.forEach((b, j) => b.classList.toggle('on', j === i));
    if (hud) hud.textContent = `PROJECT 0${i + 1}/04 · ${labels[i].toUpperCase()}`;
  }
  navBtns.forEach((b, i) => b.addEventListener('click', () => {
    const r = wrap.getBoundingClientRect(), span = wrap.offsetHeight - innerHeight;
    scrollTo({ top: scrollY + r.top + (i + .5) / 4 * span, behavior: reduced ? 'auto' : 'smooth' });
  }));

  /* ── interaction ── */
  let userYaw = 0, yawV = 0, dragging = false, lx = 0, hop = 0;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  canvas.addEventListener('pointerdown', e => {
    const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (ray.intersectObject(duck, true).length) { hop = 1; return; }
    dragging = true; lx = e.clientX; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing';
  });
  canvas.addEventListener('pointermove', e => { if (!dragging) return; yawV = (e.clientX - lx) * .004; userYaw = clamp(userYaw + yawV, -.7, .7); lx = e.clientX; });
  const up = () => { dragging = false; canvas.style.cursor = ''; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);

  /* ── resize ── */
  let vw = 1, vh = 1, wide = true;
  function resize() {
    const r = host.getBoundingClientRect(); vw = Math.max(1, r.width); vh = Math.max(1, r.height); wide = innerWidth > 900;
    renderer.setSize(vw, vh, false); canvas.style.width = '100%'; canvas.style.height = '100%';
    camera.aspect = vw / vh; camera.updateProjectionMatrix();
    camera.clearViewOffset(); if (wide) camera.setViewOffset(vw, vh, -vw * .13, 0, vw, vh);
  }
  new ResizeObserver(resize).observe(host); resize();

  /* ── loop ── */
  let visible = false;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) { snap = true; last = performance.now(); loop(); } }, { rootMargin: '100px' }).observe(wrap);
  let lastFill = -1, want = 0, snap = true, stepAt = 0; const DWELL = 420;
  let last = performance.now(), t = 0, orbitT = -Math.PI / 2, camAz = 0, p = 0, pS = 0, camLook = new THREE.Vector3(1.3, 2.3, 0), camPos = new THREE.Vector3();
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  const kbT = [new THREE.Vector3(), new THREE.Vector3()];
  const sheet = wrap.querySelector('.sheet-head');

  function loop() {
    if (!visible) return;
    requestAnimationFrame(loop);
    const now = performance.now(), dt = Math.min(.05, (now - last) / 1000); last = now; t += dt;
    const k = d => reduced ? 1 : 1 - Math.exp(-dt * d);

    /* scroll */
    const r = wrap.getBoundingClientRect(), span = Math.max(1, wrap.offsetHeight - innerHeight);
    p = clamp(-r.top / span, 0, 1); pS += (p - pS) * k(6);
    /* `want` = project the scroll position asks for; `cur` = the one on screen, which moves one step at a time with a short pause so a fast scroll can't skip projects */
    const raw = p * 4 * .9999;
    if (raw < want - .04 || raw >= want + 1.04) want = Math.min(3, Math.floor(raw));
    if (snap) { snap = false; if (cur !== want) setStage(want); stepAt = now; lastFill = -1; }
    else if (cur !== want && now - stepAt > DWELL) { setStage(cur + Math.sign(want - cur)); stepAt = now; lastFill = -1; }
    const idx = cur;
    const fill = Math.round((cur === want ? Math.min(1, Math.max(0, raw - want)) : cur < want ? 1 : 0) * 100) / 100;     // progress through this project → thin bar on the active tab
    if (fill !== lastFill) { lastFill = fill; navBtns[idx].style.setProperty('--fill', fill); }

    /* camera */
    if (!dragging) { userYaw *= reduced ? 1 : Math.pow(.985, dt * 60); }
    /* auto-orbit: a slow sweep around the desk that never loses sight of the screen; pauses while dragging */
    if (!dragging && !reduced) orbitT += dt * .42;
    camAz += ((reduced ? 0 : Math.sin(orbitT) * .48) + userYaw - camAz) * k(2.6);
    const dist = wide ? 10.4 : Math.max(9.4, 4.4 / Math.tan(THREE.MathUtils.degToRad(15)) / camera.aspect);
    const baseAng = .46 + camAz, elev = 2.9 - pS * .3;
    camPos.set(camLook.x + Math.sin(baseAng) * dist * .98, elev + (wide ? 0 : .4), camLook.z + Math.cos(baseAng) * dist);
    camera.position.copy(camPos); camera.lookAt(camLook.x, camLook.y + (wide ? 0 : .5), camLook.z);

    /* typing */
    const typeRate = 22 + flash * 30;
    typed += dt * typeRate;
    const building = typed < CODE[cur].join('').length + 20;
    const fast = building ? 1 : .35;
    flash = Math.max(0, flash - dt * 1.6);
    if (now - lastDraw > 66) { drawScreen(t); lastDraw = now; }

    /* arms */
    arms.forEach((a, i) => {
      const ph = t * (building ? 11 : 4) + i * 2.1, s = a.s;
      a.T.set(kbX + s * .2 + Math.sin(ph * .7) * .07 - dev.position.x, 1.14 + Math.max(0, Math.sin(ph)) * (.04 * fast + .01), kbZ - dev.position.z + Math.cos(ph * .6) * .03);
      ik(a.sh, a.T, .46, .44, a.pole, a.E);
      setLimb(a.up, a.sh, a.E); setLimb(a.lo, a.E, a.T); a.el.position.copy(a.E); a.hand.position.copy(a.T);
    });
    /* head tracks the hologram when it is up */
    const act = holos[cur].v;
    head.rotation.y += ((-.2 - act * .55) - head.rotation.y) * k(3);
    head.rotation.x += ((.05 - act * .12 + Math.sin(t * 7) * .015 * fast) - head.rotation.x) * k(3);
    head.rotation.z = Math.sin(t * .8) * .03;
    torso.rotation.y += ((-.05 - act * .12) - torso.rotation.y) * k(2);
    chair.rotation.y += ((-.05 - act * .12) - chair.rotation.y) * k(2);
    torso.position.y = .8 + Math.sin(t * 1.6) * .004;

    /* props */
    fans.forEach((f, i) => { f.children.forEach(c => { }); f.rotation.z += dt * (6 + i * 2) * (building ? 2.2 : 1); });
    led.material.color.setHex(0xff3b1f);
    lampL.intensity = .9 + Math.sin(t * 2) * .05; bulb.material.color.setHex(0xfff1c9);
    steam.forEach((s, i) => { const u = (t * .35 + i / steam.length) % 1; s.position.set(-.9 + Math.sin(u * 7 + i) * .03, 1.33 + u * .35, -.15); s.material.opacity = (1 - u) * .45; s.scale.setScalar(.6 + u * 1.4); });
    if (hop > 0) { hop = Math.max(0, hop - dt * 1.6); duck.position.y = 1.09 + Math.abs(Math.sin(hop * Math.PI * 3)) * .22 * hop; duck.rotation.y += dt * 14 * hop; } else duck.position.y = 1.09;
    ping.userData.t = (ping.userData.t ?? 9) + dt; const pt = ping.userData.t;
    ping.scale.setScalar(1 + pt * 6); ping.material.opacity = Math.max(0, .8 - pt * 1.4);
    ring2.rotation.z = t * .08;

    /* holograms */
    holos.forEach((h, hi) => {
      const target = hi === cur ? 1 : 0;
      h.v += (target - h.v) * k(hi === cur ? 2.4 : 5.5);
      if (Math.abs(target - h.v) < .002) h.v = target;
      h.g.visible = h.v > .004;
      h.beam.visible = h.g.visible; if (!h.g.visible) return;
      const v = h.v, pe = ease(clamp(v * 1.25, 0, 1));
      /* shrink / lower the diagram if its top would cross the heading rule (depends on window shape) */
      const half = Math.max(...h.nodes.map(o => Math.abs(o.pos.y))) + .24;
      camera.updateMatrixWorld();
      const y0 = (1 - tmp.copy(holoPos).project(camera).y) / 2 * vh, y1 = (1 - tmp2.copy(holoPos).setY(holoPos.y + 1).project(camera).y) / 2 * vh;
      const rule = sheet ? sheet.getBoundingClientRect().bottom - host.getBoundingClientRect().top + 14 : 0;
      const limit = holoPos.y + (y0 - rule) / Math.max(1, y0 - y1);
      const fit = clamp((limit - (holoPos.y - half)) / (2 * half), .55, 1);
      tmp.set(holoPos.x, Math.min(holoPos.y, limit - half * fit), holoPos.z);
      h.g.position.lerpVectors(screenPos.clone().add(desk.position), tmp, pe); h.g.position.y += Math.sin(t * 1.1) * .05 * pe;
      h.g.scale.setScalar((.04 + .96 * pe) * fit); h.g.rotation.y = (.46 + camAz) * .85;   // hologram turns with the camera so labels stay readable
      const n = h.nodes.length;
      h.nodes.forEach(o => { const s = ease(clamp((v - .22 - o.i / n * .5) / .25, 0, 1)); o.grp.scale.setScalar(Math.max(.001, s)); o.grp.position.y = o.pos.y + Math.sin(t * 1.4 + o.i) * .018; });
      h.edges.forEach(e => {
        const b = ease(clamp((v - .45 - e.bi / n * .35) / .25, 0, 1));
        e.line.geometry.setDrawRange(0, Math.max(0, Math.ceil(33 * b))); e.line.visible = b > .01;
        e.pk.forEach(pp => { pp.m.visible = b > .98; if (pp.m.visible) pp.m.position.copy(e.curve.getPoint((t * e.spd + pp.off) % 1)); });
      });
      /* projector lines */
      const pa = h.beam.geometry.attributes.position, hw = 1.7 * h.g.scale.x, hh = .75 * h.g.scale.x, gp = h.g.position;
      const sc = [[-.95, .53], [.95, .53], [.95, -.53], [-.95, -.53]], hc = [[-hw, hh], [hw, hh], [hw, -hh], [-hw, -hh]];
      sc.forEach((c, i) => {
        tmp.set(monX + c[0] * .9, 1.95 + c[1] * .9, monZ + .09); pa.setXYZ(i * 2, tmp.x, tmp.y, tmp.z);
        tmp2.set(hc[i][0], hc[i][1], 0).applyAxisAngle(Y, h.g.rotation.y).add(gp); pa.setXYZ(i * 2 + 1, tmp2.x, tmp2.y, tmp2.z);
      });
      pa.needsUpdate = true; h.beam.material.opacity = Math.sin(clamp(v, 0, 1) * Math.PI) * .35;
    });

    renderer.render(scene, camera);
  }
  setStage(0); drawScreen(0); resize();
  return { setStage };
}
