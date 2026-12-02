export function readCookie(req, name) {
  if (!req || typeof name !== "string" || !name) return "";
  const header = req.headers?.cookie || "";
  for (const item of header.split(";")) {
    const index = item.indexOf("=");
    if (index < 0) continue;
    if (item.slice(0, index).trim() === name) {
      // Auth cookies contain URL-safe hexadecimal tokens; do not decode arbitrary input.
      return item.slice(index + 1).trim();
    }
  }
  return "";
}
