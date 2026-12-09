// Display-synchronized fixed simulation steps. Bounded catch-up avoids a
// burst of React updates when a phone resumes or the browser stalls.
export function startCaptainFrameLoop(stepMs, step, {
  request = cb => window.requestAnimationFrame(cb),
  cancel = id => window.cancelAnimationFrame(id),
  hidden = () => document.hidden,
  maxSteps = 3
} = {}) {
  let id = 0, last = null, carry = 0, active = true;
  function frame(now) {
    if (!active) return;
    try {
      if (hidden()) { last = null; carry = 0; return; }
      if (last === null) { last = now; return; }
      carry = Math.min(carry + Math.max(0, now - last), stepMs * maxSteps);
      last = now;
      for (let count = 0; active && count < maxSteps && carry + .01 >= stepMs; count++) {
        carry = Math.max(0, carry - stepMs);
        step(now);
      }
    } finally {
      if (active) id = request(frame);
    }
  }
  id = request(frame);
  return () => { active = false; cancel(id); };
}
