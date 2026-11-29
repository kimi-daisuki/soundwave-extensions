import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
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

function createAbiHost(fetcher, { secrets = {}, storage = {}, extensionStorage = {}, bridgeResolver = null } = {}) {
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
    bridge: {
      resolveAlternateTrack: async (query) => {
        if (!bridgeResolver) {
          throw new TestSoundwaveError("PERMISSION_DENIED", "Cross-extension audio bridge is disabled.");
        }
        return bridgeResolver(query);
      },
    },
    crypto: {
      uuid: () => "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
      md5Hex: (s) => createHash("md5").update(s).digest("hex"),
      randomHex: (n) => "ef".repeat(n),
    },
    time: {
      now: () => 1764320000000,
      sleep: async () => {},
    },
  };
}

test("Spotify manifest, auth spec, and capabilities enforce bridge and no-DRM-download policy", async () => {
  const manifest = JSON.parse(await fs.readFile(path.join(root, "extensions/spotify/manifest.json"), "utf8"));
  assert.equal(manifest.abi, "soundwave.media.v1");
  assert.equal(manifest.abiRevision, 1);
  assert.equal(manifest.id, "org.soundwave.ext.spotify");
  assert.equal(manifest.watch.supported, true);
  assert.deepEqual(manifest.permissions.network.hosts, [
    "accounts.spotify.com",
    "api.spotify.com",
    "i.scdn.co",
    "*.scdn.co",
  ]);
  assert.equal(manifest.permissions.network.userHosts, false);
  assert.equal(manifest.permissions.network.allowUserApprovedCertificates, false);
  assert.equal(manifest.permissions.network.localNetwork, false);
  assert.equal(manifest.permissions.secrets, true);
  assert.equal(manifest.permissions.webAuth, null);
  assert.equal(manifest.permissions.bridge.query, true);

  const host = createAbiHost(async () => ({ status: 200, body: {} }));
  const api = await loadExtension("spotify", host);

  const spec = await api.getAuthSpec();
  assert.equal(spec.profiles.length, 1);
  assert.equal(spec.profiles[0].id, "oauth");
  assert.equal(spec.profiles[0].steps[0].type, "oauth_pkce");
  assert.equal(spec.profiles[0].steps[0].ephemeral, true);
  assert.equal(spec.profiles[0].steps[0].clientIdOverride.allowed, true);
  assert.equal(spec.sessionPolicy.refreshable, true);
  assert.equal(spec.sessionPolicy.refreshBeforeExpirySec, 60);

  const caps = await api.getCapabilities();
  assert.equal(caps.catalog.home, true);
  assert.equal(caps.catalog.genres, true);
  assert.equal(caps.playlists.read, true);
  assert.equal(caps.playlists.create, true);
  assert.equal(caps.playlists.rename, true);
  assert.equal(caps.playlists.describe, true);
  assert.equal(caps.playlists.add, true);
  assert.equal(caps.playlists.remove, true);
  assert.equal(caps.playlists.reorder, true);
  assert.deepEqual(caps.favorites.kinds, ["track", "album"]);
  assert.equal(caps.favorites.write, true);
  assert.deepEqual(caps.search.kinds, ["track", "album", "artist", "playlist"]);
  assert.equal(caps.search.isrc, false);
  assert.equal(caps.media.playbackMode, "stream");
  assert.equal(caps.media.audio, true);
  assert.equal(caps.media.video, false);
  assert.equal(caps.media.downloads, false);
});

