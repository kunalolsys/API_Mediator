// Strict identifier sanitizer to prevent SQL Injection & duplicate columns
export function sanitizeIdentifier(name, fallback = "") {
  const cleaned = String(name || "")
    .trim()
    .replace(/\$\*/g, "") // strip Mongoose Map wildcards like pinnedColumns.$*
    .replace(/[^a-zA-Z0-9_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned || fallback;
}

export function sanitizeFieldName(name) {
  const raw = String(name || "").trim();
  if (raw === "_id") return "_id";
  if (raw.includes("$*") || raw === "__v") return "";
  return sanitizeIdentifier(raw, "");
}

export function sanitizeLimit(limit, defaultLimit = 25, maxLimit = 500) {
  const n = Number(limit);
  if (!Number.isFinite(n) || n <= 0) return defaultLimit;
  return Math.min(Math.floor(n), maxLimit);
}

export function sanitizePage(page) {
  const n = Number(page);
  if (!Number.isFinite(n) || n <= 0) return 1;
  return Math.floor(n);
}

export function escapeRegex(str) {
  return String(str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
