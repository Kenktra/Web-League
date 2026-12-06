// A rainy lantern courtyard: our lantern-sway effect layered with the stock weather/rain and fire/brazier
// into one 320x180 frame. The three loops (8 s, 3 s, 4 s) meet every 24 s, so the scene loops at 24 s.
// usage: node courtyard.mjs <pixelfx dir with gameskill/lantern-sway> <out dir>
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const W = 320, H = 180, LOOP = 24;

export async function loadScene(lib) {
  const core = await import(pathToFileURL(join(lib, "src/core/index.js")).href);
  const fx = async (id) => import(pathToFileURL(join(lib, "src/fx", id + ".js")).href);
  const [rain, brazier, lantern] = await Promise.all([fx("weather/rain"), fx("fire/brazier"), fx("gameskill/lantern-sway")]);
  const bg = core.backdrop("sky", W, H, 170);
  const frame = core.createFrame(W, H);
  /** The composited RGBA of the scene at time t (fresh instances: pure loops depend on t only). */
  function at(t) {
    core.clearFrame(frame);
    const layers = [
      core.createFx(rain, { x: 160, y: 170 }),
      core.createFx(brazier, { x: 236, y: 170 }),
      core.createFx(lantern, { x: 96, y: 170 }),
    ];
    for (const l of layers) l.update(t);
    for (const l of layers) l.draw(frame, "back");
    for (const l of layers) l.draw(frame, "front");
    return core.composite(frame, new Uint8ClampedArray(W * H * 4), bg);
  }
  return { at, core };
}

export function scaleUp(rgba, w, h, s) {
  const out = new Uint8ClampedArray(w * s * h * s * 4);
  for (let y = 0; y < h * s; y++)
    for (let x = 0; x < w * s; x++) {
      const i = ((y / s | 0) * w + (x / s | 0)) * 4, j = (y * w * s + x) * 4;
      out[j] = rgba[i]; out[j + 1] = rgba[i + 1]; out[j + 2] = rgba[i + 2]; out[j + 3] = 255;
    }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [lib, out] = process.argv.slice(2);
  const { encodePNG } = await import(pathToFileURL(join(lib, "tools/lib/png.mjs")).href);
  const { at } = await loadScene(lib);
  mkdirSync(out, { recursive: true });
  // a contact strip of 4 moments, and the hero frame at 3x
  const times = [0, 6, 12, 18];
  const strip = new Uint8ClampedArray(W * 2 * H * 2 * 4);
  times.forEach((t, k) => {
    const f = at(t), ox = (k % 2) * W, oy = (k / 2 | 0) * H;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4, j = ((oy + y) * W * 2 + ox + x) * 4;
      strip.set(f.subarray(i, i + 4), j); strip[j + 3] = 255;
    }
  });
  writeFileSync(join(out, "courtyard-contact.png"), encodePNG(W * 2, H * 2, strip));
  writeFileSync(join(out, "courtyard.png"), encodePNG(W * 3, H * 3, scaleUp(at(2.5), W, H, 3)));
  console.log(`wrote ${out}/courtyard.png and courtyard-contact.png`);
}
