const YTM_MANIFEST = {
  id: "org.soundwave.ext.ytmusic",
  version: "1.0.5",
  abi: "soundwave.media.v1",
  abiRevision: 1
};

const YTM_BACKOFF_MS = 600_000;
const YTM_BACKOFF_TTL_SEC = 600;
const YTM_AAC_ITAGS = new Set([141, 140, 139, 258, 256, 327, 380]);
const YTM_REJECTED_ITAGS = new Set([249, 250, 251, 600, 774]);
const YTM_MUXED_VIDEO_ITAGS = new Set([22, 18, 37, 38, 59, 78]);
const YTM_EXCLUDED_PLAYLISTS = new Set(["VLLM", "VLSE", "VLRDPN"]);
const YTM_SEARCH_PARAMS = {
  track: "EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D",
  video: "EgWKAQIQAWoKEAkQBRAKEAMQBA%3D%3D",
  album: "EgWKAQIYAWoKEAkQBRAKEAMQBA%3D%3D",
  artist: "EgWKAQIgAWoKEAkQBRAKEAMQBA%3D%3D",
  playlist: "EgeKAQQoAEABagoQAxAEEAkQChAF"
};

const YTM_PROFILES = {
  VISIONOS: {
    id: "VISIONOS",
    clientName: "VISIONOS",
    clientVersion: "0.1",
    clientId: "101",
    apiBase: "https://music.youtube.com/youtubei/v1",
    origin: null,
    authOrigin: "https://music.youtube.com",
    referer: "https://music.youtube.com/",
    userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15",
    osName: "visionOS",
    osVersion: "1.0",
    deviceMake: "Apple",
    deviceModel: "RealityDevice14,1",
    loginSupported: false,
    loginRequired: false,
    supportsPoToken: false
  },
  ANDROID: {
    id: "ANDROID",
    clientName: "ANDROID",
    clientVersion: "21.10.38",
    clientId: "3",
    apiBase: "https://music.youtube.com/youtubei/v1",
    origin: null,
    authOrigin: "https://music.youtube.com",
    referer: "https://music.youtube.com/",
    userAgent: "com.google.android.youtube/21.10.38 (Linux; U; Android 15; en_US; Pixel 9 Pro Build/AP3A.241005.015) gzip",
    osName: "Android",
    osVersion: "15",
    deviceMake: "Google",
    deviceModel: "Pixel 9 Pro",
    androidSdkVersion: 35,
    loginSupported: false,
    loginRequired: false,
    supportsPoToken: false
  },
  ANDROID_MUSIC: {
    id: "ANDROID_MUSIC",
    clientName: "ANDROID_MUSIC",
    clientVersion: "7.27.52",
    clientId: "21",
    apiBase: "https://music.youtube.com/youtubei/v1",
    origin: null,
    authOrigin: "https://music.youtube.com",
    referer: "https://music.youtube.com/",
    userAgent: "com.google.android.apps.youtube.music/7.27.52 (Linux; U; Android 15; en_US; Pixel 9 Pro Build/AP3A.241005.015) gzip",
    osName: "Android",
    osVersion: "15",
    deviceMake: "Google",
    deviceModel: "Pixel 9 Pro",
    androidSdkVersion: 35,
    loginSupported: true,
    loginRequired: false,
    supportsPoToken: false
  },
  TVHTML5: {
    id: "TVHTML5",
    clientName: "TVHTML5",
    clientVersion: "7.20260114.00.00",
    clientId: "7",
    apiBase: "https://www.youtube.com/youtubei/v1",
    origin: "https://www.youtube.com",
    authOrigin: "https://www.youtube.com",
    referer: "https://www.youtube.com/tv",
    userAgent: "Mozilla/5.0 (ChromiumStylePlatform) Cobalt/Version",
    loginSupported: true,
    loginRequired: true,
    supportsPoToken: true
  },
  WEB_REMIX: {
    id: "WEB_REMIX",
    clientName: "WEB_REMIX",
    clientVersion: "1.20260114.01.00",
    clientId: "67",
    apiBase: "https://music.youtube.com/youtubei/v1",
    origin: "https://music.youtube.com",
    authOrigin: "https://music.youtube.com",
    referer: "https://music.youtube.com/",
    userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36",
    loginSupported: true,
    loginRequired: false,
    supportsPoToken: true
  },
  ANDROID_VR: {
    id: "ANDROID_VR",
    clientName: "ANDROID_VR",
    clientVersion: "1.61.48",
    clientId: "28",
    apiBase: "https://music.youtube.com/youtubei/v1",
    origin: null,
    authOrigin: "https://music.youtube.com",
    referer: "https://music.youtube.com/",
    userAgent: "com.google.android.apps.youtube.vr.oculus/1.61.48 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip",
    osName: "Android",
    osVersion: "12L",
    deviceMake: "Oculus",
    deviceModel: "Quest 3",
    androidSdkVersion: 32,
    loginSupported: false,
    loginRequired: false,
    supportsPoToken: false
  },
  IOS: {
    id: "IOS",
    clientName: "IOS",
    clientVersion: "20.10.4",
    clientId: "5",
    apiBase: "https://music.youtube.com/youtubei/v1",
    origin: null,
    authOrigin: "https://music.youtube.com",
    referer: "https://music.youtube.com/",
    userAgent: "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_1 like Mac OS X; en_US)",
    osName: "iOS",
    osVersion: "18.3.1",
    deviceMake: "Apple",
    deviceModel: "iPhone16,2",
    loginSupported: false,
    loginRequired: false,
    supportsPoToken: false
  }
};

const YTM_LINKED_ORDER = ["VISIONOS", "ANDROID", "ANDROID_MUSIC", "TVHTML5", "WEB_REMIX", "ANDROID_VR", "IOS"];
const YTM_GUEST_ORDER = ["VISIONOS", "ANDROID", "ANDROID_VR", "IOS"];


// YouTube Music tags every watchable item with a musicVideoType. Only music videos (OMV)
// and user uploads (UGC) have real footage; songs (ATV) are audio over still album art,
// and podcast episodes are audio. Unknown types stay audio-only until resolveMedia reads
// videoDetails and reports the real type.
const YTM_REAL_VIDEO_TYPES = new Set(["MUSIC_VIDEO_TYPE_OMV", "MUSIC_VIDEO_TYPE_UGC"]);
function ytMusicVideoType(watch) {
  return watch?.watchEndpointMusicSupportedConfigs?.watchEndpointMusicConfig?.musicVideoType || null;
}
function ytHasRealVideo(type) {
  return YTM_REAL_VIDEO_TYPES.has(type);
}
function ytKinds(type) {
  return ytHasRealVideo(type) ? ["audio", "video"] : ["audio"];
}
// videoDetails.musicVideoType is absent for plain YouTube uploads, which are real videos.
function ytVideoDetailsKinds(videoDetails) {
  const type = videoDetails?.musicVideoType || null;
  return !type || ytHasRealVideo(type) ? ["audio", "video"] : ["audio"];
}

function ytNowMs() {
  return typeof host.time?.now === "function" ? host.time.now() : Date.now();
}

async function ytSleep(ms) {
  if (typeof host.time?.sleep === "function") await host.time.sleep(ms);
}

function ytSecretGet(key) {
  return host.secrets.get(key);
}

function ytSecretSet(key, value, opts = { syncToWatch: true }) {
  return host.secrets.set(key, String(value), opts);
}

function ytSecretDelete(key) {
  return host.secrets.delete(key);
}

function ytStorageGet(key, scope = "account") {
  return host.storage.get(key, { scope });
}

function ytStorageSet(key, value, scope = "account", ttlSec = undefined) {
  const opts = ttlSec ? { scope, ttlSec } : { scope };
  return host.storage.set(key, value, opts);
}

function ytNormalizeDataSyncId(raw) {
  const value = swText(raw);
  if (!value) return null;
  const part = value.split("||")[0].trim();
  return part || null;
}

function ytParseCookieString(cookieHeader) {
  const map = new Map();
  for (const part of String(cookieHeader || "").split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const name = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (name && val) map.set(name, val);
  }
  return map;
}

function ytBuildCookieHeader(cookies) {
  const rank = (domain) => {
    const d = String(domain || "").toLowerCase();
    if (d === "music.youtube.com" || d.endsWith(".music.youtube.com")) return 3;
    if (d === "youtube.com" || d.endsWith(".youtube.com")) return 2;
    if (d === "google.com" || d.endsWith(".google.com")) return 1;
    return 0;
  };
  const best = new Map();
  for (const c of Array.isArray(cookies) ? cookies : []) {
    if (!c?.name || c.value == null || c.value === "") continue;
    const score = rank(c.domain);
    const prev = best.get(c.name);
    if (!prev || score >= prev.score) best.set(c.name, { score, value: String(c.value) });
  }
  return [...best.entries()].map(([k, v]) => `${k}=${v.value}`).join("; ");
}

function ytExtractSapisid(cookieHeader) {
  const map = ytParseCookieString(cookieHeader);
  return map.get("SAPISID") || map.get("__Secure-3PAPISID") || null;
}

function ytSapisidHash(sapisid, origin = "https://music.youtube.com", nowMs = ytNowMs()) {
  const ts = Math.floor(nowMs / 1000);
  const digest = host.crypto.sha1Hex(`${ts} ${sapisid} ${origin}`);
  return `SAPISIDHASH ${ts}_${digest}`;
}

async function ytLoadSession() {
  const [mode, cookie, visitorData, dataSyncId, poToken] = await Promise.all([
    ytSecretGet("mode"),
    ytSecretGet("cookie"),
    ytSecretGet("visitorData"),
    ytSecretGet("dataSyncId"),
    ytSecretGet("poToken")
  ]);
  const sapisid = cookie ? ytExtractSapisid(cookie) : null;
  const linked = mode === "web" && Boolean(cookie && sapisid);
  return {
    mode: mode || (linked ? "web" : "guest"),
    linked,
    cookie: cookie || null,
    sapisid,
    visitorData: visitorData || ytStorageGet("ytm.visitorData", "cache") || null,
    dataSyncId: ytNormalizeDataSyncId(dataSyncId),
    poToken: poToken || null
  };
}

function ytExtractVisitorDataFromSwJs(rawText) {
  const cleaned = String(rawText || "").replace(/^\)\]\}'\s*/, "");
  const tryDecode = (value) => {
    try { return decodeURIComponent(value); } catch { return value; }
  };
  try {
    const parsed = JSON.parse(cleaned);
    const scan = (node) => {
      if (typeof node === "string" && node.startsWith("Cgt") && node.length >= 16) return tryDecode(node);
      if (Array.isArray(node)) {
        for (const item of node) {
          const found = scan(item);
          if (found) return found;
        }
      } else if (node && typeof node === "object") {
        for (const value of Object.values(node)) {
          const found = scan(value);
          if (found) return found;
        }
      }
      return null;
    };
    const found = scan(parsed);
    if (found) return found;
  } catch {
    // Fallback regex scan below
  }
  const match = cleaned.match(/"(Cgt[A-Za-z0-9%_\-=]{12,})"/);
  return match ? tryDecode(match[1]) : null;
}