test("Spotify PKCE OAuth uses verbatim redirectUri, enforces Client ID, and rotates refresh tokens", async () => {
  const tokenCalls = [];
  const host = createAbiHost(async (req) => {
    const url = new URL(req.url);
    if (url.hostname === "accounts.spotify.com" && url.pathname === "/api/token") {
      const form = new URLSearchParams(req.body);
      tokenCalls.push(Object.fromEntries(form.entries()));
      if (form.get("grant_type") === "authorization_code") {
        return {
          status: 200,
          body: {
            access_token: "sp-access-1",
            refresh_token: "sp-refresh-1",
            expires_in: 3600,
            token_type: "Bearer",
          },
        };
      }
      if (form.get("grant_type") === "refresh_token") {
        return {
          status: 200,
          body: {
            access_token: "sp-access-2",
            refresh_token: "sp-refresh-2-rotated",
            expires_in: 3600,
            token_type: "Bearer",
          },
        };
      }
    }
    if (url.hostname === "api.spotify.com" && url.pathname === "/v1/me") {
      assert.equal(req.headers.Authorization, "Bearer sp-access-1");
      return {
        status: 200,
        body: {
          id: "sp_user_42",
          display_name: "Alex",
          country: "US",
          product: "premium",
          images: [{ url: "https://i.scdn.co/image/avatar", width: 300, height: 300 }],
        },
      };
    }
    return { status: 404, body: {} };
  });

  const api = await loadExtension("spotify", host);

  // Missing clientId must fail with INVALID_ARGUMENT + details.field
  await assert.rejects(
    () =>
      api.beginOAuth({
        redirectUri: "custom-host-scheme:/oauth/callback",
        codeChallenge: "chal-123",
        codeChallengeMethod: "S256",
        state: "state-xyz",
        clientIdOverride: null,
      }),
    (err) => err.code === "INVALID_ARGUMENT" && err.details?.field === "clientIdOverride"
  );

  // beginOAuth with host-supplied redirectUri verbatim
  const begin = await api.beginOAuth({
    redirectUri: "custom-host-scheme:/oauth/callback",
    codeChallenge: "chal-123",
    codeChallengeMethod: "S256",
    state: "state-xyz",
    clientIdOverride: "my-spotify-client-id",
  });
  const authUrl = new URL(begin.authorizeUrl);
  assert.equal(authUrl.origin, "https://accounts.spotify.com");
  assert.equal(authUrl.pathname, "/authorize");
  assert.equal(authUrl.searchParams.get("client_id"), "my-spotify-client-id");
  assert.equal(authUrl.searchParams.get("redirect_uri"), "custom-host-scheme:/oauth/callback");
  assert.equal(authUrl.searchParams.get("code_challenge"), "chal-123");
  assert.equal(authUrl.searchParams.get("code_challenge_method"), "S256");
  assert.equal(authUrl.searchParams.get("state"), "state-xyz");
  assert.equal(begin.callbackUrlScheme, "custom-host-scheme");

  // completeOAuth exchanges code + code_verifier and fetches /v1/me
  const outcome = await api.completeOAuth({
    code: "auth-code-99",
    codeVerifier: "verifier-secret-64",
    redirectUri: "custom-host-scheme:/oauth/callback",
    clientIdOverride: "my-spotify-client-id",
  });
  assert.equal(outcome.status, "authenticated");
  assert.equal(outcome.account.accountId, "sp_user_42");
  assert.equal(outcome.account.displayName, "Alex");
  assert.ok(outcome.expiresAt);
  assert.equal(tokenCalls[0].grant_type, "authorization_code");
  assert.equal(tokenCalls[0].code_verifier, "verifier-secret-64");
  assert.equal(tokenCalls[0].redirect_uri, "custom-host-scheme:/oauth/callback");
  assert.equal(host._secrets.get("at_my-spotify-client-id"), "sp-access-1");
  assert.equal(host._secrets.get("rt_my-spotify-client-id"), "sp-refresh-1");

  // refreshSession rotates refresh token
  const refreshed = await api.refreshSession({ reason: "expiring" });
  assert.equal(refreshed.status, "ok");
  assert.ok(refreshed.expiresAt);
  assert.equal(tokenCalls[1].grant_type, "refresh_token");
  assert.equal(tokenCalls[1].refresh_token, "sp-refresh-1");
  assert.equal(host._secrets.get("at_my-spotify-client-id"), "sp-access-2");
  assert.equal(host._secrets.get("rt_my-spotify-client-id"), "sp-refresh-2-rotated");
});

