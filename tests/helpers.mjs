import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export class SoundwaveError extends Error {
  constructor(code, message, details) {
    super(String(message || code));
    this.name = "SoundwaveError";
    this.code = String(code);
    if (details !== undefined) this.details = details;
  }
}

export async function loadExtension(name, host) {
  globalThis.host = host;
  globalThis.SoundwaveError = SoundwaveError;
  const files = (await fs.readdir(path.join(root, "sdk"))).filter((f) => f.endsWith(".js")).sort();
  const parts = await Promise.all(files.map((f) => fs.readFile(path.join(root, "sdk", f), "utf8")));
  parts.push(await fs.readFile(path.join(root, "extensions", name, "src", "main.js"), "utf8"));
  return (await import(`data:text/javascript;base64,${Buffer.from(parts.join("\n")).toString("base64")}`)).default;
}

export function fixtureHost(fetcher, secretSeed = {}, options = {}) {
  const secrets = new Map(Object.entries(secretSeed));
  const secretMeta = new Map();
  const scopes = { extension: new Map(), account: new Map(), cache: new Map() };
  let clockMs = options.nowMs ?? Date.parse("2026-11-28T12:00:00Z");

  function scopeMap(scope = "account") {
    return scopes[scope] || scopes.account;
  }

  return {
    _secrets: secrets,
    _secretMeta: secretMeta,
    _storage: scopes,
    _advanceTime(ms) { clockMs += ms; },
    secrets: {
      async get(keyOrObj) {
        const key = typeof keyOrObj === "string" ? keyOrObj : keyOrObj?.key;
        return secrets.get(key) ?? null;
      },
      async set(keyOrObj, valueArg, opts = {}) {
        const key = typeof keyOrObj === "string" ? keyOrObj : keyOrObj?.key;
        const value = typeof keyOrObj === "string" ? valueArg : keyOrObj?.value;
        const meta = typeof keyOrObj === "string" ? opts : (keyOrObj || {});
        secrets.set(key, String(value));
        secretMeta.set(key, { syncToWatch: Boolean(meta?.syncToWatch) });
      },
      async delete(keyOrObj) {
        const key = typeof keyOrObj === "string" ? keyOrObj : keyOrObj?.key;
        secrets.delete(key);
        secretMeta.delete(key);
      },
      async keys() {
        return [...secrets.keys()].sort();
      }
    },
    storage: {
      get(keyOrObj, opts = {}) {
        const key = typeof keyOrObj === "string" ? keyOrObj : keyOrObj?.key;
        const scope = typeof keyOrObj === "string" ? (opts?.scope || "account") : (keyOrObj?.scope || "account");
        const entry = scopeMap(scope).get(key);
        if (!entry) return null;
        if (entry.expiresAt != null && entry.expiresAt <= clockMs) {
          scopeMap(scope).delete(key);
          return null;
        }
        return entry.value;
      },
      set(keyOrObj, valueArg, opts = {}) {
        const key = typeof keyOrObj === "string" ? keyOrObj : keyOrObj?.key;
        const value = typeof keyOrObj === "string" ? valueArg : keyOrObj?.value;
        const cfg = typeof keyOrObj === "string" ? (opts || {}) : (keyOrObj || {});
        const scope = cfg.scope || "account";
        const expiresAt = cfg.ttlSec ? clockMs + cfg.ttlSec * 1000 : null;
        scopeMap(scope).set(key, { value, expiresAt });
      },
      delete(keyOrObj, opts = {}) {
        const key = typeof keyOrObj === "string" ? keyOrObj : keyOrObj?.key;
        const scope = typeof keyOrObj === "string" ? (opts?.scope || "account") : (keyOrObj?.scope || "account");
        scopeMap(scope).delete(key);
      },
      keys(opts = {}) {
        const map = scopeMap(opts?.scope || "account");
        const prefix = opts?.prefix || "";
        return [...map.keys()].filter((k) => k.startsWith(prefix)).sort();
      },
      clear(opts = {}) {
        scopeMap(opts?.scope || "account").clear();
      }
    },
    crypto: {
      md5Hex: (s) => createHash("md5").update(String(s)).digest("hex"),
      sha1Hex: (s) => createHash("sha1").update(String(s)).digest("hex"),
      sha256Hex: (s) => createHash("sha256").update(String(s)).digest("hex"),
      randomHex: (n) => "ab".repeat(n),
      randomBase64Url: (n) => Buffer.from("ab".repeat(n), "hex").toString("base64url"),
      uuid: () => "00000000-0000-4000-8000-000000000001"
    },
    time: {
      now: () => clockMs,
      monotonicMs: () => clockMs,
      sleep: async () => {}
    },
    log: {
      debug: () => {},
      info: () => {},
      warn: () => {},
      error: () => {}
    },
    env: {
      hostName: "TestHost",
      hostVersion: "1.0.0",
      platform: "ios",
      abiRevision: 1,
      extensionId: options.extensionId || "org.soundwave.ext.test",
      extensionVersion: "1.0.0",
      developerMode: true,
      isCancelled: () => false
    },
    http: { fetch: fetcher }
  };
}