async function ytFetchSwJsVisitorData() {
  try {
    const res = await host.http.fetch({
      url: "https://music.youtube.com/sw.js_data",
      method: "GET",
      headers: {
        Referer: "https://music.youtube.com/",
        "User-Agent": YTM_PROFILES.WEB_REMIX.userAgent,
        Accept: "*/*"
      },
      responseType: "text",
      timeoutMs: 10000
    });
    if ((res.status ?? 200) >= 200 && (res.status ?? 200) < 300) {
      const text = typeof res.body === "string" ? res.body : JSON.stringify(res.body ?? "");
      const vd = ytExtractVisitorDataFromSwJs(text);
      if (vd) {
        ytStorageSet("ytm.visitorData", vd, "cache", 86400);
        return vd;
      }
    }
  } catch {
    // Fallback to FEmusic_home visitorData
  }
  return null;
}

function ytAuthSpec() {
  return {
    profiles: [
      {
        id: "web",
        label: "Sign in with Google",
        description: "Access your YouTube Music library, liked songs, playlists, and playback history.",
        icon: "globe",
        entryStepId: "web",
        steps: [
          {
            id: "web",
            type: "webview",
            title: "Sign in to YouTube Music",
            startUrl: "https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fmusic.youtube.com",
            allowedHosts: ["accounts.google.com", "*.youtube.com", "music.youtube.com", "*.google.com"],
            userAgent: "mobile",
            completion: {
              urlPattern: "^https://music\\.youtube\\.com/",
              requiredCookies: [{ domain: ".youtube.com", name: "__Secure-3PAPISID" }]
            },
            capture: {
              cookies: [
                {
                  domain: ".youtube.com",
                  names: [
                    "SAPISID",
                    "__Secure-3PAPISID",
                    "__Secure-1PAPISID",
                    "SID",
                    "__Secure-3PSID",
                    "__Secure-1PSID",
                    "HSID",
                    "SSID",
                    "APISID",
                    "LOGIN_INFO",
                    "PREF",
                    "SOCS",
                    "VISITOR_INFO1_LIVE",
                    "YSC",
                    "__Secure-3PSIDTS",
                    "__Secure-1PSIDTS",
                    "__Secure-3PSIDCC",
                    "__Secure-1PSIDCC"
                  ]
                }
              ],
              probes: [
                { id: "visitorData", kind: "global_path", path: "ytcfg.data_.VISITOR_DATA" },
                { id: "dataSyncId", kind: "global_path", path: "ytcfg.data_.DATASYNC_ID" },
                { id: "poToken", kind: "global_path", path: "ytcfg.data_.PO_TOKEN" }
              ]
            },
            timeoutSec: 600
          }
        ]
      },
      {
        id: "guest",
        label: "Listen without an account",
        description: "Stream, search, and explore without signing in. Liked songs and playlists are kept on this device.",
        icon: "person",
        entryStepId: "guest",
        steps: [
          {
            id: "guest",
            type: "guest",
            title: "Continue without an account",
            description: "Music streams without signing in. Your liked songs and playlists are saved on this device; sign in any time to use your account library."
          }
        ]
      }
    ],
    defaultProfileId: "web",
    allowsMultipleAccounts: true,
    sessionPolicy: { refreshable: false, refreshOnLaunch: false }
  };
}

function ytBuildHeaders(profile, session, useLogin) {
  const headers = {
    "Content-Type": "application/json",
    "X-Goog-Api-Format-Version": "1",
    "X-YouTube-Client-Name": profile.clientId,
    "X-YouTube-Client-Version": profile.clientVersion,
    "X-Origin": profile.authOrigin,
    Referer: profile.referer,
    "User-Agent": profile.userAgent
  };
  if (profile.origin) headers.Origin = profile.origin;
  if (session.visitorData) headers["X-Goog-Visitor-Id"] = session.visitorData;
  if (useLogin && profile.loginSupported && session.linked && session.sapisid && session.cookie) {
    headers.Cookie = session.cookie;
    headers["X-Goog-AuthUser"] = "0";
    headers.Authorization = ytSapisidHash(session.sapisid, profile.authOrigin);
  }
  return headers;
}

function ytBuildClientContext(profile, session, ctx, useLogin, omitOnBehalf = false) {
  const client = {
    clientName: profile.clientName,
    clientVersion: profile.clientVersion,
    hl: ctx?.locale?.language || "en",
    gl: ctx?.locale?.region || "US"
  };
  if (profile.osName) client.osName = profile.osName;
  if (profile.osVersion) client.osVersion = profile.osVersion;
  if (profile.deviceMake) client.deviceMake = profile.deviceMake;
  if (profile.deviceModel) client.deviceModel = profile.deviceModel;
  if (profile.androidSdkVersion) client.androidSdkVersion = profile.androidSdkVersion;
  if (session.visitorData) client.visitorData = session.visitorData;

  const user = {};
  if (useLogin && !omitOnBehalf && profile.loginSupported && session.linked && session.dataSyncId) {
    user.onBehalfOfUser = session.dataSyncId;
  }
  return Object.keys(user).length ? { client, user } : { client };
}

async function ytInnerTube(endpoint, body = {}, options = {}, ctx = null) {
  const profile = YTM_PROFILES[options.profileId || "WEB_REMIX"] || YTM_PROFILES.WEB_REMIX;
  const session = options.session || (await ytLoadSession());
  const useLogin = options.setLogin !== false && session.linked && profile.loginSupported;
  const url = `${profile.apiBase}/${endpoint}?prettyPrint=false`;

  let omitOnBehalf = false;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await ytSleep(attempt === 1 ? 500 : 1000);
    const headers = ytBuildHeaders(profile, session, useLogin);
    const payload = {
      context: ytBuildClientContext(profile, session, ctx, useLogin, omitOnBehalf),
      ...body
    };
    const res = await host.http.fetch({
      url,
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      responseType: "json",
      timeoutMs: options.timeoutMs || 15000
    });
    const status = res.status ?? res.statusCode ?? 200;
    const json = res.json !== undefined ? res.json : (typeof res.body === "string" ? JSON.parse(res.body || "{}") : (res.body || {}));

    if (status === 400 && !omitOnBehalf && payload.context?.user?.onBehalfOfUser && json?.error?.status === "INVALID_ARGUMENT") {
      omitOnBehalf = true;
      attempt -= 1;
      continue;
    }
    if (status >= 500 && attempt < 2) continue;
    if (status === 429) {
      const err = swError("RATE_LIMITED", "YouTube Music rate limited this request.", { status: 429 });
      err.retryAfterSec = Number(res.headers?.["retry-after"] || 30);
      throw err;
    }
    if (status === 401 || (status === 403 && useLogin && !options.raw403)) {
      swFail("AUTH_EXPIRED", "YouTube Music rejected the session credentials.", { status });
    }
    if (status < 200 || status >= 300) {
      throw swMapHttp(status, json?.error?.message || `HTTP ${status}`);
    }
    const respVisitor = json?.responseContext?.visitorData;
    if (respVisitor && !session.visitorData) {
      ytStorageSet("ytm.visitorData", respVisitor, "cache", 86400);
      session.visitorData = respVisitor;
    }
    return json;
  }
  swFail("UPSTREAM_ERROR", `YouTube Music request to ${endpoint} failed.`);
}

// --- Parsing helpers ---

function ytRunsText(obj) {
  if (!obj) return "";
  if (typeof obj === "string") return obj.trim();
  if (typeof obj.simpleText === "string") return obj.simpleText.trim();
  if (Array.isArray(obj.runs)) return obj.runs.map((r) => r?.text || "").join("").trim();
  return "";
}

function ytThumbnails(node, aspect = "square") {
  const list =
    node?.musicThumbnailRenderer?.thumbnail?.thumbnails ||
    node?.thumbnail?.thumbnails ||
    node?.thumbnails ||
    (Array.isArray(node) ? node : []);
  const sources = list
    .filter((t) => typeof t?.url === "string" && /^https?:\/\//i.test(t.url))
    .slice(0, 8)
    .map((t) => ({
      url: t.url.startsWith("//") ? `https:${t.url}` : t.url,
      width: swNumber(t.width),
      height: swNumber(t.height)
    }));
  if (!sources.length) return undefined;
  return { sources, aspect };
}

function ytParseDurationMs(text) {
  const str = swText(text);
  if (!/^\d+(?::\d{2}){1,2}$/.test(str)) return null;
  const parts = str.split(":").map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return null;
  const seconds = parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1];
  return seconds * 1000;
}

function ytBrowseEndpoint(node) {
  return (
    node?.navigationEndpoint?.browseEndpoint ||
    node?.browseEndpoint ||
    node?.title?.runs?.[0]?.navigationEndpoint?.browseEndpoint ||
    null
  );
}

function ytWatchEndpoint(node) {
  return (
    node?.navigationEndpoint?.watchEndpoint ||
    node?.playNavigationEndpoint?.watchEndpoint ||
    node?.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint ||
    null
  );
}

function ytExtractArtistsAndMeta(runs) {
  const artists = [];
  let album = null;
  let durationMs = null;
  let year = null;
  for (const run of Array.isArray(runs) ? runs : []) {
    const text = swText(run?.text);
    if (!text || text === "•" || text === "·" || text === "," || text === "&" || text === " & ") continue;
    const browse = run?.navigationEndpoint?.browseEndpoint;
    const pageType = browse?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType;
    if (browse?.browseId && (pageType === "MUSIC_PAGE_TYPE_ARTIST" || browse.browseId.startsWith("UC"))) {
      artists.push({ id: browse.browseId, name: text });
    } else if (browse?.browseId && (pageType === "MUSIC_PAGE_TYPE_ALBUM" || browse.browseId.startsWith("MPREb"))) {
      album = { id: browse.browseId, title: text };
    } else if (/^\d+(?::\d{2}){1,2}$/.test(text)) {
      durationMs = ytParseDurationMs(text);
    } else if (/^(19|20)\d{2}$/.test(text)) {
      year = Number(text);
    }
  }
  return { artists, album, durationMs, year };
}