test("Spotify extracts normalized ISRC, preview_url opaque, and handles playlists CRUD and reorder", async () => {
  const requests = [];
  const sampleSpotifyTrack = {
    id: "tr_sp_1",
    uri: "spotify:track:tr_sp_1",
    name: "Electric Horizon",
    duration_ms: 215000,
    explicit: true,
    track_number: 4,
    disc_number: 1,
    is_playable: true,
    external_ids: { isrc: "us-rc1-76-07839" },
    preview_url: "https://p.scdn.co/mp3-preview/abc123",
    artists: [{ id: "ar_1", name: "Synth Rider" }],
    album: {
      id: "al_1",
      name: "Future Echoes",
      release_date: "2024-06-01",
      images: [{ url: "https://i.scdn.co/image/cover640", width: 640, height: 640 }],
    },
  };

  const host = createAbiHost(
    async (req) => {
      requests.push({ method: req.method, url: req.url, body: req.body ? JSON.parse(req.body) : null });
      const url = new URL(req.url);
      if (url.pathname === "/v1/search") {
        return {
          status: 200,
          body: {
            tracks: { items: [sampleSpotifyTrack, null], total: 1, next: null },
            albums: { items: [], total: 0, next: null },
            artists: { items: [], total: 0, next: null },
            playlists: { items: [null], total: 0, next: null },
          },
        };
      }
      if (url.pathname === "/v1/me/playlists" && req.method === "POST") {
        return {
          status: 201,
          body: {
            id: "pl_9",
            name: "Synth Favorites",
            description: "Night cruising",
            public: false,
            owner: { id: "sp_user_42", display_name: "Alex" },
            snapshot_id: "snap-1",
            tracks: { total: 0 },
          },
        };
      }
      if (url.pathname === "/v1/playlists/pl_9/items" && req.method === "POST") {
        return { status: 201, body: { snapshot_id: "snap-2" } };
      }
      if (url.pathname === "/v1/playlists/pl_9/items" && req.method === "PUT") {
        return { status: 200, body: { snapshot_id: "snap-3" } };
      }
      if (url.pathname === "/v1/playlists/pl_9/items" && req.method === "DELETE") {
        return { status: 200, body: { snapshot_id: "snap-4" } };
      }
      if (url.pathname === "/v1/playlists/pl_9" && req.method === "PUT") {
        return { status: 200, body: null };
      }
      if (url.pathname === "/v1/playlists/pl_9" && req.method === "GET") {
        return {
          status: 200,
          body: {
            id: "pl_9",
            name: "Renamed Mix",
            description: "Updated desc",
            public: true,
            owner: { id: "sp_user_42", display_name: "Alex" },
            snapshot_id: "snap-4",
            tracks: { total: 2 },
          },
        };
      }
      return { status: 200, body: {} };
    },
    {
      secrets: { at_cid1: "tok-ok" },
      storage: { clientId: "cid1", userId: "sp_user_42", market: "US" },
    }
  );

  const api = await loadExtension("spotify", host);
  const found = await api.search({ query: "Electric Horizon", scope: "all", limit: 10 });
  assert.equal(found.tracks.items.length, 1);
  assert.equal(found.tracks.items[0].isrc, "USRC17607839");
  assert.equal(found.tracks.items[0].opaque.previewUrl, "https://p.scdn.co/mp3-preview/abc123");
  assert.equal(found.playlists.items.length, 0);

  const created = await api.createPlaylist({
    name: "Synth Favorites",
    description: "Night cruising",
    public: false,
    trackIds: ["tr_sp_1"],
  });
  assert.equal(created.id, "pl_9");

  const updated = await api.updatePlaylist({
    id: "pl_9",
    revision: "snap-2",
    operations: [
      { op: "rename", name: "Renamed Mix" },
      { op: "describe", description: "Updated desc" },
      { op: "add", trackIds: ["tr_sp_2"], position: 0 },
      { op: "move", fromIndex: 0, toIndex: 2, entryId: "tr_sp_2#0:0" },
      { op: "move", fromIndex: 2, toIndex: 0, entryId: "tr_sp_2#2:0" },
      { op: "remove", entries: [{ entryId: "tr_sp_1#1:0", trackId: "tr_sp_1", position: 1 }] },
    ],
  });
  assert.equal(updated.playlist.name, "Renamed Mix");
  assert.equal(updated.playlist.revision, "snap-4");

  const putMoves = requests.filter((r) => r.method === "PUT" && r.url.endsWith("/playlists/pl_9/items"));
  assert.equal(putMoves.length, 2);
  // Moving forward 0 -> 2 uses insert_before: 3
  assert.equal(putMoves[0].body.range_start, 0);
  assert.equal(putMoves[0].body.insert_before, 3);
  // Moving backward 2 -> 0 uses insert_before: 0
  assert.equal(putMoves[1].body.range_start, 2);
  assert.equal(putMoves[1].body.insert_before, 0);

  const del = requests.find((r) => r.method === "DELETE" && r.url.endsWith("/playlists/pl_9/items"));
  assert.deepEqual(del.body.items, [{ uri: "spotify:track:tr_sp_1" }]);
  assert.equal(del.body.tracks, undefined);
  assert.ok(!requests.some((r) => r.url.includes("/tracks")), "legacy /tracks playlist endpoints must not be used");
});

