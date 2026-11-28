import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadExtension } from "./helpers.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

class TestSoundwaveError extends Error {
  constructor(code, message, details) {
    super(String(message));
    this.name = "SoundwaveError";
    this.code = String(code);
    if (details !== undefined) this.details = details;
  }
}

function createAbiHost(fetcher, { secrets = {}, storage = {}, extensionStorage = {} } = {}) {
  globalThis.SoundwaveError = TestSoundwaveError;
  const secretMap = new Map(Object.entries(secrets));
  const scopes = {
    account: new Map(Object.entries(storage)),
    extension: new Map(Object.entries(extensionStorage)),
    cache: new Map(),
  };

  return {
    _secrets: secretMap,
    _storage: scopes,
    http: { fetch: fetcher },
    secrets: {
      get: async (key) => (secretMap.has(key) ? secretMap.get(key) : null),
      set: async (key, value) => {
        secretMap.set(key, String(value));
      },
      delete: async (key) => {
        secretMap.delete(key);
      },
      keys: async () => [...secretMap.keys()],
    },
    storage: {
      get: (key, opts = {}) => {
        const s = scopes[opts.scope || "account"];
        return s && s.has(key) ? s.get(key) : null;
      },
      set: (key, value, opts = {}) => {
        const s = scopes[opts.scope || "account"];
        s.set(key, value);
      },
      delete: (key, opts = {}) => {
        const s = scopes[opts.scope || "account"];
        s.delete(key);
      },
    },
    crypto: {
      uuid: () => "11111111-2222-4333-8444-555555555555",
      md5Hex: (s) => createHash("md5").update(s).digest("hex"),
      randomHex: (n) => "cd".repeat(n),
    },
    time: {
      now: () => 1764320000000,
      sleep: async () => {},
    },
  };
}

test("Plex manifest and capabilities declare expected permissions and features", async () => {
  const manifest = JSON.parse(await fs.readFile(path.join(root, "extensions/plex/manifest.json"), "utf8"));
  assert.equal(manifest.abi, "soundwave.media.v1");
  assert.equal(manifest.abiRevision, 1);
  assert.equal(manifest.id, "org.soundwave.ext.plex");
  assert.equal(manifest.watch.supported, true);
  assert.deepEqual(manifest.permissions.network.hosts, ["plex.tv", "*.plex.tv", "*.plex.direct"]);
  assert.equal(manifest.permissions.network.userHosts, true);
  assert.equal(manifest.permissions.network.allowUserApprovedCertificates, true);
  assert.equal(manifest.permissions.network.localNetwork, true);
  assert.equal(manifest.permissions.secrets, true);
  assert.equal(manifest.permissions.webAuth, null);
  assert.equal(manifest.permissions.bridge.query, false);

  const host = createAbiHost(async () => ({ status: 200, body: {} }));
  const api = await loadExtension("plex", host);
  const m = await api.manifest();
  assert.equal(m.id, manifest.id);
  assert.equal(m.version, manifest.version);
  assert.equal(m.abi, manifest.abi);

  const caps = await api.getCapabilities();
  assert.equal(caps.catalog.home, true);
  assert.equal(caps.catalog.genres, true);
  assert.equal(caps.media.audio, true);
  assert.equal(caps.media.transcoding, true);
  assert.equal(caps.media.downloads, true);
  assert.equal(caps.tracking.scrobble, true);
  assert.equal(caps.tracking.reportPlayback, true);
  assert.equal(caps.bridge.target, true);

  const spec = await api.getAuthSpec();
  assert.equal(spec.profiles.length, 2);
  assert.equal(spec.profiles[0].id, "pin");
  assert.deepEqual(
    spec.profiles[0].steps.map((s) => `${s.type}:${s.mode || ""}`),
    ["device_code:", "server_picker:server", "server_picker:scope"]
  );
  assert.equal(spec.profiles[1].id, "token");
  assert.deepEqual(
    spec.profiles[1].steps.map((s) => `${s.type}:${s.mode || ""}`),
    ["form:", "server_picker:scope"]
  );
});