function ytParseListItem(renderer, fallbackAlbum = null) {
  if (!renderer) return null;
  const cols = renderer.flexColumns || [];
  const fixedCols = renderer.fixedColumns || [];
  const titleCol = cols[0]?.musicResponsiveListItemFlexColumnRenderer?.text;
  const subCol = cols[1]?.musicResponsiveListItemFlexColumnRenderer?.text;
  const thirdCol = cols[2]?.musicResponsiveListItemFlexColumnRenderer?.text;
  const fixedText = ytRunsText(fixedCols[0]?.musicResponsiveListItemFixedColumnRenderer?.text);

  const title = ytRunsText(titleCol);
  const titleRun = titleCol?.runs?.[0];
  const watch = ytWatchEndpoint(renderer) || titleRun?.navigationEndpoint?.watchEndpoint;
  const browse = ytBrowseEndpoint(renderer) || titleRun?.navigationEndpoint?.browseEndpoint;
  const pageType = browse?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType;
  const videoId = watch?.videoId || renderer.playlistItemData?.videoId || null;
  const setVideoId = renderer.playlistItemData?.playlistSetVideoId || null;
  const artwork = ytThumbnails(renderer.thumbnail);
  const explicit = Boolean(
    (renderer.badges || []).some((b) => b?.musicInlineBadgeRenderer?.icon?.iconType === "MUSIC_EXPLICIT_BADGE")
  );

  const meta1 = ytExtractArtistsAndMeta(subCol?.runs || []);
  const meta2 = ytExtractArtistsAndMeta(thirdCol?.runs || []);
  let artists = meta1.artists.length ? meta1.artists : meta2.artists;
  if (!artists.length) {
    const rawSub = ytRunsText(subCol)
      .split(/\s*[•·]\s*/)
      .map((s) => s.trim())
      .filter((s) => s && !/^(Song|Video|Album|Single|EP|Artist|Playlist|Podcast|\d+:\d{2}|\d+\s+plays?|\d+\s+views?)$/i.test(s));
    if (rawSub[0]) artists = [{ id: null, name: rawSub[0] }];
  }
  if (!artists.length) artists = [{ id: null, name: "Unknown Artist" }];

  if (videoId) {
    const durationMs = ytParseDurationMs(fixedText) ?? meta1.durationMs ?? meta2.durationMs;
    const isVideo = ytHasRealVideo(ytMusicVideoType(watch));
    const track = {
      id: String(videoId),
      title: title || "Untitled",
      artists,
      album: meta1.album || meta2.album || fallbackAlbum || undefined,
      durationMs,
      year: meta1.year || meta2.year || undefined,
      explicit,
      artwork: artwork ? { ...artwork, aspect: isVideo ? "wide" : "square" } : undefined,
      availableKinds: isVideo ? ["audio", "video"] : ["audio"],
      playable: true,
      lyricsHint: "unknown",
      opaque: setVideoId ? { setVideoId } : undefined
    };
    return { type: "track", track, entryId: setVideoId, isVideo };
  }

  if (browse?.browseId) {
    const id = String(browse.browseId);
    if (pageType === "MUSIC_PAGE_TYPE_ARTIST" || id.startsWith("UC")) {
      return {
        type: "artist",
        artist: { id, name: title || "Unknown Artist", artwork: ytThumbnails(renderer.thumbnail, "circle") }
      };
    }
    if (pageType === "MUSIC_PAGE_TYPE_ALBUM" || id.startsWith("MPREb")) {
      return {
        type: "album",
        album: {
          id,
          title: title || "Untitled",
          artists,
          type: "album",
          year: meta1.year || undefined,
          explicit,
          artwork
        }
      };
    }
    if (pageType === "MUSIC_PAGE_TYPE_PLAYLIST" || id.startsWith("VL") || id.startsWith("PL") || id.startsWith("RDCLAK")) {
      return {
        type: "playlist",
        playlist: {
          id: id.startsWith("VL") ? id.slice(2) : id,
          name: title || "Untitled Playlist",
          readonly: true,
          kind: id.startsWith("RD") ? "mix" : "editorial",
          artwork
        }
      };
    }
    return {
      type: "browse",
      browse: { ref: `browse:${id}`, title: title || "Browse", subtitle: ytRunsText(subCol) || undefined, artwork }
    };
  }
  return null;
}

function ytParseTwoRowItem(renderer) {
  if (!renderer) return null;
  const title = ytRunsText(renderer.title);
  const subtitle = ytRunsText(renderer.subtitle);
  const watch = ytWatchEndpoint(renderer);
  const browse = ytBrowseEndpoint(renderer);
  const pageType = browse?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType;
  const meta = ytExtractArtistsAndMeta(renderer.subtitle?.runs || []);
  const artists = meta.artists.length ? meta.artists : [{ id: null, name: subtitle.split(/\s*[•·]\s*/)[0] || "Unknown Artist" }];
  const artwork = ytThumbnails(renderer.thumbnailRenderer || renderer.thumbnail);

  if (watch?.videoId && !browse?.browseId) {
    return {
      type: "track",
      track: {
        id: String(watch.videoId),
        title: title || "Untitled",
        artists,
        album: meta.album || undefined,
        durationMs: meta.durationMs,
        explicit: false,
        artwork,
        availableKinds: ytKinds(ytMusicVideoType(watch)),
        playable: true,
        lyricsHint: "unknown"
      }
    };
  }
  if (browse?.browseId) {
    const id = String(browse.browseId);
    if (pageType === "MUSIC_PAGE_TYPE_ARTIST" || id.startsWith("UC")) {
      return {
        type: "artist",
        artist: { id, name: title || "Unknown Artist", artwork: ytThumbnails(renderer.thumbnailRenderer || renderer.thumbnail, "circle") }
      };
    }
    if (pageType === "MUSIC_PAGE_TYPE_ALBUM" || id.startsWith("MPREb") || id.startsWith("OLAK5uy")) {
      const rawType = subtitle.split(/\s*[•·]\s*/)[0]?.toLowerCase() || "album";
      const type = ["album", "single", "ep", "compilation", "live", "soundtrack"].includes(rawType) ? rawType : "album";
      return {
        type: "album",
        album: { id, title: title || "Untitled", artists, type, year: meta.year || undefined, explicit: false, artwork }
      };
    }
    if (pageType === "MUSIC_PAGE_TYPE_PLAYLIST" || id.startsWith("VL") || id.startsWith("PL") || id.startsWith("RDCLAK")) {
      return {
        type: "playlist",
        playlist: {
          id: id.startsWith("VL") ? id.slice(2) : id,
          name: title || "Untitled Playlist",
          readonly: true,
          kind: id.startsWith("RD") ? "mix" : "user",
          artwork
        }
      };
    }
    const ref = browse.params ? `browse:${id}|${browse.params}` : `browse:${id}`;
    return {
      type: "browse",
      browse: { ref, title: title || "Explore", subtitle: subtitle || undefined, artwork }
    };
  }
  return null;
}

function ytToFeedItem(parsed) {
  if (!parsed) return null;
  if (parsed.type === "track") return { type: "track", track: parsed.track };
  if (parsed.type === "album") return { type: "album", album: parsed.album };
  if (parsed.type === "artist") return { type: "artist", artist: parsed.artist };
  if (parsed.type === "playlist") return { type: "playlist", playlist: parsed.playlist };
  if (parsed.type === "browse") return { type: "browse", browse: parsed.browse };
  return null;
}

function ytFindObjects(root, predicate, out = []) {
  if (!root || typeof root !== "object") return out;
  if (predicate(root)) out.push(root);
  if (Array.isArray(root)) {
    for (const item of root) ytFindObjects(item, predicate, out);
  } else {
    for (const value of Object.values(root)) ytFindObjects(value, predicate, out);
  }
  return out;
}

function ytExtractContinuation(root) {
  const nodes = ytFindObjects(root, (o) => Boolean(o.nextContinuationData?.continuation));
  return nodes[0]?.nextContinuationData?.continuation || null;
}

function ytBrowseRef(endpoint) {
  const browseId = endpoint?.browseId;
  const params = endpoint?.params;
  if (!params && !browseId) return null;
  if (params && (!browseId || browseId === "FEmusic_home")) return `params:${params}`;
  return params ? `browse:${browseId}|${params}` : `browse:${browseId}`;
}

function ytArgbToHex(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return undefined;
  return `#${(n & 0xffffff).toString(16).padStart(6, "0")}`;
}

function ytParseNavigationButton(renderer) {
  const title = ytRunsText(renderer?.buttonText);
  const ref = ytBrowseRef(renderer?.clickCommand?.browseEndpoint);
  if (!title || !ref) return null;
  const color = ytArgbToHex(renderer?.solid?.leftStripeColor);
  return { type: "browse", browse: color ? { ref, title, color } : { ref, title } };
}

function ytParseShelves(root, { includeChips = true } = {}) {
  const sections = [];
  if (includeChips) {
    const chips = ytFindObjects(root, (o) => Boolean(o.chipCloudChipRenderer))
      .map((o) => o.chipCloudChipRenderer)
      .map((chip) => {
        const title = ytRunsText(chip.text);
        const ref = ytBrowseRef(chip.navigationEndpoint?.browseEndpoint);
        if (!title || !ref) return null;
        return { type: "browse", browse: { ref, title } };
      })
      .filter(Boolean);

    if (chips.length) {
      sections.push({
        id: "moods",
        title: "Moods & Genres",
        layout: "chips",
        items: chips.slice(0, 50),
        more: { ref: "browse:FEmusic_moods_and_genres", title: "See all" }
      });
    }
  }

  const shelfContainers = ytFindObjects(
    root,
    (o) => Boolean(o.musicCarouselShelfRenderer || o.musicImmersiveCarouselShelfRenderer || o.musicShelfRenderer || o.gridRenderer)
  );

  let idx = 0;
  for (const holder of shelfContainers) {
    if (holder.gridRenderer) {
      const grid = holder.gridRenderer;
      const title = ytRunsText(grid.header?.gridHeaderRenderer?.title) || `Section ${idx + 1}`;
      const items = [];
      let buttons = 0;
      for (const entry of grid.items || []) {
        let feedItem = null;
        if (entry.musicNavigationButtonRenderer) {
          feedItem = ytParseNavigationButton(entry.musicNavigationButtonRenderer);
          if (feedItem) buttons += 1;
        } else if (entry.musicTwoRowItemRenderer) {
          feedItem = ytToFeedItem(ytParseTwoRowItem(entry.musicTwoRowItemRenderer));
        } else if (entry.musicResponsiveListItemRenderer) {
          feedItem = ytToFeedItem(ytParseListItem(entry.musicResponsiveListItemRenderer));
        }
        if (feedItem) items.push(feedItem);
        if (items.length >= 100) break;
      }
      if (items.length) {
        sections.push({
          id: `grid-${idx++}`,
          title,
          layout: buttons === items.length ? "chips" : "grid",
          items
        });
      }
      if (sections.length >= 30) break;
      continue;
    }

    const shelf = holder.musicCarouselShelfRenderer || holder.musicImmersiveCarouselShelfRenderer || holder.musicShelfRenderer;
    const isList = Boolean(holder.musicShelfRenderer);
    const header = shelf.header?.musicCarouselShelfBasicHeaderRenderer || shelf.header?.musicImmersiveHeaderRenderer || shelf;
    const title = ytRunsText(header?.title) || `Section ${idx + 1}`;
    const subtitle = ytRunsText(header?.strapline) || undefined;
    const moreEp =
      header?.moreContentButton?.buttonRenderer?.navigationEndpoint?.browseEndpoint ||
      (header?.title?.runs || []).find((run) => run.navigationEndpoint?.browseEndpoint)?.navigationEndpoint?.browseEndpoint;
    const moreRef = ytBrowseRef(moreEp);
    const more = moreRef
      ? { ref: moreRef, title: ytRunsText(header?.moreContentButton?.buttonRenderer?.text) || "See all" }
      : undefined;

    const items = [];
    for (const entry of shelf.contents || []) {
      const parsed = entry.musicTwoRowItemRenderer
        ? ytParseTwoRowItem(entry.musicTwoRowItemRenderer)
        : entry.musicResponsiveListItemRenderer
          ? ytParseListItem(entry.musicResponsiveListItemRenderer)
          : entry.musicNavigationButtonRenderer
            ? ytParseNavigationButton(entry.musicNavigationButtonRenderer)
            : null;
      const feedItem = parsed?.type === "browse" && parsed.browse?.color ? parsed : ytToFeedItem(parsed);
      if (feedItem) items.push(feedItem);
      if (items.length >= 50) break;
    }

    if (items.length) {
      const allButtons = items.every((i) => i.type === "browse" && !i.browse.artwork);
      sections.push({
        id: `shelf-${idx++}`,
        title,
        subtitle,
        layout: allButtons ? "chips" : isList ? "list" : (holder.musicImmersiveCarouselShelfRenderer ? "hero" : "carousel"),
        items,
        more
      });
    }
    if (sections.length >= 30) break;
  }

  return { sections, nextCursor: ytExtractContinuation(root) };
}

