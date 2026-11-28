import test from "node:test";
import assert from "node:assert/strict";
import { loadExtension, fixtureHost } from "./helpers.mjs";

function response(data, status = 200) { return { status, json: { "subsonic-response": { status: "ok", ...data } } }; }

test("Subsonic authentication signs credentials with a fresh salted MD5 token", async () => {
  let request;
  const host = fixtureHost(async (r) => { request = r; return response({}); });
  const api = await loadExtension("subsonic", host);
  const outcome = await api.authenticate({ values: { serverUrl: "https://music.example", username: "listener", password: "secret", clientName: "Test" } });
  assert.equal(outcome.status, "authenticated");
  const params = new URL(request.url).searchParams;
  assert.equal(params.get("s"), "abababababababab");
  assert.equal(params.get("t"), host.crypto.md5Hex("secretabababababababab"));
  assert.equal(params.get("u"), "listener");
});

test("Subsonic catalog normalization and queue writes keep expected ABI values", async () => {
  const host = fixtureHost(async (r) => {
    const url = new URL(r.url), endpoint = url.pathname.split("/").at(-1);
    if (endpoint === "getOpenSubsonicExtensions.view") return response({ openSubsonicExtensions: { name: "songLyrics" } });
    if (endpoint === "getAlbumList2.view") return response({ albumList2: { song: [{ id: "t1", title: "A Song", artist: "An Artist", duration: 213, isrc: "us-abc-24-00001", replayGain: -5.2, suffix: "flac" }] } });
    if (endpoint === "savePlayQueue.view") { assert.equal(url.searchParams.get("position"), "12000"); assert.equal(url.searchParams.get("current"), "t1"); return response({}); }
    return response({});
  }, { serverUrl: "https://music.example", username: "listener", password: "secret", clientName: "Test", legacy: "false" });
  const api = await loadExtension("subsonic", host);
  const page = await api.getSongs({ sort: "newest", page: { limit: 1 } });
  assert.equal(page.items[0].durationMs, 213000);
  assert.equal(page.items[0].isrc, "USABC2400001");
  assert.equal(page.items[0].replayGain.trackGainDb, -5.2);
  await api.savePlayQueue({ trackIds: ["t1"], currentIndex: 0, positionMs: 12000 });
});

test("Subsonic form requests switch to POST above 2048 URL bytes", async () => {
  let request;
  const host = fixtureHost(async (r) => { request = r; return response({}); }, { serverUrl: "https://music.example", username: "listener", password: "secret", clientName: "Test", legacy: "false" });
  const api = await loadExtension("subsonic", host);
  await api.savePlayQueue({ trackIds: Array.from({ length: 300 }, (_, i) => `track-${i}-` + "x".repeat(12)), currentIndex: 0, positionMs: 0 });
  assert.equal(request.method, "POST");
  assert.match(request.headers["Content-Type"], /x-www-form-urlencoded/);
});

test("Subsonic playlist move rebuilds order with descending removals", async () => {
  let update;
  const host = fixtureHost(async (r) => {
    const endpoint = new URL(r.url).pathname.split("/").at(-1);
    if (endpoint === "getPlaylist.view") return response({ playlist: { id: "p1", name: "Mix", owner: "listener", entry: [{ id: "t1", title: "One" }, { id: "t2", title: "Two" }, { id: "t3", title: "Three" }] } });
    if (endpoint === "updatePlaylist.view") { update = r; return response({}); }
    return response({});
  }, { serverUrl: "https://music.example", username: "listener", password: "secret", clientName: "Test", legacy: "false" });
  const api = await loadExtension("subsonic", host);
  await api.updatePlaylist({ id: "p1", operations: [{ op: "move", fromIndex: 0, toIndex: 2, trackId: "t1" }] });
  const body = new URLSearchParams(update.body);
  assert.deepEqual(body.getAll("songIndexToRemove"), ["2", "1", "0"]);
  assert.deepEqual(body.getAll("songIdToAdd"), ["t2", "t3", "t1"]);
});

test("Subsonic preserves host TLS trust errors", async () => {
  const host = fixtureHost(async () => { throw { code: "TLS_UNTRUSTED", message: "certificate needs approval" }; }, { serverUrl: "https://music.example", username: "listener", password: "secret", clientName: "Test", legacy: "false" });
  const api = await loadExtension("subsonic", host);
  await assert.rejects(() => api.getHomeFeed(), (e) => e.code === "TLS_UNTRUSTED");
});
