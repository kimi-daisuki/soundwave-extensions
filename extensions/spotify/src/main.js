const SP_MANIFEST = {
  id: "org.soundwave.ext.spotify",
  version: "1.1.0",
  abi: "soundwave.media.v1",
  abiRevision: 1,
};

const SP_ACCOUNTS = "https://accounts.spotify.com";
const SP_API = "https://api.spotify.com/v1";
const SP_SCOPES = [
  "user-read-private",
  "user-library-read",
  "user-library-modify",
  "playlist-read-private",
  "playlist-read-collaborative",
  "playlist-modify-public",
  "playlist-modify-private",
  "user-read-recently-played",
  "user-top-read",
].join(" ");

const SP_BRIDGE_THRESHOLD = 0.90;
// Development Mode limits (Spotify Web API, February 2026).
const SP_SEARCH_LIMIT_MAX = 10;
const SP_PLAYLIST_ITEMS_LIMIT_MAX = 50;
const SP_LIBRARY_URIS_MAX = 40;
const SP_REDIRECT_HINT = "app.farees.vela:/oauth/callback";
const SP_NO_PREVIEW_MESSAGE =
  "No preview available; enable Cross-Extension Audio Bridge in Settings to play via another source.";

function spError(code, message, details = null, extra = null) {
  const msg = String(message || code).slice(0, 500);
  const err =
    typeof SoundwaveError === "function"
      ? new SoundwaveError(code, msg, details || undefined)
      : Object.assign(new Error(msg), {
          name: "SoundwaveError",
          code,
          ...(details ? { details } : {}),
        });
  if (extra?.userMessage) err.userMessage = extra.userMessage;
  if (extra?.retryAfterSec != null) err.retryAfterSec = extra.retryAfterSec;
  return err;
}

function spFail(code, message, details = null, extra = null) {
  throw spError(code, message, details, extra);
}

function spNowMs() {
  return typeof host.time?.now === "function" ? host.time.now() : Date.now();
}

function spStoreGet(key, scope = "account") {
  return host.storage.get(key, { scope });
}

function spStoreSet(key, value, scope = "account") {
  host.storage.set(key, value, { scope });
}

function spSafeKeyPart(clientId) {
  return String(clientId).replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 56);
}

function spAccessKey(clientId) {
  return `at_${spSafeKeyPart(clientId)}`;
}

function spRefreshKey(clientId) {
  return `rt_${spSafeKeyPart(clientId)}`;
}

function spResolveClientId(override = null) {
  return (
    swText(override) ||
    swText(spStoreGet("pendingClientId", "account")) ||
    swText(spStoreGet("clientId", "account")) ||
    swText(spStoreGet("defaultClientId", "extension"))
  );
}

function spExtractScheme(uri) {
  const idx = String(uri || "").indexOf(":");
  if (idx <= 0) spFail("INVALID_ARGUMENT", "Invalid redirect URI.");
  return uri.slice(0, idx);
}

function spParseBody(res, responseType) {
  if (responseType === "none" || res.status === 204) return null;
  if (responseType === "text") return res.body ?? res.text ?? "";
  if (res.json !== undefined) return res.json;
  if (res.body !== undefined && res.body !== null) {
    if (typeof res.body === "object") return res.body;
    if (typeof res.body === "string") {
      if (!res.body.trim()) return {};
      try {
        return JSON.parse(res.body);
      } catch {
        spFail("UPSTREAM_ERROR", "Spotify returned invalid JSON.", { status: res.status });
      }
    }
  }
  return {};
}

function spUpstreamMessage(res) {
  let body = res.json !== undefined ? res.json : res.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      return body.trim().slice(0, 200);
    }
  }
  const msg = body?.error?.message || body?.error_description || (typeof body?.error === "string" ? body.error : "");
  return swText(msg).slice(0, 200);
}

async function spFetchRaw(url, options = {}) {
  const method = options.method || "GET";
  const responseType = options.responseType || "json";
  const idempotent = method === "GET" || method === "HEAD";
  const delays = idempotent ? [0, 500, 1000] : [0];
  let lastStatus = 500;

  for (const delay of delays) {
    if (delay > 0 && typeof host.time?.sleep === "function") {
      await host.time.sleep(delay);
    }
    const req = {
      url,
      method,
      headers: options.headers || {},
      responseType,
      redirect: "follow",
      maxResponseBytes: options.maxResponseBytes || 8388608,
    };
    if (options.body !== undefined) req.body = options.body;

    const res = await host.http.fetch(req);
    const status = res.status ?? res.statusCode ?? 200;
    lastStatus = status;
    const upstream = status >= 400 ? spUpstreamMessage(res) : "";

    if (status >= 200 && status < 300) {
      return spParseBody(res, responseType);
    }
    if (status >= 500 && idempotent) {
      continue;
    }
    if (status === 401) {
      spFail(options.authErrorCode || "AUTH_EXPIRED", "Spotify access token expired.", { status });
    }
    if (status === 403) {
      spFail(
        "PERMISSION_DENIED",
        upstream ? `Spotify denied access: ${upstream}` : "Spotify denied access to this resource.",
        { status },
        {
          userMessage:
            "Spotify refused this request. Development-mode apps only work for the app owner (Spotify Premium) and up to 5 users added under User Management in the Spotify Developer Dashboard.",
        }
      );
    }
    if (status === 404) {
      spFail("NOT_FOUND", "The requested Spotify item was not found.", { status });
    }
    if (status === 409 || status === 412) {
      spFail("CONFLICT", "The Spotify playlist changed concurrently.", { status });
    }
    if (status === 429) {
      const retryAfter = Number(res.headers?.["retry-after"]);
      spFail(
        "RATE_LIMITED",
        "Spotify rate limited this request.",
        { status },
        { retryAfterSec: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 30 }
      );
    }
    spFail(
      status >= 500 ? "UPSTREAM_ERROR" : "INVALID_ARGUMENT",
      upstream ? `Spotify HTTP ${status}: ${upstream}` : `Spotify HTTP ${status}`,
      { status }
    );
  }
  spFail("UPSTREAM_ERROR", `Spotify server error (HTTP ${lastStatus})`, { status: lastStatus });
}