function ytParsePanelTrack(renderer) {
  const videoId = renderer?.videoId || renderer?.navigationEndpoint?.watchEndpoint?.videoId;
  if (!videoId) return null;
  const title = ytRunsText(renderer.title) || "Untitled";
  const meta = ytExtractArtistsAndMeta(renderer.longBylineText?.runs || renderer.shortBylineText?.runs || []);
  const fallbackArtist = ytRunsText(renderer.shortBylineText) || ytRunsText(renderer.longBylineText) || "Unknown Artist";
  const artists = meta.artists.length ? meta.artists : [{ id: null, name: fallbackArtist.split(/\s*[•·]\s*/)[0] || "Unknown Artist" }];
  return {
    id: String(videoId),
    title,
    artists,
    album: meta.album || undefined,
    durationMs: ytParseDurationMs(ytRunsText(renderer.lengthText)) ?? meta.durationMs,
    explicit: Boolean((renderer.badges || []).some((b) => b?.musicInlineBadgeRenderer?.icon?.iconType === "MUSIC_EXPLICIT_BADGE")),
    artwork: ytThumbnails(renderer.thumbnail),
    availableKinds: ytKinds(ytMusicVideoType(renderer?.navigationEndpoint?.watchEndpoint)),
    playable: true,
    lyricsHint: "unknown"
  };
}

// --- Lyrics helpers (LRCLIB + InnerTube MPLY) ---

function ytCleanTitle(title) {
  return swText(title)
    .replace(/\s*[\(\[](?:official\s+(?:music\s+)?(?:video|audio|lyric\s+video|visualizer)|lyrics?|audio|hd|4k|remaster(?:ed)?(?:\s+\d{4})?|feat\.?[^\)\]]*|ft\.?[^\)\]]*)[\)\]]/gi, "")
    .replace(/\s+(?:feat\.?|ft\.?)\s+.+$/i, "")
    .trim();
}

function ytPrimaryArtist(artists) {
  const first = Array.isArray(artists) ? swText(artists[0]?.name ?? artists[0]) : swText(artists);
  return first.split(/,\s*|\s+&\s+/)[0].trim();
}

function ytPickBestLrcCandidate(candidates, title, artist, durationMs) {
  const norm = (s) => swText(s).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const targetTitle = norm(ytCleanTitle(title));
  const targetArtist = norm(ytPrimaryArtist(artist));
  const targetSec = durationMs ? durationMs / 1000 : null;

  let best = null;
  let bestScore = Infinity;
  for (const item of Array.isArray(candidates) ? candidates : []) {
    if (!item?.syncedLyrics && !item?.plainLyrics) continue;
    const itemSec = swNumber(item.duration);
    if (targetSec != null && itemSec != null && Math.abs(targetSec - itemSec) > 5) continue;

    let score = 0;
    if (item.syncedLyrics) score -= 100;
    if (targetSec != null && itemSec != null) score += Math.abs(targetSec - itemSec) * 4;
    if (norm(ytCleanTitle(item.trackName)) !== targetTitle) score += 25;
    if (norm(ytPrimaryArtist(item.artistName)) !== targetArtist) score += 25;
    if (score < bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return best;
}

async function ytFetchLrclib(title, artist, album, durationMs) {
  const cleanTitle = ytCleanTitle(title);
  const primaryArtist = ytPrimaryArtist(artist);
  if (!cleanTitle || !primaryArtist) return null;
  const headers = { "User-Agent": "Soundwave/1.0 (soundwave.media.v1)", Accept: "application/json" };

  try {
    const getUrl = swSafeUrl("https://lrclib.net", "/api/get", {
      track_name: cleanTitle,
      artist_name: primaryArtist,
      album_name: swText(album) || undefined,
      duration: durationMs ? Math.round(durationMs / 1000) : undefined
    });
    const res = await host.http.fetch({ url: getUrl, method: "GET", headers, responseType: "json", timeoutMs: 8000 });
    const status = res.status ?? 200;
    const body = res.json !== undefined ? res.json : res.body;
    if (status >= 200 && status < 300 && body && (body.syncedLyrics || body.plainLyrics)) {
      const picked = ytPickBestLrcCandidate([body], cleanTitle, primaryArtist, durationMs);
      if (picked) return picked;
    }
  } catch {
    // Continue to search fallback
  }

  try {
    const searchUrl = swSafeUrl("https://lrclib.net", "/api/search", {
      track_name: cleanTitle,
      artist_name: primaryArtist
    });
    const res = await host.http.fetch({ url: searchUrl, method: "GET", headers, responseType: "json", timeoutMs: 8000 });
    const status = res.status ?? 200;
    const body = res.json !== undefined ? res.json : res.body;
    if (status >= 200 && status < 300 && Array.isArray(body)) {
      return ytPickBestLrcCandidate(body, cleanTitle, primaryArtist, durationMs);
    }
  } catch {
    // Continue to InnerTube fallback
  }
  return null;
}

// --- Stream Resolution helpers ---

function ytBackoffKey(profileId) {
  return `ytm.backoff.${profileId}`;
}

function ytIsBackedOff(profileId) {
  const entry = ytStorageGet(ytBackoffKey(profileId), "cache");
  return Boolean(entry && typeof entry.until === "number" && entry.until > ytNowMs());
}

function ytMarkBackedOff(profileId) {
  ytStorageSet(ytBackoffKey(profileId), { until: ytNowMs() + YTM_BACKOFF_MS }, "cache", YTM_BACKOFF_TTL_SEC);
}

function ytClassifyPlayability(playability, httpStatus = null) {
  const status = String(playability?.status || "").toUpperCase();
  const reason = String(playability?.reason || playability?.errorScreen?.playerErrorMessageRenderer?.reason?.simpleText || "");
  const lower = reason.toLowerCase();
  if (httpStatus === 429 || lower.includes("bot") || lower.includes("confirm you")) {
    return { rank: 3, code: "BOT_CHALLENGE", message: reason || "Verification challenge required.", reason: "other" };
  }
  if (status === "LOGIN_REQUIRED" || status === "AGE_CHECK_REQUIRED" || lower.includes("sign in")) {
    return { rank: 2, code: "AUTH_REQUIRED", message: reason || "Sign in required for playback.", reason: status === "AGE_CHECK_REQUIRED" ? "age_restricted" : "subscription" };
  }
  if (lower.includes("country") || lower.includes("region") || lower.includes("not available in your")) {
    return { rank: 1, code: "REGION_UNAVAILABLE", message: reason || "Unavailable in this region.", reason: "region" };
  }
  return { rank: 0, code: "CONTENT_UNAVAILABLE", message: reason || `Playback unavailable (${status || httpStatus || "unknown"}).`, reason: "not_streamable" };
}

function ytExtractAudioStreams(streamingData, ctx, quality) {
  const excluded = new Set(ctx?.device?.excludeCodecs || []);
  const adaptive = Array.isArray(streamingData?.adaptiveFormats) ? streamingData.adaptiveFormats : [];
  const streams = [];

  for (const f of adaptive) {
    const itag = Number(f.itag);
    const mime = String(f.mimeType || "").toLowerCase();
    if (!f.url || YTM_REJECTED_ITAGS.has(itag)) continue;
    if (mime.includes("webm") || mime.includes("opus") || mime.includes("vorbis")) continue;
    if (!YTM_AAC_ITAGS.has(itag) && !mime.startsWith("audio/mp4")) continue;
    const codec = itag === 139 || mime.includes("mp4a.40.5") ? "he_aac" : "aac";
    if (excluded.has(codec)) continue;
    const bitrateKbps = Math.max(1, Math.round((Number(f.averageBitrate || f.bitrate) || 128000) / 1000));
    streams.push({
      id: `itag-${itag}`,
      url: f.url,
      delivery: "direct",
      container: "m4a",
      codec,
      bitrateKbps,
      sampleRateHz: swNumber(f.audioSampleRate),
      channels: swNumber(f.audioChannels, 2),
      lossless: false,
      contentLength: swNumber(f.contentLength)
    });
  }

  // Fallback to muxed progressive MP4 (e.g. itag 18) if no adaptive audio streams were returned
  if (!streams.length && !excluded.has("aac")) {
    for (const f of Array.isArray(streamingData?.formats) ? streamingData.formats : []) {
      const itag = Number(f.itag);
      const mime = String(f.mimeType || "").toLowerCase();
      if (!f.url || !mime.startsWith("video/mp4") || YTM_REJECTED_ITAGS.has(itag)) continue;
      streams.push({
        id: `prog-audio-${itag}`,
        url: f.url,
        delivery: "direct",
        container: "mp4",
        codec: "aac",
        bitrateKbps: itag === 22 ? 192 : 96,
        sampleRateHz: swNumber(f.audioSampleRate, 44100),
        channels: swNumber(f.audioChannels, 2),
        lossless: false,
        contentLength: swNumber(f.contentLength)
      });
    }
  }

  const cap = swNumber(quality?.maxAudioBitrateKbps);
  streams.sort((a, b) => {
    if (cap != null) {
      const aUnder = a.bitrateKbps <= cap;
      const bUnder = b.bitrateKbps <= cap;
      if (aUnder !== bUnder) return aUnder ? -1 : 1;
    }
    return b.bitrateKbps - a.bitrateKbps;
  });
  return streams.slice(0, 12);
}

function ytExtractVideoStreams(streamingData, ctx, quality) {
  const excluded = new Set(ctx?.device?.excludeCodecs || []);
  const allowedVideo = new Set(ctx?.device?.videoCodecs || ["h264", "hevc"]);
  const maxHeight = swNumber(quality?.maxVideoHeight) ?? swNumber(ctx?.device?.maxVideoHeight);
  const formats = Array.isArray(streamingData?.formats) ? streamingData.formats : [];
  const streams = [];

  for (const f of formats) {
    const itag = Number(f.itag);
    const mime = String(f.mimeType || "").toLowerCase();
    if (!f.url || YTM_REJECTED_ITAGS.has(itag)) continue;
    if (!mime.startsWith("video/mp4") && !YTM_MUXED_VIDEO_ITAGS.has(itag)) continue;
    const videoCodec = mime.includes("hvc1") || mime.includes("hev1") ? "hevc" : "h264";
    if (!allowedVideo.has(videoCodec) || excluded.has(videoCodec) || excluded.has("aac")) continue;
    const height = swNumber(f.height, itag === 22 ? 720 : 360);
    if (maxHeight != null && height != null && height > maxHeight) continue;
    streams.push({
      id: `itag-${itag}`,
      url: f.url,
      delivery: "direct",
      container: "mp4",
      videoCodec,
      audioCodec: "aac",
      hasAudio: true,
      width: swNumber(f.width, itag === 22 ? 1280 : 640),
      height,
      frameRate: swNumber(f.fps, 30),
      bitrateKbps: Math.max(1, Math.round((Number(f.averageBitrate || f.bitrate) || (itag === 22 ? 2000000 : 600000)) / 1000)),
      contentLength: swNumber(f.contentLength)
    });
  }

  streams.sort((a, b) => (b.height || 0) - (a.height || 0) || b.bitrateKbps - a.bitrateKbps);
  return streams.slice(0, 12);
}

function ytExtractRawLoudness(playerResponse) {
  // Normative ABI §5.9: report raw loudness only; NEVER add preamp or host headroom.
  const cfg = playerResponse?.playerConfig?.audioConfig;
  if (!cfg) return null;
  if (cfg.loudnessDb != null && Number.isFinite(Number(cfg.loudnessDb))) {
    return { relativeDb: Number(cfg.loudnessDb), referenceLufs: -14.0 };
  }
  if (cfg.perceptualLoudnessDb != null && Number.isFinite(Number(cfg.perceptualLoudnessDb))) {
    return { relativeDb: Number(cfg.perceptualLoudnessDb) + 14.0, referenceLufs: -14.0 };
  }
  return null;
}

function ytMediaHeaders(profile, session) {
  const headers = { "User-Agent": profile.userAgent };
  if (profile.origin) {
    headers.Origin = profile.origin;
    headers.Referer = profile.referer;
  }
  if (profile.loginSupported && session.linked && session.cookie) {
    headers.Cookie = session.cookie;
  }
  return headers;
}

function ytTrackFromVideoDetails(videoDetails, fallbackId) {
  if (!videoDetails) return null;
  const durationSec = swNumber(videoDetails.lengthSeconds);
  return {
    id: String(videoDetails.videoId || fallbackId),
    title: swText(videoDetails.title, "Untitled"),
    artists: [{ id: videoDetails.channelId || null, name: swText(videoDetails.author, "Unknown Artist") }],
    durationMs: durationSec != null ? Math.round(durationSec * 1000) : null,
    explicit: false,
    artwork: ytThumbnails(videoDetails.thumbnail),
    availableKinds: ytVideoDetailsKinds(videoDetails),
    playable: true,
    lyricsHint: "unknown"
  };
}

function ytMakeCpn() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const hex = host.crypto.randomHex(16);
  let out = "";
  for (let i = 0; i < 16; i++) {
    out += chars[parseInt(hex.slice(i * 2, i * 2 + 2), 16) % chars.length];
  }
  return out;
}

async function ytPingPlaybackTracking(rawUrl, session, playlistId = null) {
  if (!rawUrl || !session.linked) return;
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    return;
  }
  if (url.hostname === "s.youtube.com" || url.hostname === "www.youtube.com") {
    url.hostname = "music.youtube.com";
  }
  url.searchParams.set("ver", "2");
  url.searchParams.set("c", "WEB_REMIX");
  url.searchParams.set("cpn", ytMakeCpn());
  if (playlistId) url.searchParams.set("list", playlistId);

  const headers = ytBuildHeaders(YTM_PROFILES.WEB_REMIX, session, true);
  delete headers["Content-Type"];
  await host.http.fetch({
    url: url.toString(),
    method: "GET",
    headers,
    responseType: "none",
    timeoutMs: 8000
  });
}

