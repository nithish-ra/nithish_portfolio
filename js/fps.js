/* ═══════════════════════════════════════════════════════
   fps.js — optional frame-rate readout. Only loads when the link has ?fps
   (e.g. https://…/nithish_portfolio/?fps). Nothing here runs for normal visitors.
   Shows: frames per second, slowest recent frame, pixel ratio, cores, memory, GPU name.
   ═══════════════════════════════════════════════════════ */
(function () {
  try {
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99999;padding:6px 9px;border-radius:6px;background:rgba(0,0,0,.78);color:#9dff9d;font:11px/1.35 ui-monospace,Consolas,monospace;pointer-events:none;white-space:pre';
    document.body.appendChild(box);

    let gpu = 'n/a';
    try {
      const gl = document.createElement('canvas').getContext('webgl');
      const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) gpu = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
    } catch {}

    let last = performance.now(), frames = 0, worst = 0, acc = 0, fps = 0, slow = 0;
    function tick(now) {
      const dt = now - last; last = now; frames++; acc += dt; if (dt > worst) worst = dt; if (dt > 34) slow++;
      if (acc >= 1000) {
        fps = Math.round(frames * 1000 / acc);
        box.textContent = `${fps} fps   slowest frame ${Math.round(worst)} ms   slow frames ${slow}\n` +
          `pixel ratio ${devicePixelRatio}   cores ${navigator.hardwareConcurrency || '?'}   memory ${navigator.deviceMemory || '?'} GB\n` +
          `GPU ${gpu}`;
        box.style.color = fps >= 50 ? '#9dff9d' : fps >= 30 ? '#ffd45e' : '#ff7a6b';
        frames = 0; acc = 0; worst = 0; slow = 0;
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  } catch (e) { console.warn('[fps] disabled:', e); }
})();
