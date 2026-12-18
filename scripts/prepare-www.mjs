// Copies the web app files from the repo root into www/ for the Android app.
// The web app itself keeps living in the repo root, which GitHub Pages serves.
import { cpSync, existsSync, mkdirSync, rmSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "www");

const files = [
  "index.html", "style.css", "app.js", "lib.js", "surahs.js", "tajweed.js",
  "prayer.js", "arabic.js", "config.js", "backend.js", "native.js",
  "sw.js", "manifest.webmanifest"
];
const dirs = ["icons", "assets"];

const missing = files.filter((f) => !existsSync(join(root, f)));
if (missing.length) {
  console.error("Missing web app files: " + missing.join(", "));
  process.exit(1);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const f of files) cpSync(join(root, f), join(out, f));
for (const d of dirs) cpSync(join(root, d), join(out, d), { recursive: true });

console.log("Prepared www/ with " + readdirSync(out).length + " entries: " + readdirSync(out).join(", "));
