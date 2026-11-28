async function swFetch(url, options = {}) {
  const response = await host.http.fetch({ url, method: options.method || "GET", headers: options.headers || {}, body: options.body,
    responseType: options.responseType || "json", redirect: "error", maxResponseBytes: options.maxResponseBytes || 8388608,
    tls: { allowUserApprovedPin: true } });
  const status = response.status ?? response.statusCode ?? 200;
  if (status < 200 || status >= 300) {
    const body = typeof response.body === "string" ? response.body : "";
    throw swMapHttp(status, body);
  }
  if (options.responseType === "text") return response.body ?? response.text ?? "";
  if (response.json !== undefined) return response.json;
  if (response.body && typeof response.body === "object") return response.body;
  try { return JSON.parse(response.body || "{}"); } catch { swFail("UPSTREAM_ERROR", "The server returned invalid JSON.", { status }); }
}

function swEncodeForm(values) {
  return Object.entries(values).filter(([, value]) => value !== undefined && value !== null).flatMap(([key, value]) =>
    (Array.isArray(value) ? value : [value]).map((item) => `${encodeURIComponent(key).replace(/%20/g, "+")}=${encodeURIComponent(String(item)).replace(/%20/g, "+")}`)).join("&");
}

async function swFormRequest(base, path, values, headers = {}, options = {}) {
  const query = swEncodeForm(values);
  const getUrl = `${swSafeUrl(base, path)}${query ? `?${query}` : ""}`;
  if (!options.forcePost && swUtf8Length(getUrl) <= 2048) return swFetch(getUrl, { headers });
  return swFetch(swSafeUrl(base, path), { method: "POST", headers: { ...headers, "Content-Type": "application/x-www-form-urlencoded; charset=utf-8" }, body: query });
}
