/* ═══════════════════════════════════════════════════════
   diagrams.js — architecture figures for each project.

   Diagrams are described as data (nodes + edges) and rendered to
   SVG here. Edges are routed as curves between the nearest sides
   of two nodes; data "packets" travel each edge via SMIL
   animateMotion — no JS in the animation loop, and the whole
   thing pauses when scrolled out of view.
   ═══════════════════════════════════════════════════════ */

const H = 28;               // node height
const NS = 'http://www.w3.org/2000/svg';

export const DIAGRAMS = {
  cognitwin: {
    nodes: [
      { id: 'ev',  label: 'learner events', x: 8,   y: 96,  w: 92, kind: 'io' },
      { id: 'api', label: 'FastAPI',        x: 128, y: 96,  w: 66 },
      { id: 'bkt', label: 'BKT engine',     x: 232, y: 20,  w: 100 },
      { id: 'ag',  label: 'LangGraph',      x: 232, y: 96,  w: 100 },
      { id: 'rca', label: 'root-cause dx',  x: 232, y: 172, w: 100 },
      { id: 'neo', label: 'Neo4j · KDG',    x: 394, y: 6,   w: 112, kind: 'store' },
      { id: 'pg',  label: 'PostgreSQL',     x: 394, y: 62,  w: 112, kind: 'store' },
      { id: 'rd',  label: 'Redis',          x: 394, y: 118, w: 112, kind: 'store' },
      { id: 'ch',  label: 'ChromaDB',       x: 394, y: 174, w: 112, kind: 'store' },
    ],
    edges: [['ev', 'api'], ['api', 'bkt'], ['api', 'ag'], ['api', 'rca'], ['bkt', 'neo'], ['bkt', 'pg'], ['ag', 'rd'], ['ag', 'ch'], ['rca', 'neo']],
  },
  vuln: {
    nodes: [
      { id: 'src', label: '.java source',     x: 8,   y: 96,  w: 96,  kind: 'io' },
      { id: 'ast', label: 'static parser',    x: 148, y: 36,  w: 108 },
      { id: 'run', label: 'runtime analysis', x: 148, y: 156, w: 108 },
      { id: 'mrg', label: 'findings',         x: 300, y: 96,  w: 80 },
      { id: 'fix', label: 'secure fixes',     x: 416, y: 96,  w: 92,  kind: 'io' },
    ],
    edges: [['src', 'ast'], ['src', 'run'], ['ast', 'mrg'], ['run', 'mrg'], ['mrg', 'fix']],
  },
  flight: {
    nodes: [
      { id: 'feed',  label: 'flight feed', x: 8,   y: 96,  w: 82, kind: 'io' },
      { id: 'kafka', label: 'Kafka',       x: 118, y: 96,  w: 58 },
      { id: 'spark', label: 'Spark',       x: 206, y: 96,  w: 58 },
      { id: 'model', label: 'ML model',    x: 200, y: 172, w: 70 },
      { id: 'mongo', label: 'MongoDB',     x: 296, y: 96,  w: 76, kind: 'store' },
      { id: 'ui',    label: 'Streamlit',   x: 406, y: 96,  w: 100, kind: 'io' },
    ],
    edges: [['feed', 'kafka'], ['kafka', 'spark'], ['model', 'spark'], ['spark', 'mongo'], ['mongo', 'ui']],
  },
  vision: {
    nodes: [
      { id: 'img', label: 'image',      x: 8,   y: 70,  w: 50, kind: 'io' },
      { id: 'blr', label: 'blur',       x: 72,  y: 70,  w: 46 },
      { id: 'thr', label: 'threshold',  x: 132, y: 70,  w: 74 },
      { id: 'seg', label: 'segment',    x: 220, y: 70,  w: 62 },
      { id: 'roi', label: 'ROI',        x: 296, y: 70,  w: 40 },
      { id: 'clf', label: 'classifier', x: 350, y: 70,  w: 74 },
      { id: 'out', label: 'label',      x: 438, y: 70,  w: 56, kind: 'io' },
      { id: 'fx',  label: 'features',   x: 296, y: 150, w: 82 },
    ],
    edges: [['img', 'blr'], ['blr', 'thr'], ['thr', 'seg'], ['seg', 'roi'], ['roi', 'fx'], ['fx', 'clf'], ['clf', 'out']],
  },
};