test("Spotify resolveMedia returns bridgeRef when cross-extension bridge finds match >= 0.90", async () => {
  let receivedQuery = null;
  const host = createAbiHost(
    async () => {
      throw new Error("Should not hit Spotify API when trackHint has metadata and bridge succeeds");
    },
    {
      secrets: { at_cid1: "tok-ok" },
      storage: { clientId: "cid1", userId: "sp_user_42", market: "US" },
      bridgeResolver: async (q) => {
        receivedQuery = q;
        return {
          candidates: [
            {
              bridgeRef: "br_low",
              score: 0.72,
              matchedBy: "metadata",
              title: "Electric Horizon",
              artists: ["Synth Rider"],
              sourceLabel: "Library B",
            },
            {
              bridgeRef: "br_exact_isrc_999",
              score: 1.0,
              matchedBy: "isrc",
              title: "Electric Horizon",
              artists: ["Synth Rider"],
              durationMs: 215000,
              sourceLabel: "Plex Home",
            },
          ],
        };
      },
    }
  );

  const api = await loadExtension("spotify", host);
  const res = await api.resolveMedia({
    trackId: "tr_sp_1",
    trackHint: {
      id: "tr_sp_1",
      title: "Electric Horizon",
      artists: ["Synth Rider"],
      album: "Future Echoes",
      durationMs: 215000,
      isrc: "USRC17607839",
      opaque: { previewUrl: "https://p.scdn.co/mp3-preview/abc123" },
    },
  });

  assert.equal(receivedQuery.isrc, "USRC17607839");
  assert.equal(receivedQuery.title, "Electric Horizon");
  assert.equal(receivedQuery.limit, 3);
  assert.deepEqual(res.bridge, { bridgeRef: "br_exact_isrc_999" });
  assert.deepEqual(res.audioStreams, []);
});

test("Spotify resolveMedia falls back cleanly to 30s preview_url and CONTENT_UNAVAILABLE", async () => {
  // Case 1: bridge disabled (PERMISSION_DENIED) -> falls back to preview_url from /v1/tracks/{id}
  const hostPreview = createAbiHost(
    async (req) => {
      if (req.url.includes("/v1/tracks/tr_prev")) {
        return {
          status: 200,
          body: {
            id: "tr_prev",
            name: "Preview Track",
            duration_ms: 180000,
            artists: [{ id: "a1", name: "Artist One" }],
            preview_url: "https://p.scdn.co/mp3-preview/preview-only-track",
            external_ids: { isrc: "USABC2400002" },
          },
        };
      }
      return { status: 404, body: {} };
    },
    {
      secrets: { at_cid1: "tok-ok" },
      storage: { clientId: "cid1", userId: "sp_user_42", market: "US" },
      bridgeResolver: null, // throws PERMISSION_DENIED
    }
  );

  const apiPreview = await loadExtension("spotify", hostPreview);
  const res = await apiPreview.resolveMedia({ trackId: "tr_prev" });
  assert.equal(res.bridge, null);
  assert.equal(res.audioStreams.length, 1);
  assert.equal(res.audioStreams[0].id, "preview-mp3");
  assert.equal(res.audioStreams[0].url, "https://p.scdn.co/mp3-preview/preview-only-track");
  assert.equal(res.audioStreams[0].delivery, "direct");
  assert.equal(res.audioStreams[0].container, "mp3");
  assert.equal(res.audioStreams[0].codec, "mp3");
  assert.equal(res.audioStreams[0].bitrateKbps, 128);
  assert.equal(res.validation.strategy, "range_probe");
  assert.equal(res.track.id, "tr_prev");

  // Case 2: bridge returns only below-threshold match (< 0.90) AND preview_url is null -> CONTENT_UNAVAILABLE
  const hostUnavailable = createAbiHost(
    async () => ({
      status: 200,
      body: {
        id: "tr_none",
        name: "Unavailable Track",
        duration_ms: 200000,
        artists: [{ id: "a2", name: "Artist Two" }],
        preview_url: null,
        external_ids: {},
      },
    }),
    {
      secrets: { at_cid1: "tok-ok" },
      storage: { clientId: "cid1", userId: "sp_user_42", market: "US" },
      bridgeResolver: async () => ({
        candidates: [{ bridgeRef: "br_weak", score: 0.87, matchedBy: "metadata", title: "Other", artists: ["X"], sourceLabel: "Local" }],
      }),
    }
  );

  const apiUnavailable = await loadExtension("spotify", hostUnavailable);
  await assert.rejects(
    () => apiUnavailable.resolveMedia({ trackId: "tr_none" }),
    (err) =>
      err.code === "CONTENT_UNAVAILABLE" &&
      typeof err.userMessage === "string" &&
      err.userMessage.includes("Cross-Extension Audio Bridge")
  );
});

