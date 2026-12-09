/* Opt-in, local-only Captain performance diagnostics. Add ?captainPerf=1
 * to the RosieVerse URL. No telemetry is sent or persisted. */
(() => {
  const enabled = w => new URLSearchParams(w.location.search).get("captainPerf") === "1";
  let on = enabled(window);
  try { on ||= window.parent !== window && enabled(window.parent); } catch {}
  if (!on) return;
  const windowMs = 5000, idleMs = 1200;
  let name = "", lastMark = 0, lastGame = null, lastFrame = null, budget = 1000/60;
  let frameId = 0, lastPaint = 0, game = [], frames = [], panel = null;
  function reset(gameName) {
    name = gameName; game = []; frames = [];
    lastGame = null; lastFrame = null; lastPaint = 0;
  }
  function sample(buffer, previous, ts, observed) {
    if (previous !== null && ts > previous) buffer.push([observed, ts - previous]);
    while (buffer.length && buffer[0][0] < observed - windowMs) buffer.shift();
  }
  function stats(buffer) {
    const values = buffer.map(x => x[1]);
    if (values.length < 2) return null;
    const mean = values.reduce((a,b)=>a+b,0)/values.length;
    const slow = values.slice().sort((a,b)=>b-a).slice(0,Math.max(1,Math.ceil(values.length*.01)));
    return {fps:1000/mean, low:1000/(slow.reduce((a,b)=>a+b,0)/slow.length),
      ms:mean, slow:values.filter(x=>x>25).length};
  }
  const fmt = n => n.toFixed(1);
  function render(ts) {
    frameId = 0;
    const now = performance.now();
    if (document.hidden || now - lastMark > idleMs) {
      panel?.remove(); panel = null; lastFrame = null; return;
    }
    sample(frames,lastFrame,ts,now); lastFrame = ts;
    if (now-lastPaint > 500 || !panel) {
      lastPaint = now;
      if (!panel) {
        panel = document.createElement("output");
        panel.setAttribute("aria-label","Captain performance monitor");
        panel.style.cssText = "position:fixed;top:calc(env(safe-area-inset-top,0px) + 4px);right:calc(env(safe-area-inset-right,0px) + 4px);z-index:2147483646;pointer-events:none;white-space:pre;padding:6px 8px;border-radius:6px;border:1px solid #9f8952;background:rgba(9,13,23,.88);color:#fff4d1;font:11px/1.35 ui-monospace,monospace;max-width:95vw;";
      }
      const host = document.fullscreenElement || document.webkitFullscreenElement || document.body;
      if (host && panel.parentNode !== host) host.appendChild(panel);
      const f=stats(frames), g=stats(game);
      panel.textContent = name + "\n" +
        (f ? "RAF " + fmt(f.fps) + " fps | 1% low " + fmt(f.low) + "\n" +
          fmt(f.ms) + " ms avg | >25ms: " + f.slow : "Sampling browser frames…") + "\n" +
        (g ? "Game " + fmt(g.fps) + " Hz / " + Math.round(1000/budget) + " target" : "Sampling game callbacks…");
    }
    frameId = requestAnimationFrame(render);
  }
  window.RosieCaptainPerf = Object.freeze({
    mark(gameName, timestamp, targetMs=1000/60) {
      const now=performance.now();
      if (document.hidden || !Number.isFinite(timestamp)) return;
      if (name!==gameName || now-lastMark>idleMs) reset(gameName);
      budget=targetMs; lastMark=now;
      // Multiple catch-up simulation steps in one browser frame count once.
      if (lastGame!==timestamp) { sample(game,lastGame,timestamp,now); lastGame=timestamp; }
      if (!frameId) frameId=requestAnimationFrame(render);
    }
  });
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden){if(frameId)cancelAnimationFrame(frameId);frameId=0;panel?.remove();panel=null;reset("");}
  });
})();
