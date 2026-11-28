const PX_MANIFEST = {
  id: "org.soundwave.ext.plex",
  version: "1.0.0",
  abi: "soundwave.media.v1",
  abiRevision: 1,
};

const PX_PRODUCT = "SoundWave";
const PX_PLATFORM = "iOS";
const PX_VERSION = "1.0.0";
const PX_AUTH_BASE = "https://plex.tv";

function pxError(code, message, details = null, extra = null) {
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

function pxFail(code, message, details = null, extra = null) {
  throw pxError(code, message, details, extra);
}

function pxStoreGet(key, scope = "account") {
  return host.storage.get(key, { scope });
}

function pxStoreSet(key, value, scope = "account") {
  host.storage.set(key, value, { scope });
}

async function pxSecretGet(key) {
  return await host.secrets.get(key);
}

async function pxSecretSet(key, value, syncToWatch = true) {
  await host.secrets.set(key, String(value), { syncToWatch });
}

async function pxSecretDelete(key) {
  await host.secrets.delete(key);
}

function pxClientId() {
  let id = pxStoreGet("clientId", "extension");
  if (!id) {
    id = typeof host.crypto?.uuid === "function" ? host.crypto.uuid() : host.crypto.randomHex(16);
    pxStoreSet("clientId", id, "extension");
  }
  return String(id);
}

function pxHeaders(token = null, extra = {}) {
  const headers = {
    Accept: "application/json",
    "X-Plex-Client-Identifier": pxClientId(),
    "X-Plex-Product": PX_PRODUCT,
    "X-Plex-Version": PX_VERSION,
    "X-Plex-Platform": PX_PLATFORM,
    "X-Plex-Device": PX_PRODUCT,
    ...extra,
  };
  if (token) headers["X-Plex-Token"] = token;
  return headers;
}

function pxParseBody(res, responseType) {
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
        pxFail("UPSTREAM_ERROR", "Plex returned invalid JSON.", { status: res.status });
      }
    }
  }
  return {};
}

async function pxFetch(url, options = {}) {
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
    if (options.allowPin) req.tls = { allowUserApprovedPin: true };

    const res = await host.http.fetch(req);
    const status = res.status ?? res.statusCode ?? 200;
    lastStatus = status;

    if (status >= 200 && status < 300) {
      return pxParseBody(res, responseType);
    }
    if (status >= 500 && idempotent) {
      continue;
    }
    if (status === 401) {
      pxFail(
        options.authErrorCode || "AUTH_REQUIRED",
        "Plex authentication failed or token expired.",
        options.authField ? { status, field: options.authField } : { status }
      );
    }
    if (status === 403) {
      pxFail("PERMISSION_DENIED", "Plex denied access to this resource.", { status });
    }
    if (status === 404) {
      pxFail("NOT_FOUND", "The requested Plex item was not found.", { status });
    }
    if (status === 409 || status === 412) {
      pxFail("CONFLICT", "The Plex resource changed concurrently.", { status });
    }
    if (status === 429) {
      const retryAfter = Number(res.headers?.["retry-after"]);
      pxFail(
        "RATE_LIMITED",
        "Plex rate limited this request.",
        { status },
        { retryAfterSec: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 30 }
      );
    }
    pxFail(status >= 500 ? "UPSTREAM_ERROR" : "INVALID_ARGUMENT", `Plex HTTP ${status}`, { status });
  }
  pxFail("UPSTREAM_ERROR", `Plex server error (HTTP ${lastStatus})`, { status: lastStatus });
}

async function pxServerConfig() {
  const serverUrl = pxStoreGet("serverUrl");
  const token = await pxSecretGet("accessToken");
  if (!serverUrl || !token) {
    pxFail("AUTH_REQUIRED", "Sign in to Plex first.");
  }
  return {
    serverUrl: String(serverUrl).replace(/\/$/, ""),
    token: String(token),
    sectionKey: pxStoreGet("sectionKey") ? String(pxStoreGet("sectionKey")) : null,
    machineIdentifier: pxStoreGet("machineIdentifier") ? String(pxStoreGet("machineIdentifier")) : null,
  };
}

async function pxRequest(path, options = {}) {
  const cfg = await pxServerConfig();
  const url = swSafeUrl(cfg.serverUrl, path, options.query || {});
  const headers = pxHeaders(cfg.token, options.headers || {});
  return pxFetch(url, {
    method: options.method || "GET",
    headers,
    body: options.body,
    responseType: options.responseType || "json",
    allowPin: true,
  });
}

function pxContainer(data) {
  return data?.MediaContainer || data || {};
}

function pxList(container, key) {
  const val = container?.[key];
  return Array.isArray(val) ? val : val ? [val] : [];
}

function pxArtwork(thumbPath, aspect = "square") {
  const ref = swText(thumbPath);
  if (!ref) return undefined;
  return { ref, aspect };
}

function pxNormalizeCodec(rawCodec, fallback = "mp3") {
  const c = swText(rawCodec).toLowerCase();
  const map = {
    mp3: "mp3",
    aac: "aac",
    he_aac: "he_aac",
    alac: "alac",
    flac: "flac",
    opus: "opus",
    vorbis: "vorbis",
    pcm: "pcm",
    pcm_s16le: "pcm",
    pcm_s24le: "pcm",
    ac3: "ac3",
    eac3: "eac3",
  };
  return map[c] || fallback;
}

function pxNormalizeContainer(rawContainer, codec = "mp3") {
  const c = swText(rawContainer).toLowerCase();
  const map = {
    mp3: "mp3",
    mp4: "mp4",
    m4a: "m4a",
    mov: "mov",
    flac: "flac",
    wav: "wav",
    aiff: "aiff",
    caf: "caf",
    adts: "adts",
    webm: "webm",
    ogg: "ogg",
    mkv: "mkv",
  };
  if (map[c]) return map[c];
  if (codec === "aac" || codec === "alac") return "m4a";
  if (codec === "flac") return "flac";
  if (codec === "opus" || codec === "vorbis") return "ogg";
  if (codec === "pcm") return "wav";
  return "mp3";
}