const el = (tag, attrs = {}, parent) => {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(n);
  return n;
};

function route(a, b) {
  const ca = { x: a.x + a.w / 2, y: a.y + H / 2 }, cb = { x: b.x + b.w / 2, y: b.y + H / 2 };
  const dx = cb.x - ca.x, dy = cb.y - ca.y;
  if (Math.abs(dx) >= Math.abs(dy) * 0.8) {
    const dir = Math.sign(dx) || 1;
    const x1 = dir > 0 ? a.x + a.w : a.x, x2 = dir > 0 ? b.x : b.x + b.w, k = Math.abs(x2 - x1) * 0.5;
    return `M${x1} ${ca.y} C${x1 + dir * k} ${ca.y} ${x2 - dir * k} ${cb.y} ${x2} ${cb.y}`;
  }
  const dir = Math.sign(dy) || 1;
  const y1 = dir > 0 ? a.y + H : a.y, y2 = dir > 0 ? b.y : b.y + H, k = Math.abs(y2 - y1) * 0.5;
  return `M${ca.x} ${y1} C${ca.x} ${y1 + dir * k} ${cb.x} ${y2 - dir * k} ${cb.x} ${y2}`;
}

function build(host, key, reduced) {
  const def = DIAGRAMS[key]; if (!def) return null;
  const svg = el('svg', { viewBox: '0 0 520 214', preserveAspectRatio: 'xMidYMid meet', role: 'img', 'aria-label': host.dataset.label || key });
  const mid = `arr-${key}`;
  const defs = el('defs', {}, svg);
  const mk = el('marker', { id: mid, viewBox: '0 0 8 8', refX: 7, refY: 4, markerWidth: 7, markerHeight: 7, orient: 'auto' }, defs);
  el('path', { d: 'M0 0 L8 4 L0 8 z', fill: 'currentColor', style: 'color:#12110e;opacity:.55' }, mk);

  const byId = Object.fromEntries(def.nodes.map(n => [n.id, n]));
  const gEdges = el('g', {}, svg), gPk = el('g', {}, svg), gNodes = el('g', {}, svg);

  def.edges.forEach(([a, b], i) => {
    const id = `${key}-e${i}`;
    el('path', { id, class: 'de', d: route(byId[a], byId[b]), 'marker-end': `url(#${mid})` }, gEdges);
    for (let p = 0; p < 2; p++) {
      const g = el('g', { opacity: 0 }, gPk), begin = ((i * .37 + p * 1.3) % 2.6).toFixed(2) + 's';
      el('circle', { class: 'dp-halo', r: 6 }, g);
      el('circle', { class: 'dp', r: 2.6 }, g);
      el('set', { attributeName: 'opacity', to: 1, begin, fill: 'freeze' }, g);   // stay hidden until the motion starts
      const am = el('animateMotion', { dur: (2.6 + (i % 3) * .5).toFixed(1) + 's', begin, repeatCount: 'indefinite' }, g);
      el('mpath', { href: `#${id}` }, am);
    }
  });

  def.nodes.forEach(n => {
    const g = el('g', { class: 'dn' + (n.kind ? ' ' + n.kind : '') }, gNodes);
    el('rect', { x: n.x, y: n.y, width: n.w, height: H, rx: n.kind === 'io' ? H / 2 : 3 }, g);
    if (n.kind === 'store') el('path', { class: 'cap', d: `M${n.x} ${n.y + 7} H${n.x + n.w}` }, g);
    const t = el('text', { x: n.x + n.w / 2, y: n.y + H / 2 + (n.kind === 'store' ? 3 : 0) }, g);
    t.textContent = n.label;
  });

  host.appendChild(svg);
  if (reduced) { svg.pauseAnimations(); return svg; }
  new IntersectionObserver(([en]) => en.isIntersecting ? svg.unpauseAnimations() : svg.pauseAnimations(), { threshold: 0.1 }).observe(host);
  return svg;
}

export function initDiagrams(reduced) {
  document.querySelectorAll('[data-diagram]').forEach(h => build(h, h.dataset.diagram, reduced));
}
