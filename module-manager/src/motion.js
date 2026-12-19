// Motion helpers: easing, a manual timeline (so a transition can be paused, reversed from wherever it has got to,
// and frame-stepped in tests), and the count-up rule. Only transform, opacity and pane widths are ever driven from here.

/** cubic-bezier(x1, y1, x2, y2) as a function of progress 0..1 */
export function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = (t) => ((ax * t + bx) * t + cx) * t, Y = (t) => ((ay * t + by) * t + cy) * t, dX = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) { const e = X(t) - x; if (Math.abs(e) < 1e-6) break; const d = dX(t); if (Math.abs(d) < 1e-6) break; t -= e / d; }
    let lo = 0, hi = 1; // fall back to bisection if Newton wandered off
    if (t < 0 || t > 1) { t = x; for (let i = 0; i < 24; i++) { if (X(t) < x) lo = t; else hi = t; t = (lo + hi) / 2; } }
    return Y(t);
  };
}
export const easeOut = bezier(0.22, 1, 0.36, 1);
export const clamp01 = (x) => Math.min(1, Math.max(0, x));
/** progress of a window that starts at `start` ms and lasts `dur` ms, at time `t` */
export const prog = (t, start, dur) => clamp01((t - start) / dur);
export const lerp = (a, b, p) => a + (b - a) * p;

export const T_OPEN = 900;   // one-page flow: structural moves 450ms, content 250-350ms, everything lands by 900ms
export const T_BACK = 700;   // closing plays the same timeline backwards

/** Count-up in tenths of a percent. Lands exactly on the final figure when p reaches 1. */
export const countTenths = (finalTenths, p) => (p >= 1 ? finalTenths : Math.round(finalTenths * easeOut(p)));
export const fmtTenthsPct = (t) => `${(t / 10).toFixed(1)}%`;

/**
 * A timeline over [0, total] ms. play(1) runs forward, play(-1) backwards at total/backTotal speed;
 * reversing mid-way continues from the current time. seek(ms) jumps and draws one frame (used by tests).
 */
export function createTimeline({ total, backTotal, apply, onSettled }) {
  let t = 0, dir = 0, raf = 0, last = 0;
  const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; };
  const tick = (now) => {
    const dt = Math.max(0, Math.min(64, now - last)); last = now;
    t += dir * dt * (dir < 0 ? total / backTotal : 1);
    let done = false;
    if (dir > 0 && t >= total) { t = total; done = true; } else if (dir < 0 && t <= 0) { t = 0; done = true; }
    apply(t);
    if (done) { dir = 0; raf = 0; onSettled(t); } else raf = requestAnimationFrame(tick);
  };
  return {
    get t() { return t; }, get dir() { return dir; }, get running() { return dir !== 0; },
    play(d) { dir = d; last = performance.now(); if (!raf) raf = requestAnimationFrame(tick); },
    set(ms) { stop(); dir = 0; t = ms; apply(t); },
    stop() { stop(); dir = 0; },
  };
}