function pxExtractReplayGain(streams) {
  const audio = streams.find((s) => Number(s.streamType) === 2) || streams[0];
  if (!audio) return undefined;
  const rg = {};
  if (audio.gain != null && Number.isFinite(Number(audio.gain))) rg.trackGainDb = Number(audio.gain);
  if (audio.peak != null && Number.isFinite(Number(audio.peak))) rg.trackPeak = Number(audio.peak);
  if (audio.albumGain != null && Number.isFinite(Number(audio.albumGain))) rg.albumGainDb = Number(audio.albumGain);
  if (audio.albumPeak != null && Number.isFinite(Number(audio.albumPeak))) rg.albumPeak = Number(audio.albumPeak);
  return Object.keys(rg).length ? rg : undefined;
}

function pxFindLyricStream(raw) {
  const media = Array.isArray(raw?.Media) ? raw.Media : [];
  for (const m of media) {
    const parts = Array.isArray(m?.Part) ? m.Part : [];
    for (const p of parts) {
      const streams = Array.isArray(p?.Stream) ? p.Stream : [];
      const lrc = streams.find((s) => Number(s.streamType) === 4 && swText(s.codec).toLowerCase() === "lrc" && s.key);
      if (lrc) return lrc;
      const txt = streams.find((s) => Number(s.streamType) === 4 && s.key);
      if (txt) return txt;
    }
  }
  return null;
}

function pxMapTrack(raw) {
  const media = raw?.Media?.[0] || null;
  const part = media?.Part?.[0] || null;
  const streams = Array.isArray(part?.Stream) ? part.Stream : [];
  const lyricStream = pxFindLyricStream(raw);
  const artistName = swText(raw.originalTitle || raw.grandparentTitle, "Unknown Artist");
  const artistId = raw.originalTitle && raw.originalTitle !== raw.grandparentTitle
    ? null
    : raw.grandparentRatingKey
      ? String(raw.grandparentRatingKey)
      : null;
  const rating10 = swNumber(raw.userRating);
  const userRating = rating10 != null && rating10 > 0 ? Math.max(1, Math.min(5, Math.round(rating10 / 2))) : null;
  const genres = pxList(raw, "Genre").map((g) => swText(g.tag || g)).filter(Boolean);
  const replayGain = pxExtractReplayGain(streams);
  const lyricCodec = swText(lyricStream?.codec).toLowerCase();
  const lyricsHint = lyricStream ? (lyricCodec === "lrc" ? "synced" : "plain") : "unknown";

  return {
    id: String(raw.ratingKey),
    title: swText(raw.title, "Untitled"),
    artists: [{ id: artistId, name: artistName }],
    album: raw.parentRatingKey
      ? { id: String(raw.parentRatingKey), title: swText(raw.parentTitle, "") }
      : undefined,
    albumArtists: raw.grandparentTitle
      ? [{ id: raw.grandparentRatingKey ? String(raw.grandparentRatingKey) : null, name: swText(raw.grandparentTitle) }]
      : undefined,
    durationMs: swDurationMs(raw.duration),
    trackNumber: swNumber(raw.index),
    discNumber: swNumber(raw.parentIndex),
    year: swNumber(raw.year ?? raw.parentYear),
    genres,
    explicit: false,
    artwork: pxArtwork(raw.thumb || raw.parentThumb || raw.grandparentThumb, "square"),
    availableKinds: ["audio"],
    playable: true,
    starred: rating10 != null && rating10 >= 8,
    userRating,
    playCount: swNumber(raw.viewCount),
    replayGain,
    lyricsHint,
    opaque: {
      partKey: part?.key || null,
      partId: part?.id != null ? String(part.id) : null,
      codec: media?.audioCodec || null,
      container: media?.container || null,
      bitrate: swNumber(media?.bitrate),
      channels: swNumber(media?.audioChannels),
      size: swNumber(part?.size),
      lyricStreamKey: lyricStream?.key || null,
      lyricFormat: lyricCodec || null,
    },
  };
}

function pxMapAlbum(raw) {
  const rating10 = swNumber(raw.userRating);
  const userRating = rating10 != null && rating10 > 0 ? Math.max(1, Math.min(5, Math.round(rating10 / 2))) : null;
  const genres = pxList(raw, "Genre").map((g) => swText(g.tag || g)).filter(Boolean);
  return {
    id: String(raw.ratingKey),
    title: swText(raw.title, "Untitled"),
    artists: [
      {
        id: raw.parentRatingKey ? String(raw.parentRatingKey) : null,
        name: swText(raw.parentTitle, "Unknown Artist"),
      },
    ],
    type: "album",
    year: swNumber(raw.year),
    releaseDate: swText(raw.originallyAvailableAt) || (raw.year ? String(raw.year) : undefined),
    genres,
    trackCount: swNumber(raw.leafCount),
    durationMs: swDurationMs(raw.duration),
    explicit: false,
    artwork: pxArtwork(raw.thumb || raw.art, "square"),
    starred: rating10 != null && rating10 >= 8,
    userRating,
    label: swText(raw.studio) || undefined,
    playCount: swNumber(raw.viewCount),
  };
}

function pxMapArtist(raw) {
  const rating10 = swNumber(raw.userRating);
  return {
    id: String(raw.ratingKey),
    name: swText(raw.title, "Unknown Artist"),
    artwork: pxArtwork(raw.thumb || raw.art, "circle"),
    albumCount: swNumber(raw.childCount),
    starred: rating10 != null && rating10 >= 8,
    sortName: swText(raw.titleSort || raw.title),
  };
}

function pxMapPlaylist(raw) {
  const smart = Boolean(raw.smart);
  return {
    id: String(raw.ratingKey),
    name: swText(raw.title, "Untitled Playlist"),
    description: swText(raw.summary) || null,
    readonly: smart,
    public: false,
    kind: smart ? "smart" : "user",
    trackCount: swNumber(raw.leafCount),
    durationMs: swDurationMs(raw.duration),
    artwork: pxArtwork(raw.composite || raw.thumb, "square"),
    updatedAt: raw.updatedAt ? new Date(Number(raw.updatedAt) * 1000).toISOString() : undefined,
    createdAt: raw.addedAt ? new Date(Number(raw.addedAt) * 1000).toISOString() : undefined,
  };
}

function pxSectionQuery(offset, limit, extra = {}) {
  return {
    "X-Plex-Container-Start": offset,
    "X-Plex-Container-Size": limit,
    ...extra,
  };
}

function pxPage(items, offset, container) {
  const total = swNumber(container.totalSize, offset + items.length);
  const nextCursor = offset + items.length < total ? JSON.stringify({ offset: offset + items.length }) : null;
  return { items, nextCursor, total };
}

