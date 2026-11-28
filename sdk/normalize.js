function swText(value, fallback = "") { return typeof value === "string" ? value.trim() : fallback; }
function swUtf8Bytes(value) { return encodeURIComponent(String(value)).match(/%[0-9A-F]{2}|./gi)?.map((part) => part[0] === "%" ? parseInt(part.slice(1), 16) : part.charCodeAt(0)) || []; }
function swUtf8Length(value) { return swUtf8Bytes(value).length; }
function swNumber(value, fallback = null) { const n = Number(value); return Number.isFinite(n) ? n : fallback; }
function swDurationMs(value) { const n = swNumber(value); return n === null || n < 0 ? null : Math.round(n); }
function swTicksToMs(value) { const n = swNumber(value); return n === null || n < 0 ? null : Math.round(n / 10000); }
function swNormalizeIsrc(value) {
  const code = swText(value).replace(/[\s-]/g, "").toUpperCase();
  return /^[A-Z]{2}[A-Z0-9]{3}[0-9]{7}$/.test(code) ? code : null;
}
function swArtistRefs(items, fallbackName = "Unknown Artist") {
  const list = Array.isArray(items) ? items : [];
  const refs = list.map((a) => ({ id: a?.Id || a?.id || null, name: swText(a?.Name || a?.name) })).filter((a) => a.name);
  return refs.length ? refs : [{ id: null, name: fallbackName }];
}
function swArtwork(base, id, tag, size = 600, tokenKey = null) {
  if (!id || !base) return null;
  const url = swSafeUrl(base, `/Items/${encodeURIComponent(id)}/Images/Primary`, { maxWidth: size, tag: tag || undefined, api_key: tokenKey || undefined });
  return { sources: [{ url, width: size, height: size }] };
}
function swSafeUrl(base, path, params = {}) {
  let url;
  try { url = new URL(path, base.endsWith("/") ? base : `${base}/`); }
  catch { swFail("INVALID_ARGUMENT", "The server address is invalid."); }
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.hash) swFail("INVALID_ARGUMENT", "The server address is not safe.");
  for (const [key, value] of Object.entries(params || {})) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  }
  return url.toString();
}
function swPageCursor(cursor) { if (!cursor) return 0; try { const n = Number(JSON.parse(cursor).offset); return Number.isInteger(n) && n >= 0 ? n : 0; } catch { return 0; } }
function swNextCursor(offset, count, total) { return offset + count < total ? JSON.stringify({ offset: offset + count }) : null; }
function swLrcToLyrics(lrc) {
  const lines = [];
  for (const raw of String(lrc || "").split(/\r?\n/)) {
    const matches = [...raw.matchAll(/\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    const text = raw.replace(/(?:\[[^\]]+\])+/g, "").trim();
    for (const m of matches) {
      const fraction = (m[3] || "0").padEnd(3, "0").slice(0, 3);
      lines.push({ startMs: Number(m[1]) * 60000 + Number(m[2]) * 1000 + Number(fraction), text });
    }
  }
  lines.sort((a, b) => a.startMs - b.startMs);
  return lines.map((line, i) => ({ ...line, endMs: lines[i + 1]?.startMs ?? null }));
}
function swJsonLyrics(lines, isSynced = true) {
  const usable = (Array.isArray(lines) ? lines : []).map((line) => ({
    startMs: swTicksToMs(line.Start ?? line.startMs), text: swText(line.Text ?? line.text)
  })).filter((line) => line.text).sort((a, b) => (a.startMs ?? 0) - (b.startMs ?? 0));
  if (!usable.length) return { lyrics: null };
  if (isSynced && usable.every((line) => line.startMs !== null)) {
    return { lyrics: { kind: "synced", lines: usable.map((line, i) => ({ ...line, endMs: usable[i + 1]?.startMs ?? null })), lrc: null, text: null } };
  }
  return { lyrics: { kind: "plain", text: usable.map((line) => line.text).join("\n") } };
}
