import test from "node:test";
import assert from "node:assert/strict";
import { loadExtension, fixtureHost } from "./helpers.mjs";

function okJson(body, headers = {}) {
  return { status: 200, headers, json: body, body };
}

test("YouTube Music WebView auth captures cookies, probes, and signs SAPISIDHASH", async () => {
  const requests = [];
  const fixedNow = Date.parse("2026-11-28T12:00:00Z");
  const expectedTs = Math.floor(fixedNow / 1000);
  const host = fixtureHost(async (r) => {
    requests.push(r);
    if (r.url.includes("account/account_menu")) {
      return okJson({
        actions: [{
          openPopupAction: {
            popup: {
              multiPageMenuRenderer: {
                header: {
                  activeAccountHeaderRenderer: {
                    accountName: { runs: [{ text: "Alex Listener" }] },
                    channelHandle: { runs: [{ text: "@alexlistener" }] },
                    accountPhoto: { thumbnails: [{ url: "https://lh3.googleusercontent.com/a/avatar.jpg", width: 88, height: 88 }] }
                  }
                }
              }
            }
          }
        }]
      });
    }
    return okJson({});
  }, {}, { nowMs: fixedNow });

  const api = await loadExtension("ytmusic", host);
  const spec = await api.getAuthSpec();
  assert.deepEqual(spec.profiles.map((p) => p.id), ["web", "guest"]);
  const webStep = spec.profiles[0].steps[0];
  assert.equal(webStep.type, "webview");
  assert.equal(webStep.completion.urlPattern, "^https://music\\.youtube\\.com/");
  assert.deepEqual(
    webStep.capture.probes.map((p) => [p.id, p.kind, p.path]),
    [
      ["visitorData", "global_path", "ytcfg.data_.VISITOR_DATA"],
      ["dataSyncId", "global_path", "ytcfg.data_.DATASYNC_ID"],
      ["poToken", "global_path", "ytcfg.data_.PO_TOKEN"]
    ]
  );

  const outcome = await api.completeWebAuth({
    cookies: [
      { name: "SAPISID", value: "sapi_token_123", domain: ".youtube.com" },
      { name: "__Secure-3PAPISID", value: "sapi_token_123", domain: ".youtube.com" },
      { name: "SID", value: "sid_abc", domain: "music.youtube.com" }
    ],
    probes: {
      visitorData: "CgtVisitorData1234567890",
      dataSyncId: "1029384756||0",
      poToken: "po_token_xyz"
    }
  });

  assert.equal(outcome.status, "authenticated");
  assert.equal(outcome.account.displayName, "Alex Listener");
  assert.equal(outcome.account.detail, "@alexlistener");
  assert.equal(host._secretMeta.get("visitorData")?.syncToWatch, true);
  assert.equal(host._secretMeta.get("cookie")?.syncToWatch, true);

  const req = requests[0];
  const expectedDigest = host.crypto.sha1Hex(`${expectedTs} sapi_token_123 https://music.youtube.com`);
  assert.equal(req.headers.Authorization, `SAPISIDHASH ${expectedTs}_${expectedDigest}`);
  assert.equal(req.headers["X-Goog-Visitor-Id"], "CgtVisitorData1234567890");
  assert.equal(req.headers["X-Goog-AuthUser"], "0");
  const body = JSON.parse(req.body);
  assert.equal(body.context.user.onBehalfOfUser, "1029384756");

  const caps = await api.getCapabilities();
  assert.equal(caps.media.audio, true);
  assert.equal(caps.media.video, true);
  assert.equal(caps.media.hls, true);
  assert.equal(caps.media.downloads, false);
  assert.equal(caps.playlists.reorder, true);
  assert.equal(caps.bridge.target, true);
});