// --- Playlist reorder helper ---

function ytStripVl(id) {
  const s = String(id || "");
  return s.startsWith("VL") ? s.slice(2) : s;
}

function ytEnsureVl(id) {
  const s = String(id || "");
  return s.startsWith("VL") ? s : `VL${s}`;
}

function ytComputeMoveActions(currentEntries, op) {
  const list = currentEntries.map((e) => ({ entryId: e.entryId, trackId: e.track.id }));
  let from = Number.isInteger(op.fromIndex) ? op.fromIndex : -1;
  if (from < 0 && op.entryId) from = list.findIndex((e) => e.entryId === op.entryId);
  if (from < 0 && op.trackId) from = list.findIndex((e) => e.trackId === op.trackId);
  if (from < 0 || from >= list.length) return { actions: [], entries: currentEntries };

  const updated = [...currentEntries];
  const [moved] = updated.splice(from, 1);

  let to = Number.isInteger(op.toIndex) ? op.toIndex : -1;
  if (to < 0) {
    if (op.afterEntryId === null) to = 0;
    else if (op.afterEntryId) {
      const idx = updated.findIndex((e) => e.entryId === op.afterEntryId);
      to = idx >= 0 ? idx + 1 : updated.length;
    } else {
      to = updated.length;
    }
  }
  to = Math.max(0, Math.min(updated.length, to));
  if (to === from) return { actions: [], entries: currentEntries };

  const successor = updated[to] || null;
  updated.splice(to, 0, moved);

  const action = {
    action: "ACTION_MOVE_VIDEO_BEFORE",
    setVideoId: moved.entryId
  };
  if (successor) action.movedSetVideoIdSuccessor = successor.entryId;
  return { actions: [action], entries: updated };
}

// --- Provider export ---

