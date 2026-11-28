import test from "node:test";
import assert from "node:assert/strict";
import { loadExtension, fixtureHost } from "./helpers.mjs";

test("Jellyfin authenticates with MediaBrowser headers and maps catalogue items", async () => {
  const calls = [];
  const host = fixtureHost(async (r) => {
    calls.push(r);
    if (r.url.endsWith("/Users/AuthenticateByName")) return { status: 200, json: { User: { Id: "u1", Name: "listener" }, AccessToken: "token" } };
    return { status: 200, json: { Items: [{ Id: "t1", Name: "Song", Type: "Audio", RunTimeTicks: 2130000000, ArtistItems: [{ Id: "a1", Name: "Artist" }], ProviderIds: { Isrc: "us-abc-24-00001" }, UserData: { IsFavorite: true } }], TotalRecordCount: 1 } };
  });
  const api = await loadExtension("jellyfin", host);
  const auth = await api.authenticate({ values: { serverUrl: "https://media.example", username: "listener", password: "secret" } });
  assert.equal(auth.status, "authenticated");
  assert.match(calls[0].headers["X-Emby-Authorization"], /MediaBrowser Client="SoundWave"/);
  const page = await api.getSongs({ page: { limit: 10 } });
  assert.equal(page.items[0].durationMs, 213000);
  assert.equal(page.items[0].isrc, "USABC2400001");
});

test("Jellyfin stream resolution returns audio/video and playback tick conversion", async () => {
  const bodies = [];
  const host = fixtureHost(async (r) => {
    if (r.url.includes("/Items?")) return { status: 200, json: { Items: [{ Id: "v1", Name: "Clip", Type: "MusicVideo", RunTimeTicks: 2000000000, MediaSources: [{ Id: "ms1" }], ArtistItems: [{ Name: "Artist" }] }] } };
    if (r.method === "POST") bodies.push(JSON.parse(r.body));
    return { status: 200, json: {} };
  }, { serverUrl: "https://media.example", userId: "u1", accessToken: "token", deviceId: "device" });
  const api = await loadExtension("jellyfin", host);
  const result = await api.resolveMedia({ trackId: "v1", preferredKind: "video" });
  assert.equal(result.videoStreams.length, 1);
  assert.match(result.hlsManifestUrl, /master\.m3u8/);
  await api.reportPlayback({ sessionId: "s1", trackId: "v1", event: "progress", positionMs: 1500, durationMs: 200000, playbackInfo: { mediaSourceId: "ms1", playSessionId: "s1" } });
  assert.equal(bodies[0].PositionTicks, 15000000);
});

test("Jellyfin audio resolution includes universal and direct delivery", async () => {
  const host = fixtureHost(async () => ({ status: 200, json: { Items: [{ Id: "a1", Name: "Song", Type: "Audio", RunTimeTicks: 10000000, MediaSources: [{ Id: "ms1" }] }] } }), { serverUrl: "https://media.example", userId: "u1", accessToken: "token", deviceId: "device" });
  const api = await loadExtension("jellyfin", host);
  const result = await api.resolveMedia({ trackId: "a1" });
  assert.equal(result.audioStreams.length, 2);
  assert.match(result.audioStreams[1].url, /universal/);
  assert.equal(new URL(result.audioStreams[1].url).searchParams.get("api_key"), "token");
});

test("Jellyfin lyrics and auth errors map to ABI responses", async () => {
  const host = fixtureHost(async (r) => {
    if (r.url.includes("/Lyrics")) return { status: 200, json: { Lyrics: [{ Text: "First", Start: 123400000 }, { Text: "Next", Start: 234500000 }] } };
    return { status: 401, json: {} };
  }, { serverUrl: "https://media.example", userId: "u1", accessToken: "token" });
  const api = await loadExtension("jellyfin", host);
  const result = await api.getLyrics({ trackId: "t1" });
  assert.equal(result.lyrics.kind, "synced");
  assert.equal(result.lyrics.lines[0].startMs, 12340);
  await assert.rejects(() => api.getSongs({}), (e) => e.code === "AUTH_EXPIRED");
});

test("Jellyfin preserves host TLS trust errors during sign-in", async () => {
  const host = fixtureHost(async () => { throw { code: "TLS_UNTRUSTED", message: "certificate needs approval" }; });
  const api = await loadExtension("jellyfin", host);
  await assert.rejects(() => api.authenticate({ values: { serverUrl: "https://media.example", username: "listener", password: "secret" } }), (e) => e.code === "TLS_UNTRUSTED");
});
