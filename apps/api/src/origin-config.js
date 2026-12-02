export function resolveAppOrigin(value, { production = false } = {}) {
  if (!value) return "";
  let url;
  try { url = new URL(value); } catch { throw new Error("APP_ORIGIN must be a valid absolute URL"); }
  if (!["http:", "https:"].includes(url.protocol) ||
      url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("APP_ORIGIN must contain only the origin (scheme and host), without credentials, path, query or fragment");
  }
  if (production && url.protocol !== "https:") {
    throw new Error("APP_ORIGIN must use HTTPS in production");
  }
  return url.origin;
}