test("Plex PIN auth discovers servers with connections and picks music library scope", async () => {
  const requests = [];
  let pollAttempt = 0;

  const host = createAbiHost(async (req) => {
    requests.push(req);
    const url = new URL(req.url);

    if (req.method === "POST" && url.pathname === "/api/v2/pins") {
      assert.equal(url.searchParams.get("strong"), "true");
      assert.equal(req.headers["X-Plex-Product"], "SoundWave");
      assert.equal(req.headers["X-Plex-Platform"], "iOS");
      assert.ok(req.headers["X-Plex-Client-Identifier"]);
      return { status: 201, body: { id: 98765, code: "WXYZ-1234", expiresIn: 900, authToken: null } };
    }
    if (req.method === "GET" && url.pathname === "/api/v2/pins/98765") {
      pollAttempt += 1;
      if (pollAttempt === 1) return { status: 200, body: { id: 98765, code: "WXYZ-1234", authToken: null } };
      return { status: 200, body: { id: 98765, code: "WXYZ-1234", authToken: "plex-user-token-xyz" } };
    }
    if (url.pathname === "/api/v2/user") {
      return { status: 200, body: { title: "ListenerOne" } };
    }
    if (url.pathname === "/api/v2/resources") {
      assert.equal(url.searchParams.get("includeHttps"), "1");
      assert.equal(url.searchParams.get("includeRelay"), "1");
      assert.equal(req.headers["X-Plex-Token"], "plex-user-token-xyz");
      return {
        status: 200,
        body: [
          {
            name: "Web Player",
            provides: "client",
            clientIdentifier: "client-ignore",
            connections: [],
          },
          {
            name: "Home Media Server",
            provides: "server",
            owned: true,
            productVersion: "1.41.0",
            clientIdentifier: "srv-machine-001",
            accessToken: "srv-token-001",
            connections: [
              { protocol: "https", uri: "https://10-0-0-5.abc123.plex.direct:32400", local: true, relay: false },
              { protocol: "https", uri: "https://203-0-113-9.abc123.plex.direct:32400", local: false, relay: false },
              { protocol: "https", uri: "https://relay.abc123.plex.direct:443", local: false, relay: true },
            ],
          },
        ],
      };
    }
    if (url.pathname === "/library/sections") {
      assert.equal(req.headers["X-Plex-Token"], "srv-token-001");
      return {
        status: 200,
        body: {
          MediaContainer: {
            Directory: [
              { key: "1", title: "Movies", type: "movie", uuid: "u-movies" },
              { key: "4", title: "Lossless Music", type: "artist", uuid: "u-music" },
            ],
          },
        },
      };
    }
    return { status: 404, body: {} };
  });

  const api = await loadExtension("plex", host);
  const start = await api.beginDeviceAuth({ profileId: "pin", stepId: "code" });
  assert.equal(start.deviceHandle, "98765");
  assert.equal(start.userCode, "WXYZ-1234");
  assert.match(start.verificationUriComplete, /code=WXYZ-1234/);

  const firstPoll = await api.pollDeviceAuth({ profileId: "pin", stepId: "code", deviceHandle: "98765" });
  assert.equal(firstPoll.status, "pending");

  const secondPoll = await api.pollDeviceAuth({ profileId: "pin", stepId: "code", deviceHandle: "98765" });
  assert.equal(secondPoll.status, "next_step");
  assert.equal(secondPoll.stepId, "server");
  assert.equal(secondPoll.options.length, 1);
  assert.equal(secondPoll.options[0].id, "srv-machine-001");
  assert.deepEqual(
    secondPoll.options[0].connections.map((c) => c.kind),
    ["local", "remote", "relay"]
  );

  const serverPicked = await api.selectScope({
    profileId: "pin",
    stepId: "server",
    optionId: "srv-machine-001",
    connectionUri: "https://10-0-0-5.abc123.plex.direct:32400",
  });
  assert.equal(serverPicked.status, "next_step");
  assert.equal(serverPicked.stepId, "library");
  assert.equal(serverPicked.options.length, 1);
  assert.equal(serverPicked.options[0].id, "4");
  assert.equal(serverPicked.options[0].label, "Lossless Music");

  const done = await api.selectScope({
    profileId: "pin",
    stepId: "library",
    optionId: "4",
    connectionUri: null,
  });
  assert.equal(done.status, "authenticated");
  assert.equal(done.account.accountId, "srv-machine-001:4");
  assert.equal(done.account.displayName, "ListenerOne");
  assert.equal(host._storage.account.get("sectionKey"), "4");
  assert.equal(host._secrets.get("accessToken"), "srv-token-001");
});

