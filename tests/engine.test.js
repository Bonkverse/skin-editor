// The engine (src/engine) is the part the RFC-0005 rebuild keeps. It must not
// depend on the interface: no React, no toasts, no imports from outside it
// except Node built-ins.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";

const ENGINE = "src/engine";
const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.jsx?$/.test(e.name)) files.push(p);
  }
})(ENGINE);

const NODE_BUILTINS = new Set(["fs", "path", "process", "buffer", "url"]);

test("engine files import only engine files and Node built-ins", () => {
  const bad = [];
  for (const file of files) {
    const src = fs.readFileSync(file, "utf-8");
    for (const m of src.matchAll(/(?:^|\n)\s*import[^"']*["']([^"']+)["']/g)) {
      const spec = m[1];
      if (spec.startsWith(".")) {
        const target = path.normalize(path.join(path.dirname(file), spec));
        if (!target.startsWith(ENGINE + path.sep)) bad.push(`${file} → ${spec}`);
      } else if (!NODE_BUILTINS.has(spec.replace(/^node:/, ""))) {
        bad.push(`${file} → ${spec}`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

test("engine has no JSX", () => {
  assert.deepEqual(files.filter((f) => f.endsWith(".jsx")), []);
});