test("YouTube Music guest flow extracts visitorData from sw.js_data", async () => {
  const host = fixtureHost(async (r) => {
    if (r.url === "https://music.youtube.com/sw.js_data") {
      return { status: 200, body: ")]}'\n[[\"other\",[\"CgtGuestVisitor%3D123456789\"]]]" };
    }
    return okJson({});
  });

  const api = await loadExtension("ytmusic", host);
  const outcome = await api.authenticate({ profileId: "guest" });
  assert.equal(outcome.status, "authenticated");
  assert.match(outcome.account.accountId, /^guest-/);
  assert.equal(await host.secrets.get("visitorData"), "CgtGuestVisitor=123456789");
  assert.equal(await host.secrets.get("mode"), "guest");

  const caps = await api.getCapabilities();
  assert.equal(caps.playlists.create, false);
  assert.equal(caps.catalog.home, true);
  assert.equal(caps.search.suggestions, true);
});

test("YouTube Music getHomeFeed parses mood chips, shelves, and continuations", async () => {
  let browseRequest = null;
  const host = fixtureHost(async (r) => {
    browseRequest = JSON.parse(r.body);
    if (browseRequest.params === "ggMPOg1uX1JOQWZFeDByc2Jm") {
      return okJson({
        header: { musicHeaderRenderer: { title: { runs: [{ text: "Focus" }] } } },
        contents: {
          singleColumnBrowseResultsRenderer: {
            tabs: [{
              tabRenderer: {
                content: {
                  sectionListRenderer: {
                    contents: [{
                      musicCarouselShelfRenderer: {
                        header: { musicCarouselShelfBasicHeaderRenderer: { title: { runs: [{ text: "Deep Focus" }] } } },
                        contents: [{
                          musicTwoRowItemRenderer: {
                            title: { runs: [{ text: "Ambient Works" }] },
                            subtitle: { runs: [{ text: "Album" }, { text: " • " }, { text: "Synth Lab", navigationEndpoint: { browseEndpoint: { browseId: "UC123" } } }] },
                            navigationEndpoint: { browseEndpoint: { browseId: "MPREb_abc123", browseEndpointContextSupportedConfigs: { browseEndpointContextMusicConfig: { pageType: "MUSIC_PAGE_TYPE_ALBUM" } } } }
                          }
                        }]
                      }
                    }]
                  }
                }
              }
            }]
          }
        }
      });
    }
    return okJson({
      contents: {
        singleColumnBrowseResultsRenderer: {
          tabs: [{
            tabRenderer: {
              content: {
                sectionListRenderer: {
                  header: {
                    chipCloudRenderer: {
                      chips: [
                        { chipCloudChipRenderer: { text: { runs: [{ text: "Focus" }] }, navigationEndpoint: { browseEndpoint: { browseId: "FEmusic_home", params: "ggMPOg1uX1JOQWZFeDByc2Jm" } } } },
                        { chipCloudChipRenderer: { text: { runs: [{ text: "Workout" }] }, navigationEndpoint: { browseEndpoint: { browseId: "FEmusic_home", params: "ggMPOg1uX1workout" } } } }
                      ]
                    }
                  },
                  contents: [{
                    musicCarouselShelfRenderer: {
                      header: { musicCarouselShelfBasicHeaderRenderer: { title: { runs: [{ text: "Quick picks" }] } } },
                      contents: [{
                        musicResponsiveListItemRenderer: {
                          flexColumns: [
                            { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Midnight Drive", navigationEndpoint: { watchEndpoint: { videoId: "vid_1" } } }] } } },
                            { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Neon Echo", navigationEndpoint: { browseEndpoint: { browseId: "UC_neon" } } }, { text: " • " }, { text: "3:45" }] } } }
                          ]
                        }
                      }]
                    }
                  }],
                  continuations: [{ nextContinuationData: { continuation: "cont_home_2" } }]
                }
              }
            }
          }]
        }
      }
    });
  }, { mode: "guest", visitorData: "CgtGuest1234567890" });

  const api = await loadExtension("ytmusic", host);
  const feed = await api.getHomeFeed({});
  assert.equal(feed.nextCursor, "cont_home_2");
  assert.equal(feed.sections[0].layout, "chips");
  assert.equal(feed.sections[0].items.length, 2);
  assert.equal(feed.sections[0].items[0].browse.ref, "params:ggMPOg1uX1JOQWZFeDByc2Jm");
  assert.equal(feed.sections[1].title, "Quick picks");
  assert.equal(feed.sections[1].items[0].track.id, "vid_1");
  assert.equal(feed.sections[1].items[0].track.durationMs, 225000);

  const moodPage = await api.getBrowsePage({ ref: feed.sections[0].items[0].browse.ref });
  assert.equal(moodPage.title, "Focus");
  assert.equal(moodPage.sections[0].items[0].album.id, "MPREb_abc123");
});

test("YouTube Music updatePlaylist emits ACTION_MOVE_VIDEO_BEFORE for reordering", async () => {
  let editBody = null;
  const host = fixtureHost(async (r) => {
    if (r.url.includes("browse/edit_playlist")) {
      editBody = JSON.parse(r.body);
      return okJson({ status: "STATUS_SUCCEEDED" });
    }
    if (r.url.includes("/browse?")) {
      return okJson({
        header: {
          musicEditablePlaylistDetailHeaderRenderer: {
            header: { musicDetailHeaderRenderer: { title: { runs: [{ text: "Road Mix" }] } } }
          }
        },
        contents: {
          singleColumnBrowseResultsRenderer: {
            tabs: [{
              tabRenderer: {
                content: {
                  sectionListRenderer: {
                    contents: [{
                      musicPlaylistShelfRenderer: {
                        contents: [
                          { musicResponsiveListItemRenderer: { playlistItemData: { videoId: "v1", playlistSetVideoId: "set_1" }, flexColumns: [{ musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Track 1", navigationEndpoint: { watchEndpoint: { videoId: "v1" } } }] } } }] } },
                          { musicResponsiveListItemRenderer: { playlistItemData: { videoId: "v2", playlistSetVideoId: "set_2" }, flexColumns: [{ musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Track 2", navigationEndpoint: { watchEndpoint: { videoId: "v2" } } }] } } }] } },
                          { musicResponsiveListItemRenderer: { playlistItemData: { videoId: "v3", playlistSetVideoId: "set_3" }, flexColumns: [{ musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Track 3", navigationEndpoint: { watchEndpoint: { videoId: "v3" } } }] } } }] } }
                        ]
                      }
                    }]
                  }
                }
              }
            }]
          }
        }
      });
    }
    return okJson({});
  }, { mode: "web", cookie: "SAPISID=sapi_123", visitorData: "CgtVis1234567890" });

  const api = await loadExtension("ytmusic", host);
  await api.updatePlaylist({
    id: "PL_mix_1",
    operations: [
      { op: "rename", name: "Road Mix 2026" },
      { op: "move", fromIndex: 2, toIndex: 0, entryId: "set_3", trackId: "v3" }
    ]
  });

  assert.equal(editBody.playlistId, "PL_mix_1");
  assert.deepEqual(editBody.actions, [
    { action: "ACTION_SET_PLAYLIST_NAME", playlistName: "Road Mix 2026" },
    { action: "ACTION_MOVE_VIDEO_BEFORE", setVideoId: "set_3", movedSetVideoIdSuccessor: "set_1" }
  ]);
});

test("YouTube Music getLyrics resolves synced LRCLIB and falls back to InnerTube MPLY", async () => {
  // Part A: LRCLIB synced lyrics
  const lrcHost = fixtureHost(async (r) => {
    if (r.url.startsWith("https://lrclib.net/api/get")) {
      return okJson({
        trackName: "Starlight",
        artistName: "Cosmo",
        duration: 210,
        syncedLyrics: "[00:12.50]First line\n[00:18.250]Second line"
      });
    }
    return { status: 404, json: {} };
  }, { mode: "guest", visitorData: "CgtGuest1234567890" });

  const lrcApi = await loadExtension("ytmusic", lrcHost);
  const synced = await lrcApi.getLyrics({
    trackId: "v_star",
    trackHint: { title: "Starlight (Official Video)", artists: ["Cosmo & Friends"], durationMs: 211000 }
  });
  assert.equal(synced.lyrics.kind, "synced");
  assert.equal(synced.lyrics.source, "LRCLIB");
  assert.equal(synced.lyrics.lines.length, 2);
  assert.equal(synced.lyrics.lines[0].startMs, 12500);
  assert.equal(synced.lyrics.lines[0].endMs, 18250);
  assert.equal(synced.lyrics.lines[1].text, "Second line");

  // Part B: InnerTube MPLY fallback when LRCLIB returns 404
  const mplyHost = fixtureHost(async (r) => {
    if (r.url.startsWith("https://lrclib.net/")) return { status: 404, json: {} };
    if (r.url.includes("/next?")) {
      return okJson({
        contents: {
          singleColumnMusicWatchNextResultsRenderer: {
            tabbedRenderer: {
              watchNextTabbedResultsRenderer: {
                tabs: [{
                  tabRenderer: {
                    title: "Lyrics",
                    endpoint: {
                      browseEndpoint: {
                        browseId: "MPLYt_abc123",
                        browseEndpointContextSupportedConfigs: {
                          browseEndpointContextMusicConfig: { pageType: "MUSIC_PAGE_TYPE_TRACK_LYRICS" }
                        }
                      }
                    }
                  }
                }]
              }
            }
          }
        }
      });
    }
    if (r.url.includes("/browse?")) {
      return okJson({
        contents: {
          sectionListRenderer: {
            contents: [{
              musicDescriptionShelfRenderer: {
                description: { runs: [{ text: "Line one\nLine two" }] },
                footer: { runs: [{ text: "Source: LyricFind" }] }
              }
            }]
          }
        }
      });
    }
    return okJson({});
  }, { mode: "guest", visitorData: "CgtGuest1234567890" });

  const mplyApi = await loadExtension("ytmusic", mplyHost);
  const plain = await mplyApi.getLyrics({
    trackId: "v_plain",
    trackHint: { title: "Rare Track", artists: ["Indie Band"], durationMs: 180000 }
  });
  assert.equal(plain.lyrics.kind, "plain");
  assert.equal(plain.lyrics.text, "Line one\nLine two");
  assert.equal(plain.lyrics.source, "Source: LyricFind");
});

test("YouTube Music resolveMedia returns audio + video streams, raw loudness, and enforces 10-min 403 backoff", async () => {
  const attemptedClients = [];
  const fixedNow = Date.parse("2026-11-28T12:00:00Z");

  const host = fixtureHost(async (r) => {
    const body = JSON.parse(r.body);
    const clientName = body.context.client.clientName;
    attemptedClients.push(clientName);

    // First client VISIONOS returns 403 -> triggers 10-min cache backoff
    if (clientName === "VISIONOS") {
      return { status: 403, json: { error: { message: "Forbidden" } } };
    }

    // Second client ANDROID returns adaptive AAC + Opus (must exclude Opus) + muxed MP4 video + HLS
    if (clientName === "ANDROID") {
      return okJson({
        playabilityStatus: { status: "OK" },
        videoDetails: {
          videoId: "vid_dual",
          title: "Electric Horizon",
          author: "Wave Rider",
          channelId: "UC_wave",
          lengthSeconds: "242",
          thumbnail: { thumbnails: [{ url: "https://i.ytimg.com/vi/vid_dual/hqdefault.jpg", width: 480, height: 360 }] }
        },
        playerConfig: {
          audioConfig: { loudnessDb: 4.5, perceptualLoudnessDb: -9.5 }
        },
        playbackTracking: {
          videostatsPlaybackUrl: { baseUrl: "https://s.youtube.com/api/stats/playback?docid=vid_dual" }
        },
        streamingData: {
          expiresInSeconds: "21600",
          hlsManifestUrl: "https://manifest.googlevideo.com/api/manifest/hls_variant/id/vid_dual/index.m3u8",
          adaptiveFormats: [
            { itag: 141, url: "https://rr1.googlevideo.com/videoplayback?itag=141", mimeType: "audio/mp4; codecs=\"mp4a.40.2\"", averageBitrate: 256000, audioSampleRate: "44100", audioChannels: 2, contentLength: "7700000" },
            { itag: 140, url: "https://rr1.googlevideo.com/videoplayback?itag=140", mimeType: "audio/mp4; codecs=\"mp4a.40.2\"", averageBitrate: 129000, audioSampleRate: "44100", audioChannels: 2, contentLength: "3900000" },
            { itag: 251, url: "https://rr1.googlevideo.com/videoplayback?itag=251", mimeType: "audio/webm; codecs=\"opus\"", averageBitrate: 160000, audioChannels: 2 }
          ],
          formats: [
            { itag: 22, url: "https://rr1.googlevideo.com/videoplayback?itag=22", mimeType: "video/mp4; codecs=\"avc1.64001F, mp4a.40.2\"", width: 1280, height: 720, fps: 30, averageBitrate: 2200000, contentLength: "66000000" },
            { itag: 18, url: "https://rr1.googlevideo.com/videoplayback?itag=18", mimeType: "video/mp4; codecs=\"avc1.42001E, mp4a.40.2\"", width: 640, height: 360, fps: 30, averageBitrate: 700000, contentLength: "21000000" }
          ]
        }
      });
    }
    return okJson({});
  }, { mode: "web", cookie: "SAPISID=sapi_123", visitorData: "CgtVis1234567890" }, { nowMs: fixedNow });

  const api = await loadExtension("ytmusic", host);
  const resolved = await api.resolveMedia({ trackId: "vid_dual", preferredKind: "video" });

  // Verified fallback from VISIONOS (403) to ANDROID
  assert.deepEqual(attemptedClients, ["VISIONOS", "ANDROID"]);

  // Both audio and video streams populated, Opus excluded
  assert.deepEqual(resolved.audioStreams.map((s) => s.id), ["itag-141", "itag-140"]);
  assert.equal(resolved.audioStreams[0].container, "m4a");
  assert.equal(resolved.audioStreams[0].codec, "aac");
  assert.deepEqual(resolved.videoStreams.map((s) => s.id), ["itag-22", "itag-18"]);
  assert.equal(resolved.videoStreams[0].hasAudio, true);
  assert.equal(resolved.videoStreams[0].height, 720);
  assert.equal(resolved.hlsManifestUrl, "https://manifest.googlevideo.com/api/manifest/hls_variant/id/vid_dual/index.m3u8");
  assert.equal(resolved.hlsKind, "video");

  // Raw loudness (NEVER adds preamp!) and raw expiry (no 120s subtraction)
  assert.deepEqual(resolved.loudness, { relativeDb: 4.5, referenceLufs: -14.0 });
  assert.equal(resolved.durationMs, 242000);
  assert.equal(resolved.expiresAt, new Date(fixedNow + 21600 * 1000).toISOString());
  assert.equal(resolved.track.title, "Electric Horizon");

  // Backoff is stored in cache scope for 10 minutes: immediate retry skips VISIONOS
  attemptedClients.length = 0;
  await api.resolveMedia({ trackId: "vid_dual", trackHint: { id: "vid_dual" } });
  assert.deepEqual(attemptedClients, ["ANDROID"]);

  // After 10 minutes + 1s, VISIONOS backoff expires and is tried again
  host._advanceTime(601_000);
  attemptedClients.length = 0;
  await api.resolveMedia({ trackId: "vid_dual", trackHint: { id: "vid_dual" } });
  assert.deepEqual(attemptedClients, ["VISIONOS", "ANDROID"]);
});

test("YouTube Music AutoMix, search suggestions, likes, and playback tracking work", async () => {
  const calls = [];
  const host = fixtureHost(async (r) => {
    calls.push(r);
    if (r.url.includes("music/get_search_suggestions")) {
      return okJson({
        contents: [{
          searchSuggestionsSectionRenderer: {
            contents: [
              { searchSuggestionRenderer: { suggestion: { runs: [{ text: "synthwave" }] }, navigationEndpoint: { searchEndpoint: { query: "synthwave" } } } }
            ]
          }
        }]
      });
    }
    if (r.url.includes("/next?")) {
      return okJson({
        contents: {
          singleColumnMusicWatchNextResultsRenderer: {
            tabbedRenderer: {
              watchNextTabbedResultsRenderer: {
                tabs: [{
                  tabRenderer: {
                    content: {
                      musicQueueRenderer: {
                        content: {
                          playlistPanelRenderer: {
                            title: { runs: [{ text: "Seed Radio" }] },
                            contents: [
                              { playlistPanelVideoRenderer: { videoId: "v_seed", title: { runs: [{ text: "Seed" }] }, lengthText: { runs: [{ text: "3:00" }] } } },
                              { playlistPanelVideoRenderer: { videoId: "v_excl", title: { runs: [{ text: "Excluded" }] }, lengthText: { runs: [{ text: "3:10" }] } } },
                              { playlistPanelVideoRenderer: { videoId: "v_next", title: { runs: [{ text: "Next Jam" }] }, shortBylineText: { runs: [{ text: "Synth Artist" }] }, lengthText: { runs: [{ text: "4:05" }] } } }
                            ]
                          }
                        }
                      }
                    }
                  }
                }]
              }
            }
          }
        }
      });
    }
    return okJson({});
  }, { mode: "web", cookie: "SAPISID=sapi_123", visitorData: "CgtVis1234567890" });

  const api = await loadExtension("ytmusic", host);
  const sugg = await api.getSearchSuggestions({ query: "syn" });
  assert.equal(sugg.suggestions[0].text, "synthwave");

  const mix = await api.getAutoMix({ seed: { kind: "track", id: "v_seed" }, excludeIds: ["v_excl"], limit: 10 });
  assert.deepEqual(mix.tracks.map((t) => t.id), ["v_next"]);
  assert.equal(mix.tracks[0].durationMs, 245000);
  const mixReq = JSON.parse(calls.find((c) => c.url.includes("/next?")).body);
  assert.equal(mixReq.playlistId, "RDAMVMv_seed");

  const star = await api.setStarred({ items: [{ kind: "track", id: "v_next" }], starred: true });
  assert.equal(star.applied.length, 1);
  assert.ok(calls.some((c) => c.url.includes("like/like")));

  await api.reportPlayback({
    sessionId: "s1",
    trackId: "v_next",
    event: "start",
    playbackInfo: { playbackTrackingUrl: "https://s.youtube.com/api/stats/playback?docid=v_next" }
  });
  const ping = calls.find((c) => c.url.includes("/api/stats/playback"));
  assert.ok(ping);
  const pingUrl = new URL(ping.url);
  assert.equal(pingUrl.hostname, "music.youtube.com");
  assert.equal(pingUrl.searchParams.get("ver"), "2");
  assert.equal(pingUrl.searchParams.get("c"), "WEB_REMIX");
  assert.equal(pingUrl.searchParams.get("cpn").length, 16);
});

test("YouTube Music offers video only for music videos, not songs over still art", async () => {
  const formats = (id) => ({
    adaptiveFormats: [
      { itag: 140, url: `https://rr1.googlevideo.com/videoplayback?itag=140&id=${id}`, mimeType: "audio/mp4; codecs=\"mp4a.40.2\"", averageBitrate: 129000, audioSampleRate: "44100", audioChannels: 2 }
    ],
    formats: [
      { itag: 18, url: `https://rr1.googlevideo.com/videoplayback?itag=18&id=${id}`, mimeType: "video/mp4; codecs=\"avc1.42001E, mp4a.40.2\"", width: 640, height: 360, fps: 30, averageBitrate: 700000 }
    ],
    hlsManifestUrl: `https://manifest.googlevideo.com/api/manifest/hls_variant/id/${id}/index.m3u8`
  });
  const types = { song_atv: "MUSIC_VIDEO_TYPE_ATV", clip_omv: "MUSIC_VIDEO_TYPE_OMV" };
  const host = fixtureHost(async (r) => {
    const body = JSON.parse(r.body);
    if (!body.videoId) return okJson({});
    const musicVideoType = types[body.videoId];
    return okJson({
      playabilityStatus: { status: "OK" },
      videoDetails: { videoId: body.videoId, title: body.videoId, author: "Artist", lengthSeconds: "200", ...(musicVideoType ? { musicVideoType } : {}) },
      streamingData: { expiresInSeconds: "21600", ...formats(body.videoId) }
    });
  }, { mode: "guest", visitorData: "CgtVis1234567890" });
  const api = await loadExtension("ytmusic", host);

  const song = await api.resolveMedia({ trackId: "song_atv", preferredKind: "video" });
  assert.deepEqual(song.videoStreams, []);
  assert.equal(song.hlsKind, "audio");
  assert.equal(song.audioStreams.length, 1);
  assert.deepEqual(song.track.availableKinds, ["audio"]);

  const clip = await api.resolveMedia({ trackId: "clip_omv", preferredKind: "video" });
  assert.deepEqual(clip.videoStreams.map((s) => s.id), ["itag-18"]);
  assert.equal(clip.hlsKind, "video");
  assert.deepEqual(clip.track.availableKinds, ["audio", "video"]);

  // Plain YouTube uploads carry no musicVideoType and are real videos.
  const upload = await api.resolveMedia({ trackId: "plain_upload", preferredKind: "video" });
  assert.deepEqual(upload.track.availableKinds, ["audio", "video"]);
});

test("YouTube Music search reads results from per-item itemSectionRenderer layout", async () => {
  const item = (title, subtitle, extra) => ({
    itemSectionRenderer: {
      contents: [{
        musicResponsiveListItemRenderer: {
          flexColumns: [
            { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: title }] } } },
            { musicResponsiveListItemFlexColumnRenderer: { text: { runs: subtitle } } }
          ],
          ...extra
        }
      }]
    }
  });
  const artistRun = { text: "Fleetwood Mac", navigationEndpoint: { browseEndpoint: { browseId: "UCfleetwood" } } };
  const host = fixtureHost(async (r) => {
    if (r.url.includes("/search?")) {
      return okJson({
        contents: {
          tabbedSearchResultsRenderer: {
            tabs: [{
              tabRenderer: {
                content: {
                  sectionListRenderer: {
                    contents: [
                      item("Fleetwood Mac", [{ text: "Artist" }], { navigationEndpoint: { browseEndpoint: { browseId: "UCfleetwood" } } }),
                      item("Rumours", [{ text: "Album" }, { text: " • " }, artistRun], { navigationEndpoint: { browseEndpoint: { browseId: "MPREb_rumours" } } }),
                      item("Dreams", [{ text: "Song" }, { text: " • " }, artistRun], { playlistItemData: { videoId: "dreams01" } }),
                      item("Dreams", [{ text: "Song" }, { text: " • " }, artistRun], { playlistItemData: { videoId: "dreams01" } })
                    ]
                  }
                }
              }
            }]
          }
        }
      });
    }
    return okJson({});
  });
  const api = await loadExtension("ytmusic", host);
  const result = await api.search({ query: "Fleetwood Mac Dreams" });
  assert.deepEqual(result.tracks.items.map((t) => t.id), ["dreams01"]);
  assert.equal(result.tracks.items[0].artists[0].name, "Fleetwood Mac");
  assert.deepEqual(result.albums.items.map((a) => a.id), ["MPREb_rumours"]);
  assert.deepEqual(result.artists.items.map((a) => a.id), ["UCfleetwood"]);
});

test("YouTube Music parses the Moods & genres grid into colored browse chips", async () => {
  const host = fixtureHost(async () => okJson({
    header: { musicHeaderRenderer: { title: { runs: [{ text: "Moods & genres" }] } } },
    contents: {
      singleColumnBrowseResultsRenderer: {
        tabs: [{
          tabRenderer: {
            content: {
              sectionListRenderer: {
                contents: [{
                  gridRenderer: {
                    header: { gridHeaderRenderer: { title: { runs: [{ text: "Genres" }] } } },
                    items: [{
                      musicNavigationButtonRenderer: {
                        buttonText: { runs: [{ text: "Chill" }] },
                        solid: { leftStripeColor: 4288988671 },
                        clickCommand: { browseEndpoint: { browseId: "FEmusic_moods_and_genres_category", params: "abc" } }
                      }
                    }]
                  }
                }]
              }
            }
          }
        }]
      }
    }
  }));
  const api = await loadExtension("ytmusic", host);
  const page = await api.getBrowsePage({ ref: "browse:FEmusic_moods_and_genres" });
  assert.equal(page.title, "Moods & genres");
  assert.equal(page.sections.length, 1);
  assert.equal(page.sections[0].layout, "chips");
  assert.equal(page.sections[0].title, "Genres");
  assert.deepEqual(page.sections[0].items[0].browse, {
    ref: "browse:FEmusic_moods_and_genres_category|abc",
    title: "Chill",
    color: "#a4c5ff"
  });
  const genres = await api.getGenres({});
  assert.equal(genres.items[0].name, "Chill");
});
