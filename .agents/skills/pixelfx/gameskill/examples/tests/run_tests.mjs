// GameSkill test for pixelfx: runs the skill's own tools on our effect and the stock ones the scene uses,
// checks the courtyard loop, and plays an exported sheet through Godot SpriteFrames.
// Prints PASS/FAIL lines. usage: GODOT=/path/to/godot node tests/run_tests.mjs
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { workCopy } from "../lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const GODOT = process.env.GODOT ?? "godot";
let failed = 0;
const check = (ok, name, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? `: ${detail}` : ""}`);
};
const run = (cmd, args, cwd) => {
  const r = spawnSync(cmd, args, { cwd, encoding: "utf8", timeout: 240000 });
  return { code: r.status, out: `${r.stdout ?? ""}${r.stderr ?? ""}` };
};

const lib = workCopy();
check(existsSync(join(lib, "src/fx/gameskill/lantern-sway.js")), "our effect sits in a scratch copy of the shipped library");

// 1. the skill's own checker, on our effect and on the stock effects the scene uses
for (const id of ["gameskill/lantern-sway", "weather/rain", "fire/brazier"]) {
  const r = run("node", ["tools/check.mjs", id], lib);
  check(r.code === 0 && /1 pass, 0 fail/.test(r.out), `tools/check.mjs passes ${id}`, r.out.split("\n")[0]);
}
// 2. search finds our effect by its words (tools/list.mjs, the first step of the skill)
const list = run("node", ["tools/list.mjs", "lantern"], lib);
check(list.out.includes("gameskill/lantern-sway"), "tools/list.mjs finds the new effect by a word");

// 3. render contact sheet and sprite sheets the way the skill exports them
for (const id of ["gameskill/lantern-sway", "fire/brazier"]) {
  const r = run("node", ["tools/render.mjs", id, "--sheet"], lib);
  const name = id.split("/")[1];
  const json = join(lib, "records", id, `${name}.json`);
  check(r.code === 0 && existsSync(json) && existsSync(join(lib, "records", id, "contact.png")), `tools/render.mjs --sheet exports ${id}`);
  if (existsSync(json)) {
    const m = JSON.parse(readFileSync(json, "utf8")).meta.pixelfx;
    check(m.loop === true && m.frames === Math.round(m.fps * (id.includes("brazier") ? 3 : 4)), `${id} sheet meta: loop, ${m.frames} frames at ${m.fps} fps`);
  }
}

// 4. the courtyard scene: deterministic, seamless, and lit
const { loadScene } = await import(pathToFileURL(join(HERE, "..", "courtyard.mjs")).href);
const { at } = await loadScene(lib);
const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n++; return n / (a.length / 4); };
const a0 = at(0), a0b = at(0);
check(diff(a0, a0b) === 0, "same time, same frame (seeded, no Math.random)");
const step = 1 / 12, seam = diff(at(24 - step), a0), normal = diff(at(step), a0);
check(seam <= normal * 1.5 + 0.002, "the 24 s loop wraps like any other step", `seam ${(seam * 100).toFixed(2)}% vs step ${(normal * 100).toFixed(2)}% of pixels changed`);
// the lantern moves between quarter loops of its own 4 s cycle
check(diff(at(0), at(1)) > 0.001, "the scene is alive (frames differ over time)");
// the lantern's light: pixels around the lantern are warmer than the same spot with the lantern unlit is not testable,
// so check the lantern body itself has warm lit pixels (red > blue) near its rest position
let warm = 0;
for (let y = 85; y < 125; y++) for (let x = 100; x < 125; x++) { const i = (y * 320 + x) * 4; if (a0[i] > 200 && a0[i] > a0[i + 2] + 80) warm++; }
check(warm > 20, "the lantern glows warm in the scene", `${warm} warm pixels`);

// 5. Godot: the brazier and lantern sheets as SpriteFrames
for (const id of ["fire/brazier", "gameskill/lantern-sway"]) {
  const json = join(lib, "records", id, `${id.split("/")[1]}.json`);
  const r = run(GODOT, ["--headless", "--path", join(HERE, "godot"), "-s", "check_sheet.gd", "--", json], HERE);
  for (const line of r.out.split("\n")) if (/^(PASS|FAIL) /.test(line)) { console.log(line.replace(/^(PASS|FAIL) /, `$1 Godot ${id}: `)); if (line.startsWith("FAIL")) failed++; }
  check(r.code === 0 && !/SCRIPT ERROR/.test(r.out), `Godot 4.7 headless run exits 0 for ${id}`);
}

rmSync(dirname(lib), { recursive: true, force: true });
process.exit(failed ? 1 : 0);