function pxAlbumSortParam(sort) {
  const map = {
    newest: "addedAt:desc",
    recent: "lastViewedAt:desc",
    frequent: "viewCount:desc",
    random: "random",
    alphabetical: "titleSort:asc",
    alphabetical_artist: "artist.titleSort:asc",
    year: "year:desc",
    rating: "userRating:desc",
  };
  return map[sort] || "titleSort:asc";
}

function pxTrackSortParam(sort) {
  const map = {
    newest: "addedAt:desc",
    recent: "lastViewedAt:desc",
    frequent: "viewCount:desc",
    random: "random",
    alphabetical: "titleSort:asc",
    rating: "userRating:desc",
  };
  return map[sort] || "titleSort:asc";
}

async function pxEnsureMachineId(cfg) {
  if (cfg.machineIdentifier) return cfg.machineIdentifier;
  const root = await pxRequest("/");
  const id = swText(pxContainer(root).machineIdentifier);
  if (id) pxStoreSet("machineIdentifier", id);
  return id;
}

function pxItemUri(machineId, trackIds) {
  const keys = trackIds.map((id) => encodeURIComponent(String(id))).join(",");
  return `server://${machineId}/com.plexapp.plugins.library/library/metadata/${keys}`;
}

async function pxFetchMusicSections(serverUrl, token) {
  const data = await pxFetch(swSafeUrl(serverUrl, "/library/sections"), {
    headers: pxHeaders(token),
    allowPin: true,
    authErrorCode: "AUTH_INVALID_CREDENTIALS",
    authField: "token",
  });
  const dirs = pxList(pxContainer(data), "Directory");
  return dirs.filter((d) => swText(d.type).toLowerCase() === "artist");
}

function pxOrderConnections(connections) {
  const rank = (c) => {
    if (c.kind === "local" && c.secure) return 0;
    if (c.kind === "remote" && c.secure) return 1;
    if (c.kind === "relay") return 2;
    return 3;
  };
  return [...connections].sort((a, b) => rank(a) - rank(b));
}

function pxAuthSpec() {
  return {
    profiles: [
      {
        id: "pin",
        label: "Sign in with Plex",
        description: "Link with your Plex account using a code, then pick your server and music library.",
        icon: "code",
        entryStepId: "code",
        steps: [
          { id: "code", type: "device_code", title: "Sign in to Plex" },
          {
            id: "server",
            type: "server_picker",
            title: "Choose a Plex server",
            mode: "server",
            allowSkip: false,
            probePath: "/identity",
          },
          {
            id: "library",
            type: "server_picker",
            title: "Choose a music library",
            mode: "scope",
            allowSkip: false,
          },
        ],
      },
      {
        id: "token",
        label: "Direct server & token",
        description: "Connect directly to a Plex Media Server with its URL and X-Plex-Token.",
        icon: "server",
        entryStepId: "credentials",
        steps: [
          {
            id: "credentials",
            type: "form",
            title: "Connect to Plex server",
            submitLabel: "Continue",
            fields: [
              {
                id: "serverUrl",
                type: "server_url",
                label: "Server address",
                placeholder: "https://plex.example.net:32400",
                required: true,
              },
              {
                id: "token",
                type: "secure",
                label: "Plex token",
                placeholder: "X-Plex-Token",
                required: true,
                contentType: "password",
              },
            ],
          },
          {
            id: "library",
            type: "server_picker",
            title: "Choose a music library",
            mode: "scope",
            allowSkip: false,
          },
        ],
      },
    ],
    defaultProfileId: "pin",
    allowsMultipleAccounts: true,
    sessionPolicy: { refreshable: false, refreshBeforeExpirySec: 60, refreshOnLaunch: false },
  };
}

