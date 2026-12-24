import { sanitizeFieldName, sanitizeIdentifier, sanitizeLimit, sanitizePage } from "../utils/sanitize.js";

const ALLOWED_ACTIONS = new Set([
  "list",
  "get",
  "create",
  "insertMany",
  "update",
  "delete",
  "count",
  "distinct",
]);

const ALLOWED_OPS = new Set([
  "eq",
  "ne",
  "gt",
  "gte",
  "lt",
  "lte",
  "in",
  "nin",
  "contains",
  "startsWith",
  "endsWith",
]);

export function buildExecutionPlan(body = {}) {
  const rawTarget = String(body.target || "").toLowerCase().trim();
  const target = rawTarget === "sql" ? "mysql" : rawTarget === "mongo" ? "mongodb" : rawTarget;

  if (!["mongodb", "mysql"].includes(target)) {
    const err = new Error(`Unsupported target '${rawTarget}'. Use 'mongodb' or 'mysql'.`);
    err.status = 400;
    err.code = "INVALID_TARGET";
    throw err;
  }

  const resource = sanitizeIdentifier(body.resource);
  if (!resource) {
    const err = new Error("Missing or invalid 'resource' (table/collection name).");
    err.status = 400;
    err.code = "INVALID_RESOURCE";
    throw err;
  }

  const action = String(body.action || "list").trim();
  if (!ALLOWED_ACTIONS.has(action)) {
    const err = new Error(`Unsupported action '${action}'.`);
    err.status = 400;
    err.code = "INVALID_ACTION";
    throw err;
  }

  // Normalize filters (supports both Array & Object formats)
  const filters = [];
  if (Array.isArray(body.filters)) {
    for (const f of body.filters) {
      if (!f || !f.field) continue;
      const field = sanitizeFieldName(f.field);
      if (!field) continue;
      const op = ALLOWED_OPS.has(f.op) ? f.op : "eq";
      filters.push({ field, op, value: f.value });
    }
  } else if (body.filters && typeof body.filters === "object") {
    for (const [k, v] of Object.entries(body.filters)) {
      const field = sanitizeFieldName(k);
      if (!field || v === undefined || v === null || v === "") continue;
      if (typeof v === "object" && !Array.isArray(v) && "op" in v) {
        const op = ALLOWED_OPS.has(v.op) ? v.op : "eq";
        filters.push({ field, op, value: v.value });
      } else if (Array.isArray(v)) {
        filters.push({ field, op: "in", value: v });
      } else {
        filters.push({ field, op: "eq", value: v });
      }
    }
  }

  const page = sanitizePage(body.page);
  const limit = sanitizeLimit(body.limit, 25, 500);
  const skip = (page - 1) * limit;
  const sortField = sanitizeFieldName(body.sortField || "createdAt") || "_id";
  const sortDir = String(body.sortDir || "desc").toLowerCase() === "asc" ? "asc" : "desc";

  return {
    target,
    resource,
    action,
    id: body.id ?? null,
    search: String(body.search || "").trim(),
    searchFields: Array.isArray(body.searchFields)
      ? body.searchFields.map(sanitizeFieldName).filter(Boolean)
      : [],
    filters,
    doc: body.doc && typeof body.doc === "object" ? body.doc : null,
    docs: Array.isArray(body.docs) ? body.docs : [],
    page,
    limit,
    skip,
    sortField,
    sortDir,
  };
}