export default {
  manifest: () => YTM_MANIFEST,

  getAuthSpec: () => ytAuthSpec(),

  async completeWebAuth({ cookies = [], probes = {} }, ctx) {
    const cookieHeader = ytBuildCookieHeader(cookies);
    const sapisid = ytExtractSapisid(cookieHeader);
    if (!cookieHeader || !sapisid) {
      swFail("AUTH_INVALID_CREDENTIALS", "Missing required Google authentication cookies (SAPISID / __Secure-3PAPISID).");
    }

    let visitorData = swText(probes?.visitorData) || null;
    if (!visitorData) visitorData = await ytFetchSwJsVisitorData();
    const dataSyncId = ytNormalizeDataSyncId(probes?.dataSyncId);
    const poToken = swText(probes?.poToken) || null;

    const session = { mode: "web", linked: true, cookie: cookieHeader, sapisid, visitorData, dataSyncId, poToken };
    const menu = await ytInnerTube("account/account_menu", { deviceTheme: "DEVICE_THEME_SUPPORTED" }, { profileId: "WEB_REMIX", session }, ctx);

    const header = ytFindObjects(menu, (o) => Boolean(o.activeAccountHeaderRenderer))[0]?.activeAccountHeaderRenderer;
    const displayName = ytRunsText(header?.accountName) || "YouTube Music User";
    const handle = ytRunsText(header?.channelHandle) || ytRunsText(header?.email) || "";
    const avatar = ytThumbnails(header?.accountPhoto, "circle") || null;

    if (!visitorData && menu?.responseContext?.visitorData) visitorData = menu.responseContext.visitorData;

    await ytSecretSet("mode", "web", { syncToWatch: true });
    await ytSecretSet("cookie", cookieHeader, { syncToWatch: true });
    if (visitorData) await ytSecretSet("visitorData", visitorData, { syncToWatch: true });
    if (dataSyncId) await ytSecretSet("dataSyncId", dataSyncId, { syncToWatch: true });
    if (poToken) await ytSecretSet("poToken", poToken, { syncToWatch: true });

    const identitySeed = handle || dataSyncId || displayName;
    const accountId = `ytm:${host.crypto.sha256Hex(identitySeed).slice(0, 24)}`;
    return {
      status: "authenticated",
      account: {
        accountId,
        displayName,
        detail: handle || "YouTube Music",
        avatar
      }
    };
  },

  async authenticate({ profileId = "guest" } = {}, ctx) {
    if (profileId !== "guest") {
      swFail("INVALID_ARGUMENT", "Use web sign-in or guest profile.");
    }
    let visitorData = await ytFetchSwJsVisitorData();
    if (!visitorData) {
      try {
        const home = await ytInnerTube(
          "browse",
          { browseId: "FEmusic_home" },
          { profileId: "WEB_REMIX", setLogin: false, session: { linked: false, visitorData: null } },
          ctx
        );
        visitorData = home?.responseContext?.visitorData || null;
      } catch {
        visitorData = null;
      }
    }

    await ytSecretSet("mode", "guest", { syncToWatch: true });
    await ytSecretDelete("cookie");
    await ytSecretDelete("dataSyncId");
    await ytSecretDelete("poToken");
    if (visitorData) await ytSecretSet("visitorData", visitorData, { syncToWatch: true });

    let installGuestId = ytStorageGet("guestAccountId", "extension");
    if (!installGuestId) {
      installGuestId = `guest-${host.crypto.randomHex(8)}`;
      ytStorageSet("guestAccountId", installGuestId, "extension");
    }

    return {
      status: "authenticated",
      account: {
        accountId: installGuestId,
        displayName: "Guest",
        detail: "YouTube Music"
      }
    };
  },

  async logout() {
    for (const key of ["mode", "cookie", "visitorData", "dataSyncId", "poToken"]) {
      await ytSecretDelete(key);
    }
    return {};
  },

  async getCapabilities() {
    const session = await ytLoadSession();
    const linked = session.linked;
    return {
      ttlSec: 86400,
      catalog: {
        home: true,
        browse: true,
        albums: { sorts: ["newest", "alphabetical"], filters: [] },
        artists: { sorts: ["alphabetical"], albumArtistsOnly: false },
        artistInfo: false,
        songs: { sorts: ["newest"], filters: [] },
        genres: true,
        videos: true
      },
      playlists: {
        read: true,
        create: linked,
        delete: linked,
        rename: linked,
        describe: linked,
        setPublic: linked,
        add: linked,
        addAtPosition: false,
        remove: linked,
        reorder: linked,
        duplicates: false,
        revisions: false,
        maxEntries: null
      },
      favorites: { kinds: linked ? ["track"] : [], write: linked, rating: false },
      search: { kinds: ["track", "album", "artist", "playlist", "video"], suggestions: true, isrc: false, scopedPaging: true },
      discovery: { autoMix: true },
      media: {
        playbackMode: "stream",
        audio: true,
        video: true,
        hls: true,
        transcoding: false,
        // Offline downloads are disallowed by service terms (ABI §1.4 / §8.6.2: offline.allowed = false).
        downloads: false,
        lyrics: "synced"
      },
      tracking: { scrobble: linked, nowPlaying: false, reportPlayback: linked, playQueueSync: "none" },
      bridge: { target: true },
      limits: { pageSizeMax: 100 }
    };
  },

  async getHomeFeed({ cursor = null } = {}, ctx) {
    const body = cursor ? { continuation: cursor } : { browseId: "FEmusic_home" };
    const data = await ytInnerTube("browse", body, { profileId: "WEB_REMIX" }, ctx);
    const { sections, nextCursor } = ytParseShelves(data, { includeChips: !cursor });
    if (cursor) {
      for (const section of sections) section.id = `${section.id}-${String(cursor).slice(-8)}`;
    }
    return { sections, nextCursor, cache: { ttlSec: 180 } };
  },

  async getBrowsePage({ ref, cursor = null } = {}, ctx) {
    if (!ref && !cursor) swFail("INVALID_ARGUMENT", "Browse reference is required.");
    let body;
    if (cursor) {
      body = { continuation: cursor };
    } else if (String(ref).startsWith("params:")) {
      body = { browseId: "FEmusic_home", params: String(ref).slice("params:".length) };
    } else if (String(ref).startsWith("browse:")) {
      const rest = String(ref).slice("browse:".length);
      const sep = rest.indexOf("|");
      body = sep >= 0 ? { browseId: rest.slice(0, sep), params: rest.slice(sep + 1) } : { browseId: rest };
    } else {
      body = { browseId: String(ref) };
    }
    const data = await ytInnerTube("browse", body, { profileId: "WEB_REMIX" }, ctx);
    const header =
      data?.header?.musicHeaderRenderer ||
      data?.header?.musicVisualHeaderRenderer ||
      data?.header?.musicDetailHeaderRenderer ||
      null;
    // Filter chips on a browse page just repeat the home chip row; drop them.
    const { sections, nextCursor } = ytParseShelves(data, { includeChips: false });
    if (cursor) {
      for (const section of sections) section.id = `${section.id}-${String(cursor).slice(-8)}`;
    }
    return {
      title: ytRunsText(header?.title) || "",
      subtitle: ytRunsText(header?.subtitle) || null,
      header: { artwork: ytThumbnails(header?.thumbnail) || null },
      sections,
      nextCursor
    };
  },

  async getAlbums({ page = {} } = {}, ctx) {
    const session = await ytLoadSession();
    const browseId = session.linked ? "FEmusic_liked_albums" : "FEmusic_new_releases_albums";
    const body = page.cursor ? { continuation: page.cursor } : { browseId };
    const data = await ytInnerTube("browse", body, { profileId: "WEB_REMIX", session }, ctx);
    const twoRows = ytFindObjects(data, (o) => Boolean(o.musicTwoRowItemRenderer))
      .map((o) => ytParseTwoRowItem(o.musicTwoRowItemRenderer))
      .filter((x) => x?.type === "album")
      .map((x) => x.album);
    const listItems = ytFindObjects(data, (o) => Boolean(o.musicResponsiveListItemRenderer))
      .map((o) => ytParseListItem(o.musicResponsiveListItemRenderer))
      .filter((x) => x?.type === "album")
      .map((x) => x.album);
    const items = [...twoRows, ...listItems].slice(0, Math.min(100, page.limit || 50));
    return { items, nextCursor: ytExtractContinuation(data) };
  },

  async getAlbum({ id } = {}, ctx) {
    if (!id) swFail("INVALID_ARGUMENT", "Album ID is required.");
    const browseId = String(id).startsWith("OLAK5uy") ? `VL${id}` : String(id);
    const data = await ytInnerTube("browse", { browseId }, { profileId: "WEB_REMIX" }, ctx);
    const header =
      data?.header?.musicDetailHeaderRenderer ||
      ytFindObjects(data, (o) => Boolean(o.musicResponsiveHeaderRenderer))[0]?.musicResponsiveHeaderRenderer;
    if (!header) swFail("NOT_FOUND", "Album not found.");

    const title = ytRunsText(header.title) || "Untitled Album";
    const meta = ytExtractArtistsAndMeta(header.subtitle?.runs || header.straplineTextOne?.runs || []);
    const artists = meta.artists.length ? meta.artists : [{ id: null, name: ytRunsText(header.straplineTextOne) || "Unknown Artist" }];
    const artwork = ytThumbnails(header.thumbnail);
    const albumRef = { id: String(id), title };

    const tracks = ytFindObjects(data, (o) => Boolean(o.musicResponsiveListItemRenderer))
      .map((o) => ytParseListItem(o.musicResponsiveListItemRenderer, albumRef))
      .filter((x) => x?.type === "track")
      .map((x, idx) => ({ ...x.track, trackNumber: idx + 1, artwork: x.track.artwork || artwork }));

    const album = {
      id: String(id),
      title,
      artists,
      type: "album",
      year: meta.year || undefined,
      trackCount: tracks.length,
      explicit: false,
      artwork
    };
    return { album, tracks, discTitles: {}, moreByArtist: [] };
  },

  async getArtists({ page = {} } = {}, ctx) {
    const session = await ytLoadSession();
    if (!session.linked) return { items: [], nextCursor: null };
    const body = page.cursor ? { continuation: page.cursor } : { browseId: "FEmusic_library_corpus_track_artists" };
    const data = await ytInnerTube("browse", body, { profileId: "WEB_REMIX", session }, ctx);
    const items = ytFindObjects(data, (o) => Boolean(o.musicResponsiveListItemRenderer))
      .map((o) => ytParseListItem(o.musicResponsiveListItemRenderer))
      .filter((x) => x?.type === "artist")
      .map((x) => x.artist);
    return { items: items.slice(0, Math.min(100, page.limit || 100)), nextCursor: ytExtractContinuation(data) };
  },

  async getArtist({ id } = {}, ctx) {
    if (!id) swFail("INVALID_ARGUMENT", "Artist ID is required.");
    const data = await ytInnerTube("browse", { browseId: String(id) }, { profileId: "WEB_REMIX" }, ctx);
    const header = data?.header?.musicImmersiveHeaderRenderer || data?.header?.musicVisualHeaderRenderer;
    const artist = {
      id: String(id),
      name: ytRunsText(header?.title) || "Unknown Artist",
      artwork: ytThumbnails(header?.thumbnail, "circle")
    };
    const { sections } = ytParseShelves(data);
    const topTracks = [];
    const albums = [];
    const singles = [];
    const videos = [];
    const related = [];

    for (const section of sections) {
      const lower = section.title.toLowerCase();
      for (const item of section.items) {
        if (item.type === "track") {
          if (lower.includes("video")) videos.push(item.track);
          else if (topTracks.length < 20) topTracks.push(item.track);
        } else if (item.type === "album") {
          if (lower.includes("single")) singles.push(item.album);
          else albums.push(item.album);
        } else if (item.type === "artist") {
          related.push(item.artist);
        }
      }
    }
    return { artist, albums, singles, appearsOn: [], topTracks: topTracks.slice(0, 20), videos: videos.slice(0, 20), related, sections: [] };
  },

  async getSongs({ page = {} } = {}, ctx) {
    const session = await ytLoadSession();
    const browseId = session.linked ? "VLLM" : "FEmusic_home";
    const body = page.cursor ? { continuation: page.cursor } : { browseId };
    const data = await ytInnerTube("browse", body, { profileId: "WEB_REMIX", session }, ctx);
    const tracks = ytFindObjects(data, (o) => Boolean(o.musicResponsiveListItemRenderer))
      .map((o) => ytParseListItem(o.musicResponsiveListItemRenderer))
      .filter((x) => x?.type === "track")
      .map((x) => x.track);
    return { items: tracks.slice(0, Math.min(100, page.limit || 50)), nextCursor: ytExtractContinuation(data) };
  },

  async getGenres({ page = {} } = {}, ctx) {
    const data = await ytInnerTube("browse", { browseId: "FEmusic_moods_and_genres" }, { profileId: "WEB_REMIX" }, ctx);
    const { sections } = ytParseShelves(data, { includeChips: false });
    const chips = sections.filter((s) => s.layout === "chips").flatMap((s) => s.items);
    const genres = chips
      .filter((i) => i.type === "browse")
      .map((i) => ({ id: i.browse.ref, name: i.browse.title, artwork: null }));
    return { items: genres.slice(0, Math.min(200, page.limit || 200)), nextCursor: null };
  },

  async getSongsByGenre({ genreId, page = {} } = {}, ctx) {
    const browse = await this.getBrowsePage({ ref: genreId, cursor: page.cursor }, ctx);
    const tracks = [];
    for (const section of browse.sections) {
      for (const item of section.items) {
        if (item.type === "track") tracks.push(item.track);
      }
    }
    // Mood/genre category pages are mostly playlists: fall back to the first playlist's tracks.
    if (!tracks.length && !page.cursor) {
      const playlist = browse.sections.flatMap((s) => s.items).find((i) => i.type === "playlist")?.playlist;
      if (playlist && typeof this.getPlaylist === "function") {
        const detail = await this.getPlaylist({ id: playlist.id }, ctx).catch(() => null);
        for (const entry of detail?.entries || []) if (entry?.track || entry?.id) tracks.push(entry.track || entry);
      }
    }
    return { items: tracks.slice(0, Math.min(100, page.limit || 50)), nextCursor: browse.nextCursor };
  },

  async getPlaylists({ page = {} } = {}, ctx) {
    const session = await ytLoadSession();
    if (!session.linked) return { items: [], nextCursor: null };
    const body = page.cursor ? { continuation: page.cursor } : { browseId: "FEmusic_liked_playlists" };
    const data = await ytInnerTube("browse", body, { profileId: "WEB_REMIX", session }, ctx);
    const items = [];
    for (const node of ytFindObjects(data, (o) => Boolean(o.musicTwoRowItemRenderer))) {
      const r = node.musicTwoRowItemRenderer;
      const browseId = ytBrowseEndpoint(r)?.browseId;
      if (!browseId || YTM_EXCLUDED_PLAYLISTS.has(browseId)) continue;
      const parsed = ytParseTwoRowItem(r);
      if (parsed?.type === "playlist") {
        items.push({ ...parsed.playlist, readonly: false, kind: "user" });
      }
    }
    return { items: items.slice(0, Math.min(100, page.limit || 100)), nextCursor: ytExtractContinuation(data) };
  },

  async getPlaylist({ id, cursor = null, limit = 200 } = {}, ctx) {
    if (!id) swFail("INVALID_ARGUMENT", "Playlist ID is required.");
    const body = cursor ? { continuation: cursor } : { browseId: ytEnsureVl(id) };
    const data = await ytInnerTube("browse", body, { profileId: "WEB_REMIX" }, ctx);
    const editableHeader = ytFindObjects(data, (o) => Boolean(o.musicEditablePlaylistDetailHeaderRenderer))[0]?.musicEditablePlaylistDetailHeaderRenderer;
    const header =
      editableHeader?.header?.musicDetailHeaderRenderer ||
      editableHeader?.header?.musicResponsiveHeaderRenderer ||
      data?.header?.musicDetailHeaderRenderer ||
      ytFindObjects(data, (o) => Boolean(o.musicResponsiveHeaderRenderer))[0]?.musicResponsiveHeaderRenderer;

    const readonly = !editableHeader;
    const entries = [];
    let idx = 0;
    for (const node of ytFindObjects(data, (o) => Boolean(o.musicResponsiveListItemRenderer))) {
      const parsed = ytParseListItem(node.musicResponsiveListItemRenderer);
      if (parsed?.type === "track") {
        entries.push({ entryId: parsed.entryId || `${parsed.track.id}#${idx}`, track: parsed.track });
        idx += 1;
        if (entries.length >= limit) break;
      }
    }

    const playlist = {
      id: ytStripVl(id),
      name: ytRunsText(header?.title) || "Playlist",
      description: ytRunsText(header?.description) || null,
      readonly,
      kind: readonly ? "editorial" : "user",
      trackCount: entries.length,
      artwork: ytThumbnails(header?.thumbnail)
    };
    return { playlist, entries, nextCursor: ytExtractContinuation(data) };
  },

  async createPlaylist({ name, description = null, public: isPublic = false, trackIds = [] } = {}, ctx) {
    if (!swText(name)) swFail("INVALID_ARGUMENT", "Playlist name is required.");
    const session = await ytLoadSession();
    if (!session.linked) swFail("AUTH_REQUIRED", "Sign in to create playlists.");
    const res = await ytInnerTube(
      "playlist/create",
      {
        title: swText(name),
        description: swText(description),
        privacyStatus: isPublic ? "PUBLIC" : "PRIVATE",
        videoIds: Array.isArray(trackIds) ? trackIds : []
      },
      { profileId: "WEB_REMIX", session },
      ctx
    );
    const playlistId = swText(res?.playlistId);
    if (!playlistId) swFail("UPSTREAM_ERROR", "YouTube Music did not return a playlist ID.");
    return {
      id: playlistId,
      name: swText(name),
      description: description || null,
      readonly: false,
      public: Boolean(isPublic),
      kind: "user",
      trackCount: Array.isArray(trackIds) ? trackIds.length : 0
    };
  },

  async updatePlaylist({ id, operations = [] } = {}, ctx) {
    if (!id) swFail("INVALID_ARGUMENT", "Playlist ID is required.");
    const session = await ytLoadSession();
    if (!session.linked) swFail("AUTH_REQUIRED", "Sign in to edit playlists.");

    const needsEntries = operations.some((op) => op.op === "move" || (op.op === "remove" && (op.entries || []).some((e) => !e.entryId || !e.trackId)));
    let current = needsEntries ? await this.getPlaylist({ id }, ctx) : null;
    let simulatedEntries = current ? [...current.entries] : [];
    const actions = [];

    for (const op of operations) {
      if (op.op === "rename") {
        actions.push({ action: "ACTION_SET_PLAYLIST_NAME", playlistName: swText(op.name) });
      } else if (op.op === "describe") {
        actions.push({ action: "ACTION_SET_PLAYLIST_DESCRIPTION", playlistDescription: swText(op.description) });
      } else if (op.op === "set_public") {
        actions.push({ action: "ACTION_SET_PLAYLIST_PRIVACY", playlistPrivacy: op.public ? "PUBLIC" : "PRIVATE" });
      } else if (op.op === "add") {
        for (const videoId of op.trackIds || []) {
          actions.push({ action: "ACTION_ADD_VIDEO", addedVideoId: String(videoId), dedupeOption: "DEDUPE_OPTION_SKIP" });
        }
      } else if (op.op === "remove") {
        for (const entry of op.entries || []) {
          const matched = simulatedEntries.find((e) => e.entryId === entry.entryId) || (Number.isInteger(entry.position) ? simulatedEntries[entry.position] : null);
          const setVideoId = entry.entryId || matched?.entryId;
          const removedVideoId = entry.trackId || matched?.track?.id;
          if (setVideoId && removedVideoId) {
            actions.push({ action: "ACTION_REMOVE_VIDEO", setVideoId, removedVideoId });
            simulatedEntries = simulatedEntries.filter((e) => e.entryId !== setVideoId);
          }
        }
      } else if (op.op === "move") {
        const moved = ytComputeMoveActions(simulatedEntries, op);
        actions.push(...moved.actions);
        simulatedEntries = moved.entries;
      }
    }

    if (actions.length) {
      await ytInnerTube(
        "browse/edit_playlist",
        { playlistId: ytStripVl(id), actions },
        { profileId: "WEB_REMIX", session },
        ctx
      );
    }

    const refreshed = await this.getPlaylist({ id }, ctx);
    return { playlist: refreshed.playlist, entries: refreshed.entries };
  },

  async deletePlaylist({ id } = {}, ctx) {
    if (!id) swFail("INVALID_ARGUMENT", "Playlist ID is required.");
    const session = await ytLoadSession();
    if (!session.linked) swFail("AUTH_REQUIRED", "Sign in to delete playlists.");
    await ytInnerTube("playlist/delete", { playlistId: ytStripVl(id) }, { profileId: "WEB_REMIX", session }, ctx);
    return {};
  },

  async getStarred({ kinds = ["track"], cursor = null, limit = 100 } = {}, ctx) {
    const session = await ytLoadSession();
    if (!session.linked || !kinds.includes("track")) {
      return { tracks: [], albums: [], artists: [], nextCursor: null };
    }
    const body = cursor ? { continuation: cursor } : { browseId: "VLLM" };
    const data = await ytInnerTube("browse", body, { profileId: "WEB_REMIX", session }, ctx);
    const tracks = ytFindObjects(data, (o) => Boolean(o.musicResponsiveListItemRenderer))
      .map((o) => ytParseListItem(o.musicResponsiveListItemRenderer))
      .filter((x) => x?.type === "track")
      .map((x) => ({ ...x.track, starred: true }))
      .slice(0, Math.min(100, limit || 100));
    return { tracks, albums: [], artists: [], nextCursor: ytExtractContinuation(data) };
  },

  async setStarred({ items = [], starred = true } = {}, ctx) {
    const session = await ytLoadSession();
    if (!session.linked) swFail("AUTH_REQUIRED", "Sign in to like or unlike tracks.");
    const applied = [];
    const failed = [];
    const endpoint = starred ? "like/like" : "like/removelike";

    for (const item of items) {
      if (item.kind !== "track") {
        failed.push({ kind: item.kind, id: item.id, error: swError("UNSUPPORTED", "Only track likes are supported.") });
        continue;
      }
      try {
        await ytInnerTube(endpoint, { target: { videoId: String(item.id) } }, { profileId: "WEB_REMIX", session }, ctx);
        applied.push(item);
      } catch (err) {
        failed.push({ kind: item.kind, id: item.id, error: { code: err?.code || "UPSTREAM_ERROR", message: err?.message || "Like failed." } });
      }
    }
    return { applied, failed };
  },

  async search({ query, scope = "all", cursor = null, limit = 10 } = {}, ctx) {
    if (!swText(query) && !cursor) swFail("INVALID_ARGUMENT", "Search query is required.");
    const body = cursor
      ? { continuation: cursor }
      : { query: swText(query), ...(scope !== "all" && YTM_SEARCH_PARAMS[scope] ? { params: YTM_SEARCH_PARAMS[scope] } : {}) };
    const data = await ytInnerTube("search", body, { profileId: "WEB_REMIX" }, ctx);

    const tracks = [];
    const albums = [];
    const artists = [];
    const playlists = [];
    const videos = [];
    let top = null;

    const card = ytFindObjects(data, (o) => Boolean(o.musicCardShelfRenderer))[0]?.musicCardShelfRenderer;
    if (card) {
      const watch = ytWatchEndpoint(card) || card.title?.runs?.[0]?.navigationEndpoint?.watchEndpoint;
      const browse = ytBrowseEndpoint(card);
      const title = ytRunsText(card.title);
      const meta = ytExtractArtistsAndMeta(card.subtitle?.runs || []);
      const artwork = ytThumbnails(card.thumbnail);
      if (watch?.videoId) {
        top = {
          type: "track",
          track: {
            id: String(watch.videoId),
            title: title || "Untitled",
            artists: meta.artists.length ? meta.artists : [{ id: null, name: "Unknown Artist" }],
            album: meta.album || undefined,
            durationMs: meta.durationMs,
            explicit: false,
            artwork,
            availableKinds: ytKinds(ytMusicVideoType(watch)),
            playable: true,
            lyricsHint: "unknown"
          }
        };
      } else if (browse?.browseId) {
        const parsedCard = ytParseTwoRowItem({ title: card.title, subtitle: card.subtitle, thumbnail: card.thumbnail, navigationEndpoint: { browseEndpoint: browse } });
        top = ytToFeedItem(parsedCard);
      }
    }

    // Older layouts group results in titled musicShelfRenderer shelves; the current
    // layout puts each result in its own untitled itemSectionRenderer.
    const shelves = ytFindObjects(data, (o) => Boolean(o.musicShelfRenderer || o.itemSectionRenderer));
    const seen = new Set();
    for (const holder of shelves) {
      const shelf = holder.musicShelfRenderer || holder.itemSectionRenderer;
      const shelfTitle = ytRunsText(shelf.title).toLowerCase();
      for (const item of shelf.contents || []) {
        const parsed = ytParseListItem(item.musicResponsiveListItemRenderer);
        if (!parsed) continue;
        const key = `${parsed.type}:${parsed.track?.id || parsed.album?.id || parsed.artist?.id || parsed.playlist?.id || parsed.browse?.ref}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (parsed.type === "track") {
          if (scope === "video" || shelfTitle.includes("video") || parsed.isVideo) {
            videos.push(parsed.track);
          }
          if (scope !== "video") tracks.push(parsed.track);
        } else if (parsed.type === "album") {
          albums.push(parsed.album);
        } else if (parsed.type === "artist") {
          artists.push(parsed.artist);
        } else if (parsed.type === "playlist") {
          playlists.push(parsed.playlist);
        }
      }
    }

    const nextCursor = ytExtractContinuation(data);
    const cap = Math.min(scope === "all" ? 20 : 100, limit || (scope === "all" ? 10 : 50));
    const result = {
      query: swText(query),
      correctedQuery: null,
      top: top || (tracks[0] ? { type: "track", track: tracks[0] } : albums[0] ? { type: "album", album: albums[0] } : artists[0] ? { type: "artist", artist: artists[0] } : null),
      tracks: { items: tracks.slice(0, cap), nextCursor: scope === "track" ? nextCursor : null },
      albums: { items: albums.slice(0, cap), nextCursor: scope === "album" ? nextCursor : null },
      artists: { items: artists.slice(0, cap), nextCursor: scope === "artist" ? nextCursor : null },
      playlists: { items: playlists.slice(0, cap), nextCursor: scope === "playlist" ? nextCursor : null },
      videos: { items: videos.slice(0, cap), nextCursor: scope === "video" ? nextCursor : null }
    };
    return result;
  },

  async getSearchSuggestions({ query } = {}, ctx) {
    const q = swText(query);
    if (!q) return { suggestions: [] };
    const data = await ytInnerTube("music/get_search_suggestions", { input: q }, { profileId: "WEB_REMIX" }, ctx);
    const suggestions = [];
    for (const node of ytFindObjects(data, (o) => Boolean(o.searchSuggestionRenderer || o.musicResponsiveListItemRenderer))) {
      if (node.searchSuggestionRenderer) {
        const text = node.searchSuggestionRenderer.navigationEndpoint?.searchEndpoint?.query || ytRunsText(node.searchSuggestionRenderer.suggestion);
        if (text) suggestions.push({ text, kind: "query" });
      } else if (node.musicResponsiveListItemRenderer) {
        const parsed = ytParseListItem(node.musicResponsiveListItemRenderer);
        const item = ytToFeedItem(parsed);
        if (item) {
          const text = item.track?.title || item.album?.title || item.artist?.name || item.playlist?.name;
          if (text) suggestions.push({ text, kind: item.type, item });
        }
      }
      if (suggestions.length >= 10) break;
    }
    return { suggestions };
  },

  async getAutoMix({ seed = {}, cursor = null, excludeIds = [], limit = 20 } = {}, ctx) {
    const excluded = new Set(excludeIds.map(String));
    let videoId = seed.kind === "track" ? String(seed.id) : null;
    let playlistId = seed.kind === "playlist" ? `RDAMPL${ytStripVl(seed.id)}` : null;

    if (!videoId && seed.kind === "artist" && seed.id) {
      const artist = await this.getArtist({ id: seed.id }, ctx);
      videoId = artist.topTracks?.[0]?.id || null;
    }
    if (!videoId && !playlistId && !cursor) {
      swFail("INVALID_ARGUMENT", "AutoMix requires a track, artist, or playlist seed.");
    }
    if (!playlistId && videoId) playlistId = `RDAMVM${videoId}`;

    const body = {
      isAudioOnly: true,
      enablePersistentPlaylistPanel: true,
      tunerSettingValue: "AUTOMIX_SETTING_NORMAL",
      ...(videoId ? { videoId } : {}),
      ...(playlistId ? { playlistId } : {}),
      ...(cursor ? { continuation: cursor } : {})
    };
    const data = await ytInnerTube("next", body, { profileId: "WEB_REMIX" }, ctx);
    const panel = ytFindObjects(data, (o) => Boolean(o.playlistPanelRenderer))[0]?.playlistPanelRenderer;
    const tracks = [];
    for (const entry of panel?.contents || []) {
      const r = entry.playlistPanelVideoRenderer;
      if (!r) continue;
      const track = ytParsePanelTrack(r);
      if (track && !excluded.has(track.id) && track.id !== videoId) {
        tracks.push(track);
        if (tracks.length >= limit) break;
      }
    }
    return {
      tracks,
      nextCursor: ytExtractContinuation(panel || data),
      title: ytRunsText(panel?.title) || "Radio"
    };
  },

  async getLyrics({ trackId, trackHint = {} } = {}, ctx) {
    // 1. Try LRCLIB first (synced preferred, <= 5s duration tolerance)
    const title = swText(trackHint?.title);
    const artist = ytPrimaryArtist(trackHint?.artists);
    if (title && artist) {
      const lrcCandidate = await ytFetchLrclib(title, artist, trackHint?.album, trackHint?.durationMs);
      if (lrcCandidate?.syncedLyrics) {
        const lines = swLrcToLyrics(lrcCandidate.syncedLyrics);
        if (lines.length) {
          return {
            lyrics: {
              kind: "synced",
              lines,
              lrc: null,
              text: null,
              source: "LRCLIB"
            }
          };
        }
      }
      if (lrcCandidate?.plainLyrics) {
        return {
          lyrics: {
            kind: "plain",
            text: swText(lrcCandidate.plainLyrics),
            source: "LRCLIB"
          }
        };
      }
    }

    // 2. Fallback to InnerTube next -> MPLY lyrics browse tab
    if (!trackId) return { lyrics: null };
    try {
      const nextData = await ytInnerTube("next", { videoId: String(trackId) }, { profileId: "WEB_REMIX" }, ctx);
      const tabs = ytFindObjects(nextData, (o) => Boolean(o.tabRenderer)).map((o) => o.tabRenderer);
      const lyricsTab = tabs.find((tab) => {
        const ep = tab?.endpoint?.browseEndpoint;
        const pageType = ep?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType;
        return ep?.browseId?.startsWith("MPLY") || pageType === "MUSIC_PAGE_TYPE_TRACK_LYRICS";
      });
      const browseId = lyricsTab?.endpoint?.browseEndpoint?.browseId;
      if (!browseId) return { lyrics: null };

      const lyricsData = await ytInnerTube("browse", { browseId }, { profileId: "WEB_REMIX" }, ctx);
      const shelf = ytFindObjects(lyricsData, (o) => Boolean(o.musicDescriptionShelfRenderer))[0]?.musicDescriptionShelfRenderer;
      const text = ytRunsText(shelf?.description);
      if (!text) return { lyrics: null };
      return {
        lyrics: {
          kind: "plain",
          text,
          source: ytRunsText(shelf?.footer) || "YouTube Music"
        }
      };
    } catch {
      return { lyrics: null };
    }
  },

  async resolveMedia({ trackId, trackHint = null, preferredKind = "audio", quality = {} } = {}, ctx) {
    if (!trackId) swFail("INVALID_ARGUMENT", "Track ID is required.");
    const session = await ytLoadSession();
    const order = session.linked ? YTM_LINKED_ORDER : YTM_GUEST_ORDER;
    const allowHls = ctx?.device?.hls !== false;

    let bestError = null;
    let fallbackResult = null;

    const recordError = (candidate) => {
      if (!bestError || candidate.rank > bestError.rank) bestError = candidate;
    };

    for (const profileId of order) {
      if (ytIsBackedOff(profileId)) continue;
      const profile = YTM_PROFILES[profileId];
      if (profile.loginRequired && !session.linked) continue;

      if (profileId === "VISIONOS" && !session.visitorData) {
        session.visitorData = await ytFetchSwJsVisitorData();
      }

      let retriedVisitor = false;
      while (true) {
        const body = {
          videoId: String(trackId),
          contentCheckOk: true,
          racyCheckOk: true
        };
        if (profile.supportsPoToken && session.poToken) {
          body.serviceIntegrityDimensions = { poToken: session.poToken };
        }

        let player;
        try {
          player = await ytInnerTube("player", body, { profileId, session, raw403: true, timeoutMs: 10000 }, ctx);
        } catch (err) {
          const status = err?.details?.status;
          if (status === 403 || err?.code === "PERMISSION_DENIED") {
            ytMarkBackedOff(profileId);
          } else if (err?.code === "RATE_LIMITED") {
            recordError({ rank: 3, code: "BOT_CHALLENGE", message: err.message, reason: "other" });
          } else {
            recordError({ rank: 0, code: err?.code || "UPSTREAM_ERROR", message: err?.message || "Player request failed.", reason: "other" });
          }
          break;
        }

        const playability = player?.playabilityStatus;
        const pStatus = String(playability?.status || "").toUpperCase();
        if (pStatus !== "OK") {
          if (profileId === "VISIONOS" && !retriedVisitor) {
            retriedVisitor = true;
            const freshVisitor = await ytFetchSwJsVisitorData();
            if (freshVisitor) {
              session.visitorData = freshVisitor;
              continue;
            }
          }
          recordError(ytClassifyPlayability(playability));
          break;
        }

        const streamingData = player?.streamingData;
        // Songs (ATV) carry a "video" of still album art; offer them as audio only.
        const realVideo = ytVideoDetailsKinds(player?.videoDetails).includes("video");
        const audioStreams = ytExtractAudioStreams(streamingData, ctx, quality);
        const videoStreams = realVideo ? ytExtractVideoStreams(streamingData, ctx, quality) : [];
        const hlsManifestUrl = allowHls && streamingData?.hlsManifestUrl ? String(streamingData.hlsManifestUrl) : null;
        const hlsKind = hlsManifestUrl ? (realVideo ? "video" : "audio") : null;

        if (!audioStreams.length && !videoStreams.length && !hlsManifestUrl) {
          recordError({ rank: 0, code: "CONTENT_UNAVAILABLE", message: "No compatible streams found.", reason: "not_streamable" });
          break;
        }

        const expiresInSec = swNumber(streamingData?.expiresInSeconds);
        // Normative ABI §8.6.1: report raw expiry; the host applies the 120s safety margin.
        const expiresAt = expiresInSec != null && expiresInSec > 0
          ? new Date(ytNowMs() + expiresInSec * 1000).toISOString()
          : null;

        const details = player?.videoDetails;
        const durationSec = swNumber(details?.lengthSeconds);
        const durationMs = durationSec != null ? Math.round(durationSec * 1000) : (swNumber(trackHint?.durationMs) ?? null);
        const playbackTrackingUrl = player?.playbackTracking?.videostatsPlaybackUrl?.baseUrl || null;
        if (playbackTrackingUrl) {
          ytStorageSet(`ytm.trackurl.${trackId}`, playbackTrackingUrl, "cache", 3600);
        }

        const resolved = {
          trackId: String(trackId),
          durationMs,
          expiresAt,
          requestHeaders: ytMediaHeaders(profile, session),
          audioStreams,
          videoStreams,
          hlsManifestUrl,
          hlsKind,
          preferHls: Boolean(!videoStreams.length && !audioStreams.length && hlsManifestUrl),
          loudness: ytExtractRawLoudness(player),
          replayGain: null,
          validation: { strategy: hlsManifestUrl && !audioStreams.length && !videoStreams.length ? "hls" : "range_probe" },
          track: trackHint ? null : ytTrackFromVideoDetails(details, trackId),
          bridge: null,
          playbackInfo: { playbackTrackingUrl, profileId }
        };

        // If video was preferred and this profile has audio only, keep it as fallback and check next profile for video/HLS.
        if (realVideo && preferredKind === "video" && !videoStreams.length && !hlsManifestUrl) {
          if (!fallbackResult) fallbackResult = resolved;
          break;
        }

        // Merge fallback audioStreams if the video-capable profile lacked adaptive audio.
        if (!resolved.audioStreams.length && fallbackResult?.audioStreams?.length) {
          resolved.audioStreams = fallbackResult.audioStreams;
        }
        return resolved;
      }
    }

    if (fallbackResult) return fallbackResult;

    const finalErr = bestError || { code: "CONTENT_UNAVAILABLE", message: "Unable to resolve YouTube Music media.", reason: "not_streamable" };
    swFail(finalErr.code, finalErr.message, { reason: finalErr.reason });
  },

  async reportPlayback({ trackId, event, playbackInfo = {} } = {}) {
    if (event !== "start") return {};
    const session = await ytLoadSession();
    if (!session.linked) return {};
    const url = playbackInfo?.playbackTrackingUrl || ytStorageGet(`ytm.trackurl.${trackId}`, "cache");
    if (url) await ytPingPlaybackTracking(url, session);
    return {};
  },

  async scrobble({ trackId, event, context = null } = {}, ctx) {
    if (event !== "played") return {};
    const session = await ytLoadSession();
    if (!session.linked) return {};
    let trackingUrl = ytStorageGet(`ytm.trackurl.${trackId}`, "cache");
    if (!trackingUrl) {
      try {
        const player = await ytInnerTube("player", { videoId: String(trackId) }, { profileId: "WEB_REMIX", session }, ctx);
        trackingUrl = player?.playbackTracking?.videostatsPlaybackUrl?.baseUrl || null;
      } catch {
        trackingUrl = null;
      }
    }
    const playlistId = context?.kind === "playlist" ? ytStripVl(context.id) : null;
    if (trackingUrl) await ytPingPlaybackTracking(trackingUrl, session, playlistId);
    return {};
  }
};