test("Spotify follows February 2026 Development Mode API rules", async () => {
  const requests = [];
  const host = createAbiHost(
    async (req) => {
      requests.push({ method: req.method, url: new URL(req.url), body: req.body ? JSON.parse(req.body) : null });
      const url = new URL(req.url);
      if (url.pathname === "/v1/search") {
        assert.ok(Number(url.searchParams.get("limit")) <= 10, "search limit must be <= 10");
        return { status: 200, body: { tracks: { items: [], next: null, total: 0 } } };
      }
      if (url.pathname === "/v1/me/library") return { status: 200, body: "" };
      if (url.pathname === "/v1/playlists/not_mine") {
        return { status: 200, body: { id: "not_mine", name: "Editorial", owner: { id: "spotify" }, public: true } };
      }
      if (url.pathname === "/v1/playlists/not_mine/items") {
        return { status: 403, body: { error: { status: 403, message: "Forbidden" } } };
      }
      if (url.pathname === "/v1/artists/ar_1") return { status: 200, body: { id: "ar_1", name: "Synth Rider" } };
      if (url.pathname === "/v1/artists/ar_1/albums") return { status: 200, body: { items: [] } };
      return { status: 404, body: {} };
    },
    { secrets: { at_cid1: "tok-ok" }, storage: { clientId: "cid1", userId: "sp_user_42" } }
  );
  const api = await loadExtension("spotify", host);

  await api.search({ query: "x", scope: "track", limit: 50 });
  await api.getSongsByGenre({ genreId: "pop", page: { limit: 50 } });
  assert.equal(requests[0].url.searchParams.get("market"), "from_token");

  const fav = await api.setStarred({
    items: [
      { kind: "track", id: "t1" },
      { kind: "album", id: "a1" },
    ],
    starred: true,
  });
  assert.equal(fav.applied.length, 2);
  const lib = requests.find((r) => r.url.pathname === "/v1/me/library" && r.method === "PUT");
  assert.equal(lib.url.searchParams.get("uris"), "spotify:track:t1,spotify:album:a1");

  await api.deletePlaylist({ id: "pl_1" });
  const unfollow = requests.find((r) => r.url.pathname === "/v1/me/library" && r.method === "DELETE");
  assert.equal(unfollow.url.searchParams.get("uris"), "spotify:playlist:pl_1");

  const pl = await api.getPlaylist({ id: "not_mine" });
  assert.equal(pl.playlist.name, "Editorial");
  assert.deepEqual(pl.entries, []);

  await api.getArtist({ id: "ar_1" });
  assert.ok(!requests.some((r) => r.url.pathname.includes("top-tracks")));
  assert.ok(!requests.some((r) => /\/v1\/me\/(tracks|albums)$/.test(r.url.pathname) && r.method !== "GET"));
});

test("Spotify home feed surfaces permission errors with Spotify's message", async () => {
  const host = createAbiHost(
    async () => ({ status: 403, body: { error: { status: 403, message: "Check settings on developer.spotify.com/dashboard, the user may not be registered." } } }),
    { secrets: { at_cid1: "tok-ok" }, storage: { clientId: "cid1", userId: "u" } }
  );
  const api = await loadExtension("spotify", host);
  await assert.rejects(
    () => api.getHomeFeed(),
    (err) => err.code === "PERMISSION_DENIED" && err.message.includes("may not be registered") && /User Management/.test(err.userMessage)
  );
});
