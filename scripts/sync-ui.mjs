// Copies one tagged release of Bonkverse/ui into vendor/bonkverse-ui, which
// package.json installs as "@bonkverse/ui" (file:). Same idea as bonkverse.io's
// scripts/sync_ui.py: the editor pins a tag and never edits the copy by hand.
//
//   node scripts/sync-ui.mjs v0.1.9 --from ../ui    (a clone of Bonkverse/ui)
//   pnpm install
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const [tag, flag, from] = process.argv.slice(2);
if (!/^v\d+\.\d+\.\d+$/.test(tag ?? "") || flag !== "--from" || !from) {
  console.error("usage: node scripts/sync-ui.mjs vX.Y.Z --from <Bonkverse/ui clone>");
  process.exit(1);
}

const dest = path.resolve("vendor/bonkverse-ui");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bv-ui-"));
try {
  // The tagged tree, not the clone's working copy.
  const tar = path.join(tmp, "ui.tar");
  execFileSync("git", ["-C", from, "archive", "--format=tar", "-o", tar, tag]);
  execFileSync("tar", ["-xf", tar, "-C", tmp]);

  const pkg = JSON.parse(fs.readFileSync(path.join(tmp, "package.json"), "utf8"));
  if (`v${pkg.version}` !== tag) throw new Error(`${tag} has package version ${pkg.version}`);

  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of [...pkg.files, "package.json", "CHANGELOG.md"]) {
    fs.cpSync(path.join(tmp, entry), path.join(dest, entry), { recursive: true });
  }
  console.log(`vendor/bonkverse-ui is now Bonkverse/ui ${tag}. Run pnpm install.`);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