async function spAccessToken() {
  const clientId = spStoreGet("clientId", "account");
  if (!clientId) spFail("AUTH_REQUIRED", "Sign in to Spotify first.");
  const token = await host.secrets.get(spAccessKey(clientId));
  if (!token) spFail("AUTH_REQUIRED", "Missing Spotify access token.");
  return String(token);
}

async function spApi(path, options = {}) {
  const token = await spAccessToken();
  const url = swSafeUrl(SP_API, path.startsWith("/") ? `/v1${path}` : `/v1/${path}`, options.query || {});
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
    ...(options.json !== undefined ? { "Content-Type": "application/json" } : {}),
    ...(options.headers || {}),
  };
  return spFetchRaw(url, {
    method: options.method || "GET",
    headers,
    body: options.json !== undefined ? JSON.stringify(options.json) : options.body,
    responseType: options.responseType || "json",
  });
}

function spMarket() {
  // GET /v1/me no longer returns country for Development Mode apps; let Spotify use the token's country.
  return swText(spStoreGet("marketCountry", "account"), "from_token");
}

function spClampLimit(value, fallback, max) {
  return Math.max(1, Math.min(max, swNumber(value, fallback)));
}

function spChunks(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

function spArtwork(images, aspect = "square") {
  const list = Array.isArray(images) ? images : [];
  const sources = list
    .filter((img) => img?.url)
    .slice(0, 8)
    .map((img) => ({
      url: String(img.url),
      ...(img.width != null ? { width: Number(img.width) } : {}),
      ...(img.height != null ? { height: Number(img.height) } : {}),
    }));
  if (!sources.length) return undefined;
  return { sources, aspect };
}

function spMapArtistRef(raw) {
  return { id: raw?.id ? String(raw.id) : null, name: swText(raw?.name, "Unknown Artist") };
}

function spMapArtist(raw) {
  return {
    id: String(raw.id),
    name: swText(raw.name, "Unknown Artist"),
    artwork: spArtwork(raw.images, "circle"),
    sortName: swText(raw.name, "Unknown Artist"),
  };
}

function spAlbumType(rawType) {
  const t = swText(rawType).toLowerCase();
  if (["album", "single", "ep", "compilation", "live", "soundtrack"].includes(t)) return t;
  return "album";
}

function spYearFromDate(releaseDate) {
  const m = String(releaseDate || "").match(/^(\d{4})/);
  return m ? Number(m[1]) : null;
}

function spMapAlbum(raw) {
  const artists = Array.isArray(raw.artists) && raw.artists.length
    ? raw.artists.map(spMapArtistRef)
    : [{ id: null, name: "Unknown Artist" }];
  const releaseDate = swText(raw.release_date) || undefined;
  return {
    id: String(raw.id),
    title: swText(raw.name, "Untitled"),
    artists,
    type: spAlbumType(raw.album_type),
    year: spYearFromDate(releaseDate),
    releaseDate,
    genres: Array.isArray(raw.genres) ? raw.genres.map((g) => swText(g)).filter(Boolean) : [],
    trackCount: swNumber(raw.total_tracks),
    explicit: false,
    artwork: spArtwork(raw.images, "square"),
    label: swText(raw.label) || undefined,
  };
}

function spMapTrack(raw, fallbackAlbum = null) {
  const albumObj = raw.album || fallbackAlbum;
  const artists = Array.isArray(raw.artists) && raw.artists.length
    ? raw.artists.map(spMapArtistRef)
    : [{ id: null, name: "Unknown Artist" }];
  const isrc = swNormalizeIsrc(raw.external_ids?.isrc);
  const previewUrl = swText(raw.preview_url) || null;
  const releaseDate = swText(albumObj?.release_date);
  const playable = raw.is_playable !== false;

  return {
    id: String(raw.id),
    title: swText(raw.name, "Untitled"),
    artists,
    album: albumObj?.id ? { id: String(albumObj.id), title: swText(albumObj.name || albumObj.title, "") } : undefined,
    albumArtists: Array.isArray(albumObj?.artists) && albumObj.artists.length
      ? albumObj.artists.map(spMapArtistRef)
      : undefined,
    durationMs: swDurationMs(raw.duration_ms),
    trackNumber: swNumber(raw.track_number),
    discNumber: swNumber(raw.disc_number),
    year: spYearFromDate(releaseDate),
    genres: [],
    explicit: Boolean(raw.explicit),
    isrc,
    artwork: spArtwork(albumObj?.images, "square"),
    availableKinds: ["audio"],
    playable,
    unplayableReason: playable ? null : "region",
    lyricsHint: "none",
    opaque: {
      previewUrl,
      uri: raw.uri || `spotify:track:${raw.id}`,
    },
  };
}

function spMapPlaylist(raw, myUserId = null) {
  const ownerId = raw.owner?.id ? String(raw.owner.id) : "";
  const isMe = Boolean(myUserId && ownerId === myUserId);
  const trackTotal = swNumber(raw.tracks?.total ?? raw.items?.total);
  return {
    id: String(raw.id),
    name: swText(raw.name, "Untitled Playlist"),
    description: swText(raw.description) || null,
    owner: {
      id: ownerId,
      displayName: swText(raw.owner?.display_name || ownerId, "Spotify User"),
      isMe,
    },
    readonly: !(isMe || Boolean(raw.collaborative)),
    public: Boolean(raw.public),
    kind: "user",
    trackCount: trackTotal,
    artwork: spArtwork(raw.images, "square"),
    revision: swText(raw.snapshot_id) || null,
  };
}

function spPage(items, offset, total, hasNext) {
  const nextCursor = hasNext ? JSON.stringify({ offset: offset + items.length }) : null;
  return { items, nextCursor, total: swNumber(total, offset + items.length) };
}

function spAuthSpec() {
  return {
    profiles: [
      {
        id: "oauth",
        label: "Sign in with Spotify",
        description: "Authorize with your Spotify account using OAuth PKCE.",
        icon: "key",
        entryStepId: "authorize",
        steps: [
          {
            id: "authorize",
            type: "oauth_pkce",
            title: "Authorize Spotify",
            ephemeral: true,
            clientIdOverride: {
              allowed: true,
              label: "Spotify Client ID",
              help: `Create an app at developer.spotify.com/dashboard (Web API), add the redirect URI ${SP_REDIRECT_HINT}, then paste its Client ID here. The app owner needs Spotify Premium; add other listeners under User Management.`,
            },
          },
        ],
      },
    ],
    defaultProfileId: "oauth",
    allowsMultipleAccounts: true,
    sessionPolicy: { refreshable: true, refreshBeforeExpirySec: 60, refreshOnLaunch: false },
  };
}

async function spExchangeToken(formValues, authErrorCode = "AUTH_INVALID_CREDENTIALS") {
  const body = swEncodeForm(formValues);
  const res = await host.http.fetch({
    url: `${SP_ACCOUNTS}/api/token`,
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body,
    responseType: "json",
    redirect: "follow",
  });
  const status = res.status ?? res.statusCode ?? 200;
  const parsed = spParseBody(res, "json");
  if (status < 200 || status >= 300) {
    if (status === 429) {
      const retryAfter = Number(res.headers?.["retry-after"]);
      spFail(
        "RATE_LIMITED",
        "Spotify token endpoint rate limited.",
        { status },
        { retryAfterSec: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 30 }
      );
    }
    if (status === 400 || status === 401) {
      spFail(authErrorCode, swText(parsed?.error_description || parsed?.error, "Spotify token exchange failed."), {
        status,
      });
    }
    spFail(status >= 500 ? "UPSTREAM_ERROR" : "INVALID_ARGUMENT", `Spotify token HTTP ${status}`, { status });
  }
  if (!parsed?.access_token) {
    spFail("UPSTREAM_ERROR", "Spotify token response was missing access_token.");
  }
  return parsed;
}

export default {
  async manifest() {
    return SP_MANIFEST;
  },

  async getAuthSpec() {
    return spAuthSpec();
  },

  async beginOAuth({ redirectUri, codeChallenge, codeChallengeMethod = "S256", state, clientIdOverride = null } = {}) {
    const clientId = spResolveClientId(clientIdOverride);
    if (!clientId) {
      spFail("INVALID_ARGUMENT", "A Spotify Client ID is required.", { field: "clientIdOverride" });
    }
    if (!swText(redirectUri)) {
      spFail("INVALID_ARGUMENT", "Missing OAuth redirectUri.");
    }
    if (!swText(codeChallenge) || !swText(state)) {
      spFail("INVALID_ARGUMENT", "Missing PKCE codeChallenge or state.");
    }

    spStoreSet("pendingClientId", clientId, "account");
    spStoreSet("defaultClientId", clientId, "extension");

    const params = new URLSearchParams({
      client_id: clientId,
      response_type: "code",
      redirect_uri: redirectUri,
      scope: SP_SCOPES,
      code_challenge_method: codeChallengeMethod || "S256",
      code_challenge: codeChallenge,
      state,
    });

    return {
      authorizeUrl: `${SP_ACCOUNTS}/authorize?${params.toString()}`,
      callbackUrlScheme: spExtractScheme(redirectUri),
    };
  },

  async completeOAuth({ code, codeVerifier, redirectUri, clientIdOverride = null } = {}) {
    const clientId = spResolveClientId(clientIdOverride);
    if (!clientId) {
      spFail("INVALID_ARGUMENT", "A Spotify Client ID is required.", { field: "clientIdOverride" });
    }
    if (!swText(code) || !swText(codeVerifier) || !swText(redirectUri)) {
      spFail("INVALID_ARGUMENT", "Missing OAuth code, codeVerifier, or redirectUri.");
    }

    const tokenRes = await spExchangeToken({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
      client_id: clientId,
      code_verifier: codeVerifier,
    });

    const expiresInSec = Math.max(60, swNumber(tokenRes.expires_in, 3600));
    const expiresAtMs = spNowMs() + expiresInSec * 1000;
    const expiresAt = new Date(expiresAtMs).toISOString();

    spStoreSet("clientId", clientId, "account");
    spStoreSet("defaultClientId", clientId, "extension");
    spStoreSet("expiresAtMs", expiresAtMs, "account");
    await host.secrets.set(spAccessKey(clientId), String(tokenRes.access_token), { syncToWatch: true });
    if (tokenRes.refresh_token) {
      await host.secrets.set(spRefreshKey(clientId), String(tokenRes.refresh_token), { syncToWatch: true });
    }

    const me = await spApi("/me");
    if (!me?.id) spFail("UPSTREAM_ERROR", "Spotify /v1/me did not return a user ID.");
    spStoreSet("userId", String(me.id), "account");
    // country/product were removed from /v1/me for Development Mode apps (Feb 2026).
    spStoreSet("marketCountry", swText(me.country) || null, "account");
    spStoreSet("product", swText(me.product) || null, "account");

    return {
      status: "authenticated",
      account: {
        accountId: String(me.id),
        displayName: swText(me.display_name, String(me.id)),
        detail: me.product ? `Spotify (${me.product})` : "Spotify",
        avatar: spArtwork(me.images, "circle") || null,
        subscription: swText(me.product) || null,
      },
      expiresAt,
    };
  },

  async refreshSession() {
    const clientId = spStoreGet("clientId", "account");
    if (!clientId) {
      spFail("AUTH_REAUTH_REQUIRED", "Missing Spotify Client ID; please sign in again.");
    }
    const refreshToken = await host.secrets.get(spRefreshKey(clientId));
    if (!refreshToken) {
      spFail("AUTH_REAUTH_REQUIRED", "Missing Spotify refresh token; please sign in again.");
    }

    const tokenRes = await spExchangeToken(
      {
        grant_type: "refresh_token",
        refresh_token: refreshToken,
        client_id: clientId,
      },
      "AUTH_REAUTH_REQUIRED"
    );

    const expiresInSec = Math.max(60, swNumber(tokenRes.expires_in, 3600));
    const expiresAtMs = spNowMs() + expiresInSec * 1000;
    const expiresAt = new Date(expiresAtMs).toISOString();

    await host.secrets.set(spAccessKey(clientId), String(tokenRes.access_token), { syncToWatch: true });
    if (tokenRes.refresh_token) {
      await host.secrets.set(spRefreshKey(clientId), String(tokenRes.refresh_token), { syncToWatch: true });
    }
    spStoreSet("expiresAtMs", expiresAtMs, "account");

    return { status: "ok", expiresAt };
  },

  async logout() {
    const clientId = spStoreGet("clientId", "account");
    if (clientId) {
      await host.secrets.delete(spAccessKey(clientId));
      await host.secrets.delete(spRefreshKey(clientId));
    }
    return {};
  },

  async getCapabilities() {
    return {
      ttlSec: 86400,
      catalog: {
        home: true,
        browse: false,
        albums: { sorts: ["newest"], filters: [] },
        artists: { sorts: ["frequent"], albumArtistsOnly: false },
        artistInfo: false,
        songs: { sorts: ["newest", "recent", "frequent"], filters: [] },
        genres: true,
        videos: false,
      },
      playlists: {
        read: true,
        create: true,
        delete: true,
        rename: true,
        describe: true,
        setPublic: true,
        add: true,
        addAtPosition: true,
        remove: true,
        reorder: true,
        duplicates: true,
        revisions: true,
        maxEntries: 10000,
      },
      favorites: { kinds: ["track", "album"], write: true, rating: false },
      search: {
        kinds: ["track", "album", "artist", "playlist"],
        suggestions: false,
        isrc: false,
        scopedPaging: true,
      },
      discovery: { autoMix: false },
      media: {
        playbackMode: "stream",
        audio: true,
        video: false,
        hls: false,
        transcoding: false,
        downloads: false,
        lyrics: "none",
      },
      tracking: { scrobble: false, nowPlaying: false, reportPlayback: false, playQueueSync: "none" },
      bridge: { target: false },
      limits: { pageSizeMax: SP_PLAYLIST_ITEMS_LIMIT_MAX },
    };
  },

  async getHomeFeed() {
    const errors = [];
    const soft = (p) => p.catch((err) => {
      errors.push(err);
      return null;
    });
    const [recent, topTracks, savedAlbums] = await Promise.all([
      soft(spApi("/me/player/recently-played", { query: { limit: 20 } })),
      soft(spApi("/me/top/tracks", { query: { limit: 20, time_range: "short_term" } })),
      soft(spApi("/me/albums", { query: { limit: 20, market: spMarket() } })),
    ]);
    // Surface auth/permission problems instead of showing an empty home screen.
    if (errors.length === 3) throw errors[0];

    const sections = [];
    const recentItems = (recent?.items || []).map((i) => i?.track).filter((t) => t?.id);
    if (recentItems.length) {
      const seen = new Set();
      const deduped = [];
      for (const t of recentItems) {
        if (seen.has(t.id)) continue;
        seen.add(t.id);
        deduped.push(spMapTrack(t));
      }
      sections.push({
        id: "recently_played",
        title: "Recently played",
        subtitle: null,
        layout: "list",
        items: deduped.map((track) => ({ type: "track", track })),
      });
    }

    const topItems = (topTracks?.items || []).filter((t) => t?.id).map((t) => spMapTrack(t));
    if (topItems.length) {
      sections.push({
        id: "top_tracks",
        title: "Top tracks",
        subtitle: null,
        layout: "compact_grid",
        items: topItems.map((track) => ({ type: "track", track })),
      });
    }

    const albumItems = (savedAlbums?.items || []).map((i) => i?.album).filter((a) => a?.id).map(spMapAlbum);
    if (albumItems.length) {
      sections.push({
        id: "saved_albums",
        title: "Saved albums",
        subtitle: null,
        layout: "carousel",
        items: albumItems.map((album) => ({ type: "album", album })),
      });
    }

    return { sections, nextCursor: null, cache: { ttlSec: 180 } };
  },

  async getAlbums({ page = {} } = {}) {
    const offset = swPageCursor(page.cursor);
    const limit = Math.max(1, Math.min(50, swNumber(page.limit, 50)));
    const data = await spApi("/me/albums", { query: { limit, offset, market: spMarket() } });
    const items = (data?.items || []).map((row) => row?.album).filter((a) => a?.id).map(spMapAlbum);
    return spPage(items, offset, data?.total, Boolean(data?.next));
  },

  async getAlbum({ id }) {
    const raw = await spApi(`/albums/${encodeURIComponent(id)}`, { query: { market: spMarket() } });
    if (!raw?.id) spFail("NOT_FOUND", "Album not found.");
    const album = spMapAlbum(raw);
    const tracks = (raw.tracks?.items || []).filter((t) => t?.id).map((t) => spMapTrack(t, raw));
    return { album, tracks, discTitles: {}, moreByArtist: [] };
  },

  async getArtists({ page = {} } = {}) {
    const offset = swPageCursor(page.cursor);
    const limit = Math.max(1, Math.min(50, swNumber(page.limit, 50)));
    const data = await spApi("/me/top/artists", { query: { limit, offset, time_range: "medium_term" } });
    const items = (data?.items || []).filter((a) => a?.id).map(spMapArtist);
    return spPage(items, offset, data?.total, Boolean(data?.next));
  },

  async getArtist({ id }) {
    const market = spMarket();
    const albumsPath = `/artists/${encodeURIComponent(id)}/albums`;
    // album_group was removed (Feb 2026), so fetch own releases and appearances separately.
    const [rawArtist, ownRes, appearsRes] = await Promise.all([
      spApi(`/artists/${encodeURIComponent(id)}`),
      spApi(albumsPath, { query: { include_groups: "album,single", market, limit: 50 } }).catch(() => ({ items: [] })),
      spApi(albumsPath, { query: { include_groups: "appears_on", market, limit: 20 } }).catch(() => ({ items: [] })),
    ]);
    if (!rawArtist?.id) spFail("NOT_FOUND", "Artist not found.");
    const own = (ownRes?.items || []).filter((a) => a?.id);
    const appears = (appearsRes?.items || []).filter((a) => a?.id);
    // GET /artists/{id}/top-tracks was removed (Feb 2026); approximate it with a scoped track search.
    const artistName = swText(rawArtist.name).replace(/"/g, "");
    const topRes = artistName
      ? await spApi("/search", {
          query: { q: `artist:"${artistName}"`, type: "track", market, limit: SP_SEARCH_LIMIT_MAX },
        }).catch(() => null)
      : null;
    const topTracks = (topRes?.tracks?.items || [])
      .filter((t) => t?.id && (t.artists || []).some((a) => a?.id === rawArtist.id))
      .map((t) => spMapTrack(t));
    return {
      artist: spMapArtist(rawArtist),
      albums: own.filter((a) => spAlbumType(a.album_type) !== "single").map(spMapAlbum),
      singles: own.filter((a) => spAlbumType(a.album_type) === "single").map(spMapAlbum),
      appearsOn: appears.map(spMapAlbum),
      topTracks,
      videos: [],
      related: [],
      sections: [],
    };
  },

  async getSongs({ sort = "newest", page = {} } = {}) {
    const offset = swPageCursor(page.cursor);
    const limit = Math.max(1, Math.min(50, swNumber(page.limit, 50)));
    if (sort === "recent") {
      const data = await spApi("/me/player/recently-played", { query: { limit } });
      const items = (data?.items || []).map((r) => r?.track).filter((t) => t?.id).map((t) => spMapTrack(t));
      return { items, nextCursor: null, total: items.length };
    }
    if (sort === "frequent") {
      const data = await spApi("/me/top/tracks", { query: { limit, offset, time_range: "medium_term" } });
      const items = (data?.items || []).filter((t) => t?.id).map((t) => spMapTrack(t));
      return spPage(items, offset, data?.total, Boolean(data?.next));
    }
    const data = await spApi("/me/tracks", { query: { limit, offset, market: spMarket() } });
    const items = (data?.items || []).map((r) => r?.track).filter((t) => t?.id).map((t) => spMapTrack(t));
    return spPage(items, offset, data?.total, Boolean(data?.next));
  },

  async getGenres({ page = {} } = {}) {
    const offset = swPageCursor(page.cursor);
    const limit = Math.max(1, Math.min(50, swNumber(page.limit, 50)));
    const topArtists = await spApi("/me/top/artists", { query: { limit: 50, time_range: "long_term" } }).catch(() => null);
    const counts = new Map();
    for (const artist of topArtists?.items || []) {
      for (const genre of artist?.genres || []) {
        const name = swText(genre);
        if (name) counts.set(name, (counts.get(name) || 0) + 1);
      }
    }
    const names = counts.size
      ? [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name)
      : ["pop", "rock", "hip-hop", "electronic", "jazz", "classical", "indie", "ambient"];
    const all = names.map((name) => ({
      id: name,
      name: name.replace(/\b\w/g, (ch) => ch.toUpperCase()),
      artwork: null,
    }));
    const slice = all.slice(offset, offset + limit);
    return { items: slice, nextCursor: swNextCursor(offset, slice.length, all.length), total: all.length };
  },

  async getSongsByGenre({ genreId, page = {} } = {}) {
    const offset = swPageCursor(page.cursor);
    const limit = spClampLimit(page.limit, SP_SEARCH_LIMIT_MAX, SP_SEARCH_LIMIT_MAX);
    const data = await spApi("/search", {
      query: { q: `genre:"${genreId}"`, type: "track", market: spMarket(), limit, offset },
    });
    const box = data?.tracks || {};
    const items = (box.items || []).filter((t) => t?.id).map((t) => spMapTrack(t));
    return spPage(items, offset, box.total, Boolean(box.next));
  },

  async getPlaylists({ owned = "any", page = {} } = {}) {
    const offset = swPageCursor(page.cursor);
    const limit = Math.max(1, Math.min(50, swNumber(page.limit, 50)));
    const myUserId = spStoreGet("userId", "account");
    const data = await spApi("/me/playlists", { query: { limit, offset } });
    let items = (data?.items || []).filter((p) => p?.id).map((p) => spMapPlaylist(p, myUserId));
    if (owned === "mine") items = items.filter((p) => p.owner?.isMe);
    return spPage(items, offset, data?.total, Boolean(data?.next));
  },

  async getPlaylist({ id, cursor = null, limit = SP_PLAYLIST_ITEMS_LIMIT_MAX } = {}) {
    const offset = swPageCursor(cursor);
    const size = spClampLimit(limit, SP_PLAYLIST_ITEMS_LIMIT_MAX, SP_PLAYLIST_ITEMS_LIMIT_MAX);
    const myUserId = spStoreGet("userId", "account");
    const [meta, pageData] = await Promise.all([
      spApi(`/playlists/${encodeURIComponent(id)}`, { query: { market: spMarket() } }),
      // Spotify only returns items for playlists the user owns or collaborates on (Feb 2026).
      spApi(`/playlists/${encodeURIComponent(id)}/items`, {
        query: { market: spMarket(), limit: size, offset, additional_types: "track" },
      }).catch((err) => {
        if (err?.code === "PERMISSION_DENIED") return { items: [], next: null };
        throw err;
      }),
    ]);
    if (!meta?.id) spFail("NOT_FOUND", "Playlist not found.");
    const rows = Array.isArray(pageData?.items) ? pageData.items : [];
    const seenCounts = new Map();
    const entries = [];
    for (let i = 0; i < rows.length; i++) {
      const rawTrack = rows[i]?.item || rows[i]?.track;
      if (!rawTrack?.id || rows[i]?.is_local || rawTrack.is_local || (rawTrack.type && rawTrack.type !== "track")) continue;
      const count = seenCounts.get(rawTrack.id) || 0;
      seenCounts.set(rawTrack.id, count + 1);
      entries.push({
        entryId: `${rawTrack.id}#${offset + i}:${count}`,
        track: spMapTrack(rawTrack),
      });
    }
    const nextCursor = pageData?.next ? JSON.stringify({ offset: offset + rows.length }) : null;
    return { playlist: spMapPlaylist(meta, myUserId), entries, nextCursor };
  },

  async createPlaylist({ name, description = null, public: isPublic = false, trackIds = [] } = {}) {
    const myUserId = spStoreGet("userId", "account");
    const created = await spApi("/me/playlists", {
      method: "POST",
      json: {
        name,
        ...(description != null ? { description } : {}),
        public: Boolean(isPublic),
      },
    });
    if (trackIds.length && created?.id) {
      for (let i = 0; i < trackIds.length; i += 100) {
        const uris = trackIds.slice(i, i + 100).map((tid) => `spotify:track:${tid}`);
        await spApi(`/playlists/${encodeURIComponent(created.id)}/items`, {
          method: "POST",
          json: { uris },
        });
      }
    }
    return spMapPlaylist(created, myUserId);
  },

  async updatePlaylist({ id, revision = null, operations = [] } = {}) {
    let currentRevision = revision;
    const myUserId = spStoreGet("userId", "account");

    for (const op of operations) {
      if (op.op === "rename" || op.op === "describe" || op.op === "set_public") {
        const body = {};
        if (op.op === "rename") body.name = op.name;
        if (op.op === "describe") body.description = op.description ?? "";
        if (op.op === "set_public") body.public = Boolean(op.public);
        await spApi(`/playlists/${encodeURIComponent(id)}`, {
          method: "PUT",
          json: body,
          responseType: "none",
        });
      } else if (op.op === "add" && op.trackIds?.length) {
        let insertPos = op.position;
        for (let i = 0; i < op.trackIds.length; i += 100) {
          const uris = op.trackIds.slice(i, i + 100).map((tid) => `spotify:track:${tid}`);
          const payload = { uris };
          if (insertPos != null) {
            payload.position = insertPos;
            insertPos += uris.length;
          }
          const res = await spApi(`/playlists/${encodeURIComponent(id)}/items`, {
            method: "POST",
            json: payload,
          });
          if (res?.snapshot_id) currentRevision = res.snapshot_id;
        }
      } else if (op.op === "remove" && op.entries?.length) {
        const items = op.entries
          .filter((e) => e?.trackId)
          .map((e) => ({ uri: `spotify:track:${e.trackId}` }));
        for (const chunk of spChunks(items, 100)) {
          const payload = { items: chunk };
          if (currentRevision) payload.snapshot_id = currentRevision;
          const res = await spApi(`/playlists/${encodeURIComponent(id)}/items`, {
            method: "DELETE",
            json: payload,
          });
          if (res?.snapshot_id) currentRevision = res.snapshot_id;
        }
      } else if (op.op === "move") {
        const fromIndex = swNumber(op.fromIndex, 0);
        const toIndex = swNumber(op.toIndex, 0);
        const insertBefore = toIndex > fromIndex ? toIndex + 1 : toIndex;
        const payload = {
          range_start: fromIndex,
          insert_before: insertBefore,
          range_length: 1,
        };
        if (currentRevision) payload.snapshot_id = currentRevision;
        const res = await spApi(`/playlists/${encodeURIComponent(id)}/items`, {
          method: "PUT",
          json: payload,
        });
        if (res?.snapshot_id) currentRevision = res.snapshot_id;
      }
    }

    const meta = await spApi(`/playlists/${encodeURIComponent(id)}`, { query: { market: spMarket() } });
    const playlist = spMapPlaylist(meta, myUserId);
    if (currentRevision && !playlist.revision) playlist.revision = currentRevision;
    return { playlist, entries: null };
  },

  async deletePlaylist({ id }) {
    // Playlist follower endpoints were replaced by the generic library endpoint (Feb 2026).
    await spApi("/me/library", {
      method: "DELETE",
      query: { uris: `spotify:playlist:${id}` },
      responseType: "none",
    });
    return {};
  },

  async getStarred({ kinds = ["track", "album"], cursor = null, limit = 50 } = {}) {
    const offset = swPageCursor(cursor);
    const size = Math.max(1, Math.min(50, swNumber(limit, 50)));
    const market = spMarket();
    const [tracksRes, albumsRes] = await Promise.all([
      kinds.includes("track") ? spApi("/me/tracks", { query: { limit: size, offset, market } }) : null,
      kinds.includes("album") ? spApi("/me/albums", { query: { limit: size, offset, market } }) : null,
    ]);
    const tracks = (tracksRes?.items || []).map((r) => r?.track).filter((t) => t?.id).map((t) => spMapTrack(t));
    const albums = (albumsRes?.items || []).map((r) => r?.album).filter((a) => a?.id).map(spMapAlbum);
    const hasMore = Boolean(tracksRes?.next || albumsRes?.next);
    return {
      tracks,
      albums,
      artists: [],
      nextCursor: hasMore ? JSON.stringify({ offset: offset + size }) : null,
    };
  },

  async setStarred({ items = [], starred = true } = {}) {
    const method = starred ? "PUT" : "DELETE";
    // PUT/DELETE /me/tracks and /me/albums were replaced by /me/library with URIs (Feb 2026).
    const supported = items.filter((i) => i?.id && (i.kind === "track" || i.kind === "album"));
    const applied = [];
    const failed = items
      .filter((i) => !supported.includes(i))
      .map((item) => ({ ...item, error: { code: "UNSUPPORTED", message: "Only tracks and albums can be saved." } }));

    const runGroup = async (path, group) => {
      for (const chunk of spChunks(group, SP_LIBRARY_URIS_MAX)) {
        try {
          await spApi(path, {
            method,
            query: { uris: chunk.map((c) => `spotify:${c.kind}:${c.id}`).join(",") },
            responseType: "none",
          });
          applied.push(...chunk);
        } catch (err) {
          for (const item of chunk) {
            failed.push({
              ...item,
              error: { code: err?.code || "UPSTREAM_ERROR", message: err?.message || "Failed to update favorite." },
            });
          }
        }
      }
    };

    await runGroup("/me/library", supported);
    return { applied, failed };
  },

  async search({ query, scope = "all", cursor = null, limit = 10 } = {}) {
    const offset = swPageCursor(cursor);
    const myUserId = spStoreGet("userId", "account");
    const types = scope === "all" ? "track,album,artist,playlist" : scope;
    const size = spClampLimit(limit, SP_SEARCH_LIMIT_MAX, SP_SEARCH_LIMIT_MAX);
    const data = await spApi("/search", {
      query: { q: query, type: types, market: spMarket(), limit: size, offset },
    });

    const tracksBox = data?.tracks || {};
    const albumsBox = data?.albums || {};
    const artistsBox = data?.artists || {};
    const playlistsBox = data?.playlists || {};

    const tracks = (tracksBox.items || []).filter((t) => t?.id).map((t) => spMapTrack(t));
    const albums = (albumsBox.items || []).filter((a) => a?.id).map(spMapAlbum);
    const artists = (artistsBox.items || []).filter((a) => a?.id).map(spMapArtist);
    const playlists = (playlistsBox.items || []).filter((p) => p?.id).map((p) => spMapPlaylist(p, myUserId));

    const out = {
      query,
      correctedQuery: null,
      tracks: { items: tracks, nextCursor: tracksBox.next ? JSON.stringify({ offset: offset + tracks.length }) : null },
      albums: { items: albums, nextCursor: albumsBox.next ? JSON.stringify({ offset: offset + albums.length }) : null },
      artists: { items: artists, nextCursor: artistsBox.next ? JSON.stringify({ offset: offset + artists.length }) : null },
      playlists: {
        items: playlists,
        nextCursor: playlistsBox.next ? JSON.stringify({ offset: offset + playlists.length }) : null,
      },
    };
    if (tracks[0]) out.top = { type: "track", track: tracks[0] };
    else if (albums[0]) out.top = { type: "album", album: albums[0] };
    else if (artists[0]) out.top = { type: "artist", artist: artists[0] };
    return out;
  },

  async resolveMedia({ trackId, trackHint = null } = {}) {
    let fullTrack = null;
    const fetchTrack = async () => {
      if (fullTrack) return fullTrack;
      const raw = await spApi(`/tracks/${encodeURIComponent(trackId)}`, { query: { market: spMarket() } });
      if (!raw?.id) spFail("NOT_FOUND", "Track not found.");
      fullTrack = spMapTrack(raw);
      return fullTrack;
    };

    if (!trackHint || !trackHint.title || !Array.isArray(trackHint.artists) || !trackHint.artists.length) {
      await fetchTrack();
    }

    const isrc = swNormalizeIsrc(trackHint?.isrc || fullTrack?.isrc);
    const title = swText(trackHint?.title || fullTrack?.title);
    const artists = Array.isArray(trackHint?.artists) && trackHint.artists.length
      ? trackHint.artists.map((a) => (typeof a === "string" ? a : a?.name)).filter(Boolean)
      : (fullTrack?.artists || []).map((a) => a.name).filter(Boolean);
    const album = swText(trackHint?.album || fullTrack?.album?.title) || undefined;
    const durationMs = swDurationMs(trackHint?.durationMs ?? fullTrack?.durationMs);

    if (typeof host.bridge?.resolveAlternateTrack === "function" && (isrc || (title && artists.length))) {
      try {
        const bridgeRes = await host.bridge.resolveAlternateTrack({
          ...(isrc ? { isrc } : {}),
          title,
          artists,
          ...(album ? { album } : {}),
          ...(durationMs != null ? { durationMs } : {}),
          kind: "audio",
          limit: 3,
        });
        const candidates = Array.isArray(bridgeRes?.candidates) ? bridgeRes.candidates : [];
        const best = [...candidates]
          .filter((c) => c?.bridgeRef && Number(c.score) >= SP_BRIDGE_THRESHOLD)
          .sort((a, b) => Number(b.score) - Number(a.score))[0];
        if (best) {
          return {
            trackId: String(trackId),
            durationMs: durationMs ?? swDurationMs(best.durationMs),
            expiresAt: null,
            requestHeaders: {},
            audioStreams: [],
            videoStreams: [],
            hlsManifestUrl: null,
            hlsKind: null,
            preferHls: false,
            track: trackHint ? null : fullTrack,
            bridge: { bridgeRef: String(best.bridgeRef) },
          };
        }
      } catch (err) {
        if (err?.code !== "PERMISSION_DENIED" && err?.code !== "UNSUPPORTED") {
          throw err;
        }
      }
    }

    let previewUrl = swText(trackHint?.opaque?.previewUrl) || swText(fullTrack?.opaque?.previewUrl) || null;
    if (!previewUrl && !fullTrack) {
      const loaded = await fetchTrack();
      previewUrl = swText(loaded?.opaque?.previewUrl) || null;
    }

    if (previewUrl && /^https:\/\//i.test(previewUrl)) {
      return {
        trackId: String(trackId),
        durationMs: durationMs ?? 30000,
        expiresAt: null,
        requestHeaders: {},
        audioStreams: [
          {
            id: "preview-mp3",
            url: previewUrl,
            delivery: "direct",
            container: "mp3",
            codec: "mp3",
            bitrateKbps: 128,
            lossless: false,
          },
        ],
        videoStreams: [],
        hlsManifestUrl: null,
        hlsKind: null,
        preferHls: false,
        validation: { strategy: "range_probe" },
        track: trackHint ? null : fullTrack,
        bridge: null,
      };
    }

    spFail(
      "CONTENT_UNAVAILABLE",
      "Spotify track has no preview_url and no alternate audio bridge match.",
      { reason: "not_streamable" },
      { userMessage: SP_NO_PREVIEW_MESSAGE }
    );
  },
};
