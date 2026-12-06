// GameSkill example effect for pixelfx (MIT, https://gameskill.dev/skills/pixelfx).
// A paper lantern hangs from a wooden post and sways in the wind: the flame inside flickers, its light
// breathes on the paper and pools on the wet floor. Written to docs/AUTHORING.md: a pure loop
// (draw(p, t, o) from t alone), local coordinates with the floor at y = 0, seeded noise only.
import { fit, mix, clamp, TAU, loopNoise, WHITE } from "../../core/index.js";

export const meta = {
  name: "Lantern sway",
  desc: "A paper lantern hangs from a wooden post and sways in the wind; the flame inside flickers, light breathes on the paper and pools on the floor.",
  tags: ["ambient", "lantern", "light", "night", "prop", "loop", "gameskill"],
  size: [96, 120],
  origin: [40, 112],
  duration: 4,
  loop: true,
  fps: 30,
  bg: "ground",
  options: {
    palette: ["#5a1a14", "#9a2c1c", "#d8502a", "#f08a3a", "#ffc25a", "#fff0b0"],
    wood: ["#1a120e", "#3a261a", "#5e3e26", "#82593a"],
    seed: 3,
  },
};

const D = meta.duration;
const POST_X = -20, TOP = -96, ARM = 34;

// the swing angle: two whole sine cycles plus loop noise, so t = 0 and t = D match exactly
function swing(t, S) {
  const ph = t / D;
  return 0.16 * Math.sin(TAU * ph) + 0.05 * Math.sin(TAU * 2 * ph + 1.3) + 0.04 * loopNoise(ph, 1.2, S);
}
function flicker(t, S) {
  const ph = t / D;
  return clamp(0.82 + 0.12 * loopNoise(ph, 3, S + 7) + 0.06 * loopNoise(ph, 7, S + 11), 0, 1);
}

function post(p, W) {
  p.rect(POST_X - 2, TOP, 5, -TOP, W[2]);
  p.rect(POST_X - 2, TOP, 1, -TOP, W[3]);
  p.rect(POST_X + 2, TOP, 1, -TOP, W[1]);
  p.rect(POST_X - 2, TOP - 2, ARM + 6, 4, W[2]);
  p.rect(POST_X - 2, TOP - 2, ARM + 6, 1, W[3]);
  p.rect(POST_X - 2, TOP + 1, ARM + 6, 1, W[0]);
  p.rect(POST_X - 4, -2, 9, 2, W[1]);
}

export function drawBack(p, t, o) {
  const W = fit(o.wood, 4), F = fit(o.palette, 6), S = o.seed, fl = flicker(t, S);
  const a = swing(t, S), hx = POST_X + ARM, hy = TOP + 2, len = 30;
  const lx = hx + Math.sin(a) * len;
  // the pool of light on the floor follows the lantern
  for (let x = -36; x <= 36; x++) {
    const k = 1 - Math.abs(x) / 36;
    if (k > 0) p.light(lx + x, -1, F[3], 0.35 * k * k * fl);
  }
  post(p, W);
}

export function draw(p, t, o) {
  const F = fit(o.palette, 6), W = fit(o.wood, 4), S = o.seed, fl = flicker(t, S);
  const a = swing(t, S), hx = POST_X + ARM, hy = TOP + 2, len = 30;
  const cx = hx + Math.sin(a) * len, cy = hy + Math.cos(a) * len;
  // the cord
  p.line(hx, hy, cx, cy - 10, W[0]);
  // the lantern body: a rounded paper shell, darker ribs, a lit core that breathes with the flame
  const rx = 9, ry = 11;
  p.ellipse(cx, cy, rx, ry, (d, ang) => {
    const lit = clamp(1 - d * 0.9, 0, 1) * fl;
    if (d > 0.86) return F[0];
    const rib = Math.abs(Math.cos(ang * 3)) > 0.93;
    const c = lit > 0.62 ? F[4] : lit > 0.4 ? F[3] : lit > 0.18 ? F[2] : F[1];
    return rib ? mix(c, F[0], 0.5) : c;
  });
  // caps top and bottom
  p.rect(cx - 5, cy - ry - 2, 11, 2, W[1]);
  p.rect(cx - 5, cy + ry, 11, 2, W[1]);
  // the tassel swings a little behind the body
  const tx = cx - Math.sin(a) * 2;
  p.line(tx, cy + ry + 2, tx, cy + ry + 7, F[1]);
  // the flame's heart and its glow
  p.px(cx, cy + 1, fl > 0.85 ? WHITE : F[5]);
  p.px(cx, cy, F[5]);
  p.glow(cx, cy, 26 * fl, F[3], 0.45 * fl);
  p.glow(cx, cy, 8, F[4], 0.5 * fl);
}
