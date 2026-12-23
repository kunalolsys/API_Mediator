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
]);

export function parseQueryPayload(body = {}) {
  const action = String(body.action || "list").trim();
  if (!ALLOWED_ACTIONS.has(action)) {
    return { ok: false, status: 400, code: "INVALID_ACTION", error: `Unsupported action '${action}'` };
  }

  const page = Math.max(1, Number(body.page || 1));
  const limit = Math.max(1, Math.min(500, Number(body.limit || 25)));
  const skip = (page - 1) * limit;
  const sortField = String(body.sortField || "createdAt").replace(/[^a-zA-Z0-9_.]/g, "") || "createdAt";
  const sortDir = String(body.sortDir || "desc").toLowerCase() === "asc" ? "asc" : "desc";
  const search = String(body.search || "").trim();

  const filters = [];
  if (Array.isArray(body.filters)) {
    for (const f of body.filters) {
      if (!f || !f.field) continue;
      const op = String(f.op || "eq").toLowerCase();
      if (!ALLOWED_OPS.has(op)) continue;
      filters.push({ field: String(f.field), op, value: f.value });
    }
  } else if (body.filters && typeof body.filters === "object") {
    for (const [field, raw] of Object.entries(body.filters)) {
      if (raw === undefined || raw === null || raw === "") continue;
      if (typeof raw === "object" && !Array.isArray(raw) && "op" in raw) {
        const op = String(raw.op || "eq").toLowerCase();
        if (ALLOWED_OPS.has(op)) {
          filters.push({ field, op, value: raw.value });
        }
      } else if (Array.isArray(raw)) {
        filters.push({ field, op: "in", value: raw });
      } else {
        filters.push({ field, op: "eq", value: raw });
      }
    }
  }

  return {
    ok: true,
    resource: String(body.resource || "").trim(),
    action,
    id: body.id ?? null,
    search,
    filters,
    doc: body.doc && typeof body.doc === "object" ? body.doc : {},
    docs: Array.isArray(body.docs) ? body.docs : [],
    sortField,
    sortDir,
    page,
    limit,
    skip,
  };
}
