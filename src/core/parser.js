const ALLOWED_OPS = new Set(["eq", "ne", "gt", "gte", "lt", "lte", "in", "contains"]);
const ALLOWED_ACTIONS = new Set(["list", "get", "count", "distinct", "create", "update", "delete", "insertMany"]);
const SAFE_FIELD_RE = /^[A-Za-z0-9_.$]+$/;

export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function isSafeFieldName(field) {
  if (typeof field !== "string" || !field.length || field.length > 80) return false;
  if (!SAFE_FIELD_RE.test(field)) return false;
  if (field.startsWith("$") && field !== "$or") return false;
  if (field.includes("__proto__") || field.includes("constructor") || field.includes("prototype")) return false;
  return true;
}

export function normalizeQueryRequest(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Request body must be a JSON object");
  }
  const resource = String(input.resource || "").trim();
  const action = ALLOWED_ACTIONS.has(input.action) ? input.action : "list";
  const page = Math.max(1, Number.parseInt(input.page, 10) || 1);
  const limit = Math.min(500, Math.max(1, Number.parseInt(input.limit, 10) || 25));
  const filters = [];

  if (Array.isArray(input.filters)) {
    for (const f of input.filters) {
      if (!f || !isSafeFieldName(f.field)) continue;
      const op = ALLOWED_OPS.has(f.op) ? f.op : "eq";
      filters.push({ field: f.field, op, value: f.value });
    }
  } else if (input.filters && typeof input.filters === "object") {
    for (const [field, raw] of Object.entries(input.filters)) {
      if (!isSafeFieldName(field)) continue;
      if (raw === undefined || raw === null || raw === "" || raw === "all") continue;
      if (typeof raw === "object" && !Array.isArray(raw) && raw.op) {
        const op = ALLOWED_OPS.has(raw.op) ? raw.op : "eq";
        filters.push({ field, op, value: raw.value });
      } else if (Array.isArray(raw)) {
        filters.push({ field, op: "in", value: raw });
      } else {
        filters.push({ field, op: "eq", value: raw });
      }
    }
  }

  const sort = [];
  if (Array.isArray(input.sort)) {
    for (const s of input.sort) {
      if (s && isSafeFieldName(s.field)) {
        sort.push({ field: s.field, dir: s.dir === "asc" ? "asc" : "desc" });
      }
    }
  } else if (input.sortField && isSafeFieldName(input.sortField)) {
    sort.push({ field: input.sortField, dir: input.sortDir === "asc" ? "asc" : "desc" });
  }

  const docs = Array.isArray(input.docs) ? input.docs.slice(0, 1000) : [];
  const doc = input.doc && typeof input.doc === "object" && !Array.isArray(input.doc) ? input.doc : null;

  return {
    resource,
    action,
    id: input.id !== undefined && input.id !== null ? String(input.id) : undefined,
    doc,
    docs,
    search: typeof input.search === "string" ? input.search.trim().slice(0, 200) : "",
    filters,
    sort,
    page,
    limit,
    skip: (page - 1) * limit,
  };
}
