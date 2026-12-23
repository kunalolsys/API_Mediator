import { escapeRegex } from "../core/parser.js";

const WRITE_ACTIONS = new Set(["create", "update", "delete", "insertMany"]);

function sanitizeOrArray(arr) {
  if (!Array.isArray(arr)) return null;
  const clean = [];
  for (const item of arr.slice(0, 20)) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const entry = {};
    for (const [k, v] of Object.entries(item)) {
      if (k.startsWith("$") || k.includes("__proto__")) continue;
      entry[k] = v;
    }
    if (Object.keys(entry).length) clean.push(entry);
  }
  return clean.length ? clean : null;
}

export function toMongoOperation(parsed, cfg) {
  const allowed = new Set(cfg.allowedFilters || []);
  const safeFilters = parsed.filters.filter(
    (f) => ["locationId", "userId", "$or", "isDeleted"].includes(f.field) || allowed.has(f.field)
  );

  const filter = {};
  if (parsed.id !== undefined && ["get", "update", "delete"].includes(parsed.action)) {
    filter._id = parsed.id;
  }

  for (const f of safeFilters) {
    if (f.field === "$or") {
      const cleanOr = sanitizeOrArray(f.value);
      if (cleanOr) filter.$or = cleanOr;
      continue;
    }
    const field = f.field === "id" ? "_id" : f.field;
    if (f.op === "eq") filter[field] = f.value;
    else if (f.op === "ne") filter[field] = { $ne: f.value };
    else if (f.op === "gt") filter[field] = { $gt: f.value };
    else if (f.op === "gte") filter[field] = { $gte: f.value };
    else if (f.op === "lt") filter[field] = { $lt: f.value };
    else if (f.op === "lte") filter[field] = { $lte: f.value };
    else if (f.op === "in" && Array.isArray(f.value)) filter[field] = { $in: f.value };
    else if (f.op === "contains") filter[field] = { $regex: escapeRegex(f.value), $options: "i" };
  }

  if (!WRITE_ACTIONS.has(parsed.action) && parsed.search) {
    const rx = new RegExp(escapeRegex(parsed.search), "i");
    const fields = (cfg.allowedFilters || []).filter(
      (k) => !["_id", "id", "locationId", "userId", "issueByHO", "isActive", "isDeleted"].includes(k)
    );
    if (fields.length) filter.$or = fields.map((field) => ({ [field]: rx }));
  }

  const allowedSort = new Set(cfg.allowedSort || ["createdAt"]);
  const sort = {};
  for (const s of parsed.sort) {
    if (allowedSort.has(s.field)) sort[s.field] = s.dir === "asc" ? 1 : -1;
  }
  if (!Object.keys(sort).length) sort.createdAt = -1;

  return {
    target: "mongodb",
    collection: cfg.collection,
    action: parsed.action,
    filter,
    sort,
    skip: parsed.skip,
    limit: parsed.limit,
    page: parsed.page,
    doc: parsed.doc,
    docs: parsed.docs,
  };
}