test("Plex direct token auth validates server and selects music library", async () => {
  const host = createAbiHost(async (req) => {
    const url = new URL(req.url);
    if (url.pathname === "/") {
      return { status: 200, body: { MediaContainer: { machineIdentifier: "m-direct", friendlyName: "Studio Plex" } } };
    }
    if (url.pathname === "/library/sections") {
      return {
        status: 200,
        body: { MediaContainer: { Directory: [{ key: "7", title: "Hi-Res Audio", type: "artist" }] } },
      };
    }
    return { status: 404, body: {} };
  });

  const api = await loadExtension("plex", host);
  const step = await api.authenticate({
    profileId: "token",
    stepId: "credentials",
    values: { serverUrl: "https://plex.local.test:32400", token: "direct-tok-1" },
  });
  assert.equal(step.status, "next_step");
  assert.equal(step.stepId, "library");
  assert.equal(step.options[0].id, "7");

  const done = await api.selectScope({ profileId: "token", stepId: "library", optionId: "7" });
  assert.equal(done.status, "authenticated");
  assert.equal(done.account.accountId, "m-direct:7");
});

test("Plex catalog, search, playlists, rating, streaming, lyrics, scrobble, and timeline", async () => {
  const calls = [];
  const sampleTrack = {
    ratingKey: "501",
    title: "Midnight Signal",
    grandparentRatingKey: "101",
    grandparentTitle: "Analog Waves",
    parentRatingKey: "201",
    parentTitle: "Night Drive",
    index: 2,
    parentIndex: 1,
    year: 2024,
    duration: 245000,
    thumb: "/library/metadata/201/thumb/1700000000",
    userRating: 10,
    viewCount: 7,
    Genre: [{ tag: "Synthwave" }],
    Media: [
      {
        audioCodec: "flac",
        container: "flac",
        bitrate: 960,
        audioChannels: 2,
        Part: [
          {
            id: 901,
            key: "/library/parts/901/1700000000/file.flac",
            size: 29400000,
            Stream: [
              { streamType: 2, gain: "-6.4", peak: "0.97", albumGain: "-7.0", albumPeak: "0.99" },
              { streamType: 4, codec: "lrc", key: "/library/streams/801" },
            ],
          },
        ],
      },
    ],
  };

  const host = createAbiHost(
    async (req) => {
      calls.push(req);
      const url = new URL(req.url);
      if (url.pathname === "/library/sections/4/all") {
        if (url.searchParams.get("type") === "9") {
          return {
            status: 200,
            body: {
              MediaContainer: {
                totalSize: 1,
                Metadata: [
                  {
                    ratingKey: "201",
                    title: "Night Drive",
                    parentRatingKey: "101",
                    parentTitle: "Analog Waves",
                    year: 2024,
                    leafCount: 10,
                    thumb: "/library/metadata/201/thumb/1700000000",
                  },
                ],
              },
            },
          };
        }
        return { status: 200, body: { MediaContainer: { totalSize: 1, Metadata: [sampleTrack] } } };
      }
      if (url.pathname === "/hubs/search") {
        assert.equal(url.searchParams.get("sectionId"), "4");
        return {
          status: 200,
          body: {
            MediaContainer: {
              Hub: [
                { type: "track", Metadata: [sampleTrack] },
                { type: "artist", Metadata: [{ ratingKey: "101", title: "Analog Waves" }] },
              ],
            },
          },
        };
      }
      if (url.pathname === "/library/metadata/501") {
        return { status: 200, body: { MediaContainer: { Metadata: [sampleTrack] } } };
      }
      if (url.pathname === "/library/streams/801") {
        return { status: 200, body: "[00:12.50] Neon lights on rain\n[00:18.00] Drifting through the dark" };
      }
      if (url.pathname === "/playlists" && req.method === "POST") {
        return { status: 200, body: { MediaContainer: { Metadata: [{ ratingKey: "700", title: "Late Night", leafCount: 1 }] } } };
      }
      if (url.pathname === "/playlists/700") {
        return { status: 200, body: { MediaContainer: { Metadata: [{ ratingKey: "700", title: "Late Night Updated", leafCount: 1 }] } } };
      }
      if (url.pathname === "/playlists/700/items") {
        return { status: 200, body: { MediaContainer: { totalSize: 1, Metadata: [{ ...sampleTrack, playlistItemID: "33" }] } } };
      }
      return { status: 200, body: {} };
    },
    {
      secrets: { accessToken: "srv-tok-99" },
      storage: { serverUrl: "https://plex.local.test:32400", sectionKey: "4", machineIdentifier: "m-001" },
    }
  );

  const api = await loadExtension("plex", host);

  // Catalog + home feed
  const feed = await api.getHomeFeed();
  assert.equal(feed.sections.length, 2);
  assert.equal(feed.sections[0].items[0].album.title, "Night Drive");
  assert.equal(feed.sections[1].items[0].track.replayGain.trackGainDb, -6.4);
  assert.equal(feed.sections[1].items[0].track.lyricsHint, "synced");

  // Search
  const found = await api.search({ query: "Midnight", scope: "all", limit: 10 });
  assert.equal(found.tracks.items.length, 1);
  assert.equal(found.artists.items.length, 1);
  assert.equal(found.top.type, "track");

  // Resolve media (direct + universal transcode)
  const resolved = await api.resolveMedia({ trackId: "501", quality: { maxAudioBitrateKbps: 256 } });
  assert.equal(resolved.audioStreams.length, 2);
  assert.equal(resolved.audioStreams[0].delivery, "direct");
  assert.equal(resolved.audioStreams[0].codec, "flac");
  assert.equal(resolved.audioStreams[0].lossless, true);
  assert.match(resolved.audioStreams[0].url, /\/library\/parts\/901\/1700000000\/file\.flac/);
  assert.equal(new URL(resolved.audioStreams[0].url).searchParams.get("X-Plex-Token"), "srv-tok-99");

  assert.equal(resolved.audioStreams[1].delivery, "transcoded");
  assert.equal(resolved.audioStreams[1].codec, "mp3");
  assert.equal(resolved.audioStreams[1].bitrateKbps, 256);
  const transcodeUrl = new URL(resolved.audioStreams[1].url);
  assert.equal(transcodeUrl.pathname, "/music/:/transcode/universal/start.mp3");
  assert.equal(transcodeUrl.searchParams.get("X-Plex-Token"), "srv-tok-99");
  assert.equal(transcodeUrl.searchParams.get("path"), "/library/metadata/501");

  // Resolve artwork
  const art = await api.resolveArtwork({ ref: "/library/metadata/201/thumb/1700000000", width: 500, height: 500 });
  const artUrl = new URL(art.url);
  assert.equal(artUrl.pathname, "/photo/:/transcode");
  assert.equal(artUrl.searchParams.get("width"), "500");
  assert.equal(artUrl.searchParams.get("X-Plex-Token"), "srv-tok-99");

  // Synced lyrics
  const lyr = await api.getLyrics({ trackId: "501" });
  assert.equal(lyr.lyrics.kind, "synced");
  assert.equal(lyr.lyrics.lines[0].startMs, 12500);
  assert.equal(lyr.lyrics.lines[0].text, "Neon lights on rain");

  // Playlist create + move + rate
  const created = await api.createPlaylist({ name: "Late Night", trackIds: ["501"] });
  assert.equal(created.id, "700");
  await api.updatePlaylist({
    id: "700",
    operations: [
      { op: "rename", name: "Late Night Updated" },
      { op: "move", entryId: "33", afterEntryId: "22" },
    ],
  });
  assert.ok(calls.some((c) => c.method === "PUT" && c.url.includes("/playlists/700/items/33/move?after=22")));

  const rated = await api.setStarred({ items: [{ kind: "track", id: "501" }], starred: true });
  assert.equal(rated.applied.length, 1);
  assert.ok(calls.some((c) => c.url.includes("/:/rate?") && c.url.includes("rating=10")));

  // Scrobble & timeline
  await api.scrobble({ trackId: "501", event: "played" });
  assert.ok(calls.some((c) => c.url.includes("/:/scrobble?") && c.url.includes("key=501")));

  await api.reportPlayback({
    sessionId: "sess-42",
    trackId: "501",
    event: "progress",
    positionMs: 65000,
    durationMs: 245000,
    paused: false,
    playbackInfo: { sessionId: "sess-42" },
  });
  const timelineReq = calls.find((c) => c.url.includes("/:/timeline?"));
  assert.ok(timelineReq);
  const tlParams = new URL(timelineReq.url).searchParams;
  assert.equal(tlParams.get("ratingKey"), "501");
  assert.equal(tlParams.get("state"), "playing");
  assert.equal(tlParams.get("time"), "65000");
  assert.equal(tlParams.get("duration"), "245000");
  assert.equal(tlParams.get("X-Plex-Session-Identifier"), "sess-42");
});
