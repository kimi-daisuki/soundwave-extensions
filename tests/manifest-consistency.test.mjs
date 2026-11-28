import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadExtension, fixtureHost } from "./helpers.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const names = (await fs.readdir(path.join(root, "extensions"), { withFileTypes: true }))
  .filter((d) => d.isDirectory())
  .map((d) => d.name);

// Hosts reject a package whose runtime manifest() disagrees with manifest.json,
// so a version bump in one place without the other breaks every install.
for (const name of names) {
  test(`${name}: manifest() matches manifest.json`, async () => {
    const json = JSON.parse(await fs.readFile(path.join(root, "extensions", name, "manifest.json"), "utf8"));
    const ext = await loadExtension(name, fixtureHost(async () => ({ status: 200, headers: {}, body: "{}" })));
    const runtime = await ext.manifest({}, {});
    assert.equal(runtime.id, json.id, "id");
    assert.equal(runtime.version, json.version, "version");
    assert.equal(runtime.abi, json.abi, "abi");
    if (runtime.abiRevision !== undefined) assert.equal(runtime.abiRevision, json.abiRevision, "abiRevision");
  });
}
