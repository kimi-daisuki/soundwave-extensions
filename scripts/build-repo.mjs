import { createHash, sign, verify, generateKeyPairSync, createPrivateKey, createPublicKey } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deflateRawSync } from "node:zlib";
import { spawnSync } from "node:child_process";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist-repo");
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(data) {
  let c = 0xffffffff;
  for (const b of data) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zip(entries) {
  const local = [];
  const central = [];
  let offset = 0;
  for (const [name, source] of entries) {
    const filename = Buffer.from(name, "utf8");
    const data = Buffer.from(source);
    const compressed = deflateRawSync(data, { level: 9 });
    const method = compressed.length < data.length ? 8 : 0;
    const payload = method ? compressed : data;
    const crc = crc32(data);
    const localHeader = Buffer.alloc(30 + filename.length);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0x21, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(data.length, 22);
    localHeader.writeUInt16LE(filename.length, 26);
    filename.copy(localHeader, 30);
    local.push(localHeader, payload);

    const c = Buffer.alloc(46 + filename.length);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(20, 4);
    c.writeUInt16LE(20, 6);
    c.writeUInt16LE(0x0800, 8);
    c.writeUInt16LE(method, 10);
    c.writeUInt16LE(0, 12);
    c.writeUInt16LE(0x21, 14);
    c.writeUInt32LE(crc, 16);
    c.writeUInt32LE(payload.length, 20);
    c.writeUInt32LE(data.length, 24);
    c.writeUInt16LE(filename.length, 28);
    filename.copy(c, 46);
    c.writeUInt32LE(offset, 42);
    central.push(c);
    offset += localHeader.length + payload.length;
  }
  const centralSize = central.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, ...central, end]);
}

