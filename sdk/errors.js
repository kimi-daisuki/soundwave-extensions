function swError(code, message, details = null) {
  const msg = String(message || code).slice(0, 500);
  if (typeof SoundwaveError === "function") {
    return details ? new SoundwaveError(code, msg, details) : new SoundwaveError(code, msg);
  }
  const error = { code, message: msg };
  if (details) error.details = details;
  return error;
}

function swFail(code, message, details = null) {
  throw swError(code, message, details);
}

function swMapHttp(status, body = "") {
  if (status === 401) return swError("AUTH_EXPIRED", "The session is no longer valid.", { status });
  if (status === 403) return swError("PERMISSION_DENIED", "The server denied this request.", { status });
  if (status === 404) return swError("NOT_FOUND", "The requested item was not found.", { status });
  if (status === 409 || status === 412) return swError("CONFLICT", "The item changed on the server.", { status });
  if (status === 429) return swError("RATE_LIMITED", "The server rate limited this request.", { status });
  return swError(status >= 500 ? "UPSTREAM_ERROR" : "INVALID_ARGUMENT", body || `HTTP ${status}`, { status });
}
