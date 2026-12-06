// Finds the pixelfx library GameSkill ships next to the skill: upstream-support/ in the installed ZIP,
// support/ in the GameSkill repo, or PIXELFX=/path/to/a/pixelfx/checkout.
import { existsSync, mkdtempSync, cpSync, copyFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

export function libRoot() {
  const tries = [process.env.PIXELFX, join(HERE, "..", "..", "upstream-support"), join(HERE, "..", "..", "support")];
  for (const t of tries) if (t && existsSync(join(t, "tools", "render.mjs"))) return resolve(t);
  throw new Error("pixelfx library not found (upstream-support/ or support/)");
}

/** A scratch copy of the library with our effect added as gameskill/lantern-sway, so the shipped files stay untouched. */
export function workCopy() {
  const dir = join(mkdtempSync(join(tmpdir(), "pixelfx-gs-")), "pixelfx");
  cpSync(libRoot(), dir, { recursive: true });
  mkdirSync(join(dir, "src", "fx", "gameskill"), { recursive: true });
  copyFileSync(join(HERE, "lantern-sway.js"), join(dir, "src", "fx", "gameskill", "lantern-sway.js"));
  return dir;
}