function assertNoImports(source, filename) {
  const lines = source.split(/\r?\n/);
  if (lines.some((line) => /^\s*import(?:\s|["'{*])/.test(line) || /\bimport\s*\(/.test(line))) {
    throw new Error(`${filename} contains forbidden import syntax`);
  }
  return source;
}

function validateIconPng(bytes, filename) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (bytes.length < 33 || !bytes.subarray(0, 8).equals(sig)) {
    throw new Error(`${filename} is not a valid PNG`);
  }
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  if (width !== 256 || height !== 256) {
    throw new Error(`${filename} must be 256x256 (got ${width}x${height})`);
  }
  if (bytes.length > 128 * 1024) {
    throw new Error(`${filename} exceeds 128 KiB icon limit`);
  }
}

async function fileExists(target) {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

async function signingPair() {
  const configured = process.env.SOUNDWAVE_REPO_SIGNING_KEY;
  if (configured) {
    let privateKey;
    if (configured.includes("BEGIN")) privateKey = createPrivateKey(configured);
    else privateKey = createPrivateKey({ key: Buffer.from(configured, "base64"), format: "der", type: "pkcs8" });
    return { privateKey, publicKey: createPublicKey(privateKey), keyId: process.env.SOUNDWAVE_REPO_KEY_ID || "community-release" };
  }
  if (process.env.CI === "true") {
    throw new Error("SOUNDWAVE_REPO_SIGNING_KEY is required when building in CI");
  }
  const keyPath = path.join(root, "scripts", "dev-signing-key.json");
  try {
    const stored = JSON.parse(await fs.readFile(keyPath, "utf8"));
    const privateKey = createPrivateKey(stored.privateKey);
    return { privateKey, publicKey: createPublicKey(privateKey), keyId: stored.keyId };
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    const pair = generateKeyPairSync("ed25519");
    await fs.writeFile(
      keyPath,
      JSON.stringify({ keyId: "community-dev-1", privateKey: pair.privateKey.export({ type: "pkcs8", format: "pem" }) }, null, 2) + "\n",
      { mode: 0o600 }
    );
    return { privateKey: pair.privateKey, publicKey: pair.publicKey, keyId: "community-dev-1" };
  }
}

const iconProc = spawnSync("python3", [path.join(root, "scripts", "generate-ext-icons.py")], { cwd: root, stdio: "inherit" });
if (iconProc.status !== 0) throw new Error("Icon generation failed");

await fs.rm(dist, { recursive: true, force: true });
for (const directory of ["packages", "vext", "icons"]) await fs.mkdir(path.join(dist, directory), { recursive: true });

const allDirs = (await fs.readdir(path.join(root, "extensions"), { withFileTypes: true }))
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

const extensionNames = [];
for (const name of allDirs) {
  const base = path.join(root, "extensions", name);
  if ((await fileExists(path.join(base, "manifest.json"))) && (await fileExists(path.join(base, "src", "main.js")))) {
    extensionNames.push(name);
  }
}

const { privateKey, publicKey, keyId } = await signingPair();
const helperFiles = (await fs.readdir(path.join(root, "sdk"))).filter((file) => file.endsWith(".js")).sort();
const helpers = await Promise.all(helperFiles.map((file) => fs.readFile(path.join(root, "sdk", file), "utf8")));
const helperBundle = assertNoImports(helpers.join("\n\n"), "sdk");

const index = [];
for (const name of extensionNames) {
  const base = path.join(root, "extensions", name);
  const manifest = JSON.parse(await fs.readFile(path.join(base, "manifest.json"), "utf8"));
  const source = assertNoImports(await fs.readFile(path.join(base, "src", "main.js"), "utf8"), `${name}/src/main.js`);
  const entry = `${helperBundle}\n\n${source}\n`;
  assertNoImports(entry, `${name}/main.js`);
  const icon = await fs.readFile(path.join(base, "icon.png"));
  validateIconPng(icon, `${name}/icon.png`);

  const entryFile = manifest.runtime?.entry || "main.js";
  const entries = [
    ["manifest.json", Buffer.from(JSON.stringify(manifest, null, 2) + "\n")],
    [entryFile, Buffer.from(entry)],
    ["icon.png", icon],
  ];
  const pkg = zip(entries);
  if (pkg.length >= 8 * 1024 * 1024) throw new Error(`${name} package exceeds 8 MiB`);

  const filename = `packages/${manifest.id}-${manifest.version}.vext`;
  await fs.writeFile(path.join(dist, filename), pkg);
  await fs.writeFile(path.join(dist, "vext", `${manifest.id}-v${manifest.versionCode}.vext`), pkg);
  await fs.writeFile(path.join(dist, "icons", `${manifest.id}.png`), icon);
  index.push({
    id: manifest.id,
    name: manifest.name,
    description: manifest.description,
    author: manifest.author,
    homepage: manifest.homepage,
    license: manifest.license,
    version: manifest.version,
    versionCode: manifest.versionCode,
    abi: manifest.abi,
    abiRevision: manifest.abiRevision,
    minHostVersion: manifest.minHostVersion,
    file: filename,
    size: pkg.length,
    sha256: sha(pkg),
    icon: `icons/${manifest.id}.png`,
    iconSha256: sha(icon),
    permissions: manifest.permissions,
    contentRating: manifest.contentRating,
    languages: manifest.languages,
    watch: manifest.watch,
    deprecated: false,
    replacedBy: null,
    releasedAt: new Date().toISOString(),
    changelog: "Initial community release.",
  });
}

const minified = Buffer.from(JSON.stringify(index));
await fs.writeFile(path.join(dist, "index.min.json"), minified);
await fs.writeFile(path.join(dist, "index.json"), JSON.stringify(index, null, 2) + "\n");

const sigBytes = sign(null, minified, privateKey);
if (!verify(null, minified, publicKey, sigBytes)) {
  throw new Error("Ed25519 signature self-verification failed");
}
const sig = sigBytes.toString("base64");
await fs.writeFile(path.join(dist, "index.min.json.sig"), JSON.stringify({ keyId, alg: "ed25519", signature: sig }) + "\n");

const pub = publicKey.export({ type: "spki", format: "der" }).toString("base64");
const repo = {
  schema: 1,
  abi: "soundwave.media.v1",
  id: "org.soundwave.community",
  name: "Soundwave Community Extensions",
  description: "Community-maintained media service adapters for soundwave.media.v1.",
  website: "https://github.com/soundwave-community/extensions",
  maintainer: {
    name: "Soundwave Community",
    contact: "https://github.com/soundwave-community/extensions/issues",
  },
  index: "index.min.json",
  humanIndex: "index.json",
  signingKeys: [{ keyId, alg: "ed25519", publicKey: pub }],
  keyRotation: null,
  updatedAt: new Date().toISOString(),
};
await fs.writeFile(path.join(dist, "repo.json"), JSON.stringify(repo, null, 2) + "\n");
console.log(`Built ${index.length} extensions; verified Ed25519 signature (${keyId}).`);