export default {
  async manifest() {
    return PX_MANIFEST;
  },

  async getAuthSpec() {
    return pxAuthSpec();
  },

  async beginDeviceAuth() {
    const clientId = pxClientId();
    const pin = await pxFetch(swSafeUrl(PX_AUTH_BASE, "/api/v2/pins", { strong: "true" }), {
      method: "POST",
      headers: pxHeaders(null),
    });
    if (!pin?.id || !pin?.code) {
      pxFail("UPSTREAM_ERROR", "Plex did not return a valid PIN.");
    }
    const handle = String(pin.id);
    const code = String(pin.code);
    pxStoreSet(`pin_${handle}`, { id: handle, code, clientId });
    const verificationUri = "https://app.plex.tv/auth";
    const verificationUriComplete =
      `https://app.plex.tv/auth#?clientID=${encodeURIComponent(clientId)}` +
      `&code=${encodeURIComponent(code)}` +
      `&context%5Bdevice%5D%5Bproduct%5D=${encodeURIComponent(PX_PRODUCT)}`;
    const expiresInSec = Math.min(1800, Math.max(60, swNumber(pin.expiresIn, 900)));
    return {
      deviceHandle: handle,
      userCode: code,
      verificationUri,
      verificationUriComplete,
      intervalSec: 2,
      expiresInSec,
    };
  },

  async pollDeviceAuth({ deviceHandle }) {
    const handle = swText(deviceHandle);
    if (!handle) pxFail("INVALID_ARGUMENT", "Missing device handle.");
    const saved = pxStoreGet(`pin_${handle}`);
    const query = saved?.code ? { code: saved.code } : {};
    let pin;
    try {
      pin = await pxFetch(swSafeUrl(PX_AUTH_BASE, `/api/v2/pins/${encodeURIComponent(handle)}`, query), {
        headers: pxHeaders(null),
      });
    } catch (e) {
      if (e?.code === "NOT_FOUND") return { status: "expired" };
      throw e;
    }
    const authToken = swText(pin?.authToken);
    if (!authToken) {
      return { status: "pending" };
    }
    await pxSecretSet("accountToken", authToken, true);

    try {
      const user = await pxFetch(swSafeUrl(PX_AUTH_BASE, "/api/v2/user"), {
        headers: pxHeaders(authToken),
      });
      const displayName = swText(user?.title || user?.username || user?.email);
      if (displayName) pxStoreSet("userDisplayName", displayName);
    } catch {
      // Optional display name enrichment.
    }

    const resources = await pxFetch(
      swSafeUrl(PX_AUTH_BASE, "/api/v2/resources", { includeHttps: "1", includeRelay: "1" }),
      { headers: pxHeaders(authToken) }
    );
    const servers = (Array.isArray(resources) ? resources : []).filter((r) =>
      String(r?.provides || "")
        .split(",")
        .map((p) => p.trim().toLowerCase())
        .includes("server")
    );
    if (!servers.length) {
      pxFail("NOT_FOUND", "No Plex Media Servers were found for this account.");
    }

    const discovered = {};
    const options = servers.map((srv) => {
      const id = String(srv.clientIdentifier);
      const connections = (Array.isArray(srv.connections) ? srv.connections : [])
        .filter((c) => c?.uri)
        .map((c) => ({
          uri: String(c.uri).replace(/\/$/, ""),
          kind: c.relay ? "relay" : c.local ? "local" : "remote",
          secure:
            String(c.protocol || "").toLowerCase() === "https" ||
            String(c.uri || "").toLowerCase().startsWith("https://"),
        }));
      discovered[id] = {
        id,
        name: swText(srv.name, "Plex Server"),
        accessToken: swText(srv.accessToken) || null,
        connections,
      };
      return {
        id,
        label: swText(srv.name, "Plex Server"),
        detail: swText(srv.productVersion || srv.platform) || null,
        badges: srv.owned === false ? ["Shared"] : ["Owned"],
        connections,
      };
    });

    pxStoreSet("discoveredServers", discovered);
    return {
      status: "next_step",
      stepId: "server",
      prefill: {},
      options,
      message: null,
    };
  },

  async authenticate({ values = {} }) {
    const serverUrl = swText(values.serverUrl).replace(/\/$/, "");
    const token = swText(values.token);
    if (!serverUrl || !/^https?:\/\//i.test(serverUrl)) {
      pxFail("INVALID_ARGUMENT", "Enter a valid Plex server address.", { field: "serverUrl" });
    }
    if (!token) {
      pxFail("INVALID_ARGUMENT", "Enter a valid Plex token.", { field: "token" });
    }
    const rootData = await pxFetch(swSafeUrl(serverUrl, "/"), {
      headers: pxHeaders(token),
      allowPin: true,
      authErrorCode: "AUTH_INVALID_CREDENTIALS",
      authField: "token",
    });
    const root = pxContainer(rootData);
    const machineId = swText(root.machineIdentifier) || new URL(serverUrl).host;
    const serverName = swText(root.friendlyName, new URL(serverUrl).host);

    pxStoreSet("serverUrl", serverUrl);
    pxStoreSet("machineIdentifier", machineId);
    pxStoreSet("serverName", serverName);
    await pxSecretSet("accessToken", token, true);

    const sections = await pxFetchMusicSections(serverUrl, token);
    if (!sections.length) {
      pxFail("NOT_FOUND", "No music libraries were found on this Plex server.");
    }
    const sectionMap = {};
    const options = sections.map((sec) => {
      const id = String(sec.key);
      const label = swText(sec.title, "Music");
      sectionMap[id] = label;
      return { id, label, detail: swText(sec.uuid) || null, badges: [], connections: [] };
    });
    pxStoreSet("discoveredSections", sectionMap);
    return {
      status: "next_step",
      stepId: "library",
      prefill: {},
      options,
      message: null,
    };
  },

  async selectScope({ stepId = "library", optionId, connectionUri = null }) {
    const chosenId = swText(optionId);
    if (!chosenId) {
      pxFail("INVALID_ARGUMENT", "Select an option to continue.");
    }

    if (stepId === "server") {
      const discovered = pxStoreGet("discoveredServers") || {};
      const srv = discovered[chosenId];
      if (!srv) {
        pxFail("NOT_FOUND", "Selected Plex server was not found.");
      }
      const ordered = pxOrderConnections(srv.connections || []);
      const serverUrl = swText(connectionUri).replace(/\/$/, "") || ordered[0]?.uri;
      if (!serverUrl) {
        pxFail("INVALID_ARGUMENT", "No reachable connection URI is available for this server.");
      }
      const token = srv.accessToken || (await pxSecretGet("accountToken"));
      if (!token) {
        pxFail("AUTH_REQUIRED", "Missing Plex account token.");
      }

      pxStoreSet("serverUrl", serverUrl);
      pxStoreSet("machineIdentifier", srv.id);
      pxStoreSet("serverName", srv.name);
      await pxSecretSet("accessToken", token, true);

      const sections = await pxFetchMusicSections(serverUrl, token);
      if (!sections.length) {
        pxFail("NOT_FOUND", "No music libraries were found on the selected Plex server.");
      }
      const sectionMap = {};
      const options = sections.map((sec) => {
        const id = String(sec.key);
        const label = swText(sec.title, "Music");
        sectionMap[id] = label;
        return { id, label, detail: swText(sec.uuid) || null, badges: [], connections: [] };
      });
      pxStoreSet("discoveredSections", sectionMap);
      return {
        status: "next_step",
        stepId: "library",
        prefill: {},
        options,
        message: null,
      };
    }

    const sections = pxStoreGet("discoveredSections") || {};
    const sectionTitle = swText(sections[chosenId], "Music");
    const serverUrl = pxStoreGet("serverUrl");
    const machineId = pxStoreGet("machineIdentifier") || (serverUrl ? new URL(serverUrl).host : "plex");
    const serverName = pxStoreGet("serverName") || (serverUrl ? new URL(serverUrl).host : "Plex");
    const userDisplay = pxStoreGet("userDisplayName");

    pxStoreSet("sectionKey", chosenId);
    pxStoreSet("sectionTitle", sectionTitle);

    return {
      status: "authenticated",
      account: {
        accountId: `${machineId}:${chosenId}`,
        displayName: userDisplay || `${serverName} (${sectionTitle})`,
        detail: `${serverName} · ${sectionTitle}`,
        avatar: null,
        subscription: null,
      },
    };
  },

  async logout() {
    await pxSecretDelete("accessToken");
    await pxSecretDelete("accountToken");
    return {};
  },

  async getCapabilities() {
    return {
      ttlSec: 86400,
      catalog: {
        home: true,
        browse: false,
        albums: {
          sorts: ["newest", "recent", "frequent", "random", "alphabetical", "alphabetical_artist", "year", "rating"],
          filters: ["genre", "year"],
        },
        artists: { sorts: ["alphabetical", "newest", "frequent"], albumArtistsOnly: true },
        artistInfo: true,
        songs: {
          sorts: ["newest", "recent", "frequent", "random", "alphabetical", "rating"],
          filters: ["genre", "year"],
        },
        genres: true,
        videos: false,
      },
      playlists: {
        read: true,
        create: true,
        delete: true,
        rename: true,
        describe: true,
        setPublic: false,
        add: true,
        addAtPosition: false,
        remove: true,
        reorder: true,
        duplicates: true,
        revisions: false,
        maxEntries: null,
      },
      favorites: { kinds: ["track", "album", "artist"], write: true, rating: true },
      search: { kinds: ["track", "album", "artist", "playlist"], suggestions: false, isrc: false, scopedPaging: true },
      discovery: { autoMix: true },
      media: {
        playbackMode: "stream",
        audio: true,
        video: false,
        hls: false,
        transcoding: true,
        downloads: true,
        lyrics: "synced",
      },
      tracking: { scrobble: true, nowPlaying: false, reportPlayback: true, playQueueSync: "none" },
      bridge: { target: true },
      limits: { pageSizeMax: 500 },
    };
  },

  async getHomeFeed() {
    const [recentAlbums, recentTracks] = await Promise.all([
      this.getAlbums({ sort: "newest", page: { limit: 20 } }).catch(() => ({ items: [] })),
      this.getSongs({ sort: "recent", page: { limit: 20 } }).catch(() => ({ items: [] })),
    ]);
    const sections = [];
    if (recentAlbums.items.length) {
      sections.push({
        id: "recently_added",
        title: "Recently added",
        subtitle: null,
        layout: "carousel",
        items: recentAlbums.items.map((album) => ({ type: "album", album })),
      });
    }
    if (recentTracks.items.length) {
      sections.push({
        id: "recently_played",
        title: "Recently played",
        subtitle: null,
        layout: "list",
        items: recentTracks.items.map((track) => ({ type: "track", track })),
      });
    }
    return { sections, nextCursor: null, cache: { ttlSec: 180 } };
  },

  async getAlbums({ sort = "newest", filter = {}, page = {} } = {}) {
    const cfg = await pxServerConfig();
    const offset = swPageCursor(page.cursor);
    const limit = Math.max(1, Math.min(500, swNumber(page.limit, 50)));
    const query = pxSectionQuery(offset, limit, {
      type: 9,
      sort: pxAlbumSortParam(sort),
    });
    if (filter?.genreId) query.genre = filter.genreId;
    if (filter?.yearFrom != null) query["year>>="] = filter.yearFrom;
    if (filter?.yearTo != null) query["year<<="] = filter.yearTo;
    if (filter?.starred) query["userRating>>="] = 8;

    const data = await pxRequest(`/library/sections/${encodeURIComponent(cfg.sectionKey)}/all`, { query });
    const container = pxContainer(data);
    const items = pxList(container, "Metadata").map(pxMapAlbum);
    return pxPage(items, offset, container);
  },

  async getAlbum({ id }) {
    const [albumData, childrenData] = await Promise.all([
      pxRequest(`/library/metadata/${encodeURIComponent(id)}`),
      pxRequest(`/library/metadata/${encodeURIComponent(id)}/children`),
    ]);
    const rawAlbum = pxList(pxContainer(albumData), "Metadata")[0];
    if (!rawAlbum) pxFail("NOT_FOUND", "Album not found.");
    const tracks = pxList(pxContainer(childrenData), "Metadata").map(pxMapTrack);
    return { album: pxMapAlbum(rawAlbum), tracks, discTitles: {}, moreByArtist: [] };
  },

  async getArtists({ sort = "alphabetical", page = {} } = {}) {
    const cfg = await pxServerConfig();
    const offset = swPageCursor(page.cursor);
    const limit = Math.max(1, Math.min(500, swNumber(page.limit, 100)));
    const sortMap = {
      alphabetical: "titleSort:asc",
      newest: "addedAt:desc",
      frequent: "viewCount:desc",
    };
    const data = await pxRequest(`/library/sections/${encodeURIComponent(cfg.sectionKey)}/all`, {
      query: pxSectionQuery(offset, limit, { type: 8, sort: sortMap[sort] || "titleSort:asc" }),
    });
    const container = pxContainer(data);
    const items = pxList(container, "Metadata").map(pxMapArtist);
    return pxPage(items, offset, container);
  },

  async getArtist({ id }) {
    const [artistData, albumsData] = await Promise.all([
      pxRequest(`/library/metadata/${encodeURIComponent(id)}`),
      pxRequest(`/library/metadata/${encodeURIComponent(id)}/children`),
    ]);
    const rawArtist = pxList(pxContainer(artistData), "Metadata")[0];
    if (!rawArtist) pxFail("NOT_FOUND", "Artist not found.");
    const albums = pxList(pxContainer(albumsData), "Metadata").map(pxMapAlbum);
    const related = pxList(rawArtist, "Similar")
      .map((s) => ({ id: s.id ? String(s.id) : null, name: swText(s.tag) }))
      .filter((s) => s.name);
    return {
      artist: pxMapArtist(rawArtist),
      albums,
      singles: [],
      appearsOn: [],
      topTracks: [],
      videos: [],
      related,
      sections: [],
    };
  },

  async getArtistInfo({ id }) {
    const data = await pxRequest(`/library/metadata/${encodeURIComponent(id)}`);
    const raw = pxList(pxContainer(data), "Metadata")[0];
    if (!raw) pxFail("NOT_FOUND", "Artist not found.");
    const similar = pxList(raw, "Similar")
      .map((s) => ({ id: s.id ? String(s.id) : null, name: swText(s.tag) }))
      .filter((s) => s.name);
    return {
      biography: swText(raw.summary).replace(/<[^>]*>/g, "").slice(0, 8000),
      biographySource: "Plex",
      biographyUrl: null,
      similar,
      links: [],
      artwork: pxArtwork(raw.thumb || raw.art, "circle") || null,
    };
  },

  async getSongs({ sort = "newest", filter = {}, page = {} } = {}) {
    const cfg = await pxServerConfig();
    const offset = swPageCursor(page.cursor);
    const limit = Math.max(1, Math.min(500, swNumber(page.limit, 50)));
    const query = pxSectionQuery(offset, limit, {
      type: 10,
      sort: pxTrackSortParam(sort),
    });
    if (filter?.genreId) query.genre = filter.genreId;
    if (filter?.yearFrom != null) query["year>>="] = filter.yearFrom;
    if (filter?.yearTo != null) query["year<<="] = filter.yearTo;

    const data = await pxRequest(`/library/sections/${encodeURIComponent(cfg.sectionKey)}/all`, { query });
    const container = pxContainer(data);
    const items = pxList(container, "Metadata").map(pxMapTrack);
    return pxPage(items, offset, container);
  },

  async getGenres({ page = {} } = {}) {
    const cfg = await pxServerConfig();
    const offset = swPageCursor(page.cursor);
    const limit = Math.max(1, Math.min(500, swNumber(page.limit, 200)));
    const data = await pxRequest(`/library/sections/${encodeURIComponent(cfg.sectionKey)}/genre`);
    const all = pxList(pxContainer(data), "Directory").map((g) => ({
      id: String(g.key),
      name: swText(g.title, String(g.key)),
      artwork: null,
    }));
    const slice = all.slice(offset, offset + limit);
    return { items: slice, nextCursor: swNextCursor(offset, slice.length, all.length), total: all.length };
  },

  async getSongsByGenre({ genreId, page = {} } = {}) {
    return this.getSongs({ sort: "alphabetical", filter: { genreId }, page });
  },

  async getPlaylists({ page = {} } = {}) {
    const offset = swPageCursor(page.cursor);
    const limit = Math.max(1, Math.min(500, swNumber(page.limit, 100)));
    const data = await pxRequest("/playlists", {
      query: pxSectionQuery(offset, limit, { playlistType: "audio" }),
    });
    const container = pxContainer(data);
    const items = pxList(container, "Metadata").map(pxMapPlaylist);
    return pxPage(items, offset, container);
  },

  async getPlaylist({ id, cursor = null, limit = 200 } = {}) {
    const offset = swPageCursor(cursor);
    const size = Math.max(1, Math.min(500, swNumber(limit, 200)));
    const [metaData, itemsData] = await Promise.all([
      pxRequest(`/playlists/${encodeURIComponent(id)}`),
      pxRequest(`/playlists/${encodeURIComponent(id)}/items`, {
        query: pxSectionQuery(offset, size),
      }),
    ]);
    const rawMeta = pxList(pxContainer(metaData), "Metadata")[0];
    if (!rawMeta) pxFail("NOT_FOUND", "Playlist not found.");
    const itemsContainer = pxContainer(itemsData);
    const rawTracks = pxList(itemsContainer, "Metadata");
    const entries = rawTracks.map((t, i) => ({
      entryId: String(t.playlistItemID ?? `${t.ratingKey}#${offset + i}`),
      track: pxMapTrack(t),
    }));
    const total = swNumber(itemsContainer.totalSize, offset + entries.length);
    const nextCursor = offset + entries.length < total ? JSON.stringify({ offset: offset + entries.length }) : null;
    return { playlist: pxMapPlaylist(rawMeta), entries, nextCursor };
  },

  async createPlaylist({ name, description = null, trackIds = [] } = {}) {
    const cfg = await pxServerConfig();
    const machineId = await pxEnsureMachineId(cfg);
    const query = { type: "audio", title: name, smart: 0 };
    if (trackIds.length && machineId) {
      query.uri = pxItemUri(machineId, trackIds);
    }
    const data = await pxRequest("/playlists", { method: "POST", query });
    const raw = pxList(pxContainer(data), "Metadata")[0];
    const playlist = raw
      ? pxMapPlaylist(raw)
      : { id: "", name, description, readonly: false, public: false, kind: "user", trackCount: trackIds.length };
    if (description && playlist.id) {
      await pxRequest(`/playlists/${encodeURIComponent(playlist.id)}`, {
        method: "PUT",
        query: { summary: description },
      });
      playlist.description = description;
    }
    return playlist;
  },

  async updatePlaylist({ id, operations = [] } = {}) {
    const cfg = await pxServerConfig();
    for (const op of operations) {
      if (op.op === "rename") {
        await pxRequest(`/playlists/${encodeURIComponent(id)}`, {
          method: "PUT",
          query: { title: op.name },
        });
      } else if (op.op === "describe") {
        await pxRequest(`/playlists/${encodeURIComponent(id)}`, {
          method: "PUT",
          query: { summary: op.description || "" },
        });
      } else if (op.op === "add" && op.trackIds?.length) {
        const machineId = await pxEnsureMachineId(cfg);
        await pxRequest(`/playlists/${encodeURIComponent(id)}/items`, {
          method: "PUT",
          query: { uri: pxItemUri(machineId, op.trackIds) },
        });
      } else if (op.op === "remove" && op.entries?.length) {
        for (const entry of op.entries) {
          if (!entry?.entryId) continue;
          await pxRequest(`/playlists/${encodeURIComponent(id)}/items/${encodeURIComponent(entry.entryId)}`, {
            method: "DELETE",
          });
        }
      } else if (op.op === "move" && op.entryId) {
        const query = op.afterEntryId ? { after: op.afterEntryId } : {};
        await pxRequest(`/playlists/${encodeURIComponent(id)}/items/${encodeURIComponent(op.entryId)}/move`, {
          method: "PUT",
          query,
        });
      }
    }
    const updated = await this.getPlaylist({ id, limit: 1 });
    return { playlist: updated.playlist, entries: null };
  },

  async deletePlaylist({ id }) {
    await pxRequest(`/playlists/${encodeURIComponent(id)}`, { method: "DELETE" });
    return {};
  },

  async getStarred({ kinds = ["track", "album", "artist"], limit = 100 } = {}) {
    const cfg = await pxServerConfig();
    const size = Math.max(1, Math.min(500, swNumber(limit, 100)));
    const fetchKind = async (type) => {
      const data = await pxRequest(`/library/sections/${encodeURIComponent(cfg.sectionKey)}/all`, {
        query: pxSectionQuery(0, size, { type, "userRating>>=": 8 }),
      });
      return pxList(pxContainer(data), "Metadata");
    };
    const [tracksRaw, albumsRaw, artistsRaw] = await Promise.all([
      kinds.includes("track") ? fetchKind(10) : [],
      kinds.includes("album") ? fetchKind(9) : [],
      kinds.includes("artist") ? fetchKind(8) : [],
    ]);
    return {
      tracks: tracksRaw.map(pxMapTrack),
      albums: albumsRaw.map(pxMapAlbum),
      artists: artistsRaw.map(pxMapArtist),
      nextCursor: null,
    };
  },

  async setStarred({ items = [], starred = true, rating = null } = {}) {
    const plexRating = rating != null ? (rating <= 0 ? -1 : Math.min(10, Math.round(rating * 2))) : starred ? 10 : -1;
    const applied = [];
    const failed = [];
    for (const item of items) {
      try {
        await pxRequest("/:/rate", {
          method: "PUT",
          query: {
            identifier: "com.plexapp.plugins.library",
            key: item.id,
            rating: plexRating,
          },
          responseType: "none",
        });
        applied.push(item);
      } catch (err) {
        failed.push({
          ...item,
          error: { code: err?.code || "UPSTREAM_ERROR", message: err?.message || "Failed to rate item." },
        });
      }
    }
    return { applied, failed };
  },

  async search({ query, scope = "all", limit = 10 } = {}) {
    const cfg = await pxServerConfig();
    const data = await pxRequest("/hubs/search", {
      query: {
        query,
        limit: Math.max(1, Math.min(100, swNumber(limit, 10))),
        sectionId: cfg.sectionKey || undefined,
      },
    });
    const hubs = pxList(pxContainer(data), "Hub");
    const tracks = [];
    const albums = [];
    const artists = [];
    const playlists = [];

    for (const hub of hubs) {
      const type = swText(hub.type).toLowerCase();
      const rows = pxList(hub, "Metadata");
      if (type === "track" && (scope === "all" || scope === "track")) {
        for (const r of rows) tracks.push(pxMapTrack(r));
      } else if (type === "album" && (scope === "all" || scope === "album")) {
        for (const r of rows) albums.push(pxMapAlbum(r));
      } else if (type === "artist" && (scope === "all" || scope === "artist")) {
        for (const r of rows) artists.push(pxMapArtist(r));
      } else if (type === "playlist" && (scope === "all" || scope === "playlist")) {
        for (const r of rows) playlists.push(pxMapPlaylist(r));
      }
    }

    const out = {
      query,
      correctedQuery: null,
      tracks: { items: tracks, nextCursor: null },
      albums: { items: albums, nextCursor: null },
      artists: { items: artists, nextCursor: null },
      playlists: { items: playlists, nextCursor: null },
    };
    if (tracks[0]) out.top = { type: "track", track: tracks[0] };
    else if (albums[0]) out.top = { type: "album", album: albums[0] };
    else if (artists[0]) out.top = { type: "artist", artist: artists[0] };
    return out;
  },

  async getAutoMix({ seed = {}, excludeIds = [], limit = 20 } = {}) {
    const cfg = await pxServerConfig();
    const excluded = new Set(excludeIds.map(String));
    const query = pxSectionQuery(0, Math.min(100, limit + excluded.size + 10), {
      type: 10,
      sort: "random",
    });
    if (seed.kind === "genre" && seed.id) query.genre = seed.id;
    const data = await pxRequest(`/library/sections/${encodeURIComponent(cfg.sectionKey)}/all`, { query });
    const tracks = pxList(pxContainer(data), "Metadata")
      .map(pxMapTrack)
      .filter((t) => !excluded.has(t.id))
      .slice(0, limit);
    return { tracks, nextCursor: null, title: "Plex Mix" };
  },

  async resolveMedia({ trackId, trackHint = null, quality = {} } = {}, ctx = null) {
    const cfg = await pxServerConfig();
    const data = await pxRequest(`/library/metadata/${encodeURIComponent(trackId)}`);
    const raw = pxList(pxContainer(data), "Metadata")[0];
    if (!raw) pxFail("NOT_FOUND", "Track not found.");

    const track = pxMapTrack(raw);
    const media = raw.Media?.[0] || null;
    const part = media?.Part?.[0] || null;
    const sessionUuid = typeof host.crypto?.uuid === "function" ? host.crypto.uuid() : host.crypto.randomHex(16);
    const excludedCodecs = new Set((ctx?.device?.excludeCodecs || []).map((c) => String(c).toLowerCase()));
    const allowedCodecs = Array.isArray(ctx?.device?.audioCodecs)
      ? new Set(ctx.device.audioCodecs.map((c) => String(c).toLowerCase()))
      : null;

    const audioStreams = [];
    if (part?.key) {
      const directCodec = pxNormalizeCodec(media?.audioCodec, "mp3");
      const directContainer = pxNormalizeContainer(media?.container, directCodec);
      const codecOk = !excludedCodecs.has(directCodec) && (!allowedCodecs || allowedCodecs.has(directCodec));
      if (codecOk) {
        const directUrl = swSafeUrl(cfg.serverUrl, part.key, { "X-Plex-Token": cfg.token });
        audioStreams.push({
          id: "direct",
          url: directUrl,
          delivery: "direct",
          container: directContainer,
          codec: directCodec,
          bitrateKbps: swNumber(media?.bitrate, 320),
          channels: swNumber(media?.audioChannels),
          lossless: ["flac", "alac", "pcm"].includes(directCodec),
          contentLength: swNumber(part?.size),
        });
      }
    }

    const transcodeBitrate = Math.max(64, Math.min(320, swNumber(quality?.maxAudioBitrateKbps, 320)));
    if (!excludedCodecs.has("mp3") && (!allowedCodecs || allowedCodecs.has("mp3"))) {
      const transcodeUrl = swSafeUrl(cfg.serverUrl, "/music/:/transcode/universal/start.mp3", {
        path: `/library/metadata/${encodeURIComponent(trackId)}`,
        session: sessionUuid,
        protocol: "http",
        maxAudioBitrate: transcodeBitrate,
        "X-Plex-Token": cfg.token,
        "X-Plex-Client-Identifier": pxClientId(),
        "X-Plex-Session-Identifier": sessionUuid,
      });
      audioStreams.push({
        id: `transcode-mp3-${transcodeBitrate}`,
        url: transcodeUrl,
        delivery: "transcoded",
        container: "mp3",
        codec: "mp3",
        bitrateKbps: transcodeBitrate,
        channels: 2,
        lossless: false,
        contentLength: null,
      });
    }

    if (!audioStreams.length) {
      pxFail("CONTENT_UNAVAILABLE", "No compatible Plex audio stream available.", { reason: "not_streamable" });
    }

    return {
      trackId: String(trackId),
      durationMs: track.durationMs,
      expiresAt: null,
      requestHeaders: {},
      audioStreams,
      videoStreams: [],
      hlsManifestUrl: null,
      hlsKind: null,
      preferHls: false,
      replayGain: track.replayGain || null,
      validation: { strategy: "range_probe" },
      track: trackHint ? null : track,
      bridge: null,
      playbackInfo: {
        ratingKey: String(trackId),
        sessionId: sessionUuid,
        partId: part?.id != null ? String(part.id) : null,
      },
    };
  },

  async resolveDownload({ trackId, quality = {} } = {}) {
    const cfg = await pxServerConfig();
    const data = await pxRequest(`/library/metadata/${encodeURIComponent(trackId)}`);
    const raw = pxList(pxContainer(data), "Metadata")[0];
    if (!raw) pxFail("NOT_FOUND", "Track not found.");

    const track = pxMapTrack(raw);
    const media = raw.Media?.[0] || null;
    const part = media?.Part?.[0] || null;
    if (!part?.key) {
      pxFail("CONTENT_UNAVAILABLE", "No downloadable file part found for this track.", { reason: "not_streamable" });
    }

    const directCodec = pxNormalizeCodec(media?.audioCodec, "mp3");
    const directContainer = pxNormalizeContainer(media?.container, directCodec);
    const directBitrate = swNumber(media?.bitrate, 320);
    const maxBitrate = swNumber(quality?.maxAudioBitrateKbps);

    if (maxBitrate && !quality?.preferLossless && directBitrate > maxBitrate) {
      const sessionUuid = typeof host.crypto?.uuid === "function" ? host.crypto.uuid() : host.crypto.randomHex(16);
      return {
        trackId: String(trackId),
        url: swSafeUrl(cfg.serverUrl, "/music/:/transcode/universal/start.mp3", {
          path: `/library/metadata/${encodeURIComponent(trackId)}`,
          session: sessionUuid,
          protocol: "http",
          maxAudioBitrate: maxBitrate,
          "X-Plex-Token": cfg.token,
          "X-Plex-Client-Identifier": pxClientId(),
        }),
        requestHeaders: {},
        hlsManifestUrl: null,
        delivery: "transcoded",
        container: "mp3",
        codec: "mp3",
        bitrateKbps: maxBitrate,
        contentLength: null,
        sha256: null,
        expiresAt: null,
        replayGain: track.replayGain || null,
        offline: { allowed: true, reason: null },
      };
    }

    return {
      trackId: String(trackId),
      url: swSafeUrl(cfg.serverUrl, part.key, { download: 1, "X-Plex-Token": cfg.token }),
      requestHeaders: {},
      hlsManifestUrl: null,
      delivery: "direct",
      container: directContainer,
      codec: directCodec,
      bitrateKbps: directBitrate,
      contentLength: swNumber(part?.size),
      sha256: null,
      expiresAt: null,
      replayGain: track.replayGain || null,
      offline: { allowed: true, reason: null },
    };
  },

  async resolveArtwork({ ref, width = 600, height = 600 } = {}) {
    const path = swText(ref);
    if (!path) pxFail("INVALID_ARGUMENT", "Artwork reference is required.");
    const cfg = await pxServerConfig();
    const url = swSafeUrl(cfg.serverUrl, "/photo/:/transcode", {
      width: Math.max(1, Math.round(swNumber(width, 600))),
      height: Math.max(1, Math.round(swNumber(height, 600))),
      minSize: 1,
      upscale: 1,
      url: path,
      "X-Plex-Token": cfg.token,
    });
    return { url, requestHeaders: {}, expiresAt: null };
  },

  async getLyrics({ trackId, trackHint = null } = {}) {
    let lyricKey = trackHint?.opaque?.lyricStreamKey || null;
    let lyricFormat = trackHint?.opaque?.lyricFormat || null;
    if (!lyricKey) {
      const data = await pxRequest(`/library/metadata/${encodeURIComponent(trackId)}`);
      const raw = pxList(pxContainer(data), "Metadata")[0];
      const stream = pxFindLyricStream(raw);
      lyricKey = stream?.key || null;
      lyricFormat = swText(stream?.codec).toLowerCase() || null;
    }
    if (!lyricKey) return { lyrics: null };
    try {
      const body = await pxRequest(lyricKey, { responseType: "text" });
      const text = typeof body === "string" ? body.trim() : "";
      if (!text) return { lyrics: null };
      if (lyricFormat === "lrc" || /\[\d{1,2}:\d{2}/.test(text)) {
        const lines = swLrcToLyrics(text);
        if (lines.length) {
          return {
            lyrics: {
              kind: "synced",
              lines,
              lrc: null,
              text: null,
              source: "Plex",
            },
          };
        }
      }
      return { lyrics: { kind: "plain", text, source: "Plex" } };
    } catch (e) {
      if (e?.code === "NOT_FOUND") return { lyrics: null };
      throw e;
    }
  },

  async scrobble({ trackId, event = "played" } = {}) {
    if (event !== "played") return {};
    await pxRequest("/:/scrobble", {
      query: {
        identifier: "com.plexapp.plugins.library",
        key: String(trackId),
      },
      responseType: "none",
    });
    return {};
  },

  async reportPlayback({
    sessionId,
    trackId,
    event = "progress",
    positionMs = 0,
    durationMs = null,
    paused = false,
    playbackInfo = {},
  } = {}) {
    const state =
      event === "stop"
        ? "stopped"
        : event === "pause"
          ? "paused"
          : paused
            ? "paused"
            : "playing";
    const pos = Math.max(0, Math.round(swNumber(positionMs, 0)));
    const query = {
      ratingKey: String(trackId),
      key: `/library/metadata/${encodeURIComponent(trackId)}`,
      state,
      time: pos,
      playbackTime: pos,
      "X-Plex-Session-Identifier": playbackInfo?.sessionId || sessionId || pxClientId(),
    };
    if (durationMs != null) query.duration = Math.max(0, Math.round(swNumber(durationMs, 0)));
    await pxRequest("/:/timeline", { query, responseType: "none" });
    return {};
  },
};
