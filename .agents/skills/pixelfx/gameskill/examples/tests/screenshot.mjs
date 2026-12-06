// Renders the courtyard hero frame (3x) as the GameSkill screenshot. usage: node tests/screenshot.mjs <out.png>
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { workCopy } from "../lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const lib = workCopy(), out = mkdtempSync(join(tmpdir(), "courtyard-"));
const r = spawnSync("node", [join(HERE, "..", "courtyard.mjs"), lib, out], { encoding: "utf8" });
process.stdout.write(r.stdout + r.stderr);
copyFileSync(join(out, "courtyard.png"), process.argv[2]);
rmSync(dirname(lib), { recursive: true, force: true });
rmSync(out, { recursive: true, force: true });
process.exit(r.status ?? 1);
